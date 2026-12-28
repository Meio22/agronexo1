import { describe, expect, it } from 'vitest';
import { codigoEmail, gerarCodigo, hashCodigo, iguais, mascararEmail } from './otp';

describe('código de acesso por e-mail', () => {
  it('gera sempre 6 dígitos, sem repetir o mesmo', () => {
    const s = new Set(Array.from({ length: 500 }, gerarCodigo));
    expect([...s].every((c) => /^\d{6}$/.test(c))).toBe(true);
    expect(s.size).toBeGreaterThan(480);
  });
  it('a marca muda com o usuário, o código e o segredo', async () => {
    const h = await hashCodigo('s', 'u1', '123456');
    expect(h).toMatch(/^[0-9a-f]{64}$/);
    expect(await hashCodigo('s', 'u1', '123456')).toBe(h);
    for (const [s, u, c] of [['s', 'u2', '123456'], ['s', 'u1', '123457'], ['z', 'u1', '123456']]) expect(await hashCodigo(s, u, c)).not.toBe(h);
  });
  it('compara', () => {
    expect(iguais('abc', 'abc')).toBe(true);
    for (const x of ['abd', 'ab', 'abcd', '']) expect(iguais('abc', x)).toBe(false);
  });
  it('esconde o e-mail', () => {
    expect(mascararEmail('joao@dominio.com')).toBe('j***o@dominio.com');
    expect(mascararEmail('jo@dominio.com')).toBe('j***@dominio.com');
    expect(mascararEmail('x')).toBe('***');
  });
  it('e-mail traz o código e não aceita HTML no nome', () => {
    const e = codigoEmail('<b>Ana</b>', '012345');
    expect(e.subject).toBe('Seu código de acesso — Agronexo');
    expect(e.html).toContain('012345'); expect(e.text).toContain('012345');
    expect(e.html).not.toContain('<b>Ana'); expect(e.html).toContain('10 minutos');
  });
});
