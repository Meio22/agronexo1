import { describe, expect, it, vi } from 'vitest';
vi.mock('@/integrations/supabase/client', () => ({ supabase: {} }));
import { conviteVencido, ordenarGestores, type Gestor } from './gestores';

const g = (name: string, status: Gestor['status']) => ({ name, status }) as Gestor;
const now = Date.parse('2026-12-28T12:00:00Z');
const ha = (min: number) => new Date(now - min * 60_000).toISOString();

describe('gestores', () => {
  it('convite vence em 1 hora; ativo nunca vence', () => {
    expect(conviteVencido({ status: 'enviado', sent_at: ha(59) }, now)).toBe(false);
    expect(conviteVencido({ status: 'enviado', sent_at: ha(61) }, now)).toBe(true);
    expect(conviteVencido({ status: 'ativo', sent_at: ha(999) }, now)).toBe(false);
  });
  it('pendentes vêm antes dos ativos', () => {
    expect(ordenarGestores([g('Bia', 'ativo'), g('Zeca', 'enviado'), g('Ana', 'ativo')]).map((x) => x.name)).toEqual(['Zeca', 'Ana', 'Bia']);
  });
});
