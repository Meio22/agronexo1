import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import { Ambiente, ConfigFiscal, notaFiscal, useAtualizarCobrancas } from '@/hooks/useCobrancas';
import { supabase } from '@/integrations/supabase/client';
import { descricaoPadrao, problemaFiscal } from '@/lib/notaFiscal';
import { CamposFiscais, fiscalInicial, lerFiscal } from './CamposFiscais';

const DESCRICAO = 'Licença de uso da plataforma Agronexo. Plano {plano}, competência {competencia}.';

/** Regras usadas para preencher cada nota e para a emissão automática. */
export function ConfigFiscalDialog({ config, ambiente, onClose }: { config: ConfigFiscal | null; ambiente?: Ambiente; onClose: () => void }) {
  const atualizar = useAtualizarCobrancas();
  const outroAmbiente = !!config?.municipal_service_id && !!config.ambiente && !!ambiente && config.ambiente !== ambiente;
  const [fiscal, setFiscal] = useState(() => fiscalInicial(outroAmbiente ? { ...config!, municipal_service_id: null, municipal_service_name: '' } : config));
  const [f, setF] = useState({ descricao: config?.descricao_servico_padrao ?? DESCRICAO, obs: config?.observacoes_padrao ?? '', auto: config?.emissao_automatica_ao_pagar ?? false, email: config?.enviar_email_automatico ?? true });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  // O erro some assim que o gestor mexe no que foi apontado
  useEffect(() => setError(''), [f, fiscal]);
  const { data: conta } = useQuery({ queryKey: ['gestor-cobranca', 'conta-fiscal'], queryFn: () => notaFiscal<{ configurada: boolean; simples: boolean | null }>({ action: 'fiscal_status' }), staleTime: 60_000, retry: false });

  const salvar = async (e: React.FormEvent) => {
    e.preventDefault();
    const dados = lerFiscal(fiscal);
    const p = problemaFiscal(dados) || (f.descricao.trim().length < 3 ? 'Informe a descrição padrão do serviço.' : null);
    if (p) return setError(p);
    setSaving(true); setError('');
    const { error: er } = await supabase.from('configuracoes_fiscais_asaas' as any).upsert({ unica: true, ...dados, ambiente: ambiente ?? null, descricao_servico_padrao: f.descricao.trim(), observacoes_padrao: f.obs.trim() || null, emissao_automatica_ao_pagar: f.auto, enviar_email_automatico: f.email } as any, { onConflict: 'unica' });
    setSaving(false);
    if (er) return setError('Não foi possível salvar. Confira sua internet e tente de novo.');
    toast.success('Configurações fiscais salvas.');
    atualizar(); onClose();
  };

  return (
    <Dialog open onOpenChange={(o) => !o && !saving && onClose()}>
      <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto">
        <DialogHeader><DialogTitle>Configurações fiscais</DialogTitle><DialogDescription>Regras padrão das notas de serviço. Elas preenchem cada nota nova; as já emitidas não mudam.</DialogDescription></DialogHeader>
        <form onSubmit={salvar} className="space-y-5" noValidate>
          {conta && !conta.configurada && <div role="alert" className="rounded-lg border border-destructive p-3 text-sm">A sua conta do Asaas ainda não tem as informações fiscais (inscrição municipal, acesso à prefeitura). Preencha no painel do Asaas, no menu Notas Fiscais, antes de emitir.</div>}
          {conta?.configurada && conta.simples !== null && <p className="text-sm text-muted-foreground">No Asaas, sua empresa está {conta.simples ? 'no Simples Nacional.' : 'fora do Simples Nacional.'}</p>}
          {outroAmbiente && <div role="alert" className="rounded-lg border border-destructive p-3 text-sm">O serviço municipal tinha sido escolhido em outro ambiente do Asaas. Escolha de novo.</div>}
          <CamposFiscais value={fiscal} onChange={setFiscal} disabled={saving} />
          <div><Label htmlFor="cf-desc">Descrição padrão do serviço *</Label><Textarea id="cf-desc" rows={2} maxLength={2000} disabled={saving} value={f.descricao} onChange={(e) => setF({ ...f, descricao: e.target.value })} />
            <p className="mt-1 text-xs text-muted-foreground">Use {'{plano}'} e {'{competencia}'}. Exemplo: {descricaoPadrao(f.descricao, { plano: 'Profissional' })}</p></div>
          <div><Label htmlFor="cf-obs">Observações padrão</Label><Textarea id="cf-obs" rows={2} maxLength={1000} disabled={saving} value={f.obs} onChange={(e) => setF({ ...f, obs: e.target.value })} /></div>
          <div className="space-y-3 rounded-lg border p-3">
            <label className="flex items-start gap-3 text-sm"><Switch checked={f.auto} disabled={saving} onCheckedChange={(auto) => setF({ ...f, auto })} /><span>Emissão automática após confirmação de pagamento<br /><span className="text-xs text-muted-foreground">Vale para os boletos pagos daqui em diante que ainda não têm nota.</span></span></label>
            <label className="flex items-start gap-3 text-sm"><Switch checked={f.email} disabled={saving} onCheckedChange={(email) => setF({ ...f, email })} /><span>Envio automático por e-mail quando autorizada<br /><span className="text-xs text-muted-foreground">O PDF e o XML vão para o e-mail financeiro da cooperativa.</span></span></label>
          </div>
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
