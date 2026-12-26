import { describe, it, expect } from 'vitest';
import { isContractInForce, todaySaoPaulo } from './contractInForce';

const base = { is_active: true, start_date: '2026-01-01', end_date: '2026-12-30', delivered_at: null };

describe('isContractInForce', () => {
  it('vale dentro do período', () => expect(isContractInForce(base, '2026-12-01')).toBe(true));
  it('vale no último dia', () => expect(isContractInForce(base, '2026-12-30')).toBe(true));
  it('não vale após o fim', () => expect(isContractInForce(base, '2026-12-31')).toBe(false));
  it('não vale antes do início', () => expect(isContractInForce(base, '2025-12-31')).toBe(false));
  it('não vale se inativo', () => expect(isContractInForce({ ...base, is_active: false }, '2026-06-01')).toBe(false));
  it('não vale se encerrado', () => expect(isContractInForce({ ...base, delivered_at: '2026-05-01' }, '2026-06-01')).toBe(false));
  it('usa o dia de São Paulo', () => expect(todaySaoPaulo(new Date('2026-12-31T01:00:00Z'))).toBe('2026-12-30'));
});

import { contractTimeline } from './contractInForce';
describe('contractTimeline', () => {
  it('29 dias para o fim → alerta', () => {
    const r = contractTimeline('2026-01-01', '2026-12-31', '2026-12-02');
    expect(r.daysLeft).toBe(29);
    expect(r.endingSoon).toBe(true);
  });
  it('30 dias para o fim → sem alerta', () => {
    expect(contractTimeline('2026-01-01', '2026-12-31', '2026-12-01').endingSoon).toBe(false);
  });
  it('% decorrido no meio do período', () => {
    expect(Math.round(contractTimeline('2026-01-01', '2026-01-11', '2026-01-06').elapsedPct)).toBe(50);
  });
});
