import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors';
import { z } from 'https://esm.sh/zod@3';
import { json, requireOrgAccess, notaasFetch, notaasKey } from '../_shared/notaas.ts';

const BodySchema = z.object({
  organization_id: z.string().uuid(),
  nfe_document_id: z.string().uuid(),
  correcao: z.string().min(15).max(1000),
});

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

    const { data: doc } = await supabase
      .from('nfe_documents')
      .select('*')
      .eq('id', body.nfe_document_id)
      .eq('organization_id', body.organization_id)
      .maybeSingle();

    if (!doc) return json({ error: 'Nota não encontrada' }, 404);
    if (doc.tipo_documento_fiscal === 'nfse') {
      return json({ error: 'Carta de correção não se aplica a NFS-e' }, 400);
    }
    if (doc.status !== 'autorizada') return json({ error: 'Somente notas autorizadas aceitam carta de correção' }, 400);
    if (!doc.provider_invoice_id) return json({ error: 'Nota sem identificador no provedor' }, 400);

    const { res, body: providerResponse, text } = await notaasFetch('/nfe/carta-correcao', {
      method: 'POST',
      body: JSON.stringify({ invoiceId: doc.provider_invoice_id, correcao: body.correcao }),
    });

    console.log('[nfe-correcao] Resposta Notaas', res.status, text);

    if (!res.ok && res.status !== 202) {
      return json({ error: 'Falha ao enviar carta de correção', status: res.status, details: providerResponse }, res.status);
    }

    const { data: updated } = await supabase
      .from('nfe_documents')
      .update({
        correcao_texto: body.correcao,
        correcao_enviada_em: new Date().toISOString(),
        provider_response: providerResponse,
      })
      .eq('id', doc.id)
      .select()
      .single();

    return json({ success: true, document: updated });
  } catch (err: any) {
    console.error('[nfe-correcao] Erro:', err);
    return json({ error: 'Erro interno ao enviar carta de correção', details: err.message }, 500);
  }
});
