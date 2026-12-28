import { useEffect, useState } from 'react';
import { ChevronDown, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { Ambiente, Assinatura, Boleto, ConfigFiscal, Coop, Nota, Plano, notaFiscal, useAtualizarCobrancas } from '@/hooks/useCobrancas';
import { dataBR, emailValido, hojeBrasilia, reais } from '@/lib/cobranca';
import { ALIQUOTAS, Fiscal, ImpostosExtras, descricaoPadrao, faltaEndereco, problemaFiscal, valorServico } from '@/lib/notaFiscal';
import { AvisoCnpj, problemaCnpj } from './AssinaturaDialog';
import { CamposFiscais, fiscalInicial, lerFiscal } from './CamposFiscais';
import { EnderecoCoop } from './EnderecoCoop';

interface Props { coops: Coop[]; planos: Plano[]; assinaturas: Assinatura[]; boletos: Boleto[]; notas: Nota[]; config: ConfigFiscal | null; ambiente?: Ambiente; boleto?: Boleto | null; corrigir?: Nota | null; onClose: () => void }

/** As regras com que a nota foi feita, para corrigir a partir delas. */
function fiscalDaNota(n: Nota): Fiscal {
  const { retainIss, nbsCode, taxSituationCode, taxClassificationCode, operationIndicatorCode, pisCofinsTaxStatus, operationPis, operationCofins, ...al } = n.impostos || {};
  const extras = Object.fromEntries(Object.entries({ nbsCode, taxSituationCode, taxClassificationCode, operationIndicatorCode, pisCofinsTaxStatus, operationPis, operationCofins }).filter(([, v]) => v != null)) as ImpostosExtras;
  return { municipal_service_id: n.municipal_service_id, municipal_service_code: n.municipal_service_code, municipal_service_name: n.municipal_service_name || '', retain_iss: !!retainIss, ...(Object.fromEntries(ALIQUOTAS.map((k) => [k, Number(al[k] || 0)])) as any), impostos_extras: extras };
}

/** Boletos que ainda podem receber uma nota. */
export const semNota = (boletos: Boleto[], notas: Nota[], ambiente?: Ambiente) => {
  const com = new Set(notas.filter((n) => n.status !== 'CANCELED').map((n) => n.cobranca_id));
  return boletos.filter((b) => b.asaas_payment_id && !['CANCELLED', 'REFUNDED'].includes(b.status) && !com.has(b.id) && !(ambiente && b.ambiente && b.ambiente !== ambiente));
};

export function NotaDialog({ coops, planos, assinaturas, boletos, notas, config, ambiente, boleto, corrigir, onClose }: Props) {
  const atualizar = useAtualizarCobrancas();
  const vigente = (id: string) => assinaturas.find((a) => a.cooperativa_id === id && a.status !== 'CANCELADA');
  const nomePlano = (id?: string | null) => planos.find((p) => p.id === assinaturas.find((a) => a.id === id)?.plano_id)?.nome;
  const emailDe = (id: string, b?: Boleto | null) => vigente(id)?.email_financeiro || b?.email_destino || coops.find((c) => c.id === id)?.email || '';
  const doBoleto = (b: Boleto) => ({ cobranca: b.id, valor: String(valorServico(b)), descricao: b.descricao || descricaoPadrao(config?.descricao_servico_padrao || '', { plano: nomePlano(b.assinatura_id), vencimento: b.data_vencimento }), email: emailDe(b.cooperativa_id, b) });
  const avulsa = (id: string) => ({ cobranca: '', valor: '', descricao: descricaoPadrao(config?.descricao_servico_padrao || '', { plano: nomePlano(vigente(id)?.id) }), email: emailDe(id) });

  // O código nasce com o formulário: clicar de novo depois de uma falha não emite outra nota
  const [f, setF] = useState(() => {
    const base = { id: corrigir?.id ?? (crypto.randomUUID() as string), coop: corrigir?.cooperativa_id ?? boleto?.cooperativa_id ?? '', deducoes: '0', data: hojeBrasilia(), obs: config?.observacoes_padrao ?? '', imediata: true, cobranca: '', valor: '', descricao: '', email: '' };
    if (corrigir) return { ...base, cobranca: corrigir.cobranca_id || '', valor: String(corrigir.valor), deducoes: String(corrigir.deducoes), descricao: corrigir.descricao_servico, obs: corrigir.observacoes || '', email: corrigir.email_destino || emailDe(corrigir.cooperativa_id) };
    return boleto ? { ...base, ...doBoleto(boleto) } : base;
  });
  const trocouAmbiente = !!config?.municipal_service_id && !!config.ambiente && !!ambiente && config.ambiente !== ambiente;
  const [fiscal, setFiscal] = useState(() => fiscalInicial(corrigir?.municipal_service_name ? fiscalDaNota(corrigir) : trocouAmbiente ? { ...config!, municipal_service_id: null, municipal_service_name: '' } : config));
  const [aberto, setAberto] = useState(!!corrigir || !fiscal.serviceName);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const coop = coops.find((c) => c.id === f.coop);
  const incompleto = !!coop && faltaEndereco(coop).length > 0;
  // O erro some assim que o gestor mexe no que foi apontado
  useEffect(() => setError(''), [f, fiscal, incompleto]);
  const fixo = !!boleto || !!corrigir;
  const opcoes = fixo ? boletos.filter((b) => b.id === f.cobranca) : semNota(boletos, notas, ambiente).filter((b) => b.cooperativa_id === f.coop);
  const valor = Number(f.valor), deducoes = Number(f.deducoes);

  const emitir = async (e: React.FormEvent) => {
    e.preventDefault();
    const dados = lerFiscal(fiscal);
    const problema = !f.coop ? 'Selecione a cooperativa.' : problemaCnpj(coop) ? `${problemaCnpj(coop)} Corrija o cadastro antes de continuar.` : incompleto ? 'Complete e salve o endereço da cooperativa.'
      : !(valor > 0) ? 'Informe o valor da nota.' : !(deducoes >= 0 && deducoes < valor) ? 'As deduções precisam ser menores que o valor da nota.' : !f.imediata && (!f.data || f.data < hojeBrasilia()) ? 'Escolha uma data de emissão de hoje em diante.'
      : f.descricao.trim().length < 3 ? 'Informe a descrição do serviço.' : !emailValido(f.email) ? 'Informe um e-mail financeiro válido.' : problemaFiscal(dados);
    if (problema) { if (problema === problemaFiscal(dados)) setAberto(true); return setError(problema); }
    setSaving(true); setError('');
    try {
      const r = await notaFiscal({ action: 'create_invoice', nota_id: f.id, cooperativa_id: f.coop, cobranca_id: f.cobranca || null, email: f.email.trim(), valor, deducoes, data_emissao: f.data, descricao: f.descricao.trim(), observacoes: f.obs.trim() || null, imediata: f.imediata, fiscal: dados });
      if (r.repetido) toast.warning('A tentativa anterior já tinha criado esta nota, com os dados daquele momento. Confira na lista.', { duration: 15000 });
      else if (r.aviso) toast.warning(r.aviso, { duration: 15000 });
      else if (r.status === 'AUTHORIZED') toast.success('Nota fiscal emitida.');
      else if (r.status === 'ERROR') toast.error('A prefeitura recusou a nota. Veja o motivo na lista.', { duration: 12000 });
      else toast.success(f.imediata ? 'Nota enviada. A prefeitura costuma responder em alguns minutos.' : `Nota agendada para ${dataBR(f.data)}.`);
      onClose();
    } catch (e: any) { setError(e.message); toast.error(e.message); } finally { setSaving(false); atualizar(); }
  };

  return (
    <Dialog open onOpenChange={(o) => !o && !saving && onClose()}>
      <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto">
        <DialogHeader><DialogTitle>{corrigir ? 'Corrigir e emitir nota fiscal' : 'Emitir nota fiscal'}</DialogTitle><DialogDescription>Nota de serviço (NFS-e) registrada pelo Asaas na prefeitura.</DialogDescription></DialogHeader>
        <form onSubmit={emitir} className="space-y-4" noValidate>
          {corrigir?.status_description && <div role="alert" className="rounded-lg border border-destructive p-3 text-sm"><b>Motivo do erro:</b> {corrigir.status_description}</div>}
          <div className="grid gap-3 sm:grid-cols-2">
            <div><Label>Cooperativa *</Label>
              <Select value={f.coop} disabled={fixo || saving} onValueChange={(id) => setF({ ...f, id: crypto.randomUUID(), coop: id, ...avulsa(id) })}>
                <SelectTrigger aria-label="Cooperativa"><SelectValue placeholder="Selecione" /></SelectTrigger>
                <SelectContent>{coops.filter((c) => c.is_active || c.id === f.coop).map((c) => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}</SelectContent>
              </Select>
              <AvisoCnpj coop={coop} /></div>
            <div><Label>Boleto</Label>
              <Select value={f.cobranca || 'avulsa'} disabled={fixo || saving || !f.coop} onValueChange={(v) => { const b = opcoes.find((x) => x.id === v); setF({ ...f, id: crypto.randomUUID(), ...(b ? doBoleto(b) : avulsa(f.coop)) }); }}>
                <SelectTrigger aria-label="Boleto"><SelectValue /></SelectTrigger>
                <SelectContent><SelectItem value="avulsa">Nota avulsa, sem boleto</SelectItem>{opcoes.map((b) => <SelectItem key={b.id} value={b.id}>{reais(b.valor)}, vence {dataBR(b.data_vencimento)}{b.parcela_atual ? ` (parcela ${b.parcela_atual})` : ''}</SelectItem>)}</SelectContent>
              </Select></div>
          </div>
          {incompleto && <EnderecoCoop key={coop!.id} coop={coop!} />}
          <div className="grid gap-3 sm:grid-cols-2">
            <div><Label htmlFor="nf-valor">Valor do serviço (R$) *</Label><Input id="nf-valor" type="number" min="0.01" step="0.01" disabled={saving} value={f.valor} onChange={(e) => setF({ ...f, valor: e.target.value })} /></div>
            <div><Label htmlFor="nf-ded">Deduções (R$)</Label><Input id="nf-ded" type="number" min="0" step="0.01" disabled={saving} value={f.deducoes} onChange={(e) => setF({ ...f, deducoes: e.target.value })} /></div>
          </div>
          <div><Label htmlFor="nf-desc">Descrição do serviço *</Label><Textarea id="nf-desc" rows={2} maxLength={2000} disabled={saving} value={f.descricao} onChange={(e) => setF({ ...f, descricao: e.target.value })} /></div>
          <div><Label htmlFor="nf-obs">Observações</Label><Textarea id="nf-obs" rows={2} maxLength={1000} disabled={saving} value={f.obs} onChange={(e) => setF({ ...f, obs: e.target.value })} /></div>
          <div><Label htmlFor="nf-email">E-mail financeiro *</Label><Input id="nf-email" type="email" disabled={saving} value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} />
            <p className="mt-1 text-xs text-muted-foreground">{config?.enviar_email_automatico === false ? 'O envio automático está desligado: envie pela lista depois de autorizada.' : 'Recebe o PDF e o XML assim que a prefeitura autorizar.'}</p></div>
          <Collapsible open={aberto} onOpenChange={setAberto} className="rounded-lg border">
            <CollapsibleTrigger type="button" className="flex w-full items-center justify-between gap-3 rounded-lg p-3 text-left text-sm"><span><b className="font-medium">Serviço municipal e impostos</b><br /><span className="text-muted-foreground">{fiscal.serviceName ? `${fiscal.serviceName} · ISS ${fiscal.iss.replace('.', ',') || 0}%${fiscal.retain_iss ? ' retido' : ''}` : 'Ainda não configurado'}</span></span><ChevronDown className={`h-4 w-4 shrink-0 transition-transform ${aberto ? 'rotate-180' : ''}`} /></CollapsibleTrigger>
            <CollapsibleContent className="px-3 pb-3"><CamposFiscais value={fiscal} onChange={setFiscal} disabled={saving} /></CollapsibleContent>
          </Collapsible>
          <div className="flex flex-wrap items-end gap-x-6 gap-y-3">
            <label className="flex min-h-10 items-center gap-3 text-sm"><Checkbox checked={f.imediata} disabled={saving} onCheckedChange={(v) => setF({ ...f, imediata: v === true })} />Emitir imediatamente</label>
            {!f.imediata && <div><Label htmlFor="nf-data">Data de emissão *</Label><Input id="nf-data" type="date" className="w-44" min={hojeBrasilia()} disabled={saving} value={f.data} onChange={(e) => setF({ ...f, data: e.target.value })} /></div>}
          </div>
          {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
          <DialogFooter className="gap-2">
            <Button type="button" variant="outline" disabled={saving} onClick={onClose}>Cancelar</Button>
            <Button type="submit" disabled={saving}>{saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}{saving ? 'Enviando...' : f.imediata ? 'Emitir nota fiscal' : 'Agendar nota fiscal'}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
