import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';

import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { AlertTriangle, ArrowLeft, Download, Link2, CheckCircle2 } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { useOrganizationId } from '@/hooks/useOrganizationId';
import { useToast } from '@/hooks/use-toast';
import { normalizeName } from '@/lib/normalizeName';
import LinkProductionToContractModal from '@/components/LinkProductionToContractModal';
import RouteDeliveriesReconciliation from '@/components/contracts/RouteDeliveriesReconciliation';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { format, parseISO } from 'date-fns';
import { ptBR } from 'date-fns/locale';

interface Candidate {
  contract_product_id: string;
  contract_id: string;
  contract_name: string;
  available: number;
  unit: string;
  memberIsLinked: boolean;
}

interface OrphanRow {
  id: string;
  member_id: string;
  member_name: string;
  product_type: string;
  quantity: number;
  unit: string;
  production_date: string | null;
  candidates: Candidate[];
}

const ReconciliacaoContratos: React.FC = () => {
  const organizationId = useOrganizationId();
  const { toast } = useToast();
  const [loading, setLoading] = useState(true);
  const [rows, setRows] = useState<OrphanRow[]>([]);
  const [productFilter, setProductFilter] = useState('');
  const [memberFilter, setMemberFilter] = useState('');
  const [linkTarget, setLinkTarget] = useState<any | null>(null);

  const fetchData = async () => {
    if (!organizationId) return;
    setLoading(true);
    try {
      const [prodRes, linksRes, cpRes, cpmRes] = await Promise.all([
        supabase
          .from('member_production')
          .select('id, member_id, product_type, quantity, unit, production_date, members!inner(name)')
          .eq('organization_id', organizationId)
          .eq('status', 'accepted'),
        supabase
          .from('production_contract_links')
          .select('production_id')
          .eq('organization_id', organizationId),
        supabase
          .from('contract_products')
          .select('id, product_type, quantity, used_quantity, unit, contract_id, contracts!inner(id, name, is_active, organization_id)')
          .eq('contracts.organization_id', organizationId)
          .eq('contracts.is_active', true),
        supabase
          .from('contract_product_members')
          .select('contract_product_id, member_id'),
      ]);

      if (prodRes.error) throw prodRes.error;
      if (linksRes.error) throw linksRes.error;
      if (cpRes.error) throw cpRes.error;
      if (cpmRes.error) throw cpmRes.error;

      const linkedIds = new Set((linksRes.data || []).map((l: any) => l.production_id));
      const cpmSet = new Set(
        (cpmRes.data || []).map((r: any) => `${r.contract_product_id}::${r.member_id}`)
      );

      const cpByProduct = new Map<string, any[]>();
      for (const cp of cpRes.data || []) {
        const key = normalizeName(cp.product_type);
        const available = Number(cp.quantity) - Number(cp.used_quantity || 0);
        if (available <= 0) continue;
        if (!cpByProduct.has(key)) cpByProduct.set(key, []);
        cpByProduct.get(key)!.push(cp);
      }

      const orphans: OrphanRow[] = [];
      for (const p of prodRes.data || []) {
        if (linkedIds.has(p.id)) continue;
        const productKey = normalizeName(p.product_type);
        const candidates: Candidate[] = (cpByProduct.get(productKey) || []).map((cp: any) => ({
          contract_product_id: cp.id,
          contract_id: cp.contract_id,
          contract_name: cp.contracts?.name ?? '—',
          available: Number(cp.quantity) - Number(cp.used_quantity || 0),
          unit: cp.unit,
          memberIsLinked: cpmSet.has(`${cp.id}::${p.member_id}`),
        }));
        orphans.push({
          id: p.id,
          member_id: p.member_id,
          member_name: (p.members as any)?.name ?? '—',
          product_type: p.product_type,
          quantity: Number(p.quantity),
          unit: p.unit,
          production_date: p.production_date,
          candidates,
        });
      }

      orphans.sort((a, b) => (b.production_date || '').localeCompare(a.production_date || ''));
      setRows(orphans);
    } catch (e: any) {
      console.error(e);
      toast({ title: 'Erro ao carregar reconciliação', description: e.message, variant: 'destructive' });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchData(); /* eslint-disable-next-line */ }, [organizationId]);

  const filtered = useMemo(() => {
    const pf = normalizeName(productFilter);
    const mf = normalizeName(memberFilter);
    return rows.filter((r) => {
      if (pf && !normalizeName(r.product_type).includes(pf)) return false;
      if (mf && !normalizeName(r.member_name).includes(mf)) return false;
      return true;
    });
  }, [rows, productFilter, memberFilter]);

  const summary = useMemo(() => {
    let one = 0, many = 0, none = 0, withMemberLink = 0;
    for (const r of rows) {
      if (r.candidates.length === 0) none++;
      else if (r.candidates.length === 1) one++;
      else many++;
      if (r.candidates.some((c) => c.memberIsLinked)) withMemberLink++;
    }
    return { total: rows.length, one, many, none, withMemberLink };
  }, [rows]);

  const exportCSV = () => {
    const header = ['Cooperado', 'Produto', 'Quantidade', 'Unidade', 'Data', 'Nº candidatos', 'Candidatos'];
    const lines = [header.join(';')];
    for (const r of filtered) {
      const cand = r.candidates
        .map((c) => `${c.contract_name}${c.memberIsLinked ? ' [vinculado]' : ''} (disp ${c.available} ${c.unit})`)
        .join(' | ');
      lines.push([
        r.member_name,
        r.product_type,
        String(r.quantity),
        r.unit,
        r.production_date || '',
        String(r.candidates.length),
        cand,
      ].map((v) => `"${String(v).replace(/"/g, '""')}"`).join(';'));
    }
    const blob = new Blob(['\ufeff' + lines.join('\n')], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `reconciliacao-contratos-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <>
      <div className="p-6 space-y-6">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <Link to="/production">
              <Button variant="outline" size="sm"><ArrowLeft className="h-4 w-4 mr-1" /> Voltar</Button>
            </Link>
            <h1 className="text-2xl font-bold flex items-center gap-2">
              <AlertTriangle className="h-6 w-6 text-orange-500" />
              Reconciliação de Contratos
            </h1>
          </div>
          <Button variant="outline" onClick={exportCSV} disabled={filtered.length === 0}>
            <Download className="h-4 w-4 mr-1" /> Exportar CSV
          </Button>
        </div>

        <Tabs defaultValue="producoes" className="space-y-4">
          <TabsList>
            <TabsTrigger value="producoes">Produções órfãs</TabsTrigger>
            <TabsTrigger value="entregas">Entregas de rotas</TabsTrigger>
          </TabsList>

          <TabsContent value="producoes" className="space-y-6">
            <p className="text-sm text-muted-foreground">
              Produções aceitas que ainda não estão vinculadas a um contrato. Nenhum vínculo é criado automaticamente — revise cada caso e use o botão "Vincular" para atribuir manualmente.
            </p>

            <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
              <SummaryCard label="Total órfãs" value={summary.total} />
              <SummaryCard label="1 candidato" value={summary.one} tone="green" />
              <SummaryCard label="Vários candidatos" value={summary.many} tone="orange" />
              <SummaryCard label="Sem candidato" value={summary.none} tone="red" />
              <SummaryCard label="Cooperado já vinculado" value={summary.withMemberLink} tone="blue" />
            </div>

            <Card>
              <CardHeader>
                <CardTitle>Órfãs encontradas</CardTitle>
                <div className="flex flex-col md:flex-row gap-2 pt-2">
                  <Input placeholder="Filtrar por produto..." value={productFilter} onChange={(e) => setProductFilter(e.target.value)} />
                  <Input placeholder="Filtrar por cooperado..." value={memberFilter} onChange={(e) => setMemberFilter(e.target.value)} />
                </div>
              </CardHeader>
              <CardContent>
                {loading ? (
                  <p className="text-sm text-muted-foreground py-8 text-center">Carregando...</p>
                ) : filtered.length === 0 ? (
                  <div className="text-center py-8 text-sm text-muted-foreground flex flex-col items-center gap-2">
                    <CheckCircle2 className="h-8 w-8 text-green-500" />
                    Nenhuma produção órfã com os filtros atuais.
                  </div>
                ) : (
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Cooperado</TableHead>
                        <TableHead>Produto</TableHead>
                        <TableHead>Qtd.</TableHead>
                        <TableHead>Data</TableHead>
                        <TableHead>Candidatos</TableHead>
                        <TableHead>Ação</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {filtered.map((r) => (
                        <TableRow key={r.id}>
                          <TableCell className="font-medium">{r.member_name}</TableCell>
                          <TableCell>{r.product_type}</TableCell>
                          <TableCell>{r.quantity} {r.unit}</TableCell>
                          <TableCell>{r.production_date ? format(parseISO(r.production_date), 'dd/MM/yyyy', { locale: ptBR }) : '-'}</TableCell>
                          <TableCell>
                            {r.candidates.length === 0 ? (
                              <Badge variant="destructive">Sem contrato ativo</Badge>
                            ) : (
                              <div className="flex flex-col gap-1">
                                {r.candidates.map((c) => (
                                  <div key={c.contract_product_id} className="flex items-center gap-2 text-xs">
                                    <span>{c.contract_name}</span>
                                    <Badge variant="outline" className="text-[10px]">disp {c.available} {c.unit}</Badge>
                                    {c.memberIsLinked && (
                                      <Badge className="text-[10px] bg-blue-100 text-blue-800 border-blue-300">Cooperado vinculado</Badge>
                                    )}
                                    {c.available >= r.quantity ? (
                                      <Badge className="text-[10px] bg-green-100 text-green-800 border-green-300">Saldo suficiente</Badge>
                                    ) : (
                                      <Badge className="text-[10px] bg-orange-100 text-orange-800 border-orange-300">Saldo parcial</Badge>
                                    )}
                                  </div>
                                ))}
                              </div>
                            )}
                          </TableCell>
                          <TableCell>
                            <Button
                              variant="outline"
                              size="sm"
                              disabled={r.candidates.length === 0}
                              onClick={() => setLinkTarget({
                                id: r.id,
                                member_id: r.member_id,
                                member_name: r.member_name,
                                product_type: r.product_type,
                                quantity: r.quantity,
                                unit: r.unit,
                              })}
                            >
                              <Link2 className="h-4 w-4 mr-1" /> Vincular
                            </Button>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="entregas">
            <p className="text-sm text-muted-foreground mb-4">
              Itens entregues em rotas de saída (inclusive vindos de entradas manuais de estoque) que não foram contabilizados em nenhum contrato.
            </p>
            <RouteDeliveriesReconciliation organizationId={organizationId} />
          </TabsContent>
        </Tabs>
      </div>


      <LinkProductionToContractModal
        isOpen={!!linkTarget}
        onClose={() => setLinkTarget(null)}
        production={linkTarget}
        organizationId={organizationId}
        onLinked={() => { setLinkTarget(null); fetchData(); }}
      />
    </>
  );
};

const SummaryCard: React.FC<{ label: string; value: number; tone?: 'green' | 'orange' | 'red' | 'blue' }> = ({ label, value, tone }) => {
  const cls =
    tone === 'green' ? 'text-green-700' :
    tone === 'orange' ? 'text-orange-700' :
    tone === 'red' ? 'text-red-700' :
    tone === 'blue' ? 'text-blue-700' :
    'text-foreground';
  return (
    <Card>
      <CardContent className="p-4">
        <div className="text-xs text-muted-foreground">{label}</div>
        <div className={`text-2xl font-bold ${cls}`}>{value}</div>
      </CardContent>
    </Card>
  );
};

export default ReconciliacaoContratos;
