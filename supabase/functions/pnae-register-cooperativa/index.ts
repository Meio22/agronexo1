import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { getCaller } from "../_shared/callerAuth.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-pnae-token",
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const __caller = await getCaller(req);
    if (!__caller) return new Response(JSON.stringify({ error: 'Sessão expirada. Entre novamente.' }), { status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });

    const { nome, cnpj, email, senha, cidade, estado, telefone, responsavel, prefeitura_id } = await req.json();

    if (!nome || !cnpj || !email || !senha) {
      return new Response(
        JSON.stringify({ error: "Nome, CNPJ, email e senha são obrigatórios" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    if (senha.length < 6) {
      return new Response(
        JSON.stringify({ error: "A senha deve ter pelo menos 6 caracteres" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
    );

    const normalizedCnpj = cnpj.trim();
    const normalizedEmail = email.toLowerCase().trim();
    const cnpjDigits = normalizedCnpj.replace(/[^0-9]/g, '');
    const slug = `coop-${cnpjDigits}`;

    // Check if email already exists in pnae_usuarios
    const { data: existing } = await supabase
      .from("pnae_usuarios")
      .select("id")
      .eq("email", normalizedEmail)
      .maybeSingle();

    if (existing) {
      return new Response(
        JSON.stringify({ error: "Já existe um usuário com este email" }),
        { status: 409, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Check if CNPJ already exists in pnae_cooperativas
    const { data: existingCoop } = await supabase
      .from("pnae_cooperativas")
      .select("id")
      .eq("cnpj", normalizedCnpj)
      .maybeSingle();

    if (existingCoop) {
      return new Response(
        JSON.stringify({ error: "Já existe uma cooperativa com este CNPJ" }),
        { status: 409, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Resolve prefeitura organization_id
    let resolvedPrefeituraId: string | null = null;
    if (prefeitura_id) {
      const { data: orgCheck } = await supabase
        .from("organizations")
        .select("id")
        .eq("id", prefeitura_id)
        .maybeSingle();

      if (orgCheck) {
        resolvedPrefeituraId = orgCheck.id;
      } else {
        const { data: usuario } = await supabase
          .from("pnae_usuarios")
          .select("organization_name")
          .eq("id", prefeitura_id)
          .maybeSingle();

        if (usuario?.organization_name) {
          const { data: orgByName } = await supabase
            .from("organizations")
            .select("id")
            .eq("name", usuario.organization_name)
            .eq("org_type", "prefeitura")
            .maybeSingle();

          if (orgByName) {
            resolvedPrefeituraId = orgByName.id;
          }
        }
      }
    }

    // Try to find an existing organization (orphan from previous failed attempt)
    let org: { id: string } | null = null;
    let createdOrganization = false;

    const { data: existingOrgBySlug } = await supabase
      .from("organizations")
      .select("id, cnpj")
      .eq("slug", slug)
      .maybeSingle();

    if (existingOrgBySlug) {
      org = existingOrgBySlug;
    } else {
      const { data: existingOrgByCnpj } = await supabase
        .from("organizations")
        .select("id, slug")
        .eq("cnpj", normalizedCnpj)
        .eq("org_type", "cooperativa")
        .maybeSingle();

      if (existingOrgByCnpj) {
        org = existingOrgByCnpj;
      }
    }

    if (!org) {
      const { data: newOrg, error: orgError } = await supabase
        .from("organizations")
        .insert({
          name: nome,
          slug,
          org_type: "cooperativa",
          cnpj: normalizedCnpj,
          email: normalizedEmail,
          city: cidade || null,
          state: estado || null,
          phone: telefone || null,
        })
        .select()
        .single();

      if (orgError) {
        return new Response(
          JSON.stringify({ error: "Erro ao criar organização: " + orgError.message }),
          { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      org = newOrg;
      createdOrganization = true;
    }

    // Create cooperativa record
    const { data: coop, error: coopError } = await supabase
      .from("pnae_cooperativas")
      .insert({
        nome,
        cnpj: normalizedCnpj,
        email: normalizedEmail,
        cidade: cidade || null,
        estado: estado || null,
        telefone: telefone || null,
        responsavel: responsavel || null,
        organization_id: org.id,
        status_homologacao: "pendente",
        prefeitura_id: resolvedPrefeituraId,
      })
      .select()
      .single();

    if (coopError) {
      if (createdOrganization) {
        await supabase.from("organizations").delete().eq("id", org.id);
      }
      return new Response(
        JSON.stringify({ error: "Erro ao criar cooperativa: " + coopError.message }),
        { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Create pnae_usuarios record
    const { error: userError } = await supabase
      .from("pnae_usuarios")
      .insert({
        nome,
        email: normalizedEmail,
        senha,
        tipo: "cooperativa",
        organization_name: nome,
        is_active: true,
      });

    if (userError) {
      await supabase.from("pnae_cooperativas").delete().eq("id", coop.id);
      if (createdOrganization) {
        await supabase.from("organizations").delete().eq("id", org.id);
      }
      return new Response(
        JSON.stringify({ error: "Erro ao criar usuário: " + userError.message }),
        { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Create Supabase Auth user so cooperativa can login at /auth
    const { data: authUser, error: authError } = await supabase.auth.admin.createUser({
      email: normalizedEmail,
      password: senha,
      email_confirm: true,
      user_metadata: { name: nome },
    });

    if (authError) {
      // Rollback pnae records
      await supabase.from("pnae_usuarios").delete().eq("email", normalizedEmail);
      await supabase.from("pnae_cooperativas").delete().eq("id", coop.id);
      if (createdOrganization) {
        await supabase.from("organizations").delete().eq("id", org.id);
      }
      return new Response(
        JSON.stringify({ error: "Erro ao criar credenciais de acesso: " + authError.message }),
        { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Wait for handle_new_user trigger to create profile
    await new Promise((r) => setTimeout(r, 1500));

    // Link auth user to organization
    const { error: linkError } = await supabase.from("user_organizations").insert({
      user_id: authUser.user.id,
      organization_id: org.id,
      role: "owner",
      is_default: true,
    });

    if (linkError) {
      console.error("Error linking user to org:", linkError.message);
    }

    // Update profile with organization_id
    const { error: profileError } = await supabase
      .from("profiles")
      .update({ organization_id: org.id })
      .eq("user_id", authUser.user.id);

    if (profileError) {
      console.error("Error updating profile:", profileError.message);
    }

    return new Response(
      JSON.stringify({ cooperativa: coop, message: "Cooperativa cadastrada com sucesso" }),
      { status: 201, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (err) {
    console.error("Unexpected error:", err);
    return new Response(
      JSON.stringify({ error: "Erro interno do servidor" }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});
