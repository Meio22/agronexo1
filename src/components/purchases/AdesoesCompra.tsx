import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Trash2 } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { compras, useCooperadosAtivos, useGravarCompra } from '@/hooks/useCompras';
import { brl, erroDaQuantidade, etapaDe, PAGAMENTOS, qtd, type Adesao, type Compra } from '@/lib/compras';
import { dataBR, numero, texto } from '@/lib/vendas';

const CAMPO = 'h-10 w-full rounded-md border border-input bg-background px-3 text-sm';
interface Props { compra: Compra; adesoes: Adesao[]; volume: number }

/** Enquanto o lote está aberto, edita as quantidades; com fornecedor definido, mostra o valor e o pagamento de cada um. */
export function AdesoesCompra({ compra: c, adesoes, volume }: Props) {
  const { toast } = useToast();
  const gravar = useGravarCompra();
  const editavel = c.status === 'aberta' || c.status === 'rascunho', definida = etapaDe(c.status) === 'definida';
  const { data: cooperados } = useCooperadosAtivos(c.organization_id, editavel);
  const [membro, setMembro] = useState('');
  const [q, setQ] = useState('');
  const [rascunho, setRascunho] = useState<Record<string, string>>({});
  const [erro, setErro] = useState('');

  const fora = (cooperados ?? []).filter((m) => !adesoes.some((a) => a.member_id === m.id));
  const executar = async (acao: () => Promise<unknown>, ok?: string) => {
    setErro('');
    try { await gravar.mutateAsync(acao); if (ok) toast({ title: ok }); return true; } catch (e) { setErro((e as Error).message); return false; }
  };
  const adicionar = async (e: React.FormEvent) => {
    e.preventDefault();
    const falta = !membro ? 'Escolha o cooperado.' : erroDaQuantidade(numero(q), c);
    if (falta) { setErro(falta); return; }
    if (await executar(() => compras.aderir(c, membro, numero(q)), 'Adesão registrada')) { setMembro(''); setQ(''); }
  };
  const mudar = async (a: Adesao) => {
    const v = rascunho[a.id];
    if (v === undefined) return;
    const n = numero(v);
    if (n !== Number(a.quantity)) {
      const falta = erroDaQuantidade(n, c);
      if (falta) { setErro(`${a.members?.name ?? 'Cooperado'}: ${falta}`); return; }
      if (!(await executar(() => compras.mudarAdesao(a.id, { quantity: n }), 'Quantidade atualizada'))) return;
    } else setErro('');
    setRascunho(({ [a.id]: _, ...resto }) => resto);
  };
  const varejo = Number(c.estimated_price) || 0;
  const recebido = adesoes.reduce((s, a) => s + Math.round(Number(a.payment_status === 'pago' ? a.amount_due : a.discounted_amount) * 100), 0) / 100;

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-lg">{definida ? 'Valor de cada cooperado' : 'Adesões'}</CardTitle>
        <CardDescription>{definida ? `Cada um paga a sua parte do total, com o frete. Já pagos ou descontados: ${brl(recebido)} de ${brl(Number(c.final_total))}.` : editavel ? 'Quem quer participar e quanto. Dá para ajustar até fechar o lote.' : 'Quantidades do lote fechado.'}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {editavel && (fora.length > 0 ? (
          <form noValidate onSubmit={adicionar} className="flex flex-wrap items-end gap-3">
            <div className="min-w-[220px] flex-1 space-y-2 sm:max-w-sm"><Label htmlFor="ad-membro">Cooperado</Label>
              <select id="ad-membro" className={CAMPO} value={membro} onChange={(e) => setMembro(e.target.value)}>
                <option value="">Escolha</option>
                {fora.map((m) => <option key={m.id} value={m.id}>{m.name}{m.registration_number ? ` · ${m.registration_number}` : ''}</option>)}
              </select></div>
            <div className="w-36 space-y-2"><Label htmlFor="ad-q">Quantidade ({c.unit})</Label><Input id="ad-q" inputMode="decimal" value={q} onChange={(e) => setQ(e.target.value)} /></div>
            <Button type="submit" variant="outline" disabled={gravar.isPending}>Adicionar adesão</Button>
          </form>
        ) : cooperados && <p className="text-sm text-muted-foreground">Todos os cooperados ativos já aderiram.</p>)}
        {erro && <p role="alert" className="rounded-md bg-red-100 p-3 text-sm text-red-800">{erro}</p>}
        {!adesoes.length ? <p className="text-sm text-muted-foreground">Nenhuma adesão ainda.</p> : (
          <Table className="[&_td]:px-2 [&_th]:px-2">
            <TableHeader><TableRow>
              <TableHead>Cooperado</TableHead><TableHead className="text-right">Quantidade</TableHead>
              {definida && <><TableHead className="text-right">Valor a pagar</TableHead><TableHead className="text-right">Economia</TableHead><TableHead>Pagamento</TableHead></>}
              {!definida && <TableHead>Observações</TableHead>}{editavel && <TableHead />}
            </TableRow></TableHeader>
            <TableBody>
              {adesoes.map((a) => {
                const nome = a.members?.name ?? 'Cooperado', valor = Number(a.amount_due);
                return (
                  <TableRow key={a.id}>
                    <TableCell><b>{nome}</b><div className="text-xs text-muted-foreground">{[a.members?.registration_number && `Matrícula ${a.members.registration_number}`, a.members?.whatsapp].filter(Boolean).join(' · ')}</div></TableCell>
                    <TableCell className="whitespace-nowrap text-right">{editavel
                      ? <Input className="ml-auto w-24 text-right" inputMode="decimal" aria-label={`Quantidade de ${nome}`} disabled={gravar.isPending} value={rascunho[a.id] ?? texto(Number(a.quantity))} onChange={(e) => setRascunho({ ...rascunho, [a.id]: e.target.value })} onBlur={() => void mudar(a)} onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()} />
                      : qtd(Number(a.quantity), c.unit)}</TableCell>
                    {definida && <>
                      <TableCell className="whitespace-nowrap text-right font-semibold">{brl(valor)}</TableCell>
                      <TableCell className="whitespace-nowrap text-right">{varejo ? brl(Number(a.quantity) * varejo - valor) : '–'}</TableCell>
                      <TableCell>
                        <select className={`${CAMPO} min-w-[170px]`} aria-label={`Pagamento de ${nome}`} disabled={gravar.isPending || a.payment_status === 'descontado'} value={a.payment_status} onChange={(e) => { const payment_status = e.target.value; void executar(() => compras.mudarAdesao(a.id, { payment_status }), 'Pagamento atualizado'); }}>
                          {PAGAMENTOS.filter((p) => p.id === a.payment_status || (p.id !== 'descontado' && (p.id !== 'pendente' || !Number(a.discounted_amount)))).map((p) => <option key={p.id} value={p.id}>{p.nome}</option>)}
                        </select>
                        {Number(a.discounted_amount) > 0 && <div className="mt-1 text-xs text-muted-foreground">{a.payment_status === 'descontado' ? 'Para desfazer, vá em Financeiro, Compras coletivas' : `${brl(Number(a.discounted_amount))} já descontados`}</div>}
                        {a.paid_at && <div className="mt-1 text-xs text-muted-foreground">em {dataBR(a.paid_at)}</div>}
                      </TableCell></>}
                    {!definida && <TableCell className="text-sm text-muted-foreground">{a.notes || '–'}</TableCell>}
                    {editavel && <TableCell className="text-right"><Button size="sm" variant="ghost" aria-label={`Remover adesão de ${nome}`} disabled={gravar.isPending} onClick={() => confirm(`Remover a adesão de ${nome}?`) && void executar(() => compras.removerAdesao(a.id), 'Adesão removida')}><Trash2 className="h-4 w-4" /></Button></TableCell>}
                  </TableRow>
                );
              })}
            </TableBody>
            {definida && <TableFooter><TableRow>
              <TableCell>Total do lote</TableCell><TableCell className="whitespace-nowrap text-right">{qtd(volume, c.unit)}</TableCell><TableCell className="whitespace-nowrap text-right">{brl(adesoes.reduce((s, a) => s + Math.round(Number(a.amount_due) * 100), 0) / 100)}</TableCell>
              <TableCell className="whitespace-nowrap text-right">{varejo ? brl(varejo * volume - Number(c.final_total)) : '–'}</TableCell><TableCell />
            </TableRow></TableFooter>}
          </Table>
        )}
      </CardContent>
    </Card>
  );
}
