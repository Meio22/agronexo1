import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import type { Execucao, PainelAutomacao } from '@/lib/automacoes';
import { chamarFuncao } from '@/lib/ia';

export function useAutomacoes(org: string | null | undefined) {
  const qc = useQueryClient();
  const reler = () => Promise.all(['automacoes', 'avisos'].map((k) => qc.invalidateQueries({ queryKey: [k] })));
  const painel = useQuery({
    queryKey: ['automacoes', 'painel', org], enabled: !!org,
    queryFn: async () => {
      const { data, error } = await supabase.rpc('automacoes_painel', { _org: org! });
      if (error) throw error;
      return data as unknown as PainelAutomacao[];
    },
  });
  const execucoes = useQuery({
    queryKey: ['automacoes', 'execucoes', org], enabled: !!org,
    queryFn: async () => {
      const { data, error } = await supabase.from('automation_runs').select('id, key, slot, status, audience_label, people, message, error, created_at').eq('organization_id', org!).order('created_at', { ascending: false }).limit(100);
      if (error) throw error;
      return data as Execucao[];
    },
  });
  const situacao = useQuery({ queryKey: ['automacoes-situacao', org], enabled: !!org, retry: false, staleTime: 60_000, queryFn: () => chamarFuncao<{ email: boolean; whatsapp: boolean }>('automacoes', { action: 'situacao', organization_id: org }) });
  const configurar = useMutation({
    mutationFn: async (a: Pick<PainelAutomacao, 'key' | 'enabled' | 'emails' | 'min_fit'>) => {
      const { error } = await supabase.rpc('automacao_configurar', { _org: org!, _key: a.key, _enabled: a.enabled, _emails: a.emails, _min_fit: a.min_fit });
      if (error) throw new Error(error.message);
    },
    onSuccess: reler,
  });
  const executar = useMutation({ mutationFn: (key: string) => chamarFuncao<{ people: number; whatsapp: number; campaign_id?: string }>('automacoes', { action: 'executar', organization_id: org, key }), onSettled: reler });
  return { painel, execucoes, situacao, configurar, executar };
}
