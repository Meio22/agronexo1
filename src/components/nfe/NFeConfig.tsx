import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useNFeConfig } from '@/hooks/useNFeConfig';
import { useToast } from '@/hooks/use-toast';
import { FileCheck, AlertTriangle, RefreshCw } from 'lucide-react';

const buildForm = (config: any) => ({
  razao_social: config?.razao_social || '',
  nome_fantasia: config?.nome_fantasia || '',
  cnpj: config?.cnpj || '',
  ie: config?.ie || '',
  endereco: config?.endereco || '',
  numero: config?.numero || '',
  bairro: config?.bairro || '',
  municipio: config?.municipio || '',
  uf: config?.uf || '',
  cep: config?.cep || '',
  serie: config?.serie || '1',
  proximo_numero_nfe: config?.proximo_numero_nfe != null ? String(config.proximo_numero_nfe) : '',
  ambiente: config?.ambiente || 'homologacao',
  crt: String(config?.crt ?? '1'),
  serie_nfce: config?.serie_nfce || '1',
  proximo_numero_nfce: config?.proximo_numero_nfce != null ? String(config.proximo_numero_nfce) : '',
  nfce_csc_id: config?.nfce_csc_id || '',
  nfce_csc_token: config?.nfce_csc_token || '',
  cfop_padrao: config?.cfop_padrao || '5101',
  cst_padrao: config?.cst_padrao || '00',
  csosn_padrao: config?.csosn_padrao || '400',

  cst_ibscbs_padrao: config?.cst_ibscbs_padrao || '000',
  cclasstrib_padrao: config?.cclasstrib_padrao || '000001',
  aliquota_ibs_estadual: config?.aliquota_ibs_estadual != null ? String(config.aliquota_ibs_estadual) : '0.1',
  aliquota_ibs_municipal: config?.aliquota_ibs_municipal != null ? String(config.aliquota_ibs_municipal) : '0',
  aliquota_cbs: config?.aliquota_cbs != null ? String(config.aliquota_cbs) : '0.9',
  nfse_codigo_servico: config?.nfse_codigo_servico || '',
  nfse_codigo_municipal: config?.nfse_codigo_municipal || '',
  nfse_aliquota_iss: config?.nfse_aliquota_iss != null ? String(config.nfse_aliquota_iss) : '',
  nfse_iss_retido: config?.nfse_iss_retido ? 'sim' : 'nao',
});


export function NFeConfig() {
  const { config, loading, saveConfig, syncPendingSequence } = useNFeConfig();
  const { toast } = useToast();
  const [form, setForm] = useState(() => buildForm(config));
  const [syncing, setSyncing] = useState(false);

  useEffect(() => {
    if (!config) return;
    setForm(buildForm(config));
  }, [config]);


  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cnpjDigits = form.cnpj.replace(/\D/g, '');
    if (cnpjDigits.length !== 14) {
      toast({ title: 'CNPJ inválido', variant: 'destructive' });
      return;
    }
    const result = await saveConfig({
      ...form,
      cnpj: cnpjDigits,
      ie: form.ie ? form.ie.replace(/\D/g, '') : null,
      cep: form.cep ? form.cep.replace(/\D/g, '') : null,
      nfse_aliquota_iss: form.nfse_aliquota_iss ? Number(form.nfse_aliquota_iss) : null,
      aliquota_ibs_estadual: form.aliquota_ibs_estadual ? Number(form.aliquota_ibs_estadual) : 0,
      aliquota_ibs_municipal: form.aliquota_ibs_municipal ? Number(form.aliquota_ibs_municipal) : 0,
      aliquota_cbs: form.aliquota_cbs ? Number(form.aliquota_cbs) : 0,
      nfse_iss_retido: form.nfse_iss_retido === 'sim',
      proximo_numero_nfe: form.proximo_numero_nfe ? Number(form.proximo_numero_nfe) : null,
      proximo_numero_nfce: form.proximo_numero_nfce ? Number(form.proximo_numero_nfce) : null,
      provider: 'notaas',
    } as any);
    if (result.error) {
      toast({ title: 'Erro ao salvar', description: result.error, variant: 'destructive' });
    } else {
      toast({ title: 'Configuração salva', description: 'Dados fiscais atualizados.' });
    }
  };

  const handleSyncPending = async () => {
    setSyncing(true);
    const result = await syncPendingSequence();
    setSyncing(false);
    if (result.error) {
      toast({ title: 'Não foi possível sincronizar', description: result.error, variant: 'destructive' });
      return;
    }
    toast({ title: 'Status sincronizado', description: 'A emissão só será liberada após a comprovação da sequência fiscal pela Notaas/SEFAZ.' });
  };


  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <FileCheck className="h-5 w-5" />
          Configuração Fiscal
        </CardTitle>
        <CardDescription>
          Cadastre os dados do emitente da NFe. O ambiente de homologação é recomendado para testes.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {config?.sequencia_nfe_bloqueada && (
              <div className="md:col-span-2 rounded-lg border border-destructive/40 bg-destructive/10 p-4 text-sm text-destructive">
                <p className="font-semibold">Emissão NF-e bloqueada por divergência de sequência</p>
                <p className="mt-1">{config.sequencia_nfe_motivo}</p>
                <div className="mt-3 grid gap-2 text-foreground sm:grid-cols-3">
                  <div><span className="text-muted-foreground">Número esperado</span><p className="font-semibold">{config.sequencia_nfe_proximo_numero_confirmado || config.proximo_numero_nfe || '—'}</p></div>
                  <div><span className="text-muted-foreground">Número tentado pela Notaas</span><p className="font-semibold">{config.sequencia_nfe_numero_observado || '—'}</p></div>
                  <div><span className="text-muted-foreground">Série observada</span><p className="font-semibold">{config.sequencia_nfe_serie_observada || '—'}</p></div>
                </div>
                <p className="mt-2 text-foreground">Após ajustar o projeto fiscal de produção da Notaas, volte à aba Emitir NFe e use a nota preenchida para fazer uma única validação controlada. O desbloqueio só ocorrerá com a resposta fiscal correta.</p>
                <Button type="button" variant="outline" className="mt-3" onClick={handleSyncPending} disabled={syncing}>
                  <RefreshCw className={`mr-2 h-4 w-4 ${syncing ? 'animate-spin' : ''}`} />
                  {syncing ? 'Sincronizando...' : 'Sincronizar tentativa pendente'}
                </Button>
              </div>
            )}
            <div className="space-y-2">
              <Label>Razão Social</Label>
              <Input
                value={form.razao_social}
                onChange={(e) => setForm({ ...form, razao_social: e.target.value })}
                required
              />
            </div>
            <div className="space-y-2">
              <Label>Nome Fantasia</Label>
              <Input
                value={form.nome_fantasia}
                onChange={(e) => setForm({ ...form, nome_fantasia: e.target.value })}
              />
            </div>
            <div className="space-y-2">
              <Label>CNPJ</Label>
              <Input
                value={form.cnpj}
                onChange={(e) => setForm({ ...form, cnpj: e.target.value })}
                maxLength={18}
                required
              />
            </div>
            <div className="space-y-2">
              <Label>Inscrição Estadual</Label>
              <Input
                value={form.ie}
                onChange={(e) => setForm({ ...form, ie: e.target.value })}
              />
            </div>
            <div className="space-y-2">
              <Label>Endereço</Label>
              <Input
                value={form.endereco}
                onChange={(e) => setForm({ ...form, endereco: e.target.value })}
              />
            </div>
            <div className="space-y-2">
              <Label>Número</Label>
              <Input
                value={form.numero}
                onChange={(e) => setForm({ ...form, numero: e.target.value })}
              />
            </div>
            <div className="space-y-2">
              <Label>Bairro</Label>
              <Input
                value={form.bairro}
                onChange={(e) => setForm({ ...form, bairro: e.target.value })}
              />
            </div>
            <div className="space-y-2">
              <Label>Município</Label>
              <Input
                value={form.municipio}
                onChange={(e) => setForm({ ...form, municipio: e.target.value })}
              />
            </div>
            <div className="space-y-2">
              <Label>UF</Label>
              <Input
                value={form.uf}
                onChange={(e) => setForm({ ...form, uf: e.target.value.toUpperCase() })}
                maxLength={2}
              />
            </div>
            <div className="space-y-2">
              <Label>CEP</Label>
              <Input
                value={form.cep}
                onChange={(e) => setForm({ ...form, cep: e.target.value })}
                maxLength={9}
              />
            </div>
            <div className="space-y-2">
              <Label>Série NF-e</Label>
              <Input value={form.serie} onChange={(e) => setForm({ ...form, serie: e.target.value })} maxLength={3} />
            </div>
            <div className="space-y-2">
              <Label>Próximo número declarado na Notaas</Label>
              <Input
                type="number"
                min={1}
                value={form.proximo_numero_nfe}
                onChange={(e) => setForm({ ...form, proximo_numero_nfe: e.target.value })}
                disabled
              />
              <p className="text-xs text-muted-foreground">
                Valor informativo registrado na última confirmação; não controla a numeração do provedor.
              </p>
            </div>
            <div className="space-y-2">
              <Label>Ambiente cadastrado no Agronexo</Label>
              <Select value={form.ambiente} onValueChange={(v) => setForm({ ...form, ambiente: v })}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="homologacao">Homologação (testes)</SelectItem>
                  <SelectItem value="producao">Produção</SelectItem>
                </SelectContent>
              </Select>
              <p className="text-xs text-muted-foreground">O ambiente efetivo é controlado pelo projeto fiscal da Notaas.</p>
            </div>
            <div className="space-y-2">
              <Label>Ambiente detectado na Notaas</Label>
              <Input value={config?.ambiente_provedor === 'producao' ? 'Produção' : config?.ambiente_provedor === 'homologacao' ? 'Homologação' : 'Ainda não detectado'} disabled />
              {config?.ambiente_provedor && config.ambiente_provedor !== form.ambiente && <p className="text-xs font-medium text-destructive">Divergente do cadastro local. Vale o ambiente detectado na Notaas.</p>}
            </div>
            <div className="space-y-2">
              <Label>Regime tributário (CRT)</Label>
              <Select value={form.crt} onValueChange={(v) => setForm({ ...form, crt: v })}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="1">1 - Simples Nacional</SelectItem>
                  <SelectItem value="2">2 - Simples Nacional (excesso de receita)</SelectItem>
                  <SelectItem value="3">3 - Regime Normal</SelectItem>
                  <SelectItem value="4">4 - MEI</SelectItem>
                </SelectContent>
              </Select>
              {['1', '4'].includes(form.crt) && (
                <p className="text-xs text-muted-foreground">
                  No Simples Nacional a nota usa CSOSN e não destaca ICMS. Se o DANFE vier com ICMS destacado, o cadastro do emitente na Notaas ainda está como CRT 3 — corrija lá.
                </p>
              )}
            </div>

            <div className="space-y-2">
              <Label>CFOP padrão</Label>
              <Input value={form.cfop_padrao} onChange={(e) => setForm({ ...form, cfop_padrao: e.target.value })} maxLength={4} />
            </div>
            <div className="space-y-2">
              <Label>CST padrão (regime normal)</Label>
              <Input value={form.cst_padrao} onChange={(e) => setForm({ ...form, cst_padrao: e.target.value })} maxLength={3} />
            </div>
            <div className="space-y-2">
              <Label>CSOSN padrão (Simples)</Label>
              <Input value={form.csosn_padrao} onChange={(e) => setForm({ ...form, csosn_padrao: e.target.value })} maxLength={3} />
            </div>

            <div className="md:col-span-2 pt-2">
              <h3 className="font-semibold text-sm">IBS / CBS (Reforma Tributária)</h3>
              <p className="text-xs text-muted-foreground">
                Obrigatório desde 2026. Usado como padrão quando o produto não tiver valores próprios.
              </p>
            </div>
            <div className="space-y-2">
              <Label>CST IBS/CBS padrão</Label>
              <Input value={form.cst_ibscbs_padrao} onChange={(e) => setForm({ ...form, cst_ibscbs_padrao: e.target.value.replace(/\D/g, '') })} maxLength={3} placeholder="000" />
            </div>
            <div className="space-y-2">
              <Label>cClassTrib padrão</Label>
              <Input value={form.cclasstrib_padrao} onChange={(e) => setForm({ ...form, cclasstrib_padrao: e.target.value.replace(/\D/g, '') })} maxLength={6} placeholder="000001" />
            </div>
            <div className="space-y-2">
              <Label>Alíquota IBS estadual (%)</Label>
              <Input type="number" step="0.01" value={form.aliquota_ibs_estadual} onChange={(e) => setForm({ ...form, aliquota_ibs_estadual: e.target.value })} />
            </div>
            <div className="space-y-2">
              <Label>Alíquota IBS municipal (%)</Label>
              <Input type="number" step="0.01" value={form.aliquota_ibs_municipal} onChange={(e) => setForm({ ...form, aliquota_ibs_municipal: e.target.value })} />
            </div>
            <div className="space-y-2">
              <Label>Alíquota CBS (%)</Label>
              <Input type="number" step="0.01" value={form.aliquota_cbs} onChange={(e) => setForm({ ...form, aliquota_cbs: e.target.value })} />
            </div>



            <div className="md:col-span-2 pt-2">
              <h3 className="font-semibold text-sm">NFC-e (modelo 65)</h3>
            </div>
            <div className="space-y-2">
              <Label>Série NFC-e</Label>
              <Input value={form.serie_nfce} onChange={(e) => setForm({ ...form, serie_nfce: e.target.value })} maxLength={3} />
            </div>
            <div className="space-y-2">
              <Label>Próximo número NFC-e</Label>
              <Input
                type="number"
                min={1}
                value={form.proximo_numero_nfce}
                onChange={(e) => setForm({ ...form, proximo_numero_nfce: e.target.value })}
                placeholder="automático"
              />
            </div>
            <div className="space-y-2">
              <Label>ID do CSC</Label>
              <Input value={form.nfce_csc_id} onChange={(e) => setForm({ ...form, nfce_csc_id: e.target.value })} />
            </div>
            <div className="space-y-2 md:col-span-2">
              <Label>Token CSC</Label>
              <Input type="password" value={form.nfce_csc_token} onChange={(e) => setForm({ ...form, nfce_csc_token: e.target.value })} />
            </div>

            <div className="md:col-span-2 pt-2">
              <h3 className="font-semibold text-sm">NFS-e (serviços)</h3>
            </div>
            <div className="space-y-2">
              <Label>Código do serviço (LC 116)</Label>
              <Input value={form.nfse_codigo_servico} onChange={(e) => setForm({ ...form, nfse_codigo_servico: e.target.value })} />
            </div>
            <div className="space-y-2">
              <Label>Código municipal do serviço</Label>
              <Input value={form.nfse_codigo_municipal} onChange={(e) => setForm({ ...form, nfse_codigo_municipal: e.target.value })} />
            </div>
            <div className="space-y-2">
              <Label>Alíquota ISS (%)</Label>
              <Input type="number" step="0.01" value={form.nfse_aliquota_iss} onChange={(e) => setForm({ ...form, nfse_aliquota_iss: e.target.value })} />
            </div>
            <div className="space-y-2">
              <Label>ISS retido por padrão</Label>
              <Select value={form.nfse_iss_retido} onValueChange={(v) => setForm({ ...form, nfse_iss_retido: v })}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="nao">Não</SelectItem>
                  <SelectItem value="sim">Sim</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="flex items-center gap-2 rounded-lg bg-amber-50 p-3 text-amber-800 text-sm">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <p>
              A emissão usa a API da Notaas. A chave de acesso fica protegida no secret <code>NOTAAS_API_KEY</code> do projeto e o
              certificado digital é gerenciado no painel da Notaas.
            </p>
          </div>


          <div className="flex justify-end">
            <Button type="submit" disabled={loading}>
              Salvar Configuração
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}
