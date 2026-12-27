import { Link } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { StatusPill } from '@/components/ui/StatusPill';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { compras } from '@/hooks/useCompras';
import { descontosAtivos, repasse, useComprasDevidas, type AdesaoDevida } from '@/hooks/useRepasse';
import { useOrganizationId } from '@/hooks/useOrganizationId';
import { brl, qtd } from '@/lib/compras';
import { somar } from '@/lib/cota';
import { Kpi } from './Kpi';
import { useAcao } from './useAcao';

const SITUACAO = { pendente: ['Em aberto', 'warn'], descontar: ['Descontar no repasse', 'warn'], pago: ['Pago', 'ok'], descontado: ['Descontado no repasse', 'ok'] } as const;

export function ComprasReceber() {
  const { data, error, isLoading } = useComprasDevidas(useOrganizationId());
  const { executar, erro, ocupado } = useAcao();
  if (error) return <p role="alert" className="rounded-md bg-red-100 p-3 text-sm text-red-800">Não foi possível carregar as compras: {(error as Error).message}</p>;
  if (isLoading || !data) return <p className="text-sm text-muted-foreground">Carregando compras…</p>;

  const aberta = (a: AdesaoDevida) => a.payment_status === 'pendente' || a.payment_status === 'descontar';
  const resto = (a: AdesaoDevida) => somar([Number(a.amount_due), -Number(a.discounted_amount)], (n) => n);
  const abertas = data.filter(aberta), linhas = [...abertas, ...data.filter((a) => !aberta(a))];
  const marcar = (a: AdesaoDevida, payment_status: string, ok: string) => void executar(() => compras.mudarAdesao(a.id, { payment_status }), ok);
  const desfazer = (a: AdesaoDevida) => {
    const nome = a.members?.name ?? 'o cooperado', parcial = Number(a.discounted_amount) > 0;
    if (a.payment_status === 'pago') return marcar(a, parcial ? 'descontar' : 'pendente', 'Pagamento desfeito');
    if (confirm(`Desfazer o desconto de ${brl(Number(a.discounted_amount))}? A dívida volta a ficar em aberto e a cooperativa passa a dever esse valor a ${nome}: entra uma saída hoje no Fluxo de Caixa.`)) void executar(() => repasse.desfazerDescontos(descontosAtivos(a.member_payment_discounts).map((d) => d.id)), 'Desconto desfeito');
  };
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <Kpi titulo="A receber dos cooperados" valor={brl(somar(abertas, resto))} detalhe={`${abertas.length} ${abertas.length === 1 ? 'pedido em aberto' : 'pedidos em aberto'}`} />
        <Kpi titulo="Pago" valor={brl(somar(data.filter((a) => a.payment_status === 'pago'), resto))} detalhe="direto pelos cooperados" />
        <Kpi titulo="Descontado nos repasses" valor={brl(somar(data, (a) => a.discounted_amount))} detalhe="retido do valor das entregas" />
      </div>
      <Card>
        <CardHeader><CardTitle className="text-lg">Quanto cada cooperado deve</CardTitle><CardDescription>Compras coletivas com fornecedor definido, com a parte do frete.</CardDescription></CardHeader>
        <CardContent className="space-y-4">
          {erro && <p role="alert" className="rounded-md bg-red-100 p-3 text-sm text-red-800">{erro}</p>}
          {!linhas.length ? <p className="text-sm text-muted-foreground">Nenhuma compra coletiva com fornecedor definido ainda.</p> : (
            <Table className="[&_td]:px-2 [&_th]:px-2">
              <TableHeader><TableRow><TableHead>Cooperado</TableHead><TableHead>Compra</TableHead><TableHead className="text-right">Pedido</TableHead><TableHead className="text-right">Valor</TableHead><TableHead>Situação</TableHead><TableHead /></TableRow></TableHeader>
              <TableBody>{linhas.map((a) => {
                const nome = a.members?.name ?? 'Cooperado', [texto, tone] = SITUACAO[a.payment_status as keyof typeof SITUACAO] ?? SITUACAO.pendente, parcial = Number(a.discounted_amount) > 0, em = `${nome}, ${a.purchase_campaigns.name}`;
                return (
                  <TableRow key={a.id}>
                    <TableCell className="font-semibold">{nome}</TableCell>
                    <TableCell><Link className="text-primary underline" to={`/compras-coletivas?compra=${a.campaign_id}`}>{a.purchase_campaigns.name}</Link></TableCell>
                    <TableCell className="whitespace-nowrap text-right">{qtd(Number(a.quantity), a.purchase_campaigns.unit)}</TableCell>
                    <TableCell className="whitespace-nowrap text-right font-semibold">{brl(Number(a.amount_due))}{parcial && a.payment_status !== 'descontado' && <div className="text-xs font-normal text-muted-foreground">{brl(Number(a.discounted_amount))} já descontados</div>}</TableCell>
                    <TableCell><StatusPill tone={tone}>{texto}</StatusPill></TableCell>
                    <TableCell><div className="flex flex-wrap justify-end gap-2">
                      {aberta(a) && <Button size="sm" disabled={ocupado} aria-label={`Registrar pagamento: ${em}`} onClick={() => marcar(a, 'pago', 'Pagamento registrado')}>Registrar pagamento</Button>}
                      {a.payment_status === 'pendente' && <Button size="sm" variant="outline" disabled={ocupado} aria-label={`Descontar no repasse: ${em}`} onClick={() => marcar(a, 'descontar', 'Será descontado no próximo repasse')}>Descontar no repasse</Button>}
                      {a.payment_status === 'descontar' && !parcial && <Button size="sm" variant="outline" disabled={ocupado} aria-label={`Não descontar: ${em}`} onClick={() => marcar(a, 'pendente', 'Desconto desmarcado')}>Não descontar</Button>}
                      {(!aberta(a) || parcial) && <Button size="sm" variant="outline" disabled={ocupado} aria-label={`Desfazer: ${em}`} onClick={() => desfazer(a)}>{parcial && a.payment_status !== 'pago' ? 'Desfazer desconto' : 'Desfazer'}</Button>}
                    </div></TableCell>
                  </TableRow>);
              })}</TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
