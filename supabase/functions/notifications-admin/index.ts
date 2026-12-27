// Admin endpoint to send manual notifications and read history
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { enviarFila, instancia, podeReceber, publicarAviso, type Pessoa } from "../_shared/avisos.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const ANON = Deno.env.get("SUPABASE_ANON_KEY")!;
const SERVICE = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

const admin = createClient(SUPABASE_URL, SERVICE);

function json(b: unknown, s = 200) {
  return new Response(JSON.stringify(b), { status: s, headers: { ...corsHeaders, "Content-Type": "application/json" } });
}

const LOTE = 4;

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
      const pessoas = grupo as Pessoa[];
      const { noApp, noWhats } = podeReceber(pessoas, channels);
      if (!pessoas.length) return json({ error: "Nenhum cooperado neste grupo" }, 400);
      if (!noApp.length && !noWhats.length) return json({ error: "Ninguém deste grupo pode receber pelos canais escolhidos" }, 400);
      if (noWhats.length && !(await instancia(admin, organization_id))) return json({ error: "O WhatsApp da cooperativa não está conectado" }, 400);

      const r = await publicarAviso(admin, {
        organization_id, title, body: text, link: b.link, audience, audience_filter: filter, audience_label: String(b.audience_label || "").slice(0, 200), channels, pessoas, created_by: u.user.id,
      });
      return "erro" in r ? json({ error: r.erro }, r.status) : json({ ok: true, ...r });
    }

    // Manda as próximas mensagens da fila; a tela chama de novo até acabar
    if (path === "whatsapp" && req.method === "POST") {
      const { campaign_id } = await req.json();
      const { data: c } = await admin.from("notification_campaigns").select("id, organization_id, title, body").eq("id", campaign_id).maybeSingle();
      if (!c) return json({ error: "Aviso não encontrado" }, 404);
      const { data: hasAccess } = await user.rpc("user_has_org_access", { org_id: c.organization_id });
      if (!hasAccess) return json({ error: "Aviso não encontrado" }, 404);
      const r = await enviarFila(admin, c, LOTE);
      return "erro" in r ? json({ error: r.erro }, 400) : json({ ok: true, ...r });
    }

    return json({ error: "Endpoint não encontrado" }, 404);
  } catch (e) {
    return json({ error: "Erro interno", detail: String(e) }, 500);
  }
});
