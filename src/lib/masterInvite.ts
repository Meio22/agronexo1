import { supabase } from '@/integrations/supabase/client';

export interface MasterInvite { organization_id: string; name: string; email: string; status: 'pendente' | 'enviado' | 'aceito'; sent_at: string | null; last_error: string | null }
export type InviteState = 'pendente' | 'enviado' | 'expirado' | 'ativo';

/** Igual ao "Email OTP Expiration" do Supabase (Authentication > Providers > Email), hoje em 1 hora. */
export const INVITE_VALID_MINUTES = 60;

export const INVITE_LABEL: Record<InviteState, string> = { pendente: 'Pendente', enviado: 'Convite enviado', expirado: 'Convite expirado', ativo: 'Ativo' };

/** Quem já tem dono está ativo, mesmo sem convite (cadastro com senha). Convite aceito de um dono removido volta a pendente. */
export function inviteState(hasOwner: boolean, invite: Pick<MasterInvite, 'status' | 'sent_at'> | undefined, now = Date.now()): InviteState {
  if (hasOwner) return 'ativo';
  if (invite?.status !== 'enviado' || !invite.sent_at) return 'pendente';
  return now - new Date(invite.sent_at).getTime() > INVITE_VALID_MINUTES * 60_000 ? 'expirado' : 'enviado';
}

export async function sendMasterInvite(p: { organizationId: string; name: string; email: string }): Promise<{ error: string | null }> {
  const { data, error } = await supabase.functions.invoke('convidar-master', { body: { ...p, origin: window.location.origin } });
  if (!error && !(data as any)?.error) return { error: null };
  let msg = (data as any)?.error as string | undefined;
  try { msg ??= (await (error as any)?.context?.json?.())?.error; } catch { /* resposta sem corpo */ }
  return { error: msg || 'Não foi possível falar com o servidor. Confira sua internet e tente de novo.' };
}

/** Convites e cooperativas que já têm dono, para o status na tela do gestor. */
export async function loadMasterStatus() {
  const [inv, masters] = await Promise.all([
    supabase.from('master_invites' as any).select('organization_id,name,email,status,sent_at,last_error'),
    supabase.rpc('get_master_users_for_system_manager' as any),
  ]);
  if (inv.error || masters.error) throw inv.error || masters.error;
  return {
    invites: Object.fromEntries(((inv.data as any[]) || []).map((i) => [i.organization_id, i])) as Record<string, MasterInvite>,
    owners: new Set(((masters.data as any[]) || []).filter((m) => m.role === 'owner').map((m) => m.organization_id as string)),
  };
}
