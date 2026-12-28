import { useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { db, type DadosMapa, type Produto } from '@/hooks/useMapaOportunidades';
import { mesmaUnidade } from '@/lib/mercado';
import { todaySaoPaulo } from '@/lib/contractInForce';
import { rotuloMes } from './HistoricoTab';

/** Preenche meses passados: o preço que a cooperativa praticava e, com fonte, uma referência externa. */
export default function PrecosMensaisDialog({ dados, produto: p, meses, organizationId, onFechar, onSalvo }: { dados: DadosMapa; produto: Produto; meses: string[]; organizationId: string; onFechar: () => void; onSalvo: () => void }) {
  const hoje = todaySaoPaulo(), validos = meses.filter((m) => m <= hoje.slice(0, 7));
  const atuais = Object.fromEntries(dados.mensais.filter((x) => x.product_id === p.id && mesmaUnidade(x.unidade, p.unit)).map((x) => [x.mes.slice(0, 7), x]));
  const [coop, setCoop] = useState<Record<string, string>>(() => Object.fromEntries(validos.map((m) => [m, atuais[m] ? String(Number(atuais[m].preco)) : ''])));
  const [ref, setRef] = useState<Record<string, string>>({}), [fonte, setFonte] = useState(''), [url, setUrl] = useState(''), [erro, setErro] = useState(''), [salvando, setSalvando] = useState(false);
  const salvar = async () => {
    const mudou = validos.filter((m) => m !== hoje.slice(0, 7) && coop[m] !== (atuais[m] ? String(Number(atuais[m].preco)) : ''));
    const refs = validos.filter((m) => ref[m]);
    if ([...mudou.map((m) => coop[m]).filter(Boolean), ...refs.map((m) => ref[m])].some((v) => !(Number(v) > 0))) return setErro('Os preços precisam ser maiores que zero. Deixe em branco o mês que você não sabe.');
    if (refs.length && !fonte.trim()) return setErro('Informe a fonte da referência externa.');
    if (url.trim() && !/^https?:\/\/\S+$/i.test(url.trim())) return setErro('O endereço da fonte começa com https://');
    if (!mudou.length && !refs.length) return onFechar();
    setSalvando(true);
    try {
      const gravar = mudou.filter((m) => coop[m]), tirar = mudou.filter((m) => !coop[m]);
      const falha = (r: { error: { code?: string; message: string } | null }) => { if (r.error) throw new Error(r.error.code === '23505' ? 'Uma destas referências já foi registrada com o mesmo valor e a mesma fonte.' : r.error.message); };
      // A referência vai primeiro: é a única que pode ser recusada por repetição
      if (refs.length) falha(await db.from('mercado_precos').insert(refs.map((m) => {
        const [a, n] = m.split('-').map(Number), fim = new Date(Date.UTC(a, n, 0)).toISOString().slice(0, 10);
        return { organization_id: organizationId, product_id: p.id, tipo: 'referencia', preco: Number(ref[m]), quantidade: 1, unidade: p.unit, fator: 1, unidade_produto: p.unit, fonte: fonte.trim(), fonte_url: url.trim() || null, data_coleta: hoje, data_referencia: fim > hoje ? hoje : fim, origem: 'manual' };
      })));
      if (gravar.length) falha(await db.from('produtos_preco_mensal').upsert(gravar.map((m) => ({ organization_id: organizationId, product_id: p.id, mes: `${m}-01`, preco: Number(coop[m]), unidade: p.unit, origem: 'informado', updated_at: new Date().toISOString() })), { onConflict: 'product_id,mes' }));
      if (tirar.length) falha(await db.from('produtos_preco_mensal').delete().eq('product_id', p.id).in('mes', tirar.map((m) => `${m}-01`)));
      toast.success('Histórico atualizado.'); onSalvo(); onFechar();
    } catch (e) { setErro((e as Error).message); } finally { setSalvando(false); }
  };
  return (
    <Dialog open onOpenChange={(o) => !o && onFechar()}>
      <DialogContent className="max-h-[92vh] max-w-xl overflow-y-auto">
        <DialogHeader><DialogTitle>Histórico de {p.name}</DialogTitle><DialogDescription>Preço em reais por {p.unit}. Deixe em branco o mês que você não sabe.</DialogDescription></DialogHeader>
        <div className="grid grid-cols-[4.5rem_1fr_1fr] items-center gap-x-3 gap-y-2 text-sm">
          <span /><b>Cooperativa</b><b>Nova referência externa</b>
          {validos.map((m) => <div key={m} className="contents"><span>{rotuloMes(m)}</span>
            <Input type="number" min={0} step="0.01" className="h-9" aria-label={`Preço da cooperativa em ${rotuloMes(m)}`} disabled={m === hoje.slice(0, 7)} value={coop[m]} onChange={(e) => { setErro(''); setCoop({ ...coop, [m]: e.target.value }); }} />
            <Input type="number" min={0} step="0.01" className="h-9" aria-label={`Referência em ${rotuloMes(m)}`} value={ref[m] ?? ''} onChange={(e) => { setErro(''); setRef({ ...ref, [m]: e.target.value }); }} /></div>)}
        </div>
        <p className="text-xs text-muted-foreground">O preço deste mês vem do cadastro do produto.</p>
        <div className="grid gap-3 sm:grid-cols-2"><div><Label htmlFor="pm-fonte">Fonte da referência</Label><Input id="pm-fonte" value={fonte} onChange={(e) => { setErro(''); setFonte(e.target.value); }} placeholder="Ex.: Boletim da CEASA-MA" /></div><div><Label htmlFor="pm-url">Endereço da fonte (opcional)</Label><Input id="pm-url" type="url" value={url} onChange={(e) => { setErro(''); setUrl(e.target.value); }} placeholder="https://" /></div></div>
        {erro && <p role="alert" className="text-sm text-destructive">{erro}</p>}
        <DialogFooter><Button variant="outline" onClick={onFechar}>Cancelar</Button><Button disabled={salvando} onClick={salvar}>{salvando ? 'Salvando...' : 'Salvar histórico'}</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
