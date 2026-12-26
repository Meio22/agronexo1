import React from 'react';
import { Link, useParams } from 'react-router-dom';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Progress } from '@/components/ui/progress';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { PlusCircle, CalendarClock, ArrowRight, Truck } from 'lucide-react';
import { useClientPortal } from '@/contexts/ClientPortalContext';
import { useClientContractData, formatCurrency, REQUEST_STATUS } from '@/hooks/useClientContract';
import ClientPageBand from '@/components/client/ClientPageBand';
import { contractTimeline } from '@/lib/contractInForce';
import { cn } from '@/lib/utils';

const fmtDate = (d?: string | null) => (d ? new Date(d.slice(0, 10) + 'T12:00:00').toLocaleDateString('pt-BR') : '—');

export default function ClientDashboard() {
  const { orgSlug } = useParams<{ orgSlug: string }>();
  const { contract, userName } = useClientPortal();
  const { data, isLoading } = useClientContractData();
  const base = `/${orgSlug}/cliente`;

  if (isLoading || !data) {
    return <div className="space-y-4"><Skeleton className="h-28 w-full" /><Skeleton className="h-40 w-full" /><Skeleton className="h-64 w-full" /></div>;
  }

  const openRequests = data.requests.filter((r) => REQUEST_STATUS[r.status]?.group === 'open');
  const tl = contractTimeline(contract?.start_date ?? null, contract?.end_date ?? null);
  const execPct = data.totals.contracted > 0 ? (data.totals.delivered / data.totals.contracted) * 100 : 0;
  const firstName = (userName || '').split(' ')[0];

  return (
    <div className="space-y-5">
      <ClientPageBand
        title={firstName ? `Olá, ${firstName}` : 'Seu contrato'}
        subtitle={<>{contract?.name}{contract?.type ? ` · ${contract.type}` : ''}</>}
        action={<Button asChild className="hidden md:inline-flex"><Link to={`${base}/solicitar`}><PlusCircle className="h-4 w-4 mr-2" />Solicitar entrega</Link></Button>}
      />

      <Card className={cn(tl.endingSoon && 'border-destructive/50')}>
        <CardContent className="p-4 md:p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-sm font-bold"><CalendarClock className="h-4 w-4 text-primary" />Vigência do contrato</div>
            {tl.daysLeft !== null && (
              <Badge variant={tl.endingSoon ? 'bad' : 'ok'}>{tl.daysLeft === 0 ? 'Termina hoje' : `Faltam ${tl.daysLeft} dias`}</Badge>
            )}
          </div>
          <Progress value={tl.elapsedPct} className={cn('h-2', tl.endingSoon && '[&>div]:bg-destructive')} />
          <div className="flex justify-between text-xs text-muted-foreground">
            <span>Início {fmtDate(contract?.start_date)}</span><span>Término {fmtDate(contract?.end_date)}</span>
          </div>
        </CardContent>
      </Card>

      <div className="grid gap-3 grid-cols-1 sm:grid-cols-3">
        <Stat label="Valor contratado" value={formatCurrency(data.totals.contracted)} />
        <Stat label="Entregue" value={formatCurrency(data.totals.delivered)} tone="ok" />
        <Stat label="Saldo a entregar" value={formatCurrency(data.totals.pending)} tone="brand" />
      </div>
      <Card>
        <CardContent className="p-4 md:p-5 space-y-2">
          <div className="flex justify-between text-sm"><span className="font-bold">Execução do contrato</span><span className="font-bold text-success">{execPct.toFixed(0)}%</span></div>
          <Progress value={Math.min(100, execPct)} className="h-2.5 [&>div]:bg-success" />
        </CardContent>
      </Card>

      {data.coopDeliveries.length > 0 && (
        <Card>
          <CardHeader className="flex-row items-center justify-between space-y-0 pb-3">
            <CardTitle className="text-base">Últimas entregas</CardTitle>
            <Link to={`${base}/pedidos`} className="text-xs font-bold text-primary hover:underline">Ver todas</Link>
          </CardHeader>
          <CardContent className="grid gap-2 md:grid-cols-3">
            {data.coopDeliveries.slice(0, 3).map((d) => (
              <div key={d.key} className="rounded-lg border p-3">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-sm font-bold">{fmtDate(d.date)}</p>
                  <Badge variant="ok">Entregue</Badge>
                </div>
                <p className="mt-1 text-xs text-muted-foreground truncate">{d.items.map((i) => i.product_type).join(', ')}</p>
                <p className="mt-1 text-sm font-bold">{formatCurrency(d.total)}</p>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      <div className="grid gap-5 lg:grid-cols-2">
        <Card>
          <CardHeader className="flex-row items-center justify-between space-y-0 pb-3">
            <CardTitle className="text-base flex items-center gap-2"><Truck className="h-4 w-4 text-primary" />Próximas entregas</CardTitle>
            <Link to={`${base}/pedidos`} className="text-xs font-bold text-primary hover:underline">Ver todos</Link>
          </CardHeader>
          <CardContent className="space-y-2">
            {openRequests.length === 0 && (
              <div className="text-sm text-muted-foreground py-4 text-center">
                Nenhuma entrega em andamento.<br />
                <Link to={`${base}/solicitar`} className="font-bold text-primary hover:underline">Solicitar agora</Link>
              </div>
            )}
            {openRequests.slice(0, 5).map((r) => (
              <div key={r.id} className="flex items-center justify-between gap-3 rounded-lg border p-3">
                <div className="min-w-0">
                  <p className="text-sm font-bold">{fmtDate(r.requested_date)}</p>
                  <p className="text-xs text-muted-foreground truncate">{r.items.map((i) => i.product_type).join(', ')}</p>
                </div>
                <Badge variant={REQUEST_STATUS[r.status]?.variant || 'neutral'}>{REQUEST_STATUS[r.status]?.label || r.status}</Badge>
              </div>
            ))}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex-row items-center justify-between space-y-0 pb-3">
            <CardTitle className="text-base">Saldo por produto</CardTitle>
            <Link to={`${base}/contrato`} className="text-xs font-bold text-primary hover:underline flex items-center gap-1">Contrato completo <ArrowRight className="h-3 w-3" /></Link>
          </CardHeader>
          <CardContent className="space-y-4">
            {data.items.length === 0 && <p className="text-sm text-muted-foreground">Nenhum item no contrato.</p>}
            {data.items.slice(0, 6).map((i) => (
              <div key={i.id} className="space-y-1.5">
                <div className="flex justify-between gap-2 text-sm">
                  <span className="font-bold truncate">{i.product_type}</span>
                  <span className="text-muted-foreground whitespace-nowrap">{i.pending.toLocaleString('pt-BR')} {i.unit} disponíveis</span>
                </div>
                <Progress value={Math.min(100, i.progress)} className="h-1.5 [&>div]:bg-success" />
              </div>
            ))}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

function Stat({ label, value, tone }: { label: string; value: string; tone?: 'ok' | 'brand' }) {
  return (
    <Card>
      <CardContent className="p-4 md:p-5">
        <p className="text-xs font-bold uppercase tracking-wide text-muted-foreground">{label}</p>
        <p className={cn('mt-1 text-2xl font-bold', tone === 'ok' && 'text-success', tone === 'brand' && 'text-primary')}>{value}</p>
      </CardContent>
    </Card>
  );
}
