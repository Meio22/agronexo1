import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { repasse, type Regras } from '@/hooks/useRepasse';
import { numero, texto } from '@/lib/vendas';
import { useAcao } from './useAcao';

/** Único lugar onde se define a taxa da cooperativa e o valor da cota. */
export function RegrasDialog({ org, regras, onClose }: { org: string; regras: Regras; onClose: () => void }) {
  const { executar, erro, setErro, ocupado } = useAcao();
  const [taxa, setTaxa] = useState(texto(regras.taxa));
  const [cota, setCota] = useState(regras.cota == null ? '' : texto(regras.cota));
  const [parcelas, setParcelas] = useState(String(regras.parcelas));
  const salvar = async (e: React.FormEvent) => {
    e.preventDefault();
    const t = numero(taxa), c = numero(cota), n = Number(parcelas);
    if (!taxa.trim() || !(t >= 0 && t <= 100)) return setErro('A taxa deve ficar entre 0 e 100%.');
    if (!(c >= 0)) return setErro('Confira o valor da cota.');
    if (!Number.isInteger(n) || n < 1 || n > 240) return setErro('O número de parcelas deve ficar entre 1 e 240.');
    if (await executar(() => repasse.salvarRegras(org, { taxa: t, cota: c || null, parcelas: n }), 'Taxa e cota atualizadas')) onClose();
  };
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Taxa e valor da cota</DialogTitle>
          <DialogDescription>Valem para os próximos pagamentos e para as próximas cotas. O que já foi registrado não muda.</DialogDescription>
        </DialogHeader>
        <form noValidate onSubmit={salvar} className="space-y-4">
          <div className="space-y-2"><Label htmlFor="rg-taxa">Taxa da cooperativa (%)</Label><Input id="rg-taxa" inputMode="decimal" value={taxa} onChange={(e) => setTaxa(e.target.value)} />
            <p className="text-xs text-muted-foreground">Retida do valor de cada entrega paga ao cooperado.</p></div>
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2"><Label htmlFor="rg-cota">Valor da cota (R$)</Label><Input id="rg-cota" inputMode="decimal" value={cota} onChange={(e) => setCota(e.target.value)} placeholder="Não definido" /></div>
            <div className="space-y-2"><Label htmlFor="rg-parc">Parcelas mensais</Label><Input id="rg-parc" inputMode="numeric" value={parcelas} onChange={(e) => setParcelas(e.target.value)} /></div>
          </div>
          {erro && <p role="alert" className="rounded-md bg-red-100 p-3 text-sm text-red-800">{erro}</p>}
          <DialogFooter><Button type="button" variant="outline" onClick={onClose}>Cancelar</Button><Button type="submit" disabled={ocupado}>Salvar</Button></DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
