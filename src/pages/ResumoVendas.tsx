import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import ExportButtons from '@/components/ExportButtons';
import { Ano, Barras, Carregando, Falhou } from '@/components/resumos/Partes';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { KpiCard } from '@/components/ui/KpiCard';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { useOrganization } from '@/contexts/OrganizationContext';
import { useResumoVendas } from '@/hooks/useResumos';
import { todaySaoPaulo } from '@/lib/contractInForce';
import { MONTHS } from '@/lib/productionPlan';
import { quantidade, resumoVendas } from '@/lib/resumos';

const brl = (n: number) => n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const curto = (n: number) => n.toLocaleString('pt-BR', { notation: 'compact', maximumFractionDigits: 1 });
const pct = (a: number, b: number) => (b > 0 ? Math.round((a / b) * 100) : 0);

export default function ResumoVendas() {
  const { currentOrganization: o } = useOrganization();
  const [ano, setAno] = useState(Number(todaySaoPaulo().slice(0, 4)));
  const { data, isError, refetch } = useResumoVendas(o?.id, ano);
  const r = useMemo(() => (data ? resumoVendas(data.vendas, data.itens, data.entregas, ano) : null), [data, ano]);
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div><h1 className="text-3xl font-bold tracking-tight">Resumo vendas</h1><p className="text-muted-foreground">Contratos ativos, o que já foi entregue, produtos e canais.</p></div>
        <div className="flex flex-wrap items-center gap-2 text-foreground">
          <Ano ano={ano} mudar={setAno} />
          <ExportButtons disabled={!r?.produtos.length} data={r?.produtos ?? []} exportOptions={{ title: `Resumo vendas ${ano}`, filename: `resumo-vendas-${ano}`, columns: [{ header: 'Produto', dataKey: 'nome' }, { header: 'Unidade', dataKey: 'unit' }, { header: 'Volume entregue', dataKey: 'q', type: 'number' }, { header: 'Valor entregue', dataKey: 'valor', type: 'currency' }, { header: 'Principal canal', dataKey: 'canal' }] }} />
        </div>
      </div>
      {isError ? <Falhou tentar={() => void refetch()} /> : !r ? <Carregando /> : <>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <KpiCard label="Contratos ativos hoje" value={r.contratos.length} detail={`${brl(r.valorContratos)} contratados`} />
          <KpiCard label={`Entregue em ${ano}`} value={<span className="text-2xl">{brl(r.entregueNoAno)}</span>} detail="pelo preço de cada contrato" />
          <KpiCard label={`Volume em ${ano}`} value={r.volumes[0] ? quantidade(r.volumes[0].q, r.volumes[0].unit) : '0'} detail={r.volumes.length > 1 ? `mais ${r.volumes.slice(1).map((v) => quantidade(v.q, v.unit)).join(', ')}` : undefined} />
          <KpiCard label="Em negociação hoje" value={r.negociacao} detail={`${brl(r.valorNegociacao)} em demandas e pedidos`} />
        </div>
        <p className="text-sm text-muted-foreground">Considera as vendas cadastradas em Contratos. Pedidos do WhatsApp e do catálogo não entram.</p>
        {!r.produtos.length ? <Card><CardContent className="py-8 text-center text-muted-foreground">Nenhuma entrega registrada em {ano}.</CardContent></Card> : (
          <div className="grid gap-6 lg:grid-cols-3">
            <Card className="lg:col-span-2">
              <CardHeader><CardTitle className="text-lg">Entregue por mês</CardTitle><CardDescription>Valor em reais, em {ano}</CardDescription></CardHeader>
              <CardContent>
                <div className="h-64" aria-hidden>
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={r.meses.map((valor, i) => ({ mes: MONTHS[i], valor }))} margin={{ left: 0, right: 0, top: 8 }}>
                      <CartesianGrid vertical={false} stroke="hsl(var(--border))" />
                      <XAxis dataKey="mes" tickLine={false} axisLine={false} interval={0} tick={{ fontSize: 12, fill: 'hsl(var(--muted-foreground))' }} />
                      <YAxis width={48} tickLine={false} axisLine={false} tickFormatter={curto} tick={{ fontSize: 12, fill: 'hsl(var(--muted-foreground))' }} />
                      <Tooltip cursor={{ fill: 'hsl(var(--muted))' }} formatter={(v: number) => [brl(v), 'Entregue']} contentStyle={{ background: 'hsl(var(--popover))', color: 'hsl(var(--popover-foreground))', border: '1px solid hsl(var(--border))', borderRadius: 8 }} itemStyle={{ color: 'hsl(var(--popover-foreground))' }} />
                      <Bar dataKey="valor" fill="hsl(var(--chart))" radius={[4, 4, 0, 0]} maxBarSize={28} isAnimationActive={false} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
                <ul className="sr-only">{r.meses.map((v, i) => <li key={i}>{MONTHS[i]}: {brl(v)}</li>)}</ul>
              </CardContent>
            </Card>
            <Card>
              <CardHeader><CardTitle className="text-lg">Por canal</CardTitle><CardDescription>Parte do valor entregue</CardDescription></CardHeader>
              <CardContent><Barras linhas={r.canais.map((c) => ({ id: c.canal, nome: c.canal, valor: c.valor, texto: `${pct(c.valor, r.entregueNoAno)}%`, detalhe: brl(c.valor) }))} /></CardContent>
            </Card>
          </div>
        )}
        <Card>
          <CardHeader><CardTitle className="text-lg">Contratos ativos</CardTitle><CardDescription>Quanto de cada um já foi entregue, desde o início</CardDescription></CardHeader>
          <CardContent>{!r.contratos.length ? <p className="text-sm text-muted-foreground">Nenhum contrato ativo.</p> : (
            <Table><TableHeader><TableRow><TableHead>Venda</TableHead><TableHead>Canal</TableHead><TableHead className="text-right">Valor</TableHead><TableHead className="w-1/3">Entregue</TableHead></TableRow></TableHeader>
              <TableBody>{r.contratos.map((c) => { const p = pct(c.entregue, c.valor); return <TableRow key={c.id}><TableCell><Link className="font-medium hover:underline" to={`/contracts/${c.id}`}>{c.nome}</Link></TableCell><TableCell>{c.canal}</TableCell><TableCell className="text-right">{brl(c.valor)}</TableCell><TableCell><div className="flex items-center gap-2"><div className="h-2 flex-1 rounded bg-muted" aria-hidden><div className="h-2 rounded bg-chart" style={{ width: `${Math.min(100, p)}%` }} /></div><span className="w-10 text-right">{p}%</span></div></TableCell></TableRow>; })}</TableBody></Table>
          )}</CardContent>
        </Card>
        {r.produtos.length > 0 && <Card>
          <CardHeader><CardTitle className="text-lg">Produtos mais vendidos</CardTitle><CardDescription>Pelo valor entregue em {ano}</CardDescription></CardHeader>
          <CardContent><Table><TableHeader><TableRow><TableHead>Produto</TableHead><TableHead className="text-right">Volume</TableHead><TableHead className="text-right">Valor</TableHead><TableHead>Principal canal</TableHead></TableRow></TableHeader>
            <TableBody>{r.produtos.map((p) => <TableRow key={p.chave}><TableCell className="font-medium">{p.nome}</TableCell><TableCell className="text-right">{quantidade(p.q, p.unit)}</TableCell><TableCell className="text-right">{brl(p.valor)}</TableCell><TableCell>{p.canal}</TableCell></TableRow>)}</TableBody></Table></CardContent>
        </Card>}
      </>}
    </div>
  );
}
