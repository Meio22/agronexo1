import { useState } from 'react';
import { Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Assinatura, Coop, cobranca, useAtualizarCobrancas } from '@/hooks/useCobrancas';
import { VALOR_MINIMO, emailValido, hojeBrasilia, reais } from '@/lib/cobranca';
import { AvisoCnpj, problemaCnpj } from './AssinaturaDialog';

/** Boleto avulso. Aberto a partir de uma assinatura, já vem com a cooperativa e o e-mail dela. */
export function BoletoDialog({ onClose, coops, assinaturas, assinatura }: { onClose: () => void; coops: Coop[]; assinaturas: Assinatura[]; assinatura: Assinatura | null }) {
  const atualizar = useAtualizarCobrancas();
  // O código nasce com o formulário: clicar de novo depois de uma falha não emite outro boleto
  const [f, setF] = useState(() => ({ id: crypto.randomUUID() as string, coop: assinatura?.cooperativa_id || '', valor: '', vencimento: '', descricao: '', email: assinatura?.email_financeiro || '' }));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const coop = coops.find((c) => c.id === f.coop);
  const escolher = (id: string) => {
    const email = assinaturas.find((a) => a.cooperativa_id === id && a.status !== 'CANCELADA')?.email_financeiro || coops.find((c) => c.id === id)?.email || '';
    setF({ ...f, id: crypto.randomUUID(), coop: id, email });
  };

  const emitir = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!f.coop) return setError('Selecione a cooperativa.');
    if (problemaCnpj(coop)) return setError(`${problemaCnpj(coop)} Corrija o cadastro antes de continuar.`);
    if (!(Number(f.valor) >= VALOR_MINIMO)) return setError(`O valor mínimo de um boleto é ${reais(VALOR_MINIMO)}.`);
    if (!f.vencimento || f.vencimento < hojeBrasilia()) return setError('Escolha um vencimento de hoje em diante.');
    if (f.descricao.trim().length < 3) return setError('Informe a descrição do boleto.');
    if (!emailValido(f.email)) return setError('Informe um e-mail válido.');
    setSaving(true); setError('');
    try {
      const r = await cobranca({ acao: 'emitir', boleto_id: f.id, cooperativa_id: f.coop, assinatura_id: assinatura?.id ?? null, valor: Number(f.valor), vencimento: f.vencimento, descricao: f.descricao.trim(), email: f.email.trim() });
      if (r.erroEmail) toast.warning(`Boleto emitido, mas o e-mail não saiu: ${r.erroEmail}`, { duration: 12000 });
      else toast.success(`Boleto emitido e enviado para ${f.email.trim()}.`);
      onClose();
    } catch (e: any) { setError(e.message); toast.error(e.message); } finally { setSaving(false); atualizar(); }
  };

  return (
    <Dialog open onOpenChange={(o) => !o && !saving && onClose()}>
      <DialogContent className="max-h-[90vh] max-w-lg overflow-y-auto">
        <DialogHeader><DialogTitle>Emitir boleto avulso</DialogTitle><DialogDescription>O boleto é registrado no Asaas e enviado por e-mail assim que for emitido.</DialogDescription></DialogHeader>
        <form onSubmit={emitir} className="space-y-3" noValidate>
          <div><Label>Cooperativa *</Label>
            <Select value={f.coop} disabled={!!assinatura || saving} onValueChange={escolher}>
              <SelectTrigger aria-label="Cooperativa"><SelectValue placeholder="Selecione" /></SelectTrigger>
              <SelectContent>{coops.filter((c) => c.is_active || c.id === f.coop).map((c) => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}</SelectContent>
            </Select>
            <AvisoCnpj coop={coop} /></div>
          <div className="grid grid-cols-2 gap-3">
            <div><Label htmlFor="bo-valor">Valor (R$) *</Label><Input id="bo-valor" type="number" min={VALOR_MINIMO} step="0.01" disabled={saving} value={f.valor} onChange={(e) => setF({ ...f, valor: e.target.value })} /></div>
            <div><Label htmlFor="bo-venc">Vencimento *</Label><Input id="bo-venc" type="date" min={hojeBrasilia()} disabled={saving} value={f.vencimento} onChange={(e) => setF({ ...f, vencimento: e.target.value })} /></div>
          </div>
          <div><Label htmlFor="bo-desc">Descrição *</Label><Input id="bo-desc" maxLength={500} disabled={saving} value={f.descricao} onChange={(e) => setF({ ...f, descricao: e.target.value })} placeholder="Ex.: Implantação e treinamento" /></div>
          <div><Label htmlFor="bo-email">E-mail *</Label><Input id="bo-email" type="email" disabled={saving} value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} /></div>
          {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
          <DialogFooter className="gap-2">
            <Button type="button" variant="outline" disabled={saving} onClick={onClose}>Cancelar</Button>
            <Button type="submit" disabled={saving}>{saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}{saving ? 'Emitindo...' : 'Emitir boleto'}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
