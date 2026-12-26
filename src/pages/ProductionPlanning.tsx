import React, { useMemo, useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { ChevronLeft, ChevronRight, ChevronDown, ChevronUp, FileSpreadsheet, Users, Wheat, BarChart3 } from 'lucide-react';
import { useProductionPlanning } from '@/hooks/useProductionPlanning';
import { exportToXLSX } from '@/utils/xlsxExport';

const MONTHS = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];

const fmt = (n: number) =>
  n === 0 ? '—' : new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 2 }).format(n);

export default function ProductionPlanning() {
  const [year, setYear] = useState(new Date().getFullYear());
  const [search, setSearch] = useState('');
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const { byProduct, byMember, rows, loading } = useProductionPlanning(year);

  const toggle = (key: string) => {
    setExpanded((prev) => {
      const next = new Set(prev);
      next.has(key) ? next.delete(key) : next.add(key);
      return next;
    });
  };

  const q = search.trim().toLowerCase();
  const filteredProducts = useMemo(
    () => (q ? byProduct.filter((p) => p.product_type.toLowerCase().includes(q)) : byProduct),
    [byProduct, q],
  );
  const filteredMembers = useMemo(
    () => (q ? byMember.filter((m) => m.member_name.toLowerCase().includes(q)) : byMember),
    [byMember, q],
  );

  const totals = useMemo(() => {
    const members = new Set(rows.map((r) => r.member_id)).size;
    const products = new Set(rows.map((r) => r.product_type)).size;
    const volume = rows.reduce((s, r) => s + Number(r.estimated_quantity || 0), 0);
    return { members, products, volume };
  }, [rows]);

  const exportXlsx = () => {
    const data: any[] = [];
    for (const p of byProduct) {
      data.push({
        produto: p.product_type,
        cooperado: 'TOTAL',
        unidade: p.unit,
        ...Object.fromEntries(MONTHS.map((m, i) => [m.toLowerCase(), p.months[i]])),
        total: p.total,
      });
      for (const m of p.members) {
        data.push({
          produto: p.product_type,
          cooperado: m.member_name,
          unidade: p.unit,
          ...Object.fromEntries(MONTHS.map((mn, i) => [mn.toLowerCase(), m.months[i]])),
          total: m.total,
        });
      }
    }
    exportToXLSX({
      title: `Planejamento ${year}`,
      filename: `planejamento-producao-${year}`,
      columns: [
        { header: 'Produto', dataKey: 'produto' },
        { header: 'Cooperado', dataKey: 'cooperado' },
        { header: 'Unidade', dataKey: 'unidade' },
        ...MONTHS.map((m) => ({ header: m, dataKey: m.toLowerCase(), type: 'number' as const })),
        { header: 'Total', dataKey: 'total', type: 'number' as const },
      ],
      data,
    });
  };

  return (
    <div className="space-y-6">
      <div className="flex items-start justify-between gap-4 flex-wrap">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Planejamento de Produção</h1>
          <p className="text-muted-foreground">
            Visualize o planejamento anual informado por cada cooperado no App do Cooperado.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="icon" onClick={() => setYear(year - 1)}>
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <div className="font-semibold text-lg w-16 text-center">{year}</div>
          <Button variant="outline" size="icon" onClick={() => setYear(year + 1)}>
            <ChevronRight className="h-4 w-4" />
          </Button>
          <Button variant="outline" onClick={exportXlsx} disabled={rows.length === 0}>
            <FileSpreadsheet className="h-4 w-4 mr-2" /> Exportar XLSX
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Card>
          <CardContent className="p-4 flex items-center gap-3">
            <Users className="h-8 w-8 text-primary" />
            <div>
              <div className="text-2xl font-bold">{totals.members}</div>
              <div className="text-xs text-muted-foreground">Cooperados com planejamento</div>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4 flex items-center gap-3">
            <Wheat className="h-8 w-8 text-primary" />
            <div>
              <div className="text-2xl font-bold">{totals.products}</div>
              <div className="text-xs text-muted-foreground">Produtos planejados</div>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4 flex items-center gap-3">
            <BarChart3 className="h-8 w-8 text-primary" />
            <div>
              <div className="text-2xl font-bold">{fmt(totals.volume)}</div>
              <div className="text-xs text-muted-foreground">Volume total estimado</div>
            </div>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <CardTitle>Planejamento {year}</CardTitle>
            <Input
              placeholder="Buscar produto ou cooperado..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="max-w-xs"
            />
          </div>
        </CardHeader>
        <CardContent>
          <Tabs defaultValue="product">
            <TabsList>
              <TabsTrigger value="product">Por Produto</TabsTrigger>
              <TabsTrigger value="member">Por Cooperado</TabsTrigger>
            </TabsList>

            <TabsContent value="product" className="mt-4">
              {loading ? (
                <p className="text-sm text-muted-foreground">Carregando...</p>
              ) : filteredProducts.length === 0 ? (
                <p className="text-sm text-muted-foreground text-center py-8">
                  Nenhum planejamento encontrado para {year}.
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead className="w-8" />
                        <TableHead>Produto</TableHead>
                        <TableHead className="text-xs">Unid.</TableHead>
                        {MONTHS.map((m) => (
                          <TableHead key={m} className="text-right text-xs">
                            {m}
                          </TableHead>
                        ))}
                        <TableHead className="text-right font-bold">Total</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {filteredProducts.map((p) => {
                        const open = expanded.has(`p:${p.product_type}`);
                        return (
                          <React.Fragment key={p.product_type}>
                            <TableRow
                              className="cursor-pointer hover:bg-muted/50"

                              onClick={() => toggle(`p:${p.product_type}`)}
                            >
                              <TableCell>
                                {open ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
                              </TableCell>
                              <TableCell className="font-medium">{p.product_type}</TableCell>
                              <TableCell className="text-xs">{p.unit}</TableCell>
                              {p.months.map((v, i) => (
                                <TableCell key={i} className="text-right text-sm">
                                  {fmt(v)}
                                </TableCell>
                              ))}
                              <TableCell className="text-right font-bold">{fmt(p.total)}</TableCell>
                            </TableRow>
                            {open &&
                              p.members.map((m) => (
                                <TableRow key={`${p.product_type}-${m.member_id}`} className="bg-muted/30">
                                  <TableCell />
                                  <TableCell className="pl-8 text-sm text-muted-foreground">
                                    {m.member_name}
                                  </TableCell>
                                  <TableCell />
                                  {m.months.map((v, i) => (
                                    <TableCell key={i} className="text-right text-sm">
                                      {fmt(v)}
                                    </TableCell>
                                  ))}
                                  <TableCell className="text-right">{fmt(m.total)}</TableCell>
                                </TableRow>
                              ))}
                          </React.Fragment>
                        );
                      })}
                    </TableBody>
                  </Table>
                </div>
              )}
            </TabsContent>

            <TabsContent value="member" className="mt-4">
              {loading ? (
                <p className="text-sm text-muted-foreground">Carregando...</p>
              ) : filteredMembers.length === 0 ? (
                <p className="text-sm text-muted-foreground text-center py-8">
                  Nenhum planejamento encontrado para {year}.
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead className="w-8" />
                        <TableHead>Cooperado / Produto</TableHead>
                        <TableHead className="text-xs">Unid.</TableHead>
                        {MONTHS.map((m) => (
                          <TableHead key={m} className="text-right text-xs">
                            {m}
                          </TableHead>
                        ))}
                        <TableHead className="text-right font-bold">Total</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {filteredMembers.map((m) => {
                        const open = expanded.has(`m:${m.member_id}`);
                        return (
                          <React.Fragment key={m.member_id}>
                            <TableRow
                              className="cursor-pointer hover:bg-muted/50"

                              onClick={() => toggle(`m:${m.member_id}`)}
                            >
                              <TableCell>
                                {open ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
                              </TableCell>
                              <TableCell className="font-medium">
                                {m.member_name}
                                {m.registration_number && (
                                  <span className="ml-2 text-xs text-muted-foreground">
                                    #{m.registration_number}
                                  </span>
                                )}
                              </TableCell>
                              <TableCell />
                              {Array(12)
                                .fill(0)
                                .map((_, i) => {
                                  const v = m.products.reduce((s, p) => s + p.months[i], 0);
                                  return (
                                    <TableCell key={i} className="text-right text-sm">
                                      {fmt(v)}
                                    </TableCell>
                                  );
                                })}
                              <TableCell className="text-right font-bold">{fmt(m.total)}</TableCell>
                            </TableRow>
                            {open &&
                              m.products.map((p) => (
                                <TableRow key={`${m.member_id}-${p.product_type}`} className="bg-muted/30">
                                  <TableCell />
                                  <TableCell className="pl-8 text-sm text-muted-foreground">
                                    {p.product_type}
                                  </TableCell>
                                  <TableCell className="text-xs">{p.unit}</TableCell>
                                  {p.months.map((v, i) => (
                                    <TableCell key={i} className="text-right text-sm">
                                      {fmt(v)}
                                    </TableCell>
                                  ))}
                                  <TableCell className="text-right">{fmt(p.total)}</TableCell>
                                </TableRow>
                              ))}
                          </React.Fragment>
                        );
                      })}
                    </TableBody>
                  </Table>
                </div>
              )}
            </TabsContent>
          </Tabs>
        </CardContent>
      </Card>
    </div>
  );
}
