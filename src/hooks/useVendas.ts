import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { fetchAll } from '@/lib/fetchAll';
import { cobertura, vendaParaGravar, type FormVenda, type ItemBanco, type MesProduto, type Venda } from '@/lib/vendas';

export interface ClienteVenda { id: string; nome: string; documento: string | null; municipio: string | null; uf: string | null }

/** Clientes e produtos para montar a venda. */
export function useCadastrosVenda(org: string | null | undefined, enabled = true) {
  return useQuery({
    queryKey: ['vendas-cadastros', org],
    enabled: !!org && enabled,
    queryFn: async () => {
      const [clientes, produtos] = await Promise.all([
        fetchAll<ClienteVenda>((a, b) => supabase.from('nfe_destinatarios').select('id, nome, documento, municipio, uf').eq('organization_id', org!).order('nome').order('id').range(a, b)),
        fetchAll<{ id: string; name: string; unit: string }>((a, b) => supabase.from('products').select('id, name, unit').eq('is_active', true).order('name').order('id').range(a, b)),
      ]);
      return { clientes, produtos };
    },
  });
}

/** Itens da venda com as quantidades por mês. */
export function useItensVenda(id: string | null | undefined) {
  return useQuery({
    queryKey: ['venda-itens', id],
    enabled: !!id,
    queryFn: async () => {
      const { data, error } = await supabase.from('contract_products').select('*, contract_product_months(mes, quantity), contract_product_members(member_id, contract_product_member_months(mes, quantity))').eq('contract_id', id!).order('created_at').order('id');
      if (error) throw error;
      return data as unknown as ItemBanco[];
    },
  });
}

/** Compara a venda com a previsão de produção, descontando os outros contratos firmados. */
export function useCobertura(venda: Venda | null, itens: ItemBanco[] | undefined) {
  const meses = [...new Set((itens ?? []).flatMap((i) => i.contract_product_months.map((m) => m.mes)))].sort();
  return useQuery({
    queryKey: ['venda-cobertura', venda?.id, itens],
    enabled: !!venda?.organization_id && !!itens && meses.length > 0,
    queryFn: async () => {
      const org = venda!.organization_id!;
      const anos = [...new Set(meses.map((m) => Number(m.slice(0, 4))))];
      type Vendido = { mes: string; quantity: number; contract_products: { product_type: string; unit: string } };
      const [plano, vendido] = await Promise.all([
        fetchAll<{ product_type: string; unit: string | null; year: number; month: number; estimated_quantity: number }>((a, b) => supabase.from('member_production_plan')
          .select('product_type, unit, year, month, estimated_quantity').eq('organization_id', org).in('year', anos).order('id').range(a, b)),
        fetchAll<Vendido>((a, b) => supabase.from('contract_product_months')
          .select('mes, quantity, contract_products!inner(product_type, unit, contract_id, contracts!inner(is_active))').eq('organization_id', org).eq('contract_products.contracts.is_active', true)
          .neq('contract_products.contract_id', venda!.id).gte('mes', meses[0]).lte('mes', meses[meses.length - 1]).order('contract_product_id').order('mes').range(a, b)),
      ]);
      const p: MesProduto[] = plano.map((x) => ({ product_type: x.product_type, unit: x.unit, mes: `${x.year}-${String(x.month).padStart(2, '0')}-01`, quantidade: Number(x.estimated_quantity) || 0 }));
      const v: MesProduto[] = vendido.map((x) => ({ product_type: x.contract_products.product_type, unit: x.contract_products.unit, mes: x.mes, quantidade: Number(x.quantity) }));
      return cobertura(itens!.map((i) => ({ product_type: i.product_type, unit: i.unit, meses: i.contract_product_months.map((m) => ({ mes: m.mes, quantity: Number(m.quantity) })) })), p, v);
    },
  });
}

const useAtualizar = () => {
  const qc = useQueryClient();
  return () => Promise.all(['contracts', 'contract-products-all', 'venda', 'venda-itens', 'venda-cobertura', 'vendas-cadastros', 'vendas-clientes', 'alocacao'].map((k) => qc.invalidateQueries({ queryKey: [k] })));
};

export function useSalvarVenda(org: string) {
  const atualizar = useAtualizar();
  return useMutation({
    mutationFn: async ({ id, form, nomeCliente }: { id: string | null; form: FormVenda; nomeCliente: string }) => {
      const { dados, itens } = vendaParaGravar(form, nomeCliente);
      const { data, error } = await supabase.rpc('salvar_venda', { _organization_id: org, _id: id, _dados: dados, _itens: itens });
      if (error) throw error;
      return data;
    },
    onSuccess: atualizar,
  });
}

/** Muda a etapa só se ninguém mudou antes. */
export function useMudarVenda(venda: Venda) {
  const atualizar = useAtualizar();
  return useMutation({
    mutationFn: async (patch: Partial<Venda>) => {
      const { data, error } = await supabase.from('contracts').update(patch).eq('id', venda.id).eq('etapa', venda.etapa).eq('forma', venda.forma).select('id');
      if (error) throw error;
      if (!data.length) throw new Error('Outra pessoa já mudou esta venda. Atualize a página.');
    },
    onSettled: atualizar,
  });
}

/** Produto que apareceu no documento e ainda não está no cadastro. */
export function useCadastrarProduto(org: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (p: { name: string; unit: string; price: number }) => {
      const { data, error } = await supabase.from('products').insert({ organization_id: org, name: p.name, unit: p.unit, price_per_unit: p.price }).select('name, unit').single();
      if (error) throw error;
      return data;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['vendas-cadastros'] }),
  });
}
