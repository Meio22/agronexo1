import React, { useEffect, useMemo, useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { KpiCard } from '@/components/ui/KpiCard';
import { ImportDialog } from '@/components/import/ImportDialog';
import { ChevronDown, ChevronLeft, ChevronRight, ChevronUp, FileSpreadsheet, Plus, Upload } from 'lucide-react';
import { toast } from 'sonner';
import { useOrganization } from '@/contexts/OrganizationContext';
import { useProductionPlanning } from '@/hooks/useProductionPlanning';
import { cn } from '@/lib/utils';
import {
  MONTHS, PLAN_COLUMNS, buildLines, cellKey, changedCells, draftQuantity, groupLines, lineKey, reviewPlan,
  type Draft, type NewLine, type PlanGroup, type PlanLine,
} from '@/lib/productionPlan';
import { downloadSheet, readSheet } from '@/lib/spreadsheet';
import { normalizeProductName as norm, normalizeUnit } from '@/utils/productKey';
import { exportToXLSX } from '@/utils/xlsxExport';

const fmt = (n: number) => (n === 0 ? '—' : n.toLocaleString('pt-BR', { maximumFractionDigits: 2 }));
const inputText = (n: number) => (n === 0 ? '' : String(n).replace('.', ','));
const LEAVE = 'Há alterações na previsão que ainda não foram gravadas. Sair e descartar?';
const field = 'h-10 w-full rounded-md border border-input bg-background px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring';

export default function ProductionPlanning() {
  const [year, setYear] = useState(new Date().getFullYear());
  const [search, setSearch] = useState('');
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const [draft, setDraft] = useState<Draft>({});
  const [added, setAdded] = useState<NewLine[]>([]);
  const [saving, setSaving] = useState(false);
  const [addOpen, setAddOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [newMember, setNewMember] = useState('');
  const [newProduct, setNewProduct] = useState('');
  const { data, failed, refetch, save, organizationId } = useProductionPlanning(year);
  const canEdit = useOrganization().isOrgAdmin();

  const discard = () => { setDraft({}); setAdded([]); };
  useEffect(discard, [organizationId]);

  const members = useMemo(() => new Map((data?.members ?? []).map((m) => [m.id, m])), [data]);
  const saved = useMemo(() => buildLines(data?.rows ?? [], [], {}, members), [data, members]);
  const savedByKey = useMemo(() => new Map(saved.map((l) => [l.key, l])), [saved]);
  const lines = useMemo(() => buildLines(data?.rows ?? [], added, draft, members), [data, added, draft, members]);
  const cells = changedCells(lines, draft);
  const invalid = Object.values(draft).filter((t) => draftQuantity(t) === null).length;
  const dirty = cells.length > 0;

  // Avisa antes de perder o rascunho ao fechar a aba ou clicar em outro item do menu
  useEffect(() => {
    if (!dirty) return;
    const unload = (e: BeforeUnloadEvent) => e.preventDefault();
    const click = (e: MouseEvent) => {
      if ((e.target as Element).closest?.('a[href]') && !window.confirm(LEAVE)) { e.preventDefault(); e.stopPropagation(); }
    };
    window.addEventListener('beforeunload', unload);
    document.addEventListener('click', click, true);
    return () => { window.removeEventListener('beforeunload', unload); document.removeEventListener('click', click, true); };
  }, [dirty]);

  const changeYear = (y: number) => {
    if (dirty && !window.confirm(LEAVE)) return;
    discard();
    setYear(y);
  };

  const edit = (line: PlanLine, month: number, text: string) => {
    const key = cellKey(line.key, month);
    const before = savedByKey.get(line.key)?.months[month - 1] ?? 0;
    setDraft((d) => {
      const { [key]: _old, ...rest } = d;
      return draftQuantity(text) === before ? rest : { ...rest, [key]: text };
    });
  };

  const saveDraft = async () => {
    setSaving(true);
    try {
      await save(cells);
      await refetch();
      discard();
      toast.success(`${cells.length} ${cells.length === 1 ? 'mês gravado' : 'meses gravados'} na previsão de ${year}.`, { position: 'top-center' });
    } catch (e) {
      toast.error(`Não foi possível gravar. ${(e as Error).message}`, { position: 'top-center' });
    }
    setSaving(false);
  };

  const productOptions = data?.products ?? [];
  const addLine = () => {
    const product = productOptions[Number(newProduct)];
    if (!newMember || !newProduct || !product) return;
    const same = lines.find((l) => l.member_id === newMember && norm(l.product_type) === norm(product.name));
    if (same) toast.info(`${same.product_type} já está na previsão deste cooperado, em ${same.unit}.`);
    else setAdded((a) => [...a, { member_id: newMember, product_type: product.name, unit: product.unit }]);
    setExpanded((s) => new Set([...s, `member:${newMember}`, `product:${norm(product.name)}|${normalizeUnit(same?.unit ?? product.unit)}`]));
    setSearch('');
    setNewProduct('');
    setAddOpen(false);
  };

  const q = norm(search);
  const visible = q ? lines.filter((l) => norm(l.member_name).includes(q) || norm(l.product_type).includes(q)) : lines;

  const planned = saved.filter((l) => l.total > 0);
  const volumes = groupVolumes(planned);

  const exportXlsx = () => exportToXLSX({
    title: `Planejamento ${year}`,
    filename: `planejamento-producao-${year}`,
    columns: [
      { header: 'Ano', dataKey: 'ano', type: 'number' },
      { header: 'Matrícula', dataKey: 'registration' },
      { header: 'Cooperado', dataKey: 'member_name' },
      { header: 'Produto', dataKey: 'product_type' },
      { header: 'Unidade', dataKey: 'unit' },
      ...MONTHS.map((m, i) => ({ header: m, dataKey: `months.${i}`, type: 'number' as const })),
      { header: 'Total', dataKey: 'total', type: 'number' },
    ],
    data: groupLines(saved, 'product').flatMap((g) => [
      ...g.lines.map((l) => ({ ...l, ano: year })),
      { ano: year, registration: '', member_name: 'TOTAL', product_type: g.title, unit: g.unit, months: g.months, total: g.total },
    ]),
  });

  const template = () => downloadSheet(`modelo-previsao-${year}.xlsx`, [
    ['Ano', 'Matrícula', 'Cooperado', 'Produto', 'Unidade', ...MONTHS],
    ...(data?.members ?? []).filter((m) => m.status === 'active').map((m) => [year, m.registration_number === null ? null : Number(m.registration_number), m.name]),
  ]);

  const toggle = (key: string) => setExpanded((prev) => {
    const next = new Set(prev);
    if (!next.delete(key)) next.add(key);
    return next;
  });

  const renderGrid = (by: 'member' | 'product') => {
    if (failed) return <div role="alert" className="flex items-center gap-3 text-sm">Não foi possível carregar a previsão. <Button variant="outline" size="sm" onClick={refetch}>Tentar de novo</Button></div>;
    if (!data) return <p className="text-sm text-muted-foreground">Carregando...</p>;
    const groups: PlanGroup[] = groupLines(visible, by);
    if (!groups.length) return <p className="py-8 text-center text-sm text-muted-foreground">{q ? 'Nada encontrado com esta busca.' : `Nenhuma previsão para ${year}.`}</p>;
    return (
      <Table className="[&_td]:px-1.5 [&_td]:py-2 [&_th]:px-1.5">
        <TableHeader>
          <TableRow>
            <TableHead className="min-w-52">{by === 'member' ? 'Cooperado / Produto' : 'Produto / Cooperado'}</TableHead>
            <TableHead>Unid.</TableHead>
            {MONTHS.map((m) => <TableHead key={m} className="min-w-16 text-right">{m}</TableHead>)}
            <TableHead className="text-right font-bold">Total</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {groups.map((g) => {
            const id = `${by}:${g.key}`;
            const open = expanded.has(id);
            return (
              <React.Fragment key={g.key}>
                <TableRow>
                  <TableCell className="font-medium">
                    <button type="button" aria-expanded={open} onClick={() => toggle(id)} className="flex items-center gap-2 text-left">
                      {open ? <ChevronUp className="h-4 w-4 shrink-0" /> : <ChevronDown className="h-4 w-4 shrink-0" />}
                      <span>{g.title}{g.registration && <span className="ml-2 text-xs text-muted-foreground">#{g.registration}</span>}</span>
                    </button>
                  </TableCell>
                  <TableCell className="text-xs">{g.unit ?? 'várias'}</TableCell>
                  {g.months.map((v, i) => <TableCell key={i} className="text-right tabular-nums">{g.unit === null ? '' : fmt(v)}</TableCell>)}
                  <TableCell className="text-right font-bold tabular-nums">{g.unit === null ? '' : fmt(g.total)}</TableCell>
                </TableRow>
                {open && g.lines.map((l) => (
                  <TableRow key={l.key} className="bg-muted/30">
                    <TableCell className="pl-8 text-muted-foreground">{by === 'member' ? l.product_type : l.member_name}</TableCell>
                    <TableCell className="text-xs">{l.unit}</TableCell>
                    {l.months.map((v, i) => {
                      const text = draft[cellKey(l.key, i + 1)];
                      if (!canEdit) return <TableCell key={i} className="text-right tabular-nums">{fmt(v)}</TableCell>;
                      return (
                        <TableCell key={i}>
                          <CellInput
                            label={`${l.member_name}, ${l.product_type}, ${MONTHS[i]}`}
                            value={text ?? inputText(v)}
                            changed={text !== undefined}
                            invalid={text !== undefined && draftQuantity(text) === null}
                            disabled={saving}
                            onCommit={(t) => edit(l, i + 1, t)}
                          />
                        </TableCell>
                      );
                    })}
                    <TableCell className="text-right tabular-nums">{fmt(l.total)}</TableCell>
                  </TableRow>
                ))}
              </React.Fragment>
            );
          })}
        </TableBody>
      </Table>
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Planejamento de Produção</h1>
          <p className="text-muted-foreground">
            {canEdit ? 'Previsão de cada mês, a mesma que o cooperado vê no App. Abra uma linha para editar.' : 'Previsão de cada mês, informada no App do Cooperado. Só administradores podem alterar.'}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" size="icon" aria-label="Ano anterior" disabled={saving} onClick={() => changeYear(year - 1)}><ChevronLeft className="h-4 w-4" /></Button>
          <div className="w-16 text-center text-lg font-semibold">{year}</div>
          <Button variant="outline" size="icon" aria-label="Próximo ano" disabled={saving} onClick={() => changeYear(year + 1)}><ChevronRight className="h-4 w-4" /></Button>
          <Button variant="outline" onClick={exportXlsx} disabled={!saved.length}><FileSpreadsheet className="mr-2 h-4 w-4" />Exportar XLSX</Button>
          {canEdit && (
            <>
              <Button variant="outline" onClick={() => setImportOpen(true)} disabled={!data || dirty} title={dirty ? 'Grave ou descarte as alterações antes de importar' : undefined}><Upload className="mr-2 h-4 w-4" />Importar</Button>
              <Button onClick={() => setAddOpen(true)} disabled={!data || saving}><Plus className="mr-2 h-4 w-4" />Adicionar produto</Button>
            </>
          )}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 md:gap-4">
        <KpiCard label="Cooperados com previsão" value={data ? new Set(planned.map((l) => l.member_id)).size : '…'} />
        <KpiCard label="Produtos previstos" value={data ? groupLines(planned, 'product').length : '…'} />
        <KpiCard label="Volume previsto" value={data ? <span className="text-xl md:text-2xl">{volumes || '—'}</span> : '…'} />
      </div>

      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <CardTitle>Planejamento {year}</CardTitle>
            <Input aria-label="Buscar produto ou cooperado" placeholder="Buscar produto ou cooperado..." value={search} onChange={(e) => setSearch(e.target.value)} className="max-w-xs" />
          </div>
        </CardHeader>
        <CardContent>
          <Tabs defaultValue="product">
            <TabsList>
              <TabsTrigger value="product">Por Produto</TabsTrigger>
              <TabsTrigger value="member">Por Cooperado</TabsTrigger>
            </TabsList>
            <TabsContent value="product" className="mt-4">{renderGrid('product')}</TabsContent>
            <TabsContent value="member" className="mt-4">{renderGrid('member')}</TabsContent>
          </Tabs>
        </CardContent>
      </Card>

      {(dirty || added.length > 0) && (
        <div className="sticky bottom-4 z-10 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-primary bg-card p-3 shadow-lg" role="status">
          <span className="text-sm">
            {invalid > 0 ? `${invalid} ${invalid === 1 ? 'valor inválido' : 'valores inválidos'}. Use só números, como 120 ou 12,5.`
              : dirty ? `${cells.length} ${cells.length === 1 ? 'mês alterado, ainda não gravado' : 'meses alterados, ainda não gravados'}.` : 'Produto adicionado. Preencha os meses para gravar.'}
          </span>
          <div className="flex gap-2">
            <Button variant="outline" onClick={discard} disabled={saving}>Descartar</Button>
            <Button onClick={saveDraft} disabled={saving || !dirty || invalid > 0}>{saving ? 'Gravando...' : 'Gravar alterações'}</Button>
          </div>
        </div>
      )}

      <Dialog open={addOpen} onOpenChange={setAddOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Adicionar produto à previsão de {year}</DialogTitle>
            <DialogDescription>Escolha o cooperado e o produto. Depois preencha os meses na tabela.</DialogDescription>
          </DialogHeader>
          <label className="space-y-1 text-sm font-medium">Cooperado
            <select className={field} value={newMember} onChange={(e) => setNewMember(e.target.value)}>
              <option value="">Selecione</option>
              {(data?.members ?? []).filter((m) => m.status === 'active').map((m) => <option key={m.id} value={m.id}>{m.name}{m.registration_number ? ` (#${m.registration_number})` : ''}</option>)}
            </select>
          </label>
          <label className="space-y-1 text-sm font-medium">Produto
            <select className={field} value={newProduct} onChange={(e) => setNewProduct(e.target.value)}>
              <option value="">Selecione</option>
              {productOptions.map((p, i) => <option key={i} value={i}>{p.name} ({p.unit})</option>)}
            </select>
          </label>
          {!productOptions.length && <p className="text-sm text-muted-foreground">Não há produtos ativos no catálogo da cooperativa.</p>}
          <DialogFooter className="gap-2">
            <Button variant="outline" onClick={() => setAddOpen(false)}>Cancelar</Button>
            <Button onClick={addLine} disabled={!newMember || !newProduct}>Adicionar</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {data && (
        <ImportDialog
          open={importOpen}
          onOpenChange={setImportOpen}
          title={`Importar previsão de ${year}`}
          description="Uma linha por cooperado e produto, com os meses nas colunas. Células vazias não mudam nada; para zerar um mês, escreva 0. A colheita registrada não é alterada."
          onTemplate={template}
          read={(bytes, name) => {
            const sheet = readSheet(bytes, name, PLAN_COLUMNS);
            return { sheet, rows: reviewPlan(sheet, year, data.rows, data.members, data.products) };
          }}
          save={async (rows, onProgress) => {
            try { await save(rows.flatMap((r) => r.data ?? [])); } finally { await refetch(); }
            onProgress(rows.length);
            return { saved: rows.length, failures: [] };
          }}
        />
      )}
    </div>
  );
}

/** Volumes somados por unidade: kg e unidades não se misturam. */
function groupVolumes(lines: PlanLine[]): string {
  const totals = new Map<string, number>();
  for (const l of lines) totals.set(normalizeUnit(l.unit), (totals.get(normalizeUnit(l.unit)) ?? 0) + l.total);
  return [...totals].sort((a, b) => b[1] - a[1]).map(([u, n]) => `${fmt(n)} ${u}`).join(' · ');
}

interface CellInputProps { label: string; value: string; changed: boolean; invalid: boolean; disabled: boolean; onCommit: (text: string) => void }

/** Guarda o texto localmente enquanto se digita, para a tabela inteira não ser refeita a cada tecla. */
function CellInput({ label, value, changed, invalid, disabled, onCommit }: CellInputProps) {
  const [text, setText] = useState(value);
  useEffect(() => setText(value), [value]);
  return (
    <input
      aria-label={label}
      aria-invalid={invalid}
      inputMode="decimal"
      value={text}
      disabled={disabled}
      onFocus={(e) => e.target.select()}
      onChange={(e) => setText(e.target.value)}
      onBlur={() => text !== value && onCommit(text)}
      onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); if (e.key === 'Escape') setText(value); }}
      className={cn('h-8 w-16 rounded-md border border-input bg-background px-1.5 text-right text-sm tabular-nums focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring', changed && 'border-primary bg-yellow-100 text-yellow-800', invalid && 'border-red-600 bg-red-100 text-red-800')}
    />
  );
}
