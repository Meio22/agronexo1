// IA da equipe da cooperativa: ler contrato, sugerir onde vender e revisar aviso. Nada é salvo nem enviado sem revisão.
import { createClient } from "npm:@supabase/supabase-js@2";
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { pedirJson, pedirTexto } from "../_shared/ia.ts";
import { avisoPrompt, contratoPrompt, limparContrato, limparOportunidades, oportunidadesPrompt, semCpf, SISTEMA } from "./prompts.ts";

const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  try {
    const url = Deno.env.get("SUPABASE_URL")!;
    const user = createClient(url, Deno.env.get("SUPABASE_ANON_KEY")!, { global: { headers: { Authorization: req.headers.get("Authorization") || "" } } });
    const { data: u } = await user.auth.getUser();
    if (!u?.user) return json({ error: "Entre novamente." }, 401);
    const b = await req.json().catch(() => ({}));
    const org = String(b.organization_id ?? "");
    const { data: ok } = await user.rpc("user_has_org_access", { org_id: org });
    if (!ok) return json({ error: "Sem acesso a esta cooperativa." }, 403);
    const sb = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

    if (b.action === "ler_contrato") {
      const texto = String(b.texto ?? "").trim();
      if (texto.replace(/\s/g, "").length < 100) return json({ error: "Não encontramos texto suficiente neste documento." }, 422);
      const r = limparContrato(await pedirJson({ sb, org, acao: "ler-contrato", sistema: SISTEMA, pedido: contratoPrompt(semCpf(texto), String(b.forma ?? "Contrato")), maxTokens: 8000, temperatura: 0 }));
      if (!r.itens.length) return json({ error: "Não encontramos a lista de produtos neste documento. Confira o arquivo ou preencha à mão." }, 422);
      return json(r);
    }
    if (b.action === "oportunidades") {
      const sobra = (Array.isArray(b.sobra) ? b.sobra : []).slice(0, 15).map((s: unknown) => String(s).slice(0, 400));
      const meses = [3, 6, 12].includes(b.meses) ? b.meses : 6, regiao = String(b.regiao ?? "").trim().slice(0, 200);
      if (!sobra.length) return json({ error: "Não há produção livre nesse período." }, 422);
      const [{ count: total }, { data: comCaf }, { data: vendas }] = await Promise.all([
        sb.from("members").select("id", { count: "exact", head: true }).eq("organization_id", org).eq("status", "active"),
        sb.rpc("aviso_grupo", { _org: org, _tipo: "caf" }),
        sb.from("contracts").select("canal, type").eq("organization_id", org).in("etapa", ["contrato", "alocado"]).limit(500),
      ]);
      const canais = [...new Set((vendas ?? []).map((v) => v.canal ?? v.type))].filter(Boolean) as string[];
      const produtos = (Array.isArray(b.produtos) ? b.produtos : []).slice(0, 15).map(String);
      const items = limparOportunidades(await pedirJson({ sb, org, acao: "oportunidades", sistema: SISTEMA, maxTokens: 5000, temperatura: 0.5,
        pedido: oportunidadesPrompt({ hoje: new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo" }).format(new Date()), regiao, cooperados: total ?? 0, cafOk: (total ?? 0) - (comCaf?.length ?? 0), canais, meses, sobra }) }), produtos);
      if (!items.length) return json({ error: "A IA não trouxe sugestões. Tente de novo." }, 502);
      const linha = { organization_id: org, months: meses, region: regiao || null, items, created_at: new Date().toISOString() };
      const { error } = await sb.from("ai_opportunities").upsert(linha);
      if (error) return json({ error: "Não foi possível guardar as sugestões." }, 500);
      return json(linha);
    }
    if (b.action === "revisar_aviso") {
      const texto = String(b.texto ?? "").trim().slice(0, 700);
      if (texto.length < 10) return json({ error: "Escreva a mensagem antes de revisar." }, 422);
      const t = await pedirTexto({ sb, org, acao: "revisar-aviso", sistema: SISTEMA, pedido: avisoPrompt(String(b.titulo ?? "").slice(0, 80), texto), maxTokens: 1000, segundos: 45 });
      return json({ texto: t.replace(/^["“]|["”]$/g, "").trim().slice(0, 700) });
    }
    return json({ error: "Ação inválida." }, 400);
  } catch (e) {
    const x = e as Error & { status?: number };
    if (!x.status) console.error("ia", e);
    return json({ error: x.status ? x.message : "Não foi possível concluir. Tente de novo." }, x.status ?? 500);
  }
});
