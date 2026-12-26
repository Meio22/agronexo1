import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { getCaller } from "../_shared/callerAuth.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-pnae-token",
};

// FNDE Resolution nº 4/2026 - Per capita values (annual fund per student, 200 school days)
const FNDE_VALUES: Record<string, { label: string; perCapitaDia: number; fundoAnual: number }> = {
  creche: { label: "Creche", perCapitaDia: 1.37, fundoAnual: 274.0 },
  integral: { label: "Ensino Integral", perCapitaDia: 1.37, fundoAnual: 274.0 },
  indigena_quilombola: { label: "Indígena e Quilombola", perCapitaDia: 0.86, fundoAnual: 172.0 },
  pre_escola: { label: "Pré-escola", perCapitaDia: 0.72, fundoAnual: 144.0 },
  aee: { label: "AEE", perCapitaDia: 0.68, fundoAnual: 136.0 },
  fundamental_medio: { label: "Fundamental e Médio", perCapitaDia: 0.50, fundoAnual: 100.0 },
  eja: { label: "EJA", perCapitaDia: 0.41, fundoAnual: 82.0 },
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

    const body = await req.json();
    const { action } = body;

    if (action === "list") {
      const { prefeitura_id } = body;
      let query = supabase
        .from("pnae_termos_compromisso")
        .select("*, pnae_prefeituras(nome, cidade, estado)")
        .order("created_at", { ascending: false });

      if (prefeitura_id) {
        query = query.eq("prefeitura_id", prefeitura_id);
      }

      const { data, error } = await query;
      if (error) throw error;

      return new Response(JSON.stringify({ termos: data }), {
        status: 200,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (action === "create") {
      const { prefeitura_id, ano_referencia, observacoes } = body;

      if (!prefeitura_id || !ano_referencia) {
        return new Response(
          JSON.stringify({ error: "Prefeitura e ano de referência são obrigatórios" }),
          { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      // Fetch matriculas for this prefeitura and year
      const { data: matriculas } = await supabase
        .from("pnae_matriculas")
        .select("*")
        .eq("prefeitura_id", prefeitura_id)
        .eq("ano_referencia", ano_referencia);

      // Calculate totals
      let valorTotalPnae = 0;
      if (matriculas && matriculas.length > 0) {
        for (const m of matriculas) {
          const fnde = FNDE_VALUES[m.modalidade];
          if (fnde) {
            valorTotalPnae += m.quantidade_alunos * fnde.fundoAnual;
          }
        }
      }

      const metaAF = valorTotalPnae * 0.45;

      const { data: termo, error } = await supabase
        .from("pnae_termos_compromisso")
        .insert({
          prefeitura_id,
          ano_referencia,
          valor_total_pnae: valorTotalPnae,
          meta_agricultura_familiar: metaAF,
          observacoes,
          status: "rascunho",
        })
        .select("*, pnae_prefeituras(nome, cidade, estado)")
        .single();

      if (error) throw error;

      return new Response(
        JSON.stringify({ termo }),
        { status: 201, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    if (action === "update_status") {
      const { id, status, aceite_por } = body;

      const updateData: Record<string, unknown> = { status };
      if (status === "aceito") {
        updateData.aceite_digital_em = new Date().toISOString();
        updateData.aceite_por = aceite_por || null;
      }

      const { data, error } = await supabase
        .from("pnae_termos_compromisso")
        .update(updateData)
        .eq("id", id)
        .select("*, pnae_prefeituras(nome, cidade, estado)")
        .single();

      if (error) throw error;

      return new Response(JSON.stringify({ termo: data }), {
        status: 200,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (action === "recalculate") {
      const { id } = body;

      const { data: termo } = await supabase
        .from("pnae_termos_compromisso")
        .select("*")
        .eq("id", id)
        .single();

      if (!termo) {
        return new Response(
          JSON.stringify({ error: "Termo não encontrado" }),
          { status: 404, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      const { data: matriculas } = await supabase
        .from("pnae_matriculas")
        .select("*")
        .eq("prefeitura_id", termo.prefeitura_id)
        .eq("ano_referencia", termo.ano_referencia);

      let valorTotalPnae = 0;
      if (matriculas) {
        for (const m of matriculas) {
          const fnde = FNDE_VALUES[m.modalidade];
          if (fnde) {
            valorTotalPnae += m.quantidade_alunos * fnde.fundoAnual;
          }
        }
      }

      const metaAF = valorTotalPnae * 0.45;

      const { data: updated, error } = await supabase
        .from("pnae_termos_compromisso")
        .update({ valor_total_pnae: valorTotalPnae, meta_agricultura_familiar: metaAF })
        .eq("id", id)
        .select("*, pnae_prefeituras(nome, cidade, estado)")
        .single();

      if (error) throw error;

      return new Response(JSON.stringify({ termo: updated }), {
        status: 200,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (action === "get_matriculas") {
      const { prefeitura_id, ano_referencia } = body;

      const { data, error } = await supabase
        .from("pnae_matriculas")
        .select("*")
        .eq("prefeitura_id", prefeitura_id)
        .eq("ano_referencia", ano_referencia || new Date().getFullYear());

      if (error) throw error;

      return new Response(JSON.stringify({ matriculas: data, fnde_values: FNDE_VALUES }), {
        status: 200,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (action === "save_matriculas") {
      const { prefeitura_id, ano_referencia, matriculas } = body;

      if (!prefeitura_id || !matriculas || !Array.isArray(matriculas)) {
        return new Response(
          JSON.stringify({ error: "Dados inválidos" }),
          { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      const year = ano_referencia || new Date().getFullYear();

      for (const m of matriculas) {
        const fnde = FNDE_VALUES[m.modalidade];
        const valorPerCapita = fnde ? fnde.perCapitaDia : 0;

        const { error } = await supabase
          .from("pnae_matriculas")
          .upsert(
            {
              prefeitura_id,
              modalidade: m.modalidade,
              quantidade_alunos: m.quantidade_alunos || 0,
              valor_per_capita: valorPerCapita,
              ano_referencia: year,
            },
            { onConflict: "prefeitura_id,modalidade,ano_referencia" }
          );

        if (error) throw error;
      }

      return new Response(
        JSON.stringify({ message: "Matrículas salvas com sucesso" }),
        { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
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
