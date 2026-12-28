import { describe, expect, it } from 'vitest';
import { alternarRecursos, RECURSOS, recursosAvulsos, temTodos } from './recursosPlano';

describe('funcionalidades do plano', () => {
  it('não repete nomes', () => expect(new Set(RECURSOS).size).toBe(RECURSOS.length));
  it('marca todas e desmarca todas', () => {
    const t = alternarRecursos([], RECURSOS, true);
    expect(temTodos(t)).toBe(true);
    expect(alternarRecursos(t, RECURSOS, false)).toEqual([]);
  });
  it('segue a ordem do menu e preserva o que foi digitado antes', () => {
    const r = alternarRecursos(['Suporte 24h', 'Radar PNAE'], ['Membros'], true);
    expect(r).toEqual(['Membros', 'Radar PNAE', 'Suporte 24h']);
    expect(recursosAvulsos(r)).toEqual(['Suporte 24h']);
  });
});
