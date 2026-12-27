import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { repasse, useDescontos, type Desconto } from '@/hooks/useRepasse';
import { useOrganizationId } from '@/hooks/useOrganizationId';
import { brl } from '@/lib/compras';
import { formatDateBR } from '@/utils/dateUtils';
import { useAcao } from './useAcao';

/** Registro de todos os descontos, inclusive os desfeitos. */
export function DescontosFeitos() {
  const { data } = useDescontos(useOrganizationId());
  const { executar, erro, ocupado } = useAcao();
  if (!data?.length) return null;
  const desfazer = (d: Desconto) => {
    if (confirm(`Desfazer o desconto de ${brl(Number(d.amount))}? A dívida volta a ficar em aberto e a cooperativa passa a dever esse valor a ${d.members?.name ?? 'o cooperado'}: entra uma saída hoje no Fluxo de Caixa.`)) void executar(() => repasse.desfazerDescontos([d.id]), 'Desconto desfeito');
  };
  return (
    <Card>
      <CardHeader><CardTitle className="text-lg">Descontos feitos nos repasses</CardTitle><CardDescription>{data.length === 200 ? 'Os 200 mais recentes.' : 'Cada desconto fica registrado, mesmo quando é desfeito.'}</CardDescription></CardHeader>
      <CardContent className="space-y-4">
        {erro && <p role="alert" className="rounded-md bg-red-100 p-3 text-sm text-red-800">{erro}</p>}
        <Table className="[&_td]:px-2 [&_th]:px-2">
          <TableHeader><TableRow><TableHead>Data</TableHead><TableHead>Cooperado</TableHead><TableHead>Desconto</TableHead><TableHead>Entrega</TableHead><TableHead className="text-right">Valor</TableHead><TableHead /></TableRow></TableHeader>
          <TableBody>{data.map((d) => (
            <TableRow key={d.id} className={d.undone_at ? 'text-muted-foreground' : ''}>
              <TableCell>{formatDateBR(d.created_at)}</TableCell><TableCell className="font-semibold">{d.members?.name}</TableCell><TableCell>{d.description}</TableCell>
              <TableCell>{[d.member_payments?.member_production?.product_type, d.member_payments?.delivery_routes?.route_name].filter(Boolean).join(' · ')}</TableCell>
              <TableCell className={`whitespace-nowrap text-right font-semibold ${d.undone_at ? 'line-through' : ''}`}>{brl(Number(d.amount))}</TableCell>
              <TableCell className="text-right">{d.undone_at ? <span className="text-xs">Desfeito em {formatDateBR(d.undone_at)}</span> : <Button size="sm" variant="outline" disabled={ocupado} aria-label={`Desfazer desconto de ${d.members?.name}: ${d.description}`} onClick={() => desfazer(d)}>Desfazer</Button>}</TableCell>
            </TableRow>))}</TableBody>
        </Table>
      </CardContent>
    </Card>
  );
}
