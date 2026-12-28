// Planos e boletos das cooperativas no Asaas. Só o gestor do sistema chama; a chave do Asaas nunca vai para a tela.
import { createClient, type SupabaseClient } from "npm:@supabase/supabase-js@2";
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { z } from "npm:zod@3";
import { AsaasErro, asaas, asaasAmbiente, asaasConfigurado, enviarBoleto, gravarBoleto, refAssinatura, refBoleto } from "../_shared/asaas.ts";
import { type Ciclo, hojeBrasilia, primeiroVencimento, VALOR_MINIMO } from "../_shared/cobranca.ts";
import { cnpjValido, normalizarDocumento } from "../_shared/documento.ts";
import { emailConfigurado } from "../_shared/email.ts";

const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });
class Aviso extends Error { constructor(m: string, public status = 400) { super(m); } }

const id = z.string().uuid();
const email = z.string().trim().toLowerCase().email("Informe um e-mail financeiro válido.");
const valor = z.number().min(0).max(9_999_999).transform((v) => Math.round(v * 100) / 100);
const termos = { plano_id: id, email, valor, ciclo: z.enum(["MONTHLY", "QUARTERLY", "SEMIANNUALLY", "YEARLY"]), dia: z.number().int().min(1).max(28), recorrente: z.boolean() };
const Body = z.discriminatedUnion("acao", [
  z.object({ acao: z.literal("status") }),
  z.object({ acao: z.literal("vincular"), cooperativa_id: id, ...termos }),
  z.object({ acao: z.literal("alterar"), assinatura_id: id, atualizar_abertos: z.boolean().default(false), ...termos }),
  z.object({ acao: z.literal("cancelar_assinatura"), assinatura_id: id }),
  // boleto_id vem da tela: repetir o mesmo pedido não emite outro boleto
  z.object({ acao: z.literal("emitir"), boleto_id: id, cooperativa_id: id, assinatura_id: id.nullish(), email, valor, vencimento: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), descricao: z.string().trim().min(3, "Informe a descrição do boleto.").max(500) }),
  z.object({ acao: z.literal("reenviar"), boleto_id: id, email: email.optional() }),
  z.object({ acao: z.literal("cancelar_boleto"), boleto_id: id }),
]);
// deno-lint-ignore no-explicit-any
type Linha = any;

const um = async (q: PromiseLike<{ data: Linha; error: unknown }>, falta: string): Promise<Linha> => {
  const { data, error } = await q;
  if (error) throw error;
  if (!data) throw new Aviso(falta, 404);
  return data;
};
const gravar = async (q: PromiseLike<{ data: Linha; error: unknown }>): Promise<Linha> => { const { data, error } = await q; if (error) throw error; return data; };

async function cooperativa(sb: SupabaseClient, cid: string) {
  const org = await um(sb.from("organizations").select("id, name, cnpj, phone").eq("id", cid).maybeSingle(), "Cooperativa não encontrada.");
  const cnpj = normalizarDocumento(org.cnpj);
  if (!cnpj) throw new Aviso(`${org.name} está sem CNPJ. Preencha em Organizações > Abrir > Dados cadastrais.`, 422);
  if (!cnpjValido(cnpj)) throw new Aviso(`O CNPJ de ${org.name} não é válido. Corrija em Organizações > Abrir > Dados cadastrais.`, 422);
  return { ...org, cnpj };
}
const exigeMinimo = (v: number) => { if (v < VALOR_MINIMO) throw new Aviso(`O valor mínimo de um boleto é R$ ${VALOR_MINIMO},00.`, 422); };

/** Acha ou cria o cliente. Com mudarEmail, o e-mail financeiro passa a valer também para os avisos do próprio Asaas. */
async function garantirCliente(sb: SupabaseClient, org: Linha, mail: string, mudarEmail: boolean): Promise<string> {
  const salvo = await gravar(sb.from("cooperativa_assinaturas").select("asaas_customer_id").eq("cooperativa_id", org.id).not("asaas_customer_id", "is", null).order("created_at", { ascending: false }).limit(1).maybeSingle());
  let c: Linha = null;
  if (salvo) {
    try { c = await asaas("GET", `/customers/${salvo.asaas_customer_id}`); } catch (e) { if (!(e instanceof AsaasErro && e.status === 404)) throw e; }
    if (c?.deleted) c = null;
  }
  c ??= (await asaas("GET", `/customers?externalReference=${org.id}&limit=10`))?.data?.find((x: Linha) => !x.deleted) ?? null;
  const dados = { name: org.name, cpfCnpj: org.cnpj, notificationDisabled: false };
  if (!c) return (await asaas("POST", "/customers", { ...dados, email: mail, externalReference: org.id })).id;
  if (c.name !== org.name || normalizarDocumento(c.cpfCnpj) !== org.cnpj || c.notificationDisabled || (mudarEmail && c.email !== mail))
    await asaas("PUT", `/customers/${c.id}`, { ...dados, email: mudarEmail ? mail : c.email || mail });
  return c.id;
}

const acharAssinatura = async (aid: string) => (await asaas("GET", `/subscriptions?externalReference=${encodeURIComponent(refAssinatura(aid))}&limit=10`))?.data?.find((x: Linha) => !x.deleted) ?? null;

/** Cria e, se o Asaas não responder, confere se criou mesmo assim antes de dar erro. */
async function criarSemDuplicar(criar: () => Promise<Linha>, achar: () => Promise<Linha>): Promise<Linha> {
  try { return await criar(); } catch (e) {
    if (!(e instanceof AsaasErro && e.incerto)) throw e;
    const achado = await achar();
    if (achado) return achado;
    throw e;
  }
}

/** Traz os boletos da assinatura para o banco e envia os que ainda não foram enviados. */
async function puxarBoletos(sb: SupabaseClient, a: Linha): Promise<{ total: number; erroEmail: string | null }> {
  const r = await asaas("GET", `/subscriptions/${a.asaas_subscription_id}/payments?limit=100`);
  let erroEmail: string | null = null;
  for (const p of r?.data || []) {
    const b = await gravarBoleto(sb, p, { cooperativa_id: a.cooperativa_id, assinatura_id: a.id, email_destino: a.email_financeiro });
    erroEmail = (await enviarBoleto(sb, b.id)) ?? erroEmail;
  }
  return { total: r?.data?.length || 0, erroEmail };
}

async function ligarRecorrencia(sb: SupabaseClient, a: Linha, org: Linha, plano: Linha) {
  const customer = await garantirCliente(sb, org, a.email_financeiro, true);
  const venc = primeiroVencimento(a.dia_vencimento);
  const s = (await acharAssinatura(a.id)) ?? await criarSemDuplicar(() => asaas("POST", "/subscriptions", {
    customer, billingType: "BOLETO", value: a.valor_acordado, nextDueDate: venc, cycle: a.ciclo, description: `Agronexo — Plano ${plano.nome}`, externalReference: refAssinatura(a.id),
  }), () => acharAssinatura(a.id));
  const nova = await gravar(sb.from("cooperativa_assinaturas").update({ asaas_customer_id: customer, asaas_subscription_id: s.id, status: "PENDENTE", proxima_cobranca: venc }).eq("id", a.id).select("*").single());
  // A assinatura já existe: se a leitura dos boletos falhar, o aviso do Asaas (webhook) completa
  try { return await puxarBoletos(sb, nova); } catch (e) { console.error("puxar boletos", e); return { total: 0, erroEmail: null }; }
}

async function executar(sb: SupabaseClient, b: z.infer<typeof Body>): Promise<unknown> {
  if (b.acao === "status") return { asaas: asaasConfigurado(), ambiente: asaasAmbiente(), email: emailConfigurado(), webhook: !!Deno.env.get("ASAAS_WEBHOOK_TOKEN") };

  if (b.acao === "vincular") {
    const plano = await um(sb.from("planos").select("*").eq("id", b.plano_id).maybeSingle(), "Plano não encontrado.");
    if (!plano.ativo) throw new Aviso("Este plano está inativo. Escolha outro ou ative-o em Planos.", 409);
    const org = await cooperativa(sb, b.cooperativa_id);
    if (b.recorrente) exigeMinimo(b.valor);
    if (b.recorrente && !asaasConfigurado()) throw new Aviso("O Asaas ainda não foi configurado. Vincule sem a cobrança automática ou cadastre a chave nos secrets do Supabase.", 503);
    const { data: a, error } = await sb.from("cooperativa_assinaturas").insert({
      cooperativa_id: org.id, plano_id: plano.id, email_financeiro: b.email, valor_acordado: b.valor, ciclo: b.ciclo, dia_vencimento: b.dia,
      status: b.recorrente ? "PENDENTE" : "ATIVA", proxima_cobranca: primeiroVencimento(b.dia),
    }).select("*").single();
    if (error?.code === "23505") throw new Aviso(`${org.name} já tem um plano em vigor. Use "Alterar plano" ou cancele o atual.`, 409);
    if (error) throw error;
    if (!b.recorrente) return { success: true };
    try { return { success: true, ...(await ligarRecorrencia(sb, a, org, plano)) }; } catch (e) {
      // Recusa clara do Asaas: desfaz o vínculo. Se ficou incerto, mantém como pendente para não perder uma assinatura que talvez exista.
      if (!(e instanceof AsaasErro) || e.incerto) {
        console.error(e);
        throw new Aviso(`${e instanceof AsaasErro ? e.message : "A gravação foi interrompida."} O vínculo ficou como Pendente: abra "Alterar plano" e salve para concluir.`, 502);
      }
      await sb.from("cooperativa_assinaturas").delete().eq("id", a.id).is("asaas_subscription_id", null);
      throw e;
    }
  }

  if (b.acao === "alterar") {
    const a = await um(sb.from("cooperativa_assinaturas").select("*").eq("id", b.assinatura_id).maybeSingle(), "Assinatura não encontrada.");
    if (a.status === "CANCELADA") throw new Aviso("Esta assinatura já foi cancelada.", 409);
    const plano = await um(sb.from("planos").select("*").eq("id", b.plano_id).maybeSingle(), "Plano não encontrado.");
    if (!plano.ativo && plano.id !== a.plano_id) throw new Aviso("Este plano está inativo.", 409);
    if (a.asaas_subscription_id && !b.recorrente) throw new Aviso("Para parar a cobrança automática, cancele a assinatura.", 409);
    const org = await cooperativa(sb, a.cooperativa_id);
    if (b.recorrente) exigeMinimo(b.valor);
    const campos = { plano_id: plano.id, email_financeiro: b.email, valor_acordado: b.valor, ciclo: b.ciclo, dia_vencimento: b.dia };
    let aviso: { total: number; erroEmail: string | null } = { total: 0, erroEmail: null };
    if (a.asaas_subscription_id) {
      await garantirCliente(sb, org, b.email, true);
      const s = await asaas("GET", `/subscriptions/${a.asaas_subscription_id}`);
      let prox: string | undefined;
      if (b.dia !== a.dia_vencimento && s.nextDueDate) {
        prox = `${s.nextDueDate.slice(0, 8)}${String(b.dia).padStart(2, "0")}`;
        if (prox <= hojeBrasilia()) prox = primeiroVencimento(b.dia);
      }
      await asaas("PUT", `/subscriptions/${a.asaas_subscription_id}`, {
        billingType: "BOLETO", value: b.valor, cycle: b.ciclo as Ciclo, description: `Agronexo — Plano ${plano.nome}`, ...(prox ? { nextDueDate: prox } : {}), updatePendingPayments: b.atualizar_abertos,
      });
      const nova = await gravar(sb.from("cooperativa_assinaturas").update(campos).eq("id", a.id).select("*").single());
      if (b.email !== a.email_financeiro) await gravar(sb.from("cobrancas_boletos").update({ email_destino: b.email }).eq("assinatura_id", a.id).in("status", ["PENDING", "OVERDUE"]));
      try { aviso = await puxarBoletos(sb, nova); } catch (e) { console.error("puxar boletos", e); }
    } else {
      const nova = await gravar(sb.from("cooperativa_assinaturas").update({ ...campos, ...(b.dia !== a.dia_vencimento || b.ciclo !== a.ciclo ? { proxima_cobranca: primeiroVencimento(b.dia) } : {}) }).eq("id", a.id).select("*").single());
      if (b.recorrente) aviso = await ligarRecorrencia(sb, nova, org, plano);
    }
    return { success: true, ...aviso };
  }

  if (b.acao === "cancelar_assinatura") {
    const a = await um(sb.from("cooperativa_assinaturas").select("*").eq("id", b.assinatura_id).maybeSingle(), "Assinatura não encontrada.");
    if (a.status === "CANCELADA") return { success: true, abertos: 0 };
    // Sem o código salvo, confere no Asaas: um cadastro interrompido pode ter criado a assinatura lá
    const sid = a.asaas_subscription_id ?? (a.status === "PENDENTE" && asaasConfigurado() ? (await acharAssinatura(a.id))?.id : null);
    if (sid) { try { await asaas("DELETE", `/subscriptions/${sid}`); } catch (e) { if (!(e instanceof AsaasErro && e.status === 404)) throw e; } }
    await gravar(sb.from("cooperativa_assinaturas").update({ status: "CANCELADA", proxima_cobranca: null }).eq("id", a.id));
    // O Asaas remove os boletos em aberto junto; confere um por um em vez de supor
    const abertos: Linha[] = await gravar(sb.from("cobrancas_boletos").select("*").eq("assinatura_id", a.id).in("status", ["PENDING", "OVERDUE"]));
    let restam = 0;
    for (const x of abertos) {
      try {
        const n = await gravarBoleto(sb, await asaas("GET", `/payments/${x.asaas_payment_id}`), x);
        if (["PENDING", "OVERDUE"].includes(n.status)) restam++;
      } catch (e) {
        if (e instanceof AsaasErro && e.status === 404) await gravar(sb.from("cobrancas_boletos").update({ status: "CANCELLED" }).eq("id", x.id)); else restam++;
      }
    }
    return { success: true, abertos: restam };
  }

  if (b.acao === "emitir") {
    if (b.vencimento < hojeBrasilia()) throw new Aviso("O vencimento não pode ser uma data passada.");
    exigeMinimo(b.valor);
    const org = await cooperativa(sb, b.cooperativa_id);
    if (b.assinatura_id) {
      const a = await um(sb.from("cooperativa_assinaturas").select("cooperativa_id").eq("id", b.assinatura_id).maybeSingle(), "Assinatura não encontrada.");
      if (a.cooperativa_id !== org.id) throw new Aviso("A assinatura é de outra cooperativa.");
    }
    const ref = refBoleto(org.id, b.boleto_id);
    const achar = async () => (await asaas("GET", `/payments?externalReference=${encodeURIComponent(ref)}&limit=10`))?.data?.find((x: Linha) => !x.deleted) ?? null;
    let p = await achar();
    if (!p) {
      const customer = await garantirCliente(sb, org, b.email, false);
      p = await criarSemDuplicar(() => asaas("POST", "/payments", { customer, billingType: "BOLETO", value: b.valor, dueDate: b.vencimento, description: b.descricao, externalReference: ref }), achar);
    }
    const linha = await gravarBoleto(sb, p, { cooperativa_id: org.id, assinatura_id: b.assinatura_id ?? null, email_destino: b.email });
    // Se o aviso do Asaas gravou primeiro, faltam o e-mail digitado na tela e a assinatura
    if (linha.email_destino !== b.email || linha.assinatura_id !== (b.assinatura_id ?? null)) await gravar(sb.from("cobrancas_boletos").update({ email_destino: b.email, assinatura_id: b.assinatura_id ?? null }).eq("id", linha.id));
    return { success: true, erroEmail: await enviarBoleto(sb, linha.id) };
  }

  const boleto = await um(sb.from("cobrancas_boletos").select("*").eq("id", b.boleto_id).maybeSingle(), "Boleto não encontrado.");
  if (b.acao === "reenviar") {
    if (b.email && b.email !== boleto.email_destino) await gravar(sb.from("cobrancas_boletos").update({ email_destino: b.email }).eq("id", boleto.id));
    const erro = await enviarBoleto(sb, boleto.id, true);
    if (erro) throw new Aviso(erro, 502);
    return { success: true };
  }
  // cancelar_boleto
  if (boleto.status === "CANCELLED") return { success: true };
  if (!["PENDING", "OVERDUE"].includes(boleto.status)) throw new Aviso("Só é possível cancelar boletos em aberto.", 409);
  try { await asaas("DELETE", `/payments/${boleto.asaas_payment_id}`); } catch (e) { if (!(e instanceof AsaasErro && e.status === 404)) throw e; }
  await gravar(sb.from("cobrancas_boletos").update({ status: "CANCELLED" }).eq("id", boleto.id));
  if (boleto.assinatura_id) await gravar(sb.rpc("recalcular_assinatura", { _id: boleto.assinatura_id }));
  return { success: true };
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
      return json({ error: i.path[0] === "email" || i.path[0] === "descricao" ? i.message : `Confira os dados informados (${i.path.join(".") || "pedido"}).` }, 400);
    }
    const sb = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
    return json(await executar(sb, parsed.data));
  } catch (e) {
    if (e instanceof Aviso || e instanceof AsaasErro) return json({ error: e.message }, e.status);
    console.error(e);
    return json({ error: "Não foi possível concluir agora. Tente de novo." }, 500);
  }
});
