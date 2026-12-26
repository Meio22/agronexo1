import React, { useState } from 'react';
import ClientPageBand from '@/components/client/ClientPageBand';
import { cn } from '@/lib/utils';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';
import { useQueryClient } from '@tanstack/react-query';
import { useClientContractData, formatCurrency, REQUEST_STATUS } from '@/hooks/useClientContract';

export default function ClientRequests() {
  const { data, isLoading } = useClientContractData();
  const queryClient = useQueryClient();
  const [filter, setFilter] = useState<'all' | 'open' | 'delivered' | 'closed'>('all');

  const cancel = async (id: string) => {
    const { error } = await supabase.from('client_delivery_requests').update({ status: 'cancelled' }).eq('id', id);
    if (error) return toast.error('Não foi possível cancelar o pedido.');
    toast.success('Pedido cancelado.');
    queryClient.invalidateQueries({ queryKey: ['client-contract-data'] });
  };

  if (isLoading || !data) return <Skeleton className="h-96 w-full" />;

  const FILTERS = [
    { k: 'all', l: 'Todos' }, { k: 'open', l: 'Em andamento' }, { k: 'delivered', l: 'Entregues' }, { k: 'closed', l: 'Cancelados' },
  ] as const;
  const coop = data.coopDeliveries;
  const list = data.requests.filter((r) => filter === 'all' || REQUEST_STATUS[r.status]?.group === filter);
  const coopList = filter === 'all' || filter === 'delivered' ? coop : [];
  const count = (k: string) =>
    (k === 'all' ? data.requests.length : data.requests.filter((r) => REQUEST_STATUS[r.status]?.group === k).length) +
    (k === 'all' || k === 'delivered' ? coop.length : 0);
  type Row = { kind: 'req'; date: string; r: (typeof list)[number] } | { kind: 'coop'; date: string; d: (typeof coop)[number] };
  const rows: Row[] = [
    ...list.map((r) => ({ kind: 'req' as const, date: r.requested_date, r })),
    ...coopList.map((d) => ({ kind: 'coop' as const, date: d.date, d })),
  ].sort((a, b) => b.date.localeCompare(a.date));

  return (
    <div className="space-y-5">
      <ClientPageBand title="Meus pedidos" subtitle="Histórico de solicitações de entrega deste contrato." />

      <div className="flex gap-2 overflow-x-auto pb-1">
        {FILTERS.map((f) => (
          <button key={f.k} onClick={() => setFilter(f.k)}
            className={cn('whitespace-nowrap rounded-full border px-4 py-1.5 text-sm transition-colors',
              filter === f.k ? 'bg-band text-band-foreground border-band font-bold' : 'bg-card text-muted-foreground hover:text-foreground')}>
            {f.l} <span className="opacity-70">({count(f.k)})</span>
          </button>
        ))}
      </div>

      {rows.length === 0 && (
        <Card><CardContent className="p-8 text-center text-sm text-muted-foreground">Nenhum pedido nesta situação.</CardContent></Card>
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        {rows.map((row) => {
          if (row.kind === 'coop') {
            const d = row.d;
            return (
              <Card key={d.key}>
                <CardHeader className="flex-row items-start justify-between gap-3 space-y-0 pb-3">
                  <div>
                    <p className="text-xs font-bold uppercase tracking-wide text-muted-foreground">Entrega</p>
                    <CardTitle className="text-lg">{new Date(d.date + 'T12:00:00').toLocaleDateString('pt-BR')}</CardTitle>
                    <p className="text-xs text-muted-foreground">Registrado pela cooperativa{d.route_code ? ` · Rota ${d.route_code}` : ''}</p>
                  </div>
                  <Badge variant="ok">Entregue</Badge>
                </CardHeader>
                <CardContent className="space-y-3">
                  <div className="divide-y rounded-lg border">
                    {d.items.map((i) => (
                      <div key={i.product_type + i.unit} className="flex justify-between gap-2 px-3 py-2 text-sm">
                        <span className="font-bold">{i.product_type}</span>
                        <span className="text-muted-foreground whitespace-nowrap">{i.quantity.toLocaleString('pt-BR')} {i.unit} · {formatCurrency(i.value)}</span>
                      </div>
                    ))}
                  </div>
                  <div className="border-t pt-3 text-sm text-muted-foreground">Total <span className="ml-1 text-base font-bold text-foreground">{formatCurrency(d.total)}</span></div>
                </CardContent>
              </Card>
            );
          }
          const r = row.r;
          const total = r.items.reduce((s, i) => s + i.quantity * i.value_per_unit, 0);
          const st = REQUEST_STATUS[r.status];
          return (
            <Card key={r.id}>
              <CardHeader className="flex-row items-start justify-between gap-3 space-y-0 pb-3">
                <div>
                  <p className="text-xs font-bold uppercase tracking-wide text-muted-foreground">Entrega</p>
                  <CardTitle className="text-lg">{new Date(r.requested_date + 'T12:00:00').toLocaleDateString('pt-BR')}</CardTitle>
                  <p className="text-xs text-muted-foreground">Solicitado em {new Date(r.created_at).toLocaleDateString('pt-BR')}</p>
                </div>
                <Badge variant={st?.variant || 'neutral'}>{st?.label || r.status}</Badge>
              </CardHeader>
              <CardContent className="space-y-3">
                <div className="divide-y rounded-lg border">
                  {r.items.map((i) => (
                    <div key={i.id} className="flex justify-between gap-2 px-3 py-2 text-sm">
                      <span className="font-bold">{i.product_type}</span>
                      <span className="text-muted-foreground whitespace-nowrap">{i.quantity.toLocaleString('pt-BR')} {i.unit} · {formatCurrency(i.quantity * i.value_per_unit)}</span>
                    </div>
                  ))}
                </div>
                {r.notes && <p className="text-sm text-muted-foreground"><span className="font-bold text-foreground">Observação:</span> {r.notes}</p>}
                {r.review_notes && (
                  <div className="rounded-lg bg-info-soft px-3 py-2 text-sm">
                    <p className="text-xs font-bold text-primary">Retorno da cooperativa</p>
                    <p>{r.review_notes}</p>
                  </div>
                )}
                <div className="flex items-center justify-between border-t pt-3">
                  <span className="text-sm text-muted-foreground">Total <span className="ml-1 text-base font-bold text-foreground">{formatCurrency(total)}</span></span>
                  {r.status === 'requested' && (
                    <Button variant="outline" size="sm" onClick={() => cancel(r.id)}>Cancelar pedido</Button>
                  )}
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>
    </div>
  );
}
