import { useMemo, useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useNFeDocuments } from '@/hooks/useNFeDocuments';
import { formatCurrency } from '@/lib/utils';
import { FileCheck, Clock, Receipt, TrendingUp } from 'lucide-react';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid } from 'recharts';

const MESES = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];
const TIPOS: Record<string, string> = { nfe: 'NF-e', nfce: 'NFC-e', nfse: 'NFS-e' };

function dataDoc(d: any): { ano: number; mes: number; iso: string } {
  const raw = d.data_emissao || d.created_at;
  const dt = new Date(raw);
  const s = dt.toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' }); // YYYY-MM-DD
  return { ano: Number(s.slice(0, 4)), mes: Number(s.slice(5, 7)), iso: s };
}

export function NFeDashboard() {
  const { documents } = useNFeDocuments();
  const anoAtual = Number(new Date().toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' }).slice(0, 4));
  const [ano, setAno] = useState(String(anoAtual));
  const [mes, setMes] = useState('all');

  const anos = useMemo(() => {
    const set = new Set<number>([anoAtual]);
    documents.forEach((d: any) => set.add(dataDoc(d).ano));
    return [...set].sort((a, b) => b - a);
  }, [documents, anoAtual]);

  const doAno = documents.filter((d: any) => dataDoc(d).ano === Number(ano));
  const noPeriodo = doAno.filter((d: any) => mes === 'all' || dataDoc(d).mes === Number(mes));
  const validas = noPeriodo.filter((d) => d.status === 'autorizada');
  const total = validas.reduce((s, d) => s + (Number(d.total_value) || 0), 0);
  const pendentes = noPeriodo.filter((d) => ['enviada', 'processando'].includes(d.status)).length;
  const rejeitadas = noPeriodo.filter((d) => d.status === 'rejeitada').length;
  const canceladas = noPeriodo.filter((d) => d.status === 'cancelada').length;

  const porMes = MESES.map((nome, i) => ({
    nome,
    valor: doAno
      .filter((d: any) => d.status === 'autorizada' && dataDoc(d).mes === i + 1)
      .reduce((s, d) => s + (Number(d.total_value) || 0), 0),
  }));

  const porTipo = Object.entries(TIPOS).map(([k, label]) => {
    const ds = validas.filter((d: any) => (d.tipo_documento_fiscal || 'nfe') === k);
    return { label, qtd: ds.length, valor: ds.reduce((s, d) => s + (Number(d.total_value) || 0), 0) };
  });

  const topDest = Object.values(
    validas.reduce((acc: Record<string, { nome: string; valor: number; qtd: number }>, d: any) => {
      const nome = d.destinatario?.nome || 'Sem destinatário';
      acc[nome] = acc[nome] || { nome, valor: 0, qtd: 0 };
      acc[nome].valor += Number(d.total_value) || 0;
      acc[nome].qtd += 1;
      return acc;
    }, {}),
  ).sort((a, b) => b.valor - a.valor).slice(0, 5);

  const ultimas = [...validas].sort((a: any, b: any) => dataDoc(b).iso.localeCompare(dataDoc(a).iso)).slice(0, 5);

  const stats = [
    { label: 'Valor das notas válidas', value: formatCurrency(total), icon: TrendingUp },
    { label: 'Notas válidas', value: validas.length, icon: FileCheck },
    { label: 'Valor médio por nota', value: formatCurrency(validas.length ? total / validas.length : 0), icon: Receipt },
    { label: 'Em processamento', value: pendentes, icon: Clock, sub: 'Não entra no total' },
  ];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        <Select value={ano} onValueChange={setAno}>
          <SelectTrigger className="w-32"><SelectValue /></SelectTrigger>
          <SelectContent>{anos.map((a) => <SelectItem key={a} value={String(a)}>{a}</SelectItem>)}</SelectContent>
        </Select>
        <Select value={mes} onValueChange={setMes}>
          <SelectTrigger className="w-40"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Todos os meses</SelectItem>
            {MESES.map((m, i) => <SelectItem key={m} value={String(i + 1)}>{m}</SelectItem>)}
          </SelectContent>
        </Select>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {stats.map((s) => {
          const Icon = s.icon;
          return (
            <Card key={s.label}>
              <CardHeader className="pb-2">
                <CardDescription className="flex items-center gap-2"><Icon className="h-4 w-4" />{s.label}</CardDescription>
                <CardTitle className="text-2xl">{s.value}</CardTitle>
              </CardHeader>
              {s.sub && <CardContent><p className="text-sm text-muted-foreground">{s.sub}</p></CardContent>}
            </Card>
          );
        })}
      </div>

      <Card>
        <CardHeader><CardTitle className="text-base">Valor das notas válidas por mês ({ano})</CardTitle></CardHeader>
        <CardContent className="h-64">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={porMes}>
              <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
              <XAxis dataKey="nome" stroke="hsl(var(--muted-foreground))" fontSize={12} />
              <YAxis stroke="hsl(var(--muted-foreground))" fontSize={12} tickFormatter={(v) => `${Math.round(v / 1000)}k`} />
              <Tooltip formatter={(v: number) => formatCurrency(v)} />
              <Bar dataKey="valor" name="Valor" fill="hsl(var(--primary))" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </CardContent>
      </Card>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <Card>
          <CardHeader><CardTitle className="text-base">Por tipo</CardTitle></CardHeader>
          <CardContent className="space-y-2">
            {porTipo.map((t) => (
              <div key={t.label} className="flex justify-between text-sm">
                <span>{t.label} <span className="text-muted-foreground">({t.qtd})</span></span>
                <span className="font-medium">{formatCurrency(t.valor)}</span>
              </div>
            ))}
          </CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle className="text-base">Principais destinatários</CardTitle></CardHeader>
          <CardContent className="space-y-2">
            {topDest.length === 0 && <p className="text-sm text-muted-foreground">Nenhuma nota válida no período.</p>}
            {topDest.map((t) => (
              <div key={t.nome} className="flex justify-between gap-2 text-sm">
                <span className="truncate">{t.nome} <span className="text-muted-foreground">({t.qtd})</span></span>
                <span className="font-medium whitespace-nowrap">{formatCurrency(t.valor)}</span>
              </div>
            ))}
          </CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle className="text-base">Últimas notas válidas</CardTitle></CardHeader>
          <CardContent className="space-y-2">
            {ultimas.length === 0 && <p className="text-sm text-muted-foreground">Nenhuma nota válida no período.</p>}
            {ultimas.map((d: any) => (
              <div key={d.id} className="flex justify-between gap-2 text-sm">
                <span className="truncate">
                  Nº {d.numero ?? '—'} · {d.destinatario?.nome || '—'}
                  <span className="block text-xs text-muted-foreground">{dataDoc(d).iso.split('-').reverse().join('/')}</span>
                </span>
                <span className="font-medium whitespace-nowrap">{formatCurrency(Number(d.total_value) || 0)}</span>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>

      {(rejeitadas > 0 || canceladas > 0) && (
        <p className="text-xs text-muted-foreground">
          {rejeitadas} rejeitada(s), {canceladas} cancelada(s) no período — ocultas do painel.
        </p>
      )}
    </div>
  );
}
