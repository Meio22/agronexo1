import { useCallback, useEffect, useMemo, useState } from 'react';
import MemberAppLayout from '@/components/app/MemberAppLayout';
import { useMemberAppApi } from '@/hooks/useMemberAppApi';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { ArrowDownCircle, ArrowUpCircle, ChevronLeft, ChevronRight, Pencil, Trash2, CalendarRange } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { formatCurrencyBR, formatDateBR, getCurrentDateStringBR } from '@/utils/dateUtils';

type Kind = 'inflow' | 'outflow';

interface Entry {
  id: string;
  kind: Kind;
  amount: number;
  entry_date: string;
  category?: string | null;
  description?: string | null;
  product_type?: string | null;
}

const NO_PRODUCT = '__none__';

const INFLOW_CATEGORIES = ['Venda de Produção', 'Subsídio/Benefício', 'Outras Receitas'];
const OUTFLOW_CATEGORIES = ['Insumos', 'Mão de Obra', 'Manutenção', 'Transporte', 'Impostos', 'Outras Despesas'];

const MONTHS = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];

function monthRange(year: number, month: number) {
  const pad = (n: number) => String(n).padStart(2, '0');
  const last = new Date(year, month + 1, 0).getDate();
  return { from: `${year}-${pad(month + 1)}-01`, to: `${year}-${pad(month + 1)}-${pad(last)}` };
}

export default function AppFluxoCaixa() {
  const { call } = useMemberAppApi();
  const { toast } = useToast();

  const today = getCurrentDateStringBR('yyyy-MM-dd');
  const [year, setYear] = useState(() => Number(today.slice(0, 4)));
  const [month, setMonth] = useState(() => Number(today.slice(5, 7)) - 1);
  const [custom, setCustom] = useState(false);
  const [customFrom, setCustomFrom] = useState(today);
  const [customTo, setCustomTo] = useState(today);

  const range = useMemo(
    () => (custom ? { from: customFrom, to: customTo } : monthRange(year, month)),
    [custom, customFrom, customTo, year, month],
  );

  const [entries, setEntries] = useState<Entry[]>([]);
  const [products, setProducts] = useState<string[]>([]);
  const [summary, setSummary] = useState({ inflow: 0, outflow: 0, balance: 0 });
  const [loading, setLoading] = useState(true);

  const [open, setOpen] = useState(false);
  const [kind, setKind] = useState<Kind>('inflow');
  const [editing, setEditing] = useState<Entry | null>(null);
  const [amount, setAmount] = useState('');
  const [date, setDate] = useState(today);
  const [category, setCategory] = useState('');
  const [description, setDescription] = useState('');
  const [productType, setProductType] = useState<string>(NO_PRODUCT);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await call('cashflow', { query: { from: range.from, to: range.to } });
      setEntries(res.entries || []);
      setProducts(res.products || []);
      setSummary(res.summary || { inflow: 0, outflow: 0, balance: 0 });
    } catch (e: any) {
      toast({ title: 'Erro ao carregar', description: e.message, variant: 'destructive' });
    } finally {
      setLoading(false);
    }
  }, [call, range.from, range.to, toast]);

  useEffect(() => { load(); }, [load]);

  const openNew = (k: Kind) => {
    setKind(k);
    setEditing(null);
    setAmount('');
    setDate(today);
    setCategory('');
    setDescription('');
    setProductType(NO_PRODUCT);
    setOpen(true);
  };

  const openEdit = (e: Entry) => {
    setKind(e.kind);
    setEditing(e);
    setAmount(String(e.amount));
    setDate(e.entry_date);
    setCategory(e.category || '');
    setDescription(e.description || '');
    setProductType(e.product_type || NO_PRODUCT);
    setOpen(true);
  };

  const save = async () => {
    const value = Number(String(amount).replace(',', '.'));
    if (!value || value <= 0) {
      toast({ title: 'Informe um valor válido', variant: 'destructive' });
      return;
    }
    setSaving(true);
    try {
      const payload = {
        kind,
        amount: value,
        entry_date: date,
        category,
        description,
        product_type: productType === NO_PRODUCT ? null : productType,
      };
      if (editing) await call('cashflow', { method: 'PATCH', body: { id: editing.id, ...payload } });
      else await call('cashflow', { method: 'POST', body: payload });
      setOpen(false);
      toast({ title: editing ? 'Lançamento atualizado' : 'Lançamento registrado' });
      load();
    } catch (e: any) {
      toast({ title: 'Erro ao salvar', description: e.message, variant: 'destructive' });
    } finally {
      setSaving(false);
    }
  };

  const remove = async (e: Entry) => {
    if (!confirm('Excluir este lançamento?')) return;
    try {
      await call('cashflow', { method: 'DELETE', query: { id: e.id } });
      toast({ title: 'Lançamento excluído' });
      load();
    } catch (err: any) {
      toast({ title: 'Erro ao excluir', description: err.message, variant: 'destructive' });
    }
  };

  const shiftMonth = (delta: number) => {
    const d = new Date(year, month + delta, 1);
    setYear(d.getFullYear());
    setMonth(d.getMonth());
  };

  const categories = kind === 'inflow' ? INFLOW_CATEGORIES : OUTFLOW_CATEGORIES;
  const positive = summary.balance >= 0;

  const byProduct = useMemo(() => {
    const map = new Map<string, { inflow: number; outflow: number }>();
    for (const e of entries) {
      const p = (e.product_type || '').trim();
      if (!p) continue;
      const cur = map.get(p) || { inflow: 0, outflow: 0 };
      if (e.kind === 'inflow') cur.inflow += Number(e.amount || 0);
      else cur.outflow += Number(e.amount || 0);
      map.set(p, cur);
    }
    return Array.from(map.entries())
      .map(([product, v]) => ({ product, ...v, balance: v.inflow - v.outflow }))
      .sort((a, b) => b.balance - a.balance);
  }, [entries]);

  return (
    <MemberAppLayout title="Meu Fluxo de Caixa">
      {/* Período */}
      <div className="mb-4">
        {!custom ? (
          <div className="flex items-center justify-between bg-card border rounded-xl p-2">
            <Button variant="ghost" size="icon" onClick={() => shiftMonth(-1)} aria-label="Mês anterior">
              <ChevronLeft className="h-5 w-5" />
            </Button>
            <div className="text-center">
              <div className="font-semibold">{MONTHS[month]} {year}</div>
              <button className="text-xs text-muted-foreground underline" onClick={() => setCustom(true)}>
                escolher outro período
              </button>
            </div>
            <Button variant="ghost" size="icon" onClick={() => shiftMonth(1)} aria-label="Próximo mês">
              <ChevronRight className="h-5 w-5" />
            </Button>
          </div>
        ) : (
          <div className="bg-card border rounded-xl p-3 space-y-2">
            <div className="flex items-center gap-2 text-sm font-medium">
              <CalendarRange className="h-4 w-4" /> Período personalizado
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <Label className="text-xs">De</Label>
                <Input type="date" value={customFrom} onChange={(e) => setCustomFrom(e.target.value)} />
              </div>
              <div>
                <Label className="text-xs">Até</Label>
                <Input type="date" value={customTo} onChange={(e) => setCustomTo(e.target.value)} />
              </div>
            </div>
            <button className="text-xs text-muted-foreground underline" onClick={() => setCustom(false)}>
              voltar para visão mensal
            </button>
          </div>
        )}
      </div>

      {/* Resumo */}
      <div className="grid grid-cols-2 gap-3 mb-3">
        <Card>
          <CardContent className="p-4">
            <div className="text-xs text-muted-foreground mb-1">Entrou</div>
            <div className="text-lg font-bold text-emerald-600">{formatCurrencyBR(summary.inflow)}</div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <div className="text-xs text-muted-foreground mb-1">Saiu</div>
            <div className="text-lg font-bold text-destructive">{formatCurrencyBR(summary.outflow)}</div>
          </CardContent>
        </Card>
      </div>
      <Card className="mb-4">
        <CardContent className="p-4">
          <div className="text-xs text-muted-foreground mb-1">{positive ? 'Lucro no período' : 'Prejuízo no período'}</div>
          <div className={`text-2xl font-bold ${positive ? 'text-emerald-600' : 'text-destructive'}`}>
            {formatCurrencyBR(summary.balance)}
          </div>
        </CardContent>
      </Card>

      {/* Resumo por produto */}
      {byProduct.length > 0 && (
        <Card className="mb-4">
          <CardContent className="p-4">
            <div className="text-sm font-semibold mb-2">Resultado por produto</div>
            <div className="space-y-2">
              {byProduct.map((p) => (
                <div key={p.product} className="flex items-center justify-between gap-2 text-sm">
                  <span className="truncate font-medium">{p.product}</span>
                  <span className="text-xs text-muted-foreground whitespace-nowrap">
                    +{formatCurrencyBR(p.inflow)} / −{formatCurrencyBR(p.outflow)}
                  </span>
                  <span className={`font-bold whitespace-nowrap ${p.balance >= 0 ? 'text-emerald-600' : 'text-destructive'}`}>
                    {formatCurrencyBR(p.balance)}
                  </span>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Ações */}
      <div className="grid grid-cols-2 gap-3 mb-5">
        <Button className="h-14 text-base bg-emerald-600 hover:bg-emerald-700 text-white" onClick={() => openNew('inflow')}>
          <ArrowUpCircle className="mr-2 h-5 w-5" /> Entrada
        </Button>
        <Button className="h-14 text-base" variant="destructive" onClick={() => openNew('outflow')}>
          <ArrowDownCircle className="mr-2 h-5 w-5" /> Saída
        </Button>
      </div>

      {/* Lista */}
      <div className="text-sm font-semibold mb-2 text-muted-foreground">Lançamentos</div>
      {loading ? (
        <div className="text-sm text-muted-foreground">Carregando...</div>
      ) : entries.length === 0 ? (
        <div className="text-sm text-muted-foreground bg-card border rounded-xl p-6 text-center">
          Nenhum lançamento neste período. Use os botões acima para registrar.
        </div>
      ) : (
        <div className="space-y-2 pb-4">
          {entries.map((e) => (
            <div key={e.id} className="flex items-center gap-3 bg-card border rounded-xl p-3">
              {e.kind === 'inflow' ? (
                <ArrowUpCircle className="h-6 w-6 text-emerald-600 flex-shrink-0" />
              ) : (
                <ArrowDownCircle className="h-6 w-6 text-destructive flex-shrink-0" />
              )}
              <div className="min-w-0 flex-1">
                <div className="font-medium text-sm truncate">{e.category || (e.kind === 'inflow' ? 'Receita' : 'Despesa')}</div>
                {e.product_type && (
                  <span className="inline-block mt-0.5 text-[10px] px-1.5 py-0.5 rounded bg-muted text-muted-foreground max-w-full truncate">
                    {e.product_type}
                  </span>
                )}
                <div className="text-xs text-muted-foreground truncate">
                  {formatDateBR(e.entry_date)}{e.description ? ` · ${e.description}` : ''}
                </div>
              </div>
              <div className={`text-sm font-bold ${e.kind === 'inflow' ? 'text-emerald-600' : 'text-destructive'}`}>
                {e.kind === 'inflow' ? '+' : '−'} {formatCurrencyBR(Number(e.amount))}
              </div>
              <div className="flex gap-1">
                <Button variant="ghost" size="icon" onClick={() => openEdit(e)} aria-label="Editar">
                  <Pencil className="h-4 w-4" />
                </Button>
                <Button variant="ghost" size="icon" onClick={() => remove(e)} aria-label="Excluir">
                  <Trash2 className="h-4 w-4" />
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>
              {editing ? 'Editar' : 'Nova'} {kind === 'inflow' ? 'entrada' : 'saída'}
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <div>
              <Label>Valor (R$)</Label>
              <Input
                type="number"
                inputMode="decimal"
                step="0.01"
                className="text-lg"
                value={amount}
                onChange={(ev) => setAmount(ev.target.value)}
                placeholder="0,00"
              />
            </div>
            <div>
              <Label>Data</Label>
              <Input type="date" value={date} onChange={(ev) => setDate(ev.target.value)} />
            </div>
            <div>
              <Label>Categoria</Label>
              <Select value={category} onValueChange={setCategory}>
                <SelectTrigger><SelectValue placeholder="Selecione" /></SelectTrigger>
                <SelectContent>
                  {categories.map((c) => (
                    <SelectItem key={c} value={c}>{c}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>Produto (opcional)</Label>
              <Select value={productType} onValueChange={setProductType} disabled={products.length === 0}>
                <SelectTrigger>
                  <SelectValue placeholder={products.length ? 'Nenhum' : 'Cadastre no Planejamento de Produção'} />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={NO_PRODUCT}>Nenhum</SelectItem>
                  {products.map((p) => (
                    <SelectItem key={p} value={p}>{p}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {products.length === 0 && (
                <p className="text-xs text-muted-foreground mt-1">Cadastre produtos no Planejamento de Produção.</p>
              )}
            </div>
            <div>
              <Label>Observação (opcional)</Label>
              <Textarea rows={2} value={description} onChange={(ev) => setDescription(ev.target.value)} />
            </div>
            <Button className="w-full h-12 text-base" onClick={save} disabled={saving}>
              {saving ? 'Salvando...' : 'Salvar'}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </MemberAppLayout>
  );
}
