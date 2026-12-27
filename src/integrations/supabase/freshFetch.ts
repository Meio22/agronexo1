/**
 * Sempre busca no servidor. O navegador guarda por tempo indeterminado algumas respostas de erro
 * (ex.: 300, que o banco devolve em ligação ambígua) e as repetiria mesmo com o banco já corrigido.
 */
export const freshFetch: typeof fetch = (input, init) => fetch(input, { ...init, cache: 'no-store' });
