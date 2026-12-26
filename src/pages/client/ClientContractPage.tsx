import ClientPageBand from '@/components/client/ClientPageBand';
import React from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Progress } from '@/components/ui/progress';
import { Skeleton } from '@/components/ui/skeleton';
import { useClientPortal } from '@/contexts/ClientPortalContext';
import { useClientContractData, formatCurrency } from '@/hooks/useClientContract';

export default function ClientContractPage() {
  const { contract } = useClientPortal();
  const { data, isLoading } = useClientContractData();

  if (isLoading || !data) return <Skeleton className="h-96 w-full" />;

  const fmt = (d?: string | null) => (d ? new Date(d.slice(0, 10) + 'T12:00:00').toLocaleDateString('pt-BR') : '—');
  const q = (n: number, u: string) => `${n.toLocaleString('pt-BR')} ${u}`;

  return (
    <div className="space-y-5">
      <ClientPageBand
        title="Meu contrato"
        subtitle={<>{contract?.name}{contract?.type ? ` · ${contract.type}` : ''} · {fmt(contract?.start_date)} a {fmt(contract?.end_date)}</>}
      />

      <div className="grid gap-3 sm:grid-cols-3">
        {[
          { l: 'Valor contratado', v: data.totals.contracted, c: '' },
          { l: 'Valor entregue', v: data.totals.delivered, c: 'text-success' },
          { l: 'Saldo', v: data.totals.pending, c: 'text-primary' },
        ].map((x) => (
          <Card key={x.l}><CardContent className="p-4 md:p-5">
            <p className="text-xs font-bold uppercase tracking-wide text-muted-foreground">{x.l}</p>
            <p className={`mt-1 text-2xl font-bold ${x.c}`}>{formatCurrency(x.v)}</p>
          </CardContent></Card>
        ))}
      </div>

      <Card>
        <CardHeader className="pb-3"><CardTitle className="text-base">Itens contratados ({data.items.length})</CardTitle></CardHeader>
        <CardContent className="p-0 md:px-6 md:pb-6">
          {data.items.length === 0 && <p className="px-6 pb-6 text-sm text-muted-foreground">Nenhum item cadastrado no contrato.</p>}

          <div className="md:hidden divide-y">
            {data.items.map((i) => (
              <div key={i.id} className="px-4 py-4 space-y-2">
                <div className="flex justify-between gap-2">
                  <span className="font-bold">{i.product_type}</span>
                  <span className="text-xs text-muted-foreground">{formatCurrency(i.value_per_unit)}/{i.unit}</span>
                </div>
                <Progress value={Math.min(100, i.progress)} className="h-1.5 [&>div]:bg-success" />
                <div className="grid grid-cols-3 gap-2 text-xs">
                  <div><p className="text-muted-foreground">Contratado</p><p className="font-bold">{q(i.quantity, i.unit)}</p></div>
                  <div><p className="text-muted-foreground">Entregue</p><p className="font-bold text-success">{q(i.delivered, i.unit)}</p></div>
                  <div><p className="text-muted-foreground">Disponível</p><p className="font-bold text-primary">{q(i.pending, i.unit)}</p></div>
                </div>
                {i.requested > 0 && <p className="text-xs text-muted-foreground">Em pedido: {q(i.requested, i.unit)}</p>}
              </div>
            ))}
          </div>

          {data.items.length > 0 && (
            <div className="hidden md:block">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Produto</TableHead>
                    <TableHead className="text-right">Contratado</TableHead>
                    <TableHead className="text-right">Entregue</TableHead>
                    <TableHead className="text-right">Em pedido</TableHead>
                    <TableHead className="text-right bg-muted/50">Disponível</TableHead>
                    <TableHead className="text-right">Valor unit.</TableHead>
                    <TableHead className="text-right">Valor total</TableHead>
                    <TableHead className="w-[150px]">Execução</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {data.items.map((i) => (
                    <TableRow key={i.id}>
                      <TableCell className="font-bold">{i.product_type}</TableCell>
                      <TableCell className="text-right">{q(i.quantity, i.unit)}</TableCell>
                      <TableCell className="text-right text-success">{q(i.delivered, i.unit)}</TableCell>
                      <TableCell className="text-right text-muted-foreground">{q(i.requested, i.unit)}</TableCell>
                      <TableCell className="text-right font-bold text-primary bg-muted/50">{q(i.pending, i.unit)}</TableCell>
                      <TableCell className="text-right">{formatCurrency(i.value_per_unit)}</TableCell>
                      <TableCell className="text-right">{formatCurrency(i.total_value)}</TableCell>
                      <TableCell>
                        <div className="flex items-center gap-2">
                          <Progress value={Math.min(100, i.progress)} className="h-2 [&>div]:bg-success" />
                          <span className="text-xs text-muted-foreground w-10 text-right">{i.progress.toFixed(0)}%</span>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
