import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { fetchAll } from '@/lib/fetchAll';
import { deleteFile } from '@/utils/fileUpload';
import type { Adesao, Compra, compraParaGravar, Orcamento } from '@/lib/compras';

export const BUCKET_ORCAMENTOS = 'purchase-quotes';
export type CompraLista = Compra & { purchase_campaign_adhesions: { quantity: number }[]; purchase_campaign_quotes: { id: string }[] };

const falha = (e: { message: string } | null) => { if (e) throw new Error(e.message); };

export function useCompras(org: string | null | undefined) {
  return useQuery({
    queryKey: ['compras', org],
    enabled: !!org,
    queryFn: () => fetchAll<CompraLista>((a, b) => supabase.from('purchase_campaigns').select('*, purchase_campaign_adhesions(quantity), purchase_campaign_quotes(id)')
      .eq('organization_id', org!).order('created_at', { ascending: false }).order('id').range(a, b)),
  });
}

export function useCompra(id: string) {
  return useQuery({
    queryKey: ['compras', 'detalhe', id],
    queryFn: async () => {
      const [adesoes, orcamentos] = await Promise.all([
        fetchAll<Adesao>((a, b) => supabase.from('purchase_campaign_adhesions').select('*, members(name, registration_number, cpf, whatsapp)').eq('campaign_id', id).order('created_at').order('id').range(a, b)),
        fetchAll<Orcamento>((a, b) => supabase.from('purchase_campaign_quotes').select('*').eq('campaign_id', id).order('created_at').order('id').range(a, b)),
      ]);
      return { adesoes, orcamentos };
    },
  });
}

export function useCooperadosAtivos(org: string | null | undefined, enabled: boolean) {
  return useQuery({
    queryKey: ['compras-cooperados', org],
    enabled: !!org && enabled,
    queryFn: () => fetchAll<{ id: string; name: string; registration_number: number | string | null }>((a, b) => supabase.from('members').select('id, name, registration_number').eq('organization_id', org!).eq('status', 'active').order('name').order('id').range(a, b)),
  });
}

/** Toda gravação da tela passa por aqui; no fim, a lista e o detalhe são relidos. */
export function useGravarCompra() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (acao: () => Promise<unknown>) => acao(),
    onSettled: () => qc.invalidateQueries({ queryKey: ['compras'] }),
  });
}

type Dados = ReturnType<typeof compraParaGravar>;
export const compras = {
  criar: async (org: string, usuario: string | null, dados: Dados, status: 'rascunho' | 'aberta') => {
    const { data, error } = await supabase.from('purchase_campaigns').insert({ ...dados, organization_id: org, created_by: usuario, status }).select('id').single();
    falha(error);
    return data!.id;
  },
  editar: async (id: string, dados: Partial<Dados> & { status?: string }) => {
    const { data, error } = await supabase.from('purchase_campaigns').update(dados).eq('id', id).select('id');
    falha(error);
    if (!data?.length) throw new Error('Compra coletiva não encontrada.');
  },
  excluir: async (id: string) => {
    const { data: arquivos } = await supabase.from('purchase_campaign_quotes').select('file_path').eq('campaign_id', id);
    falha((await supabase.from('purchase_campaigns').delete().eq('id', id)).error);
    await Promise.all((arquivos ?? []).map((a) => a.file_path && deleteFile(BUCKET_ORCAMENTOS, a.file_path)));
  },
  aderir: async (c: Compra, member_id: string, quantity: number) => {
    const { error } = await supabase.from('purchase_campaign_adhesions').insert({ campaign_id: c.id, organization_id: c.organization_id, member_id, quantity });
    if (error?.code === '23505') throw new Error('Este cooperado já aderiu. Ajuste a quantidade na lista.');
    falha(error);
  },
  mudarAdesao: async (id: string, dados: { quantity?: number; payment_status?: string }) => {
    const { data, error } = await supabase.from('purchase_campaign_adhesions').update(dados).eq('id', id).select('id');
    falha(error);
    if (!data?.length) throw new Error('Esta adesão foi cancelada pelo cooperado.');
  },
  removerAdesao: async (id: string) => falha((await supabase.from('purchase_campaign_adhesions').delete().eq('id', id)).error),
  adicionarOrcamento: async (c: Compra, dados: Pick<Orcamento, 'supplier_name' | 'supplier_contact' | 'unit_price' | 'freight' | 'delivery_days' | 'payment_terms' | 'notes'>, arquivo: File | null) => {
    let file_path: string | null = null;
    if (arquivo) {
      file_path = `${c.organization_id}/${c.id}/${Date.now()}.${arquivo.name.split('.').pop()?.toLowerCase().replace(/[^a-z0-9]/g, '') || 'pdf'}`;
      const { error } = await supabase.storage.from(BUCKET_ORCAMENTOS).upload(file_path, arquivo);
      if (error) throw new Error(`Não foi possível enviar o arquivo: ${error.message}`);
    }
    const { error } = await supabase.from('purchase_campaign_quotes').insert({ ...dados, campaign_id: c.id, organization_id: c.organization_id, file_path, file_name: arquivo?.name ?? null });
    if (error && file_path) await deleteFile(BUCKET_ORCAMENTOS, file_path);
    falha(error);
    // O cooperado passa a ver "Em cotação" no app
    if (c.status === 'encerrada') await supabase.from('purchase_campaigns').update({ status: 'cotando' }).eq('id', c.id).eq('status', 'encerrada');
  },
  removerOrcamento: async (o: Orcamento) => {
    falha((await supabase.from('purchase_campaign_quotes').delete().eq('id', o.id)).error);
    if (o.file_path) await deleteFile(BUCKET_ORCAMENTOS, o.file_path);
  },
  escolher: async (id: string, motivo: string) => falha((await supabase.rpc('escolher_fornecedor', { _quote_id: id, _motivo: motivo })).error),
  reabrir: async (id: string) => falha((await supabase.rpc('reabrir_compra', { _campaign_id: id })).error),
  avisar: async (id: string) => {
    const { data, error } = await supabase.rpc('avisar_compra', { _campaign_id: id });
    falha(error);
    return data ?? 0;
  },
};
