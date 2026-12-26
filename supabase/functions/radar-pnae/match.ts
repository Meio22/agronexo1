// Pure compatibility rules for Radar PNAE (no I/O) — tested in match_test.ts
export const norm = (v?: string | null) =>
  (v ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\s+/g, " ").trim();

export const UNIT_ALIASES: Record<string, string> = {
  kg: "kg", quilo: "kg", quilograma: "kg", kilo: "kg", kgs: "kg",
  un: "un", und: "un", unid: "un", unidade: "un", unidades: "un",
  l: "l", lt: "l", litro: "l", litros: "l",
  dz: "dz", duzia: "dz", maco: "maco", molho: "maco", pct: "pct", pacote: "pct",
};
export const normUnit = (u?: string | null) => {
  const n = norm(u).replace(/[^a-z]/g, "");
  return UNIT_ALIASES[n] ?? n;
};

export interface Produto { id?: string; nome: string; sinonimos: string[]; unidade: string; volume_mensal: Record<string, number> }
export interface Item { numero_item?: number | null; descricao: string; quantidade?: number | null; unidade?: string | null; preco_unitario?: number | null }

/** Exact match on name or synonym as whole words; partial word overlap = "semelhante" (never confirmed). */
export function matchProduto(desc: string, produtos: Produto[]): { produto: Produto | null; tipo: "exato" | "semelhante" | "nenhum" } {
  const d = ` ${norm(desc).replace(/[^a-z0-9 ]/g, " ")} `;
  for (const p of produtos) {
    for (const n of [p.nome, ...(p.sinonimos ?? [])]) {
      const k = norm(n);
      if (k && d.includes(` ${k} `)) return { produto: p, tipo: "exato" };
    }
  }
  for (const p of produtos) {
    const first = norm(p.nome).split(" ")[0];
    if (first.length >= 4 && d.includes(first.slice(0, Math.max(4, first.length - 2)))) return { produto: p, tipo: "semelhante" };
  }
  return { produto: null, tipo: "nenhum" };
}

/** Total confirmed volume over the months of the delivery window (1-12). */
export function volumeNoPeriodo(p: Produto, meses: number[]) {
  return meses.reduce((s, m) => s + Number(p.volume_mensal?.[String(m)] ?? 0), 0);
}

export type StatusItem = "compativel" | "parcial" | "incompativel" | "revisao_necessaria" | "sem_volume";
export interface ResultadoItem {
  numero_item: number | null; descricao: string; status: StatusItem; produto: string | null;
  volume_demanda: number | null; volume_disponivel_confirmado: number; volume_sugerido: number;
  unidade: string | null; bloqueios: string[]; justificativa: string;
}

export function compararItem(item: Item, produtos: Produto[], meses: number[]): ResultadoItem {
  const base = { numero_item: item.numero_item ?? null, descricao: item.descricao, volume_demanda: item.quantidade ?? null, unidade: item.unidade ?? null };
  const m = matchProduto(item.descricao, produtos);
  if (!m.produto) return { ...base, status: "incompativel", produto: null, volume_disponivel_confirmado: 0, volume_sugerido: 0, bloqueios: ["Produto não cadastrado na produção da cooperativa"], justificativa: "Nenhum produto ou sinônimo correspondente." };
  const disp = volumeNoPeriodo(m.produto, meses);
  if (m.tipo === "semelhante") return { ...base, status: "revisao_necessaria", produto: m.produto.nome, volume_disponivel_confirmado: disp, volume_sugerido: 0, bloqueios: [], justificativa: `Nome apenas parecido com "${m.produto.nome}" — confirme se é o mesmo produto.` };
  if (normUnit(item.unidade) !== normUnit(m.produto.unidade)) return { ...base, status: "revisao_necessaria", produto: m.produto.nome, volume_disponivel_confirmado: disp, volume_sugerido: 0, bloqueios: [], justificativa: `Unidade do edital (${item.unidade ?? "?"}) difere da cadastrada (${m.produto.unidade}).` };
  if (disp <= 0) return { ...base, status: "sem_volume", produto: m.produto.nome, volume_disponivel_confirmado: 0, volume_sugerido: 0, bloqueios: ["Informe o volume mensal deste produto"], justificativa: "A cooperativa produz, mas falta informar o volume nos meses do edital." };
  const dem = Number(item.quantidade ?? 0);
  if (!dem) return { ...base, status: "revisao_necessaria", produto: m.produto.nome, volume_disponivel_confirmado: disp, volume_sugerido: 0, bloqueios: [], justificativa: "Quantidade do edital não identificada." };
  const sug = Math.min(dem, disp);
  return { ...base, status: sug >= dem ? "compativel" : "parcial", produto: m.produto.nome, volume_disponivel_confirmado: disp, volume_sugerido: sug, bloqueios: [], justificativa: sug >= dem ? "Volume confirmado cobre a demanda." : `Cobre ${Math.round((sug / dem) * 100)}% da demanda.` };
}

export interface Perfil { ufs: string[]; municipios: string[]; certificacoes: string[]; documentos: string[] }

export function compararChamada(ch: { uf?: string | null; municipio?: string | null; itens: Item[]; documentos_exigidos?: string[] }, perfil: Perfil, produtos: Produto[], meses: number[]) {
  const eliminatorios: string[] = [];
  if (perfil.ufs.length && ch.uf && !perfil.ufs.map((u) => u.toUpperCase()).includes(ch.uf.toUpperCase())) eliminatorios.push(`UF ${ch.uf} fora da área atendida`);
  if (perfil.municipios.length && ch.municipio && !perfil.municipios.map(norm).includes(norm(ch.municipio))) eliminatorios.push(`Município ${ch.municipio} não está na lista de atendimento`);
  const possui = [...perfil.documentos, ...perfil.certificacoes].map(norm);
  const docsFaltando = (ch.documentos_exigidos ?? []).filter((d) => !possui.some((p) => p && norm(d).includes(p)));
  const itens = ch.itens.map((i) => compararItem(i, produtos, meses));
  const pontos: Record<StatusItem, number> = { compativel: 1, parcial: 0.5, revisao_necessaria: 0.25, sem_volume: 0.5, incompativel: 0 };
  const aderencia = eliminatorios.length || !itens.length ? 0 : Math.round((itens.reduce((s, r) => s + pontos[r.status], 0) / itens.length) * 100);
  return { eliminatorios, documentos_pendentes: docsFaltando, itens, aderencia };
}

/** Months (1-12) covered between two dates; defaults to the next 12 months. */
export function mesesEntre(inicio?: string | null, fim?: string | null): number[] {
  const a = inicio ? new Date(inicio) : new Date();
  const b = fim ? new Date(fim) : new Date(a.getFullYear(), a.getMonth() + 11, 1);
  if (isNaN(a.getTime()) || isNaN(b.getTime()) || b < a) return [1,2,3,4,5,6,7,8,9,10,11,12];
  const out = new Set<number>();
  const d = new Date(a.getFullYear(), a.getMonth(), 1);
  while (d <= b && out.size < 12) { out.add(d.getMonth() + 1); d.setMonth(d.getMonth() + 1); }
  return [...out];
}

/** Great-circle distance in km (Haversine). */
export function distanciaKm(aLat: number, aLng: number, bLat: number, bLng: number) {
  const R = 6371, rad = Math.PI / 180;
  const dLat = (bLat - aLat) * rad, dLng = (bLng - aLng) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(aLat * rad) * Math.cos(bLat * rad) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

export function dentroDoRaio<T extends { lat: number; lng: number }>(base: { lat: number; lng: number }, raioKm: number, lista: T[]) {
  return lista
    .map((m) => ({ ...m, distancia_km: Math.round(distanciaKm(base.lat, base.lng, m.lat, m.lng) * 10) / 10 }))
    .filter((m) => m.distancia_km <= raioKm)
    .sort((a, b) => a.distancia_km - b.distancia_km);
}

/** Official domain check for suggested sources. */
export function dominioOficial(url: string) {
  try {
    const h = new URL(url).hostname.toLowerCase();
    return /\.(gov|leg|jus|mp|edu)\.br$/.test(h) || /^(www\.)?[a-z0-9-]+\.[a-z]{2}\.gov\.br$/.test(h);
  } catch { return false; }
}

/** Chamada está na área do perfil: UF obrigatória entre as atendidas; se houver municípios listados, o município também. */
export function dentroDoPerfil(uf: string | null | undefined, municipio: string | null | undefined, perfil: { ufs?: string[] | null; municipios?: string[] | null }) {
  const ufs = (perfil.ufs ?? []).map((u) => norm(u));
  if (ufs.length && !ufs.includes(norm(uf))) return false;
  const muns = (perfil.municipios ?? []).map((m) => norm(String(m).split("/")[0]));
  if (!muns.length) return true;
  return muns.includes(norm(municipio));
}

/** Mantém só cidades do mesmo estado do ponto de partida (a menos que incluirVizinhos). */
export function filtrarMesmoEstado<T extends { uf: string }>(cidades: T[], ufOrigem: string, incluirVizinhos = false): T[] {
  return incluirVizinhos ? cidades : cidades.filter((c) => c.uf === ufOrigem);
}

/** Um achado de portal só vale se o trecho de prova realmente aparece no texto lido da página. */
export function evidenciaValida(trecho: unknown, textoPagina: string): boolean {
  if (typeof trecho !== "string") return false;
  const t = norm(trecho).replace(/\s+/g, " ").trim();
  if (t.length < 15) return false;
  return norm(textoPagina).replace(/\s+/g, " ").includes(t.slice(0, 80));
}

/** Links internos que levam a páginas de licitação/diário. */
export const LINK_LICITACAO = /licita|diario|di[aá]rio oficial|transpar|edita|chamada|chamamento|compras|pregao|preg[aã]o/i;
/** Termos para pré-filtrar se vale enviar a página à IA. */
export const TERMOS_PORTAL = /chamada p[uú]blica|chamamento|pnae|agricultura familiar|alimenta[cç][aã]o escolar|merenda|g[eê]neros aliment|credenciamento|dispensa/i;

/** Estado permitido pelo perfil: perfil sem UFs aceita tudo; UF desconhecida é bloqueada quando há UFs no perfil. */
export function ufPermitida(uf: string | null | undefined, ufsPerfil: string[] | null | undefined): boolean {
  const ufs = (ufsPerfil ?? []).map((u) => u.toUpperCase());
  if (!ufs.length) return true;
  return !!uf && ufs.includes(uf.toUpperCase());
}

const STATUS_PORTAL = /^(encerrad[ao]|abert[ao]|em andamento|suspens[ao]|cancelad[ao]|revogad[ao]|desert[ao]|fracassad[ao]|homologad[ao]|em aberto|publicad[ao])$/i;

/** Lê a página de detalhe de portais municipais no formato "/licitacao/<id>" (Modalidade, Objeto Proposto, Valor Estimado...). */
export function parseLicitacaoPortal(html: string) {
  const linhas = html.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, "\n").replace(/<[^>]*>/g, "\n").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&")
    .split("\n").map((l) => l.replace(/\s+/g, " ").trim()).filter(Boolean);
  const apos = (rotulo: RegExp) => { const i = linhas.findIndex((l) => rotulo.test(l)); return i >= 0 ? linhas[i + 1] ?? null : null; };
  const objeto = apos(/^objeto proposto$/i);
  if (!objeto) return null;
  const voltar = linhas.findIndex((l) => /^voltar [àa]s licita/i.test(l));
  const topo = voltar >= 0 ? linhas.slice(voltar + 1, voltar + 8) : [];
  const status = topo.find((l) => STATUS_PORTAL.test(l)) ?? null;
  const numeroTopo = topo.find((l) => /\d+\s*\/\s*\d{4}/.test(l) && !/processo/i.test(l)) ?? null;
  const processo = topo.find((l) => /processo/i.test(l))?.replace(/^[—–-]\s*/, "") ?? null;
  const iProc = topo.findIndex((l) => /processo/i.test(l));
  const orgao = iProc >= 0 ? topo[iProc + 1] ?? null : null;
  const pub = html.match(/Publica[çc][ãa]o:\s*(\d{2})\/(\d{2})\/(\d{4})/i);
  const valorTxt = apos(/^valor estimado$/i);
  const valor = valorTxt && /\d/.test(valorTxt) ? Number(valorTxt.replace(/[^\d,]/g, "").replace(",", ".")) : null;
  const chamada = objeto.match(/CHAMAD[AO](?:\s+P[ÚU]BLIC[AO])?\s*N?[º°o.]*\s*(\d+\s*\/\s*\d{4})/i)?.[1]?.replace(/\s/g, "");
  const anexos = [...html.matchAll(/href="([^"]*download[^"]*)"(?:(?!href=)[\s\S]){0,4000}?>\s*([^<>]+\.pdf)\s*</gi)].map((m) => ({ url: m[1], nome: m[2].trim() }));
  const aviso = anexos.find((a) => /aviso|edital|chamad/i.test(a.nome)) ?? null;
  return {
    modalidade: apos(/^modalidade$/i), status, orgao, processo, objeto,
    numero: chamada ?? numeroTopo, publicacao: pub ? `${pub[3]}-${pub[2]}-${pub[1]}` : null,
    valor_estimado: valor && valor > 0 ? valor : null, aviso_url: aviso?.url ?? null,
  };
}

/** Objeto de licitação relacionado a PNAE/alimentação escolar/agricultura familiar. */
export function objetoPnae(objeto: string | null | undefined): boolean {
  const o = norm(objeto ?? "");
  return /alimentacao escolar|merenda|agricultura familiar|pnae|generos alimenticios|hortifrut/.test(o);
}

/** Dois endereços pertencem ao mesmo domínio oficial (ex.: transparencia.x.to.gov.br ~ www.x.to.gov.br). */
export function mesmoDominioOficial(a: string, b: string): boolean {
  try {
    if (!dominioOficial(a) || !dominioOficial(b)) return false;
    const base = (u: string) => new URL(u).hostname.toLowerCase().split(".").slice(-4).join(".");
    return base(a) === base(b);
  } catch { return false; }
}

/** Endereços prováveis do site oficial de uma prefeitura a partir do nome do IBGE. */
export function variacoesDominio(nome: string, uf: string): string[] {
  const n = norm(nome).replace(/[^a-z ]/g, "").trim();
  const u = uf.toLowerCase();
  const palavras = n.split(/\s+/);
  const semConectivos = palavras.filter((p) => !/^(d[oae]s?|e)$/.test(p)).join("");
  const iCon = palavras.findIndex((p, i) => i > 0 && /^(d[oae]s?)$/.test(p));
  const slugs = [palavras.join(""), semConectivos, iCon > 0 ? palavras.slice(0, iCon).join("") : ""].filter((s) => s.length > 2);
  return [...new Set(slugs)].flatMap((s) => [`https://www.${s}.${u}.gov.br/`, `https://${s}.${u}.gov.br/`]);
}

/** Caminhos comuns de licitação/diário em sites de prefeitura. */
export function caminhosComuns(url: string): string[] {
  const o = new URL(url).origin;
  return ["/licitacao", "/licitacoes", "/diariooficial", "/diario-oficial", "/transparencia", "/portal/licitacoes", "/chamadapublica"].map((p) => o + p).filter((u) => u !== url.replace(/\/$/, ""));
}

/** Situação de saúde de uma fonte pelo texto do status. */
export function saudeFonte(status: string | null | undefined): "ok" | "sem_chamadas" | "erro" | "nao_testada" {
  const s = String(status ?? "");
  if (!s) return "nao_testada";
  if (/funcionando/.test(s)) return "ok";
  if (/sem chamadas encontradas/.test(s)) return "sem_chamadas";
  return "erro";
}

// ---------- Projeto de Venda (Anexo VI) ----------
export interface ItemVenda { produto: string; descricao: string; unidade: string; quantidade: number; preco: number }
export interface Produtor { member_id: string; nome: string; cpf?: string | null; dap?: string | null; produto: string; volume: number }
export interface Alocacao { member_id: string; nome: string; cpf: string; dap: string; descricao: string; unidade: string; quantidade: number; preco: number; total: number }
export const LIMITE_DAP_PNAE = 40000;

/** Splits each item among members who produce it: never above a member's volume nor the yearly per-DAP limit; members without CPF/CAF are skipped. */
export function distribuirProjetoVenda(itens: ItemVenda[], produtores: Produtor[], limiteDap = LIMITE_DAP_PNAE) {
  const usado: Record<string, number> = {};
  const restante: Record<string, number> = {};
  const alocacoes: Alocacao[] = []; const semDados = new Set<string>(); const faltando: { descricao: string; quantidade: number }[] = [];
  for (const it of itens) {
    let falta = Number(it.quantidade) || 0;
    const cands = produtores.filter((p) => { const a = norm(p.produto), b = norm(it.produto); return a && b && (a === b || a.includes(b) || b.includes(a)); })
      .sort((x, y) => y.volume - x.volume);
    for (const p of cands) {
      if (falta <= 0) break;
      if (!p.cpf || !p.dap) { semDados.add(p.nome); continue; }
      const k = `${p.member_id}|${norm(p.produto)}`;
      const vol = restante[k] ?? p.volume;
      const porLimite = it.preco > 0 ? Math.floor(((limiteDap - (usado[p.dap] ?? 0)) / it.preco) * 100) / 100 : Infinity;
      const q = Math.max(0, Math.min(falta, vol, porLimite));
      if (q <= 0) continue;
      restante[k] = vol - q; usado[p.dap] = (usado[p.dap] ?? 0) + q * it.preco; falta -= q;
      alocacoes.push({ member_id: p.member_id, nome: p.nome, cpf: p.cpf, dap: p.dap, descricao: it.descricao, unidade: it.unidade, quantidade: q, preco: it.preco, total: Math.round(q * it.preco * 100) / 100 });
    }
    if (falta > 0) faltando.push({ descricao: it.descricao, quantidade: falta });
  }
  return { alocacoes, semDados: [...semDados], faltando };
}

// ---- CODEAGRO (SP): chamadas públicas abertas PNAE/PPAIS/PAA ----
export const CODEAGRO_BASE = "https://codeagro.agricultura.sp.gov.br";
export const CODEAGRO_API = `${CODEAGRO_BASE}/apicodeagro/api/compraspublicas`;
export type ChamadaCodeagro = { chave: string; programa: string; orgao: string; municipio: string | null; abertura: string | null; fechamento: string | null; url: string; resumo_url: string | null; encerrada: boolean };
const dataIso = (v: unknown) => { const m = String(v ?? "").match(/^(\d{4}-\d{2}-\d{2})/); return m ? m[1] : null; };
const absCodeagro = (p: unknown) => { const s = String(p ?? "").trim(); if (!s) return null; return /^https?:\/\//.test(s) ? s : `${CODEAGRO_BASE}/${s.replace(/^\/+/, "")}`; };
/** Converte a resposta da API da CODEAGRO. Por padrão só PNAE; `incluirOutros` traz PPAIS e PAA. */
export function parseCodeagro(raw: unknown, incluirOutros = false, hoje = new Date().toISOString().slice(0, 10)): ChamadaCodeagro[] {
  if (!Array.isArray(raw)) return [];
  const out: ChamadaCodeagro[] = []; const vistos = new Set<string>();
  for (const r of raw as any[]) {
    if (!r || r.ativo === false) continue;
    const programa = String(r.nomePrograma ?? "").trim().toUpperCase();
    if (!programa || (programa !== "PNAE" && !incluirOutros)) continue;
    const url = absCodeagro(r.arquivo); if (!url) continue;
    const chave = `codeagro:${r.id ?? url}`; if (vistos.has(chave)) continue; vistos.add(chave);
    const titulo = String(r.title ?? "").trim();
    const municipio = titulo.includes(" - ") ? titulo.split(" - ")[0].trim() || null : null;
    const fechamento = dataIso(r.fechamento);
    out.push({ chave, programa, orgao: String(r.orgao ?? "").trim() || titulo, municipio, abertura: dataIso(r.abertura), fechamento, url, resumo_url: absCodeagro(r.arquivoResumo), encerrada: !!fechamento && fechamento < hoje });
  }
  return out;
}

export interface ResumoCodeagro { numero: string | null; processo: string | null; certame: string | null; itens: Item[]; valor_estimado: number | null }
const numBR = (s: string) => Number(s.replace(/\./g, "").replace(",", "."));
/** Parses the "ITENS DA CHAMADA" table of a CODEAGRO summary PDF; valor_estimado = Σ quantidade × preço. */
export function parseResumoCodeagro(texto: string): ResumoCodeagro {
  const t = texto.replace(/\s+/g, " ");
  const numero = t.match(/Chamada(?: Pública)?:?\s*N?º?\s*([\d./-]+)/i)?.[1] ?? null;
  const processo = t.match(/Processo\s*N?º?:?\s*([\d./-]+)/i)?.[1] ?? null;
  const cm = t.match(/Data de Certame:\s*(\d{2})\/(\d{2})\/(\d{4})/i);
  const certame = cm ? `${cm[3]}-${cm[2]}-${cm[1]}` : null;
  const ini = t.search(/ITENS DA CHAMADA/i);
  const corpo = (ini >= 0 ? t.slice(ini + 16) : t).replace(/Produto Quantidade Preço Unidade/gi, " | ");
  const re = /([A-Za-zÀ-ÿ][^|$]*?)\s+(\d{1,3}(?:\.\d{3})*(?:,\d+)?|\d+(?:,\d+)?)\s+R\$\s*(\d{1,3}(?:\.\d{3})*,\d{2})\s+([A-Za-zÀ-ÿ]+(?:\s*\([^)]*\))?)/g;
  const itens: Item[] = []; let m; let n = 1;
  while ((m = re.exec(corpo))) {
    const q = numBR(m[2]), p = numBR(m[3]);
    if (!isFinite(q) || !isFinite(p) || q <= 0) continue;
    itens.push({ numero_item: n++, descricao: m[1].replace(/^[|\s]+/, "").trim(), quantidade: q, preco_unitario: p, unidade: m[4].trim() });
  }
  const total = itens.reduce((a, i) => a + (i.quantidade ?? 0) * (i.preco_unitario ?? 0), 0);
  return { numero, processo, certame, itens, valor_estimado: itens.length ? Math.round(total * 100) / 100 : null };
}
