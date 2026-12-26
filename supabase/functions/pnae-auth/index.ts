import { signPnaeToken } from "../_shared/pnaeToken.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const { email, senha } = await req.json();

    const normalizedEmail = typeof email === "string" ? email.toLowerCase().trim() : "";
    const submittedPassword = typeof senha === "string" ? senha : "";
    const trimmedPassword = submittedPassword.trim();

    if (!normalizedEmail || !trimmedPassword) {
      return new Response(
        JSON.stringify({ error: "Email e senha são obrigatórios" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
    );

    // 1) Try pnae_usuarios first
    const { data: user, error } = await supabase
      .from("pnae_usuarios")
      .select("*")
      .eq("email", normalizedEmail)
      .eq("is_active", true)
      .maybeSingle();

    if (error) {
      return new Response(
        JSON.stringify({ error: "Erro interno" }),
        { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    if (user) {
      if (user.senha !== submittedPassword && user.senha !== trimmedPassword) {
        return new Response(
          JSON.stringify({ error: "Email ou senha incorretos" }),
          { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      // Cooperativas must login via the main system
      if (user.tipo === "cooperativa") {
        return new Response(
          JSON.stringify({ error: "Cooperativas devem acessar o sistema principal em /auth com suas credenciais." }),
          { status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      const sessionData = {
        id: user.id,
        nome: user.nome,
        email: user.email,
        tipo: user.tipo,
        organization_name: user.organization_name,
        prefeitura_id: user.prefeitura_id || null,
      };
      (sessionData as any).token = await signPnaeToken({ id: user.id, tipo: user.tipo, email: user.email, prefeitura_id: user.prefeitura_id || null, src: "usuario" });

      return new Response(
        JSON.stringify({ user: sessionData }),
        { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // 2) Fallback: try pnae_ponto_usuarios
    const { data: pontoUser, error: pontoError } = await supabase
      .from("pnae_ponto_usuarios")
      .select("*, pnae_pontos_entrega(id, nome, prefeitura_id)")
      .eq("email", normalizedEmail)
      .eq("is_active", true)
      .maybeSingle();

    if (pontoError || !pontoUser) {
      return new Response(
        JSON.stringify({ error: "Email ou senha incorretos" }),
        { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    if (pontoUser.senha !== submittedPassword && pontoUser.senha !== trimmedPassword) {
      return new Response(
        JSON.stringify({ error: "Email ou senha incorretos" }),
        { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Build session for ponto user
    const pontoEntrega = pontoUser.pnae_pontos_entrega;
    const sessionData = {
      id: pontoUser.id,
      nome: pontoUser.nome,
      email: pontoUser.email,
      tipo: pontoUser.tipo || "orgao_recebedor",
      organization_name: pontoEntrega?.nome || null,
      prefeitura_id: pontoEntrega?.prefeitura_id || null,
      ponto_entrega_id: pontoUser.ponto_entrega_id,
    };
    (sessionData as any).token = await signPnaeToken({ id: pontoUser.id, tipo: sessionData.tipo, email: pontoUser.email, prefeitura_id: sessionData.prefeitura_id, src: "ponto" });

    return new Response(
      JSON.stringify({ user: sessionData }),
      { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (_err) {
    return new Response(
      JSON.stringify({ error: "Erro interno do servidor" }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});
