import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { getCaller } from "../_shared/callerAuth.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-pnae-token",
};

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const __caller = await getCaller(req);
    if (!__caller) return new Response(JSON.stringify({ error: 'Sessão expirada. Entre novamente.' }), { status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });

    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const supabase = createClient(supabaseUrl, serviceRoleKey);

    // Parse body for prefeitura_id filter
    let prefeitura_id: string | null = null;
    try {
      const body = await req.json();
      prefeitura_id = body?.prefeitura_id || null;
    } catch {}

    // Get homologated cooperativas
    let coopsQuery = supabase
      .from("pnae_cooperativas")
      .select("id, nome, organization_id")
      .eq("status_homologacao", "homologada");

    const { data: coops, error: coopsError } = await coopsQuery;
    if (coopsError) throw coopsError;
    if (!coops || coops.length === 0) {
      return new Response(JSON.stringify({ productions: [], cooperativas: [] }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Filter by vinculadas if prefeitura_id provided
    let filteredCoops = coops;
    if (prefeitura_id) {
      const { data: vinculos, error: vincError } = await supabase
        .from("pnae_cooperativa_prefeitura")
        .select("cooperativa_id")
        .eq("prefeitura_id", prefeitura_id);

      if (vincError) throw vincError;

      const vinculoIds = (vinculos || []).map((v: any) => v.cooperativa_id);
      filteredCoops = coops.filter((c: any) => vinculoIds.includes(c.id));
    }

    const orgIds = filteredCoops.filter((c: any) => c.organization_id).map((c: any) => c.organization_id);
    const coopMap: Record<string, string> = {};
    filteredCoops.forEach((c: any) => {
      if (c.organization_id) coopMap[c.organization_id] = c.nome;
    });

    if (orgIds.length === 0) {
      return new Response(JSON.stringify({ productions: [], cooperativas: filteredCoops }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Fetch productions
    const { data: prods, error: prodsError } = await supabase
      .from("member_production")
      .select("id, product_type, quantity, unit, production_date, status, quality_grade, is_organic, organization_id")
      .in("organization_id", orgIds)
      .order("production_date", { ascending: false })
      .limit(1000);

    if (prodsError) throw prodsError;

    const enriched = (prods || []).map((p: any) => ({
      ...p,
      cooperativa_nome: coopMap[p.organization_id] || "Cooperativa",
    }));

    return new Response(
      JSON.stringify({ productions: enriched, cooperativas: filteredCoops }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (error) {
    return new Response(JSON.stringify({ error: error.message }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
