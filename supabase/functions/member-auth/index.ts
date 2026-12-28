import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { sessaoLiberada } from "../_shared/callerAuth.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const SECRET = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

function normalizeCpf(v: string) {
  return (v || "").replace(/\D/g, "");
}

async function sha256Hex(str: string): Promise<string> {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(str));
  return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, "0")).join("");
}

async function hashPassword(memberId: string, password: string): Promise<string> {
  return await sha256Hex(`${memberId}:${password}:coopapp-v1`);
}

async function hmac(payload: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(SECRET),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const sig = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(payload));
  return Array.from(new Uint8Array(sig)).map((b) => b.toString(16).padStart(2, "0")).join("");
}

async function makeToken(memberId: string, organizationId: string): Promise<string> {
  const exp = Date.now() + 1000 * 60 * 60 * 24 * 30; // 30 dias
  const body = `${memberId}.${organizationId}.${exp}`;
  const sig = await hmac(body);
  return btoa(`${body}.${sig}`);
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    );

    const url = new URL(req.url);
    const action = url.searchParams.get("action") || "login";
    const body = await req.json().catch(() => ({}));

    if (action === "login") {
      const cpf = normalizeCpf(body.cpf || "");
      const password = String(body.password || "");
      const requestedOrgId = body.organization_id ? String(body.organization_id) : null;
      if (!cpf || !password) {
        return new Response(JSON.stringify({ error: "CPF e senha são obrigatórios" }),
          { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } });
      }

      const formatted = cpf.length === 11
        ? `${cpf.slice(0,3)}.${cpf.slice(3,6)}.${cpf.slice(6,9)}-${cpf.slice(9,11)}`
        : cpf;

      let query = supabase
        .from("members")
        .select("id, name, cpf, photo_url, organization_id, app_password_hash")
        .in("cpf", [cpf, formatted]);
      if (requestedOrgId) query = query.eq("organization_id", requestedOrgId);
      const { data: member } = await query.maybeSingle();

      if (!member || !member.app_password_hash || !member.organization_id) {
        return new Response(JSON.stringify({ error: "CPF ou senha inválidos" }),
          { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } });
      }

      if (requestedOrgId && member.organization_id !== requestedOrgId) {
        return new Response(JSON.stringify({ error: "CPF não pertence a esta cooperativa" }),
          { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } });
      }

      const expected = await hashPassword(member.id, password);
      if (expected !== member.app_password_hash) {
        return new Response(JSON.stringify({ error: "CPF ou senha inválidos" }),
          { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } });
      }

      await supabase.from("members").update({ app_last_login_at: new Date().toISOString() }).eq("id", member.id);

      const token = await makeToken(member.id, member.organization_id);
      return new Response(JSON.stringify({
        token,
        member: {
          id: member.id,
          name: member.name,
          cpf: member.cpf,
          photo_url: member.photo_url,
          organization_id: member.organization_id,
        },
      }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }

    if (action === "set-password") {
      // Admin-only: requires Authorization header from an authenticated admin user
      const authHeader = req.headers.get("Authorization") || "";
      const jwt = authHeader.replace("Bearer ", "");
      if (!jwt) {
        return new Response(JSON.stringify({ error: "Não autorizado" }),
          { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } });
      }
      const userClient = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, {
        global: { headers: { Authorization: `Bearer ${jwt}` } },
      });
      const { data: userData } = await userClient.auth.getUser();
      if (!userData?.user || !(await sessaoLiberada(jwt))) {
        return new Response(JSON.stringify({ error: "Não autorizado" }),
          { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } });
      }

      const memberId = String(body.member_id || "");
      const password = String(body.password || "");
      if (!memberId || password.length < 4) {
        return new Response(JSON.stringify({ error: "Senha deve ter no mínimo 4 caracteres" }),
          { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } });
      }

      const { data: member } = await supabase
        .from("members").select("id, organization_id").eq("id", memberId).maybeSingle();
      if (!member?.organization_id) {
        return new Response(JSON.stringify({ error: "Membro não encontrado" }),
          { status: 404, headers: { ...corsHeaders, "Content-Type": "application/json" } });
      }

      // Verify the caller has admin access to this org
      const { data: hasRole } = await supabase.rpc("has_org_role", {
        org_id: member.organization_id, required_role: "admin",
      });
      // Note: rpc above runs as service_role and ignores auth.uid; do a manual check instead:
      const { data: uo } = await supabase
        .from("user_organizations")
        .select("role")
        .eq("user_id", userData.user.id)
        .eq("organization_id", member.organization_id)
        .maybeSingle();
      if (!uo || !["owner", "admin"].includes(uo.role)) {
        return new Response(JSON.stringify({ error: "Sem permissão" }),
          { status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" } });
      }

      const { data: atual } = await supabase.from("members").select("app_password_hash").eq("id", memberId).maybeSingle();
      if (!atual?.app_password_hash) {
        const { data: lim } = await supabase.from("organization_api_limits").select("enabled,monthly_limit")
          .eq("organization_id", member.organization_id).eq("service", "app_cooperado").maybeSingle();
        if (lim && (!lim.enabled || lim.monthly_limit !== null)) {
          const { count } = await supabase.from("members").select("id", { count: "exact", head: true })
            .eq("organization_id", member.organization_id).not("app_password_hash", "is", null);
          if (!lim.enabled || (count || 0) >= lim.monthly_limit) {
            return new Response(JSON.stringify({ error: lim.enabled ? `Limite de ${lim.monthly_limit} cooperados no app atingido. Fale com o gestor do sistema.` : "App do cooperado não liberado para esta cooperativa." }),
              { status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" } });
          }
        }
      }

      const hash = await hashPassword(memberId, password);
      await supabase.from("members").update({
        app_password_hash: hash,
        app_password_set_at: new Date().toISOString(),
      }).eq("id", memberId);

      return new Response(JSON.stringify({ ok: true }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }

    if (action === "change-password") {
      const token = String(body.token || "");
      const oldPassword = String(body.old_password || "");
      const newPassword = String(body.new_password || "");
      if (!token || !oldPassword || newPassword.length < 4) {
        return new Response(JSON.stringify({ error: "Dados inválidos" }),
          { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } });
      }
      const decoded = atob(token);
      const [memberId, orgId, expStr, sig] = decoded.split(".");
      const valid = await hmac(`${memberId}.${orgId}.${expStr}`);
      if (sig !== valid || Date.now() > Number(expStr)) {
        return new Response(JSON.stringify({ error: "Sessão expirada" }),
          { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } });
      }
      const { data: m } = await supabase.from("members").select("app_password_hash").eq("id", memberId).maybeSingle();
      const expected = await hashPassword(memberId, oldPassword);
      if (!m || expected !== m.app_password_hash) {
        return new Response(JSON.stringify({ error: "Senha atual incorreta" }),
          { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } });
      }
      const newHash = await hashPassword(memberId, newPassword);
      await supabase.from("members").update({
        app_password_hash: newHash,
        app_password_set_at: new Date().toISOString(),
      }).eq("id", memberId);
      return new Response(JSON.stringify({ ok: true }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }

    return new Response(JSON.stringify({ error: "Ação inválida" }),
      { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } });
  } catch (e) {
    return new Response(JSON.stringify({ error: "Erro interno", detail: String(e) }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } });
  }
});
