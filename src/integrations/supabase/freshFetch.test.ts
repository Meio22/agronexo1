import { afterEach, expect, it, vi } from 'vitest';
import { freshFetch } from './freshFetch';

afterEach(() => vi.unstubAllGlobals());

it('nunca usa resposta guardada e preserva o pedido', async () => {
  const f = vi.fn().mockResolvedValue(new Response('[]'));
  vi.stubGlobal('fetch', f);
  await freshFetch('https://x/rest/v1/members', { method: 'POST', headers: { apikey: 'a' }, cache: 'default' });
  expect(f).toHaveBeenCalledWith('https://x/rest/v1/members', { method: 'POST', headers: { apikey: 'a' }, cache: 'no-store' });
});
