import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { repasse, type Cota, type Regras } from '@/hooks/useRepasse';
import { brl } from '@/lib/compras';
import { todaySaoPaulo } from '@/lib/contractInForce';
import { saldoParcela, somar } from '@/lib/cota';
import { numero, texto } from '@/lib/vendas';
import { useAcao } from './useAcao';

const CAMPO = 'h-10 w-full rounded-md border border-input bg-background px-3 text-sm';
const Erro = ({ children }: { children: string }) => (children ? <p role="alert" className="rounded-md bg-red-100 p-3 text-sm text-red-800">{children}</p> : null);

export function ReceberCotaDialog({ cota, onClose }: { cota: Cota; onClose: () => void }) {
  const { executar, erro, setErro, ocupado } = useAcao();
  const abertas = cota.cooperative_quota_payments.filter((p) => p.status !== 'paid'), saldo = somar(abertas, saldoParcela), hoje = todaySaoPaulo();
  const [valor, setValor] = useState(abertas[0] ? texto(saldoParcela(abertas[0])) : '');
  const [data, setData] = useState(hoje);
  const [metodo, setMetodo] = useState('pix');
  const [arquivo, setArquivo] = useState<File | null>(null);
  const salvar = async (e: React.FormEvent) => {
    e.preventDefault();
    const v = numero(valor);
    if (!(v > 0)) return setErro('Informe o valor recebido.');
    if (v > saldo) return setErro(`O valor é maior que o saldo da cota (${brl(saldo)}).`);
    if (!data || data > hoje) return setErro('Confira a data do pagamento.');
    if (await executar(() => repasse.receberCota(cota.member_id, v, data, metodo, arquivo), 'Pagamento registrado')) onClose();
  };
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-md">
        <DialogHeader><DialogTitle>Registrar pagamento da cota</DialogTitle>
          <DialogDescription>{cota.members?.name} · falta pagar {brl(saldo)}. Quita primeiro a parcela mais antiga e entra como receita no Fluxo de Caixa.</DialogDescription></DialogHeader>
        <form noValidate onSubmit={salvar} className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2"><Label htmlFor="rc-valor">Valor recebido (R$)</Label><Input id="rc-valor" inputMode="decimal" value={valor} onChange={(e) => setValor(e.target.value)} /></div>
            <div className="space-y-2"><Label htmlFor="rc-data">Data</Label><Input id="rc-data" type="date" max={hoje} value={data} onChange={(e) => setData(e.target.value)} /></div>
          </div>
          <div className="space-y-2"><Label htmlFor="rc-met">Forma de pagamento</Label>
            <select id="rc-met" className={CAMPO} value={metodo} onChange={(e) => setMetodo(e.target.value)}><option value="pix">PIX</option><option value="transferencia">Transferência</option><option value="dinheiro">Dinheiro</option><option value="cheque">Cheque</option></select></div>
          <div className="space-y-2"><Label htmlFor="rc-arq">Comprovante (opcional)</Label><Input id="rc-arq" type="file" accept="image/*,.pdf" onChange={(e) => setArquivo(e.target.files?.[0] ?? null)} /></div>
          <Erro>{erro}</Erro>
          <DialogFooter><Button type="button" variant="outline" onClick={onClose}>Cancelar</Button><Button type="submit" disabled={ocupado}>Registrar pagamento</Button></DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/** Cria a cota de um ou vários cooperados, ou muda o acordo de quem já tem. */
export function DefinirCotaDialog({ org, membros, cota, regras, onClose }: { org: string; membros: { id: string; name: string }[]; cota?: Cota; regras?: Regras; onClose: () => void }) {
  const { executar, erro, setErro, ocupado } = useAcao();
  const [valor, setValor] = useState(cota?.quota_value ? texto(Number(cota.quota_value)) : regras?.cota ? texto(regras.cota) : '');
  const [parcelas, setParcelas] = useState(String(cota?.total_installments ?? regras?.parcelas ?? 1));
  const [inicio, setInicio] = useState(cota?.payment_start_date ?? cota?.cooperative_quota_payments[0]?.due_date ?? todaySaoPaulo());
  const v = numero(valor), n = Number(parcelas);
  const salvar = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!(v > 0)) return setErro('Informe o valor da cota.');
    if (!Number.isInteger(n) || n < 1 || n > 240) return setErro('O número de parcelas deve ficar entre 1 e 240.');
    if (!inicio) return setErro('Informe o vencimento da primeira parcela.');
    if (await executar(() => repasse.definirCota(org, membros.map((m) => m.id), v, n, inicio), membros.length > 1 ? `Cota criada para ${membros.length} cooperados` : 'Cota atualizada')) onClose();
  };
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-md">
        <DialogHeader><DialogTitle>{cota ? 'Mudar cota' : 'Definir cota'}</DialogTitle>
          <DialogDescription>{membros.length > 1 ? `${membros.length} cooperados sem cota` : membros[0]?.name}. {cota ? 'O que já foi pago ou descontado fica como está; as parcelas em aberto são refeitas.' : 'As parcelas mensais são criadas automaticamente.'}</DialogDescription></DialogHeader>
        <form noValidate onSubmit={salvar} className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2"><Label htmlFor="dc-valor">Valor total da cota (R$)</Label><Input id="dc-valor" inputMode="decimal" value={valor} onChange={(e) => setValor(e.target.value)} /></div>
            <div className="space-y-2"><Label htmlFor="dc-parc">Parcelas mensais</Label><Input id="dc-parc" inputMode="numeric" value={parcelas} onChange={(e) => setParcelas(e.target.value)} /></div>
          </div>
          <div className="space-y-2"><Label htmlFor="dc-ini">Vencimento da primeira parcela</Label><Input id="dc-ini" type="date" value={inicio} onChange={(e) => setInicio(e.target.value)} />
            {!cota && v > 0 && n > 1 && <p className="text-xs text-muted-foreground">{n} parcelas de cerca de {brl(v / n)}.</p>}</div>
          <Erro>{erro}</Erro>
          <DialogFooter><Button type="button" variant="outline" onClick={onClose}>Cancelar</Button><Button type="submit" disabled={ocupado}>Salvar</Button></DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
