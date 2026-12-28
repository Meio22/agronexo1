import { supabase } from '@/integrations/supabase/client';

export interface Situacao2fa { liberado: boolean; obrigatorio: boolean; gestor: boolean; codigo_valido: boolean; reenvio_em: number }

/** Pergunta ao banco se a sessão atual já pode usar o sistema. Lança erro se não der para saber: na dúvida, não libera. */
export async function situacao2fa(): Promise<Situacao2fa> {
  const { data, error } = await supabase.rpc('situacao_2fa' as any);
  if (error || !data) throw error ?? new Error('sem resposta');
  return data as unknown as Situacao2fa;
}

export interface Resposta2fa { success?: boolean; error?: string; maskedEmail?: string; cooldownSeconds?: number; retryAfter?: number; novoCodigo?: boolean }

export async function chamar2fa(body: { action: 'send' } | { action: 'verify'; code: string }): Promise<Resposta2fa> {
  const { data, error } = await supabase.functions.invoke('auth-2fa', { body });
  if (!error) return data as Resposta2fa;
  try {
    const r = await (error as any).context.json();
    if (r?.error) return r;
  } catch { /* resposta sem corpo */ }
  return { error: 'Não foi possível falar com o servidor. Confira sua internet e tente de novo.' };
}
