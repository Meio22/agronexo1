// Planos e boletos das cooperativas no Asaas. Só o gestor do sistema chama; a chave do Asaas nunca vai para a tela.
import { createClient, type SupabaseClient } from "npm:@supabase/supabase-js@2";
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { z } from "npm:zod@3";
import { AsaasErro, asaas, asaasAcesso, asaasConfigurado, asaasLista, carnePdf, emLotes, enviarBoleto, gravarBoleto, identificacao, refAssinatura, refBoleto } from "../_shared/asaas.ts";
import { centavos, type Ciclo, hojeBrasilia, MAX_PARCELAS, primeiroVencimento, problemaRegras, type Regras, VALOR_MINIMO, valorParcela } from "../_shared/cobranca.ts";
import { cnpjValido, normalizarDocumento } from "../_shared/documento.ts";
import { emailConfigurado } from "../_shared/email.ts";

const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });
class Aviso extends Error { constructor(m: string, public status = 400) { super(m); } }

const id = z.string().uuid();
const email = z.string().trim().toLowerCase().email("Informe um e-mail financeiro válido.");
const valor = z.number().min(0).max(9_999_999).transform(centavos);
const data = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const regras = z.object({
  desconto: z.object({ value: z.number().positive().transform(centavos), dueDateLimitDays: z.number().int().min(0).max(365), type: z.enum(["PERCENTAGE", "FIXED"]) }).nullable(),
  juros: z.number().positive().max(100).transform(centavos).nullable(),
  multa: z.number().positive().max(100).transform(centavos).nullable(),
});
const termos = { regras, plano_id: id, email, valor, ciclo: z.enum(["MONTHLY", "QUARTERLY", "SEMIANNUALLY", "YEARLY"]), dia: z.number().int().min(1).max(28), recorrente: z.boolean() };
const Body = z.discriminatedUnion("acao", [
  z.object({ acao: z.literal("status") }),
  z.object({ acao: z.literal("vincular"), cooperativa_id: id, ...termos }),
  z.object({ acao: z.literal("alterar"), assinatura_id: id, atualizar_abertos: z.boolean().default(false), ...termos }),
  z.object({ acao: z.literal("cancelar_assinatura"), assinatura_id: id }),
  z.object({ acao: z.literal("sync_customer"), cooperativa_id: id, email }),
  // boleto_id vem da tela: repetir o mesmo pedido não emite outro boleto
  z.object({
    acao: z.literal("create_boleto"), boleto_id: id, cooperativa_id: id, assinatura_id: id.nullish(), email, vencimento: data,
    descricao: z.string().trim().min(3, "Informe a descrição do boleto.").max(500), regras, enviar_email: z.boolean(),
    // Um dos três: valor (cobrança única), valor_parcela ou valor_total (carnê)
    valor: valor.optional(), parcelas: z.number().int().min(2).max(MAX_PARCELAS).optional(), valor_parcela: valor.optional(), valor_total: valor.optional(),
  }),
  z.object({ acao: z.literal("check_boleto"), boleto_id: id }),
  z.object({ acao: z.literal("get_identification_field"), boleto_id: id }),
  z.object({ acao: z.literal("update_boleto"), boleto_id: id, valor, vencimento: data, enviar_email: z.boolean() }),
  z.object({ acao: z.literal("get_payment_book"), boleto_id: id }),
  z.object({ acao: z.literal("send_boleto_email"), boleto_id: id, email: email.optional() }),
  z.object({ acao: z.literal("cancel_boleto"), boleto_id: id, todas: z.boolean().default(false) }),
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
const exigeRegras = (x: Regras, v: number) => { const p = problemaRegras(x, v); if (p) throw new Aviso(p, 422); };
const deOutroAmbiente = (x: Linha) => !!x.ambiente && x.ambiente !== asaasAcesso().ambiente;
const nomeAmbiente = (a: string) => (a === "producao" ? "produção" : "teste");
/** Regras no formato do Asaas. Com limpar, manda zero no que não é usado, para apagar o que havia antes. */
const regrasAsaas = (x: Regras, limpar = false) => ({
  ...(x.desconto ? { discount: x.desconto } : limpar ? { discount: { value: 0, dueDateLimitDays: 0, type: "FIXED" } } : {}),
  ...(x.juros ? { interest: { value: x.juros } } : limpar ? { interest: { value: 0 } } : {}),
  ...(x.multa ? { fine: { value: x.multa } } : limpar ? { fine: { value: 0 } } : {}),
});
const exigeMinimo = (v: number) => { if (v < VALOR_MINIMO) throw new Aviso(`O valor mínimo de um boleto é R$ ${VALOR_MINIMO},00.`, 422); };

/** Acha ou cria o cliente no ambiente atual e guarda o código. Com mudarEmail, o e-mail financeiro passa a valer também para os avisos do próprio Asaas. */
async function garantirCliente(sb: SupabaseClient, org: Linha, mail: string, mudarEmail: boolean): Promise<string> {
  const { ambiente } = asaasAcesso();
  const salvo = await gravar(sb.from("asaas_clientes").select("asaas_customer_id").eq("cooperativa_id", org.id).eq("ambiente", ambiente).maybeSingle());
  let c: Linha = null;
  if (salvo) {
    try { c = await asaas("GET", `/customers/${salvo.asaas_customer_id}`); } catch (e) { if (!(e instanceof AsaasErro && e.status === 404)) throw e; }
    if (c?.deleted) c = null;
  }
  const achar = async () => (await asaas("GET", `/customers?externalReference=${org.id}&limit=10`))?.data?.find((x: Linha) => !x.deleted) ?? null;
  c ??= await achar();
  const dados = { name: org.name, cpfCnpj: org.cnpj, notificationDisabled: false };
  if (!c) c = await criarSemDuplicar(() => asaas("POST", "/customers", { ...dados, email: mail, externalReference: org.id }), achar);
  else if (c.name !== org.name || normalizarDocumento(c.cpfCnpj) !== org.cnpj || c.notificationDisabled || (mudarEmail && c.email !== mail))
    await asaas("PUT", `/customers/${c.id}`, { ...dados, email: mudarEmail ? mail : c.email || mail });
  if (c.id !== salvo?.asaas_customer_id) await gravar(sb.from("asaas_clientes").upsert({ cooperativa_id: org.id, ambiente, asaas_customer_id: c.id, updated_at: new Date().toISOString() }));
  return c.id;
}

const acharAssinatura = async (aid: string) => (await asaas("GET", `/subscriptions?externalReference=${encodeURIComponent(refAssinatura(aid))}&limit=10`))?.data?.find((x: Linha) => !x.deleted) ?? null;

/** Cria e, se o Asaas não responder, confere se criou mesmo assim antes de dar erro. */
async function criarSemDuplicar(criar: () => Promise<Linha>, achar: () => Promise<Linha>): Promise<Linha> {
  try { return await criar(); } catch (e) {
    if (!(e instanceof AsaasErro && e.incerto)) throw e;
    // Se nem a consulta responder, continua valendo o erro incerto
    const achado = await achar().catch(() => null);
    if (achado) return achado;
    throw e;
  }
}

/** Traz os boletos da assinatura para o banco e envia os que ainda não foram enviados. */
async function puxarBoletos(sb: SupabaseClient, a: Linha): Promise<{ total: number; erroEmail: string | null }> {
  const ps = await asaasLista(`/subscriptions/${a.asaas_subscription_id}/payments`);
  let erroEmail: string | null = null;
  for (const p of ps) {
    const b = await gravarBoleto(sb, p, { cooperativa_id: a.cooperativa_id, assinatura_id: a.id, email_destino: a.email_financeiro });
    erroEmail = (await enviarBoleto(sb, b.id)) ?? erroEmail;
  }
  return { total: ps.length, erroEmail };
}

const regrasDaAssinatura = (a: Linha): Regras => ({ desconto: a.desconto_padrao, juros: a.juros_padrao === null ? null : Number(a.juros_padrao), multa: a.multa_padrao === null ? null : Number(a.multa_padrao) });
const colunasRegras = (x: Regras) => ({ desconto_padrao: x.desconto, juros_padrao: x.juros, multa_padrao: x.multa });

async function ligarRecorrencia(sb: SupabaseClient, a: Linha, org: Linha, plano: Linha) {
  const customer = await garantirCliente(sb, org, a.email_financeiro, true);
  const venc = primeiroVencimento(a.dia_vencimento);
  const s = (await acharAssinatura(a.id)) ?? await criarSemDuplicar(() => asaas("POST", "/subscriptions", {
    customer, billingType: "BOLETO", value: a.valor_acordado, nextDueDate: venc, cycle: a.ciclo, description: `Agronexo — Plano ${plano.nome}`, externalReference: refAssinatura(a.id), ...regrasAsaas(regrasDaAssinatura(a)),
  }), () => acharAssinatura(a.id));
  const nova = await gravar(sb.from("cooperativa_assinaturas").update({ asaas_customer_id: customer, asaas_subscription_id: s.id, ambiente: asaasAcesso().ambiente, status: "PENDENTE", proxima_cobranca: venc }).eq("id", a.id).select("*").single());
  // A assinatura já existe: se a leitura dos boletos falhar, o aviso do Asaas (webhook) completa
  try { return await puxarBoletos(sb, nova); } catch (e) { console.error("puxar boletos", e); return { total: 0, erroEmail: null }; }
}

/** Cobrança já criada com esta referência. No carnê, todas as parcelas têm a mesma: vale a primeira. */
const acharPorRef = async (ref: string): Promise<Linha> => ((await asaas("GET", `/payments?externalReference=${encodeURIComponent(ref)}&limit=100`))?.data || [])
  .filter((x: Linha) => !x.deleted).sort((x: Linha, y: Linha) => (x.installmentNumber ?? 0) - (y.installmentNumber ?? 0))[0] ?? null;

/** Grava o boleto emitido e, no carnê, todas as parcelas. Falso = faltaram parcelas, que o aviso do Asaas completa. */
async function concluir(sb: SupabaseClient, p: Linha, dono: Linha): Promise<boolean> {
  await gravarBoleto(sb, p, dono);
  if (!p.installment) return true;
  try {
    const outras = (await asaasLista(`/installments/${p.installment}/payments`)).filter((x) => x.id !== p.id && !x.deleted);
    await emLotes(outras, (x) => gravarBoleto(sb, { ...x, externalReference: x.externalReference || dono.external_reference }, dono));
    return true;
  } catch (e) { console.error("parcelas", e); return false; }
}

async function executar(sb: SupabaseClient, b: z.infer<typeof Body>): Promise<unknown> {
  if (b.acao === "status") return { asaas: asaasConfigurado(), ambiente: asaasAcesso().ambiente, erro: asaasAcesso().erro, email: emailConfigurado(), webhook: !!Deno.env.get("ASAAS_WEBHOOK_TOKEN") };

  if (b.acao === "vincular") {
    const plano = await um(sb.from("planos").select("*").eq("id", b.plano_id).maybeSingle(), "Plano não encontrado.");
    if (!plano.ativo) throw new Aviso("Este plano está inativo. Escolha outro ou ative-o em Planos.", 409);
    const org = await cooperativa(sb, b.cooperativa_id);
    if (b.recorrente) exigeMinimo(b.valor);
    exigeRegras(b.regras, b.valor);
    if (b.recorrente && !asaasConfigurado()) throw new Aviso("O Asaas ainda não foi configurado. Vincule sem a cobrança automática ou cadastre a chave nos secrets do Supabase.", 503);
    const { data: a, error } = await sb.from("cooperativa_assinaturas").insert({
      cooperativa_id: org.id, plano_id: plano.id, email_financeiro: b.email, valor_acordado: b.valor, ciclo: b.ciclo, dia_vencimento: b.dia, ...colunasRegras(b.regras),
      // Só o pagamento confirmado ativa o plano; valor zero não tem o que pagar
      status: b.valor === 0 ? "ATIVA" : "PENDENTE", ambiente: b.recorrente ? asaasAcesso().ambiente : null, proxima_cobranca: primeiroVencimento(b.dia),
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
    if (deOutroAmbiente(a)) throw new Aviso(`Esta assinatura foi criada no ambiente de ${nomeAmbiente(a.ambiente)} do Asaas. Cancele e vincule o plano de novo.`, 409);
    const plano = await um(sb.from("planos").select("*").eq("id", b.plano_id).maybeSingle(), "Plano não encontrado.");
    if (!plano.ativo && plano.id !== a.plano_id) throw new Aviso("Este plano está inativo.", 409);
    if (a.asaas_subscription_id && !b.recorrente) throw new Aviso("Para parar a cobrança automática, cancele a assinatura.", 409);
    const org = await cooperativa(sb, a.cooperativa_id);
    if (b.recorrente) exigeMinimo(b.valor);
    exigeRegras(b.regras, b.valor);
    const campos = { plano_id: plano.id, email_financeiro: b.email, valor_acordado: b.valor, ciclo: b.ciclo, dia_vencimento: b.dia, ...colunasRegras(b.regras) };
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
        billingType: "BOLETO", value: b.valor, cycle: b.ciclo as Ciclo, description: `Agronexo — Plano ${plano.nome}`, ...regrasAsaas(b.regras, true), ...(prox ? { nextDueDate: prox } : {}), updatePendingPayments: b.atualizar_abertos,
      });
      const nova = await gravar(sb.from("cooperativa_assinaturas").update(campos).eq("id", a.id).select("*").single());
      if (b.email !== a.email_financeiro) await gravar(sb.from("cobrancas_boletos").update({ email_destino: b.email }).eq("assinatura_id", a.id).in("status", ["PENDING", "OVERDUE"]));
      try { aviso = await puxarBoletos(sb, nova); } catch (e) { console.error("puxar boletos", e); }
    } else {
      const nova = await gravar(sb.from("cooperativa_assinaturas").update({ ...campos, ...(b.dia !== a.dia_vencimento || b.ciclo !== a.ciclo ? { proxima_cobranca: primeiroVencimento(b.dia) } : {}) }).eq("id", a.id).select("*").single());
      if (b.recorrente) aviso = await ligarRecorrencia(sb, nova, org, plano);
    }
    await gravar(sb.rpc("recalcular_assinatura", { _id: a.id }));
    return { success: true, ...aviso };
  }

  if (b.acao === "cancelar_assinatura") {
    const a = await um(sb.from("cooperativa_assinaturas").select("*").eq("id", b.assinatura_id).maybeSingle(), "Assinatura não encontrada.");
    if (a.status === "CANCELADA") return { success: true, abertos: 0 };
    // De outro ambiente: a chave atual não alcança, então só encerra aqui. Sem o código salvo, confere no Asaas: um cadastro interrompido pode ter criado a assinatura lá.
    const outro = deOutroAmbiente(a);
    const sid = outro ? null : a.asaas_subscription_id ?? (a.ambiente && asaasConfigurado() ? (await acharAssinatura(a.id))?.id : null);
    if (sid) { try { await asaas("DELETE", `/subscriptions/${sid}`); } catch (e) { if (!(e instanceof AsaasErro && e.status === 404)) throw e; } }
    await gravar(sb.from("cooperativa_assinaturas").update({ status: "CANCELADA", proxima_cobranca: null }).eq("id", a.id));
    // O Asaas remove os boletos em aberto junto; confere um por um em vez de supor
    const abertos: Linha[] = await gravar(sb.from("cobrancas_boletos").select("*").eq("assinatura_id", a.id).in("status", ["PENDING", "OVERDUE"]));
    let restam = 0;
    for (const x of abertos) {
      if (deOutroAmbiente(x)) { await gravar(sb.from("cobrancas_boletos").update({ status: "CANCELLED" }).eq("id", x.id)); continue; }
      if (!x.asaas_payment_id) { restam++; continue; }
      try {
        const n = await gravarBoleto(sb, await asaas("GET", `/payments/${x.asaas_payment_id}`), x);
        if (["PENDING", "OVERDUE"].includes(n.status)) restam++;
      } catch (e) {
        if (e instanceof AsaasErro && e.status === 404) await gravar(sb.from("cobrancas_boletos").update({ status: "CANCELLED" }).eq("id", x.id)); else restam++;
      }
    }
    return { success: true, abertos: restam };
  }

  if (b.acao === "sync_customer") return { success: true, asaas_customer_id: await garantirCliente(sb, await cooperativa(sb, b.cooperativa_id), b.email, false) };

  if (b.acao === "create_boleto") {
    if (b.vencimento < hojeBrasilia()) throw new Aviso("O vencimento não pode ser uma data passada.");
    const { parcelas } = b;
    if (parcelas ? (b.valor_parcela === undefined) === (b.valor_total === undefined) : b.valor === undefined) throw new Aviso(parcelas ? "Informe o valor de cada parcela ou o valor total." : "Informe o valor do boleto.");
    // Com valor total, o Asaas divide e põe a sobra na última parcela
    const cada = parcelas ? b.valor_parcela ?? valorParcela(b.valor_total!, parcelas) : b.valor!;
    exigeMinimo(cada);
    exigeRegras(b.regras, cada);
    const org = await cooperativa(sb, b.cooperativa_id);
    if (b.assinatura_id) {
      const a = await um(sb.from("cooperativa_assinaturas").select("cooperativa_id, status").eq("id", b.assinatura_id).maybeSingle(), "Assinatura não encontrada.");
      if (a.cooperativa_id !== org.id || a.status === "CANCELADA") throw new Aviso("A assinatura escolhida não está em vigor para esta cooperativa.");
    }
    const ref = refBoleto(b.boleto_id);
    const reserva = {
      cooperativa_id: org.id, assinatura_id: b.assinatura_id ?? null, external_reference: ref, ambiente: asaasAcesso().ambiente, descricao: b.descricao, valor: cada, data_vencimento: b.vencimento,
      total_parcelas: parcelas ?? null, parcela_atual: parcelas ? 1 : null, email_destino: b.email, status: "PENDING",
    };
    const antes = await gravar(sb.from("cobrancas_boletos").select("*").eq("id", b.boleto_id).maybeSingle());
    let p: Linha = antes ? (antes.asaas_payment_id ? await asaas("GET", `/payments/${antes.asaas_payment_id}`) : await acharPorRef(ref)) : null;
    // Tentativa anterior que tinha dado certo, mas com outros dados
    const repetido = !!p && (Number(p.value) !== cada || p.dueDate !== b.vencimento);
    if (!p) {
      const customer = await garantirCliente(sb, org, b.email, false);
      // A referência fica no banco antes da chamada: se a conexão cair, dá para achar o boleto no Asaas
      if (antes) await gravar(sb.from("cobrancas_boletos").update(reserva).eq("id", b.boleto_id).is("asaas_payment_id", null));
      else await gravar(sb.from("cobrancas_boletos").insert({ id: b.boleto_id, ...reserva }));
      try {
        p = await criarSemDuplicar(() => asaas("POST", "/payments", {
          customer, billingType: "BOLETO", dueDate: b.vencimento, description: b.descricao, externalReference: ref, ...regrasAsaas(b.regras),
          ...(!parcelas ? { value: cada } : { installmentCount: parcelas, ...(b.valor_total === undefined ? { installmentValue: cada } : { totalValue: b.valor_total }) }),
        }), () => acharPorRef(ref));
      } catch (e) {
        if (e instanceof AsaasErro && !e.incerto) { await sb.from("cobrancas_boletos").delete().eq("id", b.boleto_id).is("asaas_payment_id", null); throw e; }
        console.error("emissão incerta", e);
        throw new Aviso('O Asaas não confirmou a emissão. Clique em emitir de novo: o sistema confere antes e não duplica. Se fechar esta janela, use "Conferir emissão" na lista de boletos.', 502);
      }
    }
    const completo = await concluir(sb, p, reserva);
    return { success: true, repetido, completo, erroEmail: b.enviar_email ? await enviarBoleto(sb, b.boleto_id, { carne: !!p.installment }) : null };
  }

  const boleto = await um(sb.from("cobrancas_boletos").select("*").eq("id", b.boleto_id).maybeSingle(), "Boleto não encontrado.");
  const aberto = ["PENDING", "OVERDUE"].includes(boleto.status);
  const outro = deOutroAmbiente(boleto);
  if (outro && b.acao !== "cancel_boleto") throw new Aviso(`Este boleto foi emitido no ambiente de ${nomeAmbiente(boleto.ambiente)} do Asaas e não pode ser usado com a chave atual.`, 409);

  if (b.acao === "check_boleto") {
    if (boleto.asaas_payment_id) return { success: true, encontrado: true };
    const p = await acharPorRef(boleto.external_reference);
    if (p) { await concluir(sb, p, boleto); return { success: true, encontrado: true }; }
    if (Date.now() - new Date(boleto.updated_at).getTime() < 120_000) throw new Aviso("O Asaas ainda pode estar processando este boleto. Confira de novo em 2 minutos.", 409);
    // Fica registrado como cancelado: se um aviso atrasado do Asaas chegar, o boleto volta para a lista
    await gravar(sb.from("cobrancas_boletos").update({ status: "CANCELLED" }).eq("id", boleto.id));
    return { success: true, encontrado: false };
  }
  if (!boleto.asaas_payment_id) throw new Aviso('A emissão deste boleto não foi confirmada. Use "Conferir emissão" primeiro.', 409);

  if (b.acao === "get_payment_book") {
    if (!boleto.asaas_installment_id) throw new Aviso("Este boleto não faz parte de um carnê.", 409);
    return new Response(await carnePdf(boleto.asaas_installment_id), { headers: { ...corsHeaders, "Content-Type": "application/octet-stream" } });
  }
  if (b.acao === "get_identification_field") {
    if (!aberto) throw new Aviso("Só boletos em aberto têm linha digitável válida.", 409);
    const codigo = await identificacao(boleto.asaas_payment_id);
    await gravar(sb.from("cobrancas_boletos").update(codigo).eq("id", boleto.id));
    if (!codigo.identification_field) throw new Aviso("O Asaas ainda não liberou a linha digitável. Tente de novo em instantes.", 502);
    return { success: true, ...codigo };
  }
  if (b.acao === "update_boleto") {
    if (!aberto) throw new Aviso("Só é possível alterar boletos em aberto.", 409);
    if (b.vencimento < hojeBrasilia()) throw new Aviso("O novo vencimento não pode ser uma data passada.");
    exigeMinimo(b.valor);
    const r: Regras = { desconto: boleto.discount_config, juros: boleto.interest_config?.value ?? null, multa: boleto.fine_config?.value ?? null };
    exigeRegras(r, b.valor);
    const p = await asaas("PUT", `/payments/${boleto.asaas_payment_id}`, { billingType: "BOLETO", value: b.valor, dueDate: b.vencimento, ...(boleto.descricao ? { description: boleto.descricao } : {}), ...regrasAsaas(r) });
    // gravarBoleto lê a linha digitável nova e nunca mantém a antiga quando valor ou vencimento mudam
    const novo = await gravarBoleto(sb, p, boleto);
    return { success: true, linha: !!novo.identification_field, erroEmail: b.enviar_email ? await enviarBoleto(sb, boleto.id, { reenvio: true }) : null };
  }
  if (b.acao === "send_boleto_email") {
    if (b.email && b.email !== boleto.email_destino) await gravar(sb.from("cobrancas_boletos").update({ email_destino: b.email }).eq("id", boleto.id));
    const erro = await enviarBoleto(sb, boleto.id, { reenvio: true });
    if (erro) throw new Aviso(erro, 502);
    return { success: true };
  }

  // cancel_boleto
  const cancelar = async (ids: string[]) => {
    if (ids.length) await gravar(sb.from("cobrancas_boletos").update({ status: "CANCELLED" }).in("id", ids));
    if (boleto.assinatura_id) await gravar(sb.rpc("recalcular_assinatura", { _id: boleto.assinatura_id }));
  };
  if (b.todas && boleto.asaas_installment_id) {
    const abertas: Linha[] = await gravar(sb.from("cobrancas_boletos").select("id, asaas_payment_id").eq("asaas_installment_id", boleto.asaas_installment_id).in("status", ["PENDING", "OVERDUE"]));
    const naLista = new Set<string>();
    if (!outro) {
      const caminho = `/installments/${boleto.asaas_installment_id}/payments`;
      const sumiu = (e: unknown) => { if (!(e instanceof AsaasErro && e.status === 404)) throw e; };
      await asaas("DELETE", caminho, undefined, 100_000).catch(sumiu);
      // Confere o que sobrou em vez de supor que tudo foi cancelado
      for (const p of (await asaasLista(caminho).catch(sumiu)) || []) if (!p.deleted) naLista.add(p.id);
    }
    const canceladas = abertas.filter((x) => !naLista.has(x.asaas_payment_id));
    await cancelar(canceladas.map((x) => x.id));
    return { success: true, canceladas: canceladas.length, restam: abertas.length - canceladas.length };
  }
  if (boleto.status === "CANCELLED") return { success: true };
  if (!aberto) throw new Aviso("Só é possível cancelar boletos em aberto.", 409);
  if (!outro) { try { await asaas("DELETE", `/payments/${boleto.asaas_payment_id}`); } catch (e) { if (!(e instanceof AsaasErro && e.status === 404)) throw e; } }
  await cancelar([boleto.id]);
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
    const r = await executar(sb, parsed.data);
    return r instanceof Response ? r : json(r);
  } catch (e) {
    if (e instanceof Aviso || e instanceof AsaasErro) return json({ error: e.message }, e.status);
    console.error(e);
    return json({ error: "Não foi possível concluir agora. Tente de novo." }, 500);
  }
});
