import { Fragment, useMemo, useState } from 'react';
import { ChevronDown, ChevronLeft, ChevronRight } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { useSaldo } from '@/hooks/useAlocacao';
import { saldoDoAno } from '@/lib/alocacao';
import { MONTHS } from '@/lib/productionPlan';
import { todaySaoPaulo } from '@/lib/contractInForce';
import { formatProductLabel } from '@/utils/productKey';

const num = (n: number) => n.toLocaleString('pt-BR', { maximumFractionDigits: 2 });
const soma = (a: number[]) => a.reduce((x, y) => x + y, 0);

function Celulas({ previsto, comprometido }: { previsto: number[]; comprometido: number[] }) {
  return <>
    {previsto.map((p, m) => {
      const c = comprometido[m], l = p - c;
      return <TableCell key={m} title={`${MONTHS[m]}: previsto ${num(p)}, comprometido ${num(c)}`} className="text-right tabular">
        {!p && !c ? <span className="text-muted-foreground">–</span> : l < -0.005 ? <span className="text-destructive">0<span className="block text-xs">faltam {num(-l)}</span></span> : num(Math.max(0, l))}
      </TableCell>;
    })}
    <TableCell className="text-right tabular">{num(soma(previsto))}</TableCell>
    <TableCell className="text-right tabular">{num(soma(comprometido))}</TableCell>
    <TableCell className="text-right font-medium tabular">{num(soma(previsto.map((p, m) => Math.max(0, p - comprometido[m]))))}</TableCell>
  </>;
}

export function SaldoLivre({ organizationId }: { organizationId: string }) {
  const [ano, setAno] = useState(Number(todaySaoPaulo().slice(0, 4)));
  const [aberto, setAberto] = useState<string | null>(null);
  const { data, isError, refetch } = useSaldo(organizationId, [ano]);
  const linhas = useMemo(() => data ? saldoDoAno(data.plano, data.alocados, new Map(data.produtores.map((p) => [p.id, p.name]))) : [], [data]);

  return (
    <Card>
      <CardHeader className="flex-row flex-wrap items-start justify-between gap-3 space-y-0">
        <div className="space-y-1.5"><CardTitle className="text-lg">Saldo livre para vender</CardTitle><CardDescription>Previsão de produção menos o que já tem produtor indicado em contrato. Clique no produto para ver cada cooperado.</CardDescription></div>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="icon" aria-label="Ano anterior" onClick={() => setAno(ano - 1)}><ChevronLeft className="h-4 w-4" /></Button>
          <b className="tabular">{ano}</b>
          <Button variant="outline" size="icon" aria-label="Próximo ano" onClick={() => setAno(ano + 1)}><ChevronRight className="h-4 w-4" /></Button>
        </div>
      </CardHeader>
      <CardContent>
        {isError ? <p role="alert" className="text-sm text-destructive">Não foi possível calcular o saldo. <Button variant="link" className="h-auto p-0" onClick={() => void refetch()}>Tentar de novo</Button></p>
          : !data ? <p className="text-sm text-muted-foreground">Calculando saldo...</p>
          : !linhas.length ? <p className="text-sm text-muted-foreground">Nenhuma previsão de produção em {ano}. Preencha em Planejamento.</p> : (
            <Table className="[&_td]:px-2 [&_th]:px-2">
              <TableHeader><TableRow><TableHead className="min-w-[170px]">Produto</TableHead>{MONTHS.map((m) => <TableHead key={m} className="text-right">{m}</TableHead>)}<TableHead className="text-right">Previsto</TableHead><TableHead className="text-right">Comprometido</TableHead><TableHead className="text-right">Livre</TableHead></TableRow></TableHeader>
              <TableBody>
                {linhas.map((l) => (
                  <Fragment key={l.chave}>
                    <TableRow>
                      <TableCell><button type="button" className="flex items-center gap-1 text-left font-medium hover:underline" aria-expanded={aberto === l.chave} onClick={() => setAberto(aberto === l.chave ? null : l.chave)}>
                        {aberto === l.chave ? <ChevronDown className="h-4 w-4 shrink-0" /> : <ChevronRight className="h-4 w-4 shrink-0" />}{formatProductLabel(l.produto, l.unit)}</button></TableCell>
                      <Celulas previsto={l.previsto} comprometido={l.comprometido} />
                    </TableRow>
                    {aberto === l.chave && l.produtores.map((p) => <TableRow key={p.id} className="bg-muted/40 text-sm"><TableCell className="pl-7">{p.nome}</TableCell><Celulas previsto={p.previsto} comprometido={p.comprometido} /></TableRow>)}
                  </Fragment>
                ))}
              </TableBody>
            </Table>
          )}
      </CardContent>
    </Card>
  );
}
