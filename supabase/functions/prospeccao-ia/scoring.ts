// Regras puras da Prospecção IA (testadas em scoring_test.ts)

export const normalizar = (v?: string | null) =>
  (v ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9 ]/g, " ").replace(/\s+/g, " ").trim();

export const soDigitos = (v?: string | null) => (v ?? "").replace(/\D/g, "");

/** Chave de identidade: telefone (últimos 10 dígitos) ou nome+endereço normalizados */
export function chavesLead(l: { nome?: string | null; telefone?: string | null; endereco?: string | null }): string[] {
  const chaves: string[] = [];
  const tel = soDigitos(l.telefone);
  if (tel.length >= 10) chaves.push("tel:" + tel.slice(-10));
  const nome = normalizar(l.nome);
  if (nome) chaves.push("nome:" + nome + "|" + normalizar(l.endereco));
  return chaves;
}

/** Retorna só os novos (não existentes e sem repetição entre si) */
export function deduplicar<T extends { nome?: string | null; telefone?: string | null; endereco?: string | null }>(
  novos: T[], existentes: { nome?: string | null; telefone?: string | null; endereco?: string | null }[],
): T[] {
  const vistos = new Set<string>();
  existentes.forEach((e) => chavesLead(e).forEach((k) => vistos.add(k)));
  const out: T[] = [];
  for (const n of novos) {
    const ks = chavesLead(n);
    if (ks.length === 0 || ks.some((k) => vistos.has(k))) continue;
    ks.forEach((k) => vistos.add(k));
    out.push(n);
  }
  return out;
}

/** A IA só pode sugerir produtos cadastrados pela cooperativa (devolve o nome oficial) */
export function produtosValidos(sugeridos: unknown, cadastrados: string[]): string[] {
  if (!Array.isArray(sugeridos)) return [];
  const mapa = new Map(cadastrados.map((p) => [normalizar(p), p]));
  const out = new Set<string>();
  for (const s of sugeridos) {
    const nome = mapa.get(normalizar(String(s)));
    if (nome) out.add(nome);
  }
  return [...out];
}

export function limitarScore(v: unknown): number {
  const n = Math.round(Number(v));
  if (!Number.isFinite(n)) return 0;
  return Math.max(0, Math.min(100, n));
}

export function limitarPotencial(v: unknown): number {
  const n = Number(v);
  if (!Number.isFinite(n) || n < 0) return 0;
  return Math.min(n, 1_000_000);
}

/** Nota >= 60 vira qualificado (status "contato" só quando contatado) */
export const NOTA_QUALIFICADO = 60;
export const prioridadePorNota = (n: number) => (n >= 75 ? "alta" : n >= NOTA_QUALIFICADO ? "media" : "baixa");

/** Limite de créditos Linkfy da campanha: cada página custa 2 */
export const podeGastar = (usados: number, limite: number, custo = 2) => usados + custo <= limite;
