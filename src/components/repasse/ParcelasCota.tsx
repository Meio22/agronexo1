import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { StatusPill } from '@/components/ui/StatusPill';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { BUCKET_COMPROVANTES, descontosAtivos, repasse, type Cota, type ParcelaCompleta } from '@/hooks/useRepasse';
import { brl } from '@/lib/compras';
import { FORMAS_PAGAMENTO, situacaoParcela, SITUACOES } from '@/lib/cota';
import { dataBR } from '@/lib/vendas';
import { openStorageFile } from '@/utils/fileUpload';
import { useAcao } from './useAcao';

/** As parcelas de um cooperado, com o que dá para fazer em cada uma. */
export function ParcelasCota({ cota, hoje }: { cota: Cota; hoje: string }) {
  const { executar, erro, ocupado } = useAcao();
  const nome = cota.members?.name ?? 'o cooperado';
  const desfazer = (p: ParcelaCompleta) => {
    const ds = descontosAtivos(p.member_payment_discounts), pagaDireto = p.status === 'paid' && p.payment_method !== 'repasse';
    if (pagaDireto) {
      const juntas = p.cash_inflow_id ? cota.cooperative_quota_payments.filter((x) => x.cash_inflow_id === p.cash_inflow_id).length : 1;
      if (confirm(`Desfazer este pagamento?${juntas > 1 ? ` As ${juntas} parcelas quitadas por ele voltam a ficar em aberto.` : ''}${p.cash_inflow_id ? ' A receita sai do Fluxo de Caixa.' : ''}`)) void executar(() => repasse.desfazerCota(p.id), 'Pagamento desfeito');
    } else if (confirm(`Desfazer o desconto de ${brl(Number(p.discounted_amount))}? A parcela volta a ficar em aberto e a cooperativa passa a dever esse valor a ${nome}: entra uma saída hoje no Fluxo de Caixa.`)) void executar(() => repasse.desfazerDescontos(ds.map((d) => d.id)), 'Desconto desfeito');
  };
  return (
    <div className="space-y-3">
      {erro && <p role="alert" className="rounded-md bg-red-100 p-3 text-sm text-red-800">{erro}</p>}
      <Table className="[&_td]:px-2 [&_td]:py-2 [&_th]:px-2">
        <TableHeader><TableRow><TableHead>Parcela</TableHead><TableHead>Vencimento</TableHead><TableHead className="text-right">Valor</TableHead><TableHead>Situação</TableHead><TableHead>Pagamento</TableHead><TableHead /></TableRow></TableHeader>
        <TableBody>
          {cota.cooperative_quota_payments.map((p) => {
            const s = SITUACOES[situacaoParcela(p, hoje)], aberta = p.status !== 'paid', parcial = aberta && Number(p.discounted_amount) > 0, rotulo = `parcela ${p.installment_number}`;
            return (
              <TableRow key={p.id}>
                <TableCell className="whitespace-nowrap">{p.installment_number}ª{p.notes && <div className="text-xs text-muted-foreground">{p.notes}</div>}</TableCell>
                <TableCell className="whitespace-nowrap">{aberta
                  ? <Input key={p.due_date} type="date" className="h-9 w-[150px]" aria-label={`Vencimento da ${rotulo}`} defaultValue={p.due_date} disabled={ocupado} onBlur={(e) => { const v = e.target.value; if (v && v !== p.due_date) void executar(() => repasse.mudarVencimento(p.id, v), 'Vencimento atualizado'); }} />
                  : dataBR(p.due_date)}</TableCell>
                <TableCell className="whitespace-nowrap text-right font-semibold">{brl(Number(p.amount))}</TableCell>
                <TableCell><StatusPill tone={s.tone}>{s.nome}</StatusPill>{p.status === 'descontar' && <div className="mt-1 text-xs text-muted-foreground">{parcial ? `${brl(Number(p.discounted_amount))} já descontados; o resto fica para o próximo repasse` : 'Descontar no próximo repasse'}</div>}</TableCell>
                <TableCell className="text-sm">{p.payment_date ? `${dataBR(p.payment_date)} · ${FORMAS_PAGAMENTO[p.payment_method ?? ''] ?? p.payment_method ?? ''}` : '–'}
                  {p.payment_proof_file_path && <button type="button" className="ml-2 text-primary underline" onClick={() => void openStorageFile(BUCKET_COMPROVANTES, p.payment_proof_file_path!)}>Comprovante</button>}</TableCell>
                <TableCell className="whitespace-nowrap text-right">
                  {aberta && !parcial && <Button size="sm" variant="outline" disabled={ocupado} aria-label={`${p.status === 'descontar' ? 'Não descontar' : 'Descontar no repasse'}: ${rotulo}`} onClick={() => void executar(() => repasse.marcarParcela(p.id, p.status === 'descontar' ? 'pending' : 'descontar'), p.status === 'descontar' ? 'Desconto desmarcado' : 'Marcada para descontar no próximo repasse')}>{p.status === 'descontar' ? 'Não descontar' : 'Descontar no repasse'}</Button>}
                  {(!aberta || parcial) && <Button size="sm" variant="outline" disabled={ocupado} aria-label={`Desfazer: ${rotulo}`} onClick={() => desfazer(p)}>{parcial ? 'Desfazer desconto' : 'Desfazer'}</Button>}
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    </div>
  );
}
