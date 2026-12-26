/**
 * Normaliza nome de produto para comparação tolerante:
 * - remove espaços nas pontas
 * - colapsa múltiplos espaços/tabs em um único espaço
 * - converte para maiúsculas
 */
export const normalizeName = (s?: string | null): string =>
  (s || '').trim().replace(/\s+/g, ' ').toUpperCase();
