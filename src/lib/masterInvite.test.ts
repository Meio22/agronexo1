import { describe, expect, it, vi } from 'vitest';
vi.mock('@/integrations/supabase/client', () => ({ supabase: {} }));
import { inviteState } from './masterInvite';

const now = Date.parse('2026-12-27T12:00:00Z');
const enviado = (min: number) => ({ status: 'enviado' as const, sent_at: new Date(now - min * 60_000).toISOString() });

describe('inviteState', () => {
  it('sem convite ou com envio que falhou fica pendente', () => {
    expect(inviteState(false, undefined, now)).toBe('pendente');
    expect(inviteState(false, { status: 'pendente', sent_at: null }, now)).toBe('pendente');
  });
  it('vence depois de 1 hora', () => {
    expect(inviteState(false, enviado(59), now)).toBe('enviado');
    expect(inviteState(false, enviado(61), now)).toBe('expirado');
  });
  it('com dono é ativo; dono removido volta a pendente', () => {
    expect(inviteState(true, undefined, now)).toBe('ativo');
    expect(inviteState(false, { status: 'aceito', sent_at: null }, now)).toBe('pendente');
  });
});
