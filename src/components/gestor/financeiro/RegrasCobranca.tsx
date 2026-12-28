import { useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import type { Assinatura } from '@/hooks/useCobrancas';
import type { Desconto, Regras } from '@/lib/cobranca';

export interface FormRegras { desconto: string; tipo: Desconto['type']; dias: string; juros: string; multa: string }

export const regrasIniciais = (a?: Pick<Assinatura, 'desconto_padrao' | 'juros_padrao' | 'multa_padrao'> | null): FormRegras => ({
  desconto: a?.desconto_padrao ? String(a.desconto_padrao.value) : '', tipo: a?.desconto_padrao?.type ?? 'PERCENTAGE', dias: String(a?.desconto_padrao?.dueDateLimitDays ?? 0),
  juros: a?.juros_padrao ? String(a.juros_padrao) : '', multa: a?.multa_padrao ? String(a.multa_padrao) : '',
});
/** Campo vazio ou zero = regra não usada. */
export const lerRegras = (f: FormRegras): Regras => ({
  desconto: Number(f.desconto) ? { value: Number(f.desconto), type: f.tipo, dueDateLimitDays: f.dias.trim() === '' ? 0 : Number(f.dias) } : null,
  juros: Number(f.juros) || null, multa: Number(f.multa) || null,
});

/** Seção opcional de desconto, juros e multa. */
export function RegrasCobranca({ value: f, onChange, disabled, padrao, parcelado }: { value: FormRegras; onChange: (f: FormRegras) => void; disabled?: boolean; padrao?: boolean; parcelado?: boolean }) {
  const [open, setOpen] = useState(() => !!(f.desconto || f.juros || f.multa));
  const set = (p: Partial<FormRegras>) => onChange({ ...f, ...p });
  return (
    <Collapsible open={open} onOpenChange={setOpen} className="rounded-lg border">
      <CollapsibleTrigger type="button" className="flex w-full items-center justify-between rounded-lg p-3 text-left text-sm font-medium">
        {padrao ? 'Desconto, juros e multa padrão (opcional)' : 'Desconto, juros e multa (opcional)'}
        <ChevronDown className={`h-4 w-4 transition-transform ${open ? 'rotate-180' : ''}`} />
      </CollapsibleTrigger>
      <CollapsibleContent className="space-y-3 px-3 pb-3">
        <div className="grid grid-cols-3 gap-3">
          <div><Label htmlFor="rg-desc">Desconto</Label><Input id="rg-desc" type="number" min="0" step="0.01" placeholder="Sem desconto" disabled={disabled} value={f.desconto} onChange={(e) => set({ desconto: e.target.value })} /></div>
          <div><Label>Tipo</Label>
            <Select value={f.tipo} disabled={disabled} onValueChange={(v) => set({ tipo: v as Desconto['type'] })}>
              <SelectTrigger aria-label="Tipo de desconto"><SelectValue /></SelectTrigger>
              <SelectContent><SelectItem value="PERCENTAGE">%</SelectItem><SelectItem value="FIXED">R$</SelectItem></SelectContent>
            </Select></div>
          <div><Label htmlFor="rg-dias">Dias antes</Label><Input id="rg-dias" type="number" min="0" step="1" disabled={disabled} value={f.dias} onChange={(e) => set({ dias: e.target.value })} /></div>
        </div>
        <p className="text-xs text-muted-foreground">Dias antes do vencimento em que o desconto termina. Zero = vale até o dia do vencimento.{parcelado && ' As regras valem para cada parcela.'}</p>
        <div className="grid grid-cols-2 gap-3">
          <div><Label htmlFor="rg-juros">Juros (% ao mês)</Label><Input id="rg-juros" type="number" min="0" max="100" step="0.01" placeholder="Sem juros" disabled={disabled} value={f.juros} onChange={(e) => set({ juros: e.target.value })} /></div>
          <div><Label htmlFor="rg-multa">Multa (%)</Label><Input id="rg-multa" type="number" min="0" max="100" step="0.01" placeholder="Sem multa" disabled={disabled} value={f.multa} onChange={(e) => set({ multa: e.target.value })} /></div>
        </div>
      </CollapsibleContent>
    </Collapsible>
  );
}
