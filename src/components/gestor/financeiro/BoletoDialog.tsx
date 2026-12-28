import { useState } from 'react';
import { Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Assinatura, Boleto, Coop, Plano, cobranca, useAtualizarCobrancas } from '@/hooks/useCobrancas';
import { MAX_PARCELAS, VALOR_MINIMO, centavos, dataBR, emailValido, hojeBrasilia, problemaRegras, reais, valorParcela } from '@/lib/cobranca';
import { AvisoCnpj, problemaCnpj } from './AssinaturaDialog';
import { RegrasCobranca, lerRegras, regrasIniciais } from './RegrasCobranca';

const avisarEmail = (erro?: string | null) => erro && toast.warning(`O boleto está pronto, mas o e-mail não saiu: ${erro}`, { duration: 12000 });

/** Emissão de cobrança única ou carnê. Aberto a partir de uma assinatura, já vem com a cooperativa e as regras dela. */
export function BoletoDialog({ onClose, coops, planos, assinaturas, assinatura }: { onClose: () => void; coops: Coop[]; planos: Plano[]; assinaturas: Assinatura[]; assinatura: Assinatura | null }) {
  const atualizar = useAtualizarCobrancas();
  const emVigor = (id: string) => assinaturas.find((a) => a.cooperativa_id === id && a.status !== 'CANCELADA');
  // Com cobrança automática, a mensalidade já sai sozinha: o boleto extra não conta para o plano, salvo se o gestor marcar
  const doPlano = (a?: Assinatura | null) => !!a && !a.asaas_subscription_id;
  // O código nasce com o formulário: clicar de novo depois de uma falha não emite outro boleto
  const [f, setF] = useState(() => ({ id: crypto.randomUUID() as string, coop: assinatura?.cooperativa_id || '', parcelado: false, parcelas: '2', modo: 'total' as 'total' | 'parcela', valor: doPlano(assinatura) ? String(assinatura!.valor_acordado) : '', vencimento: '', descricao: '', email: assinatura?.email_financeiro || '', doPlano: doPlano(assinatura), enviar: true }));
  const [regras, setRegras] = useState(() => regrasIniciais(assinatura));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const coop = coops.find((c) => c.id === f.coop);
  const vigente = emVigor(f.coop);
  const valor = Number(f.valor), n = Number(f.parcelas);
  const nOk = Number.isInteger(n) && n >= 2 && n <= MAX_PARCELAS;
  const cada = !f.parcelado || f.modo === 'parcela' ? valor : nOk ? valorParcela(valor, n) : 0;
  const ultima = centavos(valor - cada * (n - 1));

  const escolher = (id: string) => {
    const a = emVigor(id);
    setF({ ...f, id: crypto.randomUUID(), coop: id, email: a?.email_financeiro || coops.find((c) => c.id === id)?.email || '', doPlano: doPlano(a) });
    setRegras(regrasIniciais(a));
  };

  const emitir = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!f.coop) return setError('Selecione a cooperativa.');
    if (problemaCnpj(coop)) return setError(`${problemaCnpj(coop)} Corrija o cadastro antes de continuar.`);
    if (f.parcelado && !nOk) return setError(`O número de parcelas precisa ser de 2 a ${MAX_PARCELAS}.`);
    if (!(cada >= VALOR_MINIMO)) return setError(`O valor mínimo de ${f.parcelado ? 'cada parcela' : 'um boleto'} é ${reais(VALOR_MINIMO)}.`);
    if (!f.vencimento || f.vencimento < hojeBrasilia()) return setError('Escolha um vencimento de hoje em diante.');
    if (f.descricao.trim().length < 3) return setError('Informe a descrição do boleto.');
    if (!emailValido(f.email)) return setError('Informe um e-mail financeiro válido.');
    const rg = lerRegras(regras);
    const erroRegras = problemaRegras(rg, cada);
    if (erroRegras) return setError(erroRegras);
    setSaving(true); setError('');
    try {
      const r = await cobranca({
        acao: 'create_boleto', boleto_id: f.id, cooperativa_id: f.coop, assinatura_id: f.doPlano ? vigente?.id ?? null : null, vencimento: f.vencimento, descricao: f.descricao.trim(), email: f.email.trim(), regras: rg, enviar_email: f.enviar,
        ...(!f.parcelado ? { valor } : { parcelas: n, ...(f.modo === 'total' ? { valor_total: valor } : { valor_parcela: valor }) }),
      });
      const oQue = f.parcelado ? `Carnê de ${n} parcelas emitido` : 'Boleto emitido';
      if (r.repetido) toast.warning('A tentativa anterior já tinha emitido esta cobrança, com os dados daquele momento. Confira na lista antes de emitir outra.', { duration: 15000 });
      else toast.success(f.enviar && !r.erroEmail ? `${oQue} e enviado para ${f.email.trim()}.` : `${oQue}.`);
      if (!r.completo) toast.warning('Algumas parcelas ainda não apareceram. Elas entram na lista assim que o Asaas avisar.', { duration: 12000 });
      avisarEmail(r.erroEmail);
      onClose();
    } catch (e: any) { setError(e.message); toast.error(e.message); } finally { setSaving(false); atualizar(); }
  };

  return (
    <Dialog open onOpenChange={(o) => !o && !saving && onClose()}>
      <DialogContent className="max-h-[90vh] max-w-lg overflow-y-auto">
        <DialogHeader><DialogTitle>Emitir boleto</DialogTitle><DialogDescription>A cobrança é registrada no Asaas. O pagamento é confirmado sozinho, pelo aviso do banco.</DialogDescription></DialogHeader>
        <form onSubmit={emitir} className="space-y-3" noValidate>
          <div><Label>Cooperativa *</Label>
            <Select value={f.coop} disabled={!!assinatura || saving} onValueChange={escolher}>
              <SelectTrigger aria-label="Cooperativa"><SelectValue placeholder="Selecione" /></SelectTrigger>
              <SelectContent>{coops.filter((c) => c.is_active || c.id === f.coop).map((c) => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}</SelectContent>
            </Select>
            <AvisoCnpj coop={coop} /></div>
          {vigente && (
            <label className="flex items-start gap-3 text-sm">
              <Checkbox checked={f.doPlano} disabled={saving} onCheckedChange={(v) => setF({ ...f, doPlano: v === true })} />
              <span>Este boleto é do plano {planos.find((p) => p.id === vigente.plano_id)?.nome}<br /><span className="text-xs text-muted-foreground">Se for pago, o plano fica Ativo. Se vencer sem pagamento, fica Inadimplente.</span></span>
            </label>
          )}
          <div><Label htmlFor="bo-email">E-mail financeiro *</Label><Input id="bo-email" type="email" disabled={saving} value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} /></div>
          <div className="grid grid-cols-2 gap-3">
            <div><Label>Tipo de cobrança</Label>
              <Select value={f.parcelado ? 'carne' : 'unica'} disabled={saving} onValueChange={(v) => setF({ ...f, parcelado: v === 'carne' })}>
                <SelectTrigger aria-label="Tipo de cobrança"><SelectValue /></SelectTrigger>
                <SelectContent><SelectItem value="unica">Cobrança única</SelectItem><SelectItem value="carne">Parcelada (carnê)</SelectItem></SelectContent>
              </Select></div>
            {f.parcelado && <div><Label htmlFor="bo-parc">Parcelas (2 a {MAX_PARCELAS}) *</Label><Input id="bo-parc" type="number" min="2" max={MAX_PARCELAS} step="1" disabled={saving} value={f.parcelas} onChange={(e) => setF({ ...f, parcelas: e.target.value })} /></div>}
            {f.parcelado && <div><Label>Informar o valor</Label>
              <Select value={f.modo} disabled={saving} onValueChange={(v) => setF({ ...f, modo: v as 'total' | 'parcela' })}>
                <SelectTrigger aria-label="Informar o valor"><SelectValue /></SelectTrigger>
                <SelectContent><SelectItem value="total">Total do carnê</SelectItem><SelectItem value="parcela">De cada parcela</SelectItem></SelectContent>
              </Select></div>}
            <div><Label htmlFor="bo-valor">{!f.parcelado ? 'Valor (R$) *' : f.modo === 'total' ? 'Valor total (R$) *' : 'Valor da parcela (R$) *'}</Label><Input id="bo-valor" type="number" min={VALOR_MINIMO} step="0.01" disabled={saving} value={f.valor} onChange={(e) => setF({ ...f, valor: e.target.value })} /></div>
            <div><Label htmlFor="bo-venc">{f.parcelado ? 'Primeiro vencimento *' : 'Vencimento *'}</Label><Input id="bo-venc" type="date" min={hojeBrasilia()} disabled={saving} value={f.vencimento} onChange={(e) => setF({ ...f, vencimento: e.target.value })} /></div>
          </div>
          {f.parcelado && nOk && cada > 0 && <p className="text-sm text-muted-foreground">{f.modo === 'parcela' ? `${n} parcelas de ${reais(cada)}, total de ${reais(centavos(cada * n))}` : ultima === cada ? `${n} parcelas de ${reais(cada)}` : `${n - 1} de ${reais(cada)} e a última de ${reais(ultima)}`}, uma por mês.</p>}
          <div><Label htmlFor="bo-desc">Descrição *</Label><Input id="bo-desc" maxLength={500} disabled={saving} value={f.descricao} onChange={(e) => setF({ ...f, descricao: e.target.value })} placeholder="Ex.: Plano Profissional - Competência 01/2027" /></div>
          <RegrasCobranca key={f.coop} value={regras} onChange={setRegras} disabled={saving} parcelado={f.parcelado} />
          <label className="flex items-center gap-3 text-sm"><Checkbox checked={f.enviar} disabled={saving} onCheckedChange={(v) => setF({ ...f, enviar: v === true })} />Enviar boleto automaticamente por e-mail após emissão</label>
          {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
          <DialogFooter className="gap-2">
            <Button type="button" variant="outline" disabled={saving} onClick={onClose}>Cancelar</Button>
            <Button type="submit" disabled={saving}>{saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}{saving ? 'Emitindo...' : f.parcelado ? 'Emitir carnê' : 'Emitir boleto'}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/** Troca valor ou vencimento de um boleto em aberto. O Asaas gera outra linha digitável. */
export function EditarBoletoDialog({ boleto, cooperativa, onClose }: { boleto: Boleto; cooperativa: string; onClose: () => void }) {
  const atualizar = useAtualizarCobrancas();
  const [f, setF] = useState({ valor: String(boleto.valor), vencimento: boleto.data_vencimento, enviar: true });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const valor = Number(f.valor);

  const salvar = async (e: React.FormEvent) => {
    e.preventDefault();
    if (centavos(valor) === Number(boleto.valor) && f.vencimento === boleto.data_vencimento) return setError('Mude o valor ou o vencimento.');
    if (!(valor >= VALOR_MINIMO)) return setError(`O valor mínimo de um boleto é ${reais(VALOR_MINIMO)}.`);
    if (!f.vencimento || f.vencimento < hojeBrasilia()) return setError('Escolha um vencimento de hoje em diante.');
    setSaving(true); setError('');
    try {
      const r = await cobranca({ acao: 'update_boleto', boleto_id: boleto.id, valor, vencimento: f.vencimento, enviar_email: f.enviar });
      toast.success(f.enviar && !r.erroEmail ? `Boleto atualizado e enviado para ${boleto.email_destino}.` : 'Boleto atualizado, com nova linha digitável.');
      if (!r.linha) toast.warning('O Asaas ainda não liberou a nova linha digitável. Use "Copiar linha digitável" em instantes para buscá-la.', { duration: 12000 });
      avisarEmail(r.erroEmail);
      onClose();
    } catch (e: any) { setError(e.message); toast.error(e.message); } finally { setSaving(false); atualizar(); }
  };

  return (
    <Dialog open onOpenChange={(o) => !o && !saving && onClose()}>
      <DialogContent className="max-w-md">
        <DialogHeader><DialogTitle>Editar valor ou vencimento</DialogTitle><DialogDescription>{cooperativa}, boleto de {reais(boleto.valor)} com vencimento em {dataBR(boleto.data_vencimento)}. A linha digitável muda e a anterior deixa de valer.</DialogDescription></DialogHeader>
        <form onSubmit={salvar} className="space-y-3" noValidate>
          <div className="grid grid-cols-2 gap-3">
            <div><Label htmlFor="ed-valor">Valor (R$) *</Label><Input id="ed-valor" type="number" min={VALOR_MINIMO} step="0.01" disabled={saving} value={f.valor} onChange={(e) => setF({ ...f, valor: e.target.value })} /></div>
            <div><Label htmlFor="ed-venc">Vencimento *</Label><Input id="ed-venc" type="date" min={hojeBrasilia()} disabled={saving} value={f.vencimento} onChange={(e) => setF({ ...f, vencimento: e.target.value })} /></div>
          </div>
          <label className="flex items-center gap-3 text-sm"><Checkbox checked={f.enviar} disabled={saving} onCheckedChange={(v) => setF({ ...f, enviar: v === true })} />Enviar o boleto atualizado por e-mail</label>
          {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
          <DialogFooter className="gap-2">
            <Button type="button" variant="outline" disabled={saving} onClick={onClose}>Cancelar</Button>
            <Button type="submit" disabled={saving}>{saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}{saving ? 'Salvando...' : 'Salvar'}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
