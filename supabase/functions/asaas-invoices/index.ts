// Notas fiscais de serviço (NFS-e) das cooperativas no Asaas. Só o gestor do sistema chama; a chave do Asaas nunca vai para a tela.
import { createClient, type SupabaseClient } from "npm:@supabase/supabase-js@2";
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { z } from "npm:zod@3";
import { AsaasErro, asaas, asaasAcesso } from "../_shared/asaas.ts";
import { Aviso, cooperativa, deOutroAmbiente, exigeEndereco, gravar, type Linha, nomeAmbiente, um } from "../_shared/asaasCliente.ts";
import { centavos, hojeBrasilia } from "../_shared/cobranca.ts";
import { type Fiscal, impostosAsaas, podeCancelarNota, problemaFiscal } from "../_shared/notaFiscal.ts";
import { acharPorRef, aplicarNota, autorizar, emitirNota, enviarNota, jaTemNoAsaas, lerNota } from "../_shared/notasAsaas.ts";

const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

const id = z.string().uuid();
const pct = z.number().min(0).max(100);
const codigo = z.string().trim().max(30).optional();
const fiscal = z.object({
  municipal_service_id: z.string().trim().max(60).nullable(), municipal_service_code: z.string().trim().max(60).nullable(), municipal_service_name: z.string().trim().max(500),
  retain_iss: z.boolean(), iss: pct, pis: pct, cofins: pct, csll: pct, inss: pct, ir: pct,
  impostos_extras: z.object({ nbsCode: codigo, taxSituationCode: codigo, taxClassificationCode: codigo, operationIndicatorCode: codigo, pisCofinsTaxStatus: z.string().max(80).optional(), operationPis: pct.optional(), operationCofins: pct.optional() }),
});
const Body = z.discriminatedUnion("action", [
  z.object({ action: z.literal("fiscal_status") }),
  z.object({ action: z.literal("list_municipal_services"), description: z.string().trim().max(120) }),
  // nota_id vem da tela: repetir o mesmo pedido não emite outra nota. Numa nota com erro, corrige e emite de novo.
  z.object({
    action: z.literal("create_invoice"), nota_id: id, cooperativa_id: id, cobranca_id: id.nullish(),
    email: z.string().trim().toLowerCase().email("Informe um e-mail financeiro válido."),
    valor: z.number().positive("Informe o valor da nota.").max(9_999_999).transform(centavos), deducoes: z.number().min(0).max(9_999_999).transform(centavos),
    data_emissao: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), descricao: z.string().trim().min(3, "Informe a descrição do serviço.").max(2000), observacoes: z.string().trim().max(1000).nullish(),
    imediata: z.boolean(), fiscal,
  }),
  z.object({ action: z.literal("authorize_invoice"), nota_id: id }),
  z.object({ action: z.literal("cancel_invoice"), nota_id: id }),
  z.object({ action: z.literal("sync_invoice"), nota_id: id }),
  z.object({ action: z.literal("send_invoice_email"), nota_id: id }),
]);

const JA_TEM = "Este boleto já tem uma nota fiscal. Veja na aba Notas Fiscais.";

async function criar(sb: SupabaseClient, b: Extract<z.infer<typeof Body>, { action: "create_invoice" }>) {
  const hoje = hojeBrasilia();
  if (!b.imediata && b.data_emissao < hoje) throw new Aviso("A data de emissão não pode ser uma data passada.");
  if (b.deducoes >= b.valor) throw new Aviso("As deduções precisam ser menores que o valor da nota.");
  const regras = b.fiscal as Fiscal;
  const p = problemaFiscal(regras);
  if (p) throw new Aviso(p, 422);
  const org = await cooperativa(sb, b.cooperativa_id);
  exigeEndereco(org);

  const antes = await gravar(sb.from("notas_fiscais").select("*").eq("id", b.nota_id).maybeSingle());
  if (antes) {
    if (antes.cooperativa_id !== org.id) throw new Aviso("Esta nota é de outra cooperativa.");
    if (deOutroAmbiente(antes)) throw new Aviso(`Esta nota é do ambiente de ${nomeAmbiente(antes.ambiente)} do Asaas e não pode ser usada com a chave atual.`, 409);
    if (antes.status === "CANCELED") throw new Aviso("Esta nota foi cancelada. Emita outra.", 409);
    // Tentativa anterior sem resposta: confere se a nota existe antes de criar
    const achada = antes.asaas_invoice_id ? null : await acharPorRef(antes.id);
    const atual = achada ? await aplicarNota(sb, antes.id, achada) : antes;
    if (atual.asaas_invoice_id && atual.status !== "ERROR") return { success: true, repetido: true, status: atual.status, aviso: null };
    antes.asaas_invoice_id = atual.asaas_invoice_id;
  }

  const cobrancaId = antes ? antes.cobranca_id : b.cobranca_id ?? null;
  let boleto: Linha = null;
  if (cobrancaId) {
    boleto = await um(sb.from("cobrancas_boletos").select("*").eq("id", cobrancaId).maybeSingle(), "Boleto não encontrado.");
    if (boleto.cooperativa_id !== org.id) throw new Aviso("Este boleto é de outra cooperativa.");
    if (deOutroAmbiente(boleto)) throw new Aviso(`Este boleto é do ambiente de ${nomeAmbiente(boleto.ambiente)} do Asaas e não pode ser usado com a chave atual.`, 409);
    if (!boleto.asaas_payment_id) throw new Aviso("A emissão deste boleto ainda não foi confirmada pelo Asaas.", 409);
    if (["CANCELLED", "REFUNDED"].includes(boleto.status)) throw new Aviso("Este boleto foi cancelado ou estornado.", 409);
    if (!antes) {
      const outra = await gravar(sb.from("notas_fiscais").select("id").eq("cobranca_id", boleto.id).neq("status", "CANCELED").maybeSingle());
      if (outra || await jaTemNoAsaas(sb, boleto)) throw new Aviso(JA_TEM, 409);
    }
  }

  const campos = {
    cooperativa_id: org.id, cobranca_id: cobrancaId, asaas_payment_id: boleto?.asaas_payment_id ?? null, ambiente: asaasAcesso().ambiente, email_destino: b.email,
    valor: b.valor, deducoes: b.deducoes, data_emissao: b.imediata ? hoje : b.data_emissao, descricao_servico: b.descricao, observacoes: b.observacoes || null,
    municipal_service_id: regras.municipal_service_id, municipal_service_code: regras.municipal_service_id ? null : regras.municipal_service_code, municipal_service_name: regras.municipal_service_name,
    impostos: impostosAsaas(regras),
  };
  // A linha fica no banco antes da chamada: se a conexão cair, dá para achar a nota no Asaas
  let nota: Linha;
  if (antes) nota = await gravar(sb.from("notas_fiscais").update({ ...campos, ...(antes.asaas_invoice_id ? {} : { status: "SCHEDULED", status_description: null }) }).eq("id", antes.id).select("*").single());
  else {
    const { data, error } = await sb.from("notas_fiscais").insert({ id: b.nota_id, ...campos }).select("*").single();
    if (error?.code === "23505") throw new Aviso(JA_TEM, 409);
    if (error) throw error;
    nota = data;
  }
  try {
    const r = await emitirNota(sb, nota, org, b.imediata);
    return { success: true, repetido: false, status: r.nota.status, aviso: r.aviso };
  } catch (e) {
    if (e instanceof AsaasErro && e.incerto) {
      console.error("nota incerta", e.message);
      throw new Aviso('O Asaas não confirmou a nota. Clique em emitir de novo: o sistema confere antes e não duplica. Se fechar esta janela, use "Sincronizar Status" na lista de notas.', 502);
    }
    // Nota nova recusada não deixa rastro; a que já estava com erro continua na lista, com o motivo novo
    const motivo = e instanceof AsaasErro || e instanceof Aviso ? e.message : "A emissão foi interrompida. Tente de novo.";
    const linha = antes ? sb.from("notas_fiscais").update({ status: "ERROR", status_description: motivo }) : sb.from("notas_fiscais").delete();
    await linha.eq("id", nota.id).is("asaas_invoice_id", null);
    throw e;
  }
}

async function executar(sb: SupabaseClient, b: z.infer<typeof Body>): Promise<unknown> {
  if (b.action === "fiscal_status") {
    // 404 = a conta do Asaas ainda não tem as informações fiscais
    try {
      const f = await asaas("GET", "/fiscalInfo");
      const simples = f?.simpleNationalType ? f.simpleNationalType !== "NOT_OPTANT" : f?.simplesNacional ?? null;
      return { configurada: true, simples };
    } catch (e) { if (e instanceof AsaasErro && e.status === 404) return { configurada: false, simples: null }; throw e; }
  }
  if (b.action === "list_municipal_services") {
    try {
      const r = await asaas("GET", `/fiscalInfo/services?limit=50${b.description ? `&description=${encodeURIComponent(b.description)}` : ""}`);
      return { servicos: (r?.data || []).map((s: Linha) => ({ id: String(s.id), nome: s.description, iss: s.issTax ?? null })), aviso: null };
    } catch (e) {
      // Prefeitura sem lista ou conta no Portal Nacional: o gestor digita o código
      if (e instanceof AsaasErro && [404, 422].includes(e.status)) return { servicos: [], aviso: e.message };
      throw e;
    }
  }
  if (b.action === "create_invoice") return await criar(sb, b);

  const nota = await um(sb.from("notas_fiscais").select("*").eq("id", b.nota_id).maybeSingle(), "Nota fiscal não encontrada.");
  if (b.action === "send_invoice_email") {
    const erro = await enviarNota(sb, nota.id, true);
    if (erro) throw new Aviso(erro, 409);
    return { success: true, email: nota.email_destino };
  }
  const naoChegou = !nota.asaas_invoice_id && nota.status === "ERROR";
  if (naoChegou && b.action === "cancel_invoice") {
    await gravar(sb.from("notas_fiscais").update({ status: "CANCELED" }).eq("id", nota.id).is("asaas_invoice_id", null));
    return { success: true, status: "CANCELED" };
  }
  if (deOutroAmbiente(nota)) throw new Aviso(`Esta nota é do ambiente de ${nomeAmbiente(nota.ambiente)} do Asaas e não pode ser usada com a chave atual.`, 409);

  if (b.action === "sync_invoice") {
    if (naoChegou) throw new Aviso('Esta nota não chegou ao Asaas. Use "Corrigir e Emitir".', 409);
    let inv: Linha;
    if (nota.asaas_invoice_id) inv = await lerNota(nota.asaas_invoice_id);
    else {
      inv = await acharPorRef(nota.id);
      if (!inv) {
        if (Date.now() - new Date(nota.updated_at).getTime() < 120_000) throw new Aviso("O Asaas ainda pode estar processando esta nota. Sincronize de novo em 2 minutos.", 409);
        // Se um aviso atrasado do Asaas chegar, a nota volta para a lista
        await gravar(sb.from("notas_fiscais").update({ status: "CANCELED" }).eq("id", nota.id).is("asaas_invoice_id", null));
        return { success: true, encontrada: false, status: "CANCELED" };
      }
    }
    return { success: true, encontrada: true, status: (await aplicarNota(sb, nota.id, inv)).status };
  }

  if (!nota.asaas_invoice_id) throw new Aviso('O Asaas ainda não confirmou esta nota. Use "Sincronizar Status" primeiro.', 409);
  if (b.action === "authorize_invoice") {
    if (nota.status !== "SCHEDULED") throw new Aviso("Só notas agendadas podem ser emitidas agora.", 409);
    return { success: true, status: (await autorizar(sb, nota)).status };
  }

  // cancel_invoice
  if (nota.status === "CANCELED") return { success: true, status: "CANCELED" };
  if (!podeCancelarNota(nota.status)) throw new Aviso("Esta nota está em processamento. Aguarde a resposta da prefeitura para cancelar.", 409);
  const r = await asaas("POST", `/invoices/${nota.asaas_invoice_id}/cancel`);
  // Nota ainda não emitida é cancelada na hora; a já emitida espera a prefeitura
  const status = ["CANCELED", "CANCELLATION_DENIED"].includes(r?.status) ? r.status : "PROCESSING_CANCELLATION";
  return { success: true, status: (await aplicarNota(sb, nota.id, { ...r, id: nota.asaas_invoice_id, status })).status };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  try {
    const auth = req.headers.get("Authorization");
    if (!auth) return json({ error: "Não autorizado" }, 401);
    const url = Deno.env.get("SUPABASE_URL")!;
    const uc = createClient(url, Deno.env.get("SUPABASE_ANON_KEY")!, { global: { headers: { Authorization: auth } } });
    const { data: { user } } = await uc.auth.getUser();
    if (!user) return json({ error: "Sua sessão expirou. Entre de novo." }, 401);
    const { data: isMgr } = await uc.rpc("is_system_manager");
    if (!isMgr) return json({ error: "Acesso restrito ao Gestor do Sistema" }, 403);
    const parsed = Body.safeParse(await req.json().catch(() => null));
    if (!parsed.success) {
      const i = parsed.error.issues[0];
      return json({ error: ["email", "descricao", "valor"].includes(String(i.path[0])) ? i.message : `Confira os dados informados (${i.path.join(".") || "pedido"}).` }, 400);
    }
    const sb = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
    return json(await executar(sb, parsed.data));
  } catch (e) {
    if (e instanceof Aviso || e instanceof AsaasErro) return json({ error: e.message }, e.status);
    console.error(e);
    return json({ error: "Não foi possível concluir agora. Tente de novo." }, 500);
  }
});
