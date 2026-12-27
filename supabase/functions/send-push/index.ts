import { sendOne } from "../_shared/webpush.ts";
// Web Push sender (VAPID) — no Firebase
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-internal-secret",
};

const VAPID_PUBLIC = Deno.env.get("VAPID_PUBLIC_KEY")!;
const VAPID_PRIVATE = Deno.env.get("VAPID_PRIVATE_KEY")!;
const VAPID_SUBJECT = Deno.env.get("VAPID_SUBJECT") || "mailto:contato@coopergestao.app";
const INTERNAL_SECRET = Deno.env.get("PUSH_INTERNAL_SECRET")!;
const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);


function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Método não permitido" }, 405);

  let payload: any;
  try { payload = await req.json(); } catch { return json({ error: "JSON inválido" }, 400); }

  const { member_ids, organization_id, title, body, link, type, data, system } = payload || {};
  if (!Array.isArray(member_ids) || !member_ids.length || !organization_id || !title || !body) {
    return json({ error: "Campos obrigatórios faltando" }, 400);
  }

  // Authorization: either internal HMAC (from DB trigger) or a logged-in user with org access
  if (system) {
    const provided = req.headers.get("x-internal-secret");
    if (provided !== INTERNAL_SECRET) return json({ error: "Não autorizado" }, 401);
  } else {
    const authHeader = req.headers.get("Authorization") || "";
    const token = authHeader.replace(/^Bearer\s+/i, "");
    if (!token) return json({ error: "Não autorizado" }, 401);
    const userClient = createClient(SUPABASE_URL, Deno.env.get("SUPABASE_ANON_KEY")!, {
      global: { headers: { Authorization: authHeader } },
    });
    const { data: userData } = await userClient.auth.getUser();
    if (!userData?.user) return json({ error: "Não autorizado" }, 401);
    const { data: hasAccess } = await userClient.rpc("user_has_org_access", { org_id: organization_id });
    if (!hasAccess) return json({ error: "Sem acesso à organização" }, 403);
  }

  // Só cooperados desta cooperativa. Em lotes: uma lista longa não cabe no endereço da consulta.
  const pedidos = [...new Set(member_ids.map(String))];
  const lotes = Array.from({ length: Math.ceil(pedidos.length / 100) }, (_, i) => pedidos.slice(i * 100, (i + 1) * 100));
  const ids: string[] = [];
  const tokens: { id: string; token: string }[] = [];
  for (const lote of lotes) {
    const [m, t] = await Promise.all([
      supabase.from("members").select("id").eq("organization_id", organization_id).in("id", lote),
      supabase.from("member_push_tokens").select("id, token, members!inner(organization_id)").eq("members.organization_id", organization_id).in("member_id", lote),
    ]);
    if (m.error) return json({ error: m.error.message }, 500);
    ids.push(...(m.data || []).map((x: { id: string }) => x.id));
    tokens.push(...((t.data || []) as unknown as { id: string; token: string }[]));
  }
  if (!ids.length) return json({ error: "Nenhum destinatário encontrado" }, 400);

  // 1) Insert in-app notifications
  const { error: insertError } = await supabase.from("member_notifications").insert(ids.map((mid) => ({
    organization_id,
    member_id: mid,
    title,
    body,
    type: type || "system",
    link: link || null,
    data: data || {},
  })));
  if (insertError) return json({ error: insertError.message }, 500);

  // 2) Push no celular de quem ativou
  let sent = 0, failed = 0;
  const stalePruneIds: string[] = [];
  const pushPayload = JSON.stringify({ title, body, link: link || "/", data: data || {} });
  const enviar = async (row: { id: string; token: string }) => {
    let sub: any;
    try { sub = JSON.parse(row.token); } catch { stalePruneIds.push(row.id); return; }
    try {
      const { ok, status } = await sendOne(sub, pushPayload);
      if (ok) sent++;
      else {
        failed++;
        if (status === 404 || status === 410) stalePruneIds.push(row.id);
      }
    } catch (e) {
      failed++;
      console.error("Push send error:", e);
    }
  };
  for (let i = 0; i < tokens.length; i += 20) await Promise.all(tokens.slice(i, i + 20).map(enviar));

  if (stalePruneIds.length) {
    await supabase.from("member_push_tokens").delete().in("id", stalePruneIds);
  }

  return json({ ok: true, recipients: ids.length, sent, failed, pruned: stalePruneIds.length });
});
