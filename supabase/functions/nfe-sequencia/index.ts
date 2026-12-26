import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors';
import { z } from 'https://esm.sh/zod@3';
import { json, requireOrgAccess } from '../_shared/notaas.ts';

const BodySchema = z.object({
  organization_id: z.string().uuid(),
  serie: z.string().regex(/^\d{1,3}$/),
  proximo_numero: z.number().int().positive(),
});

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: corsHeaders });
  if (req.method !== 'POST') return json({ error: 'Método não permitido' }, 405);

  try {
    const parsed = BodySchema.safeParse(await req.json());
    if (!parsed.success) return json({ error: 'Série ou próximo número inválido', details: parsed.error.flatten() }, 400);
    const body = parsed.data;
    const access = await requireOrgAccess(req, body.organization_id);
    if ('error' in access) return access.error;
    const { supabase } = access;

    const { data: pending } = await supabase
      .from('nfe_documents')
      .select('id')
      .eq('organization_id', body.organization_id)
      .eq('tipo_documento_fiscal', 'nfe')
      .in('status', ['processando', 'enviada'])
      .limit(1);

    if (pending?.length) {
      return json({
        error: 'Ainda existem NF-e pendentes de sincronização',
        details: { detail: 'Sincronize todas as notas pendentes antes de confirmar o alinhamento da sequência.' },
      }, 409);
    }

    const { data: config } = await supabase
      .from('organization_nfe_configs')
      .select('sequencia_nfe_bloqueada, sequencia_nfe_numero_observado, sequencia_nfe_serie_observada')
      .eq('organization_id', body.organization_id)
      .maybeSingle();
    if (!config) return json({ error: 'Configuração fiscal não encontrada' }, 404);
    return json({
      error: 'Desbloqueio manual desativado',
      code: 'FISCAL_SEQUENCE_PROOF_REQUIRED',
      details: {
        detail: `A Notaas ainda tentou a NF-e ${config.sequencia_nfe_numero_observado ?? 'desconhecida'}. O Agronexo só libera a emissão após uma autorização fiscal que comprove a série ${body.serie} e o número ${body.proximo_numero} ou superior.`,
      },
    }, 409);
  } catch (err: any) {
    console.error('[nfe-sequencia] Erro:', err);
    return json({ error: 'Erro interno ao confirmar sequência', details: err.message }, 500);
  }
});