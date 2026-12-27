import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback, useMemo } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { montarAlertas, type DadosAlertas } from '@/lib/alertas';
import type { AvisoEnviado, Destinatario, OpcoesGrupo, PessoaAviso, RascunhoAviso } from '@/lib/avisos';
import { DIAS_AVISO } from '@/lib/documentos';
import { todaySaoPaulo } from '@/lib/contractInForce';

async function rpc<T>(nome: Parameters<typeof supabase.rpc>[0], args: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.rpc(nome, args as never);
  if (error) throw new Error(error.message);
  return data as T;
}

/** Alertas da cooperativa que o usuário pode ver, conforme as páginas liberadas para ele. */
export function useAlertas(org: string | null | undefined, canAccess: (path: string) => boolean, ligado = true) {
  const q = useQuery({
    queryKey: ['alertas', org],
    enabled: !!org && ligado,
    staleTime: 60_000,
    refetchInterval: 10 * 60_000,
    queryFn: () => rpc<DadosAlertas>('alertas_da_cooperativa', { _org: org }),
  });
  const alertas = useMemo(() => (q.data ? montarAlertas(q.data, todaySaoPaulo()) : []), [q.data]);
  return { ...q, alertas: alertas.filter((a) => canAccess(a.pagina)), documentos: q.data?.documentos.filter((d) => d.dias <= DIAS_AVISO).length ?? 0 };
}

export function useOpcoesGrupo(org: string | null | undefined) {
  return useQuery({ queryKey: ['aviso-opcoes', org], enabled: !!org, queryFn: () => rpc<OpcoesGrupo>('aviso_opcoes', { _org: org }) });
}
export function useDestinatarios(org: string | null | undefined, a: Pick<RascunhoAviso, 'tipo' | 'valor'>) {
  // "Cooperados escolhidos" traz todos; a tela marca quem recebe
  const tipo = a.tipo === 'members' ? 'all' : a.tipo;
  return useQuery({ queryKey: ['aviso-destinatarios', org, tipo, a.valor], enabled: !!org, queryFn: () => rpc<Destinatario[]>('aviso_destinatarios', { _org: org, _tipo: tipo, _valor: a.valor || null }) });
}
export function useAvisosEnviados(org: string | null | undefined) {
  return useQuery({ queryKey: ['avisos', org], enabled: !!org, queryFn: () => rpc<AvisoEnviado[]>('avisos_enviados', { _org: org }) });
}
export function usePessoasAviso(id: string) {
  return useQuery({ queryKey: ['avisos', 'pessoas', id], queryFn: () => rpc<PessoaAviso[]>('aviso_pessoas', { _campaign: id }) });
}
/** O estado da conexão vem do serviço de WhatsApp; sem conexão, o canal fica desligado. */
export function useWhatsAppLigado(org: string | null | undefined) {
  return useQuery({
    queryKey: ['whatsapp-ligado', org], enabled: !!org, staleTime: 60_000, retry: false,
    queryFn: async () => {
      const { data } = await supabase.functions.invoke('whatsapp-instance-status', { body: { organization_id: org, instance_type: 'cooperativa' } });
      return !!(data as { is_connected?: boolean } | null)?.is_connected;
    },
  });
}

async function chamar<T>(path: string, body: unknown): Promise<T> {
  const url = new URL(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/notifications-admin`);
  url.searchParams.set('path', path);
  const { data } = await supabase.auth.getSession();
  const res = await fetch(url, {
    method: 'POST', body: JSON.stringify(body),
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${data.session?.access_token}`, apikey: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY },
  });
  const r = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(r.error || 'Não foi possível enviar.');
  return r as T;
}
export function useEnviarAviso(org: string | null | undefined) {
  const qc = useQueryClient();
  const reler = useCallback(() => qc.invalidateQueries({ queryKey: ['avisos'] }), [qc]);
  return {
    reler,
    enviar: (a: RascunhoAviso, grupo: string) => chamar<{ campaign: { id: string }; push?: { recipients?: number }; whatsapp?: number; warning?: string }>('send', {
      organization_id: org, title: a.titulo.trim(), body: a.texto.trim(), link: a.link || null, audience: a.tipo, audience_label: grupo,
      audience_filter: a.tipo === 'members' ? { member_ids: a.ids } : a.valor ? { value: a.valor } : {}, channels: [a.app && 'app', a.whatsapp && 'whatsapp'].filter(Boolean),
    }),
    proximosWhatsApp: (id: string) => chamar<{ pendentes: number; enviados: number; erros: number }>('whatsapp', { campaign_id: id }),
  };
}
