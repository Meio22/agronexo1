export type ApiService = 'deepseek' | 'linkfy' | 'uazapi' | 'notaas' | 'app_cooperado';

export const API_SERVICES: { key: ApiService; label: string; unit: string; hint: string; defaultLimit: number | null }[] = [
  { key: 'deepseek', label: 'DeepSeek (IA)', unit: 'análises', hint: 'Triagem de leads na Prospecção IA', defaultLimit: 500 },
  { key: 'linkfy', label: 'Linkfy', unit: 'créditos', hint: 'Prospecção de estabelecimentos e pesquisa web', defaultLimit: 100 },
  { key: 'uazapi', label: 'WhatsApp (Uazapi)', unit: 'mensagens', hint: 'Mensagens enviadas pelo sistema', defaultLimit: 2000 },
  { key: 'notaas', label: 'Notas fiscais (Notaas)', unit: 'notas', hint: 'Notas autorizadas no mês', defaultLimit: 100 },
  { key: 'app_cooperado', label: 'App do cooperado', unit: 'cooperados', hint: 'Cooperados com acesso ao app (total)', defaultLimit: 200 },
];

export type UsageLevel = 'ok' | 'alerta' | 'bloqueado' | 'sem_limite' | 'desligado';

/** Mesma regra do servidor: sem limite nunca bloqueia; 80% alerta; atingiu o limite bloqueia. */
export function usageStatus(used: number, limit: number | null | undefined, enabled = true): { percent: number | null; level: UsageLevel } {
  if (!enabled) return { percent: null, level: 'desligado' };
  if (limit === null || limit === undefined) return { percent: null, level: 'sem_limite' };
  if (limit <= 0) return { percent: 100, level: 'bloqueado' };
  const percent = Math.round((used / limit) * 100);
  return { percent, level: used >= limit ? 'bloqueado' : percent >= 80 ? 'alerta' : 'ok' };
}

export interface UsageRow {
  organization_id: string; name: string; slug: string; is_active: boolean;
  deepseek: number; linkfy: number; uazapi: number; uazapi_instancias: number;
  notaas: number; notaas_falhas: number; app_cooperado: number; app_ativos: number; erros: number;
  limits: Partial<Record<ApiService, { enabled: boolean; limit: number | null }>>;
}

export const currentMonth = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'America/Sao_Paulo' }).slice(0, 7);
