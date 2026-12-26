import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors';
import { z } from 'https://esm.sh/zod@3';
import {
  blockDivergentFiscalSequence,
  confirmAuthorizedFiscalSequence,
  NFE_DUPLICITY_REASON,
  accessKeyNumber,
  duplicityDetails,
  fiscalEnvironment,
  isNfeDuplicity,
  json,
  requireOrgAccess,
  notaasFetch,
  notaasKey,
  mapNotaasStatus,
  recordProviderEnvironment,
} from '../_shared/notaas.ts';

const BodySchema = z.object({
  organization_id: z.string().uuid(),
  nfe_document_id: z.string().uuid().optional(),
  refresh_pending: z.boolean().optional(),
});

async function syncDocument(supabase: any, doc: any) {
  if (!doc.provider_invoice_id) return doc;
  const isNfse = doc.tipo_documento_fiscal === 'nfse';
  const path = isNfse
    ? `/invoices/${doc.provider_invoice_id}/status`
    : `/nfe/invoices/${doc.provider_invoice_id}/status`;

  const { res, body } = await notaasFetch(path, { method: 'GET' });
  if (!res.ok) {
    console.error('[nfe-status] Provedor retornou erro', res.status, JSON.stringify(body));
    return doc;
  }

  const status = mapNotaasStatus(body?.status);
  const chave = body?.chaveAcesso || body?.chNFSe || doc.chave_acesso;
  const numeroDaChave = accessKeyNumber(chave);
  const ambienteFiscal = await recordProviderEnvironment(supabase, doc.organization_id, body);
  const update: Record<string, unknown> = {
    status,
    provider_response: body,
    chave_acesso: chave,
    protocolo: body?.nProt || doc.protocolo,
    numero: body?.nNf ?? body?.numeroNfe ?? numeroDaChave ?? doc.numero,
    pdf_url: body?.pdfUrl || doc.pdf_url,
    xml_url: body?.xmlUrl || doc.xml_url,
    cstat: body?.cStat ? String(body.cStat) : (body?.errorCode || doc.cstat),
    xmotivo: body?.xMotivo || body?.errorMessage || doc.xmotivo,
    ambiente_fiscal: ambienteFiscal || fiscalEnvironment(body?.tpAmb) || doc.ambiente_fiscal,
  };

  if (isNfeDuplicity(body)) {
    const reason = NFE_DUPLICITY_REASON;
    const blocked = await blockDivergentFiscalSequence(
      supabase,
      doc.organization_id,
      reason,
      doc.tipo_documento_fiscal === 'nfce' ? 'nfce' : 'nfe',
      body,
    );
    if (blocked) {
      update.provider_response = {
        ...body,
        sequence_recovery: { blocked: true, reason, ...duplicityDetails(body) },
      };
    }
  } else if (status === 'autorizada' && !isNfse) {
    await confirmAuthorizedFiscalSequence(
      supabase,
      doc.organization_id,
      doc.tipo_documento_fiscal === 'nfce' ? 'nfce' : 'nfe',
      body,
    );
  }


  const { data } = await supabase
    .from('nfe_documents')
    .update(update)
    .eq('id', doc.id)
    .select()
    .single();

  return data || doc;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: corsHeaders });
  if (req.method !== 'POST') return json({ error: 'Método não permitido' }, 405);

  try {
    if (!notaasKey()) return json({ error: 'NOTAAS_API_KEY não configurada' }, 400);

    const parsed = BodySchema.safeParse(await req.json());
    if (!parsed.success) return json({ error: 'Dados inválidos', details: parsed.error.flatten() }, 400);
    const body = parsed.data;

    const access = await requireOrgAccess(req, body.organization_id);
    if ('error' in access) return access.error;
    const { supabase } = access;

    if (body.nfe_document_id) {
      const { data: doc } = await supabase
        .from('nfe_documents')
        .select('*')
        .eq('id', body.nfe_document_id)
        .eq('organization_id', body.organization_id)
        .maybeSingle();
      if (!doc) return json({ error: 'Nota não encontrada' }, 404);
      const updated = await syncDocument(supabase, doc);
      return json({ success: true, document: updated });
    }

    const { data: pending } = await supabase
      .from('nfe_documents')
      .select('*')
      .eq('organization_id', body.organization_id)
      .in('status', ['processando', 'enviada'])
      .not('provider_invoice_id', 'is', null)
      .order('created_at', { ascending: false })
      .limit(20);

    const results = [];
    for (const doc of pending || []) {
      results.push(await syncDocument(supabase, doc));
    }

    return json({ success: true, documents: results });
  } catch (err: any) {
    console.error('[nfe-status] Erro:', err);
    return json({ error: 'Erro interno ao consultar status', details: err.message }, 500);
  }
});
