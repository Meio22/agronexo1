import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import type { Tables } from '@/integrations/supabase/types';
import { fetchAll } from '@/lib/fetchAll';
import type { Divida, Parcela } from '@/lib/cota';
import { dataBR } from '@/lib/vendas';
import { deleteFile, uploadFile } from '@/utils/fileUpload';

export const BUCKET_COMPROVANTES = 'payment-proofs';
const falha = (e: { message: string } | null) => { if (e) throw new Error(e.message); };

export interface DescontoAtivo { id: string; amount: number; undone_at: string | null }
export type ParcelaCompleta = Parcela & { notes: string | null; payment_proof_file_path: string | null; cash_inflow_id: string | null; member_payment_discounts: DescontoAtivo[] };
type Cooperado = { name: string; registration_number: number | string | null };
export interface Cota { id: string; member_id: string; quota_value: number | null; total_installments: number | null; payment_start_date: string | null; members: (Cooperado & { status: string | null }) | null; cooperative_quota_payments: ParcelaCompleta[] }
export interface Regras { taxa: number; cota: number | null; parcelas: number }
export type AdesaoDevida = Tables<'purchase_campaign_adhesions'> & { members: Cooperado | null; purchase_campaigns: { name: string; unit: string }; member_payment_discounts: DescontoAtivo[] };
export type Desconto = Tables<'member_payment_discounts'> & { members: Cooperado | null; member_payments: { delivery_routes: { route_name: string } | null; member_production: { product_type: string } | null } | null };

export const descontosAtivos = (ds: DescontoAtivo[]) => ds.filter((d) => !d.undone_at);
const COTA = 'id, member_id, quota_value, total_installments, payment_start_date, members(name, registration_number, status), cooperative_quota_payments(id, installment_number, amount, discounted_amount, due_date, payment_date, payment_method, status, notes, payment_proof_file_path, cash_inflow_id, member_payment_discounts(id, amount, undone_at))';
const emOrdem = (c: Cota): Cota => ({ ...c, cooperative_quota_payments: [...c.cooperative_quota_payments].sort((a, b) => a.due_date.localeCompare(b.due_date) || a.installment_number - b.installment_number || Number(b.status === 'paid') - Number(a.status === 'paid')) });

/** Taxa da cooperativa e cota padrão. É o único lugar de onde esses valores saem. */
export function useRegras(org: string | null | undefined) {
  return useQuery({
    queryKey: ['repasse', 'regras', org],
    enabled: !!org,
    queryFn: async (): Promise<Regras> => {
      const { data, error } = await supabase.from('organizations').select('cooperative_fee_percentage, member_quota_value, member_quota_installments').eq('id', org!).single();
      falha(error);
      return { taxa: Number(data!.cooperative_fee_percentage), cota: data!.member_quota_value == null ? null : Number(data!.member_quota_value), parcelas: data!.member_quota_installments };
    },
  });
}

export function useCotas(org: string | null | undefined) {
  return useQuery({
    queryKey: ['repasse', 'cotas', org],
    enabled: !!org,
    queryFn: async () => {
      const [cotas, ativos] = await Promise.all([
        fetchAll<Cota>((a, b) => supabase.from('cooperative_participation').select(COTA).eq('organization_id', org!).order('id').range(a, b)),
        fetchAll<Cooperado & { id: string }>((a, b) => supabase.from('members').select('id, name, registration_number').eq('organization_id', org!).eq('status', 'active').order('name').order('id').range(a, b)),
      ]);
      const comCota = cotas.filter((c) => c.cooperative_quota_payments.length), ids = new Set(comCota.map((c) => c.member_id));
      return { cotas: comCota.map(emOrdem), semCota: ativos.filter((m) => !ids.has(m.id)) };
    },
  });
}

export function useCotaDoCooperado(memberId: string) {
  return useQuery({
    queryKey: ['repasse', 'cota', memberId],
    queryFn: async () => {
      const { data, error } = await supabase.from('cooperative_participation').select(COTA).eq('member_id', memberId).maybeSingle();
      falha(error);
      return data ? emOrdem(data as unknown as Cota) : null;
    },
  });
}

/** Compras coletivas com fornecedor definido: quanto cada cooperado deve. */
export function useComprasDevidas(org: string | null | undefined) {
  return useQuery({
    queryKey: ['repasse', 'compras', org],
    enabled: !!org,
    queryFn: () => fetchAll<AdesaoDevida>((a, b) => supabase.from('purchase_campaign_adhesions').select('*, members(name, registration_number), purchase_campaigns!inner(name, unit, status), member_payment_discounts(id, amount, undone_at)')
      .eq('organization_id', org!).eq('purchase_campaigns.status', 'fechada').order('created_at', { ascending: false }).order('id').range(a, b)),
  });
}

/** O que o cooperado ainda deve: primeiro o que já está marcado para descontar, depois a cota mais antiga e as compras. */
export function useDividas(memberId: string, enabled: boolean) {
  return useQuery({
    queryKey: ['repasse', 'dividas', memberId],
    enabled,
    staleTime: 0,
    queryFn: async (): Promise<Divida[]> => {
      const [cota, compra] = await Promise.all([
        supabase.from('cooperative_quota_payments').select('id, installment_number, amount, discounted_amount, due_date, status, cooperative_participation!inner(member_id)').eq('cooperative_participation.member_id', memberId).neq('status', 'paid').order('due_date').order('installment_number').order('id'),
        supabase.from('purchase_campaign_adhesions').select('id, amount_due, discounted_amount, payment_status, purchase_campaigns!inner(name, status)').eq('member_id', memberId).eq('purchase_campaigns.status', 'fechada').in('payment_status', ['pendente', 'descontar']).order('created_at').order('id'),
      ]);
      falha(cota.error); falha(compra.error);
      const saldo = (total: number | null, abatido: number) => (Math.round(Number(total) * 100) - Math.round(Number(abatido) * 100)) / 100;
      return [
        ...(cota.data ?? []).map((q) => ({ tipo: 'cota' as const, id: q.id, nome: `Cota-parte, parcela ${q.installment_number}`, detalhe: `Vence em ${dataBR(q.due_date)}`, saldo: saldo(q.amount, q.discounted_amount), marcada: q.status === 'descontar' })),
        ...(compra.data ?? []).map((a) => ({ tipo: 'compra' as const, id: a.id, nome: `Compra coletiva: ${a.purchase_campaigns.name}`, detalhe: Number(a.discounted_amount) > 0 ? 'Já descontada em parte' : '', saldo: saldo(a.amount_due, a.discounted_amount), marcada: a.payment_status === 'descontar' })),
      ].filter((d) => d.saldo > 0).sort((a, b) => Number(b.marcada) - Number(a.marcada));
    },
  });
}

export function useDescontos(org: string | null | undefined) {
  return useQuery({
    queryKey: ['repasse', 'descontos', org],
    enabled: !!org,
    queryFn: async () => {
      const { data, error } = await supabase.from('member_payment_discounts').select('*, members(name, registration_number), member_payments(delivery_routes(route_name), member_production(product_type))').eq('organization_id', org!).order('created_at', { ascending: false }).order('id').limit(200);
      falha(error);
      return (data ?? []) as unknown as Desconto[];
    },
  });
}

/** Mexe em caixa, cota, compras e repasse ao mesmo tempo; por isso tudo o que está na tela é relido. */
export function useGravarRepasse() {
  const qc = useQueryClient();
  return useMutation({ mutationFn: (acao: () => Promise<unknown>) => acao(), onSettled: () => qc.invalidateQueries() });
}

async function enviarComprovante(arquivo: File | null, pasta: string) {
  if (!arquivo) return null;
  const r = await uploadFile(arquivo, BUCKET_COMPROVANTES, pasta);
  if (!r.success || !r.filePath) throw new Error(`Não foi possível enviar o comprovante: ${r.error ?? 'tente de novo'}`);
  return r.filePath;
}

export const repasse = {
  salvarRegras: async (org: string, r: Regras) => {
    const { data, error } = await supabase.from('organizations').update({ cooperative_fee_percentage: r.taxa, member_quota_value: r.cota, member_quota_installments: r.parcelas }).eq('id', org).select('id');
    falha(error);
    if (!data?.length) throw new Error('Só o administrador da cooperativa pode mudar estes valores.');
  },
  definirCota: async (org: string, membros: string[], quota_value: number, total_installments: number, payment_start_date: string) => {
    // Atualiza ou cria; as parcelas são montadas pelo banco. Tudo ou nada.
    falha((await supabase.from('cooperative_participation').upsert(membros.map((member_id) => ({ member_id, organization_id: org, quota_value, total_installments, payment_start_date })), { onConflict: 'member_id' })).error);
  },
  receberCota: async (memberId: string, valor: number, data: string, metodo: string, arquivo: File | null) => {
    const caminho = await enviarComprovante(arquivo, 'cooperative-payments');
    const { data: entrada, error } = await supabase.rpc('receber_cota', { _member_id: memberId, _valor: valor, _data: data, _metodo: metodo });
    if (error && caminho) await deleteFile(BUCKET_COMPROVANTES, caminho);
    falha(error);
    if (caminho) falha((await supabase.from('cooperative_quota_payments').update({ payment_proof_file_path: caminho }).eq('cash_inflow_id', entrada!)).error);
  },
  marcarParcela: async (id: string, status: 'pending' | 'descontar') => falha((await supabase.from('cooperative_quota_payments').update({ status }).eq('id', id)).error),
  mudarVencimento: async (id: string, due_date: string) => falha((await supabase.from('cooperative_quota_payments').update({ due_date }).eq('id', id)).error),
  desfazerCota: async (id: string) => falha((await supabase.rpc('desfazer_cota', { _quota_payment_id: id })).error),
  desfazerDescontos: async (ids: string[]) => { for (const id of ids) falha((await supabase.rpc('desfazer_desconto', { _discount_id: id })).error); },
  confirmar: async (rota: string, producao: string, preco: number, logistica: number, descontos: { tipo: string; id: string; valor: number }[], arquivo: File | null) => {
    const caminho = await enviarComprovante(arquivo, 'member-payments');
    const { error } = await supabase.rpc('confirmar_repasse', { _route_id: rota, _production_id: producao, _preco: preco, _logistica: logistica, _descontos: descontos, _comprovante: caminho ?? undefined });
    if (error && caminho) await deleteFile(BUCKET_COMPROVANTES, caminho);
    falha(error);
  },
};
