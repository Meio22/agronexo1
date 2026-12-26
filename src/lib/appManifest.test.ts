import { describe, it, expect } from 'vitest';
import { buildAppManifest } from './appManifest';

const org = { slug: 'cooafeto', name: 'Cooafeto', logo_url: null };

describe('buildAppManifest', () => {
  it('cliente abre no App do Cliente com escopo próprio', () => {
    const m = buildAppManifest('cliente', org);
    expect(m.start_url).toBe('/cooafeto/cliente');
    expect(m.scope).toBe('/cooafeto/cliente/');
  });
  it('cooperado abre no App do Cooperado', () => {
    const m = buildAppManifest('cooperado', org);
    expect(m.start_url).toBe('/cooafeto/app');
    expect(m.scope).toBe('/cooafeto/app/');
  });
  it('os três perfis têm ids diferentes', () => {
    const ids = new Set((['cliente', 'cooperado', 'gestor'] as const).map((k) => buildAppManifest(k, org).id));
    expect(ids.size).toBe(3);
  });
});

import { appKindFromPath } from './appManifest';
describe('appKindFromPath', () => {
  it('cliente', () => expect(appKindFromPath('/cooafeto/cliente/login')).toEqual({ kind: 'cliente', slug: 'cooafeto' }));
  it('cooperado', () => expect(appKindFromPath('/cooafeto/app')).toEqual({ kind: 'cooperado', slug: 'cooafeto' }));
  it('gestor', () => expect(appKindFromPath('/contracts/1').kind).toBe('gestor'));
  it('não confunde /application', () => expect(appKindFromPath('/x/application').kind).toBe('gestor'));
});
