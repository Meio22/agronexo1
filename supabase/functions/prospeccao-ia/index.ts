import { createClient } from "npm:@supabase/supabase-js@2";
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { checkLimit, logUsage } from "../_shared/usage.ts";
import { deduplicar, produtosValidos, limitarScore, limitarPotencial, prioridadePorNota } from "./scoring.ts";

const json = (b: unknown, status = 200) =>
  new Response(JSON.stringify(b), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

// deno-lint-ignore no-explicit-any
let USO: { sb: any; org: string } | null = null;

async function linkfyWeb(query: string): Promise<string> {
  if (USO && await checkLimit(USO.sb, USO.org, "linkfy")) return "";
  const token = Deno.env.get("LINKFY_API_TOKEN");
  if (!token) return "";
  try {
    const r = await fetch("https://api.linkfy.io/api/search/web", {
      method: "POST",
      headers: { "Content-Type": "application/json", "api-token": token },
      body: JSON.stringify({ query, results: 5, country: "br", language: "pt-br" }),
    });
    if (USO) await logUsage(USO.sb, USO.org, "linkfy", "web_triagem", 1, r.ok);
    if (!r.ok) return "";
    const d = await r.json();
    const itens = d?.results || d?.organic || d?.data || [];
    return (Array.isArray(itens) ? itens : []).slice(0, 5)
      .map((i: any) => `${i.title || ""} — ${i.snippet || i.description || ""} (${i.link || i.url || ""})`).join("\n");
  } catch { return ""; }
}

async function deepseek(prompt: string) {
  const key = Deno.env.get("DEEPSEEK_API_KEY");
  if (!key) throw new Error("Chave da DeepSeek não configurada");
  if (USO) { const bloq = await checkLimit(USO.sb, USO.org, "deepseek"); if (bloq) throw new Error(bloq); }
  const r = await fetch("https://api.deepseek.com/chat/completions", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
    body: JSON.stringify({
      model: "deepseek-chat",
      temperature: 0.3,
      response_format: { type: "json_object" },
      messages: [
        { role: "system", content: "Você é um analista comercial de uma cooperativa da agricultura familiar no Brasil. Responda somente JSON válido." },
        { role: "user", content: prompt },
      ],
    }),
  });
  if (!r.ok) { const t = await r.text(); if (USO) await logUsage(USO.sb, USO.org, "deepseek", "triagem", 1, false, t); throw new Error(`DeepSeek [${r.status}]: ${t}`); }
  const d = await r.json();
  if (USO) await logUsage(USO.sb, USO.org, "deepseek", "triagem", 1, true);
  return JSON.parse(d.choices?.[0]?.message?.content || "{}");
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  try {
    const auth = req.headers.get("Authorization") || "";
    const url = Deno.env.get("SUPABASE_URL")!;
    const userClient = createClient(url, Deno.env.get("SUPABASE_ANON_KEY")!, { global: { headers: { Authorization: auth } } });
    const { data: u } = await userClient.auth.getUser();
    if (!u?.user) return json({ error: "Não autenticado" }, 401);

    const body = await req.json();
    const { action, organization_id } = body || {};
    if (!organization_id || typeof organization_id !== "string") return json({ error: "organization_id obrigatório" }, 400);
    const { data: ok } = await userClient.rpc("user_has_org_access", { org_id: organization_id });
    if (!ok) return json({ error: "Sem acesso à organização" }, 403);

    const sb = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    USO = { sb, org: organization_id };

    if (action === "importar") {
      const places = Array.isArray(body.places) ? body.places.slice(0, 300) : [];
      const campanha_id = body.campanha_id || null;
      const mapped = places.map((p: any) => ({
        nome: String(p.name || p.title || "Sem nome").slice(0, 200),
        telefone: String(p.phone || p.phone_number || "").replace(/\D/g, "") || null,
        endereco: String(p.address || p.full_address || ""),
        categoria: p.type || p.category || body.tipo || null,
        website: p.website || null,
        avaliacao: Number(p.rating) || null,
        latitude: p.location?.lat ?? p.latitude ?? null,
        longitude: p.location?.lng ?? p.longitude ?? null,
      }));
      const { data: existentes } = await sb.from("crm_leads").select("nome,telefone,endereco").eq("organization_id", organization_id).limit(5000);
      const ex = (existentes || []).map((e: any) => ({ nome: e.nome, telefone: e.telefone, endereco: typeof e.endereco === "object" ? e.endereco?.texto ?? e.endereco?.address ?? "" : String(e.endereco ?? "") }));
      const novos = deduplicar(mapped, ex);
      const repetidos = mapped.length - novos.length;
      if (novos.length === 0) return json({ inseridos: 0, ids: [], repetidos });
      const rows = novos.map((n) => ({
        organization_id, nome: n.nome, telefone: n.telefone, whatsapp: n.telefone,
        endereco: { texto: n.endereco }, categoria: n.categoria, website: n.website, avaliacao: n.avaliacao,
        latitude: n.latitude, longitude: n.longitude, cidade: body.cidade || null, estado: body.estado || null,
        origem: "prospeccao_ia", campanha_id, status: "novo", prioridade: "media",
      }));
      const { data, error } = await sb.from("crm_leads").insert(rows).select("id");
      if (error) throw error;
      return json({ inseridos: data.length, ids: data.map((d: any) => d.id), repetidos });
    }

    if (action === "triar") {
      const ids: string[] = Array.isArray(body.lead_ids) ? body.lead_ids.slice(0, 10) : [];
      if (!ids.length) return json({ error: "lead_ids obrigatório" }, 400);
      const enriquecer = body.enriquecer !== false;
      const [{ data: leads }, { data: prods }, { data: org }] = await Promise.all([
        sb.from("crm_leads").select("*").eq("organization_id", organization_id).in("id", ids),
        sb.from("products").select("name,unit,price_per_unit").eq("organization_id", organization_id).eq("is_active", true).limit(300),
        sb.from("organizations").select("name").eq("id", organization_id).maybeSingle(),
      ]);
      const cadastrados = (prods || []).map((p: any) => p.name);
      const foco: string[] = Array.isArray(body.produtos_foco) ? body.produtos_foco : [];
      const contexto = await Promise.all((leads || []).map(async (l: any) => ({
        id: l.id, nome: l.nome, categoria: l.categoria, cidade: l.cidade, avaliacao: l.avaliacao, website: l.website,
        endereco: l.endereco?.texto, web: enriquecer ? (await linkfyWeb(`${l.nome} ${l.cidade || ""}`)).slice(0, 800) : "",
      })));
      const prompt = `Cooperativa: ${org?.name || ""}.
Produtos cadastrados (use SOMENTE estes nomes): ${cadastrados.join(", ")}.
${foco.length ? `Produtos em foco nesta campanha: ${foco.join(", ")}.` : ""}
Analise cada estabelecimento como possível comprador de alimentos da agricultura familiar.
Para cada um devolva: id, score (0-100, chance de comprar), porte ("pequeno"|"medio"|"grande"), potencial_mensal (R$ estimado de compra mensal desses produtos), produtos (lista de nomes cadastrados que combinam), motivo (1 frase), mensagem (abordagem curta e cordial para WhatsApp, em português, citando o estabelecimento e 2-3 produtos, sem inventar preços).
Formato: {"leads":[...]}
Estabelecimentos: ${JSON.stringify(contexto)}`;
      const res = await deepseek(prompt);
      const lista = Array.isArray(res?.leads) ? res.leads : [];
      let atualizados = 0;
      for (const r of lista) {
        if (!ids.includes(r.id)) continue;
        const score = limitarScore(r.score);
        await sb.from("crm_leads").update({
          score, porte: ["pequeno", "medio", "grande"].includes(r.porte) ? r.porte : null,
          potencial_mensal: limitarPotencial(r.potencial_mensal),
          produtos_sugeridos: produtosValidos(r.produtos, cadastrados),
          motivo_ia: String(r.motivo || "").slice(0, 500), mensagem_ia: String(r.mensagem || "").slice(0, 1500),
          prioridade: prioridadePorNota(score), triado_em: new Date().toISOString(),
        }).eq("id", r.id).eq("organization_id", organization_id);
        atualizados++;
      }
      return json({ atualizados, creditos_web: enriquecer ? contexto.length : 0 });
    }

    return json({ error: "Ação inválida" }, 400);
  } catch (e) {
    console.error(e);
    return json({ error: e instanceof Error ? e.message : "Erro interno" }, 500);
  }
});
