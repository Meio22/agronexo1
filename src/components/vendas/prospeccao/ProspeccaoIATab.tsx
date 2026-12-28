import { useCallback, useEffect, useMemo, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useOrganizationId } from '@/hooks/useOrganizationId';
import { useToast } from '@/hooks/use-toast';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Sparkles, Target, TrendingUp, Users, Trophy } from 'lucide-react';
import { brl, ETAPAS, etapaDo, moverLead, mudancaDeEtapa, NOTA_QUALIFICADO, type Lead } from '@/lib/prospeccao';
import CampanhaForm from './CampanhaForm';
import LeadDialog from './LeadDialog';

export default function ProspeccaoIATab() {
  const organizationId = useOrganizationId();
  const { toast } = useToast();
  const [leads, setLeads] = useState<Lead[]>([]);
  const [produtos, setProdutos] = useState<any[]>([]);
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

  const mover = async (lead: Lead, etapa: string) => {
    setLeads((ls) => ls.map((l) => (l.id === lead.id ? { ...l, ...mudancaDeEtapa(lead, etapa) } : l)));
    try { await moverLead(lead, etapa, organizationId!); } catch (e: any) {
      toast({ title: 'Não foi possível mover', description: e.message, variant: 'destructive' });
      carregar();
    }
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
    return { por, potencial, conversao: fechados ? (ganhos / fechados) * 100 : 0, melhores };
  }, [filtrados]);
  const pendentes = useMemo(() => leads.filter((l) => !l.triado_em).map((l) => l.id as string), [leads]);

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
        <CardContent><CampanhaForm produtos={produtos} pendentes={pendentes} onFim={carregar} /></CardContent>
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
