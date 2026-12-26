import { useMemberAppAuth } from '@/contexts/MemberAppAuthContext';
import { useCallback } from 'react';

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL as string;
const SUPABASE_ANON_KEY = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string;

export function useMemberAppApi() {
  const { token, signOut } = useMemberAppAuth();

  const call = useCallback(
    async <T = any>(path: string, opts: { method?: string; body?: any; query?: Record<string, string | number> } = {}): Promise<T> => {
      const method = opts.method || 'GET';
      const url = new URL(`${SUPABASE_URL}/functions/v1/member-app-api`);
      url.searchParams.set('path', path);
      if (opts.query) Object.entries(opts.query).forEach(([k, v]) => url.searchParams.set(k, String(v)));
      const res = await fetch(url.toString(), {
        method,
        headers: {
          'Content-Type': 'application/json',
          apikey: SUPABASE_ANON_KEY,
          Authorization: `Bearer ${SUPABASE_ANON_KEY}`,
          'x-member-token': token || '',
        },
        body: opts.body ? JSON.stringify(opts.body) : undefined,
      });
      const data = await res.json().catch(() => ({}));
      if (res.status === 401) signOut();
      if (!res.ok) throw new Error(data?.error || `Erro ${res.status}`);
      return data as T;
    },
    [token, signOut],
  );

  return { call };
}
