import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { repasse, useDividas } from '@/hooks/useRepasse';
import { brl } from '@/lib/compras';
import { somar, sugerirDescontos } from '@/lib/cota';
import { numero, texto } from '@/lib/vendas';
import { useAcao } from './useAcao';

interface Props { rota: string; producao: string; membro: { id: string; name: string }; produto: string; preco: number; logistica: number; taxa: number; valor: number; onClose: () => void }

/** Confirma o pagamento da entrega e escolhe o que descontar dele. */
export function ConfirmarRepasseDialog({ rota, producao, membro, produto, preco, logistica, taxa, valor, onClose }: Props) {
  const { executar, erro, setErro, ocupado } = useAcao();
  const { data: dividas, error, isFetching } = useDividas(membro.id, true);
  const [descontos, setDescontos] = useState<Record<string, string> | null>(null);
  const [arquivo, setArquivo] = useState<File | null>(null);
  // Só sugere depois da leitura nova: a guardada pode ter dívida já quitada
  useEffect(() => {
    if (dividas && !isFetching) setDescontos((d) => d ?? Object.fromEntries(Object.entries(sugerirDescontos(dividas, valor)).map(([id, v]) => [id, texto(v)])));
  }, [dividas, isFetching, valor]);

  const escolhidos = (dividas ?? []).filter((d) => descontos && d.id in descontos).map((d) => ({ ...d, valor: numero(descontos![d.id]) }));
  const total = somar(escolhidos, (d) => d.valor || 0), liquido = somar([valor, -total], (n) => n);
  const alternar = (id: string, saldo: number) => setDescontos((d) => {
    const { [id]: atual, ...resto } = d ?? {};
    return atual !== undefined ? resto : { ...resto, [id]: texto(Math.max(0, Math.min(saldo, liquido))) };
  });
  const confirmar = async () => {
    const ruim = escolhidos.find((d) => !(d.valor > 0 && d.valor <= d.saldo));
    if (ruim) return setErro(`${ruim.nome}: informe um valor de até ${brl(ruim.saldo)}.`);
    if (liquido < 0) return setErro('Os descontos passam do valor da entrega.');
    if (await executar(() => repasse.confirmar(rota, producao, preco, logistica, escolhidos.map(({ tipo, id, valor: v }) => ({ tipo, id, valor: v })), arquivo), `Pagamento de ${brl(liquido)} confirmado para ${membro.name}`)) onClose();
  };
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90vh] w-[95vw] max-w-lg overflow-y-auto">
        <DialogHeader><DialogTitle>Confirmar pagamento</DialogTitle><DialogDescription>{membro.name} · {produto}. Logística de {texto(logistica)}% e taxa de {texto(taxa)}% já retiradas.</DialogDescription></DialogHeader>
        <div className="space-y-4">
          <section className="space-y-2">
            <h3 className="text-sm font-semibold">Descontar deste pagamento</h3>
            {error ? <p role="alert" className="rounded-md bg-red-100 p-3 text-sm text-red-800">Não foi possível ler as dívidas: {(error as Error).message}</p>
              : !dividas || !descontos ? <p className="text-sm text-muted-foreground">Carregando…</p>
              : !dividas.length ? <p className="text-sm text-muted-foreground">Nenhuma cota ou compra em aberto.</p>
              : <ul className="max-h-64 divide-y overflow-y-auto rounded-md border">{dividas.map((d) => {
                const marcado = d.id in descontos;
                return (
                  <li key={d.id} className="flex items-center gap-3 p-3 text-sm">
                    <Checkbox id={`ds-${d.id}`} checked={marcado} onCheckedChange={() => alternar(d.id, d.saldo)} />
                    <label htmlFor={`ds-${d.id}`} className="min-w-0 flex-1 cursor-pointer">{d.nome}<div className="text-xs text-muted-foreground">{[`Deve ${brl(d.saldo)}`, d.detalhe].filter(Boolean).join(' · ')}</div></label>
                    {marcado && <Input className="h-9 w-24 text-right" inputMode="decimal" aria-label={`Valor a descontar: ${d.nome}`} value={descontos[d.id]} onChange={(e) => setDescontos({ ...descontos, [d.id]: e.target.value })} />}
                  </li>);
              })}</ul>}
          </section>
          <dl className="grid grid-cols-[1fr_auto] gap-y-1 rounded-md bg-muted p-3 text-sm [&_dd]:text-right">
            <dt>Valor da entrega</dt><dd>{brl(valor)}</dd><dt>Descontos</dt><dd>{total ? `− ${brl(total)}` : brl(0)}</dd><dt className="text-base font-bold">A pagar</dt><dd className="text-base font-bold">{brl(liquido)}</dd>
          </dl>
          <div className="space-y-2"><Label htmlFor="cr-arq">Comprovante (opcional)</Label><Input id="cr-arq" type="file" accept=".pdf,.jpg,.jpeg,.png" onChange={(e) => setArquivo(e.target.files?.[0] ?? null)} /></div>
          {erro && <p role="alert" className="rounded-md bg-red-100 p-3 text-sm text-red-800">{erro}</p>}
        </div>
        <DialogFooter><Button variant="outline" onClick={onClose}>Cancelar</Button><Button disabled={ocupado || !descontos} onClick={() => void confirmar()}>Confirmar pagamento</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
