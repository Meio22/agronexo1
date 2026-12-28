// Emissão, gravação e envio das notas de serviço (NFS-e) pelo Asaas. Usado por asaas-invoices e asaas-webhook.
import type { SupabaseClient } from "npm:@supabase/supabase-js@2";
import { AsaasErro, asaas, asaasAcesso } from "./asaas.ts";
import { Aviso, cooperativa, criarSemDuplicar, exigeEndereco, garantirCliente, gravar, type Linha, nomeAmbiente } from "./asaasCliente.ts";
import { dataBR, hojeBrasilia, reais } from "./cobranca.ts";
import { emailConfigurado, enviarEmail } from "./email.ts";
import { descricaoPadrao, impostosAsaas, notaPronta, STATUS_NOTA, valorServico } from "./notaFiscal.ts";
import { notaEmail } from "./notaEmail.ts";

const UUID = "[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}";
/** externalReference da nota, para achar no Asaas o que já foi criado e não emitir em dobro. */
export const refNota = (id: string) => `AGRO-NF-${id}`;
export const idDaRef = (ref: unknown): string | null => String(ref || "").match(new RegExp(`^AGRO-NF-(${UUID})$`))?.[1] ?? null;

const valendo = (l: Linha[] | undefined) => (l || []).find((x) => x.status !== "CANCELED") ?? null;
export const acharPorRef = async (id: string): Promise<Linha> => ((await asaas("GET", `/invoices?externalReference=${encodeURIComponent(refNota(id))}&limit=10`))?.data || [])[0] ?? null;
const acharPorCobranca = async (paymentId: string): Promise<Linha> => valendo((await asaas("GET", `/invoices?payment=${encodeURIComponent(paymentId)}&limit=100`))?.data);
export const lerNota = (invoiceId: string): Promise<Linha> => asaas("GET", `/invoices/${encodeURIComponent(invoiceId)}`);

// Depois da resposta da prefeitura, uma leitura atrasada não devolve a nota para "agendada"
const FINAIS = "(AUTHORIZED,PROCESSING_CANCELLATION,CANCELED,CANCELLATION_DENIED)";

/** Grava na nota o que o Asaas informa. ficouPronta = acabou de ter PDF e XML para enviar. */
export async function gravarNota(sb: SupabaseClient, id: string, inv: Linha): Promise<{ nota: Linha; ficouPronta: boolean }> {
  const antes = await gravar(sb.from("notas_fiscais").select("*").eq("id", id).single());
  const status = STATUS_NOTA.includes(inv.status) ? inv.status : antes.status;
  const campos: Record<string, unknown> = {
    asaas_invoice_id: inv.id, status, status_description: inv.statusDescription || null,
    numero_nf: inv.number ?? antes.numero_nf, rps_serie: inv.rpsSerie ?? antes.rps_serie, rps_numero: inv.rpsNumber ?? antes.rps_numero,
    valor: inv.value ?? antes.valor, deducoes: inv.deductions ?? antes.deducoes, data_emissao: inv.effectiveDate ?? antes.data_emissao,
    descricao_servico: inv.serviceDescription || antes.descricao_servico, municipal_service_name: inv.municipalServiceName ?? antes.municipal_service_name,
    pdf_url: inv.pdfUrl ?? antes.pdf_url, xml_url: inv.xmlUrl ?? antes.xml_url,
  };
  const salvar = (c: Record<string, unknown>) => {
    let u = sb.from("notas_fiscais").update(c).eq("id", id);
    if (status === "SCHEDULED" || status === "SYNCHRONIZED") u = u.or(`asaas_invoice_id.is.null,status.not.in.${FINAIS}`);
    if (status === "PROCESSING_CANCELLATION") u = u.neq("status", "CANCELED");
    return u.select("*");
  };
  let { data, error } = await salvar(campos);
  // Nota dada como não emitida que apareceu depois de outra já ter sido feita para o mesmo boleto: fica à vista, sem o vínculo
  if (error?.code === "23505") ({ data, error } = await salvar({ ...campos, cobranca_id: null }));
  if (error) throw error;
  const nota = data?.[0];
  return nota ? { nota, ficouPronta: notaPronta(nota) && !notaPronta(antes) } : { nota: await gravar(sb.from("notas_fiscais").select("*").eq("id", id).single()), ficouPronta: false };
}

/** Grava e, se a nota acabou de ficar pronta, envia por e-mail. */
export async function aplicarNota(sb: SupabaseClient, id: string, inv: Linha): Promise<Linha> {
  const r = await gravarNota(sb, id, inv);
  await enviarSePronta(sb, r);
  return r.nota;
}

/** Nota criada direto no painel do Asaas para um boleto nosso: entra na lista e impede outra emissão. */
export async function importarNota(sb: SupabaseClient, inv: Linha, boleto: Linha): Promise<string | null> {
  const falha = await gravar(sb.from("notas_fiscais").select("id").eq("cobranca_id", boleto.id).eq("status", "ERROR").is("asaas_invoice_id", null).maybeSingle());
  if (falha) return falha.id;
  const { data, error } = await sb.from("notas_fiscais").insert({
    cooperativa_id: boleto.cooperativa_id, cobranca_id: boleto.id, asaas_payment_id: boleto.asaas_payment_id, asaas_invoice_id: inv.id, ambiente: asaasAcesso().ambiente, origem: "asaas",
    valor: inv.value, data_emissao: inv.effectiveDate ?? hojeBrasilia(), descricao_servico: inv.serviceDescription || boleto.descricao || "Serviço", observacoes: inv.observations ?? null,
    municipal_service_id: inv.municipalServiceId ?? null, municipal_service_code: inv.municipalServiceCode ?? null, impostos: inv.taxes ?? {}, email_destino: boleto.email_destino,
  }).select("id").single();
  if (error?.code === "23505") return null;
  if (error) throw error;
  return data.id;
}

/** A nota do Asaas aqui no banco. Null = não é de uma cooperativa do Agronexo. */
export async function notaDoAviso(sb: SupabaseClient, inv: Linha): Promise<string | null> {
  const salva = await gravar(sb.from("notas_fiscais").select("id").eq("asaas_invoice_id", inv.id).maybeSingle());
  if (salva) return salva.id;
  const ref = idDaRef(inv.externalReference);
  if (ref) return (await gravar(sb.from("notas_fiscais").select("id").eq("id", ref).maybeSingle()))?.id ?? null;
  if (!inv.payment || inv.status === "CANCELED") return null;
  const boleto = await gravar(sb.from("cobrancas_boletos").select("*").eq("asaas_payment_id", inv.payment).maybeSingle());
  return boleto ? await importarNota(sb, inv, boleto) : null;
}

/**
 * Envia a nota a partir da linha já gravada: cria (ou corrige, se deu erro) no Asaas e, com imediata, pede a emissão na hora.
 * Devolve o aviso quando a nota foi criada, mas o pedido de emissão não passou.
 */
export async function emitirNota(sb: SupabaseClient, nota: Linha, org: Linha, imediata: boolean): Promise<{ nota: Linha; aviso: string | null }> {
  const customer = await garantirCliente(sb, org, nota.email_destino, false, true);
  const dados = {
    serviceDescription: nota.descricao_servico, observations: nota.observacoes || "Sem observações.", externalReference: refNota(nota.id),
    value: Number(nota.valor), deductions: Number(nota.deducoes), effectiveDate: nota.data_emissao,
    // Nunca os dois: com a lista da prefeitura vale o id; sem ela, o código digitado
    ...(nota.municipal_service_id ? { municipalServiceId: nota.municipal_service_id } : { municipalServiceCode: nota.municipal_service_code }),
    municipalServiceName: nota.municipal_service_name, taxes: nota.impostos,
  };
  const origem = nota.asaas_payment_id ? { payment: nota.asaas_payment_id } : { customer };
  const inv = nota.asaas_invoice_id ? await asaas("PUT", `/invoices/${nota.asaas_invoice_id}`, dados)
    : await criarSemDuplicar(() => asaas("POST", "/invoices", { ...origem, ...dados }), () => acharPorRef(nota.id));
  let atual = await aplicarNota(sb, nota.id, inv);
  let aviso: string | null = null;
  if (imediata && ["SCHEDULED", "ERROR"].includes(atual.status)) {
    try { atual = await autorizar(sb, atual); } catch (e) {
      if (!(e instanceof AsaasErro)) throw e;
      aviso = `A nota foi criada, mas o pedido de emissão imediata não passou: ${e.message}`;
    }
  }
  return { nota: atual, aviso };
}

/** Pede a emissão agora e grava a situação que o Asaas informar em seguida. */
export async function autorizar(sb: SupabaseClient, nota: Linha): Promise<Linha> {
  const resposta = await asaas("POST", `/invoices/${nota.asaas_invoice_id}/authorize`);
  let inv = resposta;
  try { inv = await lerNota(nota.asaas_invoice_id); } catch { /* fica a resposta do pedido */ }
  return await aplicarNota(sb, nota.id, inv);
}

/** Já há nota valendo para esta cobrança no Asaas? Se houver, entra na lista. */
export async function jaTemNoAsaas(sb: SupabaseClient, boleto: Linha): Promise<boolean> {
  const inv = await acharPorCobranca(boleto.asaas_payment_id);
  if (!inv) return false;
  const id = await notaDoAviso(sb, inv);
  if (id) await gravarNota(sb, id, inv);
  return true;
}

/** E-mail financeiro: o da assinatura em vigor, o do boleto ou o do cadastro. */
export async function emailFinanceiro(sb: SupabaseClient, cooperativaId: string, boleto?: Linha): Promise<string | null> {
  const a = await gravar(sb.from("cooperativa_assinaturas").select("email_financeiro").eq("cooperativa_id", cooperativaId).neq("status", "CANCELADA").maybeSingle());
  return a?.email_financeiro || boleto?.email_destino || (await gravar(sb.from("organizations").select("email").eq("id", cooperativaId).single())).email || null;
}

/**
 * Emissão automática no pagamento. Reserva a nota (dois avisos do mesmo pagamento não emitem duas) e devolve o resto do trabalho.
 * O que impedir a emissão fica na nota, com status de erro, para o gestor corrigir e emitir.
 */
export async function notaDoPagamento(sb: SupabaseClient, boleto: Linha): Promise<(() => Promise<void>) | null> {
  const cfg = await gravar(sb.from("configuracoes_fiscais_asaas").select("*").maybeSingle());
  if (!cfg?.emissao_automatica_ao_pagar) return null;
  const a = boleto.assinatura_id ? await gravar(sb.from("cooperativa_assinaturas").select("planos(nome)").eq("id", boleto.assinatura_id).maybeSingle()) : null;
  const { ambiente } = asaasAcesso();
  const { data: nota, error } = await sb.from("notas_fiscais").insert({
    cooperativa_id: boleto.cooperativa_id, cobranca_id: boleto.id, asaas_payment_id: boleto.asaas_payment_id, ambiente, origem: "automatica",
    valor: valorServico(boleto), data_emissao: hojeBrasilia(), observacoes: cfg.observacoes_padrao,
    descricao_servico: descricaoPadrao(cfg.descricao_servico_padrao, { plano: a?.planos?.nome, vencimento: boleto.data_vencimento, boleto: boleto.descricao }),
    municipal_service_id: cfg.municipal_service_id, municipal_service_code: cfg.municipal_service_code, municipal_service_name: cfg.municipal_service_name,
    impostos: impostosAsaas(cfg), email_destino: await emailFinanceiro(sb, boleto.cooperativa_id, boleto),
  }).select("*").single();
  if (error?.code === "23505") return null;
  if (error) throw error;
  return async () => {
    try {
      if (cfg.municipal_service_id && cfg.ambiente && cfg.ambiente !== ambiente) throw new Aviso(`O serviço municipal das Configurações Fiscais foi escolhido no ambiente de ${nomeAmbiente(cfg.ambiente)}. Escolha de novo e emita a nota.`);
      const org = await cooperativa(sb, boleto.cooperativa_id);
      exigeEndereco(org);
      const externa = await acharPorCobranca(boleto.asaas_payment_id);
      if (externa) { await gravarNota(sb, nota.id, externa); return; }
      const { aviso } = await emitirNota(sb, nota, org, true);
      if (aviso) console.error("nota automática", aviso);
    } catch (e) {
      console.error("nota automática", e instanceof Error ? e.message : e);
      // Incerto: o Asaas pode ter criado. Fica como não confirmada até o aviso chegar ou o gestor sincronizar.
      if (e instanceof AsaasErro && e.incerto) return;
      const motivo = e instanceof Aviso || e instanceof AsaasErro ? e.message : "A emissão foi interrompida. Tente de novo.";
      await sb.from("notas_fiscais").update({ status: "ERROR", status_description: motivo }).eq("id", nota.id).is("asaas_invoice_id", null);
    }
  };
}

/** Envio automático, uma vez, quando a nota acabou de ficar pronta. */
export async function enviarSePronta(sb: SupabaseClient, r: { nota: Linha; ficouPronta: boolean }): Promise<void> {
  if (!r.ficouPronta) return;
  const cfg = await gravar(sb.from("configuracoes_fiscais_asaas").select("enviar_email_automatico").maybeSingle());
  if (cfg?.enviar_email_automatico !== false) await enviarNota(sb, r.nota.id);
}

/** Envia a nota por e-mail. No automático, só o primeiro que reservar o envio manda. Devolve o erro, ou null. */
export async function enviarNota(sb: SupabaseClient, id: string, reenvio = false): Promise<string | null> {
  const n = await gravar(sb.from("notas_fiscais").select("*, organizations(name)").eq("id", id).single());
  if (n.status !== "AUTHORIZED") return "Só é possível enviar notas já autorizadas pela prefeitura.";
  if (!notaPronta(n)) return 'O PDF ou o XML ainda não foi liberado. Use "Sincronizar Status" e tente de novo.';
  const marcar = async (campos: Record<string, unknown>) => { await gravar(sb.from("notas_fiscais").update(campos).eq("id", id)); };
  const falhou = async (msg: string) => { await marcar({ email_erro: msg }); return msg; };
  if (!n.email_destino) return await falhou("Nota sem e-mail de destino.");
  if (!emailConfigurado()) return await falhou("O envio de e-mail do sistema ainda não foi configurado (secrets SMTP).");
  if (!reenvio) {
    const reservado = await gravar(sb.from("notas_fiscais").update({ email_enviado_em: new Date().toISOString(), email_erro: null }).eq("id", id).is("email_enviado_em", null).select("id"));
    if (!reservado.length) return null;
  }
  try {
    await enviarEmail({ to: n.email_destino, ...notaEmail({ cooperativa: n.organizations.name, numero: n.numero_nf, descricao: n.descricao_servico, valor: reais(n.valor), emissao: dataBR(n.data_emissao), pdfUrl: n.pdf_url, xmlUrl: n.xml_url }) });
  } catch (e) {
    console.error("email nota", e instanceof Error ? e.message : e);
    if (!reenvio) await marcar({ email_enviado_em: null });
    return await falhou("O servidor de e-mail recusou ou não respondeu. Confira os secrets SMTP e o endereço de destino.");
  }
  await marcar({ email_enviado_em: new Date().toISOString(), email_erro: null });
  return null;
}
