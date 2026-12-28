// Convida (ou convida de novo) o usuário master de uma cooperativa. Só o gestor do sistema chama.
// O vínculo com a cooperativa acontece no banco quando a pessoa cria a senha (trigger on_master_invite_password).
import { createClient } from "npm:@supabase/supabase-js@2";
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { z } from "npm:zod@3";
import { erroConvite } from "../_shared/erroConvite.ts";

const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });
const Body = z.object({
  organizationId: z.string().uuid(),
  name: z.string().trim().min(2).max(120),
  email: z.string().trim().toLowerCase().email().max(255),
  origin: z.string().url(),
});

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
    if (!parsed.success) return json({ error: "Preencha o nome completo e um e-mail válido." }, 400);
    const { organizationId, name, email, origin } = parsed.data;
    const sb = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false, autoRefreshToken: false } });

    const [org, owner, prev, prof] = await Promise.all([
      sb.from("organizations").select("name, is_active").eq("id", organizationId).maybeSingle(),
      sb.from("user_organizations").select("id").eq("organization_id", organizationId).eq("role", "owner").limit(1),
      sb.from("master_invites").select("user_id, email, status").eq("organization_id", organizationId).maybeSingle(),
      sb.from("profiles").select("user_id").eq("email", email).limit(1),
    ]);
    const lido = org.error || owner.error || prev.error || prof.error;
    if (lido) throw lido;
    if (!org.data) return json({ error: "Cooperativa não encontrada" }, 404);
    if (!org.data.is_active) return json({ error: "Esta cooperativa está inativa. Ative-a antes de convidar." }, 409);
    if (owner.data!.length) return json({ error: "Esta cooperativa já tem um usuário master ativo." }, 409);

    // Conta criada por um convite anterior desta cooperativa e ainda não aceita
    const pendingId = prev.data && prev.data.status !== "aceito" ? prev.data.user_id : null;
    const existing = prof.data![0]?.user_id ?? null;
    if (existing && existing !== pendingId) return json(erroBody("email_exists"), 409);

    const save = (row: Record<string, unknown>) => sb.from("master_invites").upsert({ organization_id: organizationId, ...row }, { onConflict: "organization_id" });
    // Sem convite anterior, registra como pendente antes de enviar: se o envio falhar, a tela mostra o que houve
    if (!pendingId) {
      const { error } = await save({ name, email, status: "pendente", user_id: null, sent_at: null, accepted_at: null, last_error: null, invited_by: user.id });
      if (error) throw error;
    }

    // APP_URL (secret opcional) fixa o endereço publicado; sem ele, vale o endereço em que o gestor está
    const redirectTo = `${(Deno.env.get("APP_URL") || origin).replace(/\/+$/, "")}/definir-senha`;
    let { data: sent, error: sendErr } = await sb.auth.admin.inviteUserByEmail(email, {
      redirectTo,
      data: { name, role: "master_cooperativa", cooperativa_id: organizationId, cooperativa_nome: org.data.name },
    });
    let userId = sent?.user?.id ?? null;

    // Já abriu um link antes, mas não criou a senha: o Supabase não reenvia convite para e-mail confirmado,
    // então vai o e-mail de redefinição, que leva à mesma tela.
    if (sendErr && existing && erroConvite(sendErr).status === 409) {
      ({ error: sendErr } = await sb.auth.resetPasswordForEmail(email, { redirectTo }));
      userId = existing;
    }
    if (sendErr || !userId) {
      console.error("convite", sendErr?.code, sendErr?.message);
      const f = erroConvite(sendErr || {});
      await sb.from("master_invites").update({ last_error: f.error }).eq("organization_id", organizationId);
      return json({ error: f.error }, f.status);
    }

    const { error: saveErr } = await save({ name, email, status: "enviado", user_id: userId, sent_at: new Date().toISOString(), accepted_at: null, last_error: null, invited_by: user.id });
    if (saveErr) {
      // Sem o registro o link não daria acesso a nada: desfaz a conta recém-criada
      if (!existing) await sb.auth.admin.deleteUser(userId);
      throw saveErr;
    }
    // E-mail corrigido: a conta do endereço antigo perde a validade junto com o link
    if (pendingId && pendingId !== userId) {
      const { error } = await sb.auth.admin.deleteUser(pendingId);
      if (error) console.error("remover convite antigo", error.message);
    }
    return json({ success: true, email });
  } catch (e) {
    console.error(e);
    return json({ error: "Não foi possível enviar o convite agora. Tente de novo." }, 500);
  }
});

function erroBody(code: string) { return { error: erroConvite({ code }).error }; }
