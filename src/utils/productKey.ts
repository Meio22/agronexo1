/**
 * Identidade de produto = nome + unidade.
 * Produtos com o mesmo nome mas unidades diferentes (ex.: CHEIRO VERDE kg x un)
 * são produtos DISTINTOS em todo o sistema.
 */

export const normalizeProductName = (name?: string | null): string =>
  (name || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
    .replace(/\s+/g, ' ');

const UNIT_ALIASES: Record<string, string> = {
  kg: 'kg',
  quilo: 'kg',
  quilos: 'kg',
  kilo: 'kg',
  un: 'un',
  und: 'un',
  unid: 'un',
  unidade: 'un',
  unidades: 'un',
  uni: 'un',
  mc: 'mc',
  maco: 'mc',
  macos: 'mc',
  duzia: 'dz',
  dz: 'dz',
  l: 'l',
  litro: 'l',
  litros: 'l',
};

export const normalizeUnit = (unit?: string | null): string => {
  const raw = (unit || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
  return UNIT_ALIASES[raw] || raw;
};

/** Chave lógica única de um produto. */
export const productKey = (name?: string | null, unit?: string | null): string =>
  `${normalizeProductName(name)}|${normalizeUnit(unit)}`;

/** Rótulo de exibição: "CHEIRO VERDE (UN)". */
export const formatProductLabel = (name?: string | null, unit?: string | null): string => {
  const n = (name || '').trim();
  const u = normalizeUnit(unit);
  return u ? `${n} (${u.toUpperCase()})` : n;
};

/** Compara dois produtos considerando nome + unidade. */
export const isSameProduct = (
  a: { name?: string | null; unit?: string | null },
  b: { name?: string | null; unit?: string | null },
): boolean => productKey(a.name, a.unit) === productKey(b.name, b.unit);
