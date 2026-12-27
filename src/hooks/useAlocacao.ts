import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { fetchAll } from '@/lib/fetchAll';
import { canalDe, FIRMADAS } from '@/lib/vendas';
import type { Alocado, Entregue, PedidoMes, PlanoMes, Produtor } from '@/lib/alocacao';

const buscarProdutores = (org: string) => fetchAll<Produtor>((a, b) => supabase.from('members').select('id, name, registration_number, status, caf_dap_number, caf_valid_until').eq('organization_id', org).order('name').order('id').range(a, b));

const buscarPlano = (org: string, anos: number[]) => fetchAll<PlanoMes>((a, b) => supabase.from('member_production_plan').select('member_id, product_type, unit, year, month, estimated_quantity')
  .eq('organization_id', org).in('year', anos).gt('estimated_quantity', 0).order('id').range(a, b));

interface LinhaAlocada {
  contract_product_id: string; member_id: string; mes: string; quantity: number;
  contract_product_members: { contract_products: { product_type: string; unit: string; value_per_unit: number; contracts: { id: string; name: string; is_active: boolean; delivered_at: string | null; canal: string | null; type: string; cliente_id: string | null } } };
}
/** Contratos ativos e já entregues contam; inativos liberam a produção. */
async function buscarAlocados(org: string, de: string, ate: string): Promise<Alocado[]> {
  const linhas = await fetchAll<LinhaAlocada>((a, b) => supabase.from('contract_product_member_months')
    .select('contract_product_id, member_id, mes, quantity, contract_product_members!inner(contract_products!inner(product_type, unit, value_per_unit, contracts!inner(id, name, is_active, delivered_at, canal, type, cliente_id)))')
    .eq('organization_id', org).gte('mes', de).lte('mes', ate).order('contract_product_id').order('member_id').order('mes').range(a, b));
  return linhas.flatMap((l) => {
    const p = l.contract_product_members.contract_products, c = p.contracts;
    return c.is_active || c.delivered_at ? [{
      venda_id: c.id, venda: c.name, cliente_id: c.cliente_id, canal: canalDe(c), item_id: l.contract_product_id, product_type: p.product_type, unit: p.unit, preco: Number(p.value_per_unit) || 0,
      member_id: l.member_id, mes: l.mes, quantidade: Number(l.quantity),
    }] : [];
  });
}

/** Produtores, previsão e vendas dos anos informados. */
export function useSaldo(org: string | null | undefined, anos: number[]) {
  return useQuery({
    queryKey: ['alocacao', 'saldo', org, anos.join()],
    enabled: !!org && anos.length > 0,
    queryFn: async () => {
      const [produtores, plano, alocados] = await Promise.all([buscarProdutores(org!), buscarPlano(org!, anos), buscarAlocados(org!, `${Math.min(...anos)}-01-01`, `${Math.max(...anos)}-12-01`)]);
      return { produtores, plano, alocados };
    },
  });
}

export function useSalvarAlocacao(vendaId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (alocacoes: { contract_product_id: string; member_id: string; meses: Record<string, number> }[]) => {
      const { error } = await supabase.rpc('salvar_alocacao', { _contract_id: vendaId, _alocacoes: alocacoes });
      if (error) throw new Error(error.message);
    },
    onSettled: () => Promise.all(['alocacao', 'venda-itens', 'venda-cobertura'].map((c) => qc.invalidateQueries({ queryKey: [c] }))),
  });
}

/** O que cada venda firmada recebe no mês, quem entrega e o que já foi entregue. `mes`: primeiro dia do mês. */
export function useEntregasMes(org: string | null | undefined, mes: string) {
  return useQuery({
    queryKey: ['alocacao', 'entregas', org, mes],
    enabled: !!org && !!mes,
    queryFn: async () => {
      const [a, m] = mes.split('-').map(Number);
      const fim = new Date(Date.UTC(a, m, 0)).toISOString().slice(0, 10);
      type Mes = { contract_product_id: string; quantity: number; contract_products: { product_type: string; unit: string; contracts: { id: string; name: string; is_active: boolean; delivered_at: string | null; cliente: { nome: string } | null } } };
      type Link = { contract_product_id: string; linked_quantity: number; source_member_name: string | null; member_production: { member_id: string } | null };
      const [meses, produtores, alocados, porData, porColheita] = await Promise.all([
        fetchAll<Mes>((x, y) => supabase.from('contract_product_months').select('contract_product_id, quantity, contract_products!inner(product_type, unit, contracts!inner(id, name, is_active, delivered_at, etapa, cliente:cliente_id(nome)))')
          .eq('organization_id', org!).eq('mes', mes).in('contract_products.contracts.etapa', FIRMADAS).order('contract_product_id').range(x, y)),
        buscarProdutores(org!),
        buscarAlocados(org!, mes, mes),
        fetchAll<Link>((x, y) => supabase.from('production_contract_links').select('contract_product_id, linked_quantity, source_member_name, member_production(member_id)')
          .eq('organization_id', org!).gte('delivered_at', mes).lte('delivered_at', fim).order('id').range(x, y)),
        // Produção vinculada à mão não tem data de entrega: vale a data da produção, como na página do contrato
        fetchAll<Link>((x, y) => supabase.from('production_contract_links').select('contract_product_id, linked_quantity, source_member_name, member_production!inner(member_id, production_date)')
          .eq('organization_id', org!).is('delivered_at', null).gte('member_production.production_date', mes).lte('member_production.production_date', fim).order('id').range(x, y)),
      ]);
      const pedidos: PedidoMes[] = meses.filter((x) => x.contract_products.contracts.is_active || x.contract_products.contracts.delivered_at).map((x) => ({
        venda_id: x.contract_products.contracts.id, venda: x.contract_products.contracts.name, cliente: x.contract_products.contracts.cliente?.nome ?? '', item_id: x.contract_product_id,
        product_type: x.contract_products.product_type, unit: x.contract_products.unit, quantidade: Number(x.quantity),
      })).sort((x, y) => x.venda.localeCompare(y.venda, 'pt-BR') || x.product_type.localeCompare(y.product_type, 'pt-BR'));
      const entregues: Entregue[] = [...porData, ...porColheita].map((l) => ({ item_id: l.contract_product_id, member_id: l.member_production?.member_id ?? null, nome: l.source_member_name, quantidade: Number(l.linked_quantity) }));
      return { pedidos, alocados, entregues, produtores };
    },
  });
}
