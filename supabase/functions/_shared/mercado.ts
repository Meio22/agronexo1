// Regras puras do Mapa de Oportunidades. Usadas pela tela e pela função prospeccao-ia. Sem dependências externas.
import { normalizar } from "../prospeccao-ia/scoring.ts";

/** Tipos de estabelecimento usados na busca da Prospecção IA e nos filtros do mapa. */
export const CATEGORIAS = ["Restaurantes", "Supermercados", "Hortifrutis", "Padarias", "Hotéis", "Lanchonetes", "Escolas particulares", "Hospitais", "Distribuidoras de alimentos", "Feiras e quitandas"] as const;
export const OUTROS = "Outros";

// A ordem importa: "Hortifruti e Supermercado" é hortifruti; "Restaurante do Hotel" é restaurante.
const PISTAS: [string, RegExp][] = [
  ["Hortifrutis", /hortifrut|horti fruti|sacolao|verdurao|frutas e verduras|loja de (frutas|verduras|legumes)|produce market|greengrocer|fruit/],
  ["Feiras e quitandas", /quitanda|\bfeiras?\b|farmers market|mercado municipal/],
  ["Distribuidoras de alimentos", /distribuidor|atacadista de alimentos|fornecedor de alimentos|food (wholesaler|distributor|products supplier)|\bceasa\b/],
  ["Supermercados", /supermerc|hipermerc|mercearia|minimerc|mercadinho|\bmercado\b|atacad|supermarket|hypermarket|grocery|empori/],
  ["Padarias", /padaria|panificadora|confeitaria|bakery/],
  ["Lanchonetes", /lanchonete|\blanches?\b|cafeteria|hamburgueria|snack bar|fast food|coffee shop/],
  ["Restaurantes", /restaurante|churrascaria|pizzaria|bistro|restaurant|marmitaria/],
  ["Hotéis", /\bhotel\b|\bhoteis\b|pousada|resort|\binn\b|lodging/],
  ["Escolas particulares", /escola|colegio|creche|school|centro educacional/],
  ["Hospitais", /hospital|maternidade/],
];

/** O Google Maps devolve o tipo do jeito dele ("Mercearia", "Grocery store"); aqui ele vira uma das categorias da Prospecção. */
export function categoriaPlayer(categoria?: string | null, nome?: string | null): string {
  for (const texto of [normalizar(categoria), normalizar(nome)]) {
    if (!texto) continue;
    const igual = CATEGORIAS.find((c) => normalizar(c) === texto);
    if (igual) return igual;
    const achou = PISTAS.find(([, r]) => r.test(texto));
    if (achou) return achou[0];
  }
  return OUTROS;
}

// ---------- Território ----------
export interface Perfil { base_lat?: number | null; base_lng?: number | null; raio_km?: number | null; ufs?: string[] | null; municipios?: string[] | null; base_municipio?: string | null }
export interface Local { lat?: number | null; lng?: number | null; cidade?: string | null; uf?: string | null }

export function distanciaKm(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const r = Math.PI / 180, x = Math.sin(((b.lat - a.lat) * r) / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(((b.lng - a.lng) * r) / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.min(1, Math.sqrt(x)));
}
export const temRaio = (p?: Perfil | null) => p?.base_lat != null && p?.base_lng != null && !!p?.raio_km;
export const temTerritorio = (p?: Perfil | null) => temRaio(p) || !!p?.municipios?.length || !!p?.ufs?.length;

/** true = dentro, false = fora, null = não dá para saber. Com base e raio vale a distância; depois a lista de cidades; por fim os estados. */
export function noTerritorio(l: Local, p?: Perfil | null): boolean | null {
  if (!temTerritorio(p)) return true;
  if (temRaio(p) && l.lat != null && l.lng != null) return distanciaKm({ lat: p!.base_lat!, lng: p!.base_lng! }, { lat: l.lat, lng: l.lng }) <= p!.raio_km!;
  const uf = l.uf?.trim().toUpperCase() || null;
  if (uf && p!.ufs?.length && !p!.ufs.includes(uf)) return false;
  if (p!.municipios?.length) return l.cidade ? p!.municipios.some((m) => normalizar(m.split("/")[0]) === normalizar(l.cidade)) : null;
  // Só há o raio e o local não tem coordenada: não é possível medir
  return temRaio(p) || !uf ? null : true;
}

// ---------- Unidades ----------
const UNIDADES: Record<string, { base: string; vale: number; nomes: string[] }> = {
  kg: { base: "massa", vale: 1, nomes: ["kg", "kgs", "quilo", "quilos", "kilo", "kilos", "quilograma"] },
  g: { base: "massa", vale: 0.001, nomes: ["g", "gr", "gramas", "grama"] },
  L: { base: "volume", vale: 1, nomes: ["l", "lt", "litro", "litros"] },
  ml: { base: "volume", vale: 0.001, nomes: ["ml"] },
  un: { base: "conta", vale: 1, nomes: ["un", "und", "unid", "unidade", "unidades"] },
  dz: { base: "conta", vale: 12, nomes: ["dz", "duzia", "duzias"] },
  molho: { base: "molho", vale: 1, nomes: ["molho", "molhos", "maco", "macos"] },
};
const acharUnidade = (u?: string | null) => { const n = normalizar(u); return Object.entries(UNIDADES).find(([, v]) => v.nomes.includes(n)) ?? null; };
const nomesDaUnidade = (u: string) => acharUnidade(u)?.[1].nomes ?? [normalizar(u)];

/** Quantas unidades do produto cabem em 1 da unidade informada. Null = não dá para converter. */
export function fatorUnidade(informada: string, doProduto: string): number | null {
  if (normalizar(informada) && normalizar(informada) === normalizar(doProduto)) return 1;
  const a = acharUnidade(informada)?.[1], b = acharUnidade(doProduto)?.[1];
  return a && b && a.base === b.base ? a.vale / b.vale : null;
}
/** Unidades em que o preço de um produto pode ser informado, começando pela do próprio produto. */
export function unidadesPara(doProduto: string): string[] {
  const u = acharUnidade(doProduto);
  return u ? [doProduto, ...Object.keys(UNIDADES).filter((k) => k !== u[0] && UNIDADES[k].base === u[1].base)] : [doProduto];
}
export function precoPorUnidade(preco: number, quantidade: number, informada: string, doProduto: string): number | null {
  const f = fatorUnidade(informada, doProduto);
  return f && preco > 0 && quantidade > 0 ? Math.round((preco / (quantidade * f)) * 10000) / 10000 : null;
}

// ---------- Preços ----------
export type TipoPreco = "varejo" | "atacado" | "referencia";
export const TIPOS_PRECO: Record<TipoPreco, string> = { varejo: "Varejo", atacado: "Atacado", referencia: "Referência" };
export interface Preco {
  product_id: string; tipo: TipoPreco; preco_unitario: number; unidade_produto: string; data_referencia: string; fonte: string;
  lead_id?: string | null; estabelecimento?: string | null; categoria?: string | null;
}
const normUn = (u: string) => acharUnidade(u)?.[0] ?? normalizar(u);
/** Se a unidade do produto mudou no cadastro, os preços antigos deixam de ser comparáveis. */
export const mesmaUnidade = (a: string, b: string) => normUn(a) === normUn(b);
const localDe = (p: Preco) => p.lead_id ?? (normalizar(p.estabelecimento) || normalizar(p.fonte));

export const media = (v: number[]): number | null => (v.length ? v.reduce((s, x) => s + x, 0) / v.length : null);
/** Quanto `valor` está acima (+) ou abaixo (-) de `base`, em %. */
export const variacao = (valor?: number | null, base?: number | null): number | null => (valor == null || !base ? null : ((valor - base) / base) * 100);

/** "2026-12-28" menos n dias. */
export function diasAntes(dia: string, n: number): string { const d = new Date(dia + "T12:00:00Z"); d.setUTCDate(d.getUTCDate() - n); return d.toISOString().slice(0, 10); }

export interface Resumo { media: number; menor: number; maior: number; locais: number; ultima: string }
/** Compara só o último preço de cada local, para quem é visitado toda semana não pesar mais que os outros. */
export function resumoPrecos(precos: Preco[], desde: string): Resumo | null {
  const ultimo = new Map<string, Preco>();
  for (const p of precos) {
    if (p.data_referencia < desde) continue;
    const k = localDe(p), a = ultimo.get(k);
    if (!a || p.data_referencia > a.data_referencia) ultimo.set(k, p);
  }
  const l = [...ultimo.values()], v = l.map((p) => Number(p.preco_unitario));
  if (!v.length) return null;
  return { media: media(v)!, menor: Math.min(...v), maior: Math.max(...v), locais: v.length, ultima: l.map((p) => p.data_referencia).sort().at(-1)! };
}

export type Tom = "ok" | "warn" | "bad" | "brand" | "neutral";
/** No varejo interessa a margem que sobra para a loja; no atacado e na referência, se o preço da cooperativa disputa a venda. */
export function competitividade(coop: number | null | undefined, mercado: number | null | undefined, tipo: TipoPreco): { tom: Tom; texto: string; margem: number | null } {
  if (!coop || coop <= 0) return { tom: "neutral", texto: "Produto sem preço", margem: null };
  if (!mercado) return { tom: "neutral", texto: "Sem preço levantado", margem: null };
  if (tipo === "varejo") {
    const margem = ((mercado - coop) / mercado) * 100;
    return margem >= 25 ? { tom: "ok", texto: "Boa margem para a loja", margem } : margem >= 10 ? { tom: "warn", texto: "Margem apertada para a loja", margem } : { tom: "bad", texto: "Sem margem para revenda", margem };
  }
  const dif = variacao(coop, mercado)!;
  return dif < -5 ? { tom: "ok", texto: "Abaixo do mercado", margem: null } : dif <= 5 ? { tom: "brand", texto: "Na média do mercado", margem: null } : dif <= 15 ? { tom: "warn", texto: "Um pouco acima", margem: null } : { tom: "bad", texto: "Acima do mercado", margem: null };
}

const chaveDoPreco = (p: { product_id: string; tipo: string; data_referencia?: string | null; preco: number; quantidade: number; unidade: string; fonte_url?: string | null; fonte: string }) =>
  [p.product_id, p.tipo, p.data_referencia ?? "", Number(p.preco), Number(p.quantidade), normUn(p.unidade), p.fonte_url || normalizar(p.fonte)].join("|");
/** Tira os que já estão gravados e os repetidos entre si. */
export function deduplicarPrecos<T extends Parameters<typeof chaveDoPreco>[0]>(novos: T[], existentes: Parameters<typeof chaveDoPreco>[0][] = []): T[] {
  const vistos = new Set(existentes.map(chaveDoPreco));
  return novos.filter((p) => { const k = chaveDoPreco(p); if (vistos.has(k)) return false; vistos.add(k); return true; });
}

// ---------- Histórico mensal ----------
export interface PrecoMensal { product_id: string; mes: string; preco: number; unidade: string; origem: "cadastro" | "informado" }
export interface MesSerie { mes: string; cooperativa: number | null; mercado: number | null; referencia: number | null; locais: number }

/** Os n meses ("YYYY-MM") que terminam no mês de `dia`. */
export function ultimosMeses(dia: string, n = 12): string[] {
  const [a, m] = dia.split("-").map(Number);
  return Array.from({ length: n }, (_, i) => { const t = a * 12 + (m - 1) - (n - 1 - i); return `${Math.floor(t / 12)}-${String((t % 12) + 1).padStart(2, "0")}`; });
}
export const mesesDoAno = (ano: number) => Array.from({ length: 12 }, (_, i) => `${ano}-${String(i + 1).padStart(2, "0")}`);

/** `precos` já filtrados por produto, território e categoria. Mercado (levantado) e referência externa nunca se misturam. */
export function serieMensal(meses: string[], precos: Preco[], coop: PrecoMensal[], tipo: "varejo" | "atacado", mesAtual: string): MesSerie[] {
  const mediaDoMes = (mes: string, t: TipoPreco) => {
    const porLocal = new Map<string, number[]>();
    for (const p of precos) if (p.tipo === t && p.data_referencia.slice(0, 7) === mes) porLocal.set(localDe(p), [...(porLocal.get(localDe(p)) ?? []), Number(p.preco_unitario)]);
    return { valor: media([...porLocal.values()].map((v) => media(v)!)), locais: porLocal.size };
  };
  const ordem = [...coop].sort((a, b) => a.mes.localeCompare(b.mes));
  return meses.map((mes) => {
    const m = mediaDoMes(mes, tipo), ate = ordem.filter((c) => c.mes.slice(0, 7) <= mes).at(-1);
    // O preço do cadastro vale até a próxima mudança; o informado à mão vale só para o mês dele.
    const vale = ate && mes <= mesAtual && (ate.mes.slice(0, 7) === mes || ate.origem === "cadastro");
    return { mes, cooperativa: vale ? Number(ate.preco) : null, mercado: m.valor, referencia: mediaDoMes(mes, "referencia").valor, locais: m.locais };
  });
}

export const MESES_MINIMOS = 6;
const NOMES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
export const nomeDoMes = (mes: string) => NOMES[Number(mes.slice(5, 7)) - 1];
const juntar = (l: string[]) => (l.length < 2 ? l.join("") : `${l.slice(0, -1).join(", ")} e ${l.at(-1)}`);
const pct = (n: number) => `${Math.abs(Math.round(n))}%`;

export interface MelhorMes { mes: string; preco: number; acimaDaMedia: number; diferencial: number | null }
export interface Periodos { situacao: "ok" | "estavel" | "insuficiente"; base: "mercado" | "referencia" | null; mesesComDado: number; melhores: MelhorMes[]; texto: string }

/** Até 3 meses com preço médio pelo menos 5% acima da média do período. Empate: maior diferença para o preço da cooperativa. */
export function melhoresPeriodos(serie: MesSerie[]): Periodos {
  const comMercado = serie.filter((s) => s.mercado != null).length, comRef = serie.filter((s) => s.referencia != null).length;
  const base = comMercado >= MESES_MINIMOS ? "mercado" : comRef >= MESES_MINIMOS ? "referencia" : null;
  if (!base) return { situacao: "insuficiente", base: null, mesesComDado: comMercado, melhores: [], texto: `Dados insuficientes: há preço levantado em ${comMercado} ${comMercado === 1 ? "mês" : "meses"} e são precisos pelo menos ${MESES_MINIMOS}.` };
  const linhas = serie.filter((s) => s[base] != null).map((s) => ({ mes: s.mes, preco: s[base]!, coop: s.cooperativa }));
  const geral = media(linhas.map((l) => l.preco))!;
  const origem = base === "referencia" ? "Pela referência externa, não pelo histórico da cooperativa" : `Pelos preços levantados em ${linhas.length} meses`;
  const melhores = linhas.map((l) => ({ mes: l.mes, preco: l.preco, acimaDaMedia: variacao(l.preco, geral)!, diferencial: l.coop ? variacao(l.preco, l.coop) : null }))
    .filter((l) => l.acimaDaMedia >= 5)
    .sort((a, b) => (Math.abs(b.preco - a.preco) > 0.005 ? b.preco - a.preco : (b.diferencial ?? -Infinity) - (a.diferencial ?? -Infinity)))
    .slice(0, 3);
  if (!melhores.length) return { situacao: "estavel", base, mesesComDado: linhas.length, melhores, texto: `${origem}, o preço quase não muda ao longo do período. Não há um mês claramente melhor para vender.` };
  const nomes = juntar([...melhores].sort((a, b) => a.mes.localeCompare(b.mes)).map((m) => nomeDoMes(m.mes)));
  return { situacao: "ok", base, mesesComDado: linhas.length, melhores, texto: `${origem}, ${melhores.length > 1 ? "os melhores meses para vender são" : "o melhor mês para vender é"} ${nomes}: preço médio ${pct(media(melhores.map((m) => m.acimaDaMedia))!)} acima da média. Concentre a colheita e feche os pedidos antes ${melhores.length > 1 ? "desses meses" : "desse mês"}.` };
}

// ---------- Lista de compradores ----------
export interface Comprador { score?: number | null; potencial_mensal?: number | null; distancia?: number | null; nome: string }
/** Maior nota primeiro; depois potencial de compra; depois o mais perto. Sem nota vai para o fim. */
export function ranquear<T extends Comprador>(l: T[]): T[] {
  return [...l].sort((a, b) => (b.score ?? -1) - (a.score ?? -1) || Number(b.potencial_mensal ?? 0) - Number(a.potencial_mensal ?? 0) || (a.distancia ?? Infinity) - (b.distancia ?? Infinity) || a.nome.localeCompare(b.nome, "pt-BR"));
}

/** Leads sem coordenada ficam em volta do centro da cidade, sem um cobrir o outro. O 1º fica no centro. */
export function espalhar(centro: { lat: number; lng: number }, i: number): { lat: number; lng: number } {
  const r = 0.0035 * Math.sqrt(i), a = i * 2.399963;
  return { lat: centro.lat + r * Math.sin(a), lng: centro.lng + (r * Math.cos(a)) / Math.cos((centro.lat * Math.PI) / 180) };
}

// ---------- Pesquisa de preços com IA ----------
export interface FonteWeb { id: string; titulo: string; texto: string; url: string; data?: string | null }
export interface PropostaPreco {
  product_id: string; produto: string; tipo: TipoPreco; preco: number; quantidade: number; unidade: string; preco_unitario: number;
  estabelecimento: string | null; cidade: string | null; uf: string | null; fonte: string; fonte_url: string; trecho: string; data_referencia: string | null;
}
const plano = (s: unknown) => String(s ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\s+/g, " ").trim();
const raizes = (s: string) => normalizar(s).split(" ").filter((p) => p.length > 2).map((p) => p.replace(/s$/, ""));

/** Todos os números de um texto em português ("R$ 1.234,50", "6,99", "500"). */
export function numerosDoTexto(t: string): number[] {
  return (t.match(/\d{1,3}(?:\.\d{3})+(?:,\d+)?|\d+(?:[.,]\d+)?/g) ?? []).map((n) => Number(/^\d{1,3}(\.\d{3})+(,\d+)?$/.test(n) ? n.replace(/\./g, "").replace(",", ".") : n.replace(",", ".")));
}

const MES3 = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
/** Data de uma publicação ("12/03/2026", "3 de mar. de 2026", "há 2 dias", ISO). Null quando não há data clara ou ela é futura. */
export function dataDaFonte(txt: string | null | undefined, hoje: string): string | null {
  const t = plano(txt);
  let m: RegExpMatchArray | null, d: string | null = null;
  if ((m = t.match(/\b(20\d\d)-(\d\d)-(\d\d)/))) d = `${m[1]}-${m[2]}-${m[3]}`;
  else if ((m = t.match(/\b(\d{1,2})\/(\d{1,2})\/(20\d\d)\b/))) d = `${m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}`;
  else if ((m = t.match(/\b(\d{1,2}) (?:de )?([a-z]{3})[a-z]*\.? (?:de )?(20\d\d)\b/)) && MES3.includes(m[2])) d = `${m[3]}-${String(MES3.indexOf(m[2]) + 1).padStart(2, "0")}-${m[1].padStart(2, "0")}`;
  else if ((m = t.match(/\bha (\d+) (hora|dia|semana)/))) d = diasAntes(hoje, m[2] === "hora" ? 0 : Number(m[1]) * (m[2] === "dia" ? 1 : 7));
  if (!d || d > hoje || Number.isNaN(Date.parse(d)) || new Date(d + "T12:00:00Z").toISOString().slice(0, 10) !== d) return null;
  return d;
}

const temPalavra = (texto: string, palavras: string[]) => palavras.some((p) => new RegExp(`(^|[^a-z])${p.replace(/[^a-z0-9]/g, ".")}([^a-z]|$)`).test(texto));

/**
 * Só passa o que pode ser conferido na própria fonte: o trecho existe nela, o preço está no trecho logo após "R$",
 * o produto é citado, a unidade aparece e tem conversão. A cidade só vale se a fonte a cita; sem cidade, vira referência.
 */
export function validarPrecosIA(itens: unknown, fontes: FonteWeb[], produtos: { id: string; name: string; unit: string }[], lugar: { cidade: string; uf: string }, hoje: string): { propostas: PropostaPreco[]; descartados: number } {
  const lista = Array.isArray(itens) ? itens : [], out: PropostaPreco[] = [];
  for (const bruto of lista) {
    const i = (bruto ?? {}) as Record<string, unknown>;
    const f = fontes.find((x) => x.id === String(i.fonte ?? "")), p = produtos.find((x) => normalizar(x.name) === normalizar(String(i.produto ?? "")));
    if (!f || !p || !/^https?:\/\//i.test(f.url)) continue;
    const texto = plano(`${f.titulo} ${f.texto}`), trecho = plano(i.trecho), preco = Number(i.preco), quantidade = Number(i.quantidade ?? 1), unidade = String(i.unidade ?? "");
    if (trecho.length < 4 || ![plano(f.titulo), plano(f.texto)].some((t) => t.includes(trecho))) continue;
    if (!(preco > 0)) continue;
    const reais = [...trecho.matchAll(/(?:r\$|\brs) ?(\d[\d.,]*)/g)].map((m) => numerosDoTexto(m[1])[0]);
    if (!reais.some((n) => Math.abs(n - preco) < 0.005)) continue;
    const citadas = new Set(raizes(texto));
    if (!raizes(p.name).every((r) => citadas.has(r))) continue;
    if (!temPalavra(texto, nomesDaUnidade(unidade))) continue;
    if (!(quantidade > 0) || (quantidade !== 1 && !numerosDoTexto(texto).some((n) => Math.abs(n - quantidade) < 0.0005))) continue;
    const unit = precoPorUnidade(preco, quantidade, unidade, p.unit);
    if (!unit) continue;
    const local = ` ${normalizar(texto)} `.includes(` ${normalizar(lugar.cidade)} `);
    const loja = String(i.estabelecimento ?? "").trim(), tipo = i.tipo === "varejo" || i.tipo === "atacado" ? i.tipo : "referencia";
    let site = f.url; try { site = new URL(f.url).hostname.replace(/^www\./, ""); } catch { /* fica o endereço */ }
    out.push({
      product_id: p.id, produto: p.name, tipo: local ? tipo : "referencia", preco, quantidade, unidade, preco_unitario: unit,
      estabelecimento: loja && texto.includes(plano(loja)) ? loja.slice(0, 200) : null, cidade: local ? lugar.cidade : null, uf: local ? lugar.uf : null,
      fonte: site, fonte_url: f.url, trecho: String(i.trecho).trim().slice(0, 500), data_referencia: dataDaFonte(f.data, hoje) ?? dataDaFonte(f.texto, hoje),
    });
  }
  const propostas = deduplicarPrecos(out);
  return { propostas, descartados: lista.length - propostas.length };
}
