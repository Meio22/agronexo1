import { useMemo, useState } from 'react';
import { CalendarCheck, Pencil } from 'lucide-react';
import { CartesianGrid, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { StatusPill } from '@/components/ui/StatusPill';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { porcento, real, type DadosMapa } from '@/hooks/useMapaOportunidades';
import { melhoresPeriodos, mesesDoAno, mesmaUnidade, serieMensal, ultimosMeses, variacao } from '@/lib/mercado';
import { todaySaoPaulo } from '@/lib/contractInForce';
import PrecosMensaisDialog from './PrecosMensaisDialog';

const ABREV = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
export const rotuloMes = (m: string) => `${ABREV[Number(m.slice(5, 7)) - 1]}/${m.slice(2, 4)}`;
const SERIES = [
  { k: 'cooperativa', nome: 'Preço da cooperativa', cor: 'hsl(var(--chart))', traco: undefined },
  { k: 'mercado', nome: 'Média do mercado no território', cor: '#d97a06', traco: undefined },
  { k: 'referencia', nome: 'Referência externa', cor: 'hsl(var(--muted-foreground))', traco: '5 4' },
] as const;

export default function HistoricoTab({ dados, organizationId, produto, onProduto, onMudou }: { dados: DadosMapa; organizationId: string; produto: string; onProduto: (id: string) => void; onMudou: () => void }) {
  const hoje = todaySaoPaulo(), ano = Number(hoje.slice(0, 4));
  const [periodo, setPeriodo] = useState('12'), [tipo, setTipo] = useState<'varejo' | 'atacado'>('varejo'), [cat, setCat] = useState('todas'), [editar, setEditar] = useState(false);
  // Sem escolha, abre no produto que já tem mais preços
  const padrao = useMemo(() => [...dados.produtos].sort((a, b) => dados.precos.filter((p) => p.product_id === b.id).length - dados.precos.filter((p) => p.product_id === a.id).length)[0], [dados]);
  const p = dados.produtos.find((x) => x.id === produto) ?? padrao;
  const meses = useMemo(() => (periodo === '12' ? ultimosMeses(hoje) : mesesDoAno(Number(periodo))), [periodo, hoje]);
  const categorias = useMemo(() => [...new Set(dados.precos.filter((x) => x.tipo !== 'referencia').map((x) => x.categoria!))].sort(), [dados.precos]);
  const serie = useMemo(() => (!p ? [] : serieMensal(meses,
    dados.precos.filter((x) => x.product_id === p.id && x.dentro && mesmaUnidade(x.unidade_produto, p.unit) && (x.tipo === 'referencia' || cat === 'todas' || x.categoria === cat)),
    dados.mensais.filter((x) => x.product_id === p.id && mesmaUnidade(x.unidade, p.unit)), tipo, hoje.slice(0, 7))), [p, meses, dados, cat, tipo, hoje]);
  const per = useMemo(() => melhoresPeriodos(serie), [serie]);
  if (!p) return <p className="rounded-[10px] border bg-card p-8 text-center text-muted-foreground">Nenhum produto ativo. Cadastre os produtos em Vendas, na aba Produtos.</p>;
  const usadas = SERIES.filter((s) => serie.some((x) => x[s.k] != null)), bons = new Set(per.melhores.map((m) => m.mes));

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 items-end gap-3 md:flex md:flex-wrap">
        <div><Label htmlFor="hi-produto">Produto</Label><Select value={p.id} onValueChange={onProduto}><SelectTrigger id="hi-produto" className="md:w-48"><SelectValue /></SelectTrigger><SelectContent>{dados.produtos.map((x) => <SelectItem key={x.id} value={x.id}>{x.name}</SelectItem>)}</SelectContent></Select></div>
        <div><Label htmlFor="hi-tipo">Preço de mercado</Label><Select value={tipo} onValueChange={(t) => setTipo(t as 'varejo')}><SelectTrigger id="hi-tipo" className="md:w-36"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="varejo">Varejo</SelectItem><SelectItem value="atacado">Atacado</SelectItem></SelectContent></Select></div>
        <div><Label htmlFor="hi-cat">Categoria</Label><Select value={cat} onValueChange={setCat}><SelectTrigger id="hi-cat" className="md:w-48"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="todas">Todas</SelectItem>{categorias.map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}</SelectContent></Select></div>
        <div><Label htmlFor="hi-per">Período</Label><Select value={periodo} onValueChange={setPeriodo}><SelectTrigger id="hi-per" className="md:w-44"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="12">Últimos 12 meses</SelectItem>{[ano, ano - 1, ano - 2].map((a) => <SelectItem key={a} value={String(a)}>{a}</SelectItem>)}</SelectContent></Select></div>
        <Button variant="outline" className="col-span-2 md:ml-auto" onClick={() => setEditar(true)}><Pencil />Preencher meses</Button>
      </div>

      <Card><CardContent className="flex flex-wrap items-start gap-3 p-4">
        <CalendarCheck className="mt-0.5 h-5 w-5 shrink-0 text-primary" aria-hidden />
        <div className="min-w-0 flex-1 basis-60 space-y-2">
          <h3 className="flex flex-wrap items-center gap-2 font-bold">Melhores períodos de venda
            {per.situacao === 'insuficiente' ? <StatusPill tone="neutral">Dados insuficientes</StatusPill> : per.base === 'referencia' ? <StatusPill tone="warn">Referência externa</StatusPill> : <StatusPill tone="ok">Preços levantados</StatusPill>}</h3>
          <p className="max-w-[70ch] text-sm">{per.texto}</p>
          {per.situacao === 'insuficiente' && <p className="text-sm text-muted-foreground">Registre preços todo mês ou preencha os meses passados com uma referência de fonte conhecida.</p>}
          {!!per.melhores.length && <ul className="flex flex-wrap gap-2">{per.melhores.map((m) => <li key={m.mes} className="rounded-lg border px-3 py-2 text-sm"><b>{rotuloMes(m.mes)}</b> <span className="tabular-nums">{real(m.preco)}</span><span className="block text-xs text-muted-foreground">{porcento(m.acimaDaMedia)} sobre a média{m.diferencial != null && `; ${porcento(m.diferencial)} sobre o preço da cooperativa`}</span></li>)}</ul>}
          {per.situacao === 'ok' && <p className="text-xs text-muted-foreground">Leitura de um único período. Um segundo ano de preços confirma se isso se repete.</p>}
        </div>
      </CardContent></Card>

      <Card>
        <CardHeader><CardTitle className="text-lg">{p.name} ao longo do ano</CardTitle><CardDescription>Preço médio por {p.unit}, mês a mês</CardDescription></CardHeader>
        <CardContent className="space-y-4">
          {!usadas.length ? <p className="py-8 text-center text-muted-foreground">Nenhum preço neste período.</p> : <>
            <ul className="flex flex-wrap gap-x-5 gap-y-1 text-sm">{usadas.map((s) => <li key={s.k} className="flex items-center gap-2"><svg width="22" height="8" aria-hidden><line x1="0" x2="22" y1="4" y2="4" stroke={s.cor} strokeWidth="2.5" strokeDasharray={s.traco} /></svg>{s.nome}</li>)}{!!bons.size && <li className="flex items-center gap-2"><span className="h-3 w-4 rounded-sm bg-warning-soft ring-1 ring-warning/50" aria-hidden />Melhores meses</li>}</ul>
            <div className="h-72" aria-hidden>
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={serie.map((s) => ({ ...s, rotulo: rotuloMes(s.mes) }))} margin={{ left: 0, right: 12, top: 8 }}>
                  {[...bons].map((m) => <ReferenceLine key={m} x={rotuloMes(m)} stroke="hsl(var(--warning))" strokeOpacity={0.22} strokeWidth={window.innerWidth < 768 ? 12 : 28} />)}
                  <CartesianGrid vertical={false} stroke="hsl(var(--border))" />
                  <XAxis dataKey="rotulo" tickLine={false} axisLine={false} tick={{ fontSize: 12, fill: 'hsl(var(--muted-foreground))' }} minTickGap={8} padding={{ left: 14, right: 14 }} />
                  <YAxis width={64} tickLine={false} axisLine={false} domain={[0, 'auto']} tickFormatter={(v: number) => real(v)} tick={{ fontSize: 12, fill: 'hsl(var(--muted-foreground))' }} />
                  <Tooltip formatter={(v: number, n: string) => [real(v), n]} contentStyle={{ background: 'hsl(var(--popover))', color: 'hsl(var(--popover-foreground))', border: '1px solid hsl(var(--border))', borderRadius: 8 }} itemStyle={{ color: 'hsl(var(--popover-foreground))' }} />
                  {usadas.map((s) => <Line key={s.k} dataKey={s.k} name={s.nome} stroke={s.cor} strokeWidth={2} strokeDasharray={s.traco} dot={{ r: 4, fill: s.cor, strokeWidth: 0 }} activeDot={{ r: 6 }} isAnimationActive={false} />)}
                </LineChart>
              </ResponsiveContainer>
            </div>
          </>}
          <Table>
            <TableHeader><TableRow><TableHead>Mês</TableHead><TableHead className="text-right">Cooperativa</TableHead><TableHead className="text-right">Mercado</TableHead><TableHead className="text-right">Mercado sobre cooperativa</TableHead><TableHead className="text-right">Referência externa</TableHead></TableRow></TableHeader>
            <TableBody>{serie.map((s) => { const d = variacao(s.mercado, s.cooperativa), v = (n: number | null) => (n == null ? '—' : real(n)); return (
              <TableRow key={s.mes}><TableCell className="whitespace-nowrap">{rotuloMes(s.mes)} {bons.has(s.mes) && <StatusPill tone="warn">Melhor mês</StatusPill>}</TableCell><TableCell className="text-right tabular-nums">{v(s.cooperativa)}</TableCell><TableCell className="text-right tabular-nums">{v(s.mercado)}{!!s.locais && <span className="block text-xs text-muted-foreground">{s.locais} {s.locais === 1 ? 'local' : 'locais'}</span>}</TableCell><TableCell className="text-right tabular-nums">{d == null ? '—' : porcento(d)}</TableCell><TableCell className="text-right tabular-nums">{v(s.referencia)}</TableCell></TableRow>); })}</TableBody>
          </Table>
        </CardContent>
      </Card>
      {editar && <PrecosMensaisDialog dados={dados} produto={p} meses={meses} organizationId={organizationId} onFechar={() => setEditar(false)} onSalvo={onMudou} />}
    </div>
  );
}
