import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useOrganizationId } from '@/hooks/useOrganizationId';

export type PeriodKey = '7' | '30' | '90' | 'month';

export interface MemberAppRow {
  id: string;
  name: string;
  cpf: string | null;
  registration_number: number | null;
  status: string | null;
  app_password_set_at: string | null;
  app_last_login_at: string | null;
  push_enabled: boolean;
  entries: number;
  adhesions: number;
  productions: number;
  situation: 'sem_acesso' | 'nunca_acessou' | 'ativo' | 'inativo';
  daysSinceLogin: number | null;
}

const sel = (s: string): string => s;

export function periodStart(period: PeriodKey): Date {
  const now = new Date();
  if (period === 'month') return new Date(now.getFullYear(), now.getMonth(), 1);
  const d = new Date(now);
  d.setDate(d.getDate() - Number(period));
  return d;
}

async function fetchAll<T>(table: string, columns: string, orgId: string, since?: string, dateCol = 'created_at'): Promise<T[]> {
  const out: T[] = [];
  const pageSize = 1000;
  for (let from = 0; ; from += pageSize) {
    let q = supabase.from(table as any).select(sel(columns)).eq('organization_id', orgId);
    if (since) q = q.gte(dateCol, since);
    const { data, error } = await q.range(from, from + pageSize - 1);
    if (error) throw error;
    const rows = (data || []) as unknown as T[];
    out.push(...rows);
    if (rows.length < pageSize) break;
  }
  return out;
}

export function useMemberAppMonitoring(period: PeriodKey) {
  const organizationId = useOrganizationId();
  const since = periodStart(period).toISOString();

  return useQuery({
    queryKey: ['member-app-monitoring', organizationId, period],
    enabled: !!organizationId,
    queryFn: async () => {
      const orgId = organizationId as string;

      const [members, tokens, entries, adhesions, productions, notifications] = await Promise.all([
        fetchAll<any>('members', 'id, name, cpf, registration_number, status, app_password_hash, app_password_set_at, app_last_login_at', orgId),
        fetchAll<any>('member_push_tokens', 'member_id, last_seen_at', orgId),
        fetchAll<any>('member_cashflow_entries', 'member_id, created_at', orgId, since),
        fetchAll<any>('purchase_campaign_adhesions', 'member_id, created_at', orgId, since),
        fetchAll<any>('member_production', 'member_id, created_at', orgId, since),
        fetchAll<any>('member_notifications', 'member_id, created_at, read_at', orgId, since),
      ]);

      const tokenByMember = new Set(tokens.map((t) => t.member_id));
      const countBy = (rows: any[]) => {
        const m = new Map<string, number>();
        rows.forEach((r) => m.set(r.member_id, (m.get(r.member_id) || 0) + 1));
        return m;
      };
      const entriesBy = countBy(entries);
      const adhesionsBy = countBy(adhesions);
      const productionsBy = countBy(productions);

      const now = Date.now();
      const day = 86400000;

      const rows: MemberAppRow[] = members.map((m) => {
        const last = m.app_last_login_at ? new Date(m.app_last_login_at).getTime() : null;
        const daysSinceLogin = last ? Math.floor((now - last) / day) : null;
        let situation: MemberAppRow['situation'] = 'sem_acesso';
        if (m.app_password_hash) situation = 'nunca_acessou';
        if (last !== null) situation = now - last <= 30 * day ? 'ativo' : 'inativo';
        return {
          id: m.id,
          name: m.name,
          cpf: m.cpf ?? null,
          registration_number: m.registration_number ?? null,
          status: m.status ?? null,
          app_password_set_at: m.app_password_set_at ?? null,
          app_last_login_at: m.app_last_login_at ?? null,
          push_enabled: tokenByMember.has(m.id),
          entries: entriesBy.get(m.id) || 0,
          adhesions: adhesionsBy.get(m.id) || 0,
          productions: productionsBy.get(m.id) || 0,
          situation,
          daysSinceLogin,
        };
      });

      const totals = {
        members: rows.length,
        activeMembers: rows.filter((r) => r.status === 'active').length,
        withAccess: rows.filter((r) => r.situation !== 'sem_acesso').length,
        everLogged: rows.filter((r) => r.app_last_login_at).length,
        active7: rows.filter((r) => r.daysSinceLogin !== null && r.daysSinceLogin <= 7).length,
        active30: rows.filter((r) => r.daysSinceLogin !== null && r.daysSinceLogin <= 30).length,
        pushDevices: tokens.length,
        pushMembers: tokenByMember.size,
      };

      // Evolução mensal de acessos liberados (12 meses)
      const monthly: { month: string; liberados: number; acessos: number }[] = [];
      const monthKey = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      const base = new Date();
      for (let i = 11; i >= 0; i--) {
        const d = new Date(base.getFullYear(), base.getMonth() - i, 1);
        monthly.push({ month: monthKey(d), liberados: 0, acessos: 0 });
      }
      const idx = new Map(monthly.map((m, i) => [m.month, i]));
      rows.forEach((r) => {
        if (r.app_password_set_at) {
          const i = idx.get(monthKey(new Date(r.app_password_set_at)));
          if (i !== undefined) monthly[i].liberados++;
        }
        if (r.app_last_login_at) {
          const i = idx.get(monthKey(new Date(r.app_last_login_at)));
          if (i !== undefined) monthly[i].acessos++;
        }
      });

      const usage = [
        { feature: 'Fluxo de caixa', total: entries.length },
        { feature: 'Compras coletivas', total: adhesions.length },
        { feature: 'Produções', total: productions.length },
        { feature: 'Notificações lidas', total: notifications.filter((n) => n.read_at).length },
        { feature: 'Notificações enviadas', total: notifications.length },
      ];

      return { rows, totals, monthly, usage };
    },
  });
}
