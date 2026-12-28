import { sessaoLiberada } from './callerAuth.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors';

export const NOTAAS_BASE_URL = 'https://platform.notaas.com.br/api/v1';

export function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
}

export function serviceClient() {
  return createClient(
    Deno.env.get('SUPABASE_URL')!,
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
  );
}

export function notaasKey() {
  return Deno.env.get('NOTAAS_API_KEY') || '';
}

export function notaasHeaders(extra: Record<string, string> = {}) {
  return {
    'x-api-key': notaasKey(),
    'Content-Type': 'application/json',
    ...extra,
  };
}

export async function notaasFetch(path: string, init: RequestInit = {}) {
  const res = await fetch(`${NOTAAS_BASE_URL}${path}`, {
    ...init,
    headers: { ...notaasHeaders(), ...(init.headers as Record<string, string> | undefined) },
  });
  const text = await res.text();
  let body: any = null;
  try {
    body = text ? JSON.parse(text) : null;
  } catch {
    body = { raw: text };
  }
  return { res, body, text };
}

const ALLOWED_ROLES = ['owner', 'admin', 'manager'];

/** Valida sessão e vínculo do usuário com a organização (papel mínimo: manager). */
export async function requireOrgAccess(req: Request, orgId: string) {
  const authHeader = req.headers.get('authorization');
  if (!authHeader) return { error: json({ error: 'Autorização ausente' }, 401) };

  const token = authHeader.replace(/^Bearer\s+/i, '').trim();
  const anonKey = Deno.env.get('SUPABASE_ANON_KEY') || '';
  if (!token || token === anonKey) {
    return { error: json({ error: 'Sessão expirada. Faça login novamente para emitir notas.' }, 401) };
  }

  const supabase = serviceClient();
  // Valida o JWT usando um client com a chave pública e o token do usuário
  const authClient = createClient(
    Deno.env.get('SUPABASE_URL')!,
    anonKey,
    { global: { headers: { Authorization: `Bearer ${token}` } }, auth: { persistSession: false } },
  );
  const { data: { user }, error: authError } = await authClient.auth.getUser(token);
  if (authError || !user || !(await sessaoLiberada(token))) {
    return { error: json({ error: 'Sessão inválida ou expirada. Faça login novamente.' }, 401) };
  }


  const { data: uo } = await supabase
    .from('user_organizations')
    .select('role')
    .eq('user_id', user.id)
    .eq('organization_id', orgId)
    .maybeSingle();

  if (!uo) return { error: json({ error: 'Organização não encontrada para o usuário' }, 403) };
  if (!ALLOWED_ROLES.includes(uo.role)) {
    return { error: json({ error: 'Permissão insuficiente para operações fiscais' }, 403) };
  }

  return { supabase, user };
}

/** Mapeia o status da Notaas para o enum nfe_status do banco. */
export function mapNotaasStatus(status?: string): string {
  switch ((status || '').toLowerCase()) {
    case 'issued':
      return 'autorizada';
    case 'error':
      return 'rejeitada';
    case 'cancelled':
      return 'cancelada';
    case 'denied':
    case 'denegada':
      return 'denegada';
    case 'queued':
    case 'processing':
    case 'inutilized':
    default:
      return 'processando';
  }
}

export function isNfeDuplicity(payload: any, rawText = ''): boolean {
  const cstat = String(payload?.cStat || payload?.cstat || payload?.errorCode || '');
  const reason = [payload?.xMotivo, payload?.errorMessage, rawText].filter(Boolean).join(' ');
  return cstat === '539' || /duplicidade de nf-?e/i.test(reason);
}

export function fiscalEnvironment(tpAmb: unknown): 'producao' | 'homologacao' | null {
  const value = String(tpAmb ?? '');
  if (value === '1') return 'producao';
  if (value === '2') return 'homologacao';
  return null;
}

export function accessKeyNumber(accessKey: unknown): number | null {
  if (typeof accessKey !== 'string' || !/^\d{44}$/.test(accessKey)) return null;
  const number = Number(accessKey.substring(25, 34));
  return Number.isSafeInteger(number) && number > 0 ? number : null;
}

export function conflictingAccessKey(payload: any): string | null {
  const reason = [payload?.xMotivo, payload?.errorMessage].filter(Boolean).join(' ');
  return reason.match(/chNFe:(\d{44})/i)?.[1] || null;
}

export async function recordProviderEnvironment(
  supabase: any,
  organizationId: string,
  payload: any,
) {
  const environment = fiscalEnvironment(payload?.tpAmb);
  if (!environment) return null;
  const { error } = await supabase
    .from('organization_nfe_configs')
    .update({
      ambiente_provedor: environment,
      ambiente_provedor_verificado_em: new Date().toISOString(),
    })
    .eq('organization_id', organizationId);
  if (error) console.error('[notaas] Falha ao registrar ambiente do provedor:', error.message);
  return environment;
}

export function duplicityDetails(payload: any) {
  const generatedKey = payload?.chaveAcesso || payload?.chNFe || null;
  const conflictKey = conflictingAccessKey(payload);
  return {
    serie: String(payload?.serie || '1'),
    numero_gerado: payload?.nNf ?? accessKeyNumber(generatedKey),
    numero_conflitante: accessKeyNumber(conflictKey),
    chave_gerada: generatedKey,
    chave_conflitante: conflictKey,
    ambiente: fiscalEnvironment(payload?.tpAmb),
  };
}

export function fiscalSequenceMatches(
  payload: any,
  expectedNumber: number,
  expectedSerie: string,
): boolean {
  const number = payload?.nNf ?? payload?.numeroNfe ?? accessKeyNumber(payload?.chaveAcesso);
  const serie = String(payload?.serie || '1');
  return Number.isSafeInteger(Number(number)) && Number(number) >= expectedNumber && serie === expectedSerie;
}

export const NFE_DUPLICITY_REASON =
  'A Notaas retornou cStat 539. A sequência real do provedor continua divergente; ajuste o projeto fiscal da Notaas antes de autorizar uma nova tentativa.';

/** Bloqueia novas emissões após rejeição 539 até a sequência ser alinhada na Notaas. */
export async function blockDivergentFiscalSequence(
  supabase: any,
  organizationId: string,
  reason: string,
  documentType: 'nfe' | 'nfce' = 'nfe',
  payload: any = null,
) {
  const details = duplicityDetails(payload);
  const isNfce = documentType === 'nfce';
  const prefix = isNfce ? 'sequencia_nfce' : 'sequencia_nfe';
  const { error } = await supabase
    .from('organization_nfe_configs')
    .update({
      [`${prefix}_bloqueada`]: true,
      [`${prefix}_motivo`]: reason,
      [`${prefix}_numero_observado`]: details.numero_gerado ?? details.numero_conflitante,
      [`${prefix}_serie_observada`]: details.serie,
      [`${prefix}_chave_conflitante`]: details.chave_conflitante,
      [`${prefix}_observada_em`]: new Date().toISOString(),
      ...(isNfce ? {} : { sequencia_nfe_verificada_em: new Date().toISOString() }),
    })
    .eq('organization_id', organizationId);

  if (error) {
    console.error('[notaas] Falha ao bloquear sequência fiscal:', error.message);
    return false;
  }
  return true;
}

/** Libera a sequência somente após autorização fiscal e avança o número esperado. */
export async function confirmAuthorizedFiscalSequence(
  supabase: any,
  organizationId: string,
  documentType: 'nfe' | 'nfce',
  payload: any,
) {
  const number = payload?.nNf ?? payload?.numeroNfe ?? accessKeyNumber(payload?.chaveAcesso);
  if (!Number.isSafeInteger(Number(number)) || Number(number) < 1) return false;
  const isNfce = documentType === 'nfce';
  const prefix = isNfce ? 'sequencia_nfce' : 'sequencia_nfe';
  const serie = String(payload?.serie || '1');

  // NF-e só pode ser liberada por uma autorização fiscal que comprove a sequência esperada.
  // Uma confirmação digitada no Agronexo não prova que o projeto da Notaas foi ajustado.
  if (!isNfce) {
    const { data: config, error: configError } = await supabase
      .from('organization_nfe_configs')
      .select('sequencia_nfe_proximo_numero_confirmado, proximo_numero_nfe, sequencia_nfe_serie_confirmada, serie')
      .eq('organization_id', organizationId)
      .maybeSingle();
    if (configError || !config) {
      console.error('[notaas] Falha ao validar sequência esperada:', configError?.message);
      return false;
    }
    const expectedNumber = Number(
      config.sequencia_nfe_proximo_numero_confirmado ?? config.proximo_numero_nfe ?? 0,
    );
    const expectedSerie = String(config.sequencia_nfe_serie_confirmada || config.serie || '1');
    // Nota antiga já confirmada (número abaixo do esperado na mesma série): apenas status, sem bloquear.
    if (expectedNumber > 0 && serie === expectedSerie && Number(number) < expectedNumber) {
      return true;
    }
    if (expectedNumber > 0 && !fiscalSequenceMatches(payload, expectedNumber, expectedSerie)) {
      await blockDivergentFiscalSequence(
        supabase,
        organizationId,
        `A Notaas autorizou a NF-e ${number}, série ${serie}, mas o alinhamento esperado é NF-e ${expectedNumber}, série ${expectedSerie}.`,
        'nfe',
        payload,
      );
      return false;
    }
  }
  const { error } = await supabase
    .from('organization_nfe_configs')
    .update({
      [`${prefix}_bloqueada`]: false,
      [`${prefix}_motivo`]: null,
      [`${prefix}_numero_observado`]: Number(number),
      [`${prefix}_serie_observada`]: serie,
      [`${prefix}_observada_em`]: new Date().toISOString(),
      ...(isNfce ? { proximo_numero_nfce: Number(number) + 1 } : {
        ultima_nfe_numero: Number(number),
        proximo_numero_nfe: Number(number) + 1,
        sequencia_nfe_proximo_numero_confirmado: Number(number) + 1,
        sequencia_nfe_verificada_em: new Date().toISOString(),
      }),
    })
    .eq('organization_id', organizationId);
  if (error) console.error('[notaas] Falha ao confirmar sequência autorizada:', error.message);
  return !error;
}
