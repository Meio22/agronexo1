// Admin endpoint to send manual notifications and read history
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { checkLimit, logUsage } from "../_shared/usage.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const ANON = Deno.env.get("SUPABASE_ANON_KEY")!;
const SERVICE = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const INTERNAL_SECRET = Deno.env.get("PUSH_INTERNAL_SECRET")!;

const admin = createClient(SUPABASE_URL, SERVICE);

function json(b: unknown, s = 200) {
  return new Response(JSON.stringify(b), { status: s, headers: { ...corsHeaders, "Content-Type": "application/json" } });
}

const LOTE = 4;

interface Instancia { base_url: string; api_key: string }
async function instancia(org: string): Promise<Instancia | null> {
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

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  const auth = req.headers.get("Authorization") || "";
  if (!auth) return json({ error: "Não autorizado" }, 401);
  const user = createClient(SUPABASE_URL, ANON, { global: { headers: { Authorization: auth } } });
  const { data: u } = await user.auth.getUser();
  if (!u?.user) return json({ error: "Não autorizado" }, 401);

  const url = new URL(req.url);
  const path = url.searchParams.get("path") || "";

  try {
    if (path === "history" && req.method === "GET") {
      const orgId = url.searchParams.get("organization_id");
      if (!orgId) return json({ error: "organization_id obrigatório" }, 400);
      const { data: hasAccess } = await user.rpc("user_has_org_access", { org_id: orgId });
      if (!hasAccess) return json({ error: "Sem acesso" }, 403);
      const { data, error } = await admin
        .from("notification_campaigns")
        .select("*")
        .eq("organization_id", orgId)
        .order("created_at", { ascending: false })
        .limit(100);
      if (error) return json({ error: error.message }, 400);
      return json({ campaigns: data || [] });
    }

    if (path === "send" && req.method === "POST") {
      const b = await req.json();
      const { organization_id, audience } = b;
      const title = String(b.title || "").trim().slice(0, 80), text = String(b.body || "").trim().slice(0, 700);
      const channels = (Array.isArray(b.channels) ? b.channels : ["app"]).filter((c: string) => c === "app" || c === "whatsapp");
      if (!organization_id || !title || !text || !audience) return json({ error: "Campos obrigatórios faltando" }, 400);
      if (!channels.length) return json({ error: "Escolha ao menos um canal" }, 400);

      // A própria consulta confere o acesso do usuário à cooperativa
      const filter = b.audience_filter || {};
      const { data: grupo, error: erroGrupo } = await user.rpc("aviso_destinatarios", {
        _org: organization_id, _tipo: audience, _valor: filter.value ?? filter.community_id ?? null, _ids: filter.member_ids ?? null,
      });
      if (erroGrupo) return json({ error: erroGrupo.message }, 400);
      const pessoas = grupo as { id: string; app: boolean; whatsapp: string | null }[];
      const noApp = channels.includes("app") ? pessoas.filter((p) => p.app) : [];
      const noWhats = channels.includes("whatsapp") ? pessoas.filter((p) => p.whatsapp) : [];
      if (!pessoas.length) return json({ error: "Nenhum cooperado neste grupo" }, 400);
      if (!noApp.length && !noWhats.length) return json({ error: "Ninguém deste grupo pode receber pelos canais escolhidos" }, 400);
      if (noWhats.length && !(await instancia(organization_id))) return json({ error: "O WhatsApp da cooperativa não está conectado" }, 400);

      const { data: campaign, error } = await admin.from("notification_campaigns").insert({
        organization_id, title, body: text, link: b.link || null, audience, audience_filter: filter, channels,
        audience_label: String(b.audience_label || "").slice(0, 200) || null,
        recipients: pessoas.map((p) => p.id), sent_count: pessoas.length, created_by: u.user.id,
      }).select().single();
      if (error) return json({ error: error.message }, 400);

      let push: Record<string, unknown> = { recipients: 0 };
      if (noApp.length) {
        const res = await fetch(`${SUPABASE_URL}/functions/v1/send-push`, {
          method: "POST",
          headers: { "Content-Type": "application/json", "x-internal-secret": INTERNAL_SECRET },
          body: JSON.stringify({
            system: true, member_ids: noApp.map((p) => p.id), organization_id,
            title, body: text, link: b.link || "/app/notificacoes", type: "manual",
            data: { campaign_id: campaign.id },
          }),
        });
        push = await res.json().catch(() => ({}));
        if (!res.ok) {
          await admin.from("notification_campaigns").delete().eq("id", campaign.id);
          return json({ error: "O aviso não foi enviado: " + (push.error || "falha no envio pelo app") }, 502);
        }
      }
      if (noWhats.length) {
        const { error: erroFila } = await admin.from("notification_whatsapp").insert(noWhats.map((p) => ({ campaign_id: campaign.id, member_id: p.id, organization_id, phone: p.whatsapp })));
        if (erroFila) return json({ ok: true, campaign, push, whatsapp: 0, warning: "O WhatsApp não entrou na fila: " + erroFila.message });
      }
      return json({ ok: true, campaign, push, whatsapp: noWhats.length });
    }

    // Manda as próximas mensagens da fila; a tela chama de novo até acabar
    if (path === "whatsapp" && req.method === "POST") {
      const { campaign_id } = await req.json();
      const { data: c } = await admin.from("notification_campaigns").select("id, organization_id, title, body").eq("id", campaign_id).maybeSingle();
      if (!c) return json({ error: "Aviso não encontrado" }, 404);
      const { data: hasAccess } = await user.rpc("user_has_org_access", { org_id: c.organization_id });
      if (!hasAccess) return json({ error: "Aviso não encontrado" }, 404);
      const config = await instancia(c.organization_id);
      if (!config) return json({ error: "O WhatsApp da cooperativa não está conectado" }, 400);
      const bloqueio = await checkLimit(admin, c.organization_id, "uazapi", LOTE);
      if (bloqueio) return json({ error: bloqueio }, 400);

      const { data: fila, error } = await admin.rpc("aviso_whatsapp_proximos", { _campaign: c.id, _n: LOTE });
      if (error) return json({ error: error.message }, 400);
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
      return json({ ok: true, enviados, erros, pendentes: count ?? 0 });
    }

    return json({ error: "Endpoint não encontrado" }, 404);
  } catch (e) {
    return json({ error: "Erro interno", detail: String(e) }, 500);
  }
});
