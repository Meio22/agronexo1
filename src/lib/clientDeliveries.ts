export interface DeliveryLink {
  id: string;
  contract_product_id: string;
  product_type: string;
  unit: string;
  linked_quantity: number;
  value_per_unit: number;
  delivered_at: string | null;
  created_at: string;
  delivery_route_out_id: string | null;
  route_code: string | null;
  route_date: string | null;
}

export interface CoopDelivery {
  key: string;
  date: string; // YYYY-MM-DD
  route_code: string | null;
  items: { product_type: string; unit: string; quantity: number; value: number }[];
  total: number;
}

/**
 * Agrupa as entregas registradas pela cooperativa: por rota, ou pelo dia quando não há rota.
 * Descarta as rotas já ligadas a um pedido feito pelo app (aparecem dentro do pedido).
 */
export function groupDeliveries(links: DeliveryLink[], requestRouteIds: (string | null)[]): CoopDelivery[] {
  const skip = new Set(requestRouteIds.filter(Boolean) as string[]);
  const groups = new Map<string, CoopDelivery>();
  for (const l of links) {
    if (l.delivery_route_out_id && skip.has(l.delivery_route_out_id)) continue;
    const day = (l.route_date || l.delivered_at || l.created_at).slice(0, 10);
    const key = l.delivery_route_out_id ? `r:${l.delivery_route_out_id}` : `d:${day}`;
    let g = groups.get(key);
    if (!g) {
      g = { key, date: day, route_code: l.route_code, items: [], total: 0 };
      groups.set(key, g);
    }
    const qty = Number(l.linked_quantity || 0);
    const value = qty * Number(l.value_per_unit || 0);
    const same = g.items.find((i) => i.product_type === l.product_type && i.unit === l.unit);
    if (same) { same.quantity += qty; same.value += value; }
    else g.items.push({ product_type: l.product_type, unit: l.unit, quantity: qty, value });
    g.total += value;
  }
  return [...groups.values()].sort((a, b) => b.date.localeCompare(a.date));
}
