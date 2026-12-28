import { supabase } from '@/integrations/supabase/client';
import { INVITE_VALID_MINUTES } from './masterInvite';

export interface Gestor { user_id: string | null; invite_id: string | null; name: string; email: string; status: 'ativo' | 'pendente' | 'enviado'; sent_at: string | null; last_error: string | null }

export const conviteVencido = (g: Pick<Gestor, 'status' | 'sent_at'>, now = Date.now()) =>
  g.status === 'enviado' && !!g.sent_at && now - new Date(g.sent_at).getTime() > INVITE_VALID_MINUTES * 60_000;

/** Pendentes primeiro (pedem ação), depois ativos, por nome. */
export const ordenarGestores = (l: Gestor[]) =>
  [...l].sort((a, b) => Number(a.status === 'ativo') - Number(b.status === 'ativo') || a.name.localeCompare(b.name, 'pt-BR'));

export async function listarGestores(): Promise<Gestor[]> {
  const { data, error } = await supabase.rpc('listar_gestores' as any);
  if (error) throw error;
  return ordenarGestores((data as any[]) || []);
}

type Pedido = { action: 'invite'; name: string; email: string } | { action: 'resend' | 'cancel'; inviteId: string } | { action: 'remove'; userId: string };

export async function chamarGestor(p: Pedido): Promise<{ error: string | null }> {
  const { data, error } = await supabase.functions.invoke('invite-gestor', { body: { ...p, origin: window.location.origin } });
  if (!error && !(data as any)?.error) return { error: null };
  let msg = (data as any)?.error as string | undefined;
  try { msg ??= (await (error as any)?.context?.json?.())?.error; } catch { /* resposta sem corpo */ }
  return { error: msg || 'Não foi possível falar com o servidor. Confira sua internet e tente de novo.' };
}
