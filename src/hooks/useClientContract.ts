import { groupDeliveries, type CoopDelivery, type DeliveryLink } from '@/lib/clientDeliveries';
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useClientPortal } from '@/contexts/ClientPortalContext';

export interface ContractItem {
  id: string;
  product_type: string;
  unit: string;
  quantity: number;
  delivered: number;
  requested: number;
  pending: number;
  value_per_unit: number;
  total_value: number;
  delivered_value: number;
  pending_value: number;
  progress: number;
  stock_available: number;
}

export interface ClientRequest {
  id: string;
  requested_date: string;
  status: string;
  notes: string | null;
  review_notes: string | null;
  created_at: string;
  delivery_point_id: string | null;
  delivery_route_out_id: string | null;
  items: {
    id: string;
    product_type: string;
    quantity: number;
    unit: string;
    value_per_unit: number;
  }[];
}

export const REQUEST_STATUS: Record<string, { label: string; variant: 'ok' | 'warn' | 'bad' | 'brand' | 'neutral'; group: 'open' | 'delivered' | 'closed' }> = {
  requested: { label: 'Solicitado', variant: 'warn', group: 'open' },
  approved: { label: 'Aprovado', variant: 'brand', group: 'open' },
  in_route: { label: 'Em rota', variant: 'brand', group: 'open' },
  delivered: { label: 'Entregue', variant: 'ok', group: 'delivered' },
  rejected: { label: 'Recusado', variant: 'bad', group: 'closed' },
  cancelled: { label: 'Cancelado', variant: 'neutral', group: 'closed' },
};

const OPEN_STATUSES = ['requested', 'approved', 'in_route'];

export function useClientContractData() {
  const { contract } = useClientPortal();
  const contractId = contract?.id;

  return useQuery({
    queryKey: ['client-contract-data', contractId],
    enabled: !!contractId,
    queryFn: async () => {
      const [{ data: products, error: pErr }, { data: requests, error: rErr }, { data: points }] = await Promise.all([
        supabase
          .from('contract_products')
          .select('id, product_type, unit, quantity, used_quantity, value_per_unit, total_value')
          .eq('contract_id', contractId as string),
        supabase
          .from('client_delivery_requests')
          .select('id, requested_date, status, notes, review_notes, created_at, delivery_point_id, delivery_route_out_id, client_delivery_request_items(id, product_type, quantity, unit, value_per_unit, contract_product_id)')
          .eq('contract_id', contractId as string)
          .order('created_at', { ascending: false }),
        supabase
          .from('delivery_points')
          .select('id, name, address, city, state')
          .eq('contract_id', contractId as string)
          .eq('is_active', true),
      ]);
      const { data: deliveryLinks } = await (supabase.rpc as any)('get_my_contract_deliveries');
      if (pErr) throw pErr;
      if (rErr) throw rErr;

      const reqRows = (requests || []) as any[];

      // Quantidades já solicitadas e ainda não entregues, por produto do contrato
      const openByProduct = new Map<string, number>();
      reqRows
        .filter((r) => OPEN_STATUSES.includes(r.status))
        .forEach((r) =>
          (r.client_delivery_request_items || []).forEach((it: any) => {
            if (!it.contract_product_id) return;
            openByProduct.set(it.contract_product_id, (openByProduct.get(it.contract_product_id) || 0) + Number(it.quantity || 0));
          }),
        );

      const productNames = (products || []).map((p) => p.product_type);
      let stockByProduct = new Map<string, number>();
      if (productNames.length) {
        const { data: stock } = await supabase
          .from('stock_items')
          .select('product_type, quantity, status')
          .in('product_type', productNames);
        (stock || []).forEach((s: any) => {
          if (s.status && s.status !== 'available') return;
          stockByProduct.set(s.product_type, (stockByProduct.get(s.product_type) || 0) + Number(s.quantity || 0));
        });
      }

      const items: ContractItem[] = (products || []).map((p) => {
        const quantity = Number(p.quantity || 0);
        const delivered = Number(p.used_quantity || 0);
        const requested = openByProduct.get(p.id) || 0;
        const vpu = Number(p.value_per_unit || 0);
        const pending = Math.max(0, quantity - delivered - requested);
        return {
          id: p.id,
          product_type: p.product_type,
          unit: p.unit,
          quantity,
          delivered,
          requested,
          pending,
          value_per_unit: vpu,
          total_value: Number(p.total_value ?? quantity * vpu),
          delivered_value: delivered * vpu,
          pending_value: Math.max(0, quantity - delivered) * vpu,
          progress: quantity > 0 ? (delivered / quantity) * 100 : 0,
          stock_available: stockByProduct.get(p.product_type) || 0,
        };
      });

      const totals = {
        contracted: items.reduce((s, i) => s + i.total_value, 0),
        delivered: items.reduce((s, i) => s + i.delivered_value, 0),
        pending: items.reduce((s, i) => s + i.pending_value, 0),
        quantity: items.reduce((s, i) => s + i.quantity, 0),
        deliveredQuantity: items.reduce((s, i) => s + i.delivered, 0),
      };
      const progress = totals.contracted > 0 ? (totals.delivered / totals.contracted) * 100 : 0;

      const clientRequests: ClientRequest[] = reqRows.map((r) => ({
        id: r.id,
        requested_date: r.requested_date,
        status: r.status,
        notes: r.notes,
        review_notes: r.review_notes,
        created_at: r.created_at,
        delivery_point_id: r.delivery_point_id,
        delivery_route_out_id: r.delivery_route_out_id,
        items: (r.client_delivery_request_items || []).map((it: any) => ({
          id: it.id,
          product_type: it.product_type,
          quantity: Number(it.quantity),
          unit: it.unit,
          value_per_unit: Number(it.value_per_unit || 0),
        })),
      }));

      const coopDeliveries: CoopDelivery[] = groupDeliveries(
        ((deliveryLinks as DeliveryLink[]) || []),
        clientRequests.map((r) => r.delivery_route_out_id),
      );

      return { items, totals, progress, requests: clientRequests, coopDeliveries, deliveryPoints: points || [] };
    },
  });
}

export const formatCurrency = (v: number) =>
  new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(v || 0);
