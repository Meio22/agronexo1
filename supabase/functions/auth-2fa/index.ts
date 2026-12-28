// Verificação em duas etapas: envia e confere o código de 6 dígitos. O código nunca volta na resposta nem vai para o log.
import { createClient } from "npm:@supabase/supabase-js@2";
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { z } from "npm:zod@3";
import { emailConfigurado, enviarEmail } from "../_shared/email.ts";
import { codigoEmail, gerarCodigo, hashCodigo, iguais, mascararEmail, REENVIO_SEG } from "../_shared/otp.ts";
import { sessaoDoToken } from "../_shared/callerAuth.ts";

const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });
const Body = z.discriminatedUnion("action", [
  z.object({ action: z.literal("send") }),
  z.object({ action: z.literal("verify"), code: z.string().regex(/^\d{6}$/) }),
]);
const LIMITE = "Limite de tentativas excedido. Solicite um novo código.";
const EXPIRADO = "Código expirado. Solicite um novo código.";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  try {
    const url = Deno.env.get("SUPABASE_URL")!, service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const token = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
    const sb = createClient(url, service, { auth: { persistSession: false, autoRefreshToken: false } });
    const { data: { user } } = token ? await sb.auth.getUser(token) : { data: { user: null } };
    // O login foi conferido acima; a sessão sai do mesmo token
    const sessao = user && sessaoDoToken(token);
    if (!user?.email || !sessao) return json({ error: "Sua sessão expirou. Entre novamente." }, 401);

    const p = Body.safeParse(await req.json().catch(() => null));
    if (!p.success) return json({ error: "Digite os 6 números do código." }, 400);
    const segredo = Deno.env.get("OTP_SECRET")?.trim() || service;

    if (p.data.action === "send") {
      if (!emailConfigurado()) return json({ error: "O envio de e-mail não está configurado. Fale com o suporte." }, 503);
      const codigo = gerarCodigo();
      const { data: r, error } = await sb.rpc("criar_codigo_2fa", { _user: user.id, _hash: await hashCodigo(segredo, user.id, codigo) });
      if (error) throw error;
      const maskedEmail = mascararEmail(user.email);
      if (r.espera) {
        return json({
          error: r.limite ? `Muitos códigos pedidos. Tente de novo em ${Math.ceil(r.espera / 60)} minutos.` : `Aguarde ${r.espera} segundos para pedir outro código.`,
          retryAfter: r.espera, maskedEmail,
        }, 429);
      }
      const { data: perfil } = await sb.from("profiles").select("name").eq("user_id", user.id).maybeSingle();
      try {
        await enviarEmail({ to: user.email, ...codigoEmail(perfil?.name || "", codigo) });
      } catch (e) {
        // Código que não saiu não conta: a pessoa pode tentar de novo na hora
        await sb.from("auth_2fa_codes").delete().eq("id", r.id);
        const { code, response } = e as { code?: string; response?: string };
        // Motivo dado pelo servidor de e-mail, sem endereços nem números de 6 dígitos
        console.error("auth-2fa: e-mail não saiu:", code ?? "erro", (response ?? "").replace(/[^\s<>@]+@[^\s<>]+/g, "[e-mail]").replace(/\b\d{6}\b/g, "[n]").slice(0, 300));
        return json({ error: "Não foi possível enviar o e-mail com o código. Tente de novo em instantes." }, 502);
      }
      return json({ success: true, maskedEmail, cooldownSeconds: REENVIO_SEG });
    }

    const { data: t, error } = await sb.rpc("tentar_codigo_2fa", { _user: user.id });
    if (error) throw error;
    if (t.erro) return json({ error: t.erro === "limite" ? LIMITE : EXPIRADO, novoCodigo: true }, 400);
    if (!iguais(await hashCodigo(segredo, user.id, p.data.code), t.hash)) {
      return t.restantes > 0
        ? json({ error: `Código incorreto. ${t.restantes === 1 ? "Resta 1 tentativa" : `Restam ${t.restantes} tentativas`}.`, restantes: t.restantes }, 400)
        : json({ error: LIMITE, novoCodigo: true }, 400);
    }
    const { data: ok, error: e2 } = await sb.rpc("concluir_2fa", { _user: user.id, _codigo: t.id, _sessao: sessao });
    if (e2) throw e2;
    return ok ? json({ success: true }) : json({ error: EXPIRADO, novoCodigo: true }, 400);
  } catch (e) {
    console.error("auth-2fa:", (e as Error).message);
    return json({ error: "Não foi possível concluir agora. Tente de novo." }, 500);
  }
});
