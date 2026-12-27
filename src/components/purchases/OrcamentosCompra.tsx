import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { StatusPill } from '@/components/ui/StatusPill';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Textarea } from '@/components/ui/textarea';
import { FileText, Plus, Trash2 } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { BUCKET_ORCAMENTOS, compras, useGravarCompra } from '@/hooks/useCompras';
import { brl, economia, etapaDe, menorTotal, qtd, totalOrcamento, type Compra, type Orcamento } from '@/lib/compras';
import { numero } from '@/lib/vendas';
import { openStorageFile } from '@/utils/fileUpload';
import { cn } from '@/lib/utils';

const VAZIO = { fornecedor: '', contato: '', preco: '', frete: '', prazo: '', pagamento: '', obs: '' };
interface Props { compra: Compra; orcamentos: Orcamento[]; volume: number }

export function OrcamentosCompra({ compra: c, orcamentos, volume }: Props) {
  const { toast } = useToast();
  const gravar = useGravarCompra();
  const [novo, setNovo] = useState(false);
  const [f, setF] = useState(VAZIO);
  const [arquivo, setArquivo] = useState<File | null>(null);
  const [escolhido, setEscolhido] = useState<Orcamento | null>(null);
  const [motivo, setMotivo] = useState('');
  const [erro, setErro] = useState('');

  const etapa = etapaDe(c.status), aberto = etapa === 'orcamento' || etapa === 'adesao';
  const menor = orcamentos.length ? menorTotal(orcamentos, volume) : 0;
  const linhas = orcamentos.map((o) => ({ o, total: totalOrcamento(o, volume) })).sort((a, b) => a.total - b.total);
  const naoMenor = !!escolhido && totalOrcamento(escolhido, volume) > menor;

  const executar = async (acao: () => Promise<unknown>, ok: string) => {
    setErro('');
    try { await gravar.mutateAsync(acao); toast({ title: ok }); return true; } catch (e) { setErro((e as Error).message); return false; }
  };
  const salvar = async (e: React.FormEvent) => {
    e.preventDefault();
    const preco = numero(f.preco), frete = numero(f.frete), prazo = f.prazo.trim() ? Number(f.prazo) : null;
    const falta = f.fornecedor.trim().length < 2 ? 'Informe o fornecedor.' : !(preco >= 0.01) ? 'Informe o preço por unidade.' : !(frete >= 0) ? 'Confira o valor do frete.'
      : prazo !== null && !(Number.isInteger(prazo) && prazo >= 0) ? 'O prazo é em dias inteiros.' : arquivo && arquivo.size > 10 * 1024 * 1024 ? 'O arquivo passa de 10 MB.' : '';
    if (falta) { setErro(falta); return; }
    const ok = await executar(() => compras.adicionarOrcamento(c, {
      supplier_name: f.fornecedor.trim(), supplier_contact: f.contato.trim() || null, unit_price: preco, freight: frete, delivery_days: prazo, payment_terms: f.pagamento.trim() || null, notes: f.obs.trim() || null,
    }, arquivo), 'Orçamento salvo');
    if (ok) { setF(VAZIO); setArquivo(null); setNovo(false); }
  };
  const confirmar = async () => {
    if (naoMenor && !motivo.trim()) { setErro('Informe o motivo da escolha.'); return; }
    if (await executar(() => compras.escolher(escolhido!.id, motivo), 'Fornecedor definido')) setEscolhido(null);
  };
  const campo = (k: keyof typeof VAZIO, rotulo: string, extra: React.ComponentProps<typeof Input> = {}) => (
    <div className="space-y-2"><Label htmlFor={`orc-${k}`}>{rotulo}</Label><Input id={`orc-${k}`} value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })} {...extra} /></div>
  );
  const alerta = erro && <p role="alert" className="rounded-md bg-red-100 p-3 text-sm text-red-800">{erro}</p>;

  return (
    <Card id="orcamentos">
      <CardHeader className="flex-row flex-wrap items-start justify-between gap-3 space-y-0">
        <div className="space-y-1.5">
          <CardTitle className="text-lg">Orçamentos</CardTitle>
          <CardDescription>Total = preço × {qtd(volume, c.unit)} + frete.{aberto && orcamentos.length < 3 && ' Recomendamos juntar pelo menos três antes de escolher.'}{etapa === 'adesao' && ' Os totais mudam conforme as adesões.'}</CardDescription>
        </div>
        {aberto && !novo && <Button variant="outline" onClick={() => { setErro(''); setNovo(true); }}><Plus className="mr-2 h-4 w-4" /> Adicionar orçamento</Button>}
      </CardHeader>
      <CardContent className="space-y-4">
        {novo && aberto && (
          <form noValidate onSubmit={salvar} className="space-y-4 rounded-lg border p-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {campo('fornecedor', 'Fornecedor')}
              {campo('contato', 'Contato (opcional)')}
              {campo('preco', `Preço por ${c.unit} (R$)`, { inputMode: 'decimal' })}
              {campo('frete', 'Frete total (R$)', { inputMode: 'decimal', placeholder: '0,00' })}
              {campo('prazo', 'Prazo de entrega (dias)', { inputMode: 'numeric' })}
              {campo('pagamento', 'Pagamento', { placeholder: 'Ex.: à vista, 30 dias', list: 'orc-pagamentos' })}
              <datalist id="orc-pagamentos">{['à vista', '28 dias', '30 dias', '30/60 dias'].map((x) => <option key={x} value={x} />)}</datalist>
              <div className="space-y-2 sm:col-span-2"><Label htmlFor="orc-arq">Arquivo do orçamento (opcional)</Label><Input id="orc-arq" type="file" accept=".pdf,.jpg,.jpeg,.png,.xlsx,.xls,.doc,.docx" onChange={(e) => setArquivo(e.target.files?.[0] ?? null)} /></div>
            </div>
            {campo('obs', 'Observações (opcional)')}
            <div className="flex gap-2"><Button type="submit" disabled={gravar.isPending}>{gravar.isPending ? 'Salvando...' : 'Salvar orçamento'}</Button><Button type="button" variant="outline" onClick={() => { setNovo(false); setErro(''); }}>Cancelar</Button></div>
          </form>
        )}
        {!escolhido && alerta}
        {!linhas.length ? <p className="text-sm text-muted-foreground">Nenhum orçamento ainda.</p> : (
          <Table className="[&_td]:px-2 [&_th]:px-2">
            <TableHeader><TableRow>
              <TableHead>Fornecedor</TableHead><TableHead className="text-right">Preço</TableHead><TableHead className="text-right">Frete</TableHead><TableHead className="text-right">Total</TableHead>
              <TableHead className="text-right">Por unidade</TableHead><TableHead>Prazo e pagamento</TableHead><TableHead className="text-right">Economia</TableHead><TableHead />
            </TableRow></TableHeader>
            <TableBody>
              {linhas.map(({ o, total }) => {
                const eco = volume ? economia(c.estimated_price, volume, total) : null;
                return (
                  <TableRow key={o.id} className={cn(o.is_winner && 'bg-primary/5')}>
                    <TableCell>
                      <b>{o.supplier_name}</b>
                      {(o.supplier_contact || o.notes) && <div className="text-xs text-muted-foreground">{[o.supplier_contact, o.notes].filter(Boolean).join(' · ')}</div>}
                      <div className="mt-1 flex flex-wrap items-center gap-1">
                        {o.is_winner && <StatusPill tone="ok">Escolhido</StatusPill>}
                        {volume > 0 && total === menor && <StatusPill tone="neutral">Menor custo total</StatusPill>}
                        {o.file_path && <Button variant="link" size="sm" className="h-auto p-0 text-xs" title={o.file_name ?? undefined} onClick={() => openStorageFile(BUCKET_ORCAMENTOS, o.file_path!).catch((e) => setErro((e as Error).message))}><FileText className="mr-1 h-3 w-3" />Ver arquivo</Button>}
                      </div>
                    </TableCell>
                    <TableCell className="whitespace-nowrap text-right">{brl(Number(o.unit_price))}</TableCell>
                    <TableCell className="whitespace-nowrap text-right">{Number(o.freight) ? brl(Number(o.freight)) : 'grátis'}</TableCell>
                    <TableCell className="whitespace-nowrap text-right font-semibold">{volume ? brl(total) : '–'}</TableCell>
                    <TableCell className="whitespace-nowrap text-right">{volume ? brl(total / volume) : '–'}</TableCell>
                    <TableCell className="text-sm">{o.delivery_days != null ? `${o.delivery_days} dias` : 'sem prazo'}<div className="text-xs text-muted-foreground">{o.payment_terms || 'pagamento não informado'}</div></TableCell>
                    <TableCell className={cn('whitespace-nowrap text-right', eco !== null && eco < 0 && 'text-destructive')}>{eco === null ? '–' : brl(eco)}</TableCell>
                    <TableCell className="whitespace-nowrap text-right">
                      {etapa === 'orcamento' && <Button size="sm" variant={total === menor ? 'default' : 'outline'} disabled={gravar.isPending || !volume} onClick={() => { setErro(''); setMotivo(''); setEscolhido(o); }}>Escolher</Button>}
                      {aberto && <Button size="sm" variant="ghost" aria-label={`Excluir orçamento de ${o.supplier_name}`} disabled={gravar.isPending} onClick={() => confirm(`Excluir o orçamento de ${o.supplier_name}?`) && void executar(() => compras.removerOrcamento(o), 'Orçamento excluído')}><Trash2 className="h-4 w-4" /></Button>}
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        )}
      </CardContent>

      <Dialog open={!!escolhido} onOpenChange={(o) => { if (!o) { setEscolhido(null); setErro(''); } }}>
        <DialogContent>
          {escolhido && (
            <>
              <DialogHeader>
                <DialogTitle>Escolher {escolhido.supplier_name}</DialogTitle>
                <DialogDescription>Total de {brl(totalOrcamento(escolhido, volume))}, dividido entre os cooperados conforme a quantidade de cada um.{naoMenor && ` Há um orçamento ${brl(totalOrcamento(escolhido, volume) - menor)} mais barato.`}</DialogDescription>
              </DialogHeader>
              <div className="space-y-2">
                <Label htmlFor="orc-motivo">Motivo da escolha{naoMenor ? '' : ' (opcional)'}</Label>
                <Textarea id="orc-motivo" rows={2} maxLength={500} value={motivo} onChange={(e) => setMotivo(e.target.value)} placeholder="Ex.: prazo menor, condição de pagamento" />
              </div>
              {alerta}
              <DialogFooter className="gap-2"><Button variant="outline" onClick={() => { setEscolhido(null); setErro(''); }}>Voltar</Button><Button disabled={gravar.isPending} onClick={() => void confirmar()}>Definir fornecedor</Button></DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>
    </Card>
  );
}
