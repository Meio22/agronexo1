import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors';
import {
  blockDivergentFiscalSequence,
  confirmAuthorizedFiscalSequence,
  NFE_DUPLICITY_REASON,
  accessKeyNumber,
  duplicityDetails,
  fiscalEnvironment,
  isNfeDuplicity,
  json,
  serviceClient,
  mapNotaasStatus,
  recordProviderEnvironment,
} from '../_shared/notaas.ts';

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: corsHeaders });
  if (req.method !== 'POST') return json({ error: 'Método não permitido' }, 405);

  try {
    const supabase = serviceClient();

    const rawBody = await req.text();
    let payload: any = {};
    try {
      payload = JSON.parse(rawBody);
    } catch {
      return json({ error: 'Payload inválido' }, 400);
    }

    console.log('[nfe-webhook] Recebido:', JSON.stringify(payload));

    const data = payload.data || payload;
    const invoiceId = data.invoiceId || data.id || payload.invoiceId;
    const referencia = data.referencia || data.reference || null;
    const providerStatus = data.status || payload.event || payload.type;

    if (!invoiceId && !referencia) {
      await supabase.from('nfe_webhook_logs').insert({
        organization_id: null,
        provider: 'notaas',
        event_type: providerStatus || 'desconhecido',
        payload,
      });
      return json({ success: true, warning: 'Evento sem identificador, log salvo' });
    }

    let query = supabase
      .from('nfe_documents')
      .select('id, organization_id, status, numero, tipo_documento_fiscal');
    query = invoiceId
      ? query.eq('provider_invoice_id', invoiceId)
      : query.eq('provider_request_id', referencia);

    const { data: docs, error: findError } = await query.limit(1);
    if (findError) {
      console.error('[nfe-webhook] Erro ao buscar nota:', findError);
      return json({ error: 'Erro ao buscar nota' }, 500);
    }

    const doc = docs?.[0];
    if (!doc) {
      await supabase.from('nfe_webhook_logs').insert({
        organization_id: null,
        provider: 'notaas',
        event_type: providerStatus || 'desconhecido',
        payload,
      });
      return json({ success: true, warning: 'Nota não encontrada, log salvo' });
    }

    const newStatus = mapNotaasStatus(providerStatus);
    const chave = data.chaveAcesso || data.chNFSe || undefined;
    const ambienteFiscal = await recordProviderEnvironment(supabase, doc.organization_id, data);
    const sequenceBlocked = isNfeDuplicity(data)
      ? await blockDivergentFiscalSequence(
          supabase,
          doc.organization_id,
           NFE_DUPLICITY_REASON,
           doc.tipo_documento_fiscal === 'nfce' ? 'nfce' : 'nfe',
           data,
        )
      : false;
    const storedPayload = sequenceBlocked
      ? { ...payload, sequence_recovery: { blocked: true, ...duplicityDetails(data) } }
      : payload;
    if (!sequenceBlocked && newStatus === 'autorizada' && doc.tipo_documento_fiscal !== 'nfse') {
      await confirmAuthorizedFiscalSequence(
        supabase,
        doc.organization_id,
        doc.tipo_documento_fiscal === 'nfce' ? 'nfce' : 'nfe',
        data,
      );
    }

    const { error: updateError } = await supabase
      .from('nfe_documents')
      .update({
        status: newStatus,
        provider_invoice_id: invoiceId || undefined,
        chave_acesso: chave,
        protocolo: data.nProt || undefined,
        numero: data.nNf ?? data.numeroNfe ?? accessKeyNumber(chave) ?? undefined,
        pdf_url: data.pdfUrl || undefined,
        xml_url: data.xmlUrl || undefined,
        cstat: data.cStat ? String(data.cStat) : (data.errorCode || undefined),
        xmotivo: data.xMotivo || data.errorMessage || undefined,
        provider_response: storedPayload,
        ambiente_fiscal: ambienteFiscal || fiscalEnvironment(data.tpAmb) || undefined,
      })
      .eq('id', doc.id);

    if (updateError) {
      console.error('[nfe-webhook] Erro ao atualizar nota:', updateError);
      return json({ error: 'Erro ao atualizar nota' }, 500);
    }

    await supabase.from('nfe_webhook_logs').insert({
      organization_id: doc.organization_id,
      provider: 'notaas',
      event_type: providerStatus || 'atualizacao',
      payload,
    });

    return json({ success: true, document_id: doc.id, new_status: newStatus });
  } catch (err: any) {
    console.error('[nfe-webhook] Erro:', err);
    return json({ error: 'Erro interno no webhook', details: err.message }, 500);
  }
});
