import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import ExportButtons from '@/components/ExportButtons';
import { Ano, Barras, Carregando, Falhou } from '@/components/resumos/Partes';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { KpiCard } from '@/components/ui/KpiCard';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { useOrganization } from '@/contexts/OrganizationContext';
import { useSaldo } from '@/hooks/useAlocacao';
import { usePrecos } from '@/hooks/useResumos';
import { todaySaoPaulo } from '@/lib/contractInForce';
import { MONTHS } from '@/lib/productionPlan';
import { porUnidade, quantidade, resumoProdutores } from '@/lib/resumos';
import { cn } from '@/lib/utils';
import { formatProductLabel } from '@/utils/productKey';

const brl = (n: number) => n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
// Um só tom, do claro ao escuro; a quantidade aparece escrita em cada célula
const nivel = (q: number, max: number) => (!q ? 'text-muted-foreground' : q < max * 0.4 ? 'bg-chart/10' : q < max * 0.75 ? 'bg-chart/25' : 'bg-chart/45 font-semibold');

export default function ResumoProdutores() {
  const { currentOrganization: o } = useOrganization();
  const hoje = todaySaoPaulo();
  const [ano, setAno] = useState(Number(hoje.slice(0, 4)));
  const [mes, setMes] = useState(Number(hoje.slice(5, 7)) - 1);
  const saldo = useSaldo(o?.id, [ano]), precos = usePrecos(o?.id);
  const r = useMemo(() => (saldo.data && precos.data ? resumoProdutores(saldo.data.plano, saldo.data.alocados, saldo.data.produtores, precos.data) : null), [saldo.data, precos.data]);
  const total = porUnidade((r?.linhas ?? []).map((l) => ({ unit: l.unit, q: l.total })));
  const doMes = (r?.linhas ?? []).filter((l) => l.previsto[mes] > 0), livreMes = porUnidade(doMes.map((l) => ({ unit: l.unit, q: l.livre[mes] })));
  const lista = (v: { unit: string; q: number }[]) => v.map((x) => quantidade(x.q, x.unit)).join(', ');
  const grupos = porUnidade((r?.linhas ?? []).map((l) => ({ unit: l.unit, q: l.total }))).map((g) => ({ unit: g.unit, linhas: r!.linhas.filter((l) => l.unit === g.unit) }));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div><h1 className="text-3xl font-bold tracking-tight">Resumo produtores</h1><p className="text-muted-foreground">O que os cooperados produzem, quem produz mais e o que há em cada mês.</p></div>
        <div className="flex flex-wrap items-center gap-2 text-foreground">
          <Ano ano={ano} mudar={setAno} />
          <ExportButtons disabled={!r?.linhas.length} data={(r?.linhas ?? []).map((l) => ({ nome: l.nome, unit: l.unit, produtores: l.produtores, ...Object.fromEntries(l.previsto.map((q, m) => [`m${m}`, q])), total: l.total, livre: l.livre.reduce((s, q) => s + q, 0) }))}
            exportOptions={{ title: `Resumo produtores ${ano}`, filename: `resumo-produtores-${ano}`, columns: [{ header: 'Produto', dataKey: 'nome' }, { header: 'Unidade', dataKey: 'unit' }, { header: 'Cooperados', dataKey: 'produtores', type: 'number' }, ...MONTHS.map((m, i) => ({ header: m, dataKey: `m${i}`, type: 'number' as const })), { header: 'Total previsto', dataKey: 'total', type: 'number' }, { header: 'Sem venda', dataKey: 'livre', type: 'number' }] }} />
        </div>
      </div>
      {saldo.isError || precos.isError ? <Falhou tentar={() => { void saldo.refetch(); void precos.refetch(); }} /> : !r ? <Carregando /> : <>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <KpiCard label="Cooperados ativos" value={r.ativos} detail={`${r.comProducao} com previsão em ${ano}`} />
          <KpiCard label="Produtos em produção" value={r.linhas.length} detail={`de ${precos.data!.length} cadastrados`} />
          <KpiCard label={`Previsto em ${ano}`} value={total[0] ? quantidade(total[0].q, total[0].unit) : '0'} detail={total.length > 1 ? `mais ${lista(total.slice(1))}` : undefined} />
          <KpiCard label={`Sem venda em ${MESES[mes]}`} value={livreMes[0] ? quantidade(livreMes[0].q, livreMes[0].unit) : '0'} detail={livreMes.length > 1 ? `mais ${lista(livreMes.slice(1))}` : undefined} />
        </div>
        {!r.linhas.length ? <Card><CardContent className="py-8 text-center text-muted-foreground">Nenhuma previsão de produção em {ano}. <Link className="underline" to="/production-planning">Preencher no Planejamento</Link></CardContent></Card> : <>
          <Card>
            <CardHeader><CardTitle className="text-lg">Produção por mês</CardTitle><CardDescription>Previsão de todos os cooperados. Quanto mais forte a cor, mais perto do pico do produto. Escolha um mês para ver o detalhe.</CardDescription></CardHeader>
            <CardContent>
              <Table>
                <TableHeader><TableRow><TableHead>Produto</TableHead>{MONTHS.map((m, i) => <TableHead key={m} className="p-1 text-center"><button type="button" aria-pressed={i === mes} aria-label={MESES[i]} className={cn('w-full rounded px-2 py-1.5 hover:bg-muted', i === mes && 'bg-chart text-chart-foreground hover:bg-chart')} onClick={() => setMes(i)}>{m}</button></TableHead>)}</TableRow></TableHeader>
                <TableBody>{r.linhas.map((l) => { const max = Math.max(...l.previsto); return <TableRow key={l.chave}><TableCell className="whitespace-nowrap font-medium">{formatProductLabel(l.nome, l.unit)}</TableCell>{l.previsto.map((q, i) => <TableCell key={i} className="p-1 text-center"><span className={cn('block rounded px-1 py-1.5 text-xs', nivel(q, max))}>{q ? q.toLocaleString('pt-BR', { maximumFractionDigits: 0 }) : '–'}</span></TableCell>)}</TableRow>; })}</TableBody>
              </Table>
            </CardContent>
          </Card>
          <div className="grid gap-6 lg:grid-cols-2">
            <Card>
              <CardHeader><CardTitle className="text-lg">Em {MESES[mes]} de {ano}</CardTitle><CardDescription>Previsto e o que ainda não tem venda. Preço de referência do cadastro.</CardDescription></CardHeader>
              <CardContent>{!doMes.length ? <p className="text-sm text-muted-foreground">Nenhum produto previsto neste mês.</p> : (
                <Table><TableHeader><TableRow><TableHead>Produto</TableHead><TableHead className="text-right">Previsto</TableHead><TableHead className="text-right">Sem venda</TableHead><TableHead className="text-right">Valor sem venda</TableHead></TableRow></TableHeader>
                  <TableBody>{doMes.map((l) => <TableRow key={l.chave}><TableCell>{l.nome}</TableCell><TableCell className="text-right">{quantidade(l.previsto[mes], l.unit)}</TableCell><TableCell className="text-right">{quantidade(l.livre[mes], l.unit)}</TableCell><TableCell className="text-right">{l.preco ? brl(l.livre[mes] * l.preco) : 'sem preço'}</TableCell></TableRow>)}</TableBody></Table>
              )}</CardContent>
            </Card>
            <Card>
              <CardHeader><CardTitle className="text-lg">Produtos por volume</CardTitle><CardDescription>Previsto no ano. Cada unidade de medida é comparada à parte.</CardDescription></CardHeader>
              <CardContent className="space-y-6">{grupos.map((g) => <section key={g.unit} aria-label={`Produtos em ${g.unit}`}>{grupos.length > 1 && <h3 className="mb-2 text-sm text-muted-foreground">Em {g.unit}</h3>}<Barras linhas={g.linhas.map((l) => ({ id: l.chave, nome: l.nome, valor: l.total, texto: quantidade(l.total, l.unit), detalhe: `${l.produtores} ${l.produtores === 1 ? 'cooperado' : 'cooperados'}` }))} /></section>)}</CardContent>
            </Card>
          </div>
          <Card>
            <CardHeader><CardTitle className="text-lg">Maiores produtores</CardTitle><CardDescription>Os 10 maiores pelo valor estimado: volume previsto × preço de referência.</CardDescription></CardHeader>
            <CardContent>
              <Table><TableHeader><TableRow><TableHead>Cooperado</TableHead><TableHead>Principal produto</TableHead><TableHead className="text-right">Volume</TableHead><TableHead className="text-right">Valor estimado</TableHead></TableRow></TableHeader>
                <TableBody>{r.maiores.slice(0, 10).map((c) => <TableRow key={c.id}><TableCell><Link className="font-medium hover:underline" to={`/members?busca=${encodeURIComponent(c.nome)}`}>{c.nome}</Link>{c.matricula && <span className="block text-xs text-muted-foreground">matrícula {c.matricula}</span>}</TableCell><TableCell>{c.principal}</TableCell><TableCell className="text-right">{lista(c.volumes)}</TableCell><TableCell className="text-right">{brl(c.valor)}{c.semPreco && <span className="block text-xs text-muted-foreground">há produto sem preço</span>}</TableCell></TableRow>)}</TableBody></Table>
            </CardContent>
          </Card>
        </>}
      </>}
    </div>
  );
}
