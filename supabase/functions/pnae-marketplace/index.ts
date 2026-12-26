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

    const { filterCooperativa, filterProduto, filterCidade, prefeitura_id } = await req.json().catch(() => ({}));

    // If prefeitura_id is provided, get only linked cooperativas
    let allowedCoopIds: string[] | null = null;
    if (prefeitura_id) {
      const { data: vinculos } = await supabase
        .from("pnae_cooperativa_prefeitura")
        .select("cooperativa_id")
        .eq("prefeitura_id", prefeitura_id);
      allowedCoopIds = (vinculos || []).map((v: any) => v.cooperativa_id);
      if (allowedCoopIds.length === 0) {
        return new Response(JSON.stringify({ cooperativas: [] }), {
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
    }

    // 1. Get approved cooperatives
    let coopQuery = supabase
      .from("pnae_cooperativas")
      .select("id, organization_id, nome, cidade, estado")
      .eq("status_homologacao", "homologada");

    if (filterCooperativa) {
      coopQuery = coopQuery.eq("id", filterCooperativa);
    }
    if (filterCidade) {
      coopQuery = coopQuery.ilike("cidade", `%${filterCidade}%`);
    }
    if (allowedCoopIds) {
      coopQuery = coopQuery.in("id", allowedCoopIds);
    }

    const { data: cooperativas, error: coopError } = await coopQuery;
    if (coopError) throw coopError;
    if (!cooperativas || cooperativas.length === 0) {
      return new Response(JSON.stringify({ cooperativas: [] }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const orgIds = cooperativas
      .map((c) => c.organization_id)
      .filter(Boolean) as string[];

    if (orgIds.length === 0) {
      return new Response(JSON.stringify({ cooperativas: cooperativas.map(c => ({ ...c, produtos: [] })) }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // 2. Get members from those organizations
    const { data: members, error: memError } = await supabase
      .from("members")
      .select("id, name, organization_id")
      .in("organization_id", orgIds);
    if (memError) throw memError;

    if (!members || members.length === 0) {
      return new Response(JSON.stringify({ cooperativas: cooperativas.map(c => ({ ...c, produtos: [] })) }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const memberIds = members.map((m) => m.id);
    const memberOrgMap = new Map(members.map((m) => [m.id, m.organization_id]));

    // 3. Get productions
    let prodQuery = supabase
      .from("member_production")
      .select("id, member_id, product_type, quantity, unit, production_date, is_organic, status, organization_id")
      .in("member_id", memberIds)
      .gt("quantity", 0);

    if (filterProduto) {
      prodQuery = prodQuery.ilike("product_type", `%${filterProduto}%`);
    }

    const { data: productions, error: prodError } = await prodQuery;
    if (prodError) throw prodError;

    // 3.5 Get product categories and images
    const { data: productCategories } = await supabase
      .from("products")
      .select("name, category, image_url")
      .in("organization_id", orgIds);

    const categoryMap = new Map(
      (productCategories || []).map((p: any) => [p.name?.toUpperCase()?.trim(), p.category])
    );
    const imageMap = new Map(
      (productCategories || []).filter((p: any) => p.image_url).map((p: any) => [p.name?.toUpperCase()?.trim(), p.image_url])
    );

    // 4. Consolidate
    const consolidated = new Map<string, {
      product_type: string;
      total_quantity: number;
      unit: string;
      min_date: string;
      max_date: string;
      is_organic: boolean;
      producer_count: number;
      organization_id: string;
      category: string | null;
    }>();

    const producerSets = new Map<string, Set<string>>();

    for (const p of productions || []) {
      const orgId = p.organization_id || memberOrgMap.get(p.member_id);
      if (!orgId) continue;

      const key = `${orgId}::${p.product_type}`;
      const existing = consolidated.get(key);

      if (!producerSets.has(key)) producerSets.set(key, new Set());
      producerSets.get(key)!.add(p.member_id);

      if (existing) {
        existing.total_quantity += Number(p.quantity);
        if (p.production_date < existing.min_date) existing.min_date = p.production_date;
        if (p.production_date > existing.max_date) existing.max_date = p.production_date;
        if (p.is_organic) existing.is_organic = true;
      } else {
        consolidated.set(key, {
          product_type: p.product_type,
          total_quantity: Number(p.quantity),
          unit: p.unit || "kg",
          min_date: p.production_date,
          max_date: p.production_date,
          is_organic: !!p.is_organic,
          organization_id: orgId,
          category: categoryMap.get(p.product_type?.toUpperCase()?.trim()) || null,
          image_url: imageMap.get(p.product_type?.toUpperCase()?.trim()) || null,
        });
      }
    }

    for (const [key, entry] of consolidated) {
      (entry as any).producer_count = producerSets.get(key)?.size || 0;
    }

    // 5. Group by cooperativa
    const result = cooperativas.map((coop) => {
      const produtos = Array.from(consolidated.values())
        .filter((p) => p.organization_id === coop.organization_id)
        .map(({ organization_id, ...rest }) => rest);

      return { ...coop, produtos };
    });

    return new Response(JSON.stringify({ cooperativas: result }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (error) {
    console.error("pnae-marketplace error:", error);
    return new Response(JSON.stringify({ error: error.message }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
