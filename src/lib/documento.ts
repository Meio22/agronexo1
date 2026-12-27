// CPF e CNPJ. Desde julho de 2026 o CNPJ pode ter letras nas 12 primeiras posições.
export type TipoDocumento = 'cpf' | 'cnpj';

/** Só letras maiúsculas e números, como é gravado no banco. */
export const normalizarDocumento = (v: unknown): string => String(v ?? '').toUpperCase().replace(/[^0-9A-Z]/g, '');

export const cpfValido = (d: string): boolean => {
  if (!/^\d{11}$/.test(d) || /^(\d)\1+$/.test(d)) return false;
  return [9, 10].every((n) => {
    let soma = 0;
    for (let i = 0; i < n; i++) soma += Number(d[i]) * (n + 1 - i);
    return ((soma * 10) % 11) % 10 === Number(d[n]);
  });
};

export const cnpjValido = (d: string): boolean => {
  if (!/^[0-9A-Z]{12}\d{2}$/.test(d) || /^(.)\1+$/.test(d)) return false;
  return [12, 13].every((n) => {
    let soma = 0;
    // Pesos de 2 a 9, da direita para a esquerda; letra vale o código ASCII menos 48
    for (let i = 0; i < n; i++) soma += (d.charCodeAt(i) - 48) * (2 + ((n - 1 - i) % 8));
    const resto = soma % 11;
    return (resto < 2 ? 0 : 11 - resto) === Number(d[n]);
  });
};

/** Tipo do documento, ou null quando não é um CPF nem um CNPJ válido. */
export const tipoDocumento = (v: unknown): TipoDocumento | null => {
  const d = normalizarDocumento(v);
  return cpfValido(d) ? 'cpf' : cnpjValido(d) ? 'cnpj' : null;
};

export const formatarDocumento = (v: unknown): string => {
  const d = normalizarDocumento(v);
  if (/^\d{11}$/.test(d)) return d.replace(/^(.{3})(.{3})(.{3})(.{2})$/, '$1.$2.$3-$4');
  if (d.length === 14) return d.replace(/^(.{2})(.{3})(.{3})(.{4})(.{2})$/, '$1.$2.$3/$4-$5');
  return String(v ?? '');
};

/** Mensagem para quem usa o sistema quando o banco recusa um cliente. */
export const explicarErroCliente = (e: { code?: string; message: string }): string =>
  e.code === '23505' ? 'Já existe um cliente com este CPF ou CNPJ.' : e.message;
