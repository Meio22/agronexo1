import { useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { fetchAll } from '@/lib/fetchAll';
import type { Ciclo, Desconto, StatusBoleto } from '@/lib/cobranca';

export type Ambiente = 'sandbox' | 'producao';
export interface Plano { id: string; nome: string; descricao: string | null; valor: number; ciclo: Ciclo; limite_usuarios: number | null; limite_produtores: number | null; recursos: string[]; ativo: boolean }
export interface Coop { id: string; name: string; cnpj: string | null; email: string | null; is_active: boolean | null }
export interface Assinatura { id: string; cooperativa_id: string; plano_id: string; asaas_subscription_id: string | null; email_financeiro: string; valor_acordado: number; ciclo: Ciclo; dia_vencimento: number; status: 'ATIVA' | 'PENDENTE' | 'INADIMPLENTE' | 'CANCELADA'; proxima_cobranca: string | null; desconto_padrao: Desconto | null; juros_padrao: number | null; multa_padrao: number | null; ambiente: Ambiente | null; created_at: string }
export interface Boleto { id: string; cooperativa_id: string; assinatura_id: string | null; external_reference: string; asaas_payment_id: string | null; asaas_installment_id: string | null; parcela_atual: number | null; total_parcelas: number | null; descricao: string | null; valor: number; original_value: number | null; interest_value: number | null; data_vencimento: string; status: StatusBoleto; bank_slip_url: string | null; invoice_url: string | null; identification_field: string | null; discount_config: Desconto | null; interest_config: { value: number } | null; fine_config: { value: number } | null; ambiente: Ambiente | null; email_destino: string | null; email_enviado_em: string | null; email_erro: string | null; pago_em: string | null }
export interface StatusIntegracao { asaas: boolean; ambiente: Ambiente; erro: string | null; email: boolean; webhook: boolean }

const tudo = <T,>(tabela: string, ordem: string, asc = true) => fetchAll<T>((a, b) => supabase.from(tabela as any).select('*').order(ordem, { ascending: asc }).order('id').range(a, b));
const chave = (k: string) => ['gestor-cobranca', k];

export const usePlanos = () => useQuery({ queryKey: chave('planos'), queryFn: () => tudo<Plano>('planos', 'valor') });
export const useCoops = () => useQuery({ queryKey: chave('coops'), queryFn: () => fetchAll<Coop>((a, b) => supabase.from('organizations').select('id,name,cnpj,email,is_active').order('name').order('id').range(a, b)) });
export const useAssinaturas = () => useQuery({ queryKey: chave('assinaturas'), queryFn: () => tudo<Assinatura>('cooperativa_assinaturas', 'created_at', false) });
export const useBoletos = () => useQuery({ queryKey: chave('boletos'), queryFn: () => tudo<Boleto>('cobrancas_boletos', 'data_vencimento', false) });
export const useStatusIntegracao = () => useQuery({ queryKey: chave('status'), queryFn: () => cobranca<StatusIntegracao>({ acao: 'status' }), staleTime: 60_000 });

export function useAtualizarCobrancas() {
  const qc = useQueryClient();
  return () => qc.invalidateQueries({ queryKey: ['gestor-cobranca'] });
}

/** Chama a função do Asaas e devolve a resposta; em erro, lança a mensagem pronta para mostrar ao gestor. */
export async function cobranca<T = any>(body: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.functions.invoke('asaas-boletos', { body });
  if (!error && !(data as any)?.error) return data as T;
  let msg = (data as any)?.error as string | undefined;
  try { msg ??= (await (error as any)?.context?.json?.())?.error; } catch { /* resposta sem corpo */ }
  throw new Error(msg || 'Não foi possível falar com o servidor. Confira sua internet e tente de novo.');
}

/** Baixa o PDF do carnê inteiro. */
export async function baixarCarne(b: Boleto) {
  const dados = await cobranca<Blob>({ acao: 'get_payment_book', boleto_id: b.id });
  const url = URL.createObjectURL(new Blob([dados], { type: 'application/pdf' }));
  const a = document.createElement('a');
  a.href = url; a.download = `carne-${b.data_vencimento}.pdf`; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
