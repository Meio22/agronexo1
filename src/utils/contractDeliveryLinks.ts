import { supabase } from '@/integrations/supabase/client';
import { normalizeName } from '@/lib/normalizeName';

export interface ContractCandidate {
  id: string; // contract_product_id
  contract_id: string;
  contract_name: string;
  product_type: string;
  unit: string;
  available: number;
}

/** Contratos ativos com produto compatível (nome + unidade normalizados) e saldo disponível. */
export async function fetchContractCandidates(
  organizationId: string,
  productType: string,
  unit?: string | null,
): Promise<ContractCandidate[]> {
  const { data } = await supabase
    .from('contract_products')
    .select('id, product_type, quantity, used_quantity, unit, contract_id, contracts!inner(name, is_active, organization_id)')
    .eq('contracts.organization_id', organizationId)
    .eq('contracts.is_active', true);

  const productNorm = normalizeName(productType);
  const unitNorm = unit ? normalizeName(unit) : null;

  return (data || [])
    .filter((cp: any) => normalizeName(cp.product_type) === productNorm)
    .filter((cp: any) => (unitNorm ? normalizeName(cp.unit || '') === unitNorm : true))
    .map((cp: any) => ({
      id: cp.id,
      contract_id: cp.contract_id,
      contract_name: cp.contracts?.name ?? '—',
      product_type: cp.product_type,
      unit: cp.unit,
      available: Number(cp.quantity || 0) - Number(cp.used_quantity || 0),
    }))
    .filter((c) => c.available > 0);
}

export interface StockDeliveryLinkInput {
  organizationId: string;
  contractProductId: string;
  quantity: number;
  stockItemId: string;
  deliveryRouteOutId?: string | null;
  deliveredAt?: string | null;
  productionId?: string | null;
  sourceMemberName?: string | null;
}

/** Cria o vínculo de uma entrega (origem produção OU estoque) com um produto de contrato. */
export async function createDeliveryContractLink(input: StockDeliveryLinkInput) {
  return supabase.from('production_contract_links').insert([
    {
      organization_id: input.organizationId,
      contract_product_id: input.contractProductId,
      linked_quantity: input.quantity,
      production_id: input.productionId ?? null,
      stock_item_id: input.stockItemId,
      delivery_route_out_id: input.deliveryRouteOutId ?? null,
      delivered_at: input.deliveredAt ?? null,
      source_member_name: input.sourceMemberName ?? null,
    },
  ]);
}

/** Descobre a produção subjacente de um item de estoque (via route_productions) e se já está vinculada. */
export async function resolveStockProduction(routeProductionId: string | null | undefined) {
  if (!routeProductionId) return { productionId: null as string | null, alreadyLinked: false };
  const { data: rp } = await supabase
    .from('route_productions')
    .select('production_id')
    .eq('id', routeProductionId)
    .maybeSingle();
  const productionId = rp?.production_id ?? null;
  if (!productionId) return { productionId: null, alreadyLinked: false };
  const { data: links } = await supabase
    .from('production_contract_links')
    .select('id')
    .eq('production_id', productionId)
    .limit(1);
  return { productionId, alreadyLinked: !!(links && links.length > 0) };
}

export interface PendingRouteDelivery {
  itemId: string;
  routeId: string;
  routeCode: string;
  routeDate: string | null;
  routeStatus: string;
  deliveryPoint: string;
  stockItemId: string;
  productType: string;
  unit: string;
  memberName: string;
  quantity: number;
  productionId: string | null;
  candidates: ContractCandidate[];
}

/**
 * Lista itens de rotas de saída que ainda não geraram vínculo com contrato.
 * Considera vinculado quando existe link pela rota+estoque ou pela produção subjacente.
 */
export async function fetchPendingRouteDeliveries(organizationId: string): Promise<PendingRouteDelivery[]> {
  const [routesRes, linksRes, cpRes] = await Promise.all([
    supabase
      .from('delivery_routes_out')
      .select(`
        id, route_code, route_date, status,
        delivery_route_items(id, stock_item_id, quantity, delivery_point)
      `)
      .eq('organization_id', organizationId)
      .order('route_date', { ascending: false }),
    supabase
      .from('production_contract_links')
      .select('production_id, stock_item_id, delivery_route_out_id')
      .eq('organization_id', organizationId),
    supabase
      .from('contract_products')
      .select('id, product_type, quantity, used_quantity, unit, contract_id, contracts!inner(name, is_active, organization_id)')
      .eq('contracts.organization_id', organizationId)
      .eq('contracts.is_active', true),
  ]);

  if (routesRes.error) throw routesRes.error;
  if (linksRes.error) throw linksRes.error;
  if (cpRes.error) throw cpRes.error;

  const routes = (routesRes.data || []) as any[];
  const stockIds = Array.from(
    new Set(routes.flatMap((r) => (r.delivery_route_items || []).map((i: any) => i.stock_item_id)).filter(Boolean)),
  );
  if (stockIds.length === 0) return [];

  const { data: stockData } = await supabase
    .from('stock_items')
    .select('id, product_type, unit, member_name, route_production_id')
    .in('id', stockIds);

  const stockMap = new Map((stockData || []).map((s: any) => [s.id, s]));

  const routeProductionIds = Array.from(
    new Set((stockData || []).map((s: any) => s.route_production_id).filter(Boolean)),
  );
  const productionByRouteProduction = new Map<string, string>();
  if (routeProductionIds.length > 0) {
    const { data: rps } = await supabase
      .from('route_productions')
      .select('id, production_id')
      .in('id', routeProductionIds);
    for (const rp of rps || []) {
      if (rp.production_id) productionByRouteProduction.set(rp.id, rp.production_id);
    }
  }

  const linkedProductions = new Set(
    (linksRes.data || []).map((l: any) => l.production_id).filter(Boolean),
  );
  const linkedRouteStock = new Set(
    (linksRes.data || [])
      .filter((l: any) => l.delivery_route_out_id && l.stock_item_id)
      .map((l: any) => `${l.delivery_route_out_id}::${l.stock_item_id}`),
  );

  const candidatesByKey = new Map<string, ContractCandidate[]>();
  for (const cp of (cpRes.data || []) as any[]) {
    const available = Number(cp.quantity || 0) - Number(cp.used_quantity || 0);
    if (available <= 0) continue;
    const key = `${normalizeName(cp.product_type)}|${normalizeName(cp.unit || '')}`;
    const list = candidatesByKey.get(key) || [];
    list.push({
      id: cp.id,
      contract_id: cp.contract_id,
      contract_name: cp.contracts?.name ?? '—',
      product_type: cp.product_type,
      unit: cp.unit,
      available,
    });
    candidatesByKey.set(key, list);
  }

  const pending: PendingRouteDelivery[] = [];
  for (const route of routes) {
    for (const item of route.delivery_route_items || []) {
      const stock = stockMap.get(item.stock_item_id);
      if (!stock) continue;
      const productionId = stock.route_production_id
        ? productionByRouteProduction.get(stock.route_production_id) ?? null
        : null;
      if (productionId && linkedProductions.has(productionId)) continue;
      if (linkedRouteStock.has(`${route.id}::${item.stock_item_id}`)) continue;

      const key = `${normalizeName(stock.product_type)}|${normalizeName(stock.unit || '')}`;
      pending.push({
        itemId: item.id,
        routeId: route.id,
        routeCode: route.route_code,
        routeDate: route.route_date,
        routeStatus: route.status,
        deliveryPoint: item.delivery_point,
        stockItemId: item.stock_item_id,
        productType: stock.product_type,
        unit: stock.unit,
        memberName: stock.member_name,
        quantity: Number(item.quantity || 0),
        productionId,
        candidates: candidatesByKey.get(key) || [],
      });
    }
  }
  return pending;
}
