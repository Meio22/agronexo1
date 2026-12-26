/**
 * Formatação padronizada de documentos oficiais (CPF, CAF/DAP, matrícula).
 * Não altera o dado armazenado — apenas a exibição.
 */

export function formatCPF(value?: string | null): string {
  if (!value) return '';
  const digits = String(value).replace(/\D/g, '');
  if (digits.length === 11) {
    return `${digits.slice(0, 3)}.${digits.slice(3, 6)}.${digits.slice(6, 9)}-${digits.slice(9)}`;
  }
  return String(value).trim();
}

/**
 * CAF/DAP: caixa alta, sem pontos/espaços/traços, com sufixo "CAF" apenas uma vez.
 */
export function formatCafDap(value?: string | null): string {
  if (!value) return '';
  let v = String(value).toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (!v) return '';
  const hadCaf = v.endsWith('CAF');
  v = v.replace(/(CAF)+$/, '');
  return hadCaf ? `${v}CAF` : v;
}

export function formatRegistration(value?: number | string | null, size = 6): string {
  if (value === null || value === undefined || value === '') return '';
  const raw = String(value).trim();
  if (/^\d+$/.test(raw)) return raw.padStart(size, '0');
  return raw;
}
