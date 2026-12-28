// Acesso à API do Asaas e gravação dos boletos. Usado por asaas-boletos e asaas-webhook.
import type { SupabaseClient } from "npm:@supabase/supabase-js@2";
import { ambienteAsaas, dataBR, reais, type Regras, statusBoleto, textoRegras } from "./cobranca.ts";
import { emailConfigurado, enviarEmail } from "./email.ts";
import { boletoEmail } from "./boletoEmail.ts";

export class AsaasErro extends Error {
  /** incerto = não dá para saber se o Asaas executou o pedido (queda de conexão ou erro interno deles) */
  constructor(message: string, public status: number, public incerto = false) { super(message); }
}

const env = (k: string) => (Deno.env.get(k) || "").trim();
export const asaasConfigurado = () => !!env("ASAAS_API_KEY");
export const asaasAcesso = () => ambienteAsaas(env("ASAAS_BASE_URL"), env("ASAAS_API_KEY"));

async function chamar(method: string, path: string, body?: unknown, timeout = 25000): Promise<Response> {
  if (!asaasConfigurado()) throw new AsaasErro("O Asaas ainda não foi configurado. Cadastre a chave ASAAS_API_KEY nos secrets do Supabase.", 503);
  const { base, erro } = asaasAcesso();
  if (erro) throw new AsaasErro(erro, 503);
  let r: Response;
  try {
    r = await fetch(base + path, {
      method, signal: AbortSignal.timeout(timeout),
      headers: { access_token: env("ASAAS_API_KEY"), "User-Agent": "Agronexo", ...(body ? { "Content-Type": "application/json" } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new AsaasErro("O Asaas não respondeu. Tente de novo em instantes.", 502, true);
  }
  if (r.ok) return r;
  const j = await r.json().catch(() => null);
  if (r.status === 401) throw new AsaasErro("O Asaas recusou a chave de acesso. Confira ASAAS_API_KEY e se ela é do mesmo ambiente de ASAAS_BASE_URL (teste ou produção).", 502);
  if (r.status === 429) throw new AsaasErro("Muitos pedidos ao Asaas em pouco tempo. Aguarde um minuto e tente de novo.", 429);
  // deno-lint-ignore no-explicit-any
  const motivos = (j?.errors || []).map((e: any) => e.description).filter(Boolean).join(" ");
  if (r.status === 404) throw new AsaasErro(motivos || "Registro não encontrado no Asaas.", 404);
  throw new AsaasErro(motivos ? `O Asaas recusou: ${motivos}` : `O Asaas respondeu com erro (${r.status}).`, r.status >= 500 ? 502 : 422, r.status >= 500);
}

// deno-lint-ignore no-explicit-any
export async function asaas(method: string, path: string, body?: unknown, timeout?: number): Promise<any> {
  const r = await chamar(method, path, body, timeout);
  // Resposta cortada no meio: o pedido pode ter sido executado
  try { return await r.json(); } catch { throw new AsaasErro("A resposta do Asaas veio incompleta. Tente de novo em instantes.", 502, true); }
}

/** Todas as páginas de uma lista. */
// deno-lint-ignore no-explicit-any
export async function asaasLista(path: string): Promise<any[]> {
  const tudo = [];
  for (let offset = 0; offset < 1000; offset += 100) {
    const r = await asaas("GET", `${path}${path.includes("?") ? "&" : "?"}limit=100&offset=${offset}`);
    tudo.push(...(r?.data || []));
    if (!r?.hasMore) break;
  }
  return tudo;
}

const caminhoCarne = (parcelamento: string) => `/installments/${encodeURIComponent(parcelamento)}/paymentBook`;
/** PDF do carnê. O Asaas devolve o arquivo, não um endereço. */
export async function carnePdf(parcelamento: string): Promise<Uint8Array<ArrayBuffer>> {
  const r = await chamar("GET", caminhoCarne(parcelamento), undefined, 60000);
  const pdf = new Uint8Array(await r.arrayBuffer());
  if (new TextDecoder().decode(pdf.slice(0, 5)) !== "%PDF-") throw new AsaasErro("O Asaas não devolveu o PDF do carnê. Tente de novo em instantes.", 502);
  return pdf;
}

// Muda raramente: consultado no máximo a cada 10 minutos
let pix = { ate: 0, ativo: false };
/** Só com chave Pix ativa na conta o PDF do boleto sai com QR Code. */
async function pixNoBoleto(): Promise<boolean> {
  if (Date.now() > pix.ate) {
    let ativo = false;
    try { ativo = !!(await asaas("GET", "/pix/addressKeys?status=ACTIVE&limit=1", undefined, 8000))?.data?.length; } catch { /* na dúvida, o e-mail não promete Pix */ }
    pix = { ate: Date.now() + 600_000, ativo };
  }
  return pix.ativo;
}

export async function emLotes<T>(itens: T[], f: (x: T) => Promise<unknown>, lote = 5): Promise<void> {
  for (let i = 0; i < itens.length; i += lote) await Promise.all(itens.slice(i, i + lote).map(f));
}

/** externalReference de cada registro, para achar no Asaas o que já foi criado e não duplicar. */
export const refAssinatura = (id: string) => `AGRO-ASSIN-${id}`;
export const refBoleto = (id: string) => `AGRO-COOP-${id}`;

// deno-lint-ignore no-explicit-any
type Pagamento = any;
export interface Destino { cooperativa_id: string; assinatura_id: string | null; email_destino: string | null; total_parcelas?: number | null }

/** Referência única de cada linha. As parcelas dividem a mesma referência no Asaas; aqui levam o número, a partir da segunda. */
function refDaLinha(p: Pagamento): string {
  const ref = String(p.externalReference || "");
  if (p.subscription || !ref) return `${ref || "AGRO"}/${p.id}`;
  return p.installment && p.installmentNumber > 1 ? `${ref}/${p.installmentNumber}` : ref;
}

/** Linha digitável, código de barras e nosso número, lidos do Asaas. */
export async function identificacao(paymentId: string) {
  const i = await asaas("GET", `/payments/${encodeURIComponent(paymentId)}/identificationField`);
  return { identification_field: i?.identificationField ?? null, bar_code: i?.barCode ?? null, nosso_numero: i?.nossoNumero ?? null };
}

/** Grava ou atualiza o boleto a partir do que o Asaas informa. */
export async function gravarBoleto(sb: SupabaseClient, p: Pagamento, destino: Destino) {
  const { data: atual, error: ea } = await sb.from("cobrancas_boletos").select("id, valor, data_vencimento, identification_field, bar_code, nosso_numero, pago_em, payment_book_url").eq("asaas_payment_id", p.id).maybeSingle();
  if (ea) throw ea;
  const status = statusBoleto(p);
  // A linha muda quando valor ou vencimento mudam: é lida de novo enquanto o boleto está em aberto. Se a leitura falhar, a antiga só fica se nada mudou.
  const mudou = !atual || Number(atual.valor) !== Number(p.value) || atual.data_vencimento !== p.dueDate;
  let codigo = { identification_field: atual?.identification_field ?? null, bar_code: atual?.bar_code ?? null, nosso_numero: atual?.nosso_numero ?? null };
  if (status === "PENDING" || (status === "OVERDUE" && (mudou || !codigo.identification_field))) {
    try { codigo = await identificacao(p.id); } catch { if (mudou) codigo = { identification_field: null, bar_code: null, nosso_numero: null }; }
  }
  const pago = status === "RECEIVED" || status === "CONFIRMED";
  const dia = p.clientPaymentDate || p.paymentDate || p.confirmedDate;
  const { base, ambiente } = asaasAcesso();
  const campos = {
    descricao: p.description ?? null, valor: p.value, data_vencimento: p.dueDate, status,
    original_value: p.originalValue ?? null, interest_value: p.interestValue ?? null,
    bank_slip_url: p.bankSlipUrl ?? null, invoice_url: p.invoiceUrl ?? null, ...codigo,
    asaas_installment_id: p.installment ?? null, parcela_atual: p.installmentNumber ?? null,
    payment_book_url: p.installment ? atual?.payment_book_url ?? base + caminhoCarne(p.installment) : null,
    discount_config: p.discount?.value > 0 ? { value: p.discount.value, dueDateLimitDays: p.discount.dueDateLimitDays ?? 0, type: p.discount.type ?? "FIXED" } : null,
    interest_config: p.interest?.value > 0 ? { value: p.interest.value } : null,
    fine_config: p.fine?.value > 0 ? { value: p.fine.value } : null,
    // O Asaas informa só o dia: meio-dia em Brasília evita cair no dia vizinho
    pago_em: pago ? atual?.pago_em ?? (dia ? `${dia}T12:00:00-03:00` : new Date().toISOString()) : null,
  };
  if (!atual) {
    const ref = refDaLinha(p);
    // Linha reservada antes da emissão: recebe o código do Asaas
    const { data: reserva, error: er } = await sb.from("cobrancas_boletos").update({ asaas_payment_id: p.id }).eq("external_reference", ref).is("asaas_payment_id", null).select("id");
    if (er && er.code !== "23505") throw er;
    if (!reserva?.length) {
      const nova = { ...campos, cooperativa_id: destino.cooperativa_id, assinatura_id: destino.assinatura_id, email_destino: destino.email_destino, total_parcelas: destino.total_parcelas ?? null, ambiente, asaas_payment_id: p.id };
      // O aviso do Asaas e a tela podem gravar o mesmo boleto ao mesmo tempo: quem chega depois só atualiza
      const { error } = await sb.from("cobrancas_boletos").insert({ ...nova, external_reference: ref });
      if (error?.code === "23505") {
        const { data: ja, error: ej } = await sb.from("cobrancas_boletos").select("id").eq("asaas_payment_id", p.id).maybeSingle();
        if (ej) throw ej;
        if (!ja) { const { error: e2 } = await sb.from("cobrancas_boletos").insert({ ...nova, external_reference: `${ref}/${p.id}` }); if (e2 && e2.code !== "23505") throw e2; }
      } else if (error) throw error;
    }
  }
  const { data, error } = await sb.from("cobrancas_boletos").update(campos).eq("asaas_payment_id", p.id).select("*").single();
  if (error) throw error;
  if (data.assinatura_id) {
    const { error: e } = await sb.rpc("recalcular_assinatura", { _id: data.assinatura_id });
    if (e) throw e;
  }
  return data;
}

// deno-lint-ignore no-explicit-any
const regrasDe = (b: any): Regras => ({ desconto: b.discount_config, juros: b.interest_config?.value ?? null, multa: b.fine_config?.value ?? null });

/**
 * Envia o boleto por e-mail. No automático, só o primeiro que reservar o envio manda: evita e-mail repetido
 * quando a tela e o aviso do Asaas chegam juntos. Com carne, um e-mail só cobre todas as parcelas, com o PDF anexado.
 * Devolve a mensagem de erro, ou null se enviou (ou já tinha enviado).
 */
export async function enviarBoleto(sb: SupabaseClient, id: string, { reenvio = false, carne = false } = {}): Promise<string | null> {
  const { data: b, error } = await sb.from("cobrancas_boletos").select("*, organizations(name)").eq("id", id).single();
  if (error) throw error;
  if (!b.asaas_payment_id) return "Este boleto ainda não foi confirmado pelo Asaas.";
  if (!["PENDING", "OVERDUE"].includes(b.status)) return reenvio ? "Só é possível enviar boletos em aberto." : null;
  const gravar = async (campos: Record<string, unknown>) => {
    const u = sb.from("cobrancas_boletos").update(campos);
    const { error } = await (carne ? u.eq("asaas_installment_id", b.asaas_installment_id) : u.eq("id", id));
    if (error) throw error;
  };
  const falhou = async (msg: string) => { await gravar({ email_erro: msg }); return msg; };
  if (!b.email_destino) return await falhou("Boleto sem e-mail de destino.");
  if (!emailConfigurado()) return await falhou("O envio de e-mail do sistema ainda não foi configurado (secrets SMTP).");
  if (!reenvio) {
    if (b.email_enviado_em) return null;
    const { data: reservado, error: e } = await sb.from("cobrancas_boletos").update({ email_enviado_em: new Date().toISOString(), email_erro: null }).eq("id", id).is("email_enviado_em", null).select("id");
    if (e) throw e;
    if (!reservado.length) return null;
  }
  try {
    if (!b.identification_field) {
      try { const c = await identificacao(b.asaas_payment_id); Object.assign(b, c); await sb.from("cobrancas_boletos").update(c).eq("id", id); } catch { /* o PDF tem a linha */ }
    }
    let pdf: Uint8Array | null = null;
    let parcelas: { numero: number; vencimento: string; valor: string }[] | undefined;
    if (carne) {
      const { data: ps, error: e } = await sb.from("cobrancas_boletos").select("parcela_atual, data_vencimento, valor").eq("asaas_installment_id", b.asaas_installment_id).neq("status", "CANCELLED").order("parcela_atual");
      if (e) throw e;
      parcelas = ps.map((x) => ({ numero: x.parcela_atual, vencimento: dataBR(x.data_vencimento), valor: reais(x.valor) }));
      try { pdf = await carnePdf(b.asaas_installment_id); } catch (e) { console.error("carnê", e instanceof Error ? e.message : e); }
    }
    await enviarEmail({
      to: b.email_destino, attachments: pdf ? [{ filename: "carne-agronexo.pdf", content: pdf, contentType: "application/pdf" }] : undefined,
      ...boletoEmail({
        cooperativa: b.organizations.name, descricao: b.descricao, valor: reais(b.valor), vencimento: dataBR(b.data_vencimento), regras: textoRegras(regrasDe(b)),
        linha: b.identification_field, pdfUrl: b.bank_slip_url, faturaUrl: b.invoice_url, vencido: b.status === "OVERDUE", pix: await pixNoBoleto(),
        parcela: b.parcela_atual && b.total_parcelas ? `${b.parcela_atual} de ${b.total_parcelas}` : null, parcelas, anexo: !!pdf,
      }),
    });
  } catch (e) {
    console.error("email boleto", e instanceof Error ? e.message : e);
    if (!reenvio) await sb.from("cobrancas_boletos").update({ email_enviado_em: null }).eq("id", id);
    return await falhou("O servidor de e-mail recusou ou não respondeu. Confira os secrets SMTP e o endereço de destino.");
  }
  await gravar({ email_enviado_em: new Date().toISOString(), email_erro: null });
  return null;
}
