/** Disparado quando o servidor recusa uma chamada porque falta o código de acesso (ex.: as 12 horas venceram). */
export const EVENTO_2FA = 'agronexo:2fa-pendente';

/**
 * Sempre busca no servidor. O navegador guarda por tempo indeterminado algumas respostas de erro
 * (ex.: 300, que o banco devolve em ligação ambígua) e as repetiria mesmo com o banco já corrigido.
 */
export const freshFetch: typeof fetch = async (input, init) => {
  const r = await fetch(input, { ...init, cache: 'no-store' });
  if (r.status === 403) {
    r.clone().text().then((t) => { if (t.includes('2FA_PENDENTE')) window.dispatchEvent(new Event(EVENTO_2FA)); }).catch(() => {});
  }
  return r;
};
