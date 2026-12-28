import { useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { fetchAll } from '@/lib/fetchAll';
import type { Acao, Entrega, Parametros, Posicao, StatusContrato, StatusSignatario, TipoContrato, Verificacao } from '@/lib/contratoAssinatura';

export const BUCKET_CONTRATOS = 'contratos-assinatura';
export interface SignatarioLinha { id: string; contrato_id: string; ordem: number; nome: string; email: string | null; telefone: string | null; cpf: string | null; acao: Acao; entrega: Entrega; verificacao: Verificacao | null; posicoes: Posicao[]; autentique_public_id: string | null; link_assinatura: string | null; status: StatusSignatario; falha_entrega: string | null; visualizado_em: string | null; assinado_em: string | null; recusado_em: string | null; motivo_recusa: string | null }
export interface Contrato { id: string; organization_id: string; titulo: string; descricao: string | null; tipo: TipoContrato; caminho_original: string | null; nome_arquivo: string | null; caminho_assinado: string | null; autentique_document_id: string | null; is_sandbox: boolean; status: StatusContrato; parametros: Parametros; prazo_em: string | null; envio_iniciado_em: string | null; ultimo_erro: string | null; sincronizado_em: string | null; sent_at: string | null; completed_at: string | null; created_at: string; signatarios: SignatarioLinha[] }
export interface EventoContrato { id: string; origem: 'webhook' | 'manual'; tipo: string; usuario_email: string | null; detalhe: string | null; erro: string | null; created_at: string }
export interface StatusAutentique { configurado: boolean; erro: string | null; sandbox: boolean; webhook: boolean }

const chave = ['gestor-contratos'];
export const useContratos = () => useQuery({
  queryKey: [...chave, 'lista'],
  queryFn: async () => {
    const [contratos, signatarios] = await Promise.all([
      fetchAll<Contrato>((a, b) => supabase.from('contratos_assinatura' as any).select('*').order('created_at', { ascending: false }).order('id').range(a, b)),
      fetchAll<SignatarioLinha>((a, b) => supabase.from('contratos_assinatura_signatarios' as any).select('*').order('ordem').order('id').range(a, b)),
    ]);
    const por = new Map<string, SignatarioLinha[]>();
    for (const s of signatarios) por.set(s.contrato_id, [...(por.get(s.contrato_id) ?? []), s]);
    return contratos.map((c) => ({ ...c, signatarios: por.get(c.id) ?? [] }));
  },
});
export const useEventosContrato = (id: string) => useQuery({ queryKey: [...chave, 'eventos', id], queryFn: () => fetchAll<EventoContrato>((a, b) => supabase.from('contratos_assinatura_eventos' as any).select('*').eq('contrato_id', id).order('created_at', { ascending: false }).order('id').range(a, b)) });
export const useStatusAutentique = () => useQuery({ queryKey: [...chave, 'status'], queryFn: () => chamar<StatusAutentique>('autentique-send-contract', { acao: 'status' }), staleTime: 60_000 });
export function useAtualizarContratos() {
  const qc = useQueryClient();
  return () => qc.invalidateQueries({ queryKey: chave });
}

/** Chama uma função da Autentique; em erro, lança a mensagem pronta para mostrar. */
async function chamar<T>(funcao: string, body: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.functions.invoke(funcao, { body });
  if (!error && !(data as any)?.error) return data as T;
  let msg = (data as any)?.error as string | undefined;
  try { msg ??= (await (error as any)?.context?.json?.())?.error; } catch { /* resposta sem corpo */ }
  throw new Error(msg || 'Não foi possível falar com o servidor. Confira sua internet e tente de novo.');
}
export const gravarContrato = (body: Record<string, unknown>) => chamar<{ status: StatusContrato; repetido?: boolean; recuperado?: boolean; sandbox: boolean }>('autentique-send-contract', body);
export const sincronizarContrato = (contrato_id: string) => chamar<{ status: StatusContrato; pdf_assinado: boolean; aviso: string | null }>('autentique-sync-contract', { contrato_id });
export const gerirContrato = <T = { success: true }>(body: Record<string, unknown>) => chamar<T>('autentique-manage-contract', body);

export async function subirPdf(contrato: string, arquivo: File): Promise<string> {
  const caminho = `${contrato}/original-${Date.now()}.pdf`;
  const { error } = await supabase.storage.from(BUCKET_CONTRATOS).upload(caminho, arquivo, { contentType: 'application/pdf' });
  if (error) throw new Error('Não foi possível enviar o PDF. Confira sua internet e tente de novo.');
  return caminho;
}
/** Endereço temporário do PDF, para abrir no navegador. */
export async function linkPdf(caminho: string): Promise<string> {
  const { data, error } = await supabase.storage.from(BUCKET_CONTRATOS).createSignedUrl(caminho, 300);
  if (error) throw new Error('Não foi possível abrir o PDF. Tente de novo.');
  return data.signedUrl;
}
export async function baixarPdf(caminho: string): Promise<Blob> {
  const { data, error } = await supabase.storage.from(BUCKET_CONTRATOS).download(caminho);
  if (error) throw new Error('Não foi possível abrir o PDF. Tente de novo.');
  return data;
}
