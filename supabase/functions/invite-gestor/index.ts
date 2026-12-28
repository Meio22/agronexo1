// Convida, reenvia o convite e tira o acesso de Gestores do Sistema. Só um gestor chama.
// A pessoa vira gestora no banco quando cria a senha (trigger on_gestor_invite_password).
import { createClient } from "npm:@supabase/supabase-js@2";
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { z } from "npm:zod@3";
import { erroConvite } from "../_shared/erroConvite.ts";

const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });
const Body = z.discriminatedUnion("action", [
  z.object({ action: z.literal("invite"), name: z.string().trim().min(2).max(120), email: z.string().trim().toLowerCase().email().max(255), origin: z.string().url() }),
  z.object({ action: z.literal("resend"), inviteId: z.string().uuid(), origin: z.string().url() }),
  z.object({ action: z.literal("cancel"), inviteId: z.string().uuid() }),
  z.object({ action: z.literal("remove"), userId: z.string().uuid() }),
]);
const REMOCAO: Record<string, [string, number]> = {
  sem_permissao: ["Acesso restrito ao Gestor do Sistema", 403],
  voce_mesmo: ["Você não pode remover o seu próprio acesso.", 409],
  ja_aceito: ["Este convite já foi aceito. Atualize a lista e use Remover acesso.", 409],
  nao_encontrado: ["Este gestor ou convite não existe mais. Atualize a lista.", 404],
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  try {
    const auth = req.headers.get("Authorization");
    if (!auth) return json({ error: "Não autorizado" }, 401);
    const url = Deno.env.get("SUPABASE_URL")!;
    const uc = createClient(url, Deno.env.get("SUPABASE_ANON_KEY")!, { global: { headers: { Authorization: auth } } });
    const { data: { user } } = await uc.auth.getUser(auth.replace(/^Bearer\s+/i, ""));
    if (!user) return json({ error: "Sua sessão expirou. Entre de novo." }, 401);
    // Consulta como o próprio usuário: também recusa quem ainda não confirmou o código de acesso
    const { data: isMgr } = await uc.rpc("is_system_manager");
    if (isMgr !== true) return json({ error: "Acesso restrito ao Gestor do Sistema" }, 403);

    const parsed = Body.safeParse(await req.json().catch(() => null));
    if (!parsed.success) return json({ error: "Preencha o nome completo e um e-mail válido." }, 400);
    const p = parsed.data;
    const sb = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false, autoRefreshToken: false } });

    if (p.action === "cancel" || p.action === "remove") {
      const { data, error } = await sb.rpc("remover_gestor", { _ator: user.id, _alvo: p.action === "remove" ? p.userId : null, _convite: p.action === "cancel" ? p.inviteId : null });
      if (error) throw error;
      if (data === "ok") return json({ success: true });
      const [msg, status] = REMOCAO[data] ?? ["Não foi possível concluir. Tente de novo.", 500];
      return json({ error: msg }, status);
    }

    // APP_URL (secret opcional) fixa o endereço publicado; sem ele, vale o endereço em que o gestor está
    const redirectTo = `${(Deno.env.get("APP_URL") || p.origin).replace(/\/+$/, "")}/definir-senha`;
    const enviar = (name: string, email: string) =>
      sb.auth.admin.inviteUserByEmail(email, { redirectTo, data: { name, role: "system_manager", must_change_password: true } });

    if (p.action === "resend") {
      const { data: inv, error } = await sb.from("gestor_invites").select("id, name, email, status, user_id").eq("id", p.inviteId).maybeSingle();
      if (error) throw error;
      if (!inv) return json({ error: REMOCAO.nao_encontrado[0] }, 404);
      if (inv.status === "aceito") return json({ error: "Esta pessoa já criou a senha e tem acesso." }, 409);
      let { data: sent, error: sendErr } = await enviar(inv.name, inv.email);
      let userId = sent?.user?.id ?? null;
      // Já abriu um link antes, mas não criou a senha: o Supabase não reenvia convite para e-mail confirmado,
      // então vai o e-mail de redefinição, que leva à mesma tela.
      if (sendErr && inv.user_id && erroConvite(sendErr).status === 409) {
        ({ error: sendErr } = await sb.auth.resetPasswordForEmail(inv.email, { redirectTo }));
        userId = inv.user_id;
      }
      if (sendErr || !userId) {
        const f = falha(sendErr);
        await sb.from("gestor_invites").update({ last_error: f.error }).eq("id", inv.id).neq("status", "aceito");
        return json({ error: f.error }, f.status);
      }
      const { error: saveErr } = await sb.from("gestor_invites")
        .update({ user_id: userId, status: "enviado", sent_at: new Date().toISOString(), last_error: null, invited_by: user.id }).eq("id", inv.id).neq("status", "aceito");
      if (saveErr) throw saveErr;
      return json({ success: true, email: inv.email });
    }

    const { name, email } = p;
    const [conta, convite] = await Promise.all([
      sb.from("profiles").select("user_id").eq("email", email).limit(1),
      sb.from("gestor_invites").select("id").eq("email", email).neq("status", "aceito").limit(1),
    ]);
    if (conta.error || convite.error) throw conta.error || convite.error;
    if (convite.data!.length) return json({ error: PENDENTE }, 409);
    const existente = conta.data![0]?.user_id;
    if (existente) {
      const { data: papel, error } = await sb.from("user_roles").select("id").eq("user_id", existente).eq("role", "system_manager").limit(1);
      if (error) throw error;
      return json({ error: papel!.length ? "Este e-mail já está cadastrado como gestor." : OUTRO_PERFIL }, 409);
    }

    const { data: novo, error: insErr } = await sb.from("gestor_invites").insert({ name, email, invited_by: user.id }).select("id").single();
    if (insErr?.code === "23505") return json({ error: PENDENTE }, 409);
    if (insErr) throw insErr;
    const desfazer = () => sb.from("gestor_invites").delete().eq("id", novo.id);

    const { data: sent, error: sendErr } = await enviar(name, email);
    if (sendErr || !sent?.user) {
      await desfazer();
      const f = falha(sendErr);
      return json({ error: f.error }, f.status);
    }
    const { error: saveErr } = await sb.from("gestor_invites").update({ user_id: sent.user.id, status: "enviado", sent_at: new Date().toISOString() }).eq("id", novo.id);
    if (saveErr) {
      // Sem o registro o link não daria acesso a nada: desfaz tudo
      await desfazer();
      await sb.auth.admin.deleteUser(sent.user.id);
      throw saveErr;
    }
    return json({ success: true, email });
  } catch (e) {
    console.error(e);
    return json({ error: "Não foi possível concluir agora. Tente de novo." }, 500);
  }
});

const PENDENTE = "Este e-mail já tem um convite pendente. Use Reenviar convite na lista.";
const OUTRO_PERFIL = "Este e-mail já tem cadastro no sistema com outro perfil. Use outro e-mail para o gestor.";

function falha(e: { code?: string; message?: string; status?: number } | null) {
  console.error("convite gestor", e?.code, e?.message);
  const f = erroConvite(e || {});
  return f.status === 409 ? { ...f, error: OUTRO_PERFIL } : f;
}
