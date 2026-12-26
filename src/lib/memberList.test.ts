import { describe, expect, it } from 'vitest';
import { CAF_TO_FIX, EMPTY_FILTERS, NONE, areaInHectares, cafStatus, matchesFilters, possessionLabel, productsByMember, type MemberExtras } from './memberList';

const today = '2026-12-26';
const caf = (d?: string | null, n = '123') => cafStatus({ caf_dap_number: n, caf_valid_until: d }, today).code;
const land = (o: object) => ({ member_id: 'a', property_name: null, possession_type: null, cultivated_area: null, area_unit: 'hectares', ...o });

describe('memberList', () => {
  it('calcula a situação da CAF nos limites', () => {
    expect(caf('2026-12-25')).toBe('vencida');
    expect(caf('2026-12-26')).toBe('vence');
    expect(caf('2027-02-24')).toBe('vence');
    expect(caf('2027-02-25')).toBe('ok');
    expect(caf(null)).toBe('sem_validade');
    expect(caf('2030-01-01', ' ')).toBe('sem_numero');
  });
  it('converte área e não adivinha alqueire', () => {
    expect(areaInHectares(land({ cultivated_area: 25000, area_unit: 'metros_quadrados' }))).toBeCloseTo(2.5);
    expect(areaInHectares(land({ cultivated_area: 2, area_unit: 'alqueires' }))).toBeNull();
    expect(areaInHectares(land({ cultivated_area: 0 }))).toBe(0);
  });
  it('reconhece posse digitada no app', () => expect(possessionLabel(' PROPRIETÁRIO ')).toBe('Proprietário'));
  it('junta produtos iguais e ignora rejeitados', () => {
    const p = productsByMember([
      { member_id: 'a', product_type: 'Alface' }, { member_id: 'a', product_type: 'ALFACE ' },
      { member_id: 'b', product_type: 'alface' }, { member_id: 'c', product_type: 'Mel', status: 'rejeitado' },
    ]);
    expect(p.get('a')).toEqual(['Alface']);
    expect(p.get('b')).toEqual(['Alface']);
    expect(p.has('c')).toBe(false);
  });
  it('combina filtros', () => {
    const m: any = { id: 'a', name: 'João Conceição', phone: '(65) 99999-1234', city: 'Cuiabá', registration_number: 42, status: 'active', caf_dap_number: '1', caf_valid_until: '2026-01-01' };
    const x: MemberExtras = { land: new Map([['a', land({ property_name: 'Sítio Boa Fé', possession_type: 'assentado', cultivated_area: 3 })]]), products: new Map([['a', ['Mel']]]) };
    const ok = (f: object) => matchesFilters(m, x, { ...EMPTY_FILTERS, ...f }, today);
    expect(ok({})).toBe(true);
    expect(ok({ name: 'joao', place: 'cuiaba', registration: '4', product: 'Mel', area: 'b', possession: 'assentado', caf: CAF_TO_FIX, app: 'sem' })).toBe(true);
    expect(ok({ name: 'boa fe' })).toBe(true);
    expect(ok({ contact: '999991234' })).toBe(true);
    expect(ok({ contact: 'xyz' })).toBe(false);
    expect(ok({ name: 'joao', product: NONE })).toBe(false);
    expect(ok({ area: 'a' })).toBe(false);
  });
});
