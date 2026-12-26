import { useEffect, useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { supabase } from '@/integrations/supabase/client';
import { useOrganizationId } from '@/hooks/useOrganizationId';
import { API_SERVICES, UsageRow, currentMonth } from '@/lib/apiUsage';
import { UsageBar } from '@/components/usage/UsageBar';

export const ApiUsageTab = () => {
  const orgId = useOrganizationId();
  const [row, setRow] = useState<UsageRow | null>(null);
  const [err, setErr] = useState('');
  useEffect(() => {
    if (!orgId) return;
    supabase.rpc('get_api_usage_summary' as any, { p_month: currentMonth(), p_org: orgId }).then(({ data, error }) => {
      if (error) setErr(error.message); else setRow(((data as any) || [])[0] || null);
    });
  }, [orgId]);
  return (
    <Card>
      <CardHeader><CardTitle>Plano e uso do mês</CardTitle>
        <p className="text-sm text-muted-foreground">Limites definidos pelo gestor do sistema. Para aumentar, fale com ele.</p></CardHeader>
      <CardContent className="space-y-4">
        {err && <div className="text-sm text-destructive">{err}</div>}
        {!row && !err && <div className="text-sm text-muted-foreground">Carregando...</div>}
        {row && API_SERVICES.map((s) => {
          const l = row.limits?.[s.key];
          return (
            <div key={s.key} className="grid sm:grid-cols-[220px_1fr] gap-2 items-center">
              <div><div className="font-medium text-sm">{s.label}</div><div className="text-xs text-muted-foreground">{s.hint}</div></div>
              <UsageBar used={Number(row[s.key] || 0)} limit={l ? l.limit : null} enabled={l ? l.enabled : true} unit={s.unit} />
            </div>
          );
        })}
      </CardContent>
    </Card>
  );
};
