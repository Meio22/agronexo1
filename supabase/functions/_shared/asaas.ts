// Acesso à API do Asaas e gravação dos boletos. Usado por asaas-manage-billing e asaas-webhook.
import type { SupabaseClient } from "npm:@supabase/supabase-js@2";
import { dataBR, reais, statusBoleto } from "./cobranca.ts";
import { emailConfigurado, enviarEmail } from "./email.ts";
import { boletoEmail } from "./boletoEmail.ts";

export class AsaasErro extends Error {
  /** incerto = não dá para saber se o Asaas executou o pedido (queda de conexão ou erro interno deles) */
  constructor(message: string, public status: number, public incerto = false) { super(message); }
}

export const asaasConfigurado = () => !!Deno.env.get("ASAAS_API_KEY");
export function asaasBase(): string {
  const url = Deno.env.get("ASAAS_BASE_URL");
  if (url) return url.trim().replace(/\/+$/, "");
  return (Deno.env.get("ASAAS_API_KEY") || "").includes("_prod_") ? "https://api.asaas.com/v3" : "https://sandbox.asaas.com/api/v3";
}
export const asaasAmbiente = () => (/sandbox/.test(asaasBase()) ? "sandbox" : "producao");

// deno-lint-ignore no-explicit-any
export async function asaas(method: string, path: string, body?: unknown): Promise<any> {
  const key = Deno.env.get("ASAAS_API_KEY");
  if (!key) throw new AsaasErro("O Asaas ainda não foi configurado. Cadastre a chave ASAAS_API_KEY nos secrets do Supabase.", 503);
  let r: Response;
  try {
    r = await fetch(asaasBase() + path, {
      method, signal: AbortSignal.timeout(25000),
      headers: { access_token: key.trim(), "User-Agent": "Agronexo", ...(body ? { "Content-Type": "application/json" } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new AsaasErro("O Asaas não respondeu. Tente de novo em instantes.", 502, true);
  }
  const j = await r.json().catch(() => null);
  if (r.ok) return j;
  if (r.status === 401) throw new AsaasErro("O Asaas recusou a chave de acesso. Confira ASAAS_API_KEY e se ela é do mesmo ambiente de ASAAS_BASE_URL (teste ou produção).", 502);
  if (r.status === 429) throw new AsaasErro("Muitos pedidos ao Asaas em pouco tempo. Aguarde um minuto e tente de novo.", 429);
  // deno-lint-ignore no-explicit-any
  const motivos = (j?.errors || []).map((e: any) => e.description).filter(Boolean).join(" ");
  if (r.status === 404) throw new AsaasErro(motivos || "Registro não encontrado no Asaas.", 404);
  throw new AsaasErro(motivos ? `O Asaas recusou: ${motivos}` : `O Asaas respondeu com erro (${r.status}).`, r.status >= 500 ? 502 : 422, r.status >= 500);
}

/** externalReference de cada registro, para achar no Asaas o que já foi criado e não duplicar. */
export const refAssinatura = (id: string) => `assinatura:${id}`;
export const refBoleto = (coopId: string, id: string) => `boleto:${coopId}:${id}`;

// deno-lint-ignore no-explicit-any
type Pagamento = any;
export interface Destino { cooperativa_id: string; assinatura_id: string | null; email_destino: string | null }

/** Grava ou atualiza o boleto a partir do que o Asaas informa. */
export async function gravarBoleto(sb: SupabaseClient, p: Pagamento, destino: Destino) {
  const atual = await sb.from("cobrancas_boletos").select("id, linha_digitavel, pago_em").eq("asaas_payment_id", p.id).maybeSingle();
  if (atual.error) throw atual.error;
  const status = statusBoleto(p);
  let linha = atual.data?.linha_digitavel ?? null;
  // A linha muda quando valor ou vencimento mudam, por isso é lida de novo enquanto o boleto está em aberto
  if (status === "PENDING" || (status === "OVERDUE" && !linha)) {
    try { linha = (await asaas("GET", `/payments/${p.id}/identificationField`))?.identificationField ?? linha; } catch { /* sem linha: o PDF continua disponível */ }
  }
  const pago = status === "RECEIVED" || status === "CONFIRMED";
  const dia = p.clientPaymentDate || p.paymentDate || p.confirmedDate;
  const campos = {
    descricao: p.description ?? null, valor: p.value, data_vencimento: p.dueDate, status,
    boleto_url: p.bankSlipUrl ?? null, invoice_url: p.invoiceUrl ?? null, linha_digitavel: linha,
    // O Asaas informa só o dia: meio-dia em Brasília evita cair no dia vizinho
    pago_em: pago ? atual.data?.pago_em ?? (dia ? `${dia}T12:00:00-03:00` : new Date().toISOString()) : null,
  };
  if (!atual.data) {
    // O aviso do Asaas e a tela podem gravar o mesmo boleto ao mesmo tempo: quem chega depois não apaga o destino de quem chegou antes
    const { error } = await sb.from("cobrancas_boletos").upsert({ ...campos, cooperativa_id: destino.cooperativa_id, assinatura_id: destino.assinatura_id, email_destino: destino.email_destino, asaas_payment_id: p.id }, { onConflict: "asaas_payment_id", ignoreDuplicates: true });
    if (error) throw error;
  }
  const { data, error } = await sb.from("cobrancas_boletos").update(campos).eq("asaas_payment_id", p.id).select("*").single();
  if (error) throw error;
  if (data.assinatura_id) {
    const { error: e } = await sb.rpc("recalcular_assinatura", { _id: data.assinatura_id });
    if (e) throw e;
  }
  return data;
}

/**
 * Envia o boleto por e-mail. No automático, só o primeiro que reservar o envio manda: evita e-mail repetido
 * quando a tela e o aviso do Asaas chegam juntos. Devolve a mensagem de erro, ou null se enviou (ou já tinha enviado).
 */
export async function enviarBoleto(sb: SupabaseClient, id: string, reenvio = false): Promise<string | null> {
  const { data: b, error } = await sb.from("cobrancas_boletos").select("*, organizations(name)").eq("id", id).single();
  if (error) throw error;
  if (!["PENDING", "OVERDUE"].includes(b.status)) return reenvio ? "Só é possível enviar boletos em aberto." : null;
  const falhou = async (msg: string) => { await sb.from("cobrancas_boletos").update({ email_erro: msg }).eq("id", id); return msg; };
  if (!b.email_destino) return await falhou("Boleto sem e-mail de destino.");
  if (!emailConfigurado()) return await falhou("O envio de e-mail do sistema ainda não foi configurado (secrets SMTP).");
  if (!reenvio) {
    if (b.email_enviado_em) return null;
    const { data: reservado, error: e } = await sb.from("cobrancas_boletos").update({ email_enviado_em: new Date().toISOString(), email_erro: null }).eq("id", id).is("email_enviado_em", null).select("id");
    if (e) throw e;
    if (!reservado.length) return null;
  }
  try {
    await enviarEmail({ to: b.email_destino, ...boletoEmail({
      cooperativa: b.organizations.name, descricao: b.descricao, valor: reais(b.valor), vencimento: dataBR(b.data_vencimento),
      linha: b.linha_digitavel, url: b.boleto_url || b.invoice_url, vencido: b.status === "OVERDUE",
    }) });
  } catch (e) {
    console.error("email boleto", e instanceof Error ? e.message : e);
    const msg = "O servidor de e-mail recusou ou não respondeu. Confira os secrets SMTP e o endereço de destino.";
    if (!reenvio) await sb.from("cobrancas_boletos").update({ email_enviado_em: null }).eq("id", id);
    return await falhou(msg);
  }
  if (reenvio) await sb.from("cobrancas_boletos").update({ email_enviado_em: new Date().toISOString(), email_erro: null }).eq("id", id);
  return null;
}
