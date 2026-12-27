import { createClient } from "npm:@supabase/supabase-js@2";
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { z } from "npm:zod@3";

const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });
const SERVICES = ["deepseek", "linkfy", "uazapi", "notaas", "app_cooperado"] as const;
const opt = z.string().trim().max(255).optional().nullable();

const Body = z.object({
  org: z.object({
    name: z.string().trim().min(2).max(200),
    slug: z.string().trim().toLowerCase().regex(/^[a-z0-9][a-z0-9-]{1,38}[a-z0-9]$/, "Endereço inválido"),
    org_type: z.enum(["cooperativa", "associacao", "prefeitura"]).default("cooperativa"),
    cnpj: opt, address: opt, city: opt, state: z.string().trim().max(2).optional().nullable(),
    zip_code: opt, phone: opt, email: opt, logo_url: z.string().url().optional().nullable().or(z.literal("")),
  }),
  admin: z.object({ name: z.string().trim().min(2).max(120), email: z.string().trim().email(), password: z.string().min(8).max(72) }).nullish(), // vazio = o master entra por convite (função convidar-master)
  limits: z.array(z.object({ service: z.enum(SERVICES), enabled: z.boolean(), monthly_limit: z.number().int().min(0).nullable() })).default([]),
});

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  try {
    const auth = req.headers.get("Authorization");
    if (!auth) return json({ error: "Não autorizado" }, 401);
    const url = Deno.env.get("SUPABASE_URL")!;
    const userClient = createClient(url, Deno.env.get("SUPABASE_ANON_KEY")!, { global: { headers: { Authorization: auth } } });
    const { data: { user } } = await userClient.auth.getUser();
    if (!user) return json({ error: "Não autenticado" }, 401);
    const { data: isMgr } = await userClient.rpc("is_system_manager");
    if (!isMgr) return json({ error: "Acesso restrito ao Gestor do Sistema" }, 403);

    const parsed = Body.safeParse(await req.json());
    if (!parsed.success) return json({ error: "Dados inválidos", details: parsed.error.flatten().fieldErrors }, 400);
    const { org, admin, limits } = parsed.data;
    const sb = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });

    const { data: dup } = await sb.from("organizations").select("id").eq("slug", org.slug).maybeSingle();
    if (dup) return json({ error: "Esse endereço (link) já está em uso por outra cooperativa." }, 409);

    const clean = Object.fromEntries(Object.entries(org).map(([k, v]) => [k, v === "" ? null : v]));
    const { data: created, error: orgErr } = await sb.from("organizations").insert({ ...clean, is_active: true }).select("id").single();
    if (orgErr || !created) return json({ error: orgErr?.message || "Falha ao criar cooperativa" }, 400);
    const orgId = created.id;

    const rollback = async (userId?: string) => {
      if (userId) await sb.auth.admin.deleteUser(userId);
      await sb.from("organizations").delete().eq("id", orgId);
    };

    let userId: string | undefined;
    if (admin) {
      const { data: u, error: uErr } = await sb.auth.admin.createUser({
        email: admin.email, password: admin.password, email_confirm: true, user_metadata: { name: admin.name, must_change_password: true },
      });
      if (uErr || !u.user) { await rollback(); return json({ error: uErr?.message?.includes("already") ? "Já existe um usuário com esse e-mail." : (uErr?.message || "Falha ao criar administrador") }, 400); }
      userId = u.user.id;

      await new Promise((r) => setTimeout(r, 600));
      await sb.from("profiles").update({ name: admin.name, organization_id: orgId, role: "user" }).eq("user_id", userId);
      const { error: linkErr } = await sb.from("user_organizations").insert({ user_id: userId, organization_id: orgId, role: "owner", is_default: true });
      if (linkErr) { await rollback(userId); return json({ error: "Falha ao vincular administrador: " + linkErr.message }, 400); }
    }

    if (limits.length) {
      const { error: lErr } = await sb.from("organization_api_limits").insert(limits.map((l) => ({ ...l, organization_id: orgId })));
      if (lErr) { await rollback(userId); return json({ error: "Falha ao salvar limites: " + lErr.message }, 400); }
    }
    return json({ success: true, organization_id: orgId, slug: org.slug });
  } catch (e) {
    console.error(e);
    return json({ error: e instanceof Error ? e.message : "Erro interno" }, 500);
  }
});
