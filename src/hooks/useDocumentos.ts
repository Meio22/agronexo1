import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { fetchAll } from '@/lib/fetchAll';
import type { Documento, ItemHabilitacao, TipoDocumento, VersaoDocumento } from '@/lib/documentos';

export const BUCKET_DOCUMENTOS = 'cooperative-documents';
const falha = (e: { message: string } | null) => { if (e) throw new Error(e.message); };

export function useDocumentos(org: string | null | undefined) {
  return useQuery({
    queryKey: ['documentos', org], enabled: !!org,
    queryFn: async () => {
      const [docs, itens] = await Promise.all([
        fetchAll<Documento>((a, b) => supabase.from('cooperative_documents').select('*').eq('organization_id', org!).order('expiry_date', { ascending: true, nullsFirst: false }).order('id').range(a, b)),
        fetchAll<ItemHabilitacao>((a, b) => supabase.from('qualification_items').select('*').eq('organization_id', org!).order('position').order('created_at').order('id').range(a, b)),
      ]);
      return { docs, itens };
    },
  });
}
export function useVersoes(id: string) {
  return useQuery({ queryKey: ['documentos', 'versoes', id], queryFn: () => fetchAll<VersaoDocumento>((a, b) => supabase.from('cooperative_document_versions').select('*').eq('document_id', id).order('version', { ascending: false }).range(a, b)) });
}
/** Demandas e pedidos do PNAE e do PAA que ainda vão virar contrato. */
export function useChamadasEmPreparo(org: string | null | undefined) {
  return useQuery({
    queryKey: ['contracts', 'em-preparo', org], enabled: !!org,
    queryFn: async () => {
      const { data, error } = await supabase.from('contracts').select('id, name, canal, type, etapa, prazo_resposta').eq('organization_id', org!).in('etapa', ['demanda', 'pedido']).is('encerrada_em', null).is('delivered_at', null).order('prazo_resposta', { nullsFirst: false }).limit(200);
      falha(error);
      return (data ?? []).filter((v) => ['PNAE', 'PAA'].includes(v.canal ?? v.type));
    },
  });
}
export function useGravarDocumento() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (acao: () => Promise<unknown>) => acao(),
    onSettled: () => Promise.all([qc.invalidateQueries({ queryKey: ['documentos'] }), qc.invalidateQueries({ queryKey: ['alertas'] })]),
  });
}

export interface CamposDocumento { document_type: TipoDocumento; custom_type_label: string; name: string; document_number: string; issuer: string; issue_date: string; expiry_date: string; notes: string }
const limpar = (f: CamposDocumento) => ({
  document_type: f.document_type, custom_type_label: f.document_type === 'outro' ? f.custom_type_label.trim() || null : null, name: f.name.trim(), document_number: f.document_number.trim() || null,
  issuer: f.issuer.trim() || null, issue_date: f.issue_date || null, expiry_date: f.expiry_date || null, notes: f.notes.trim() || null,
});
async function enviarArquivo(org: string, id: string, arquivo: File) {
  const caminho = `${org}/${id}/${Date.now()}_${arquivo.name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-zA-Z0-9.-]/g, '_').slice(-80)}`;
  const { error } = await supabase.storage.from(BUCKET_DOCUMENTOS).upload(caminho, arquivo, { contentType: arquivo.type });
  if (error) throw new Error(`Não foi possível enviar o arquivo: ${error.message}`);
  return caminho;
}
const apagarArquivos = (l: (string | null | undefined)[]) => { const p = l.filter((x): x is string => !!x); return p.length ? supabase.storage.from(BUCKET_DOCUMENTOS).remove(p) : Promise.resolve(); };

export const documentos = {
  criar: async (org: string, usuario: string | null, f: CamposDocumento, arquivo: File | null) => {
    const id = crypto.randomUUID(), file_path = arquivo ? await enviarArquivo(org, id, arquivo) : null;
    const { error } = await supabase.from('cooperative_documents').insert({ ...limpar(f), id, organization_id: org, created_by: usuario, file_path, file_name: arquivo?.name ?? null });
    if (error) await apagarArquivos([file_path]);
    falha(error);
    return id;
  },
  /** Corrige os dados da versão atual; o arquivo antigo só sai depois que o novo foi gravado. */
  corrigir: async (d: Documento, f: CamposDocumento, arquivo: File | null) => {
    const file_path = arquivo ? await enviarArquivo(d.organization_id, d.id, arquivo) : null;
    const { data, error } = await supabase.from('cooperative_documents').update({ ...limpar(f), ...(arquivo ? { file_path, file_name: arquivo.name } : {}) }).eq('id', d.id).select('id');
    if (error || !data?.length) await apagarArquivos([file_path]);
    falha(error);
    if (!data?.length) throw new Error('Documento não encontrado ou sem permissão para alterar.');
    if (arquivo) await apagarArquivos([d.file_path]);
    return d.id;
  },
  renovar: async (d: Documento, f: CamposDocumento, arquivo: File) => {
    const file_path = await enviarArquivo(d.organization_id, d.id, arquivo), c = limpar(f);
    const { error } = await supabase.rpc('renovar_documento', { _id: d.id, _numero: c.document_number ?? '', _emissor: c.issuer ?? '', _emissao: c.issue_date, _validade: c.expiry_date, _arquivo: file_path, _nome_arquivo: arquivo.name, _obs: c.notes ?? '' });
    if (error) await apagarArquivos([file_path]);
    falha(error);
    return d.id;
  },
  excluir: async (d: Documento) => {
    const { data: antigas, error: e } = await supabase.from('cooperative_document_versions').select('file_path').eq('document_id', d.id);
    falha(e);
    const { data, error } = await supabase.from('cooperative_documents').delete().eq('id', d.id).select('id');
    falha(error);
    if (!data?.length) throw new Error('Só o administrador da cooperativa pode excluir documentos.');
    await apagarArquivos([d.file_path, ...(antigas ?? []).map((a) => a.file_path)]);
  },
  mudarItem: async (id: string, dados: { not_applicable?: boolean; document_id?: string | null }) => falha((await supabase.from('qualification_items').update(dados).eq('id', id)).error),
  criarItem: async (org: string, name: string, notes: string) => falha((await supabase.from('qualification_items').insert({ organization_id: org, name: name.trim(), notes: notes.trim() || null })).error),
  excluirItem: async (id: string) => falha((await supabase.from('qualification_items').delete().eq('id', id)).error),
};
