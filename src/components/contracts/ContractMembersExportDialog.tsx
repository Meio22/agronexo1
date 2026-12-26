import React, { useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Checkbox } from '@/components/ui/checkbox';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { FileSpreadsheet, Loader2 } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { useContractMembersReport, DeliveryRow } from '@/hooks/useContractMembersReport';
import { exportMultiSheetXLSX, ExportColumn } from '@/utils/xlsxExport';

const toDate = (v: string) => {
  if (!v) return null;
  const [y, m, d] = v.slice(0, 10).split('-').map(Number);
  if (!y || !m || !d) return null;
  return new Date(y, m - 1, d);
};

export default function ContractMembersExportDialog({
  contracts = [],
}: {
  contracts?: { id: string; name: string; is_active?: boolean; delivered_at?: string | null }[];
}) {
  const [open, setOpen] = useState(false);
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [contractId, setContractId] = useState('all');
  const [onlyActive, setOnlyActive] = useState(false);
  const { toast } = useToast();
  const { data: rows = [], isLoading } = useContractMembersReport();

  const activeIds = useMemo(
    () => new Set(contracts.filter((c) => c.is_active && !c.delivered_at).map((c) => c.id)),
    [contracts],
  );

  const filtered = useMemo(
    () =>
      rows.filter((r) => {
        if (contractId !== 'all' && r.contractId !== contractId) return false;
        if (onlyActive && !activeIds.has(r.contractId)) return false;
        if (startDate && r.date < startDate) return false;
        if (endDate && r.date > endDate) return false;
        return true;
      }),
    [rows, contractId, onlyActive, startDate, endDate, activeIds],
  );

  const handleExport = () => {
    if (filtered.length === 0) {
      toast({ title: 'Nada para exportar', description: 'Nenhuma entrega no filtro selecionado.', variant: 'destructive' });
      return;
    }

    // Aba 1 - resumo por membro
    const byMember = new Map<string, DeliveryRow[]>();
    filtered.forEach((r) => byMember.set(r.memberKey, [...(byMember.get(r.memberKey) || []), r]));

    const summaryCols: ExportColumn[] = [
      { header: 'Membro', dataKey: 'member', width: 30 },
      { header: 'CPF', dataKey: 'cpf', width: 16 },
      { header: 'Matrícula', dataKey: 'reg', width: 12 },
      { header: 'Comunidade', dataKey: 'community', width: 24 },
      { header: 'Quantidade entregue', dataKey: 'qty', width: 24 },
      { header: 'Entregas', dataKey: 'count', width: 12 },
      { header: 'Contratos', dataKey: 'contracts', width: 12 },
      { header: 'Valor total', dataKey: 'value', type: 'currency', width: 18 },
    ];

    const summaryRows = Array.from(byMember.values())
      .map((list) => {
        const byUnit = new Map<string, number>();
        list.forEach((r) => byUnit.set(r.unit, (byUnit.get(r.unit) || 0) + r.quantity));
        const first = list[0];
        return [
          first.memberName,
          first.cpf || '-',
          first.registration || '-',
          first.community || '-',
          Array.from(byUnit.entries())
            .map(([u, q]) => `${q.toLocaleString('pt-BR')} ${u}`)
            .join(' | '),
          list.length,
          new Set(list.map((r) => r.contractId)).size,
          list.reduce((s, r) => s + r.value, 0),
        ];
      })
      .sort((a, b) => String(a[0]).localeCompare(String(b[0])));

    summaryRows.push([
      'TOTAL',
      '',
      '',
      '',
      '',
      filtered.length,
      new Set(filtered.map((r) => r.contractId)).size,
      filtered.reduce((s, r) => s + r.value, 0),
    ]);

    // Aba 2 - membro por contrato
    const byMemberContract = new Map<string, DeliveryRow[]>();
    filtered.forEach((r) => {
      const k = `${r.contractId}::${r.memberKey}`;
      byMemberContract.set(k, [...(byMemberContract.get(k) || []), r]);
    });

    const perContractCols: ExportColumn[] = [
      { header: 'Contrato', dataKey: 'contract', width: 30 },
      { header: 'Tipo', dataKey: 'type', width: 14 },
      { header: 'Membro', dataKey: 'member', width: 30 },
      { header: 'CPF', dataKey: 'cpf', width: 16 },
      { header: 'Quantidade', dataKey: 'qty', width: 24 },
      { header: 'Entregas', dataKey: 'count', width: 12 },
      { header: 'Primeira entrega', dataKey: 'first', type: 'date', width: 16 },
      { header: 'Última entrega', dataKey: 'last', type: 'date', width: 16 },
      { header: 'Valor', dataKey: 'value', type: 'currency', width: 18 },
    ];

    const perContractRows = Array.from(byMemberContract.values())
      .map((list) => {
        const byUnit = new Map<string, number>();
        list.forEach((r) => byUnit.set(r.unit, (byUnit.get(r.unit) || 0) + r.quantity));
        const dates = list.map((r) => r.date).filter(Boolean).sort();
        const first = list[0];
        return [
          first.contractName,
          first.contractType,
          first.memberName,
          first.cpf || '-',
          Array.from(byUnit.entries())
            .map(([u, q]) => `${q.toLocaleString('pt-BR')} ${u}`)
            .join(' | '),
          list.length,
          toDate(dates[0]),
          toDate(dates[dates.length - 1]),
          list.reduce((s, r) => s + r.value, 0),
        ];
      })
      .sort(
        (a, b) =>
          String(a[0]).localeCompare(String(b[0])) || String(a[2]).localeCompare(String(b[2])),
      );

    perContractRows.push([
      'TOTAL',
      '',
      '',
      '',
      '',
      filtered.length,
      null,
      null,
      filtered.reduce((s, r) => s + r.value, 0),
    ]);

    // Aba 3 - detalhado
    const detailCols: ExportColumn[] = [
      { header: 'Data', dataKey: 'date', type: 'date', width: 14 },
      { header: 'Contrato', dataKey: 'contract', width: 30 },
      { header: 'Membro', dataKey: 'member', width: 30 },
      { header: 'Produto', dataKey: 'product', width: 24 },
      { header: 'Unidade', dataKey: 'unit', width: 10 },
      { header: 'Quantidade', dataKey: 'qty', width: 14 },
      { header: 'Origem', dataKey: 'origin', width: 16 },
      { header: 'Valor unitário', dataKey: 'vpu', type: 'currency', width: 16 },
      { header: 'Valor', dataKey: 'value', type: 'currency', width: 18 },
    ];

    const detailRows: any[][] = filtered.map((r) => [
      toDate(r.date),
      r.contractName,
      r.memberName,
      r.product,
      r.unit,
      r.quantity,
      r.origin === 'rota' ? 'Rota de saída' : 'Produção',
      r.valuePerUnit,
      r.value,
    ]);

    detailRows.push([
      null,
      'TOTAL',
      '',
      '',
      '',
      filtered.reduce((s, r) => s + r.quantity, 0),
      '',
      null,
      filtered.reduce((s, r) => s + r.value, 0),
    ]);

    exportMultiSheetXLSX(`membros-contratos-${new Date().toISOString().slice(0, 10)}`, [
      { name: 'Resumo por membro', title: 'Resumo por membro', columns: summaryCols, rows: summaryRows },
      { name: 'Membro por contrato', title: 'Membro por contrato', columns: perContractCols, rows: perContractRows },
      { name: 'Detalhado', title: 'Entregas detalhadas', columns: detailCols, rows: detailRows },
    ]);

    toast({ title: 'Planilha gerada', description: `${filtered.length} entrega(s) exportada(s).` });
    setOpen(false);
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="outline">
          <FileSpreadsheet className="mr-2 h-4 w-4" />
          Exportar planilha de membros
        </Button>
      </DialogTrigger>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Planilha de membros e valores</DialogTitle>
          <DialogDescription>
            Gera um arquivo Excel com o total recebido por cada membro, por contrato e detalhado.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div>
            <Label className="text-xs">Contrato</Label>
            <Select value={contractId} onValueChange={setContractId}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Todos os contratos</SelectItem>
                {contracts.map((c) => (
                  <SelectItem key={c.id} value={c.id}>
                    {c.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label className="text-xs">De</Label>
              <Input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} />
            </div>
            <div>
              <Label className="text-xs">Até</Label>
              <Input type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} />
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Checkbox
              id="only-active"
              checked={onlyActive}
              onCheckedChange={(v) => setOnlyActive(!!v)}
            />
            <Label htmlFor="only-active" className="text-sm font-normal">
              Somente contratos ativos
            </Label>
          </div>

          <p className="text-xs text-muted-foreground">
            {isLoading ? 'Carregando entregas...' : `${filtered.length} entrega(s) no filtro selecionado.`}
          </p>

          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setOpen(false)}>
              Cancelar
            </Button>
            <Button onClick={handleExport} disabled={isLoading}>
              {isLoading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <FileSpreadsheet className="mr-2 h-4 w-4" />}
              Gerar planilha
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
