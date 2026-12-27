import { checkLimit, logUsage } from "./usage.ts";

export interface Pessoa { id: string; app: boolean; whatsapp: string | null }
export interface Aviso {
  organization_id: string; title: string; body: string; link?: string | null; audience: string; audience_filter?: unknown; audience_label?: string | null;
  channels: string[]; pessoas: Pessoa[]; created_by?: string | null; automation_key?: string | null;
}
interface Instancia { base_url: string; api_key: string }

// deno-lint-ignore no-explicit-any
export async function instancia(admin: any, org: string): Promise<Instancia | null> {
  const { data } = await admin.from("whatsapp_instances").select("base_url, api_key").eq("organization_id", org).eq("instance_type", "cooperativa").limit(1).maybeSingle();
  return data;
}

/** Devolve a mensagem de erro, ou null se foi enviada. */
async function enviarWhatsApp(config: Instancia, number: string, text: string): Promise<string | null> {
  try {
    const res = await fetch(`${config.base_url.replace(/\/+$/, "")}/send/text`, {
      method: "POST",
      headers: { token: config.api_key, "Content-Type": "application/json" },
      body: JSON.stringify({ number, text, delay: 1000 }),
      signal: AbortSignal.timeout(20000),
    });
    const r = await res.json().catch(() => ({}));
    return res.ok && !r.error ? null : String(r.error || r.message || `Erro ${res.status}`).slice(0, 300);
  } catch {
    return "Sem resposta do WhatsApp";
  }
}

export const podeReceber = (pessoas: Pessoa[], channels: string[]) => ({
  noApp: channels.includes("app") ? pessoas.filter((p) => p.app) : [],
  noWhats: channels.includes("whatsapp") ? pessoas.filter((p) => p.whatsapp) : [],
});

/** Grava o aviso, manda pelo app e coloca o WhatsApp na fila. */
// deno-lint-ignore no-explicit-any
export async function publicarAviso(admin: any, a: Aviso): Promise<{ erro: string; status: number } | { campaign: any; push: any; whatsapp: number; warning?: string }> {
  const { noApp, noWhats } = podeReceber(a.pessoas, a.channels);
  const { data: campaign, error } = await admin.from("notification_campaigns").insert({
    organization_id: a.organization_id, title: a.title, body: a.body, link: a.link || null, audience: a.audience, audience_filter: a.audience_filter ?? {}, channels: a.channels,
    audience_label: a.audience_label || null, recipients: a.pessoas.map((p) => p.id), sent_count: a.pessoas.length, created_by: a.created_by ?? null, automation_key: a.automation_key ?? null,
  }).select().single();
  if (error) return { erro: error.message, status: 400 };

  let push: Record<string, unknown> = { recipients: 0 };
  if (noApp.length) {
    const res = await fetch(`${Deno.env.get("SUPABASE_URL")}/functions/v1/send-push`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-internal-secret": Deno.env.get("PUSH_INTERNAL_SECRET")! },
      body: JSON.stringify({
        system: true, member_ids: noApp.map((p) => p.id), organization_id: a.organization_id,
        title: a.title, body: a.body, link: a.link || "/app/notificacoes", type: "manual", data: { campaign_id: campaign.id },
      }),
    });
    push = await res.json().catch(() => ({}));
    if (!res.ok) {
      await admin.from("notification_campaigns").delete().eq("id", campaign.id);
      return { erro: "O aviso não foi enviado: " + (push.error || "falha no envio pelo app"), status: 502 };
    }
  }
  if (noWhats.length) {
    const { error: erroFila } = await admin.from("notification_whatsapp").insert(noWhats.map((p) => ({ campaign_id: campaign.id, member_id: p.id, organization_id: a.organization_id, phone: p.whatsapp })));
    if (erroFila) return { campaign, push, whatsapp: 0, warning: "O WhatsApp não entrou na fila: " + erroFila.message };
  }
  return { campaign, push, whatsapp: noWhats.length };
}

/** Manda as próximas mensagens da fila de um aviso. */
// deno-lint-ignore no-explicit-any
export async function enviarFila(admin: any, c: { id: string; organization_id: string; title: string; body: string }, lote: number): Promise<{ erro: string } | { enviados: number; erros: number; pendentes: number }> {
  const config = await instancia(admin, c.organization_id);
  if (!config) return { erro: "O WhatsApp da cooperativa não está conectado" };
  const bloqueio = await checkLimit(admin, c.organization_id, "uazapi", lote);
  if (bloqueio) return { erro: bloqueio };
  const { data: fila, error } = await admin.rpc("aviso_whatsapp_proximos", { _campaign: c.id, _n: lote });
  if (error) return { erro: error.message };
  let enviados = 0, erros = 0;
  for (const [i, item] of (fila as { member_id: string; phone: string }[]).entries()) {
    // Intervalo entre mensagens, para o número da cooperativa não ser bloqueado
    if (i) await new Promise((r) => setTimeout(r, 3000 + Math.random() * 3000));
    const falha = await enviarWhatsApp(config, item.phone, `*${c.title}*\n\n${c.body}`);
    await admin.from("notification_whatsapp").update({ status: falha ? "erro" : "enviado", error: falha, sent_at: falha ? null : new Date().toISOString() }).eq("campaign_id", c.id).eq("member_id", item.member_id);
    await logUsage(admin, c.organization_id, "uazapi", "aviso", 1, !falha, falha ?? undefined);
    if (falha) erros++; else enviados++;
  }
  const { count } = await admin.from("notification_whatsapp").select("member_id", { count: "exact", head: true }).eq("campaign_id", c.id).eq("status", "pendente");
  return { enviados, erros, pendentes: count ?? 0 };
}
