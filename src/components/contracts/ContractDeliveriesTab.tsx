import React, { useMemo, useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Progress } from '@/components/ui/progress';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Truck, Download, CalendarDays, Package, DollarSign } from 'lucide-react';
import { exportToXLSX } from '@/utils/xlsxExport';

interface ProductionLink {
  id: string;
  linked_quantity: number;
  created_at: string;
  delivered_at?: string | null;
  source_member_name?: string | null;
  delivery_route_out_id?: string | null;
  member_production?: {
    id: string;
    product_type: string;
    quantity: number;
    unit: string;
    production_date: string;
    quality_grade: string;
    member_name: string;
  } | null;
}

interface ProductWithLinks {
  id: string;
  product_type: string;
  unit: string;
  quantity: number;
  used_quantity?: number;
  value_per_unit?: number;
  total_value?: number;
  production_links: ProductionLink[];
}

interface Delivery {
  id: string;
  date: string;
  linkedAt: string;
  producer: string;
  product: string;
  unit: string;
  quantity: number;
  quality: string;
  value: number;
}

const currency = (v: number) =>
  new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(v || 0);

const dateBR = (v?: string | null) => (v ? new Date(v).toLocaleDateString('pt-BR') : '-');

export default function ContractDeliveriesTab({
  products,
  contractName,
}: {
  products: ProductWithLinks[];
  contractName?: string;
}) {
  const [productFilter, setProductFilter] = useState('all');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [groupByProducer, setGroupByProducer] = useState(false);

  const deliveries: Delivery[] = useMemo(() => {
    const rows: Delivery[] = [];
    (products || []).forEach((p) => {
      const vpu = Number(p.value_per_unit || 0);
      (p.production_links || []).forEach((link) => {
        const qty = Number(link.linked_quantity || 0);
        rows.push({
          id: link.id,
          date:
            link.delivered_at ||
            link.member_production?.production_date ||
            link.created_at?.slice(0, 10) ||
            '',
          linkedAt: link.created_at,
          producer: link.member_production?.member_name || link.source_member_name || '-',
          product: p.product_type,
          unit: link.member_production?.unit || p.unit,
          quantity: qty,
          quality: link.member_production?.quality_grade || (link.delivery_route_out_id ? 'Rota' : '-'),
          value: qty * vpu,
        });
      });
    });
    return rows.sort((a, b) => (a.date < b.date ? 1 : -1));
  }, [products]);


  const filtered = useMemo(
    () =>
      deliveries.filter((d) => {
        if (productFilter !== 'all' && d.product !== productFilter) return false;
        if (startDate && d.date < startDate) return false;
        if (endDate && d.date > endDate) return false;
        return true;
      }),
    [deliveries, productFilter, startDate, endDate],
  );

  const productOptions = useMemo(
    () => Array.from(new Set(deliveries.map((d) => d.product))).sort(),
    [deliveries],
  );

  const totals = useMemo(() => {
    const value = filtered.reduce((s, d) => s + d.value, 0);
    const byUnit = new Map<string, number>();
    filtered.forEach((d) => byUnit.set(d.unit, (byUnit.get(d.unit) || 0) + d.quantity));
    const contracted = (products || []).reduce(
      (s, p) => s + Number(p.total_value ?? Number(p.quantity || 0) * Number(p.value_per_unit || 0)),
      0,
    );
    const lastDate = filtered.length ? filtered[0].date : null;
    return {
      value,
      byUnit: Array.from(byUnit.entries()),
      contracted,
      progress: contracted > 0 ? Math.min(100, (value / contracted) * 100) : 0,
      count: filtered.length,
      lastDate,
    };
  }, [filtered, products]);

  const grouped = useMemo(() => {
    if (!groupByProducer) return null;
    const map = new Map<string, Delivery[]>();
    filtered.forEach((d) => map.set(d.producer, [...(map.get(d.producer) || []), d]));
    return Array.from(map.entries()).sort((a, b) => a[0].localeCompare(b[0]));
  }, [filtered, groupByProducer]);

  const handleExport = () => {
    exportToXLSX({
      title: `Entregas - ${contractName || 'Contrato'}`,
      filename: `entregas-contrato-${new Date().toISOString().slice(0, 10)}`,
      columns: [
        { header: 'Data da Entrega', dataKey: 'date', type: 'date', width: 16 },
        { header: 'Produtor', dataKey: 'producer', width: 28 },
        { header: 'Produto', dataKey: 'product', width: 24 },
        { header: 'Unidade', dataKey: 'unit', width: 10 },
        { header: 'Quantidade', dataKey: 'quantity', type: 'number', width: 14 },
        { header: 'Qualidade', dataKey: 'quality', width: 12 },
        { header: 'Registro', dataKey: 'linkedAt', type: 'date', width: 16 },
        { header: 'Valor', dataKey: 'value', type: 'currency', width: 16 },
      ],
      data: filtered,
    });
  };

  const renderRows = (rows: Delivery[]) =>
    rows.map((d) => (
      <TableRow key={d.id}>
        <TableCell>{dateBR(d.date)}</TableCell>
        <TableCell className="font-medium">{d.producer}</TableCell>
        <TableCell>{d.product}</TableCell>
        <TableCell>
          {d.quantity} {d.unit}
        </TableCell>
        <TableCell>
          <Badge variant="outline">{d.quality}</Badge>
        </TableCell>
        <TableCell>{dateBR(d.linkedAt)}</TableCell>
        <TableCell className="text-right">{currency(d.value)}</TableCell>
      </TableRow>
    ));

  if (deliveries.length === 0) {
    return (
      <Card>
        <CardContent className="py-12 text-center text-muted-foreground">
          <Truck className="h-8 w-8 mx-auto mb-3 opacity-50" />
          Nenhuma entrega registrada neste contrato. Vincule produções na aba “Produtos e Produções”.
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardContent className="p-4">
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              <Package className="h-4 w-4" /> Total entregue
            </div>
            <div className="mt-1 space-y-0.5">
              {totals.byUnit.map(([unit, qty]) => (
                <p key={unit} className="text-lg font-semibold">
                  {qty.toLocaleString('pt-BR')} {unit}
                </p>
              ))}
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              <DollarSign className="h-4 w-4" /> Valor entregue
            </div>
            <p className="text-lg font-semibold text-green-600">{currency(totals.value)}</p>
            <p className="text-xs text-muted-foreground">de {currency(totals.contracted)}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <div className="text-sm text-muted-foreground">Execução</div>
            <p className="text-lg font-semibold">{totals.progress.toFixed(1)}%</p>
            <Progress value={totals.progress} className="mt-2" />
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              <CalendarDays className="h-4 w-4" /> Entregas
            </div>
            <p className="text-lg font-semibold">{totals.count}</p>
            <p className="text-xs text-muted-foreground">Última: {dateBR(totals.lastDate)}</p>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <CardTitle className="flex items-center gap-2">
              <Truck className="h-5 w-5" />
              <span>Entregas realizadas</span>
            </CardTitle>
            <div className="flex gap-2">
              <Button variant="outline" size="sm" onClick={() => setGroupByProducer((v) => !v)}>
                {groupByProducer ? 'Ver lista' : 'Agrupar por produtor'}
              </Button>
              <Button variant="outline" size="sm" onClick={handleExport}>
                <Download className="h-4 w-4 mr-2" /> Exportar
              </Button>
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-3">
            <div>
              <Label className="text-xs">Produto</Label>
              <Select value={productFilter} onValueChange={setProductFilter}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Todos os produtos</SelectItem>
                  {productOptions.map((p) => (
                    <SelectItem key={p} value={p}>
                      {p}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label className="text-xs">De</Label>
              <Input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} />
            </div>
            <div>
              <Label className="text-xs">Até</Label>
              <Input type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} />
            </div>
          </div>

          {filtered.length === 0 ? (
            <div className="text-center py-8 text-muted-foreground border rounded-lg">
              Nenhuma entrega no filtro selecionado
            </div>
          ) : groupByProducer && grouped ? (
            <div className="space-y-6">
              {grouped.map(([producer, rows]) => (
                <div key={producer}>
                  <div className="flex items-center justify-between mb-2">
                    <p className="font-semibold">{producer}</p>
                    <p className="text-sm text-muted-foreground">
                      {rows.length} entrega(s) · {currency(rows.reduce((s, r) => s + r.value, 0))}
                    </p>
                  </div>
                  <div className="border rounded-lg">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Data</TableHead>
                          <TableHead>Produtor</TableHead>
                          <TableHead>Produto</TableHead>
                          <TableHead>Quantidade</TableHead>
                          <TableHead>Qualidade</TableHead>
                          <TableHead>Registro</TableHead>
                          <TableHead className="text-right">Valor</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>{renderRows(rows)}</TableBody>
                    </Table>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="border rounded-lg">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Data da entrega</TableHead>
                    <TableHead>Produtor</TableHead>
                    <TableHead>Produto</TableHead>
                    <TableHead>Quantidade</TableHead>
                    <TableHead>Qualidade</TableHead>
                    <TableHead>Registro</TableHead>
                    <TableHead className="text-right">Valor</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>{renderRows(filtered)}</TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
