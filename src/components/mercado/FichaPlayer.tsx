import { useEffect, useState } from 'react';
import { ExternalLink, Tag, X } from 'lucide-react';
import { toast } from 'sonner';
import SendLeadMessageButton from '@/components/vendas/SendLeadMessageButton';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { StatusPill } from '@/components/ui/StatusPill';
import { supabase } from '@/integrations/supabase/client';
import { dia, real, type Player, type PrecoNoMapa, type Produto } from '@/hooks/useMapaOportunidades';
import { TIPOS_PRECO, type Tom } from '@/lib/mercado';
import { ETAPAS, moverLead } from '@/lib/prospeccao';

export const tomDaNota = (n: number | null): Tom => (n == null ? 'neutral' : n >= 75 ? 'ok' : n >= 60 ? 'warn' : 'bad');
export const tomDaEtapa: Record<string, Tom> = { novo: 'neutral', qualificado: 'brand', contato: 'brand', negociacao: 'warn', convertido: 'ok', perdido: 'bad' };

export default function FichaPlayer({ player: p, precos, produtos, organizationId, ufPadrao, onFechar, onDetalhe, onPreco, onMudou }: {
  player: Player; precos: PrecoNoMapa[]; produtos: Produto[]; organizationId: string; ufPadrao: string; onFechar: () => void; onDetalhe: () => void; onPreco: () => void; onMudou: () => void;
}) {
  const [nota, setNota] = useState(''), [cidade, setCidade] = useState(''), [uf, setUf] = useState(''), [ocupado, setOcupado] = useState(false);
  useEffect(() => { setNota(''); setCidade(p.cidade ?? ''); setUf(p.uf ?? ufPadrao); }, [p.id, p.cidade, p.uf, ufPadrao]);
  const l = p.lead, endereco = l.endereco?.texto || l.endereco?.address || [p.cidade, p.uf].filter(Boolean).join('/'), contato = l.whatsapp || l.telefone;
  const fazer = async (f: () => Promise<void>, ok: string) => {
    setOcupado(true);
    try { await f(); toast.success(ok); onMudou(); } catch (e) { toast.error((e as Error).message); } finally { setOcupado(false); }
  };
  const registrar = () => fazer(async () => {
    const { error } = await supabase.from('lead_interacoes').insert({ organization_id: organizationId, lead_id: p.id, tipo: 'nota', descricao: nota.trim() });
    if (error) throw error;
    setNota('');
  }, 'Interação registrada.');

  const localizar = () => fazer(async () => {
    const { error } = await supabase.from('crm_leads').update({ cidade: cidade.trim(), estado: uf.trim().toUpperCase() }).eq('id', p.id).eq('organization_id', organizationId);
    if (error) throw error;
  }, 'Cidade salva.');

  return (
    <section aria-label={`Ficha de ${p.nome}`} className="space-y-4 rounded-[10px] border bg-card p-4 text-sm">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0"><h3 className="text-lg font-bold leading-tight">{p.nome}</h3><p className="text-muted-foreground">{p.categoria}</p></div>
        <Button variant="ghost" size="icon" className="h-8 w-8 shrink-0" aria-label="Fechar ficha" onClick={onFechar}><X /></Button>
      </div>
      <div className="flex flex-wrap gap-2">
        <StatusPill tone={tomDaNota(p.score)}>{p.score != null ? `Nota ${p.score}` : 'Ainda sem nota'}</StatusPill>
        <StatusPill tone={tomDaEtapa[p.etapa] ?? 'neutral'}>{ETAPAS.find((e) => e.id === p.etapa)?.titulo ?? p.etapa}</StatusPill>
        {p.distancia != null && <StatusPill tone="neutral">{p.distancia.toFixed(0)} km da base</StatusPill>}
      </div>
      <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1">
        <dt className="text-muted-foreground">Endereço</dt><dd>{endereco || 'Não informado'}{p.aproximado && <span className="block text-xs text-muted-foreground">No mapa, posição aproximada: centro da cidade.</span>}</dd>
        <dt className="text-muted-foreground">Contato</dt><dd>{contato ? <a className="underline underline-offset-2" href={`tel:${contato}`}>{contato}</a> : 'Não informado'}{l.email && <span className="block break-all">{l.email}</span>}</dd>
      </dl>
      {p.lat == null && <form className="space-y-2 rounded-lg bg-muted p-3" onSubmit={(e) => { e.preventDefault(); localizar(); }}>
        <p>{p.cidade ? 'Cidade não encontrada na lista do IBGE. Confira o nome e a UF para ele aparecer no mapa.' : 'Informe a cidade para ele aparecer no mapa.'}</p>
        <div className="flex items-end gap-2"><div className="min-w-0 flex-1"><Label htmlFor="ficha-cidade">Cidade</Label><Input id="ficha-cidade" value={cidade} onChange={(e) => setCidade(e.target.value)} /></div><div className="w-14"><Label htmlFor="ficha-uf">UF</Label><Input id="ficha-uf" maxLength={2} value={uf} onChange={(e) => setUf(e.target.value.toUpperCase())} /></div><Button type="submit" variant="outline" disabled={ocupado || !cidade.trim() || !/^[A-Z]{2}$/.test(uf)}>Salvar cidade</Button></div>
      </form>}
      {l.motivo_ia && <p>{l.motivo_ia}</p>}
      <div>
        <h4 className="mb-1 font-bold">Produtos compatíveis</h4>
        {p.produtos.length ? <ul className="space-y-1">{p.produtos.map((n) => { const pr = produtos.find((x) => x.name === n); return <li key={n} className="flex justify-between gap-2"><span>{n}</span><span className="tabular-nums text-muted-foreground">{Number(pr?.price_per_unit) > 0 ? `${real(Number(pr!.price_per_unit))}/${pr!.unit}` : 'sem preço'}</span></li>; })}</ul>
          : <p className="text-muted-foreground">{l.triado_em ? 'A IA não achou produto da cooperativa para este comprador.' : 'A IA ainda não analisou este comprador.'}</p>}
      </div>
      <div>
        <h4 className="mb-1 font-bold">Preços levantados aqui</h4>
        {precos.length ? <ul className="space-y-1">{precos.slice(0, 6).map((x) => <li key={x.id} className="flex justify-between gap-2"><span>{produtos.find((y) => y.id === x.product_id)?.name ?? 'Produto inativo'} <span className="text-xs text-muted-foreground">{TIPOS_PRECO[x.tipo]}, {dia(x.data_referencia)}</span></span><span className="whitespace-nowrap tabular-nums">{real(Number(x.preco_unitario))}/{x.unidade_produto}</span></li>)}</ul>
          : <p className="text-muted-foreground">Nenhum preço registrado.</p>}
        <Button variant="outline" size="sm" className="mt-2" onClick={onPreco}><Tag />Registrar preço</Button>
      </div>
      <div className="space-y-3 border-t pt-3">
        <div><Label htmlFor="ficha-etapa">Etapa do funil</Label>
          <Select value={p.etapa} disabled={ocupado} onValueChange={(e) => fazer(() => moverLead(l, e, organizationId), 'Etapa atualizada.')}><SelectTrigger id="ficha-etapa"><SelectValue /></SelectTrigger><SelectContent>{ETAPAS.map((e) => <SelectItem key={e.id} value={e.id}>{e.titulo}</SelectItem>)}</SelectContent></Select></div>
        <form className="flex items-end gap-2" onSubmit={(e) => { e.preventDefault(); if (nota.trim()) registrar(); }}>
          <div className="min-w-0 flex-1"><Label htmlFor="ficha-nota">Registrar interação</Label><Input id="ficha-nota" value={nota} onChange={(e) => setNota(e.target.value)} placeholder="Ex.: ligou, pediu visita" /></div>
          <Button type="submit" variant="outline" disabled={ocupado || !nota.trim()}>Salvar</Button>
        </form>
        <div className="flex flex-wrap items-center gap-2">
          <Button size="sm" onClick={onDetalhe}><ExternalLink />Abrir detalhe</Button>
          {contato && <SendLeadMessageButton lead={l} defaultMessage={l.mensagem_ia} label="Enviar mensagem" />}
        </div>
      </div>
    </section>
  );
}
