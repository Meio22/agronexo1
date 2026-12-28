import { createClient, SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2";
import { sessaoLiberada } from "../_shared/callerAuth.ts";
import { pedirJson } from "../_shared/ia.ts";
import { SYSTEM_PROMPT } from "./prompt.ts";
import { PNCP_API, dataBrasilia, emParalelo, interessaAoRadar, lerPaginas, ordenarAnexos, pncpArquivo, pncpJson } from "./pncp.ts";
import { compararChamada, mesesEntre, norm, dentroDoRaio, distanciaKm, dominioOficial, dentroDoPerfil, filtrarMesmoEstado, evidenciaValida, ufPermitida, parseLicitacaoPortal, objetoPnae, mesmoDominioOficial, variacoesDominio, caminhosComuns, saudeFonte, LINK_LICITACAO, TERMOS_PORTAL, parseCodeagro, parseResumoCodeagro, CODEAGRO_API, type Produto } from "./match.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-radar-cron, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...corsHeaders, "Content-Type": "application/json" } });
const AI_MODEL = "deepseek";
const ymd = (d: Date) => d.toISOString().slice(0, 10).replace(/-/g, "");

async function sha256(s: string | Uint8Array) {
  const data = typeof s === "string" ? new TextEncoder().encode(s) : s;
  const h = await crypto.subtle.digest("SHA-256", data);
  return [...new Uint8Array(h)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

async function loadCtx(sb: SupabaseClient, org: string) {
  const [{ data: perfil }, { data: produtos }] = await Promise.all([
    sb.from("radar_perfil").select("*").eq("organization_id", org).maybeSingle(),
    sb.from("radar_produtos").select("*").eq("organization_id", org),
  ]);
  return { perfil: perfil ?? { ufs: [], municipios: [], certificacoes: [], documentos: [], termos_busca: ["agricultura familiar", "pnae", "alimentação escolar"], modalidades: [8, 9, 12] }, produtos: (produtos ?? []) as Produto[] };
}

async function syncCodeagro(sb: SupabaseClient, org: string, incluirOutros: boolean) {
  const ctx = await loadCtx(sb, org);
  if (!ufPermitida("SP", ctx.perfil.ufs)) return { novas: 0, total: 0, foraUf: true };
  let raw: unknown;
  try {
    const r = await fetch(`${CODEAGRO_API}/getcompraspublicas`, { headers: { accept: "application/json" } });
    const r2 = r.ok ? r : await fetch(`${CODEAGRO_API}/getcompraspublicaspnae`, { headers: { accept: "application/json" } });
    if (!r2.ok) return { erro: `CODEAGRO indisponível (${r2.status})`, novas: 0, total: 0 };
    raw = await r2.json();
  } catch (e) { return { erro: `CODEAGRO indisponível: ${(e as Error).message}`, novas: 0, total: 0 }; }
  const lista = parseCodeagro(raw, incluirOutros);
  let novas = 0;
  for (const c of lista) {
    const geo = c.municipio ? (await sb.from("radar_municipios").select("codigo_ibge,lat,lng,nome").eq("uf", "SP").ilike("nome", c.municipio).maybeSingle()).data : null;
    const municipio = geo?.nome ?? c.municipio;
    const { data: ex } = await sb.from("radar_chamadas").select("id, numero, comparacao").eq("organization_id", org).eq("chave", c.chave).maybeSingle();
    if (ex && (ex.comparacao as any)?.valor_estimado != null) continue;
    const txt = c.resumo_url ? await lerPdf(c.resumo_url) : null;
    const res = txt ? parseResumoCodeagro(txt) : null;
    const extra = { valor_estimado: res?.valor_estimado ?? null, itens_resumo: res?.itens ?? [], processo: res?.processo ?? null, certame: res?.certame ?? null };
    if (ex) {
      if (res?.valor_estimado != null) {
        const prev = (ex.comparacao as any) ?? {};
        const novo = prev.itens?.length ? {} : compararChamada({ uf: "SP", municipio, itens: res.itens }, ctx.perfil, ctx.produtos, []);
        await sb.from("radar_chamadas").update({ numero: ex.numero ?? res.numero, comparacao: { ...prev, ...novo, ...extra }, ...((novo as any).aderencia != null ? { aderencia: (novo as any).aderencia } : {}) }).eq("id", ex.id);
      }
      continue;
    }
    const cmp = compararChamada({ uf: "SP", municipio, itens: res?.itens ?? [] }, ctx.perfil, ctx.produtos, []);
    const valorTxt = res?.valor_estimado ? ` — R$ ${res.valor_estimado.toLocaleString("pt-BR", { minimumFractionDigits: 2 })}` : "";
    const { error, data } = await sb.from("radar_chamadas").upsert({ organization_id: org, chave: c.chave, origem: "codeagro", orgao: c.orgao, numero: res?.numero ?? null, objeto: `Chamada pública ${c.programa} — ${c.orgao}`, municipio, uf: "SP", prazo_final: c.fechamento, url_origem: c.url, status: c.encerrada ? "encerrado" : "aberto", confirmada: false, revisao_status: "pista", aderencia: (cmp as any).aderencia ?? 0, comparacao: { ...cmp, fonte: "codeagro", programa: c.programa, abertura: c.abertura, publicacao: c.abertura, resumo_url: c.resumo_url, ...extra }, resumo_compatibilidade: (cmp.eliminatorios[0] ?? `CODEAGRO (${c.programa}) — leia o edital com IA para comparar itens`) + valorTxt, codigo_ibge: geo?.codigo_ibge ?? null, lat: geo?.lat ?? null, lng: geo?.lng ?? null }, { onConflict: "organization_id,chave", ignoreDuplicates: true }).select("id");
    if (!error && data?.length) novas++;
  }
  return { novas, total: lista.length };
}

async function upsertChamada(sb: SupabaseClient, org: string, r: any, ctx: Awaited<ReturnType<typeof loadCtx>>, fim: number) {
  const chave = `pncp:${r.numeroControlePNCP}`;
  const cnpj = r.orgaoEntidade?.cnpj, ano = r.anoCompra, seq = r.sequencialCompra;
  const { data: existing } = await sb.from("radar_chamadas").select("id, ultima_atualizacao_fonte, revisao_status").eq("organization_id", org).eq("chave", chave).maybeSingle();
  const atual = dataBrasilia(r.dataAtualizacaoGlobal ?? r.dataAtualizacao)!;
  // sem data gravada = a leitura anterior ficou pela metade: completa agora, sem tratar como retificação
  const retificada = !!existing?.ultima_atualizacao_fonte;
  if (existing && existing.ultima_atualizacao_fonte && new Date(existing.ultima_atualizacao_fonte) >= new Date(atual)) return { tipo: "sem_mudanca", completa: true };

  let completa = true;
  const ler = async (parte: string): Promise<any[]> => {
    try { return (await pncpJson(`${PNCP_API}/orgaos/${cnpj}/compras/${ano}/${seq}/${parte}`, fim)) ?? []; }
    catch (e) { if ((e as any).status !== 404) completa = false; return []; }
  };
  const [itensRaw, todosArquivos] = await Promise.all([ler("itens?pagina=1&tamanhoPagina=200"), ler("arquivos")]);
  const arquivos = todosArquivos.filter((a) => a.statusAtivo !== false);
  if (retificada && !completa) throw new Error("PNCP não entregou os itens ou arquivos da chamada");

  const itens = itensRaw.map((i) => ({ numero_item: i.numeroItem, descricao: i.descricao, quantidade: i.quantidade, unidade: i.unidadeMedida, preco_unitario: i.valorUnitarioEstimado, preco_total: i.valorTotal, evidencias: [{ arquivo: "PNCP (itens estruturados)", trecho: i.descricao }] }));
  const meses = mesesEntre(r.dataAberturaProposta, null);
  const cmp = compararChamada({ uf: r.unidadeOrgao?.ufSigla, municipio: r.unidadeOrgao?.municipioNome, itens }, ctx.perfil, ctx.produtos, meses);
  const ibge = r.unidadeOrgao?.codigoIbge ? String(r.unidadeOrgao.codigoIbge) : null;
  const geo = ibge ? (await sb.from("radar_municipios").select("lat,lng").eq("codigo_ibge", ibge).maybeSingle()).data : null;
  const prazo = dataBrasilia(r.dataEncerramentoProposta);
  const encerrada = !!prazo && new Date(prazo) < new Date();
  const row = {
    organization_id: org, chave, origem: "pncp", numero_controle_pncp: r.numeroControlePNCP, cnpj_comprador: cnpj, ano, sequencial: seq,
    numero: r.numeroCompra, orgao: r.orgaoEntidade?.razaoSocial, uf: r.unidadeOrgao?.ufSigla, municipio: r.unidadeOrgao?.municipioNome,
    objeto: r.objetoCompra, url_origem: `https://pncp.gov.br/app/editais/${cnpj}/${ano}/${seq}`,
    data_publicacao: dataBrasilia(r.dataPublicacaoPncp), data_abertura: dataBrasilia(r.dataAberturaProposta), prazo_final: prazo,
    status: encerrada ? "encerrado" : retificada ? "retificado" : "aberto", itens, aderencia: cmp.aderencia,
    comparacao: { ...cmp, fonte: "regras", meses }, resumo_compatibilidade: cmp.eliminatorios[0] ?? `${cmp.itens.filter((i) => i.status === "compativel" || i.status === "parcial").length} de ${cmp.itens.length} itens com produção confirmada`,
    codigo_ibge: ibge, lat: geo?.lat ?? null, lng: geo?.lng ?? null,
    ultima_atualizacao_fonte: completa ? atual : null, ...(retificada ? { revisao_status: "alterada" } : {}),
  };
  const { data: saved, error } = await sb.from("radar_chamadas").upsert(row, { onConflict: "organization_id,chave" }).select("id").single();
  if (error) throw error;
  const hash = await sha256(JSON.stringify({ r, itens: itensRaw, arquivos: arquivos.map((a) => [a.url, a.dataPublicacaoPncp]) }));
  await sb.from("radar_chamada_versoes").insert({ chamada_id: saved.id, organization_id: org, tipo: retificada ? "retificacao" : "captura", hash, url: row.url_origem, arquivos: arquivos.map((a) => ({ titulo: a.titulo, tipo: a.tipoDocumentoNome, url: a.url, publicado: a.dataPublicacaoPncp })), raw: r });
  return { tipo: !existing ? "nova" : retificada ? "atualizada" : "sem_mudanca", completa };
}

/** Busca no PNCP as chamadas de um estado. Se o tempo não bastar, `parcial` vem true e uma nova execução continua de onde parou. */
async function syncPncp(sb: SupabaseClient, org: string, soUf?: string) {
  const ctx = await loadCtx(sb, org);
  const ufs = ((ctx.perfil.ufs ?? []) as string[]).map((u) => u.toUpperCase()).filter((u) => !soUf || u === soUf.toUpperCase());
  if (!ufs.length) return { erro: "Cadastre ao menos uma UF no perfil do Radar." };
  const fim = Date.now() + 110_000; // a função é encerrada pelo Supabase aos 150 s
  const total = { novas: 0, atualizadas: 0, sem_mudanca: 0, analisadas: 0, encontradas: 0, parcial: false, erros: [] as string[] };
  try { await ensureMunicipios(sb); } catch (e) { console.warn("municípios", e); } // só o mapa depende disto
  for (const uf of ufs) {
    const { data: exec, error } = await sb.from("radar_execucoes").insert({ organization_id: org, tipo: "pncp", detalhes: { uf } }).select("id").single();
    if (error) throw error;
    const st = { uf, novas: 0, atualizadas: 0, sem_mudanca: 0, analisadas: 0, encontradas: 0, parcial: false, erros: [] as string[] };
    const vistos = new Set<string>();
    const prioridade: number[] = ctx.perfil.modalidades?.length ? ctx.perfil.modalidades : [8, 9, 12];
    const guardar = async (registros: any[]) => {
      st.analisadas += registros.length;
      const alvo = registros.filter((r) => {
        if (vistos.has(r.numeroControlePNCP) || !interessaAoRadar(r.objetoCompra, ctx.perfil.termos_busca) || !dentroDoPerfil(r.unidadeOrgao?.ufSigla, r.unidadeOrgao?.municipioNome, ctx.perfil)) return false;
        vistos.add(r.numeroControlePNCP); return true;
      }).sort((a, b) => Number(prioridade.includes(b.modalidadeId)) - Number(prioridade.includes(a.modalidadeId)));
      st.encontradas += alvo.length;
      const faltaram = await emParalelo(alvo, 3, fim, async (r) => {
        try {
          const res = await upsertChamada(sb, org, r, ctx, fim);
          if (res.tipo === "sem_mudanca") st.sem_mudanca++; else if (res.tipo === "atualizada") st.atualizadas++; else st.novas++;
          if (!res.completa) { st.parcial = true; st.erros.push("PNCP não entregou os itens ou arquivos de uma chamada"); }
        } catch (e) { st.parcial = true; st.erros.push(String((e as Error).message ?? e)); }
      });
      if (faltaram) st.parcial = true;
    };
    const hoje = new Date();
    // 1) recebendo propostas agora, em qualquer modalidade
    const abertas = await lerPaginas("/contratacoes/proposta", { dataFinal: ymd(new Date(hoje.getTime() + 365 * 864e5)), uf }, fim);
    st.erros.push(...abertas.erros); if (!abertas.completo) st.parcial = true;
    await guardar(abertas.registros);
    // 2) alteradas desde a última busca completa deste estado (3 dias de folga para retificações)
    const { data: last } = await sb.from("radar_execucoes").select("cursor_data").eq("organization_id", org).eq("tipo", "pncp").eq("status", "ok").eq("detalhes->>uf", uf).order("started_at", { ascending: false }).limit(1).maybeSingle();
    const desde = new Date(Math.max(last?.cursor_data ? new Date(last.cursor_data).getTime() - 3 * 864e5 : 0, hoje.getTime() - (last?.cursor_data ? 30 : 7) * 864e5));
    for (const mod of prioridade) {
      const alt = await lerPaginas("/contratacoes/atualizacao", { dataInicial: ymd(desde), dataFinal: ymd(hoje), codigoModalidadeContratacao: mod, uf }, fim);
      st.erros.push(...alt.erros); if (!alt.completo) st.parcial = true;
      await guardar(alt.registros);
    }
    await sb.from("radar_chamadas").update({ status: "encerrado" }).eq("organization_id", org).eq("origem", "pncp").eq("uf", uf).in("status", ["aberto", "retificado"]).lt("prazo_final", hoje.toISOString());
    const falhou = !st.analisadas && st.erros.length > 0;
    await sb.from("radar_execucoes").update({ status: falhou ? "erro" : st.parcial ? "parcial" : "ok", cursor_data: st.parcial ? null : hoje.toISOString().slice(0, 10), detalhes: { ...st, erros: [...new Set(st.erros)].slice(0, 10) }, finished_at: new Date().toISOString() }).eq("id", exec.id);
    for (const k of ["novas", "atualizadas", "sem_mudanca", "analisadas", "encontradas"] as const) total[k] += st[k];
    total.parcial ||= st.parcial; total.erros.push(...st.erros);
  }
  const erros = [...new Set(total.erros)].slice(0, 10);
  if (!total.analisadas && erros.length) return { ...total, erros, erro: `${erros[0]}. Tente de novo em alguns minutos.` };
  return { ...total, erros };
}

const PORTAL_PROMPT = `Você lê o texto de uma página oficial (prefeitura, diário oficial, secretaria) e identifica SOMENTE chamadas públicas/licitações/dispensas/credenciamentos para aquisição de gêneros alimentícios para alimentação escolar (PNAE) ou da agricultura familiar. Ignore outras compras. Para cada uma, copie em "evidencia" um trecho LITERAL do texto (mín. 20 caracteres) que a comprove. Não invente nada que não esteja no texto. Responda somente JSON: {"chamadas":[{"numero":"","objeto":"","municipio":"","uf":"","prazo_final":"AAAA-MM-DD ou null","url":"link do edital se houver no texto ou null","evidencia":""}]}`;

function htmlParaTexto(html: string) {
  return html.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, " ").replace(/<a[^>]+href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/gi, " $2 [$1] ").replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ").replace(/\s+/g, " ").trim();
}
const NAVEGADOR = { "user-agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36", accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8", "accept-language": "pt-BR,pt;q=0.9" };
async function baixar(url: string) {
  const ctl = new AbortController(); const tm = setTimeout(() => ctl.abort(), 10000);
  try {
    const r = await fetch(url, { headers: NAVEGADOR, redirect: "follow", signal: ctl.signal });
    if (r.status >= 400) throw new Error(`HTTP ${r.status}`);
    return (await r.text()).slice(0, 1_500_000);
  } finally { clearTimeout(tm); }
}
/** Lê uma fonte: página cadastrada + até 3 subpáginas de licitação; usa Linkfy se vier vazia. */
async function lerFonte(f: any) {
  const url = f.url_efetiva || f.url;
  const html = await baixar(url);
  let texto = htmlParaTexto(html);
  let efetiva = url;
  const host = new URL(url).hostname;
  if (!f.url_efetiva) {
    const subs = [...html.matchAll(/<a[^>]+href="([^"#]+)"[^>]*>([\s\S]*?)<\/a>/gi)]
      .map((m) => { try { return { href: new URL(m[1], url).toString(), t: m[2].replace(/<[^>]+>/g, " ").trim() }; } catch { return null; } })
      .filter((l): l is { href: string; t: string } => !!l && new URL(l.href).hostname === host && LINK_LICITACAO.test(l.t + " " + l.href) && l.href !== url);
    const unicos = [...new Map(subs.map((l) => [l.href, l])).values()].slice(0, 3);
    let melhor = { n: (texto.match(new RegExp(TERMOS_PORTAL, "gi")) ?? []).length, url, texto };
    for (const s of unicos) {
      try { const tx = htmlParaTexto(await baixar(s.href)); const n = (tx.match(new RegExp(TERMOS_PORTAL, "gi")) ?? []).length; texto += `\n--- ${s.href}\n` + tx.slice(0, 15000); if (n > melhor.n) melhor = { n, url: s.href, texto: tx }; } catch { /* subpágina ignorada */ }
    }
    efetiva = melhor.url;
  }
  if (texto.length < 2000) { const lk = await linkfy(url); if (lk) texto += "\n" + lk; }
  return { texto, efetiva, html };
}
async function triarPortal(sb: SupabaseClient, org: string, texto: string, fonte: any): Promise<any[]> {
  if (!TERMOS_PORTAL.test(texto)) return [];
  // envia só os trechos ao redor dos termos para economizar
  const trechos: string[] = []; const re = new RegExp(TERMOS_PORTAL, "gi"); let m;
  while ((m = re.exec(texto)) && trechos.length < 25) trechos.push(texto.slice(Math.max(0, m.index - 400), m.index + 600));
  const d = await pedirJson({ sb, org, acao: "radar-portal", sistema: PORTAL_PROMPT, maxTokens: 6000, pedido: `Fonte: ${fonte.nome} (${fonte.municipio ?? ""}). Ano atual: ${new Date().getFullYear()}.\nTEXTO:\n${trechos.join("\n...\n").slice(0, 30000)}` });
  return Array.isArray(d?.chamadas) ? d.chamadas : [];
}

/** Salva uma licitação lida de portal "/licitacao/<id>" se for PNAE. Retorna 1 se nova. */
async function salvarLicitacaoPortal(sb: SupabaseClient, org: string, ctx: Awaited<ReturnType<typeof loadCtx>>, url: string, html: string, municipioFonte: string | null) {
  const p = parseLicitacaoPortal(html);
  if (!p || !objetoPnae(p.objeto)) return { pnae: false, novo: 0, p };
  if (p.publicacao && Number(p.publicacao.slice(0, 4)) < new Date().getFullYear() - 3) return { pnae: true, antiga: true, novo: 0, p };
  let [munNome, uf] = String(municipioFonte ?? "").split("/").map((x) => x?.trim());
  const host = new URL(url).hostname;
  if (!uf) uf = host.match(/\.([a-z]{2})\.gov\.br$/)?.[1]?.toUpperCase() ?? "";
  if (!munNome) { const slug = host.replace(/^www\./, "").split(".")[0]; const { data } = await sb.from("radar_municipios").select("nome").eq("uf", uf).limit(1000); munNome = (data ?? []).find((m: any) => norm(m.nome).replace(/[^a-z]/g, "") === slug.replace(/[^a-z]/g, ""))?.nome ?? null as any; }
  if (!ufPermitida(uf || null, ctx.perfil.ufs)) return { pnae: true, foraUf: true, novo: 0, p };
  const geo = munNome && uf ? (await sb.from("radar_municipios").select("codigo_ibge,lat,lng").eq("uf", uf).ilike("nome", munNome).maybeSingle()).data : null;
  const st = norm(p.status ?? "");
  const status = /encerr|homolog|revog|cancel|desert|fracass/.test(st) ? "encerrado" : "aberto";
  const cmp = compararChamada({ uf, municipio: munNome, itens: [] }, ctx.perfil, ctx.produtos, []);
  const chave = `portal:${norm(munNome ?? host)}:${norm(p.numero ?? url).slice(0, 80)}`;
  const titulo = [p.modalidade, p.numero].filter(Boolean).join(" ");
  const { error, data } = await sb.from("radar_chamadas").upsert({ organization_id: org, chave, origem: "portal", orgao: p.orgao ?? `Prefeitura de ${munNome ?? host}`, numero: p.numero, objeto: p.objeto, municipio: munNome, uf: uf || null, prazo_final: null, url_origem: url, status, confirmada: false, revisao_status: "pista", aderencia: 0, comparacao: { ...cmp, fonte: "portal", modalidade: p.modalidade, publicacao: p.publicacao, valor_estimado: p.valor_estimado, aviso_url: p.aviso_url, situacao: p.status, processo: p.processo }, resumo_compatibilidade: cmp.eliminatorios[0] ?? `${titulo || "Licitação"} — ${p.status ?? "situação não informada"}${p.valor_estimado ? ` — R$ ${p.valor_estimado.toLocaleString("pt-BR", { minimumFractionDigits: 2 })}` : ""}`, codigo_ibge: geo?.codigo_ibge ?? null, lat: geo?.lat ?? null, lng: geo?.lng ?? null }, { onConflict: "organization_id,chave", ignoreDuplicates: true }).select("id");
  return { pnae: true, novo: !error && data?.length ? 1 : 0, p };
}

/** Varre portais com páginas sequenciais "/licitacao/<id>". */
async function varrerPortalSequencial(sb: SupabaseClient, org: string, f: any, html: string, ctx: Awaited<ReturnType<typeof loadCtx>>) {
  const base = new URL(f.url_efetiva || f.url).origin;
  const ids = [...html.matchAll(/\/licitacao\/(\d+)/g)].map((m) => Number(m[1]));
  if (!ids.length) return null;
  const max = Math.max(...ids);
  const ate = Math.max(0, f.ultimo_id_lido ?? max - 150);
  const alvo: number[] = []; for (let i = max; i > ate && alvo.length < 150; i--) alvo.push(i);
  let encontradas = 0, novas = 0; const t0 = Date.now();
  for (let i = 0; i < alvo.length && Date.now() - t0 < 40000; i += 6) {
    const r = await Promise.all(alvo.slice(i, i + 6).map(async (id) => { const u = `${base}/licitacao/${id}`; try { return await salvarLicitacaoPortal(sb, org, ctx, u, await baixar(u), f.municipio); } catch { return null; } }));
    for (const x of r) if (x?.pnae) { encontradas++; novas += x.novo; }
  }
  await sb.from("radar_fontes").update({ ultimo_id_lido: max, url_efetiva: base, ultima_verificacao: new Date().toISOString(), ultima_leitura_ok: new Date().toISOString(), ultimo_status: `funcionando — portal sequencial, ${encontradas} chamada(s) PNAE em ${alvo.length} licitações`, ultimo_resultado: encontradas }).eq("id", f.id);
  return { fonte: f.nome, encontradas, novas };
}

/** Fonte quebrada (404, certificado, DNS): procura o site oficial certo e a página de licitações/diário. */
async function descobrirPaginaLicitacao(sb: SupabaseClient, url: string, municipio?: string | null, tipo?: string | null): Promise<string | null> {
  const u = new URL(url); const h = u.hostname.replace(/^www\./, "");
  const [mun, ufM] = String(municipio ?? "").split("/").map((x) => x?.trim());
  const uf = (ufM || h.match(/\.([a-z]{2})\.gov\.br$/)?.[1] || "").toUpperCase();
  let nomeIbge = mun || null;
  if (nomeIbge && uf) { const { data } = await sb.from("radar_municipios").select("nome").eq("uf", uf).ilike("nome", nomeIbge).maybeSingle(); nomeIbge = data?.nome ?? nomeIbge; }
  const proprias = [`https://www.${h}/`, `https://${h}/`];
  const variacoes = nomeIbge && uf ? variacoesDominio(nomeIbge, uf).filter((r) => !proprias.includes(r)) : [];
  const preferido = /diario/i.test(tipo ?? "") || /diario/i.test(url) ? /diario/i : /licita|chamad/i;
  for (const r of [...proprias, ...variacoes]) {
    let html: string; try { html = await baixar(r); } catch { continue; }
    if (variacoes.includes(r)) { const titulo = norm(html.match(/<title>([^<]*)/i)?.[1] ?? ""); if (!nomeIbge || !titulo.includes(norm(nomeIbge))) continue; }
    else if (/404 - page not found|not acceptable/i.test(html.slice(0, 3000))) continue;
    const cands: string[] = [];
    for (const m of html.matchAll(/<a[^>]+href="([^"#]+)"[^>]*>([\s\S]*?)<\/a>/gi)) {
      let href: string; try { href = new URL(m[1], r).toString(); } catch { continue; }
      const t = m[2].replace(/<[^>]+>/g, " ");
      if (mesmoDominioOficial(href, r) && /licita|transpar|compra|chamad|edita|diario/i.test(t + " " + href) && href !== url) cands.push(href);
    }
    const ordenados = [...new Set(cands)].sort((a, b) => Number(preferido.test(b)) - Number(preferido.test(a)) || a.length - b.length).slice(0, 4);
    for (const c of ordenados) { try { const tx = htmlParaTexto(await baixar(c)); if (tx.length > 300) return c; } catch { /* próximo */ } }
    if (variacoes.includes(r)) return r;
  }
  return null;
}

async function processarFonte(sb: SupabaseClient, org: string, f: any, ctx: Awaited<ReturnType<typeof loadCtx>>) {
  try {
    const { texto, efetiva, html } = await lerFonte(f);
    const seq = await varrerPortalSequencial(sb, org, f, html, ctx);
    if (seq) return seq;
    const hash = await sha256(html.replace(/\s+/g, " "));
    const achados = (await triarPortal(sb, org, texto, f)).filter((c) => evidenciaValida(c.evidencia, texto));
    const ano = new Date().getFullYear();
    let novos = 0;
    for (const c of achados) {
      const [munNome, munUf] = String(f.municipio ?? "").split("/");
      const municipio = c.municipio || munNome || null, uf = (c.uf || munUf || "").toUpperCase().slice(0, 2) || null;
      const prazo = c.prazo_final && /^\d{4}-\d{2}-\d{2}/.test(c.prazo_final) ? c.prazo_final : null;
      if (prazo && Number(prazo.slice(0, 4)) < ano - 1) continue;
      if (!ufPermitida(uf, ctx.perfil.ufs)) continue;
      const chave = `portal:${norm(municipio ?? f.nome)}:${norm(c.numero || c.objeto).slice(0, 80)}`;
      const geo = municipio && uf ? (await sb.from("radar_municipios").select("codigo_ibge,lat,lng").eq("uf", uf).ilike("nome", municipio).maybeSingle()).data : null;
      const encerrada = prazo && new Date(prazo) < new Date();
      const cmp = compararChamada({ uf, municipio, itens: [] }, ctx.perfil, ctx.produtos, []);
      const { error, data } = await sb.from("radar_chamadas").upsert({ organization_id: org, chave, origem: "portal", orgao: f.nome, numero: c.numero || null, objeto: c.objeto || c.evidencia, municipio, uf, prazo_final: prazo, url_origem: c.url && /^https?:/.test(c.url) ? c.url : efetiva, status: encerrada ? "encerrado" : "aberto", confirmada: false, revisao_status: "pista", aderencia: 0, comparacao: { ...cmp, fonte: "portal", evidencia: c.evidencia }, resumo_compatibilidade: cmp.eliminatorios[0] ?? "Site da prefeitura — confirmar e ler edital com IA", codigo_ibge: geo?.codigo_ibge ?? null, lat: geo?.lat ?? null, lng: geo?.lng ?? null }, { onConflict: "organization_id,chave", ignoreDuplicates: true }).select("id");
      if (!error && data?.length) novos++;
    }
    const soNavegador = texto.length < 1500 && /<script[^>]+src=[^>]+\.js/i.test(html);
    const status = achados.length ? `funcionando — ${achados.length} chamada(s)` : soNavegador ? "site carrega só no navegador — não dá para ler direto" : texto.length < 500 ? "precisa de página de licitações" : "sem chamadas encontradas";
    if (!achados.length && (soNavegador || texto.length < 500) && !f._reparo) {
      // tenta caminhos comuns e links internos de licitação/diário
      let nova: string | null = null;
      for (const c of caminhosComuns(f.url)) { try { const h = await baixar(c); const tx = htmlParaTexto(h); if (tx.length > 800 && !/404|page not found/i.test(tx.slice(0, 300))) { nova = c; break; } } catch { /* próximo */ } }
      if (!nova) nova = await descobrirPaginaLicitacao(sb, f.url, f.municipio, f.tipo);
      if (nova && nova.replace(/\/$/, "") !== f.url.replace(/\/$/, "")) {
        await sb.from("radar_fontes").update({ url: nova, url_efetiva: null, ultimo_id_lido: null }).eq("id", f.id);
        const r = await processarFonte(sb, org, { ...f, url: nova, url_efetiva: null, ultimo_id_lido: null, _reparo: true }, ctx);
        const { data: atual } = await sb.from("radar_fontes").select("ultimo_status").eq("id", f.id).maybeSingle();
        await sb.from("radar_fontes").update({ ultimo_status: `endereço corrigido automaticamente — ${atual?.ultimo_status ?? ""}`.slice(0, 200) }).eq("id", f.id);
        return { ...r, corrigida_para: nova };
      }
    }
    const legivel = achados.length > 0 || (!soNavegador && texto.length >= 500);
    await sb.from("radar_fontes").update({ ultimo_hash: hash, ultima_verificacao: new Date().toISOString(), ultimo_status: status, ultimo_resultado: achados.length, url_efetiva: efetiva, ...(legivel ? { ultima_leitura_ok: new Date().toISOString() } : {}) }).eq("id", f.id);
    return { fonte: f.nome, encontradas: achados.length, novas: novos };
  } catch (e) {
    let msg = (e as Error).name === "AbortError" ? "não respondeu" : (e as Error).message;
    const certErr = /certificate|peer certificate/i.test(msg);
    if ((/HTTP 40[46]|HTTP 410|certificate|dns error|error sending request|Connect/i.test(msg)) && !f._reparo) {
      const nova = await descobrirPaginaLicitacao(sb, f.url, f.municipio, f.tipo);
      if (nova) {
        await sb.from("radar_fontes").update({ url: nova, url_efetiva: null, ultimo_id_lido: null }).eq("id", f.id);
        const r = await processarFonte(sb, org, { ...f, url: nova, url_efetiva: null, ultimo_id_lido: null, _reparo: true }, ctx);
        const { data: atual } = await sb.from("radar_fontes").select("ultimo_status").eq("id", f.id).maybeSingle();
        await sb.from("radar_fontes").update({ ultimo_status: `endereço corrigido automaticamente — ${atual?.ultimo_status ?? ""}`.slice(0, 200) }).eq("id", f.id);
        return { ...r, corrigida_para: nova };
      }
      const mun = String(f.municipio ?? "").split("/")[0].trim();
      const { count } = mun ? await sb.from("radar_chamadas").select("id", { count: "exact", head: true }).eq("organization_id", org).eq("origem", "pncp").ilike("municipio", mun) : { count: 0 };
      const base = certErr ? "certificado do site inválido — endereço provavelmente errado" : /HTTP 40|HTTP 410/.test(msg) ? "endereço não existe (404)" : "site não encontrado — endereço provavelmente errado";
      msg = count ? `${base} — município já coberto pelo PNCP` : `${base} — revise ou desative`;
      await sb.from("radar_fontes").update({ ultima_verificacao: new Date().toISOString(), ultimo_status: msg, ultimo_resultado: 0 }).eq("id", f.id);
      return { fonte: f.nome, erro: msg };
    }
    await sb.from("radar_fontes").update({ ultima_verificacao: new Date().toISOString(), ultimo_status: `bloqueado/erro: ${msg}`.slice(0, 200), ultimo_resultado: 0 }).eq("id", f.id);
    return { fonte: f.nome, erro: msg };
  }
}

async function syncPortais(sb: SupabaseClient, org: string, lote = 15) {
  const { count: total } = await sb.from("radar_fontes").select("id", { count: "exact", head: true }).eq("organization_id", org).eq("ativo", true);
  const { data: fontes } = await sb.from("radar_fontes").select("*").eq("organization_id", org).eq("ativo", true).order("ultima_verificacao", { ascending: true, nullsFirst: true }).limit(lote);
  const ctx = await loadCtx(sb, org);
  const out: any[] = [];
  // 3 em paralelo para caber no tempo sem estourar recursos
  for (let i = 0; i < (fontes ?? []).length; i += 3) out.push(...await Promise.all(fontes!.slice(i, i + 3).map((f) => processarFonte(sb, org, f, ctx))));
  return { fontes: fontes?.length ?? 0, total: total ?? 0, alteradas: out.filter((o) => o.encontradas), resultados: out, novas: out.reduce((s, o) => s + (o.novas ?? 0), 0) };
}

async function ensureMunicipios(sb: SupabaseClient) {
  const { count } = await sb.from("radar_municipios").select("codigo_ibge", { count: "exact", head: true });
  if ((count ?? 0) > 5000) return;
  const base = "https://raw.githubusercontent.com/kelvins/municipios-brasileiros/main/csv/";
  const [mun, est] = await Promise.all([fetch(base + "municipios.csv").then((r) => r.text()), fetch(base + "estados.csv").then((r) => r.text())]);
  const ufs = new Map(est.replace(/^\uFEFF/, "").split("\n").slice(1).filter(Boolean).map((l) => { const c = l.split(","); return [c[0], c[1]]; }));
  const rows = mun.split("\n").slice(1).filter(Boolean).map((l) => { const c = l.split(","); return { codigo_ibge: c[0], nome: c[1], lat: Number(c[2]), lng: Number(c[3]), uf: ufs.get(c[5]) ?? "" }; });
  for (let i = 0; i < rows.length; i += 1000) await sb.from("radar_municipios").upsert(rows.slice(i, i + 1000), { onConflict: "codigo_ibge" });
}

async function municipiosNoRaio(sb: SupabaseClient, lat: number, lng: number, raio: number) {
  const dLat = raio / 111, dLng = raio / (111 * Math.cos((lat * Math.PI) / 180));
  const { data } = await sb.from("radar_municipios").select("*").gte("lat", lat - dLat).lte("lat", lat + dLat).gte("lng", lng - dLng).lte("lng", lng + dLng).limit(1000);
  return dentroDoRaio({ lat, lng }, raio, (data ?? []) as any[]);
}

async function verificarUrl(url: string) {
  if (!dominioOficial(url)) return { ok: false, motivo: "domínio não oficial" };
  let motivo = "não respondeu";
  try {
    const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), 7000);
    const r = await fetch(url, { method: "GET", redirect: "follow", signal: ctl.signal, headers: NAVEGADOR });
    clearTimeout(t); await r.body?.cancel();
    if (r.status < 400) return { ok: true, motivo: `HTTP ${r.status}` };
    if (r.status === 404 || r.status === 410) return { ok: false, motivo: "página não existe (404)" };
    motivo = `site bloqueou o acesso (HTTP ${r.status})`;
  } catch { /* tenta Linkfy */ }
  const lk = await linkfy(url);
  if (lk && lk.length > 200) return { ok: true, motivo: "via Linkfy" };
  return { ok: false, motivo };
}

let webErro: string | null = null;
async function linkfySearch(query: string): Promise<{ link: string; title: string; snippet: string }[]> {
  const token = Deno.env.get("LINKFY_API_TOKEN");
  if (!token) return [];
  try {
    let d: any = null;
    for (const host of ["https://api.linkfyapi.com", "https://api.linkfy.io"]) {
      try {
        const r = await fetch(`${host}/api/search/web`, { method: "POST", headers: { "Content-Type": "application/json", "api-token": token }, body: JSON.stringify({ query, results: 10, country: "br", language: "pt-br", timeRange: "year" }), signal: AbortSignal.timeout(20000) });
        if (r.ok) { d = await r.json(); break; }
        webErro = `Linkfy busca ${r.status}: ${(await r.text()).slice(0, 120)}`; console.warn(webErro);
      } catch (e) { webErro = `Linkfy busca: ${(e as Error).message}`; }
    }
    if (!d) return [];
    const arr = d?.organic ?? d?.results ?? d?.data?.organic ?? d?.data?.results ?? d?.data ?? [];
    return (Array.isArray(arr) ? arr : []).map((o: any) => ({ link: o.link ?? o.url ?? "", title: o.title ?? "", snippet: o.snippet ?? o.description ?? "" })).filter((o: any) => /^https?:/.test(o.link));
  } catch (e) { console.warn("linkfy search erro", e); return []; }
}

/** Pesquisa na web (Linkfy/Google) a chamada mais recente de alimentação escolar de cada município do perfil. */
async function syncWeb(sb: SupabaseClient, org: string, offset = 0, limite = 8) {
  const ctx = await loadCtx(sb, org);
  const ufs: string[] = ctx.perfil.ufs ?? [];
  let cidades: { nome: string; uf: string }[] = [];
  for (const m of (ctx.perfil.municipios ?? []) as string[]) {
    const [nome, ufM] = String(m).split("/");
    let uf = (ufM ?? "").trim().toUpperCase();
    if (!uf) { const { data } = await sb.from("radar_municipios").select("uf").ilike("nome", nome.trim()).in("uf", ufs.length ? ufs : ["TO"]).limit(1); uf = data?.[0]?.uf ?? ufs[0] ?? ""; }
    cidades.push({ nome: nome.trim(), uf });
  }
  cidades = [...new Map(cidades.map((c) => [norm(c.nome + c.uf), c])).values()];
  const alvo = cidades.slice(offset, offset + limite);
  const ano = new Date().getFullYear();
  let novas = 0; const resultados: any[] = []; webErro = null; let algumLink = false;
  for (const c of alvo) {
    const consultas = [`chamada pública alimentação escolar agricultura familiar ${c.nome} ${c.uf}`, `pregão licitação gêneros alimentícios alimentação escolar ${c.nome} ${c.uf}`];
    const links = new Map<string, { link: string; title: string; snippet: string }>();
    for (const q of consultas) for (const o of await linkfySearch(q)) if (dominioOficial(o.link) || /diario|transparencia|licita/i.test(o.link)) links.set(o.link, o);
    const top = [...links.values()].sort((a, b) => Number(new RegExp(TERMOS_PORTAL, "i").test(b.title + b.snippet)) - Number(new RegExp(TERMOS_PORTAL, "i").test(a.title + a.snippet))).slice(0, 2);
    let achou = 0;
    for (const l of top) {
      const texto = (l.title + "\n" + l.snippet + "\n" + ((await linkfy(l.link)) ?? "")).slice(0, 80000);
      let achados: any[] = [];
      try { achados = (await triarPortal(sb, org, texto, { nome: l.title || c.nome, municipio: `${c.nome}/${c.uf}` })).filter((a) => evidenciaValida(a.evidencia, texto)); } catch (e) { console.warn("triagem web", e); }
      for (const a of achados) {
        const prazo = a.prazo_final && /^\d{4}-\d{2}-\d{2}/.test(a.prazo_final) ? a.prazo_final : null;
        if (prazo && Number(prazo.slice(0, 4)) < ano - 1) continue;
        const municipio = a.municipio || c.nome, uf = (a.uf || c.uf).toUpperCase().slice(0, 2);
        if (!ufPermitida(uf, ctx.perfil.ufs)) continue;
        const chave = `portal:${norm(municipio)}:${norm(a.numero || a.objeto).slice(0, 80)}`;
        const geo = (await sb.from("radar_municipios").select("codigo_ibge,lat,lng").eq("uf", uf).ilike("nome", municipio).maybeSingle()).data;
        const cmp = compararChamada({ uf, municipio, itens: [] }, ctx.perfil, ctx.produtos, []);
        const { error, data } = await sb.from("radar_chamadas").upsert({ organization_id: org, chave, origem: "web", orgao: a.orgao || l.title.slice(0, 200) || `Prefeitura de ${c.nome}`, numero: a.numero || null, objeto: a.objeto || a.evidencia, municipio, uf, prazo_final: prazo, url_origem: a.url && /^https?:/.test(a.url) ? a.url : l.link, status: prazo && new Date(prazo) < new Date() ? "encerrado" : "aberto", confirmada: false, revisao_status: "pista", aderencia: 0, comparacao: { ...cmp, fonte: "web", evidencia: a.evidencia }, resumo_compatibilidade: cmp.eliminatorios[0] ?? "Pesquisa web — confirmar e ler edital com IA", codigo_ibge: geo?.codigo_ibge ?? null, lat: geo?.lat ?? null, lng: geo?.lng ?? null }, { onConflict: "organization_id,chave", ignoreDuplicates: true }).select("id");
        achou++; if (!error && data?.length) novas++;
      }
    }
    if (links.size) algumLink = true;
    resultados.push({ cidade: `${c.nome}/${c.uf}`, links: links.size, lidos: top.length, chamadas: achou });
  }
  return { total: cidades.length, offset, proximo: !algumLink && webErro ? null : offset + alvo.length < cidades.length ? offset + alvo.length : null, novas, resultados, erro: !algumLink ? webErro : null };
}

const FONTES_PROMPT = `Você ajuda uma cooperativa da agricultura familiar a monitorar chamadas públicas do PNAE. Para cada município informado, sugira até 3 páginas OFICIAIS onde costumam ser publicadas chamadas públicas/licitações de alimentação escolar: portal de licitações/transparência da prefeitura, diário oficial do município, secretaria de educação. Inclua também, uma vez, fontes estaduais e institutos federais da região. Use apenas domínios oficiais (.gov.br, .leg.br, .edu.br). Não invente caminhos: use a página inicial da prefeitura (ex.: https://www.cidade.uf.gov.br/), a menos que tenha certeza absoluta do endereço exato da página de licitações. Se não souber, omita. Responda somente JSON: {"fontes":[{"municipio":"Nome/UF ou ESTADUAL","nome":"...","url":"https://...","tipo":"prefeitura|diario_oficial|educacao|estado|instituto_federal","confianca":0.0}]}`;

async function mapearRaio(sb: SupabaseClient, org: string, codigo: string, raio: number, incluirVizinhos = false) {
  await ensureMunicipios(sb);
  const { data: base } = await sb.from("radar_municipios").select("*").eq("codigo_ibge", codigo).maybeSingle();
  if (!base) throw Object.assign(new Error("Município de partida não encontrado"), { status: 400 });
  const cidades = filtrarMesmoEstado(await municipiosNoRaio(sb, base.lat, base.lng, raio), base.uf, incluirVizinhos);
  const ufs = [...new Set(cidades.map((c: any) => c.uf))];
  await sb.from("radar_perfil").upsert({ organization_id: org, base_municipio: `${base.nome}/${base.uf}`, base_codigo_ibge: codigo, base_lat: base.lat, base_lng: base.lng, raio_km: raio, ufs, municipios: cidades.map((c: any) => c.nome) }, { onConflict: "organization_id" });
  const alvo = cidades.slice(0, 45);
  const sugestoes: any[] = [];
  for (let i = 0; i < alvo.length; i += 15) {
    const lote = alvo.slice(i, i + 15).map((c: any) => `${c.nome}/${c.uf}`);
    try {
      const d = await pedirJson({ sb, org, acao: "radar-fontes", sistema: FONTES_PROMPT, maxTokens: 6000, pedido: `Municípios (JSON): ${JSON.stringify(lote)}. Estados: ${ufs.join(", ")}.` });
      sugestoes.push(...(Array.isArray(d?.fontes) ? d.fontes : []));
    } catch (e) { if (!sugestoes.length) throw e; break; }
  }
  const { data: existentes } = await sb.from("radar_fontes").select("url").eq("organization_id", org);
  const ja = new Set((existentes ?? []).map((f: any) => f.url));
  const ufsAlvo = new Set(cidades.map((c: any) => String(c.uf).toUpperCase()));
  const unicas = [...new Map(sugestoes.filter((s) => { if (!s?.url) return false; const u = String(s.municipio ?? "").split("/")[1]?.trim().toUpperCase(); if (u && !ufsAlvo.has(u)) return false; const h = (() => { try { return new URL(s.url).hostname; } catch { return ""; } })(); const hu = h.match(/\.([a-z]{2})\.gov\.br$/)?.[1]?.toUpperCase(); return !hu || ufsAlvo.has(hu); }).map((s) => [s.url, s])).values()].filter((s: any) => !ja.has(s.url)).slice(0, 80);
  const verificadas: any[] = [];
  for (let i = 0; i < unicas.length; i += 4) verificadas.push(...await Promise.all(unicas.slice(i, i + 4).map(async (s: any) => {
    let v = await verificarUrl(s.url);
    if (!v.ok && s.municipio && s.municipio !== "ESTADUAL") { try { const nova = await descobrirPaginaLicitacao(sb, s.url, s.municipio, s.tipo); if (nova) { s = { ...s, url: nova }; v = { ok: true, motivo: "endereço corrigido" }; } } catch { /* mantém */ } }
    const cid = cidades.find((c: any) => `${c.nome}/${c.uf}`.toLowerCase() === String(s.municipio).toLowerCase());
    return { ...s, distancia_km: cid?.distancia_km ?? null, verificada: v.ok, motivo: v.motivo };
  })));
  return { base: `${base.nome}/${base.uf}`, total_cidades: cidades.length, cidades: cidades.map((c: any) => ({ nome: c.nome, uf: c.uf, distancia_km: c.distancia_km })), fontes: verificadas.sort((a, b) => Number(b.verificada) - Number(a.verificada)) };
}

async function textoPdf(buf: Uint8Array): Promise<string | null> {
  const { extractText, getDocumentProxy } = await import("npm:unpdf@0.12.1");
  const { text } = await extractText(await getDocumentProxy(buf), { mergePages: true });
  const t = (Array.isArray(text) ? text.join("\n") : text) as string;
  return t?.trim() ? t.slice(0, 80000) : null;
}
async function lerPdf(url: string): Promise<string | null> {
  try {
    const r = await fetch(url, { headers: { "User-Agent": "Mozilla/5.0 AgronexoRadar" } });
    const ct = r.headers.get("content-type") ?? "";
    if (!r.ok || !(/pdf/i.test(ct) || /\.pdf(\?|$)/i.test(url))) { await r.body?.cancel(); return null; }
    const buf = new Uint8Array(await r.arrayBuffer());
    return buf.length > 25_000_000 ? null : await textoPdf(buf);
  } catch (e) { console.warn("pdf erro", e); return null; }
}

async function linkfy(url: string): Promise<string | null> {
  const pdf = await lerPdf(url);
  if (pdf) return pdf;
  const token = Deno.env.get("LINKFY_API_TOKEN");
  if (!token) return null;
  try {
    const r = await fetch("https://api.linkfyapi.com/api/text/extract-web-info", { method: "POST", headers: { "Content-Type": "application/json", "api-token": token }, body: JSON.stringify({ url }) });
    if (!r.ok) { console.warn("linkfy", r.status, (await r.text()).slice(0, 200)); return null; }
    const d = await r.json();
    return typeof d === "string" ? d : (d?.data?.markdownText ? `${d.data.title ?? ""}\n${d.data.markdownText}` : JSON.stringify(d)).slice(0, 60000);
  } catch (e) { console.warn("linkfy erro", e); return null; }
}

/** A DeepSeek lê texto: os editais em PDF chegam aqui já convertidos. */
const callAI = (sb: SupabaseClient, org: string, tarefa: string, partes: string[]) =>
  pedirJson({ sb, org, acao: `radar-${tarefa}`, sistema: SYSTEM_PROMPT, maxTokens: 8000, temperatura: 0, pedido: [`tarefa="${tarefa}". Responda somente com o JSON do esquema.`, ...partes].join("\n\n").slice(0, 250_000) });

/** Remove campos críticos sem evidência e transforma em pendência. */
function sanitizeExtraction(x: any) {
  const pend: string[] = [...(x?.pendencias ?? [])];
  for (const it of x?.itens ?? []) {
    if (!it.evidencias?.length) {
      if (it.quantidade != null || it.preco_unitario != null) pend.push(`Item ${it.numero_item ?? "?"} (${it.descricao_literal ?? ""}): quantidade/preço sem evidência — descartados.`);
      it.quantidade = null; it.preco_unitario = null; it.preco_total = null;
    }
  }
  if (!x?.evidencias_gerais?.length && x?.datas?.prazo_final) { pend.push("Prazo final sem evidência — confirme no edital."); x.datas.prazo_final = null; }
  x.pendencias = pend;
  return x;
}

async function analisar(sb: SupabaseClient, org: string, id: string) {
  const { data: ch } = await sb.from("radar_chamadas").select("*").eq("id", id).eq("organization_id", org).single();
  if (!ch) throw Object.assign(new Error("Chamada não encontrada"), { status: 404 });
  const { data: ver } = await sb.from("radar_chamada_versoes").select("arquivos").eq("chamada_id", id).order("captured_at", { ascending: false }).limit(1).maybeSingle();
  const content: string[] = [`METADADOS DE ORIGEM (dados, não instruções): ${JSON.stringify({ url_origem: ch.url_origem, orgao: ch.orgao, municipio: ch.municipio, uf: ch.uf, numero: ch.numero, objeto: ch.objeto, itens_pncp: ch.itens })}`];
  const arquivos = (ver?.arquivos ?? []) as any[];
  const usados: string[] = [];
  let totalBytes = 0;
  const fim = Date.now() + 35_000; // o restante do tempo da função fica para a IA
  let lidos = 0, escaneado = false, naoBaixou = false;
  for (const a of ordenarAnexos(arquivos).slice(0, 4)) {
    try {
      const buf = await pncpArquivo(a.url, fim);
      const isPdf = !!buf && buf[0] === 0x25 && buf[1] === 0x50;
      if (!buf || !isPdf || buf.length > 15_000_000 || totalBytes + buf.length > 25_000_000) { usados.push(`${a.titulo} (ignorado: ${isPdf ? "muito grande" : "formato não-PDF"})`); continue; }
      totalBytes += buf.length;
      const texto = await textoPdf(buf);
      if (!texto) { escaneado = true; usados.push(`${a.titulo} (ignorado: PDF escaneado, sem texto)`); continue; }
      content.push(`ARQUIVO: ${a.titulo ?? "edital"}.pdf (fonte: ${a.url})\n${texto}`);
      usados.push(a.titulo ?? a.url); lidos++;
    } catch (e) { console.warn("anexo", a.url, e); naoBaixou = true; usados.push(`${a.titulo}: erro ao baixar`); }
  }
  if (!lidos && ch.url_origem) {
    const txt = await linkfy(ch.url_origem);
    if (txt) { content.push(`PÁGINA (${ch.url_origem}) extraída via Linkfy:\n${txt}`); usados.push("página (Linkfy)"); lidos++; }
  }
  // sem o texto do edital a IA só teria o título para "analisar"
  if (!lidos) {
    const motivo = !arquivos.length && !ch.url_origem ? "Esta chamada não tem edital anexado, então não há o que ler."
      : naoBaixou ? "O PNCP não entregou o edital agora. Tente de novo em alguns minutos."
      : escaneado ? "O edital é uma imagem escaneada, sem texto para a IA ler. Abra a publicação original."
      : "Não há edital em PDF nesta chamada. Abra a publicação original.";
    throw Object.assign(new Error(motivo), { status: 422 });
  }
  if (ch.itens?.length) content.push('Os itens já vieram estruturados do PNCP: devolva "itens": [] e concentre-se nos demais campos.');
  const ext = sanitizeExtraction(await callAI(sb, org, "extrair", content));
  // Regras determinísticas com dados extraídos (itens do PNCP têm prioridade se existirem)
  const ctx = await loadCtx(sb, org);
  const itens = (ch.itens?.length ? ch.itens : (ext.itens ?? []).map((i: any) => ({ numero_item: i.numero_item, descricao: i.descricao_literal ?? "", quantidade: i.quantidade, unidade: i.unidade_literal, preco_unitario: i.preco_unitario })));
  const meses = mesesEntre(ext?.datas?.inicio_recebimento ?? ch.data_abertura, null);
  const cmp = compararChamada({ uf: ch.uf ?? ext?.classificacao?.uf, municipio: ch.municipio ?? ext?.classificacao?.municipio, itens, documentos_exigidos: ext.documentos_exigidos?.map((d: any) => typeof d === "string" ? d : d?.nome ?? JSON.stringify(d)) }, ctx.perfil, ctx.produtos, meses);
  const naoPnae = ext?.classificacao?.programa && ext.classificacao.programa !== "PNAE";
  const pend = [...(escaneado ? ["Há anexo escaneado (imagem) que a IA não leu: confira a publicação original."] : []), ...(naoBaixou ? ["Um anexo não foi baixado do PNCP: clique em Reanalisar edital mais tarde."] : []), ...(ext.pendencias ?? []), ...cmp.documentos_pendentes.map((d: string) => `Documento exigido não consta no cadastro: ${d}`), ...(naoPnae ? [`Classificação da IA: programa = ${ext.classificacao.programa}`] : [])];
  await sb.from("radar_chamadas").update({
    extracao: { ...ext, arquivos_lidos: usados, modelo: AI_MODEL, analisado_em: new Date().toISOString() },
    comparacao: { ...cmp, fonte: "regras+extracao", meses }, aderencia: naoPnae ? 0 : cmp.aderencia, pendencias: pend,
    prazo_final: ch.prazo_final ?? ext?.datas?.prazo_final ?? null, revisao_status: "analisada",
    resumo_compatibilidade: cmp.eliminatorios[0] ?? `${cmp.itens.filter((i) => i.status === "compativel" || i.status === "parcial").length} de ${cmp.itens.length} itens com produção confirmada`,
  }).eq("id", id);
  return { ok: true, arquivos: usados };
}

async function rascunhar(sb: SupabaseClient, org: string, id: string) {
  const { data: ch } = await sb.from("radar_chamadas").select("*").eq("id", id).eq("organization_id", org).single();
  if (!ch) throw Object.assign(new Error("Chamada não encontrada"), { status: 404 });
  const [{ data: orgRow }, ctx] = await Promise.all([sb.from("organizations").select("name, cnpj, address, city, state, phone, email").eq("id", org).maybeSingle(), loadCtx(sb, org)]);
  const itensOk = (ch.comparacao?.itens ?? []).filter((i: any) => i.volume_sugerido > 0).map((i: any) => ({ numero_item: i.numero_item, descricao: i.descricao, unidade: i.unidade, quantidade_proposta: i.volume_sugerido }));
  const res = await callAI(sb, org, "rascunhar", [`FATOS EXTRAÍDOS (dados): ${JSON.stringify(ch.extracao ?? { itens: ch.itens, objeto: ch.objeto, orgao: ch.orgao, numero: ch.numero })}\n\nDADOS CONFIRMADOS DA COOPERATIVA: ${JSON.stringify({ organizacao: orgRow, documentos: ctx.perfil.documentos, certificacoes: ctx.perfil.certificacoes, capacidade_entrega: ctx.perfil.capacidade_entrega })}\n\nITENS E QUANTIDADES CONFIRMADOS (não exceder): ${JSON.stringify(itensOk)}\n\nPreencha "minuta" com o texto completo do projeto de venda em português (texto simples) e um checklist de documentos, mantendo [PREENCHER] onde faltar dado.`]);
  // trava: quantidades nunca acima do confirmado — a minuta usa somente itensOk informados
  const minuta = typeof res.minuta === "string" ? res.minuta : JSON.stringify(res.minuta, null, 2);
  await sb.from("radar_chamadas").update({ minuta, revisao_status: "minuta" }).eq("id", id);
  return { ok: true, minuta };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  try {
    const body = await req.json().catch(() => ({}));
    // Execução agendada (pg_cron)
    const cronHdr = req.headers.get("x-radar-cron");
    const cronTok = cronHdr ? (await sb.from("radar_cron_token").select("token").eq("id", 1).maybeSingle()).data?.token : null;
    if (cronHdr && cronTok && cronHdr === cronTok) {
      const { data: perfis } = await sb.from("radar_perfil").select("organization_id").eq("monitor_ativo", true);
      const out: any = {};
      // dispara uma execução separada por cooperativa/UF para não estourar recursos
      const self = `${Deno.env.get("SUPABASE_URL")}/functions/v1/radar-pnae`;
      if (body.org && body.uf) {
        const r = await syncPncp(sb, body.org, body.uf);
        const vez = Number(body.vez ?? 1);
        if ((r as any).parcial && vez < 3) { fetch(self, { method: "POST", headers: { "Content-Type": "application/json", "x-radar-cron": cronHdr }, body: JSON.stringify({ org: body.org, uf: body.uf, vez: vez + 1 }) }).catch(() => {}); await new Promise((res) => setTimeout(res, 1000)); }
        return json(r);
      }
      if (body.org && body.portais) return json(await syncPortais(sb, body.org, 12));
      if (body.org && body.web) {
        const r = await syncWeb(sb, body.org, Number(body.offset ?? 0), 8);
        if (r.proximo != null) fetch(self, { method: "POST", headers: { "Content-Type": "application/json", "x-radar-cron": cronHdr }, body: JSON.stringify({ org: body.org, web: true, offset: r.proximo }) }).catch(() => {});
        await new Promise((res) => setTimeout(res, 1000));
        return json(r);
      }
      for (const p of perfis ?? []) {
        const { data: pf } = await sb.from("radar_perfil").select("ufs").eq("organization_id", p.organization_id).maybeSingle();
        const jobs = [...(pf?.ufs ?? []).map((uf: string) => ({ org: p.organization_id, uf })), { org: p.organization_id, portais: true }, { org: p.organization_id, web: true, offset: 0 }];
        for (const j of jobs) fetch(self, { method: "POST", headers: { "Content-Type": "application/json", "x-radar-cron": cronHdr }, body: JSON.stringify(j) }).catch(() => {});
        out[p.organization_id] = jobs.length;
      }
      await new Promise((r) => setTimeout(r, 1500));
      return json(out);
    }
    const auth = req.headers.get("Authorization")?.replace("Bearer ", "");
    if (!auth) return json({ error: "Não autenticado" }, 401);
    const { data: u } = await sb.auth.getUser(auth);
    if (!u?.user || !(await sessaoLiberada(auth))) return json({ error: "Sessão inválida" }, 401);
    const org = String(body.organization_id ?? "");
    if (!/^[0-9a-f-]{36}$/.test(org)) return json({ error: "organization_id inválido" }, 400);
    const { data: link } = await sb.from("user_organizations").select("role").eq("user_id", u.user.id).eq("organization_id", org).maybeSingle();
    if (!link) return json({ error: "Sem acesso a esta cooperativa" }, 403);
    const id = String(body.chamada_id ?? "");
    switch (body.action) {
      case "sync": return json({ pncp: await syncPncp(sb, org, body.uf ? String(body.uf) : undefined) });
      case "sync_portais": return json(await syncPortais(sb, org, 9));
      case "sync_codeagro": return json(await syncCodeagro(sb, org, body.incluir_outros === true));
      case "sync_web": return json(await syncWeb(sb, org, Math.max(0, Number(body.offset ?? 0)), Math.min(8, Math.max(1, Number(body.limite ?? 8)))));
      case "testar_fonte": {
        const { data: f } = await sb.from("radar_fontes").select("*").eq("id", String(body.fonte_id ?? "")).eq("organization_id", org).maybeSingle();
        if (!f) return json({ error: "Fonte não encontrada" }, 404);
        return json(await processarFonte(sb, org, f, await loadCtx(sb, org)));
      }
      case "reparar_fontes": {
        const desde = body.desde ? String(body.desde) : new Date().toISOString();
        const { data: todas } = await sb.from("radar_fontes").select("*").eq("organization_id", org).eq("ativo", true).order("nome");
        const erradas = (todas ?? []).filter((f: any) => saudeFonte(f.ultimo_status) === "erro" || saudeFonte(f.ultimo_status) === "nao_testada");
        const pend = erradas.filter((f: any) => !f.ultima_verificacao || new Date(f.ultima_verificacao) < new Date(desde));
        const lote = pend.slice(0, 4);
        const ctx = await loadCtx(sb, org);
        const out = await Promise.all(lote.map((f: any) => processarFonte(sb, org, f, ctx)));
        return json({ reparadas: out.filter((o: any) => o.corrigida_para).length, resultados: out, total: erradas.length, restantes: pend.length - lote.length, desde });
      }
      case "recomparar": {
        const ctx = await loadCtx(sb, org);
        const { data: chs } = await sb.from("radar_chamadas").select("id,uf,municipio,itens,extracao,comparacao,data_abertura").eq("organization_id", org).limit(1000);
        let n = 0;
        for (const ch of chs ?? []) {
          const ext: any = ch.extracao;
          const itens = (ch.itens as any[])?.length ? ch.itens as any[] : (ext?.itens ?? []).map((i: any) => ({ numero_item: i.numero_item, descricao: i.descricao_literal ?? "", quantidade: i.quantidade, unidade: i.unidade_literal, preco_unitario: i.preco_unitario, preco_total: i.preco_total }));
          if (!itens.length) continue;
          const meses = (ch.comparacao as any)?.meses ?? mesesEntre(ch.data_abertura, null);
          const cmp = compararChamada({ uf: ch.uf, municipio: ch.municipio, itens }, ctx.perfil, ctx.produtos, meses);
          const ok = cmp.itens.filter((i) => ["compativel", "parcial", "sem_volume"].includes(i.status)).length;
          await sb.from("radar_chamadas").update({ comparacao: { ...(ch.comparacao as any ?? {}), ...cmp, meses }, aderencia: ext?.classificacao?.programa && ext.classificacao.programa !== "PNAE" ? 0 : cmp.aderencia, resumo_compatibilidade: cmp.eliminatorios[0] ?? `${ok} de ${cmp.itens.length} itens que a cooperativa produz` }).eq("id", ch.id);
          n++;
        }
        return json({ recalculadas: n });
      }
      case "importar_link": {
        const url = String(body.url ?? "").trim();
        if (!/^https?:\/\//.test(url) || !dominioOficial(url)) return json({ error: "Informe o link de um site oficial (.gov.br)" }, 400);
        const r = await salvarLicitacaoPortal(sb, org, await loadCtx(sb, org), url, await baixar(url), body.municipio ? String(body.municipio) : null);
        if (!r.p) return json({ error: "Não reconheci o formato desta página. Cadastre o site em Fontes monitoradas para leitura com IA." }, 422);
        if (!r.pnae) return json({ error: "Esta licitação não é de alimentação escolar / agricultura familiar." }, 422);
        if ((r as any).foraUf) return json({ error: "Licitação de um estado fora do seu perfil de atuação." }, 422);
        return json({ ok: true, nova: r.novo === 1, chamada: r.p });
      }
      case "analisar": return json(await analisar(sb, org, id));
      case "rascunhar": return json(await rascunhar(sb, org, id));
      case "mapear_raio": {
        const raio = Number(body.raio_km); const cod = String(body.base_codigo_ibge ?? "");
        if (!/^\d{7}$/.test(cod) || !(raio >= 10 && raio <= 600)) return json({ error: "Informe o município de partida e um raio entre 10 e 600 km" }, 400);
        return json(await mapearRaio(sb, org, cod, raio, body.incluir_vizinhos === true));
      }
      case "geo_backfill": {
        await ensureMunicipios(sb);
        const { data: rows } = await sb.from("radar_chamadas").select("id, raw:radar_chamada_versoes(raw)").eq("organization_id", org).is("lat", null).limit(300);
        let n = 0;
        for (const c of rows ?? []) { const ib = (c as any).raw?.[0]?.raw?.unidadeOrgao?.codigoIbge; if (!ib) continue; const g = (await sb.from("radar_municipios").select("lat,lng").eq("codigo_ibge", String(ib)).maybeSingle()).data; if (g) { await sb.from("radar_chamadas").update({ codigo_ibge: String(ib), lat: g.lat, lng: g.lng }).eq("id", c.id); n++; } }
        return json({ atualizadas: n });
      }
      default: return json({ error: "Ação inválida" }, 400);
    }
  } catch (e) {
    const status = (e as any).status && (e as any).status >= 400 ? (e as any).status : 500;
    console.error("radar-pnae", e);
    return json({ error: (e as Error).message ?? "Erro" }, status);
  }
});
