import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors';
import { z } from 'https://esm.sh/zod@3';
import { json, requireOrgAccess, notaasFetch, notaasKey } from '../_shared/notaas.ts';

const BodySchema = z.object({
  organization_id: z.string().uuid(),
  nfe_document_id: z.string().uuid(),
  justificativa: z.string().min(15).max(255),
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
    if (!doc.provider_invoice_id) return json({ error: 'Nota sem identificador no provedor' }, 400);
    if (doc.status === 'cancelada') return json({ error: 'Esta nota já está cancelada' }, 400);
    // 'processando' cobre o cancelamento já enfileirado na Notaas — permite reenviar/consultar.
    if (!['autorizada', 'processando'].includes(doc.status)) {
      return json({ error: `Somente notas autorizadas podem ser canceladas (status atual: ${doc.status})` }, 400);
    }


    const isNfse = doc.tipo_documento_fiscal === 'nfse';
    const path = isNfse ? '/cancelar' : '/nfe/cancelar';

    const { res, body: providerResponse, text } = await notaasFetch(path, {
      method: 'POST',
      body: JSON.stringify({ invoiceId: doc.provider_invoice_id, motivo: body.justificativa }),
    });

    console.log('[nfe-cancel] Resposta Notaas', res.status, text);

    if (!res.ok && res.status !== 202) {
      return json({ error: 'Falha ao cancelar no provedor', status: res.status, details: providerResponse }, res.status);
    }

    const { data: updated } = await supabase
      .from('nfe_documents')
      .update({
        status: 'processando',
        cancellation_reason: body.justificativa,
        provider_response: providerResponse,
      })
      .eq('id', doc.id)
      .select()
      .single();

    return json({ success: true, document: updated });
  } catch (err: any) {
    console.error('[nfe-cancel] Erro:', err);
    return json({ error: 'Erro interno ao cancelar nota', details: err.message }, 500);
  }
});
