// Recebe os avisos de cobrança e de nota fiscal do Asaas. Público, mas só aceita com o token combinado em ASAAS_WEBHOOK_TOKEN.
import { createClient, type SupabaseClient } from "npm:@supabase/supabase-js@2";
import { asaas, type Destino, enviarBoleto, gravarBoleto } from "../_shared/asaas.ts";
import { enviarSePronta, gravarNota, lerNota, notaDoAviso, notaDoPagamento } from "../_shared/notasAsaas.ts";

const ok = (b: unknown = { received: true }, status = 200) => new Response(JSON.stringify(b), { status, headers: { "Content-Type": "application/json" } });
const UUID = "[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}";

async function mesmoToken(a: string, b: string) {
  const h = async (s: string) => new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)));
  const [x, y] = await Promise.all([h(a), h(b)]);
  return x.reduce((d, v, i) => d | (v ^ y[i]), 0) === 0;
}

/** De quem é a cobrança. Null = não foi criada pelo Agronexo (a conta do Asaas pode ter outras). */
// deno-lint-ignore no-explicit-any
async function destino(sb: SupabaseClient, p: any): Promise<Destino | null> {
  const ref = String(p.externalReference || "");
  const as = ref.match(new RegExp(`^AGRO-ASSIN-(${UUID})$`))?.[1];
  if (p.subscription || as) {
    const base = () => sb.from("cooperativa_assinaturas").select("id, cooperativa_id, email_financeiro");
    let r = p.subscription ? await base().eq("asaas_subscription_id", p.subscription).maybeSingle() : null;
    if (r?.error) throw r.error;
    if (!r?.data && as) r = await base().eq("id", as).maybeSingle();
    if (r?.error) throw r.error;
    return r?.data ? { cooperativa_id: r.data.cooperativa_id, assinatura_id: r.data.id, email_destino: r.data.email_financeiro } : null;
  }
  if (p.installment) {
    const { data, error } = await sb.from("cobrancas_boletos").select("cooperativa_id, assinatura_id, email_destino, total_parcelas").eq("asaas_installment_id", p.installment).limit(1).maybeSingle();
    if (error) throw error;
    if (data) return data;
  }
  if (!ref.startsWith("AGRO-COOP-")) return null;
  // A linha com esta referência é gravada antes da emissão; as outras parcelas do carnê herdam os dados dela
  const { data, error } = await sb.from("cobrancas_boletos").select("cooperativa_id, assinatura_id, email_destino, total_parcelas").eq("external_reference", ref).maybeSingle();
  if (error) throw error;
  return data;
}

/** Continua depois da resposta: o Asaas espera poucos segundos pelo 200. */
async function depois(f: () => Promise<unknown>) {
  const t = f().catch((e) => console.error("depois do aviso", e));
  // deno-lint-ignore no-explicit-any
  const rt = (globalThis as any).EdgeRuntime;
  if (rt?.waitUntil) rt.waitUntil(t); else await t;
}

/** Avisos de nota fiscal. Como nas cobranças, vale a situação atual no Asaas, e o aviso só se a consulta falhar. */
// deno-lint-ignore no-explicit-any
async function avisoDeNota(sb: SupabaseClient, aviso: any): Promise<Response> {
  const id = await notaDoAviso(sb, aviso);
  if (!id) return ok({ ignored: true });
  let inv = aviso;
  try { inv = await lerNota(aviso.id); } catch (e) { console.error("consulta da nota", e instanceof Error ? e.message : e); }
  const r = await gravarNota(sb, id, inv);
  if (r.ficouPronta) await depois(() => enviarSePronta(sb, r));
  return ok();
}

Deno.serve(async (req) => {
  if (req.method !== "POST") return ok({ error: "método" }, 405);
  const token = Deno.env.get("ASAAS_WEBHOOK_TOKEN")?.trim();
  if (!token || !(await mesmoToken(req.headers.get("asaas-access-token") || "", token))) return ok({ error: "não autorizado" }, 401);
  try {
    const corpo = await req.json().catch(() => null);
    const evento = String(corpo?.event || "");
    const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
    if (evento.startsWith("INVOICE_") && typeof corpo?.invoice?.id === "string") return await avisoDeNota(sb, corpo.invoice);
    if (!evento.startsWith("PAYMENT_") || typeof corpo?.payment?.id !== "string") return ok();
    const conhecido = await sb.from("cobrancas_boletos").select("id, cooperativa_id, assinatura_id, email_destino, total_parcelas").eq("asaas_payment_id", corpo.payment.id).maybeSingle();
    if (conhecido.error) throw conhecido.error;
    const dono = conhecido.data ?? await destino(sb, corpo.payment);
    if (!dono) return ok({ ignored: true });

    // Avisos podem chegar repetidos ou fora de ordem: vale a situação atual no Asaas, e o aviso só se a consulta falhar
    let p = corpo.payment;
    try { p = await asaas("GET", `/payments/${encodeURIComponent(p.id)}`); } catch (e) {
      console.error("consulta do aviso", e instanceof Error ? e.message : e);
      if (evento === "PAYMENT_DELETED") p = { ...p, deleted: true };
    }
    const boleto = await gravarBoleto(sb, p, dono);
    // Só os boletos gerados pela assinatura saem daqui. Nos emitidos pela tela, é ela que envia, se o gestor marcou.
    if (evento === "PAYMENT_CREATED" && p.subscription) await depois(() => enviarBoleto(sb, boleto.id));
    if (["PAYMENT_RECEIVED", "PAYMENT_CONFIRMED"].includes(evento) && ["RECEIVED", "CONFIRMED"].includes(boleto.status)) {
      const emitir = await notaDoPagamento(sb, boleto);
      if (emitir) await depois(emitir);
    }
    return ok();
  } catch (e) {
    console.error(e);
    // Erro nosso: o Asaas tenta de novo
    return ok({ error: "erro interno" }, 500);
  }
});
