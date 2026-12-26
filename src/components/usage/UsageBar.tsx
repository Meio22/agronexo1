import { Badge } from '@/components/ui/badge';
import { usageStatus } from '@/lib/apiUsage';
import { cn } from '@/lib/utils';

export const UsageBar = ({ used, limit, enabled = true, unit }: { used: number; limit: number | null | undefined; enabled?: boolean; unit?: string }) => {
  const st = usageStatus(used, limit, enabled);
  if (st.level === 'desligado') return <Badge variant="secondary">Desligado</Badge>;
  const pct = Math.min(100, st.percent ?? 0);
  return (
    <div className="space-y-1 min-w-[120px]">
      <div className="text-xs flex justify-between gap-2">
        <span className="font-medium">{used.toLocaleString('pt-BR')}{unit ? ` ${unit}` : ''}</span>
        <span className="text-muted-foreground">{limit == null ? 'sem limite' : `de ${limit.toLocaleString('pt-BR')}`}</span>
      </div>
      {limit != null && (
        <div className="h-2 rounded-full bg-muted overflow-hidden">
          <div className={cn('h-full', st.level === 'bloqueado' ? 'bg-destructive' : st.level === 'alerta' ? 'bg-secondary' : 'bg-primary')} style={{ width: `${pct}%` }} />
        </div>
      )}
    </div>
  );
};
