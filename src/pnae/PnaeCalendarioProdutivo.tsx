import { invokePnae } from '@/lib/pnaeDb';
import React, { useEffect, useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { supabase } from '@/integrations/supabase/client';
import { usePnaeAuth } from '@/contexts/PnaeAuthContext';

import { Calendar, Package, Users, TrendingUp, Leaf } from 'lucide-react';
import { format, startOfMonth, endOfMonth, addMonths } from 'date-fns';
import { ptBR } from 'date-fns/locale';

interface Production {
  id: string;
  product_type: string;
  quantity: number;
  unit: string;
  production_date: string;
  status: string;
  quality_grade: string | null;
  is_organic: boolean | null;
  organization_id: string;
  cooperativa_nome?: string;
}

interface MonthData {
  month: Date;
  productions: Production[];
  totalQuantity: number;
  productTypes: Set<string>;
  cooperativas: Set<string>;
}

const PnaeCalendarioProdutivo = () => {
  const { pnaeUser } = usePnaeAuth();
  const [productions, setProductions] = useState<Production[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedMonth, setSelectedMonth] = useState<MonthData | null>(null);
  const [detailOpen, setDetailOpen] = useState(false);

  useEffect(() => {
    if (pnaeUser) fetchData();
  }, [pnaeUser]);

  const fetchData = async () => {
    try {
      const { data, error } = await invokePnae('pnae-production-calendar', {
        body: { prefeitura_id: pnaeUser?.prefeitura_id || null }
      });
      if (error) {
        console.error('Error fetching production calendar:', error);
        setLoading(false);
        return;
      }
      setProductions(data?.productions || []);
    } catch (err) {
      console.error('Error:', err);
    }
    setLoading(false);
  };

  // Group by month (12 months view)
  const now = new Date();
  const months: MonthData[] = [];
  for (let i = -2; i < 10; i++) {
    const month = startOfMonth(addMonths(now, i));
    const end = endOfMonth(month);
    const monthProds = productions.filter(p => {
      const d = new Date(p.production_date);
      return d >= month && d <= end;
    });
    months.push({
      month,
      productions: monthProds,
      totalQuantity: monthProds.reduce((s, p) => s + Number(p.quantity), 0),
      productTypes: new Set(monthProds.map(p => p.product_type)),
      cooperativas: new Set(monthProds.map(p => p.cooperativa_nome || '')),
    });
  }

  const totalProductions = productions.length;
  const totalProducts = new Set(productions.map(p => p.product_type)).size;
  const totalCoops = new Set(productions.map(p => p.cooperativa_nome)).size;
  const totalQty = productions.reduce((s, p) => s + Number(p.quantity), 0);

  const openMonth = (m: MonthData) => {
    setSelectedMonth(m);
    setDetailOpen(true);
  };

  // Group selected month productions by cooperativa
  const groupedByCooperativa = selectedMonth
    ? Array.from(
        selectedMonth.productions.reduce((map, p) => {
          const key = p.cooperativa_nome || 'Cooperativa';
          if (!map.has(key)) map.set(key, []);
          map.get(key)!.push(p);
          return map;
        }, new Map<string, Production[]>())
      )
    : [];

  return (
    <>
      <div className="space-y-6">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Calendário Produtivo</h1>
          <p className="text-muted-foreground">
            Visão consolidada das produções de todas as cooperativas homologadas
          </p>
        </div>

        {/* Summary */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <Card>
            <CardContent className="pt-4 pb-3">
              <div className="flex items-center gap-2">
                <Package className="h-4 w-4 text-muted-foreground" />
                <div>
                  <p className="text-2xl font-bold">{totalProductions}</p>
                  <p className="text-xs text-muted-foreground">Produções</p>
                </div>
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="pt-4 pb-3">
              <div className="flex items-center gap-2">
                <Leaf className="h-4 w-4 text-primary" />
                <div>
                  <p className="text-2xl font-bold text-primary">{totalProducts}</p>
                  <p className="text-xs text-muted-foreground">Tipos de Produto</p>
                </div>
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="pt-4 pb-3">
              <div className="flex items-center gap-2">
                <Users className="h-4 w-4 text-muted-foreground" />
                <div>
                  <p className="text-2xl font-bold">{totalCoops}</p>
                  <p className="text-xs text-muted-foreground">Cooperativas</p>
                </div>
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="pt-4 pb-3">
              <div className="flex items-center gap-2">
                <TrendingUp className="h-4 w-4 text-muted-foreground" />
                <div>
                  <p className="text-2xl font-bold">{totalQty.toLocaleString('pt-BR')}</p>
                  <p className="text-xs text-muted-foreground">Qtd Total (kg)</p>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Calendar Grid */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Calendar className="h-5 w-5" />
              Produções por Mês
            </CardTitle>
            <CardDescription>Clique em um mês para ver os detalhes por cooperativa</CardDescription>
          </CardHeader>
          <CardContent>
            {loading ? (
              <p className="text-sm text-muted-foreground">Carregando...</p>
            ) : (
              <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
                {months.map((m, i) => {
                  const isCurrentMonth = m.month.getMonth() === now.getMonth() && m.month.getFullYear() === now.getFullYear();
                  return (
                    <Card
                      key={i}
                      className={`cursor-pointer transition-all hover:shadow-md ${
                        isCurrentMonth ? 'ring-2 ring-primary' : ''
                      } ${m.productions.length === 0 ? 'opacity-60' : ''}`}
                      onClick={() => m.productions.length > 0 && openMonth(m)}
                    >
                      <CardContent className="p-4">
                        <p className="font-semibold text-sm capitalize">
                          {format(m.month, 'MMMM yyyy', { locale: ptBR })}
                        </p>
                        {m.productions.length > 0 ? (
                          <div className="mt-2 space-y-1">
                            <p className="text-lg font-bold">{m.productions.length} produções</p>
                            <p className="text-xs text-muted-foreground">
                              {m.productTypes.size} produtos • {m.cooperativas.size} coops
                            </p>
                            <p className="text-xs text-muted-foreground">
                              {m.totalQuantity.toLocaleString('pt-BR')} kg
                            </p>
                          </div>
                        ) : (
                          <p className="text-xs text-muted-foreground mt-2">Sem produções</p>
                        )}
                      </CardContent>
                    </Card>
                  );
                })}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Month Detail Modal */}
      <Dialog open={detailOpen} onOpenChange={setDetailOpen}>
        <DialogContent className="max-w-4xl max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="capitalize">
              {selectedMonth && format(selectedMonth.month, 'MMMM yyyy', { locale: ptBR })}
            </DialogTitle>
            <DialogDescription>
              {selectedMonth?.productions.length} produções de {selectedMonth?.cooperativas.size} cooperativa(s)
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-6">
            {groupedByCooperativa.map(([coopName, prods]) => (
              <div key={coopName}>
                <h4 className="font-semibold text-sm mb-2 flex items-center gap-2">
                  <Users className="h-4 w-4 text-primary" />
                  {coopName}
                  <Badge variant="secondary">{prods.length} itens</Badge>
                </h4>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Produto</TableHead>
                      <TableHead>Quantidade</TableHead>
                      <TableHead>Data</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead>Orgânico</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {prods.map(p => (
                      <TableRow key={p.id}>
                        <TableCell className="font-medium">{p.product_type}</TableCell>
                        <TableCell>{Number(p.quantity).toLocaleString('pt-BR')} {p.unit}</TableCell>
                        <TableCell>{format(new Date(p.production_date), 'dd/MM/yyyy')}</TableCell>
                        <TableCell>
                          <Badge variant={p.status === 'pending' ? 'outline' : p.status === 'accepted' ? 'default' : 'secondary'}>
                            {p.status === 'pending' ? 'Pendente' : p.status === 'accepted' ? 'Aceita' : p.status}
                          </Badge>
                        </TableCell>
                        <TableCell>
                          {p.is_organic ? <Badge variant="default" className="gap-1"><Leaf className="h-3 w-3" />Sim</Badge> : '—'}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            ))}
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
};

export default PnaeCalendarioProdutivo;
