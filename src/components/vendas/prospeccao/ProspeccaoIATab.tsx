import { useCallback, useEffect, useMemo, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useOrganizationId } from '@/hooks/useOrganizationId';
import { useToast } from '@/hooks/use-toast';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Checkbox } from '@/components/ui/checkbox';
import { Progress } from '@/components/ui/progress';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Sparkles, Search, Loader2, Target, TrendingUp, Users, Trophy, FileText, Wand2 } from 'lucide-react';
import SendLeadMessageButton from '../SendLeadMessageButton';

const TIPOS = ['Restaurantes', 'Supermercados', 'Hortifrutis', 'Padarias', 'Hotéis', 'Lanchonetes', 'Escolas particulares', 'Hospitais', 'Distribuidoras de alimentos', 'Feiras e quitandas'];
const NOTA_QUALIFICADO = 60;

type Lead = any;
const ETAPAS = [
  { id: 'novo', titulo: 'Novo' },
  { id: 'qualificado', titulo: 'Qualificado' },
  { id: 'contato', titulo: 'Contatado' },
  { id: 'negociacao', titulo: 'Negociando' },
  { id: 'convertido', titulo: 'Ganho' },
  { id: 'perdido', titulo: 'Perdido' },
] as const;

const etapaDo = (l: Lead) => {
  if (l.status === 'novo') return (l.score ?? 0) >= NOTA_QUALIFICADO ? 'qualificado' : 'novo';
  if (l.status === 'proposta' || l.status === 'negociacao') return 'negociacao';
  return l.status;
};
const brl = (v: number) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 });

async function erroFn(error: any) {
  let t = '';
  try { t = (await error?.context?.text?.()) || ''; return JSON.parse(t).error || error?.message; } catch { return t || error?.message; }
}

export default function ProspeccaoIATab() {
  const organizationId = useOrganizationId();
  const { toast } = useToast();
  const [leads, setLeads] = useState<Lead[]>([]);
  const [produtos, setProdutos] = useState<any[]>([]);
  const [tipos, setTipos] = useState<string[]>(['Restaurantes', 'Supermercados']);
  const [cidade, setCidade] = useState('');
  const [estado, setEstado] = useState('TO');
  const [foco, setFoco] = useState<string[]>([]);
  const [limite, setLimite] = useState(20);
  const [enriquecer, setEnriquecer] = useState(true);
  const [rodando, setRodando] = useState(false);
  const [progresso, setProgresso] = useState({ msg: '', pct: 0 });
  const [filtroNota, setFiltroNota] = useState(0);
  const [filtroCidade, setFiltroCidade] = useState('todas');
  const [filtroTipo, setFiltroTipo] = useState('todos');
  const [aberto, setAberto] = useState<Lead | null>(null);

  const carregar = useCallback(async () => {
    if (!organizationId) return;
    const [{ data: l }, { data: p }] = await Promise.all([
      supabase.from('crm_leads').select('*').eq('organization_id', organizationId).order('score', { ascending: false, nullsFirst: false }).limit(1000),
      supabase.from('products').select('id,name,unit,price_per_unit').eq('organization_id', organizationId).eq('is_active', true).order('name'),
    ]);
    setLeads(l || []);
    setProdutos(p || []);
  }, [organizationId]);
  useEffect(() => { carregar(); }, [carregar]);

  const triar = async (ids: string[], onLote?: (i: number, total: number) => void) => {
    for (let i = 0; i < ids.length; i += 10) {
      onLote?.(i, ids.length);
      const { error } = await supabase.functions.invoke('prospeccao-ia', {
        body: { action: 'triar', organization_id: organizationId, lead_ids: ids.slice(i, i + 10), produtos_foco: foco, enriquecer },
      });
      if (error) throw new Error(await erroFn(error));
    }
  };

  const rodarCampanha = async () => {
    if (!organizationId || !cidade.trim() || tipos.length === 0) {
      toast({ title: 'Informe a cidade e pelo menos um tipo de estabelecimento', variant: 'destructive' });
      return;
    }
    setRodando(true);
    try {
      const { data: camp, error: ce } = await supabase.from('prospeccao_campanhas').insert({
        organization_id: organizationId, nome: `${tipos.join(', ')} — ${cidade}/${estado}`, tipos, cidade, estado, produtos: foco, limite_creditos: limite,
      }).select().single();
      if (ce) throw ce;
      let usados = 0, encontrados = 0;
      const novosIds: string[] = [];
      let repetidosTotal = 0;
      const BUSCAS = 5;
      let parou = false;
      for (let i = 0; i < tipos.length && !parou; i++) {
        for (let b = 0; b < BUSCAS; b++) {
          if (usados + 2 > limite) break;
          const pct = ((i + b / BUSCAS) / tipos.length) * 50;
          setProgresso({ msg: `${tipos[i]} — busca ${b + 1} de ${BUSCAS} na Linkfy...`, pct });
          const { data, error } = await supabase.functions.invoke('linkfy-prospeccao', {
            body: { organization_id: organizationId, query: `${tipos[i]} em ${cidade}`, city: cidade, state: estado, page: b, max_pages: 1 },
          });
          if (error) throw new Error(await erroFn(error));
          if (data?.error) {
            // Créditos ou limite do mês: sem nada encontrado é erro; no meio da campanha, analisa o que já veio
            if (!encontrados) throw new Error(data.error);
            toast({ title: 'A busca parou antes do fim', description: data.error });
            parou = true;
            break;
          }
          usados += data?.creditos_consumidos || 0;
          const places = (data?.results || []).slice(0, 20);
          encontrados += places.length;
          if (places.length === 0) break;
          const { data: imp, error: ie } = await supabase.functions.invoke('prospeccao-ia', {
            body: { action: 'importar', organization_id: organizationId, campanha_id: camp.id, places, tipo: tipos[i], cidade, estado },
          });
          if (ie) throw new Error(await erroFn(ie));
          const ids = imp?.ids || [];
          const rep = imp?.repetidos ?? (places.length - ids.length);
          repetidosTotal += rep;
          novosIds.push(...ids);
          setProgresso({ msg: `${tipos[i]} — busca ${b + 1} de ${BUSCAS}: ${places.length} encontrados, ${rep} repetidos, ${ids.length} novos`, pct });
          if (ids.length === 0) break;
        }
      }
      await triar(novosIds, (i, t) => setProgresso({ msg: `DeepSeek analisando ${Math.min(i + 10, t)} de ${t}...`, pct: 50 + (i / Math.max(t, 1)) * 50 }));
      const creditosWeb = enriquecer ? novosIds.length : 0;
      await supabase.from('prospeccao_campanhas').update({ creditos_usados: usados + creditosWeb, total_encontrados: encontrados, total_novos: novosIds.length }).eq('id', camp.id);
      toast({ title: 'Campanha concluída', description: `${encontrados} encontrados, ${repetidosTotal} repetidos descartados, ${novosIds.length} novos analisados pela IA.` });
      await carregar();
    } catch (e: any) {
      toast({ title: 'Erro na campanha', description: e.message, variant: 'destructive' });
    }
    setRodando(false);
    setProgresso({ msg: '', pct: 0 });
  };

  const triarPendentes = async () => {
    const ids = leads.filter((l) => !l.triado_em).map((l) => l.id).slice(0, 50);
    if (!ids.length) { toast({ title: 'Todos os leads já foram analisados' }); return; }
    setRodando(true);
    try {
      await triar(ids, (i, t) => setProgresso({ msg: `DeepSeek analisando ${Math.min(i + 10, t)} de ${t}...`, pct: (i / t) * 100 }));
      toast({ title: `${ids.length} leads analisados` });
      await carregar();
    } catch (e: any) { toast({ title: 'Erro', description: e.message, variant: 'destructive' }); }
    setRodando(false);
    setProgresso({ msg: '', pct: 0 });
  };

  const mover = async (lead: Lead, etapa: string) => {
    const status = etapa === 'qualificado' ? 'novo' : etapa;
    const patch: any = { status };
    if (etapa === 'qualificado' && (lead.score ?? 0) < NOTA_QUALIFICADO) patch.score = NOTA_QUALIFICADO;
    if (etapa === 'novo' && (lead.score ?? 0) >= NOTA_QUALIFICADO) patch.score = NOTA_QUALIFICADO - 1;
    if (etapa === 'convertido') { patch.convertido = true; patch.convertido_em = new Date().toISOString(); }
    setLeads((ls) => ls.map((l) => (l.id === lead.id ? { ...l, ...patch } : l)));
    await supabase.from('crm_leads').update(patch).eq('id', lead.id);
    await supabase.from('lead_interacoes').insert({ organization_id: organizationId, lead_id: lead.id, tipo: 'etapa', descricao: `Movido para ${ETAPAS.find((e) => e.id === etapa)?.titulo}` });
  };

  const cidades = useMemo(() => [...new Set(leads.map((l) => l.cidade).filter(Boolean))].sort(), [leads]);
  const categorias = useMemo(() => [...new Set(leads.map((l) => l.categoria).filter(Boolean))].sort(), [leads]);
  const filtrados = leads.filter((l) => (l.score ?? 0) >= filtroNota && (filtroCidade === 'todas' || l.cidade === filtroCidade) && (filtroTipo === 'todos' || l.categoria === filtroTipo));

  const painel = useMemo(() => {
    const por: Record<string, number> = {};
    filtrados.forEach((l) => { const e = etapaDo(l); por[e] = (por[e] || 0) + 1; });
    const ativos = filtrados.filter((l) => !['perdido'].includes(l.status));
    const potencial = ativos.reduce((s, l) => s + (Number(l.potencial_mensal) || 0), 0);
    const ganhos = por.convertido || 0;
    const fechados = ganhos + (por.perdido || 0);
    const tiposMap: Record<string, { n: number; soma: number }> = {};
    filtrados.filter((l) => l.score != null && l.categoria).forEach((l) => {
      const t = (tiposMap[l.categoria] ||= { n: 0, soma: 0 }); t.n++; t.soma += l.score;
    });
    const melhores = Object.entries(tiposMap).map(([k, v]) => ({ k, media: v.soma / v.n, n: v.n })).sort((a, b) => b.media - a.media).slice(0, 5);
    return { por, potencial, conversao: fechados ? (ganhos / fechados) * 100 : 0, melhores, pendentes: leads.filter((l) => !l.triado_em).length };
  }, [filtrados, leads]);

  return (
    <div className="space-y-4">
      <div className="grid gap-3 md:grid-cols-4">
        <Card><CardContent className="pt-4"><div className="flex items-center gap-2 text-muted-foreground text-sm"><Users className="h-4 w-4" />Leads no funil</div><p className="text-2xl font-bold">{filtrados.length}</p><p className="text-xs text-muted-foreground">{painel.por.qualificado || 0} qualificados</p></CardContent></Card>
        <Card><CardContent className="pt-4"><div className="flex items-center gap-2 text-muted-foreground text-sm"><TrendingUp className="h-4 w-4" />Potencial mensal</div><p className="text-2xl font-bold">{brl(painel.potencial)}</p><p className="text-xs text-muted-foreground">estimado pela IA (ativos)</p></CardContent></Card>
        <Card><CardContent className="pt-4"><div className="flex items-center gap-2 text-muted-foreground text-sm"><Trophy className="h-4 w-4" />Conversão</div><p className="text-2xl font-bold">{painel.conversao.toFixed(0)}%</p><p className="text-xs text-muted-foreground">{painel.por.convertido || 0} ganhos · {painel.por.perdido || 0} perdidos</p></CardContent></Card>
        <Card><CardContent className="pt-4"><div className="flex items-center gap-2 text-muted-foreground text-sm"><Target className="h-4 w-4" />Melhores tipos</div>
          {painel.melhores.length ? painel.melhores.slice(0, 3).map((m) => <p key={m.k} className="text-xs truncate">{m.k}: <b>{m.media.toFixed(0)}</b> ({m.n})</p>) : <p className="text-xs text-muted-foreground">sem análises ainda</p>}
        </CardContent></Card>
      </div>

      <Card>
        <CardHeader><CardTitle className="flex items-center gap-2 text-lg"><Sparkles className="h-5 w-5 text-primary" />Nova campanha de prospecção</CardTitle></CardHeader>
        <CardContent className="space-y-4">
          <div>
            <Label>Tipos de estabelecimento</Label>
            <div className="flex flex-wrap gap-2 mt-2">
              {TIPOS.map((t) => (
                <Badge key={t} variant={tipos.includes(t) ? 'default' : 'outline'} className="cursor-pointer" onClick={() => setTipos((x) => (x.includes(t) ? x.filter((y) => y !== t) : [...x, t]))}>{t}</Badge>
              ))}
            </div>
          </div>
          <div className="grid gap-3 md:grid-cols-4">
            <div className="md:col-span-2"><Label>Cidade</Label><Input value={cidade} onChange={(e) => setCidade(e.target.value)} placeholder="Ex.: Araguaína" /></div>
            <div><Label>UF</Label><Input value={estado} maxLength={2} onChange={(e) => setEstado(e.target.value.toUpperCase())} /></div>
            <div><Label>Limite de créditos Linkfy</Label><Input type="number" min={2} value={limite} onChange={(e) => setLimite(Number(e.target.value) || 2)} /></div>
          </div>
          <div>
            <Label>Produtos em foco (opcional)</Label>
            <div className="flex flex-wrap gap-2 mt-2 max-h-28 overflow-y-auto">
              {produtos.map((p) => (
                <Badge key={p.id} variant={foco.includes(p.name) ? 'default' : 'outline'} className="cursor-pointer" onClick={() => setFoco((x) => (x.includes(p.name) ? x.filter((y) => y !== p.name) : [...x, p.name]))}>{p.name}</Badge>
              ))}
            </div>
          </div>
          <label className="flex items-center gap-2 text-sm"><Checkbox checked={enriquecer} onCheckedChange={(v) => setEnriquecer(!!v)} />Pesquisar cada estabelecimento na web (Linkfy) antes da análise — usa ~1 crédito por estabelecimento</label>
          {rodando && progresso.msg && <div className="space-y-1"><p className="text-sm text-muted-foreground">{progresso.msg}</p><Progress value={progresso.pct} /></div>}
          <div className="flex flex-wrap gap-2">
            <Button onClick={rodarCampanha} disabled={rodando} className="gap-2">{rodando ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />}Buscar e analisar</Button>
            <Button variant="outline" onClick={triarPendentes} disabled={rodando} className="gap-2"><Wand2 className="h-4 w-4" />Analisar leads sem nota ({painel.pendentes})</Button>
          </div>
        </CardContent>
      </Card>

      <div className="flex flex-wrap gap-3 items-end">
        <div><Label>Nota mínima</Label><Input type="number" className="w-24" min={0} max={100} value={filtroNota} onChange={(e) => setFiltroNota(Number(e.target.value) || 0)} /></div>
        <div><Label>Cidade</Label><Select value={filtroCidade} onValueChange={setFiltroCidade}><SelectTrigger className="w-44"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="todas">Todas</SelectItem>{cidades.map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}</SelectContent></Select></div>
        <div><Label>Tipo</Label><Select value={filtroTipo} onValueChange={setFiltroTipo}><SelectTrigger className="w-52"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="todos">Todos</SelectItem>{categorias.map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}</SelectContent></Select></div>
      </div>

      <div className="grid gap-3 grid-cols-1 md:grid-cols-3 xl:grid-cols-6">
        {ETAPAS.map((et) => {
          const itens = filtrados.filter((l) => etapaDo(l) === et.id);
          return (
            <div key={et.id} className="rounded-lg border bg-muted/40 p-2 min-h-[200px]"
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => { const id = e.dataTransfer.getData('lead'); const l = leads.find((x) => x.id === id); if (l && etapaDo(l) !== et.id) mover(l, et.id); }}>
              <div className="flex justify-between items-center px-1 mb-2"><span className="font-semibold text-sm">{et.titulo}</span><Badge variant="secondary">{itens.length}</Badge></div>
              <div className="space-y-2 max-h-[600px] overflow-y-auto">
                {itens.slice(0, 100).map((l) => (
                  <div key={l.id} draggable onDragStart={(e) => e.dataTransfer.setData('lead', l.id)} onClick={() => setAberto(l)}
                    className="rounded-md border bg-card p-2 cursor-pointer hover:border-primary transition-colors">
                    <div className="flex justify-between gap-1"><p className="text-sm font-medium leading-tight line-clamp-2">{l.nome}</p>
                      {l.score != null && <Badge variant={l.score >= 75 ? 'default' : l.score >= NOTA_QUALIFICADO ? 'secondary' : 'outline'} className="shrink-0">{l.score}</Badge>}</div>
                    <p className="text-xs text-muted-foreground truncate">{[l.categoria, l.cidade].filter(Boolean).join(' · ')}</p>
                    {l.potencial_mensal > 0 && <p className="text-xs font-medium text-primary">{brl(Number(l.potencial_mensal))}/mês</p>}
                  </div>
                ))}
              </div>
            </div>
          );
        })}
      </div>

      <LeadDialog lead={aberto} produtos={produtos} onClose={() => setAberto(null)} organizationId={organizationId} onChange={carregar} />
    </div>
  );
}

function LeadDialog({ lead, produtos, onClose, organizationId, onChange }: { lead: Lead | null; produtos: any[]; onClose: () => void; organizationId: string | null; onChange: () => void }) {
  const [hist, setHist] = useState<any[]>([]);
  const [nota, setNota] = useState('');
  const [proposta, setProposta] = useState('');
  useEffect(() => {
    if (!lead) return;
    setProposta('');
    supabase.from('lead_interacoes').select('*').eq('lead_id', lead.id).order('created_at', { ascending: false }).then(({ data }) => setHist(data || []));
  }, [lead]);
  if (!lead) return null;

  const gerarProposta = () => {
    const itens = produtos.filter((p) => (lead.produtos_sugeridos || []).includes(p.name));
    const linhas = itens.map((p) => `• ${p.name}: ${Number(p.price_per_unit).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })} / ${p.unit}`);
    setProposta(`Olá, ${lead.nome}! Segue nossa proposta de produtos frescos da agricultura familiar:\n\n${linhas.join('\n') || '• (selecione produtos no catálogo)'}\n\nEntregamos em ${lead.cidade || 'sua cidade'}. Podemos montar um pedido semanal para vocês?`);
  };
  const addNota = async () => {
    if (!nota.trim()) return;
    await supabase.from('lead_interacoes').insert({ organization_id: organizationId, lead_id: lead.id, tipo: 'nota', descricao: nota.trim() });
    setNota('');
    const { data } = await supabase.from('lead_interacoes').select('*').eq('lead_id', lead.id).order('created_at', { ascending: false });
    setHist(data || []);
  };

  return (
    <Dialog open={!!lead} onOpenChange={(o) => { if (!o) { onClose(); onChange(); } }}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader><DialogTitle>{lead.nome}</DialogTitle></DialogHeader>
        <div className="space-y-3 text-sm">
          <div className="flex flex-wrap gap-2">
            {lead.score != null && <Badge>Nota {lead.score}</Badge>}
            {lead.porte && <Badge variant="secondary">Porte {lead.porte}</Badge>}
            {lead.potencial_mensal > 0 && <Badge variant="outline">{brl(Number(lead.potencial_mensal))}/mês</Badge>}
            {lead.avaliacao && <Badge variant="outline">★ {lead.avaliacao}</Badge>}
          </div>
          <p className="text-muted-foreground">{[lead.categoria, lead.endereco?.texto || lead.endereco?.address, lead.telefone].filter(Boolean).join(' · ')}</p>
          {lead.website && <a href={lead.website} target="_blank" rel="noreferrer" className="text-primary underline break-all">{lead.website}</a>}
          {lead.motivo_ia && <p><b>Por que essa nota:</b> {lead.motivo_ia}</p>}
          {lead.produtos_sugeridos?.length > 0 && <div className="flex flex-wrap gap-1">{lead.produtos_sugeridos.map((p: string) => <Badge key={p} variant="secondary">{p}</Badge>)}</div>}
          {lead.mensagem_ia && <div className="rounded-md bg-muted p-3 whitespace-pre-wrap">{lead.mensagem_ia}</div>}
          <div className="flex flex-wrap gap-2">
            <SendLeadMessageButton lead={lead} defaultMessage={lead.mensagem_ia} label="Enviar abordagem" />
            <Button size="sm" variant="outline" className="h-7 gap-1 text-xs" onClick={gerarProposta}><FileText className="h-3 w-3" />Gerar proposta</Button>
          </div>
          {proposta && (
            <div className="space-y-2">
              <Textarea rows={8} value={proposta} onChange={(e) => setProposta(e.target.value)} />
              <SendLeadMessageButton lead={lead} defaultMessage={proposta} label="Enviar proposta" />
            </div>
          )}
          <div className="border-t pt-3 space-y-2">
            <Label>Histórico de contatos</Label>
            <div className="flex gap-2"><Input value={nota} onChange={(e) => setNota(e.target.value)} placeholder="Ex.: ligou, pediu visita na terça" /><Button size="sm" onClick={addNota}>Registrar</Button></div>
            {hist.map((h) => <p key={h.id} className="text-xs"><span className="text-muted-foreground">{new Date(h.created_at).toLocaleString('pt-BR')} · {h.tipo}:</span> {h.descricao}</p>)}
            {!hist.length && <p className="text-xs text-muted-foreground">Nenhum contato registrado.</p>}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
