import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { fetchAll } from '@/lib/fetchAll';
import type { Entrega, ItemVendido, ProdutoRef } from '@/lib/resumos';
import type { Venda } from '@/lib/vendas';

export function usePrecos(org: string | null | undefined) {
  return useQuery({
    queryKey: ['resumo-precos', org], enabled: !!org,
    queryFn: () => fetchAll<ProdutoRef>((a, b) => supabase.from('products').select('name, unit, price_per_unit').eq('organization_id', org!).eq('is_active', true).order('id').range(a, b)),
  });
}

export function useResumoVendas(org: string | null | undefined, ano: number) {
  return useQuery({
    queryKey: ['resumo-vendas', org, ano], enabled: !!org,
    queryFn: async () => {
      type Link = { linked_quantity: number; delivered_at: string | null; contract_products: Entrega['item']; member_production?: { production_date: string } | null };
      const de = `${ano}-01-01`, ate = `${ano}-12-31`, item = 'contract_products!inner(product_type, unit, value_per_unit, contract_id)';
      const [vendas, itens, porData, porColheita] = await Promise.all([
        fetchAll<Venda>((a, b) => supabase.from('contracts').select('*').eq('organization_id', org!).order('id').range(a, b)),
        fetchAll<ItemVendido>((a, b) => supabase.from('contract_products').select('contract_id, quantity, used_quantity, value_per_unit').eq('organization_id', org!).order('id').range(a, b)),
        fetchAll<Link>((a, b) => supabase.from('production_contract_links').select(`linked_quantity, delivered_at, ${item}`).eq('organization_id', org!).gte('delivered_at', de).lte('delivered_at', ate).order('id').range(a, b)),
        // Sem data de entrega vale a data da produção, como em Entregas do mês
        fetchAll<Link>((a, b) => supabase.from('production_contract_links').select(`linked_quantity, delivered_at, ${item}, member_production!inner(production_date)`)
          .eq('organization_id', org!).is('delivered_at', null).gte('member_production.production_date', de).lte('member_production.production_date', ate).order('id').range(a, b)),
      ]);
      const entregas: Entrega[] = [...porData, ...porColheita].map((l) => ({ data: l.delivered_at ?? l.member_production!.production_date, quantidade: Number(l.linked_quantity), item: l.contract_products }));
      return { vendas, itens, entregas };
    },
  });
}
