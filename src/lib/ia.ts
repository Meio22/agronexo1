import { supabase } from '@/integrations/supabase/client';

/** Chama uma função do servidor e traz a mensagem de erro que ela explicou. */
export async function chamarFuncao<T>(nome: string, body: Record<string, unknown>, signal?: AbortSignal): Promise<T> {
  const { data } = await supabase.auth.getSession();
  let res: Response;
  try {
    res = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/${nome}`, {
      method: 'POST', body: JSON.stringify(body), signal,
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${data.session?.access_token}`, apikey: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY },
    });
  } catch (e) {
    if (signal?.aborted) throw e;
    throw new Error('Sem conexão com o servidor. Tente de novo.');
  }
  const r = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(r.error || 'Não foi possível concluir. Tente de novo.');
  return r as T;
}
