import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors';
import { json, requireOrgAccess, notaasKey, notaasHeaders, NOTAAS_BASE_URL } from '../_shared/notaas.ts';

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: corsHeaders });
  if (req.method !== 'POST') return json({ error: 'Método não permitido' }, 405);

  try {
    if (!notaasKey()) return json({ error: 'NOTAAS_API_KEY não configurada' }, 400);

    const { organization_id, nfe_document_id, formato } = await req.json();
    if (!organization_id || !nfe_document_id) return json({ error: 'Parâmetros inválidos' }, 400);
    const fmt = formato === 'xml' ? 'xml' : 'pdf';

    const access = await requireOrgAccess(req, organization_id);
    if ('error' in access) return access.error;
    const { supabase } = access;

    const { data: doc } = await supabase
      .from('nfe_documents')
      .select('*')
      .eq('id', nfe_document_id)
      .eq('organization_id', organization_id)
      .maybeSingle();

    if (!doc) return json({ error: 'Nota não encontrada' }, 404);
    if (!doc.provider_invoice_id) return json({ error: 'Nota sem identificador no provedor' }, 400);

    const isNfse = doc.tipo_documento_fiscal === 'nfse';
    const prefix = isNfse ? '' : '/nfe';
    // Notaas expõe o PDF em /danfe (NF-e/NFC-e) e /pdf (NFS-e)
    const segment = fmt === 'xml' ? 'xml' : (isNfse ? 'pdf' : 'danfe');
    const stored = fmt === 'xml' ? doc.xml_url : (doc.pdf_url || doc.danfe_url);
    const url = stored || `${NOTAAS_BASE_URL}${prefix}/invoices/${doc.provider_invoice_id}/${segment}`;

    const res = await fetch(url, { headers: notaasHeaders() });
    if (!res.ok) {
      const errorBody = await res.text();
      console.error(`[nfe-documento] Falha [${res.status}] em ${url}: ${errorBody.slice(0, 500)}`);
      const isHtml = errorBody.trim().startsWith('<');
      return json({
        error: res.status === 404
          ? 'Documento ainda não disponível no provedor. Atualize o status da nota e tente novamente.'
          : 'Falha ao obter documento',
        status: res.status,
        details: isHtml ? `HTTP ${res.status} ao acessar ${url}` : errorBody.slice(0, 500),
      }, res.status);
    }

    const buffer = await res.arrayBuffer();
    return new Response(buffer, {
      headers: {
        ...corsHeaders,
        'Content-Type': fmt === 'pdf' ? 'application/pdf' : 'application/xml',
        'Content-Disposition': `inline; filename="nota-${doc.numero || doc.id}.${fmt}"`,
      },
    });
  } catch (err: any) {
    console.error('[nfe-documento] Erro:', err);
    return json({ error: 'Erro interno ao obter documento', details: err.message }, 500);
  }
});
