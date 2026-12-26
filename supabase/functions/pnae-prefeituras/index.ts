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

    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
    );

    let body: any = {};
    if (req.method === "POST") {
      body = await req.json();
    }

    const bodyAction = body?.action || null;

    // List prefeituras (GET or POST without action)
    if (req.method === "GET" || (req.method === "POST" && !bodyAction)) {
      const { data, error } = await supabase
        .from("pnae_prefeituras")
        .select("*")
        .order("created_at", { ascending: false });

      if (error) throw error;

      return new Response(JSON.stringify({ prefeituras: data }), {
        status: 200,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (req.method === "POST") {

      if (bodyAction === "create") {
        const { nome, cnpj, cidade, estado, responsavel, email, telefone, senha } = body;

        if (!nome || !cnpj || !email || !senha) {
          return new Response(
            JSON.stringify({ error: "Nome, CNPJ, email e senha são obrigatórios" }),
            { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
          );
        }

        const { data: existing } = await supabase
          .from("pnae_prefeituras")
          .select("id")
          .eq("cnpj", cnpj.replace(/\D/g, ""))
          .maybeSingle();

        if (existing) {
          return new Response(
            JSON.stringify({ error: "Já existe uma prefeitura cadastrada com este CNPJ" }),
            { status: 409, headers: { ...corsHeaders, "Content-Type": "application/json" } }
          );
        }

        const { data: prefeitura, error: prefError } = await supabase
          .from("pnae_prefeituras")
          .insert({
            nome,
            cnpj: cnpj.replace(/\D/g, ""),
            cidade,
            estado,
            responsavel,
            email: email.toLowerCase().trim(),
            telefone,
          })
          .select()
          .single();

        if (prefError) throw prefError;

        const normalizedEmail = email.toLowerCase().trim();
        const { data: existingUser } = await supabase
          .from("pnae_usuarios")
          .select("id")
          .eq("email", normalizedEmail)
          .maybeSingle();

        if (!existingUser) {
          const { error: userError } = await supabase
            .from("pnae_usuarios")
            .insert({
              nome: responsavel || nome,
              email: normalizedEmail,
              senha,
              tipo: "prefeitura",
              organization_name: nome,
              is_active: true,
              prefeitura_id: prefeitura.id,
            });

          if (userError) {
            await supabase.from("pnae_prefeituras").delete().eq("id", prefeitura.id);
            throw userError;
          }
        }

        return new Response(
          JSON.stringify({ prefeitura, message: "Prefeitura cadastrada com sucesso" }),
          { status: 201, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      if (bodyAction === "update") {
        const { id, ...updateData } = body;
        delete updateData.action;

        const { data, error } = await supabase
          .from("pnae_prefeituras")
          .update(updateData)
          .eq("id", id)
          .select()
          .single();

        if (error) throw error;

        return new Response(
          JSON.stringify({ prefeitura: data }),
          { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      // List vinculos for a prefeitura
      if (bodyAction === "list-vinculos") {
        const { prefeitura_id } = body;
        if (!prefeitura_id) {
          return new Response(
            JSON.stringify({ error: "prefeitura_id é obrigatório" }),
            { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
          );
        }

        const { data: vinculos, error } = await supabase
          .from("pnae_cooperativa_prefeitura")
          .select("cooperativa_id")
          .eq("prefeitura_id", prefeitura_id);

        if (error) throw error;

        const cooperativaIds = (vinculos || []).map((v: any) => v.cooperativa_id);

        // Get cooperativa details
        let cooperativas: any[] = [];
        if (cooperativaIds.length > 0) {
        const { data: coops, error: coopError } = await supabase
            .from("pnae_cooperativas")
            .select("id, nome, cnpj, cidade, estado, endereco, telefone, email, responsavel, status_homologacao, created_at")
            .in("id", cooperativaIds);
          if (coopError) throw coopError;
          cooperativas = coops || [];
        }

        return new Response(
          JSON.stringify({ cooperativas, cooperativa_ids: cooperativaIds }),
          { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      // Update vinculos (sync)
      if (bodyAction === "update-vinculos") {
        const { prefeitura_id, cooperativa_ids, vinculado_por } = body;
        if (!prefeitura_id || !Array.isArray(cooperativa_ids)) {
          return new Response(
            JSON.stringify({ error: "prefeitura_id e cooperativa_ids são obrigatórios" }),
            { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
          );
        }

        // Delete existing vinculos
        const { error: delError } = await supabase
          .from("pnae_cooperativa_prefeitura")
          .delete()
          .eq("prefeitura_id", prefeitura_id);
        if (delError) throw delError;

        // Insert new vinculos
        if (cooperativa_ids.length > 0) {
          const rows = cooperativa_ids.map((cid: string) => ({
            cooperativa_id: cid,
            prefeitura_id,
            vinculado_por: vinculado_por || null,
          }));

          const { error: insError } = await supabase
            .from("pnae_cooperativa_prefeitura")
            .insert(rows);
          if (insError) throw insError;
        }

        return new Response(
          JSON.stringify({ message: "Vínculos atualizados com sucesso" }),
          { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      // List all homologated cooperativas (for the vinculos modal)
      if (bodyAction === "list-cooperativas-homologadas") {
        const { data, error } = await supabase
          .from("pnae_cooperativas")
          .select("id, nome, cidade, estado, status_homologacao")
          .eq("status_homologacao", "homologada")
          .order("nome");

        if (error) throw error;

        return new Response(
          JSON.stringify({ cooperativas: data }),
          { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      // List cooperativas with geo data for the GEO page
      if (bodyAction === "list-cooperativas-geo") {
        const { prefeitura_id } = body;
        if (!prefeitura_id) {
          return new Response(
            JSON.stringify({ error: "prefeitura_id é obrigatório" }),
            { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
          );
        }

        const { data: vinculos, error: vErr } = await supabase
          .from("pnae_cooperativa_prefeitura")
          .select("cooperativa_id")
          .eq("prefeitura_id", prefeitura_id);
        if (vErr) throw vErr;

        const ids = (vinculos || []).map((v: any) => v.cooperativa_id);
        let cooperativas: any[] = [];
        if (ids.length > 0) {
          const { data, error } = await supabase
            .from("pnae_cooperativas")
            .select("id, nome, cidade, estado, status_homologacao, latitude, longitude, endereco")
            .in("id", ids);
          if (error) throw error;
          cooperativas = data || [];
        }

        return new Response(
          JSON.stringify({ cooperativas }),
          { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      // Update geo data for a cooperativa
      if (bodyAction === "update-cooperativa-geo") {
        const { cooperativa_id, latitude, longitude, endereco } = body;
        if (!cooperativa_id) {
          return new Response(
            JSON.stringify({ error: "cooperativa_id é obrigatório" }),
            { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
          );
        }

        const { data, error } = await supabase
          .from("pnae_cooperativas")
          .update({ latitude, longitude, endereco })
          .eq("id", cooperativa_id)
          .select()
          .single();

        if (error) throw error;

        return new Response(
          JSON.stringify({ cooperativa: data }),
          { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }
    }

    return new Response(
      JSON.stringify({ error: "Ação não reconhecida" }),
      { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (err) {
    return new Response(
      JSON.stringify({ error: `Erro: ${err.message}` }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});
