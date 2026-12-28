import { useState } from 'react';
import { Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { Assinatura, Coop, Plano, StatusIntegracao, cobranca, useAtualizarCobrancas } from '@/hooks/useCobrancas';
import { CICLOS, Ciclo, VALOR_MINIMO, dataBR, emailValido, primeiroVencimento, problemaRegras, reais } from '@/lib/cobranca';
import { cnpjValido, normalizarDocumento } from '@/lib/documento';
import { RegrasCobranca, lerRegras, regrasIniciais } from './RegrasCobranca';
import { CicloSelect } from '@/pages/gestor/GestorPlanos';

export const problemaCnpj = (c?: Coop) => !c ? '' : !c.cnpj ? 'Esta cooperativa está sem CNPJ.' : !cnpjValido(normalizarDocumento(c.cnpj)) ? 'O CNPJ desta cooperativa não é válido.' : '';
export const AvisoCnpj = ({ coop }: { coop?: Coop }) => {
  const p = problemaCnpj(coop);
  return p ? <p role="alert" className="text-sm text-destructive">{p} <a className="underline" href={`/gestor/organizacoes/${coop!.id}?tab=dados`}>Corrigir cadastro</a></p> : null;
};

interface Props { onClose: () => void; coops: Coop[]; planos: Plano[]; assinaturas: Assinatura[]; editing: Assinatura | null; status?: StatusIntegracao }

/** Montado só enquanto está aberto, para já nascer com os dados certos. */
export function AssinaturaDialog({ onClose, coops, planos, assinaturas, editing, status }: Props) {
  const atualizar = useAtualizarCobrancas();
  const [f, setF] = useState(() => editing
    ? { coop: editing.cooperativa_id, plano: editing.plano_id, valor: String(editing.valor_acordado), ciclo: editing.ciclo, email: editing.email_financeiro, dia: String(editing.dia_vencimento), recorrente: !!editing.asaas_subscription_id || !!editing.ambiente, abertos: false }
    : { coop: '', plano: '', valor: '', ciclo: 'MONTHLY' as Ciclo, email: '', dia: '10', recorrente: status?.asaas ?? true, abertos: false });
  const [regras, setRegras] = useState(() => regrasIniciais(editing));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const emVigor = new Set(assinaturas.filter((a) => a.status !== 'CANCELADA').map((a) => a.cooperativa_id));
  const coop = coops.find((c) => c.id === f.coop);
  const plano = planos.find((p) => p.id === f.plano);
  const dia = Number(f.dia), valor = Number(f.valor);
  const diaOk = Number.isInteger(dia) && dia >= 1 && dia <= 28;
  const jaRecorrente = !!editing?.asaas_subscription_id;

  const salvar = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!f.coop) return setError('Selecione a cooperativa.');
    if (!f.plano) return setError('Selecione o plano.');
    if (problemaCnpj(coop)) return setError(`${problemaCnpj(coop)} Corrija o cadastro antes de continuar.`);
    if (!f.valor || !(valor >= 0)) return setError('Informe o valor.');
    if (f.recorrente && valor < VALOR_MINIMO) return setError(`O valor mínimo de um boleto é ${reais(VALOR_MINIMO)}.`);
    if (!emailValido(f.email)) return setError('Informe um e-mail financeiro válido.');
    if (!diaOk) return setError('O dia de vencimento precisa ser de 1 a 28.');
    const rg = lerRegras(regras);
    const erroRegras = problemaRegras(rg, valor);
    if (erroRegras) return setError(erroRegras);
    setSaving(true); setError('');
    try {
      const termos = { plano_id: f.plano, valor, ciclo: f.ciclo, email: f.email.trim(), dia, recorrente: f.recorrente, regras: rg };
      const r = await cobranca(editing ? { acao: 'alterar', assinatura_id: editing.id, atualizar_abertos: f.abertos, ...termos } : { acao: 'vincular', cooperativa_id: f.coop, ...termos });
      toast.success(editing ? 'Assinatura atualizada.' : f.recorrente ? 'Assinatura criada no Asaas.' : 'Plano vinculado.');
      if (r.erroEmail) toast.warning(`O boleto foi gerado, mas o e-mail não saiu: ${r.erroEmail}`, { duration: 12000 });
      onClose();
    } catch (e: any) { setError(e.message); toast.error(e.message); } finally { setSaving(false); atualizar(); }
  };

  return (
    <Dialog open onOpenChange={(o) => !o && !saving && onClose()}>
      <DialogContent className="max-h-[90vh] max-w-lg overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{editing ? 'Alterar plano' : 'Vincular plano à cooperativa'}</DialogTitle>
          <DialogDescription>O valor e o ciclo vêm do plano, mas podem ser ajustados para esta cooperativa.</DialogDescription>
        </DialogHeader>
        <form onSubmit={salvar} className="space-y-3" noValidate>
          <div><Label>Cooperativa *</Label>
            <Select value={f.coop} disabled={!!editing || saving} onValueChange={(v) => setF({ ...f, coop: v, email: f.email || coops.find((c) => c.id === v)?.email || '' })}>
              <SelectTrigger aria-label="Cooperativa"><SelectValue placeholder="Selecione" /></SelectTrigger>
              <SelectContent>{coops.filter((c) => c.id === f.coop || (c.is_active && !emVigor.has(c.id))).map((c) => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}</SelectContent>
            </Select>
            <AvisoCnpj coop={coop} /></div>
          <div><Label>Plano *</Label>
            <Select value={f.plano} disabled={saving} onValueChange={(v) => { const p = planos.find((x) => x.id === v)!; setF({ ...f, plano: v, valor: String(p.valor), ciclo: p.ciclo }); }}>
              <SelectTrigger aria-label="Plano"><SelectValue placeholder={planos.length ? 'Selecione' : 'Cadastre um plano primeiro'} /></SelectTrigger>
              <SelectContent>{planos.filter((p) => p.ativo || p.id === f.plano).map((p) => <SelectItem key={p.id} value={p.id}>{p.nome} — {reais(p.valor)} ({CICLOS[p.ciclo].nome})</SelectItem>)}</SelectContent>
            </Select></div>
          <div className="grid grid-cols-2 gap-3">
            <div><Label htmlFor="as-valor">Valor combinado (R$) *</Label><Input id="as-valor" type="number" min="0" step="0.01" disabled={saving} value={f.valor} onChange={(e) => setF({ ...f, valor: e.target.value })} />
              {plano && f.valor !== '' && valor < plano.valor && <p className="text-xs text-muted-foreground">Desconto de {reais(plano.valor - valor)} sobre o plano</p>}</div>
            <div><Label>Ciclo *</Label><CicloSelect value={f.ciclo} disabled={saving} onChange={(ciclo) => setF({ ...f, ciclo })} /></div>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div className="col-span-2"><Label htmlFor="as-email">E-mail financeiro *</Label><Input id="as-email" type="email" disabled={saving} value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} /></div>
            <div><Label htmlFor="as-dia">Vencimento (dia) *</Label><Input id="as-dia" type="number" min="1" max="28" disabled={saving} value={f.dia} onChange={(e) => setF({ ...f, dia: e.target.value })} /></div>
          </div>
          <RegrasCobranca value={regras} onChange={setRegras} disabled={saving} padrao />
          {!jaRecorrente && (
            <label className="flex items-start gap-3 rounded-lg border p-3 text-sm">
              <Switch checked={f.recorrente} disabled={saving} onCheckedChange={(recorrente) => setF({ ...f, recorrente })} />
              <span><b>Gerar cobrança automática no Asaas</b><br /><span className="text-muted-foreground">
                {!f.recorrente ? 'Só vincula o plano. Os boletos são emitidos depois, um a um, e o plano fica Ativo quando um deles for pago.' : diaOk ? `O primeiro boleto, com vencimento em ${dataBR(primeiroVencimento(dia))}, é emitido e enviado ao salvar.` : 'Informe um dia de 1 a 28.'}</span></span>
            </label>
          )}
          {jaRecorrente && (
            <label className="flex items-start gap-3 rounded-lg border p-3 text-sm">
              <Checkbox checked={f.abertos} disabled={saving} onCheckedChange={(v) => setF({ ...f, abertos: v === true })} />
              <span><b>Mudar também os boletos em aberto</b><br /><span className="text-muted-foreground">Sem marcar, o novo valor vale só para os próximos. Boletos já enviados precisam ser reenviados. O novo dia de vencimento vale só para os próximos.</span></span>
            </label>
          )}
          {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
          <DialogFooter className="gap-2">
            <Button type="button" variant="outline" disabled={saving} onClick={onClose}>Cancelar</Button>
            <Button type="submit" disabled={saving}>{saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}{saving ? 'Salvando...' : editing ? 'Salvar' : 'Vincular plano'}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
