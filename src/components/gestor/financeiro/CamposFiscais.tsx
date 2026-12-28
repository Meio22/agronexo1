import { useState } from 'react';
import { ChevronDown, Loader2, Search } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { notaFiscal } from '@/hooks/useCobrancas';
import { ALIQUOTAS, Aliquota, Fiscal, ImpostosExtras, PIS_COFINS } from '@/lib/notaFiscal';

export type FormFiscal = Record<Aliquota, string> & { serviceId: string; serviceCode: string; serviceName: string; retain_iss: boolean; extras: Record<keyof ImpostosExtras, string> };
const NOMES: Record<Aliquota, string> = { iss: 'ISS (%)', pis: 'PIS (%)', cofins: 'COFINS (%)', csll: 'CSLL (%)', inss: 'INSS (%)', ir: 'IR (%)' };
const CODIGOS = [['nbsCode', 'Código NBS'], ['taxSituationCode', 'Situação tributária (IBS/CBS)'], ['taxClassificationCode', 'Classificação tributária (IBS/CBS)'], ['operationIndicatorCode', 'Indicador da operação']] as const;

export function fiscalInicial(f?: Fiscal | null): FormFiscal {
  const x = f?.impostos_extras || {};
  return {
    serviceId: f?.municipal_service_id || '', serviceCode: f?.municipal_service_code || '', serviceName: f?.municipal_service_name || '', retain_iss: f?.retain_iss ?? false,
    ...(Object.fromEntries(ALIQUOTAS.map((k) => [k, String(Number(f?.[k] ?? 0))])) as Record<Aliquota, string>),
    extras: { nbsCode: x.nbsCode || '', taxSituationCode: x.taxSituationCode || '', taxClassificationCode: x.taxClassificationCode || '', operationIndicatorCode: x.operationIndicatorCode || '', pisCofinsTaxStatus: x.pisCofinsTaxStatus || '', operationPis: x.operationPis != null ? String(x.operationPis) : '', operationCofins: x.operationCofins != null ? String(x.operationCofins) : '' },
  };
}
export function lerFiscal(f: FormFiscal): Fiscal {
  const { operationPis, operationCofins, ...textos } = f.extras;
  const comAliquota = !!PIS_COFINS[f.extras.pisCofinsTaxStatus]?.aliquota;
  return {
    municipal_service_id: f.serviceId || null, municipal_service_code: f.serviceId ? null : f.serviceCode.trim() || null, municipal_service_name: f.serviceName.trim(), retain_iss: f.retain_iss,
    ...(Object.fromEntries(ALIQUOTAS.map((k) => [k, Number(f[k])])) as Record<Aliquota, number>),
    impostos_extras: { ...Object.fromEntries(Object.entries(textos).filter(([, v]) => v.trim()).map(([k, v]) => [k, v.trim()])), ...(comAliquota ? { operationPis: Number(operationPis), operationCofins: Number(operationCofins) } : {}) },
  };
}

/** Serviço municipal, alíquotas e códigos da Reforma Tributária. Usado nas regras padrão e em cada nota. */
export function CamposFiscais({ value: f, onChange, disabled }: { value: FormFiscal; onChange: (f: FormFiscal) => void; disabled?: boolean }) {
  const [busca, setBusca] = useState('');
  const [manual, setManual] = useState(!f.serviceId && !!f.serviceCode);
  const [r, setR] = useState<{ carregando?: boolean; servicos?: { id: string; nome: string; iss: number | null }[]; aviso?: string | null }>({});
  const [extras, setExtras] = useState(Object.values(f.extras).some(Boolean));
  const extra = (p: Partial<FormFiscal['extras']>) => onChange({ ...f, extras: { ...f.extras, ...p } });

  const buscar = async () => {
    setR({ carregando: true });
    try { setR(await notaFiscal({ action: 'list_municipal_services', description: busca.trim() })); } catch (e: any) { setR({ servicos: [], aviso: e.message }); }
  };

  return (
    <div className="space-y-4">
      <div className="space-y-2">
        <Label htmlFor="cf-busca">Serviço municipal *</Label>
        {f.serviceName && !manual && <div className="flex items-center justify-between gap-3 rounded-lg border bg-muted/40 p-3 text-sm"><span>{f.serviceName}</span>{f.serviceId && <span className="shrink-0 text-xs text-muted-foreground">Cód. {f.serviceId}</span>}</div>}
        {!manual && <>
          <div className="flex gap-2">
            <Input id="cf-busca" disabled={disabled} value={busca} placeholder="Ex.: licenciamento de software ou 1.05" onChange={(e) => setBusca(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); buscar(); } }} />
            <Button type="button" variant="outline" disabled={disabled || r.carregando} onClick={buscar}>{r.carregando ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Search className="mr-2 h-4 w-4" />}Buscar</Button>
          </div>
          {!!r.servicos?.length && <ul className="max-h-44 divide-y overflow-y-auto rounded-lg border text-sm" aria-label="Serviços encontrados">{r.servicos.map((s) => (
            <li key={s.id}><button type="button" disabled={disabled} className="w-full px-3 py-2 text-left hover:bg-muted focus-visible:bg-muted focus-visible:outline-none" onClick={() => { onChange({ ...f, serviceId: s.id, serviceCode: '', serviceName: s.nome, iss: s.iss ? String(s.iss) : f.iss }); setR({}); }}>{s.nome}{!!s.iss && <span className="text-muted-foreground"> · ISS {String(s.iss).replace('.', ',')}%</span>}</button></li>))}</ul>}
          {r.servicos && !r.servicos.length && <p role="status" className="text-sm text-muted-foreground">{r.aviso || 'Nenhum serviço encontrado com esse nome.'} Se a prefeitura não oferece a lista, informe o código à mão.</p>}
        </>}
        {manual && <div className="grid gap-3 sm:grid-cols-[10rem_1fr]">
          <div><Label htmlFor="cf-cod">Código *</Label><Input id="cf-cod" disabled={disabled} value={f.serviceCode} placeholder="Ex.: 1.05" onChange={(e) => onChange({ ...f, serviceId: '', serviceCode: e.target.value })} /></div>
          <div><Label htmlFor="cf-nome">Nome do serviço *</Label><Input id="cf-nome" disabled={disabled} value={f.serviceName} onChange={(e) => onChange({ ...f, serviceName: e.target.value })} /></div>
        </div>}
        <button type="button" disabled={disabled} className="text-sm underline" onClick={() => setManual(!manual)}>{manual ? 'Buscar na lista da prefeitura' : 'Informar o código à mão'}</button>
      </div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {ALIQUOTAS.map((k) => <div key={k}><Label htmlFor={`cf-${k}`}>{NOMES[k]}</Label><Input id={`cf-${k}`} type="number" min="0" max="100" step="0.001" disabled={disabled} value={f[k]} onChange={(e) => onChange({ ...f, [k]: e.target.value })} /></div>)}
      </div>
      <label className="flex items-center gap-3 text-sm"><Switch checked={f.retain_iss} disabled={disabled} onCheckedChange={(v) => onChange({ ...f, retain_iss: v })} />Reter ISS (a cooperativa recolhe o imposto)</label>
      <p className="text-xs text-muted-foreground">PIS, COFINS e CSLL são retenções. Para empresa do Simples Nacional, deixe em zero.</p>
      <Collapsible open={extras} onOpenChange={setExtras} className="rounded-lg border">
        <CollapsibleTrigger type="button" className="flex w-full items-center justify-between rounded-lg p-3 text-left text-sm font-medium">Reforma Tributária e PIS/COFINS da operação<ChevronDown className={`h-4 w-4 transition-transform ${extras ? 'rotate-180' : ''}`} /></CollapsibleTrigger>
        <CollapsibleContent className="space-y-3 px-3 pb-3">
          <p className="text-xs text-muted-foreground">Exigidos de empresas fora do Simples Nacional. Peça os códigos à contabilidade; sem eles, a prefeitura pode recusar a nota.</p>
          <div className="grid gap-3 sm:grid-cols-2">
            {CODIGOS.map(([k, n]) => <div key={k}><Label htmlFor={`cf-${k}`}>{n}</Label><Input id={`cf-${k}`} maxLength={30} disabled={disabled} value={f.extras[k]} onChange={(e) => extra({ [k]: e.target.value })} /></div>)}
          </div>
          <div><Label>Situação de PIS/COFINS</Label>
            <Select value={f.extras.pisCofinsTaxStatus || 'nao'} disabled={disabled} onValueChange={(v) => extra({ pisCofinsTaxStatus: v === 'nao' ? '' : v })}>
              <SelectTrigger aria-label="Situação de PIS/COFINS"><SelectValue /></SelectTrigger>
              <SelectContent><SelectItem value="nao">Não informar</SelectItem>{Object.entries(PIS_COFINS).map(([k, v]) => <SelectItem key={k} value={k}>{v.nome}</SelectItem>)}</SelectContent>
            </Select></div>
          {PIS_COFINS[f.extras.pisCofinsTaxStatus]?.aliquota && <div className="grid grid-cols-2 gap-3">
            <div><Label htmlFor="cf-opis">PIS da operação (%) *</Label><Input id="cf-opis" type="number" min="0" max="100" step="0.01" disabled={disabled} value={f.extras.operationPis} onChange={(e) => extra({ operationPis: e.target.value })} /></div>
            <div><Label htmlFor="cf-ocof">COFINS da operação (%) *</Label><Input id="cf-ocof" type="number" min="0" max="100" step="0.01" disabled={disabled} value={f.extras.operationCofins} onChange={(e) => extra({ operationCofins: e.target.value })} /></div>
          </div>}
        </CollapsibleContent>
      </Collapsible>
    </div>
  );
}
