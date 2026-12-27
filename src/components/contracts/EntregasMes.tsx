import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { KpiCard } from '@/components/ui/KpiCard';
import { StatusPill } from '@/components/ui/StatusPill';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { useEntregasMes } from '@/hooks/useAlocacao';
import { entregasDoMes, mesDe } from '@/lib/alocacao';
import { todaySaoPaulo } from '@/lib/contractInForce';

const num = (n: number) => n.toLocaleString('pt-BR', { maximumFractionDigits: 2 });

export function EntregasMes({ organizationId }: { organizationId: string }) {
  const hoje = todaySaoPaulo();
  const [mes, setMes] = useState(`${hoje.slice(0, 7)}-01`);
  const { data, isError, refetch } = useEntregasMes(organizationId, mes);
  const linhas = useMemo(() => data ? entregasDoMes(mes, hoje, data.pedidos, data.alocados, data.entregues, new Map(data.produtores.map((p) => [p.id, p.name]))) : [], [data, mes, hoje]);
  const porProdutor = useMemo(() => {
    const m = new Map<string, { nome: string; itens: { texto: string; entregue: string }[] }>();
    for (const l of linhas) for (const p of l.produtores) {
      const x = m.get(p.id) ?? { nome: p.nome, itens: [] };
      x.itens.push({ texto: `${num(p.quantidade)} ${l.unit} de ${l.product_type} (${l.venda})`, entregue: `${num(p.entregue)} ${l.unit}` });
      m.set(p.id, x);
    }
    return [...m].sort((a, b) => a[1].nome.localeCompare(b[1].nome, 'pt-BR'));
  }, [linhas]);
  const andar = (n: number) => { const [a, m] = mes.split('-').map(Number), d = new Date(Date.UTC(a, m - 1 + n, 1)); setMes(mesDe(d.getUTCFullYear(), d.getUTCMonth() + 1)); };
  const volumes = Object.entries(linhas.reduce<Record<string, number>>((s, l) => ({ ...s, [l.unit]: (s[l.unit] ?? 0) + l.quantidade }), {})).map(([u, q]) => `${num(q)} ${u}`);
  const faltas = linhas.filter((l) => l.alocado < l.quantidade - 0.005 && l.entregue < l.quantidade - 0.005).length;

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-2">
        <Button variant="outline" size="icon" aria-label="Mês anterior" onClick={() => andar(-1)}><ChevronLeft className="h-4 w-4" /></Button>
        <Input type="month" aria-label="Mês das entregas" className="w-48" value={mes.slice(0, 7)} onChange={(e) => /^\d{4}-\d{2}$/.test(e.target.value) && setMes(`${e.target.value}-01`)} />
        <Button variant="outline" size="icon" aria-label="Próximo mês" onClick={() => andar(1)}><ChevronRight className="h-4 w-4" /></Button>
      </div>
      {isError ? <p role="alert" className="text-sm text-destructive">Não foi possível carregar as entregas. <Button variant="link" className="h-auto p-0" onClick={() => void refetch()}>Tentar de novo</Button></p>
        : !data ? <p className="text-sm text-muted-foreground">Carregando entregas...</p> : (<>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <KpiCard label="Entregas do mês" value={linhas.length} detail="produto por venda" />
            <KpiCard label="Volume pedido" value={volumes[0] ?? '0'} detail={volumes.slice(1).join(', ') || 'no mês'} />
            <KpiCard label="Produtores entregando" value={porProdutor.length} detail={`de ${data.produtores.filter((p) => p.status === 'active').length} ativos`} />
            <KpiCard label="Itens sem produtor suficiente" value={faltas} detail={faltas ? 'indique mais produtores' : 'nenhuma falta'} />
          </div>
          <Card>
            <CardHeader><CardTitle className="text-lg">Por venda e produto</CardTitle><CardDescription>Contratos com quantidade por mês. Clique na venda para mudar os produtores.</CardDescription></CardHeader>
            <CardContent>
              <Table>
                <TableHeader><TableRow><TableHead>Venda</TableHead><TableHead>Produto</TableHead><TableHead className="text-right">Pedido</TableHead><TableHead className="text-right">Com produtor</TableHead><TableHead className="text-right">Entregue</TableHead><TableHead>Quem entrega</TableHead><TableHead>Situação</TableHead></TableRow></TableHeader>
                <TableBody>
                  {!linhas.length && <TableRow><TableCell colSpan={7} className="py-8 text-center text-muted-foreground">Nenhuma entrega prevista neste mês.</TableCell></TableRow>}
                  {linhas.map((l) => (
                    <TableRow key={l.item_id}>
                      <TableCell><Link className="font-medium hover:underline" to={`/contracts/${l.venda_id}`}>{l.venda}</Link>{l.cliente && <span className="block text-xs text-muted-foreground">{l.cliente}</span>}</TableCell>
                      <TableCell>{l.product_type}</TableCell>
                      <TableCell className="whitespace-nowrap text-right tabular">{num(l.quantidade)} {l.unit}</TableCell>
                      <TableCell className="whitespace-nowrap text-right tabular">{num(l.alocado)} {l.unit}</TableCell>
                      <TableCell className="whitespace-nowrap text-right tabular">{num(l.entregue)} {l.unit}</TableCell>
                      <TableCell className="text-sm">{l.produtores.map((p) => p.nome).join(', ') || <span className="text-muted-foreground">ninguém indicado</span>}</TableCell>
                      <TableCell><StatusPill tone={l.situacao.tone}>{l.situacao.texto}</StatusPill></TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
          <Card>
            <CardHeader><CardTitle className="text-lg">Por cooperado</CardTitle><CardDescription>O que cada um entrega no mês.</CardDescription></CardHeader>
            <CardContent>
              <Table>
                <TableHeader><TableRow><TableHead>Cooperado</TableHead><TableHead>Entrega prevista</TableHead><TableHead className="text-right">Já entregue</TableHead></TableRow></TableHeader>
                <TableBody>
                  {!porProdutor.length && <TableRow><TableCell colSpan={3} className="py-8 text-center text-muted-foreground">Nenhum cooperado indicado neste mês.</TableCell></TableRow>}
                  {porProdutor.map(([id, p]) => (
                    <TableRow key={id}><TableCell className="font-medium">{p.nome}</TableCell>
                      <TableCell>{p.itens.map((i, n) => <span key={n} className="block text-sm">{i.texto}</span>)}</TableCell>
                      <TableCell className="text-right tabular">{p.itens.map((i, n) => <span key={n} className="block text-sm">{i.entregue}</span>)}</TableCell></TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </>)}
    </div>
  );
}
