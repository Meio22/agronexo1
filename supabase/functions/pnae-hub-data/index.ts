import { createClient } from "npm:@supabase/supabase-js@2";
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { z } from "npm:zod@3";
import { sessaoLiberada } from "../_shared/callerAuth.ts";
import { verifyPnaeToken } from "../_shared/pnaeToken.ts";

const H = { ...corsHeaders, "Access-Control-Allow-Headers": corsHeaders["Access-Control-Allow-Headers"] + ", x-pnae-token" };
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...H, "Content-Type": "application/json" } });

// Coluna usada para isolar cada tabela
const COOP_COL: Record<string, string> = {
  pnae_contratos: "cooperativa_id", pnae_cooperativa_prefeitura: "cooperativa_id", pnae_documentos: "cooperativa_id",
  pnae_estoque_marketplace: "cooperativa_id", pnae_homologacao_mensagens: "cooperativa_id", pnae_hub_alertas: "cooperativa_id",
  pnae_propostas: "cooperativa_id", pnae_tomada_preco_respostas: "cooperativa_id", pnae_cooperativas: "id",
};
const PREF_COL: Record<string, string> = {
  pnae_cooperativa_prefeitura: "prefeitura_id", pnae_editais: "prefeitura_id", pnae_lista_produtos: "prefeitura_id",
  pnae_matriculas: "prefeitura_id", pnae_pontos_entrega: "prefeitura_id", pnae_termos_compromisso: "prefeitura_id",
  pnae_tomada_precos: "prefeitura_id", pnae_prefeituras: "id",
};
const TABLES = new Set([...Object.keys(COOP_COL), ...Object.keys(PREF_COL), "pnae_configuracoes", "pnae_edital_itens", "pnae_entregas",
  "pnae_proposta_itens", "pnae_tomada_preco_itens", "pnae_entrega_itens", "pnae_proposta_documentos"]);
// Leitura livre entre participantes do Hub (sem dados sensíveis de outra organização)
const SHARED_READ = new Set(["pnae_editais", "pnae_edital_itens", "pnae_tomada_precos", "pnae_tomada_preco_itens", "pnae_prefeituras", "pnae_configuracoes", "pnae_lista_produtos"]);

const Filter = z.object({ op: z.enum(["eq", "neq", "in", "gte", "lte", "gt", "lt", "is", "ilike"]), col: z.string().regex(/^[a-z_.]+$/), val: z.any() });
const Body = z.object({
  table: z.string(), op: z.enum(["select", "insert", "update", "delete", "upsert"]),
  columns: z.string().max(500).optional(), filters: z.array(Filter).default([]),
  order: z.array(z.object({ col: z.string().regex(/^[a-z_]+$/), ascending: z.boolean().default(true) })).default([]),
  limit: z.number().int().positive().max(5000).optional(), single: z.enum(["single", "maybe"]).optional(),
  values: z.any().optional(), returning: z.string().max(500).optional(), onConflict: z.string().optional(),
});

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: H });
  try {
    const url = Deno.env.get("SUPABASE_URL")!;
    const sb = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    const parsed = Body.safeParse(await req.json());
    if (!parsed.success) return json({ error: "Requisição inválida", details: parsed.error.flatten() }, 400);
    const b = parsed.data;
    if (!TABLES.has(b.table)) return json({ error: "Tabela não permitida" }, 403);

    // Identidade: token do Hub ou login do sistema da cooperativa
    let tipo = ""; let prefeituraId: string | null = null; let coopIds: string[] = [];
    const claims = await verifyPnaeToken(req.headers.get("x-pnae-token"));
    if (claims) {
      tipo = claims.tipo; prefeituraId = claims.prefeitura_id;
      if (tipo === "cooperativa") {
        const { data } = await sb.from("pnae_cooperativas").select("id").ilike("email", claims.email);
        coopIds = (data || []).map((r: any) => r.id);
      }
    } else {
      const auth = req.headers.get("Authorization") || "";
      const uc = createClient(url, Deno.env.get("SUPABASE_ANON_KEY")!, { global: { headers: { Authorization: auth } } });
      const { data: { user } } = await uc.auth.getUser();
      if (!user || !(await sessaoLiberada(auth.replace(/^Bearer\s+/i, "")))) return json({ error: "Sessão expirada. Entre novamente." }, 401);
      const { data: orgs } = await sb.from("user_organizations").select("organization_id").eq("user_id", user.id);
      const orgIds = (orgs || []).map((o: any) => o.organization_id);
      const { data: coops } = orgIds.length ? await sb.from("pnae_cooperativas").select("id").in("organization_id", orgIds) : { data: [] };
      coopIds = (coops || []).map((r: any) => r.id);
      tipo = "cooperativa";
      if (b.table === "pnae_cooperativas" && b.op !== "delete") coopIds.push("__org__");
    }

    const isGestora = tipo === "entidade_gestora";
    const isCoop = tipo === "cooperativa";
    const scopeCol = isGestora ? null : isCoop ? COOP_COL[b.table] : PREF_COL[b.table];
    const scopeVals = isCoop ? coopIds.filter((c) => c !== "__org__") : prefeituraId ? [prefeituraId] : [];
    const sharedRead = b.op === "select" && SHARED_READ.has(b.table);
    // cooperativa no sistema principal pode criar/ler o próprio cadastro pela organização
    const orgMode = coopIds.includes("__org__");

    if (!isGestora && b.op !== "select" && ["pnae_configuracoes", "pnae_prefeituras"].includes(b.table) && !(b.table === "pnae_prefeituras" && tipo === "prefeitura")) {
      return json({ error: "Apenas a entidade gestora pode alterar estes dados" }, 403);
    }
    if (!isGestora && !scopeCol && !sharedRead && b.op !== "select") {
      // tabelas-filhas (itens): só gestora ou dono do registro pai — exige filtro por id do pai
      if (!b.filters.some((f) => f.op === "eq" || f.op === "in") && b.op !== "insert") return json({ error: "Filtro obrigatório" }, 400);
    }

    const applyScope = (q: any) => (scopeCol && !sharedRead && !(orgMode && b.table === "pnae_cooperativas")) ? q.in(scopeCol, scopeVals.length ? scopeVals : ["00000000-0000-0000-0000-000000000000"]) : q;
    const applyFilters = (q: any) => { for (const f of b.filters) q = f.op === "in" ? q.in(f.col, f.val) : q[f.op](f.col, f.val); return q; };

    if ((b.op === "insert" || b.op === "upsert") && scopeCol && scopeCol !== "id") {
      const rows = Array.isArray(b.values) ? b.values : [b.values];
      if (rows.some((r: any) => !scopeVals.includes(r?.[scopeCol]))) return json({ error: "Sem permissão para gravar para outra organização" }, 403);
    }
    if (orgMode && b.table === "pnae_cooperativas") {
      // restringe às cooperativas das organizações do usuário
      const auth = req.headers.get("Authorization") || "";
      const uc = createClient(url, Deno.env.get("SUPABASE_ANON_KEY")!, { global: { headers: { Authorization: auth } } });
      const { data: { user } } = await uc.auth.getUser();
      const { data: orgs } = await sb.from("user_organizations").select("organization_id").eq("user_id", user!.id);
      const orgIds = (orgs || []).map((o: any) => o.organization_id);
      if (b.op === "insert" || b.op === "upsert") {
        const rows = Array.isArray(b.values) ? b.values : [b.values];
        if (rows.some((r: any) => !orgIds.includes(r?.organization_id))) return json({ error: "Sem permissão" }, 403);
      }
      const base = sb.from(b.table);
      let q: any = b.op === "select" ? base.select(b.columns || "*") : b.op === "update" ? base.update(b.values) : b.op === "delete" ? base.delete() : b.op === "upsert" ? base.upsert(b.values, b.onConflict ? { onConflict: b.onConflict } : undefined) : base.insert(b.values);
      if (b.op !== "insert" && b.op !== "upsert") q = applyFilters(q).in("organization_id", orgIds.length ? orgIds : ["00000000-0000-0000-0000-000000000000"]);
      return await finish(q, b);
    }

    const base = sb.from(b.table);
    let q: any;
    if (b.op === "select") q = applyScope(applyFilters(base.select(b.columns || "*")));
    else if (b.op === "insert") q = base.insert(b.values);
    else if (b.op === "upsert") q = base.upsert(b.values, b.onConflict ? { onConflict: b.onConflict } : undefined);
    else if (b.op === "update") q = applyScope(applyFilters(base.update(b.values)));
    else q = applyScope(applyFilters(base.delete()));
    return await finish(q, b);
  } catch (e) {
    console.error(e);
    return json({ error: e instanceof Error ? e.message : "Erro interno" }, 500);
  }
});

async function finish(q: any, b: z.infer<typeof Body>) {
  if (b.op !== "select" && b.returning) q = q.select(b.returning);
  for (const o of b.order) q = q.order(o.col, { ascending: o.ascending });
  if (b.limit) q = q.limit(b.limit);
  if (b.single === "single") q = q.single(); else if (b.single === "maybe") q = q.maybeSingle();
  const { data, error } = await q;
  return json({ data: data ?? null, error: error ? { message: error.message, code: error.code } : null });
}
