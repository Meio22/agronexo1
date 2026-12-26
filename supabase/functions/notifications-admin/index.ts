// Admin endpoint to send manual notifications and read history
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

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
      const body = await req.json();
      const { organization_id, title, body: text, link, audience, audience_filter } = body;
      if (!organization_id || !title || !text || !audience) return json({ error: "Campos obrigatórios faltando" }, 400);
      const { data: hasAccess } = await user.rpc("user_has_org_access", { org_id: organization_id });
      if (!hasAccess) return json({ error: "Sem acesso" }, 403);

      // Resolve audience -> member_ids
      let query = admin.from("members").select("id").eq("organization_id", organization_id).eq("status", "active");
      if (audience === "community" && audience_filter?.community_id) {
        query = query.eq("community_id", audience_filter.community_id);
      } else if (audience === "members" && Array.isArray(audience_filter?.member_ids) && audience_filter.member_ids.length) {
        query = query.in("id", audience_filter.member_ids);
      } else if (audience !== "all") {
        return json({ error: "Audiência inválida" }, 400);
      }
      const { data: members } = await query;
      const memberIds = (members || []).map((m: any) => m.id);
      if (!memberIds.length) return json({ error: "Nenhum destinatário encontrado" }, 400);

      // Record campaign
      const { data: campaign } = await admin.from("notification_campaigns").insert({
        organization_id, title, body: text, link: link || null, audience,
        audience_filter: audience_filter || {}, sent_count: memberIds.length,
        created_by: u.user.id,
      }).select().single();

      // Fire send-push (system call, internal HMAC)
      const res = await fetch(`${SUPABASE_URL}/functions/v1/send-push`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-internal-secret": INTERNAL_SECRET },
        body: JSON.stringify({
          system: true, member_ids: memberIds, organization_id,
          title, body: text, link: link || "/app", type: "manual",
          data: { campaign_id: campaign?.id },
        }),
      });
      const result = await res.json().catch(() => ({}));
      return json({ ok: true, campaign, push: result });
    }

    return json({ error: "Endpoint não encontrado" }, 404);
  } catch (e) {
    return json({ error: "Erro interno", detail: String(e) }, 500);
  }
});
