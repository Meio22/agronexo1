import { describe, it, expect } from 'vitest';
import { groupDeliveries, type DeliveryLink } from './clientDeliveries';

const l = (o: Partial<DeliveryLink>): DeliveryLink => ({
  id: Math.random().toString(), contract_product_id: 'cp', product_type: 'MELANCIA', unit: 'kg',
  linked_quantity: 10, value_per_unit: 2, delivered_at: null, created_at: '2026-09-22T10:00:00Z',
  delivery_route_out_id: null, route_code: null, route_date: null, ...o,
});

describe('groupDeliveries', () => {
  it('agrupa por rota e soma o mesmo produto', () => {
    const g = groupDeliveries([l({ delivery_route_out_id: 'r1', route_date: '2026-09-25' }), l({ delivery_route_out_id: 'r1', route_date: '2026-09-25' })], []);
    expect(g).toHaveLength(1);
    expect(g[0].items[0].quantity).toBe(20);
    expect(g[0].total).toBe(40);
  });
  it('sem rota, agrupa pelo dia do registro', () => {
    const g = groupDeliveries([l({ created_at: '2026-06-09T10:00:00Z' }), l({ created_at: '2026-06-10T10:00:00Z' })], []);
    expect(g.map((x) => x.date)).toEqual(['2026-06-10', '2026-06-09']);
  });
  it('não repete a rota que já pertence a um pedido do app', () => {
    expect(groupDeliveries([l({ delivery_route_out_id: 'r1' })], ['r1'])).toHaveLength(0);
  });
});
