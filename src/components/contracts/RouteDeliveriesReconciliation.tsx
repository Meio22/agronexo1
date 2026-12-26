import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { Label } from '@/components/ui/label';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { CheckCircle2, Link2, Loader2, Truck } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { normalizeName } from '@/lib/normalizeName';
import {
  createDeliveryContractLink,
  fetchPendingRouteDeliveries,
  type PendingRouteDelivery,
} from '@/utils/contractDeliveryLinks';

const dateBR = (v?: string | null) => (v ? new Date(v + 'T00:00:00').toLocaleDateString('pt-BR') : '-');

interface Props {
  organizationId: string | null;
}

const RouteDeliveriesReconciliation: React.FC<Props> = ({ organizationId }) => {
  const { toast } = useToast();
  const [loading, setLoading] = useState(true);
  const [rows, setRows] = useState<PendingRouteDelivery[]>([]);
  const [selection, setSelection] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [filter, setFilter] = useState('');
  const [onlyCompleted, setOnlyCompleted] = useState(true);

  const load = useCallback(async () => {
    if (!organizationId) return;
    setLoading(true);
    try {
      const data = await fetchPendingRouteDeliveries(organizationId);
      setRows(data);
      const initial: Record<string, string> = {};
      data.forEach((r) => {
        if (r.candidates.length > 0) initial[r.itemId] = r.candidates[0].id;
      });
      setSelection(initial);
    } catch (e: any) {
      toast({ title: 'Erro ao carregar entregas pendentes', description: e.message, variant: 'destructive' });
    } finally {
      setLoading(false);
    }
  }, [organizationId, toast]);

  useEffect(() => { load(); }, [load]);

  const filtered = useMemo(() => {
    const f = normalizeName(filter);
    return rows.filter((r) => {
      if (onlyCompleted && r.routeStatus !== 'completed') return false;
      if (!f) return true;
      return (
        normalizeName(r.productType).includes(f) ||
        normalizeName(r.routeCode).includes(f) ||
        normalizeName(r.deliveryPoint || '').includes(f) ||
        normalizeName(r.memberName || '').includes(f)
      );
    });
  }, [rows, filter, onlyCompleted]);

  const summary = useMemo(() => {
    const one = filtered.filter((r) => r.candidates.length === 1).length;
    const many = filtered.filter((r) => r.candidates.length > 1).length;
    const none = filtered.filter((r) => r.candidates.length === 0).length;
    return { total: filtered.length, one, many, none };
  }, [filtered]);

  const linkRow = async (row: PendingRouteDelivery, contractProductId: string) => {
    const cand = row.candidates.find((c) => c.id === contractProductId);
    const qty = Math.min(row.quantity, cand?.available ?? row.quantity);
    const { error } = await createDeliveryContractLink({
      organizationId: organizationId!,
      contractProductId,
      quantity: qty,
      stockItemId: row.stockItemId,
      deliveryRouteOutId: row.routeId,
      deliveredAt: row.routeDate,
      productionId: row.productionId,
      sourceMemberName: row.memberName,
    });
    if (error) throw new Error(error.message);
  };

  const handleLinkOne = async (row: PendingRouteDelivery) => {
    const cpId = selection[row.itemId];
    if (!cpId) return;
    setBusy(true);
    try {
      await linkRow(row, cpId);
      toast({ title: 'Entrega vinculada ao contrato' });
      await load();
    } catch (e: any) {
      toast({ title: 'Falha ao vincular', description: e.message, variant: 'destructive' });
    } finally {
      setBusy(false);
    }
  };

  const handleLinkAllSuggested = async () => {
    const targets = filtered.filter((r) => r.candidates.length === 1);
    if (targets.length === 0) return;
    setBusy(true);
    let ok = 0;
    const errors: string[] = [];
    for (const row of targets) {
      try {
        await linkRow(row, row.candidates[0].id);
        ok++;
      } catch (e: any) {
        errors.push(`${row.routeCode} · ${row.productType}: ${e.message}`);
      }
    }
    setBusy(false);
    toast({
      title: `${ok} entrega(s) vinculada(s)`,
      description: errors.length ? `Falhas: ${errors.slice(0, 3).join(' | ')}` : undefined,
      variant: errors.length ? 'destructive' : 'default',
    });
    await load();
  };

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <MiniCard label="Entregas sem contrato" value={summary.total} />
        <MiniCard label="1 candidato" value={summary.one} tone="text-green-700" />
        <MiniCard label="Vários candidatos" value={summary.many} tone="text-orange-700" />
        <MiniCard label="Sem candidato" value={summary.none} tone="text-red-700" />
      </div>

      <Card>
        <CardHeader>
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            <CardTitle className="flex items-center gap-2">
              <Truck className="h-5 w-5" /> Entregas de rotas não vinculadas
            </CardTitle>
            <Button onClick={handleLinkAllSuggested} disabled={busy || summary.one === 0}>
              {busy ? <Loader2 className="h-4 w-4 mr-1 animate-spin" /> : <Link2 className="h-4 w-4 mr-1" />}
              Vincular todos sugeridos ({summary.one})
            </Button>
          </div>
          <div className="flex flex-col md:flex-row gap-3 pt-2 md:items-center">
            <Input
              placeholder="Filtrar por rota, produto, ponto ou produtor..."
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
            />
            <div className="flex items-center gap-2 shrink-0">
              <Switch id="only-completed" checked={onlyCompleted} onCheckedChange={setOnlyCompleted} />
              <Label htmlFor="only-completed" className="text-sm">Somente rotas concluídas</Label>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          {loading ? (
            <p className="text-sm text-muted-foreground py-8 text-center">Carregando...</p>
          ) : filtered.length === 0 ? (
            <div className="text-center py-8 text-sm text-muted-foreground flex flex-col items-center gap-2">
              <CheckCircle2 className="h-8 w-8 text-green-500" />
              Todas as entregas de rota estão vinculadas a contratos.
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Rota</TableHead>
                  <TableHead>Data</TableHead>
                  <TableHead>Produto</TableHead>
                  <TableHead>Qtd.</TableHead>
                  <TableHead>Ponto de entrega</TableHead>
                  <TableHead>Contrato</TableHead>
                  <TableHead>Ação</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filtered.map((r) => (
                  <TableRow key={r.itemId}>
                    <TableCell className="font-medium">
                      {r.routeCode}
                      {r.routeStatus !== 'completed' && (
                        <Badge variant="outline" className="ml-2 text-[10px]">{r.routeStatus}</Badge>
                      )}
                    </TableCell>
                    <TableCell>{dateBR(r.routeDate)}</TableCell>
                    <TableCell>
                      {r.productType}
                      <div className="text-xs text-muted-foreground">{r.memberName}</div>
                    </TableCell>
                    <TableCell>{r.quantity} {r.unit}</TableCell>
                    <TableCell>{r.deliveryPoint}</TableCell>
                    <TableCell className="min-w-[220px]">
                      {r.candidates.length === 0 ? (
                        <Badge variant="destructive">Sem contrato compatível</Badge>
                      ) : (
                        <Select
                          value={selection[r.itemId] || ''}
                          onValueChange={(v) => setSelection((s) => ({ ...s, [r.itemId]: v }))}
                        >
                          <SelectTrigger>
                            <SelectValue placeholder="Selecionar contrato" />
                          </SelectTrigger>
                          <SelectContent>
                            {r.candidates.map((c) => (
                              <SelectItem key={c.id} value={c.id}>
                                {c.contract_name} — disp {c.available} {c.unit}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      )}
                    </TableCell>
                    <TableCell>
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={busy || !selection[r.itemId]}
                        onClick={() => handleLinkOne(r)}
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
    </div>
  );
};

const MiniCard: React.FC<{ label: string; value: number; tone?: string }> = ({ label, value, tone }) => (
  <Card>
    <CardContent className="p-4">
      <div className="text-xs text-muted-foreground">{label}</div>
      <div className={`text-2xl font-bold ${tone || ''}`}>{value}</div>
    </CardContent>
  </Card>
);

export default RouteDeliveriesReconciliation;
