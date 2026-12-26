import { useState, useEffect, useCallback } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useOrganizationId } from './useOrganizationId';
import type { Database } from '@/integrations/supabase/types';

export type NFeDocument = Database['public']['Tables']['nfe_documents']['Row'];
export type NFeItem = Database['public']['Tables']['nfe_document_items']['Row'];
export type NFeStatus = Database['public']['Enums']['nfe_status'];

export interface NFeFilters {
  status?: NFeStatus | 'all';
  startDate?: string;
  endDate?: string;
  search?: string;
}

export function useNFeDocuments() {
  const organizationId = useOrganizationId();
  const [documents, setDocuments] = useState<NFeDocument[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetchDocuments = useCallback(async (filters?: NFeFilters) => {
    if (!organizationId) return;
    setLoading(true);
    setError(null);
    try {
      let query = supabase
        .from('nfe_documents')
        .select('*, nfe_document_items(*)')
        .eq('organization_id', organizationId)
        .order('created_at', { ascending: false });

      if (filters?.status && filters.status !== 'all') {
        query = query.eq('status', filters.status);
      }
      if (filters?.startDate) {
        query = query.gte('data_emissao', filters.startDate);
      }
      if (filters?.endDate) {
        query = query.lte('data_emissao', filters.endDate);
      }
      if (filters?.search) {
        query = query.or(`numero.ilike.%${filters.search}%,chave_acesso.ilike.%${filters.search}%,destinatario->>nome.ilike.%${filters.search}%`);
      }

      const { data, error } = await query;
      if (error) throw error;
      setDocuments(data || []);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [organizationId]);

  useEffect(() => {
    fetchDocuments();
  }, [fetchDocuments]);

  const emitNFe = async (payload: any) => {
    if (!organizationId) return { error: 'Organização não selecionada' };
    try {
      const { data, error } = await supabase.functions.invoke('nfe-emissao', {
        body: { ...payload, organization_id: organizationId },
      });
      if (error) {
        let text = error instanceof Error ? error.message : String(error);
        try {
          const ctx = (error as any)?.context;
          const body = ctx && typeof ctx.json === 'function' ? await ctx.json() : null;
          if (body) {
            const detail = body?.details?.detail || body?.details?.error || body?.details?.message;
            text = [body.error, detail].filter(Boolean).join(' — ') || text;
          }
        } catch { /* mantém mensagem padrão */ }
        return { error: text };
      }
      await fetchDocuments();
      return { data };

    } catch (err: any) {
      return { error: err.message };
    }
  };

  const invokeFiscal = async (fn: string, payload: Record<string, unknown>) => {
    if (!organizationId) return { error: 'Organização não selecionada' };
    try {
      const { data, error } = await supabase.functions.invoke(fn, {
        body: { organization_id: organizationId, ...payload },
      });
      if (error) {
        const detail = (error as any)?.context?.text ? await (error as any).context.text() : null;
        return { error: detail || (error instanceof Error ? error.message : String(error)) };
      }
      await fetchDocuments();
      return { data };
    } catch (err: any) {
      return { error: err.message };
    }
  };

  const cancelNFe = (nfeDocumentId: string, justificativa: string) =>
    invokeFiscal('nfe-cancel', { nfe_document_id: nfeDocumentId, justificativa });

  const syncStatus = (nfeDocumentId?: string) =>
    invokeFiscal('nfe-status', nfeDocumentId ? { nfe_document_id: nfeDocumentId } : { refresh_pending: true });

  const sendCorrecao = (nfeDocumentId: string, correcao: string) =>
    invokeFiscal('nfe-correcao', { nfe_document_id: nfeDocumentId, correcao });

  const openDocumento = async (nfeDocumentId: string, formato: 'pdf' | 'xml') => {
    if (!organizationId) return { error: 'Organização não selecionada' };
    try {
      const { data, error } = await supabase.functions.invoke('nfe-documento', {
        body: { organization_id: organizationId, nfe_document_id: nfeDocumentId, formato },
      });
      if (error) {
        const detail = (error as any)?.context?.text ? await (error as any).context.text() : null;
        return { error: detail || (error instanceof Error ? error.message : String(error)) };
      }
      let blob: Blob;
      if (data instanceof Blob) {
        blob = data;
      } else if (data instanceof ArrayBuffer) {
        blob = new Blob([data], { type: formato === 'pdf' ? 'application/pdf' : 'application/xml' });
      } else if (typeof data === 'string') {
        blob = new Blob([data], { type: formato === 'pdf' ? 'application/pdf' : 'application/xml' });
      } else {
        blob = new Blob([typeof data === 'object' ? JSON.stringify(data) : String(data)], {
          type: formato === 'pdf' ? 'application/pdf' : 'application/xml',
        });
      }
      const url = URL.createObjectURL(blob);
      if (formato === 'xml') {
        // XML: força download (window.open costuma ser bloqueado / exibe em branco)
        const a = document.createElement('a');
        a.href = url;
        a.download = `nfe-${nfeDocumentId}.xml`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 10000);
      } else {
        const win = window.open(url, '_blank');
        if (!win) {
          const a = document.createElement('a');
          a.href = url;
          a.download = `nfe-${nfeDocumentId}.pdf`;
          document.body.appendChild(a);
          a.click();
          a.remove();
        }
        setTimeout(() => URL.revokeObjectURL(url), 60000);
      }
      return { data: true };
    } catch (err: any) {
      return { error: err.message };
    }
  };

  /** Carrega uma nota (e seus itens) já no formato consumido pelo formulário de emissão. */
  const getDocumentForReissue = async (nfeDocumentId: string) => {
    if (!organizationId) return { error: 'Organização não selecionada' };
    try {
      const { data, error } = await supabase
        .from('nfe_documents')
        .select('*, nfe_document_items(*)')
        .eq('organization_id', organizationId)
        .eq('id', nfeDocumentId)
        .maybeSingle();
      if (error) throw error;
      if (!data) return { error: 'Nota não encontrada' };
      return { data: data as NFeDocument & { nfe_document_items: NFeItem[] } };
    } catch (err: any) {
      return { error: err.message };
    }
  };

  /** Marca a nota original como reemitida, apontando para o novo documento gerado. */
  const markReissued = async (originalId: string, newDocumentId: string) => {
    if (!organizationId) return;
    const { data: original } = await supabase
      .from('nfe_documents')
      .select('provider_response')
      .eq('organization_id', organizationId)
      .eq('id', originalId)
      .maybeSingle();
    const current = (original?.provider_response as any) || {};
    await supabase
      .from('nfe_documents')
      .update({ provider_response: { ...current, reissued_as: newDocumentId } })
      .eq('organization_id', organizationId)
      .eq('id', originalId);

    const { data: novo } = await supabase
      .from('nfe_documents')
      .select('provider_response')
      .eq('organization_id', organizationId)
      .eq('id', newDocumentId)
      .maybeSingle();
    const currentNovo = (novo?.provider_response as any) || {};
    await supabase
      .from('nfe_documents')
      .update({ provider_response: { ...currentNovo, reissue_of: originalId } })
      .eq('organization_id', organizationId)
      .eq('id', newDocumentId);

    await fetchDocuments();
  };

  return {
    documents,
    loading,
    error,
    refetch: fetchDocuments,
    emitNFe,
    cancelNFe,
    syncStatus,
    sendCorrecao,
    openDocumento,
    getDocumentForReissue,
    markReissued,
  };
}
