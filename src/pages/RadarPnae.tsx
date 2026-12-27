import { useEffect, useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Switch } from '@/components/ui/switch';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Radar, RefreshCw, Sparkles, FileText, ExternalLink, Plus, Trash2, AlertTriangle, Download, Save, PackagePlus, MapPin, ChevronLeft, ChevronRight, Wand2, CheckCircle2, XCircle } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { useOrganizationId } from '@/hooks/useOrganizationId';
import { toast } from 'sonner';
import jsPDF from 'jspdf';
import { useRef } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import PnaeGuidelines from './PnaeGuidelines';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { Checkbox } from '@/components/ui/checkbox';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { ProjetoVenda } from '@/components/radar/ProjetoVenda';

const db = supabase as any;
const MESES = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];
const STATUS_ITEM: Record<string, { label: string; variant: 'default' | 'secondary' | 'destructive' | 'outline' }> = {
  compativel: { label: 'Compatível', variant: 'default' },
  parcial: { label: 'Parcial', variant: 'secondary' },
  revisao_necessaria: { label: 'Revisão necessária', variant: 'outline' },
  sem_volume: { label: 'Produzimos — informar volume', variant: 'secondary' },
  incompativel: { label: 'Incompatível', variant: 'destructive' },
};
const toList = (s: string) => s.split(/[,;\n]/).map((x) => x.trim()).filter(Boolean);
const UFS = ['AC', 'AL', 'AM', 'AP', 'BA', 'CE', 'DF', 'ES', 'GO', 'MA', 'MG', 'MS', 'MT', 'PA', 'PB', 'PE', 'PI', 'PR', 'RJ', 'RN', 'RO', 'RR', 'RS', 'SC', 'SE', 'SP', 'TO'];
const fmtDate = (d?: string | null) => (d ? new Date(d).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', dateStyle: 'short', timeStyle: 'short' }) : '—');
const diasAte = (d?: string | null) => (d ? Math.ceil((new Date(d).getTime() - Date.now()) / 864e5) : null);

async function invoke(body: Record<string, unknown>) {
  const { data, error } = await supabase.functions.invoke('radar-pnae', { body });
  if (error) {
    let msg = error.message;
    try { msg = (await (error as any).context?.json())?.error ?? msg; } catch { /* */ }
    throw new Error(msg);
  }
  if (data?.error) throw new Error(data.error);
  return data;
}


const BRL = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
const fmtBRL = (v: any) => (v == null || isNaN(Number(v)) || Number(v) <= 0 ? '—' : BRL.format(Number(v)));
const num = (v: any) => { const n = Number(String(v ?? '').replace(/\./g, '').replace(',', '.')); return typeof v === 'number' ? v : isNaN(n) ? null : n; };
function precoItem(c: any, i: any, k: number) {
  const find = (arr: any[] | undefined) => (arr ?? []).find((x: any) => x.numero_item != null && String(x.numero_item) === String(i.numero_item)) ?? (arr ?? [])[k];
  const p = find(c.itens); const e = find(c.extracao?.itens);
  let unit = num(p?.preco_unitario), total = num(p?.preco_total), fonte = 'PNCP';
  if (!(unit && unit > 0) && num(e?.preco_unitario)) { unit = num(e?.preco_unitario); total = num(e?.preco_total); fonte = 'do edital'; }
  if (!(total && total > 0) && unit && i.volume_demanda) total = unit * Number(i.volume_demanda);
  return { unit: unit && unit > 0 ? unit : null, total: total && total > 0 ? total : null, fonte };
}
function valoresChamada(r: any) {
  let produz = 0, proposta = 0;
  (r.comparacao?.itens ?? []).forEach((i: any, k: number) => {
    const p = precoItem(r, i, k);
    if (['compativel', 'parcial', 'sem_volume', 'revisao_necessaria'].includes(i.status) && i.produto) produz += p.total ?? 0;
    if (p.unit && i.volume_sugerido > 0) proposta += p.unit * Number(i.volume_sugerido);
  });
  return { produz, proposta };
}
const anoChamada = (r: any) => { const d = r.data_publicacao ?? r.comparacao?.publicacao ?? r.prazo_final; return d ? String(d).slice(0, 4) : null; };
function totalEstimado(r: any) {
  const s = (r.itens ?? []).reduce((a: number, i: any) => a + (num(i.preco_total) || (num(i.preco_unitario) ?? 0) * (Number(i.quantidade) || 0)), 0);
  return s > 0 ? s : num(r.raw?.[0]?.raw?.valorTotalEstimado ?? r.raw?.valorTotalEstimado ?? r.comparacao?.valor_estimado);
}

export default function RadarPnae() {
  const org = useOrganizationId();
  const [params, setParams] = useSearchParams();
  const RADAR_TABS = ['oportunidades', 'perfil', 'produtos', 'fontes', 'diretrizes'];
  const tab = RADAR_TABS.includes(params.get('tab') || '') ? params.get('tab')! : 'oportunidades';
  const setTab = (v: string) => setParams((prev) => { const n = new URLSearchParams(prev); n.set('tab', v); return n; }, { replace: true });
  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3">
        <Radar className="h-8 w-8 text-primary" />
        <div>
          <h1 className="text-2xl font-bold">Radar PNAE</h1>
          <p className="text-sm text-muted-foreground">Encontra chamadas públicas, lê os editais e compara com a sua produção. Tudo passa por revisão humana — nada é enviado automaticamente.</p>
        </div>
      </div>
      {org && (
        <Tabs value={tab} onValueChange={setTab}>
          <TabsList>
            <TabsTrigger value="oportunidades">Oportunidades</TabsTrigger>
            <TabsTrigger value="perfil">Perfil de atuação</TabsTrigger>
            <TabsTrigger value="produtos">Produção</TabsTrigger>
            <TabsTrigger value="fontes">Fontes</TabsTrigger>
            <TabsTrigger value="diretrizes">Diretrizes PNAE</TabsTrigger>
          </TabsList>
          <TabsContent value="oportunidades"><Oportunidades org={org} abrirPerfil={() => setTab('perfil')} /></TabsContent>
          <TabsContent value="perfil"><Perfil org={org} /></TabsContent>
          <TabsContent value="produtos"><Produtos org={org} /></TabsContent>
          <TabsContent value="fontes"><Fontes org={org} /></TabsContent>
          <TabsContent value="diretrizes">
            <p className="my-4 text-sm text-muted-foreground">Quanto cada município compra da agricultura familiar: <a className="text-foreground underline" href="https://www.gov.br/fnde/pt-br/acesso-a-informacao/acoes-e-programas/programas/pnae/consultas/pnae-dados-da-agricultura-familiar" target="_blank" rel="noreferrer">ver o painel oficial do FNDE</a>. Os dados mais recentes podem ser de anos anteriores.</p>
            <PnaeGuidelines />
          </TabsContent>
        </Tabs>
      )}
    </div>
  );
}

function Oportunidades({ org, abrirPerfil }: { org: string; abrirPerfil: () => void }) {
  const [rows, setRows] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [filtro, setFiltro] = useState('todas');
  const [busca, setBusca] = useState('');
  const [sel, setSel] = useState<any | null>(null);
  const [lastExec, setLastExec] = useState<any | null>(null);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [view, setView] = useState<'lista' | 'mapa'>('lista');
  const [perfil, setPerfil] = useState<any | null>(null);
  const [carregou, setCarregou] = useState(false);
  const [fAno, setFAno] = useState('todos'); const [fStatus, setFStatus] = useState('todos'); const [fPrazo, setFPrazo] = useState('todos');
  const [semVolume, setSemVolume] = useState(0); const [recalc, setRecalc] = useState(false);
  const [fUf, setFUf] = useState('todos'); const [codeagroOutros, setCodeagroOutros] = useState(false);

  const load = async () => {
    setLoading(true);
    const [{ data }, { data: ex }] = await Promise.all([
      db.from('radar_chamadas').select('*').eq('organization_id', org).order('aderencia', { ascending: false, nullsFirst: false }).limit(500),
      db.from('radar_execucoes').select('*').eq('organization_id', org).order('started_at', { ascending: false }).limit(1).maybeSingle(),
    ]);
    const { data: pf, error: pfErro } = await db.from('radar_perfil').select('base_lat,base_lng,raio_km,base_municipio,ufs,municipios').eq('organization_id', org).maybeSingle();
    const { data: pr } = await db.from('radar_produtos').select('volume_mensal').eq('organization_id', org);
    setSemVolume((pr ?? []).filter((p: any) => !Object.values(p.volume_mensal ?? {}).some((v: any) => Number(v) > 0)).length);
    setRows(data ?? []); setLastExec(ex); setPerfil(pf); setCarregou(!pfErro); setLoading(false);
  };
  useEffect(() => { load(); }, [org]);

  const sync = async () => {
    setSyncing(true);
    try {
      const doPerfil: string[] = perfil?.ufs ?? [];
      const ufs: string[] = fUf !== 'todos' ? [fUf] : doPerfil;
      if (!ufs.length) { toast.error('Cadastre ao menos uma UF no perfil do Radar.'); return; }
      let novas = 0, atualizadas = 0, falhou = false;
      for (const uf of ufs) {
        toast.message(`Buscando chamadas em ${uf}…`);
        try {
          // busca longa volta como "parcial": repetir continua de onde parou
          let r: any;
          for (let vez = 1; vez <= 3; vez++) {
            r = (await invoke({ action: 'sync', organization_id: org, uf })).pncp;
            novas += r?.novas ?? 0; atualizadas += r?.atualizadas ?? 0;
            if (r?.erro || !r?.parcial) break;
            if (vez < 3) toast.message(`${uf}: o PNCP está lento, continuando a busca…`);
          }
          if (r?.erro) { falhou = true; toast.error(`${uf}: ${r.erro}`); }
          else if (r?.parcial) { falhou = true; toast.warning(`${uf}: o PNCP não entregou tudo. Clique em "Buscar agora" mais tarde para completar.`); }
        } catch (e: any) { falhou = true; toast.error(`${uf}: ${e.message}`); }
      }
      if (ufs.some((u) => u.toUpperCase() === 'SP')) {
        try {
          toast.message('Buscando editais no CODEAGRO (SP)…');
          const c = await invoke({ action: 'sync_codeagro', organization_id: org, incluir_outros: codeagroOutros });
          if (c.erro) toast.error(c.erro); else { novas += c.novas ?? 0; if (c.novas) toast.success(`${c.novas} chamada(s) novas no CODEAGRO.`); }
        } catch (e: any) { toast.error(`CODEAGRO: ${e.message}`); }
      }
      try {
        const p = await invoke({ action: 'sync_portais', organization_id: org });
        let portal = p.novas ?? 0;
        const lotes = Math.min(7, Math.ceil((p.total ?? 0) / 9)) - 1;
        for (let i = 0; i < lotes; i++) { const q = await invoke({ action: 'sync_portais', organization_id: org }); portal += q.novas ?? 0; }
        novas += portal;
        if (portal) toast.success(`${portal} chamada(s) encontradas nos sites das prefeituras.`);
      } catch (e: any) { toast.error(`Fontes monitoradas: ${e.message}`); }
      try {
        let offset: number | null = 0, web = 0;
        while (offset != null) {
          const w = await invoke({ action: 'sync_web', organization_id: org, offset });
          if (w.erro) { toast.error(`Pesquisa web indisponível: ${w.erro}`); break; }
          if (!w.total) break;
          toast.message(`Pesquisa web: cidades ${offset + 1}–${Math.min(offset + 8, w.total)} de ${w.total}…`);
          web += w.novas ?? 0; offset = w.proximo;
        }
        novas += web;
        if (web) toast.success(`${web} chamada(s) encontradas na pesquisa web.`);
      } catch (e: any) { toast.error(`Pesquisa web: ${e.message}`); }
      (falhou ? toast.message : toast.success)(`Busca ${falhou ? 'terminada com falhas' : 'concluída'}: ${novas} novas, ${atualizadas} alteradas.`);
      await load();
    } catch (e: any) { toast.error(e.message); } finally { setSyncing(false); }
  };

  const [soPerfil, setSoPerfil] = useState(false);
  const [semUf, setSemUf] = useState(false);
  const ufOk = (r: any) => { if (fUf !== 'todos') return String(r.uf ?? '').toUpperCase() === fUf; const ufs = (perfil?.ufs ?? []).map((u: string) => u.toUpperCase()); if (!ufs.length) return true; if (!r.uf) return semUf; return ufs.includes(String(r.uf).toUpperCase()); };
  const noPerfil = (r: any) => {
    const n = (v?: string | null) => (v ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
    const ufs = (perfil?.ufs ?? []).map(n); if (ufs.length && !ufs.includes(n(r.uf))) return false;
    const muns = (perfil?.municipios ?? []).map((m: string) => n(String(m).split('/')[0])); return !muns.length || muns.includes(n(r.municipio));
  };
  const list = useMemo(() => rows.filter((r) => {
    if (!ufOk(r)) return false;
    if (soPerfil && r.uf && !noPerfil(r)) return false;
    if (filtro === 'abertas' && !(r.status === 'aberto' || r.status === 'retificado')) return false;
    if (filtro === 'pistas' && r.confirmada) return false;
    if (filtro === 'compat' && !(r.aderencia > 0)) return false;
    if (fAno !== 'todos' && anoChamada(r) !== fAno) return false;
    if (fStatus === 'pista' ? r.confirmada : fStatus !== 'todos' && r.status !== fStatus) return false;
    if (fPrazo !== 'todos') { const d = diasAte(r.prazo_final);
      if (fPrazo === 'sem' ? d !== null : d === null) return false;
      if (fPrazo === '7' && !(d! >= 0 && d! <= 7)) return false;
      if (fPrazo === '30' && !(d! >= 0 && d! <= 30)) return false;
      if (fPrazo === 'prazo' && !(d! >= 0)) return false;
      if (fPrazo === 'vencidas' && !(d! < 0)) return false; }
    if (busca && !`${r.objeto} ${r.orgao} ${r.municipio}`.toLowerCase().includes(busca.toLowerCase())) return false;
    return true;
  }).sort((a, b) => {
    const ta = a.prazo_final ? new Date(a.prazo_final).getTime() : Infinity;
    const tb = b.prazo_final ? new Date(b.prazo_final).getTime() : Infinity;
    return ta - tb;
  }), [rows, filtro, busca, soPerfil, semUf, perfil, fAno, fStatus, fPrazo, fUf]);
  useEffect(() => { setPage(1); }, [filtro, busca, pageSize, soPerfil, semUf, fAno, fStatus, fPrazo, fUf]);
  const anos = useMemo(() => [...new Set(rows.map(anoChamada).filter(Boolean) as string[])].sort().reverse(), [rows]);
  const tot = useMemo(() => list.reduce((a, r) => { const v = valoresChamada(r); const t = totalEstimado(r) ?? 0; return { total: a.total + t, abertas: a.abertas + (r.status === 'aberto' || r.status === 'retificado' ? t : 0), produz: a.produz + v.produz, proposta: a.proposta + v.proposta }; }, { total: 0, abertas: 0, produz: 0, proposta: 0 }), [list]);
  const recomparar = async () => { setRecalc(true); try { const r = await invoke({ action: 'recomparar', organization_id: org }); toast.success(`${r.recalculadas} chamada(s) reavaliadas com seus produtos.`); await load(); } catch (e: any) { toast.error(e.message); } finally { setRecalc(false); } };
  const totalPages = Math.max(1, Math.ceil(list.length / pageSize));
  const pageRows = list.slice((page - 1) * pageSize, page * pageSize);

  const urgentes = rows.filter((r) => { const d = diasAte(r.prazo_final); return d !== null && d >= 0 && d <= 7 && r.status !== 'encerrado'; }).length;

  return (
    <div className="space-y-4 mt-4">
      {carregou && !perfil?.ufs?.length && (
        <div role="alert" className="flex flex-wrap items-center gap-3 rounded-lg border border-primary p-3 text-sm">
          A busca no PNCP está parada: falta escolher os estados atendidos pela cooperativa.
          <Button size="sm" onClick={abrirPerfil}>Escolher estados</Button>
        </div>
      )}
      <div className="grid gap-4 md:grid-cols-4">
        <Card><CardHeader className="pb-2"><CardDescription>Chamadas encontradas</CardDescription><CardTitle>{rows.length}</CardTitle></CardHeader></Card>
        <Card><CardHeader className="pb-2"><CardDescription>Com aderência</CardDescription><CardTitle>{rows.filter((r) => r.aderencia > 0).length}</CardTitle></CardHeader></Card>
        <Card><CardHeader className="pb-2"><CardDescription>Prazo em até 7 dias</CardDescription><CardTitle className={urgentes ? 'text-destructive' : ''}>{urgentes}</CardTitle></CardHeader></Card>
        <Card><CardHeader className="pb-2"><CardDescription>Última busca</CardDescription><CardTitle className="text-base">{fmtDate(lastExec?.finished_at ?? lastExec?.started_at)}{lastExec?.status === 'erro' ? ' (falhou)' : lastExec?.status === 'parcial' ? ' (incompleta)' : ''}</CardTitle></CardHeader></Card>
      </div>
      <div className="grid gap-4 md:grid-cols-5">
        <Card><CardHeader className="pb-2"><CardDescription>Valor total encontrado</CardDescription><CardTitle className="text-xl">{fmtBRL(tot.total)}</CardTitle></CardHeader></Card>
        <Card><CardHeader className="pb-2"><CardDescription>Valor em chamadas abertas</CardDescription><CardTitle className="text-xl">{fmtBRL(tot.abertas)}</CardTitle></CardHeader></Card>
        <Card><CardHeader className="pb-2"><CardDescription>Itens que produzimos</CardDescription><CardTitle className="text-xl text-primary">{fmtBRL(tot.produz)}</CardTitle></CardHeader></Card>
        <Card><CardHeader className="pb-2"><CardDescription>Proposta possível (volume confirmado)</CardDescription><CardTitle className="text-xl">{fmtBRL(tot.proposta)}</CardTitle></CardHeader></Card>
        <Card><CardHeader className="pb-2"><CardDescription>Chamadas / municípios</CardDescription><CardTitle className="text-xl">{list.length} / {new Set(list.map((r) => r.municipio).filter(Boolean)).size}</CardTitle></CardHeader></Card>
      </div>
      {semVolume > 0 && <Card className="border-primary"><CardContent className="py-3 flex flex-wrap items-center gap-3 text-sm"><span><b>{semVolume} produto(s) sem volume mensal.</b> Preencha os volumes na aba Produção para calcular propostas — itens que vocês produzem aparecem como "Produzimos — informar volume".</span><Button size="sm" variant="outline" disabled={recalc} onClick={recomparar}>{recalc ? 'Reavaliando…' : 'Reavaliar com meus produtos'}</Button></CardContent></Card>}
      <div className="flex flex-wrap gap-2 items-center">
        <Input placeholder="Buscar por objeto, órgão ou município" value={busca} onChange={(e) => setBusca(e.target.value)} className="max-w-sm" />
        <Select value={fUf} onValueChange={setFUf}>
          <SelectTrigger className="w-44" aria-label="Estado"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="todos">Todos do perfil</SelectItem>
            {((perfil?.ufs ?? []) as string[]).map((u) => String(u).toUpperCase()).sort().map((u) => <SelectItem key={u} value={u}>{u}</SelectItem>)}
          </SelectContent>
        </Select>
        <Select value={filtro} onValueChange={setFiltro}>
          <SelectTrigger className="w-48"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="abertas">Abertas</SelectItem>
            <SelectItem value="compat">Com aderência</SelectItem>
            <SelectItem value="pistas">Pistas a confirmar</SelectItem>
            <SelectItem value="todas">Todas</SelectItem>
          </SelectContent>
        </Select>
        <Select value={fAno} onValueChange={setFAno}><SelectTrigger className="w-32"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="todos">Todos os anos</SelectItem>{anos.map((a) => <SelectItem key={a} value={a}>{a}</SelectItem>)}</SelectContent></Select>
        <Select value={fStatus} onValueChange={setFStatus}><SelectTrigger className="w-44"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="todos">Todos os status</SelectItem><SelectItem value="aberto">Aberta</SelectItem><SelectItem value="retificado">Retificada</SelectItem><SelectItem value="encerrado">Encerrada</SelectItem><SelectItem value="resultado_publicado">Resultado publicado</SelectItem><SelectItem value="pista">Pista (a confirmar)</SelectItem></SelectContent></Select>
        <Select value={fPrazo} onValueChange={setFPrazo}><SelectTrigger className="w-44"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="todos">Qualquer prazo</SelectItem><SelectItem value="7">Vence em 7 dias</SelectItem><SelectItem value="30">Vence em 30 dias</SelectItem><SelectItem value="prazo">Ainda no prazo</SelectItem><SelectItem value="vencidas">Vencidas</SelectItem><SelectItem value="sem">Sem prazo</SelectItem></SelectContent></Select>
        {semVolume === 0 && <Button variant="outline" disabled={recalc} onClick={recomparar}>{recalc ? 'Reavaliando…' : 'Reavaliar com meus produtos'}</Button>}
        <label className="flex items-center gap-2 text-sm text-muted-foreground"><input type="checkbox" checked={soPerfil} onChange={(e) => setSoPerfil(e.target.checked)} />Somente do meu perfil</label>
        <label className="flex items-center gap-2 text-sm text-muted-foreground"><input type="checkbox" checked={semUf} onChange={(e) => setSemUf(e.target.checked)} />Mostrar sem estado identificado</label>
        <div className="flex-1" />
        <Tabs value={view} onValueChange={(v) => setView(v as any)}><TabsList><TabsTrigger value="lista">Lista</TabsTrigger><TabsTrigger value="mapa"><MapPin className="h-4 w-4 mr-1" />Mapa</TabsTrigger></TabsList></Tabs>
        {(fUf === 'SP' || (fUf === 'todos' && ((perfil?.ufs ?? []) as string[]).some((u) => String(u).toUpperCase() === 'SP'))) && <label className="flex items-center gap-2 text-sm"><Switch checked={codeagroOutros} onCheckedChange={setCodeagroOutros} />Incluir PPAIS/PAA</label>}
        <Button onClick={sync} disabled={syncing || !perfil?.ufs?.length}><RefreshCw className={`h-4 w-4 mr-2 ${syncing ? 'animate-spin' : ''}`} />{syncing ? 'Buscando… (pode levar alguns minutos)' : 'Buscar agora'}</Button>
      </div>
      {view === 'mapa' ? <MapaOportunidades rows={list} perfil={perfil} onOpen={setSel} /> : (<>
      <Card>
        <Table>
          <TableHeader><TableRow><TableHead>Aderência</TableHead><TableHead>Chamada</TableHead><TableHead>Município</TableHead><TableHead>Prazo</TableHead><TableHead>Status</TableHead></TableRow></TableHeader>
          <TableBody>
            {loading && <TableRow><TableCell colSpan={5} className="text-center text-muted-foreground">Carregando…</TableCell></TableRow>}
            {!loading && !list.length && <TableRow><TableCell colSpan={5} className="text-center text-muted-foreground py-8">Nenhuma chamada. Preencha o perfil de atuação e clique em "Buscar agora".</TableCell></TableRow>}
            {pageRows.map((r) => {
              const d = diasAte(r.prazo_final);
              return (
                <TableRow key={r.id} className="cursor-pointer" onClick={() => setSel(r)}>
                  <TableCell><span className={`font-semibold ${r.aderencia >= 60 ? 'text-primary' : r.aderencia > 0 ? '' : 'text-muted-foreground'}`}>{r.aderencia ?? '—'}{r.aderencia != null && '%'}</span></TableCell>
                  <TableCell className="max-w-md">
                    <div className="font-medium line-clamp-2">{r.objeto}</div>
                    <div className="text-xs text-muted-foreground">{r.orgao} {r.numero ? `· ${r.numero}` : ''}</div>
                    {r.resumo_compatibilidade && <div className="text-xs mt-1">{r.resumo_compatibilidade}</div>}
                    {totalEstimado(r) ? <div className="text-xs mt-1 font-medium">Valor estimado: {fmtBRL(totalEstimado(r))}</div> : null}
                  </TableCell>
                  <TableCell>{r.municipio ?? '—'}{r.uf ? `/${r.uf}` : ''}{!noPerfil(r) && <Badge variant="outline" className="ml-2">Fora do perfil</Badge>}{r.origem === 'web' && <Badge variant="secondary" className="ml-2">Pesquisa web</Badge>}{r.origem === 'codeagro' && <Badge variant="brand" className="ml-2">CODEAGRO</Badge>}</TableCell>
                  <TableCell>
                    <div>{fmtDate(r.prazo_final)}</div>
                    {d !== null && d >= 0 && d <= 7 && <Badge variant="destructive" className="mt-1">{d === 0 ? 'Hoje' : `${d} dia(s)`}</Badge>}
                  </TableCell>
                  <TableCell className="space-y-1">
                    <Badge variant={r.status === 'encerrado' ? 'secondary' : 'outline'}>{r.status}</Badge>
                    {!r.confirmada && <Badge variant="outline" className="block w-fit">pista</Badge>}
                    {r.revisao_status === 'alterada' && <Badge variant="destructive" className="block w-fit">mudou</Badge>}
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </Card>
      <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
        <span className="text-muted-foreground">{list.length ? `${(page - 1) * pageSize + 1}–${Math.min(page * pageSize, list.length)} de ${list.length}` : '0 chamadas'}</span>
        <div className="flex items-center gap-2">
          <span className="text-muted-foreground">Por página</span>
          <Select value={String(pageSize)} onValueChange={(v) => setPageSize(Number(v))}><SelectTrigger className="w-20 h-8"><SelectValue /></SelectTrigger><SelectContent>{[10, 20, 50, 100].map((n) => <SelectItem key={n} value={String(n)}>{n}</SelectItem>)}</SelectContent></Select>
          <Button size="sm" variant="outline" disabled={page <= 1} onClick={() => setPage(page - 1)}><ChevronLeft className="h-4 w-4" />Anterior</Button>
          <span>Página {page} de {totalPages}</span>
          <Button size="sm" variant="outline" disabled={page >= totalPages} onClick={() => setPage(page + 1)}>Próxima<ChevronRight className="h-4 w-4" /></Button>
        </div>
      </div>
      </>)}
      {sel && <Detalhe org={org} chamada={sel} onClose={() => setSel(null)} onChanged={async () => { await load(); const { data } = await db.from('radar_chamadas').select('*').eq('id', sel.id).single(); setSel(data); }} />}
    </div>
  );
}

function Detalhe({ org, chamada: c, onClose, onChanged }: { org: string; chamada: any; onClose: () => void; onChanged: () => Promise<void> }) {
  const [busy, setBusy] = useState<string | null>(null);
  const [versoes, setVersoes] = useState<any[]>([]);
  const [tab, setTab] = useState('itens');
  const navigate = useNavigate();
  const [venda, setVenda] = useState<{ id: string; name: string } | null>(null);
  useEffect(() => { db.from('contracts').select('id,name').eq('radar_chamada_id', c.id).order('created_at', { ascending: false }).limit(1).then(({ data }: any) => setVenda(data?.[0] ?? null)); }, [c.id]);
  useEffect(() => { db.from('radar_chamada_versoes').select('id,tipo,captured_at,arquivos,hash').eq('chamada_id', c.id).order('captured_at', { ascending: false }).then(({ data }: any) => setVersoes(data ?? [])); }, [c.id, c.minuta]);

  const run = async (action: string) => {
    setBusy(action);
    try { await invoke({ action, organization_id: org, chamada_id: c.id }); toast.success(action === 'analisar' ? 'Edital analisado.' : 'Minuta gerada.'); await onChanged(); }
    catch (e: any) { toast.error(e.message); } finally { setBusy(null); }
  };
  const ext = c.extracao; const cmp = c.comparacao; const arquivos = versoes[0]?.arquivos ?? [];

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-5xl max-h-[90vh] overflow-y-auto">
        <DialogHeader><DialogTitle className="pr-8">{c.objeto}</DialogTitle></DialogHeader>
        <div className="grid md:grid-cols-3 gap-3 text-sm">
          <div><span className="text-muted-foreground">Órgão:</span> {c.orgao ?? '—'}</div>
          <div><span className="text-muted-foreground">Número:</span> {c.numero ?? '—'}</div>
          <div><span className="text-muted-foreground">Local:</span> {c.municipio ?? '—'}/{c.uf ?? '—'}</div>
          <div><span className="text-muted-foreground">Abertura:</span> {fmtDate(c.data_abertura)}</div>
          <div><span className="text-muted-foreground">Prazo final:</span> {fmtDate(c.prazo_final)}</div>
          <div><span className="text-muted-foreground">Aderência:</span> <b>{c.aderencia ?? '—'}%</b></div>
          {totalEstimado(c) ? <div><span className="text-muted-foreground">Valor estimado:</span> <b>{fmtBRL(totalEstimado(c))}</b></div> : null}
        </div>
        <div className="flex flex-wrap gap-2">
          {c.url_origem && <Button variant="outline" size="sm" asChild><a href={c.url_origem} target="_blank" rel="noreferrer"><ExternalLink className="h-4 w-4 mr-1" />Publicação original</a></Button>}
          {!c.confirmada && <Button size="sm" variant="secondary" onClick={async () => { await db.from('radar_chamadas').update({ confirmada: true, status: 'aberto', revisao_status: 'nova' }).eq('id', c.id); await onChanged(); }}>Confirmar como publicação oficial</Button>}
          <Button size="sm" onClick={() => run('analisar')} disabled={!!busy}><Sparkles className="h-4 w-4 mr-1" />{busy === 'analisar' ? 'Lendo edital…' : ext ? 'Reanalisar edital' : 'Ler edital com IA'}</Button>
          <Button size="sm" variant="secondary" onClick={() => setTab('minuta')} disabled={!c.confirmada}><FileText className="h-4 w-4 mr-1" />Gerar projeto de venda (Anexo VI)</Button>
          {venda
            ? <Button size="sm" variant="outline" asChild><Link to={`/contracts/${venda.id}`}>Ver venda criada</Link></Button>
            : <Button size="sm" variant="outline" disabled={!cmp?.itens?.length} title={cmp?.itens?.length ? undefined : 'Leia o edital primeiro para ter a lista de itens'} onClick={() => navigate('/contracts', { state: {
                chamada: { id: c.id, numero: c.numero, orgao: c.orgao, cnpj_comprador: c.cnpj_comprador, municipio: c.municipio, uf: c.uf, prazo_final: c.prazo_final, objeto: c.objeto },
                itens: cmp.itens.map((i: any, k: number) => ({ produto: i.produto, descricao: i.descricao, unidade: i.unidade, volume_demanda: i.volume_demanda, volume_sugerido: i.volume_sugerido, preco: precoItem(c, i, k).unit })),
              } })}><PackagePlus className="h-4 w-4 mr-1" />Criar venda</Button>}
        </div>

        {(cmp?.eliminatorios?.length > 0 || c.pendencias?.length > 0) && (
          <Card className="border-destructive/40"><CardContent className="pt-4 space-y-1 text-sm">
            {cmp?.eliminatorios?.map((e: string, i: number) => <div key={i} className="flex gap-2 text-destructive"><AlertTriangle className="h-4 w-4 shrink-0" />{e}</div>)}
            {c.pendencias?.map((p: string, i: number) => <div key={i} className="flex gap-2"><AlertTriangle className="h-4 w-4 shrink-0 text-muted-foreground" />{p}</div>)}
          </CardContent></Card>
        )}

        <Tabs value={tab} onValueChange={setTab}>
          <TabsList><TabsTrigger value="itens">Itens x produção</TabsTrigger><TabsTrigger value="extracao">Dados do edital</TabsTrigger><TabsTrigger value="minuta">Projeto de venda</TabsTrigger><TabsTrigger value="versoes">Versões ({versoes.length})</TabsTrigger></TabsList>
          <TabsContent value="itens">
            <Table>
              <TableHeader><TableRow><TableHead>#</TableHead><TableHead>Item do edital</TableHead><TableHead>Demanda</TableHead><TableHead>Disponível</TableHead><TableHead>Sugerido</TableHead><TableHead>Valor unit. ref.</TableHead><TableHead>Valor total ref.</TableHead><TableHead>Proposta sugerida</TableHead><TableHead>Situação</TableHead></TableRow></TableHeader>
              <TableBody>
                {(cmp?.itens ?? []).map((i: any, k: number) => { const pr = precoItem(c, i, k); return (
                  <TableRow key={k}>
                    <TableCell>{i.numero_item ?? k + 1}</TableCell>
                    <TableCell><div>{i.descricao}</div><div className="text-xs text-muted-foreground">{i.justificativa}</div></TableCell>
                    <TableCell>{i.volume_demanda ?? '—'} {i.unidade}</TableCell>
                    <TableCell>{i.volume_disponivel_confirmado}</TableCell>
                    <TableCell className="font-medium">{i.volume_sugerido}</TableCell>
                    <TableCell className="whitespace-nowrap">{fmtBRL(pr.unit)}{pr.unit && pr.fonte !== 'PNCP' && <div className="text-xs text-muted-foreground">{pr.fonte}</div>}</TableCell>
                    <TableCell className="whitespace-nowrap">{fmtBRL(pr.total)}</TableCell>
                    <TableCell className="whitespace-nowrap font-medium">{pr.unit && i.volume_sugerido > 0 ? fmtBRL(pr.unit * Number(i.volume_sugerido)) : '—'}</TableCell>
                    <TableCell><Badge variant={STATUS_ITEM[i.status]?.variant}>{STATUS_ITEM[i.status]?.label ?? i.status}</Badge></TableCell>
                  </TableRow>
                ); })}
                {cmp?.itens?.length > 0 && (() => { const t = cmp.itens.reduce((a: any, i: any, k: number) => { const pr = precoItem(c, i, k); a.ref += pr.total ?? 0; a.prop += pr.unit && i.volume_sugerido > 0 ? pr.unit * Number(i.volume_sugerido) : 0; return a; }, { ref: 0, prop: 0 }); return (
                  <TableRow className="font-semibold"><TableCell colSpan={6} className="text-right">Totais</TableCell><TableCell>{fmtBRL(t.ref)}</TableCell><TableCell>{fmtBRL(t.prop)}</TableCell><TableCell /></TableRow>
                ); })()}
                {!cmp?.itens?.length && <TableRow><TableCell colSpan={9} className="text-center text-muted-foreground">Sem itens estruturados. Clique em "Ler edital com IA".</TableCell></TableRow>}
              </TableBody>
            </Table>
          </TabsContent>
          <TabsContent value="extracao" className="space-y-3 text-sm">
            {!ext && <p className="text-muted-foreground">O edital ainda não foi lido pela IA.</p>}
            {ext && (<>
              <div className="text-xs text-muted-foreground">Arquivos lidos: {(ext.arquivos_lidos ?? []).join(', ') || '—'} · {fmtDate(ext.analisado_em)}</div>
              <div><b>Classificação:</b> {ext.classificacao?.programa} · {ext.classificacao?.tipo_documento} · confiança {ext.classificacao?.confianca}</div>
              <div><b>Datas:</b> {Object.entries(ext.datas ?? {}).map(([k, v]) => `${k.replace(/_/g, ' ')}: ${v ?? 'não identificado'}`).join(' · ')}</div>
              <Section title="Documentos exigidos" items={ext.documentos_exigidos} />
              <Section title="Elegibilidade e prioridades" items={ext.elegibilidade_e_prioridades} />
              <Section title="Retificações detectadas" items={ext.retificacoes_detectadas} />
              <Section title="Evidências" items={ext.evidencias_gerais} />
              {ext.itens?.length > 0 && <Section title="Itens extraídos (com evidência)" items={ext.itens.map((i: any) => `${i.numero_item ?? ''} ${i.descricao_literal} — ${i.quantidade ?? '?'} ${i.unidade_literal ?? ''} ${i.preco_unitario ? `R$ ${i.preco_unitario}` : ''} ${i.evidencias?.map((e: any) => typeof e === 'string' ? e : `[${e.arquivo ?? ''} p.${e.pagina ?? '?'}: "${e.trecho ?? ''}"]`).join(' ') ?? ''}`)} />}
            </>)}
          </TabsContent>
          <TabsContent value="minuta">
            {tab === 'minuta' && <ProjetoVenda org={org} chamada={c} itens={(cmp?.itens ?? []).map((i: any, k: number) => ({ i, k })).filter(({ i }: any) => i.produto && Number(i.volume_sugerido) > 0).map(({ i, k }: any) => ({ produto: i.produto, descricao: i.descricao, unidade: i.unidade ?? '', quantidade: Number(i.volume_sugerido), preco: precoItem(c, i, k).unit ?? 0 }))} catalogo={(cmp?.itens ?? []).map((i: any, k: number) => ({ descricao: i.descricao, unidade: i.unidade ?? '', preco: precoItem(c, i, k).unit ?? 0 }))} />}
          </TabsContent>
          <TabsContent value="versoes" className="space-y-2 text-sm">
            {arquivos.length > 0 && <div><b>Anexos atuais:</b> {arquivos.map((a: any, i: number) => <a key={i} className="underline mr-3" href={a.url} target="_blank" rel="noreferrer">{a.titulo ?? a.tipo}</a>)}</div>}
            {versoes.map((v) => <div key={v.id} className="flex gap-3"><Badge variant="outline">{v.tipo}</Badge>{fmtDate(v.captured_at)} <code className="text-xs text-muted-foreground">{v.hash.slice(0, 12)}</code></div>)}
          </TabsContent>
        </Tabs>
      </DialogContent>
    </Dialog>
  );
}

function Section({ title, items }: { title: string; items?: any[] }) {
  if (!items?.length) return null;
  return <div><b>{title}</b><ul className="list-disc pl-5">{items.map((x, i) => <li key={i}>{typeof x === 'string' ? x : JSON.stringify(x)}</li>)}</ul></div>;
}

function Perfil({ org }: { org: string }) {
  const [p, setP] = useState<any>(null);
  const [pronto, setPronto] = useState<boolean | null>(null); // null = carregando, false = falhou
  const [f, setF] = useState({ ufs: '', municipios: '', certificacoes: '', documentos: '', capacidade_entrega: '', beneficiamento: false, monitor_ativo: false, termos_busca: '' });
  useEffect(() => {
    db.from('radar_perfil').select('*').eq('organization_id', org).maybeSingle().then(async ({ data, error }: any) => {
      if (error) { setPronto(false); return; }
      let d = data;
      if (!d) {
        const { data: o } = await supabase.from('organizations').select('state, city').eq('id', org).maybeSingle();
        d = { ufs: o?.state ? [o.state] : [], municipios: [], certificacoes: [], documentos: [], termos_busca: ['agricultura familiar', 'pnae', 'alimentação escolar', 'gêneros alimentícios'], beneficiamento: false, monitor_ativo: false };
      }
      setP(data);
      setF({ ufs: (d.ufs ?? []).join(', '), municipios: (d.municipios ?? []).join(', '), certificacoes: (d.certificacoes ?? []).join(', '), documentos: (d.documentos ?? []).join(', '), capacidade_entrega: d.capacidade_entrega ?? '', beneficiamento: !!d.beneficiamento, monitor_ativo: d.monitor_ativo !== false, termos_busca: (d.termos_busca ?? []).join(', ') });
      setPronto(true);
    });
  }, [org]);
  const ufs = toList(f.ufs).map((u) => u.toUpperCase()).filter((u) => UFS.includes(u));
  const save = async () => {
    if (!ufs.length) { toast.error('Escolha ao menos um estado.'); return; }
    const row = { organization_id: org, ufs, municipios: toList(f.municipios), certificacoes: toList(f.certificacoes), documentos: toList(f.documentos), capacidade_entrega: f.capacidade_entrega || null, beneficiamento: f.beneficiamento, monitor_ativo: f.monitor_ativo, termos_busca: toList(f.termos_busca) };
    const { error } = await db.from('radar_perfil').upsert(row, { onConflict: 'organization_id' });
    if (error) toast.error(error.message); else { toast.success('Perfil salvo.'); setP(row); }
  };
  // sem os dados carregados, salvar apagaria o perfil existente
  if (!pronto) return <p role={pronto === false ? 'alert' : 'status'} className="mt-4 text-sm text-muted-foreground">{pronto === false ? 'Não foi possível carregar o perfil. Recarregue a página.' : 'Carregando perfil…'}</p>;
  return (
    <>
    <Card className="mt-4"><CardHeader><CardTitle>Área e capacidade de atendimento</CardTitle><CardDescription>Usado para filtrar chamadas e aplicar as regras eliminatórias.{!p && ' Escolha ao menos um estado e salve para ligar a busca no PNCP.'}</CardDescription></CardHeader>
      <CardContent className="grid md:grid-cols-2 gap-4">
        <div><Label id="radar-ufs">Estados atendidos</Label>
          <ToggleGroup type="multiple" size="sm" variant="outline" aria-labelledby="radar-ufs" className="flex-wrap justify-start mt-1" value={ufs} onValueChange={(v) => setF({ ...f, ufs: v.join(', ') })}>
            {UFS.map((u) => <ToggleGroupItem key={u} value={u} className="w-11 data-[state=on]:bg-primary data-[state=on]:text-primary-foreground">{u}</ToggleGroupItem>)}
          </ToggleGroup></div>
        <div><Label>Municípios que consegue atender (vazio = toda a UF)</Label><Textarea rows={2} value={f.municipios} onChange={(e) => setF({ ...f, municipios: e.target.value })} /></div>
        <div><Label>Documentos que a cooperativa possui</Label><Textarea rows={3} value={f.documentos} onChange={(e) => setF({ ...f, documentos: e.target.value })} placeholder="CAF jurídica, CND federal, CND estadual, alvará sanitário…" /></div>
        <div><Label>Certificações</Label><Textarea rows={3} value={f.certificacoes} onChange={(e) => setF({ ...f, certificacoes: e.target.value })} placeholder="Orgânico, SIM, SIE…" /></div>
        <div><Label>Capacidade de entrega / logística</Label><Textarea rows={2} value={f.capacidade_entrega} onChange={(e) => setF({ ...f, capacidade_entrega: e.target.value })} placeholder="Ex.: 2 caminhões, entregas semanais até 150 km" /></div>
        <div><Label>Termos de busca</Label><Textarea rows={2} value={f.termos_busca} onChange={(e) => setF({ ...f, termos_busca: e.target.value })} /></div>
        <div className="flex items-center gap-2"><Switch checked={f.beneficiamento} onCheckedChange={(v) => setF({ ...f, beneficiamento: v })} /><Label>Faz beneficiamento</Label></div>
        <div className="flex items-center gap-2"><Switch checked={f.monitor_ativo} onCheckedChange={(v) => setF({ ...f, monitor_ativo: v })} /><Label>Busca automática diária (usa créditos de IA)</Label></div>
        <div className="md:col-span-2"><Button onClick={save}><Save className="h-4 w-4 mr-2" />Salvar perfil</Button></div>
      </CardContent>
    </Card>
    <BuscaInteligente org={org} />
    </>
  );
}

function BuscaInteligente({ org }: { org: string }) {
  const [q, setQ] = useState('');
  const [opts, setOpts] = useState<any[]>([]);
  const [base, setBase] = useState<any | null>(null);
  const [raio, setRaio] = useState(150);
  const [vizinhos, setVizinhos] = useState(false);
  const [busy, setBusy] = useState(false);
  const [res, setRes] = useState<any | null>(null);
  const [marcadas, setMarcadas] = useState<Set<string>>(new Set());

  useEffect(() => {
    (async () => {
      const { data: pf } = await db.from('radar_perfil').select('base_municipio, base_codigo_ibge, raio_km').eq('organization_id', org).maybeSingle();
      if (pf?.base_codigo_ibge) { setBase({ codigo_ibge: pf.base_codigo_ibge, label: pf.base_municipio }); setQ(pf.base_municipio); if (pf.raio_km) setRaio(pf.raio_km); return; }
      const { data: o } = await supabase.from('organizations').select('city, state').eq('id', org).maybeSingle();
      if (o?.city) {
        const { data: m } = await db.from('radar_municipios').select('*').ilike('nome', o.city).limit(5);
        const hit = (m ?? []).find((x: any) => !o.state || x.uf === o.state.toUpperCase()) ?? m?.[0];
        if (hit) { setBase({ codigo_ibge: hit.codigo_ibge, label: `${hit.nome}/${hit.uf}` }); setQ(`${hit.nome}/${hit.uf}`); }
      }
    })();
  }, [org]);

  useEffect(() => {
    if (!q || q.length < 3 || base?.label === q) { setOpts([]); return; }
    const t = setTimeout(async () => { const { data } = await db.from('radar_municipios').select('*').ilike('nome', `%${q.split('/')[0]}%`).order('nome').limit(8); setOpts(data ?? []); }, 250);
    return () => clearTimeout(t);
  }, [q]);

  const mapear = async () => {
    if (!base) { toast.error('Escolha o município de partida.'); return; }
    setBusy(true); setRes(null);
    try {
      const r = await invoke({ action: 'mapear_raio', organization_id: org, base_codigo_ibge: base.codigo_ibge, raio_km: raio, incluir_vizinhos: vizinhos });
      setRes(r); setMarcadas(new Set(r.fontes.filter((f: any) => f.verificada).map((f: any) => f.url)));
      toast.success(`${r.total_cidades} cidades no raio. Perfil atualizado.`);
    } catch (e: any) { toast.error(e.message); } finally { setBusy(false); }
  };
  const adicionar = async () => {
    const sel = res.fontes.filter((f: any) => marcadas.has(f.url));
    if (!sel.length) return;
    const { error } = await db.from('radar_fontes').insert(sel.map((f: any) => ({ organization_id: org, nome: f.nome || f.url, url: f.url, tipo: f.tipo ?? 'portal', municipio: f.municipio, distancia_km: f.distancia_km, sugerida_por_ia: true, verificada: !!f.verificada })));
    if (error) toast.error(error.message); else { toast.success(`${sel.length} fontes adicionadas às Fontes monitoradas.`); setRes({ ...res, fontes: res.fontes.filter((f: any) => !marcadas.has(f.url)) }); setMarcadas(new Set()); }
  };

  return (
    <Card className="mt-4"><CardHeader><CardTitle className="flex items-center gap-2"><Wand2 className="h-5 w-5" />Busca inteligente por raio de atuação</CardTitle><CardDescription>Calcula as cidades dentro do raio (coordenadas do IBGE), atualiza UFs e municípios do perfil e pede à IA as fontes oficiais de cada cidade. Cada endereço é conferido antes de você aprovar.</CardDescription></CardHeader>
      <CardContent className="space-y-4">
        <div className="grid md:grid-cols-[1fr_160px_auto] gap-3 items-end">
          <div className="relative"><Label>Ponto de partida</Label><Input value={q} onChange={(e) => { setQ(e.target.value); setBase(null); }} placeholder="Digite o município" />
            {opts.length > 0 && <div className="absolute z-20 mt-1 w-full rounded-md border bg-popover shadow">{opts.map((m) => <button key={m.codigo_ibge} type="button" className="block w-full text-left px-3 py-1.5 text-sm hover:bg-accent" onClick={() => { setBase({ codigo_ibge: m.codigo_ibge, label: `${m.nome}/${m.uf}` }); setQ(`${m.nome}/${m.uf}`); setOpts([]); }}>{m.nome}/{m.uf}</button>)}</div>}
          </div>
          <div><Label>Raio (km)</Label><Input type="number" min={10} max={600} value={raio} onChange={(e) => setRaio(Number(e.target.value))} /></div>
          <Button onClick={mapear} disabled={busy}><Wand2 className="h-4 w-4 mr-2" />{busy ? 'Mapeando… (até 1 min)' : 'Mapear cidades e fontes com IA'}</Button>
        </div>
        <label className="flex items-center gap-2 text-sm"><Switch checked={vizinhos} onCheckedChange={setVizinhos} />Incluir estados vizinhos <span className="text-muted-foreground">(desligado: só cidades do mesmo estado do ponto de partida)</span></label>
        {res && (<>
          <div className="text-sm"><b>{res.total_cidades}</b> cidades em até {raio} km de {res.base}: <span className="text-muted-foreground">{res.cidades.slice(0, 40).map((c: any) => `${c.nome}/${c.uf} (${c.distancia_km} km)`).join(', ')}{res.cidades.length > 40 ? '…' : ''}</span></div>
          <Table>
            <TableHeader><TableRow><TableHead className="w-8" /><TableHead>Fonte sugerida</TableHead><TableHead>Cidade</TableHead><TableHead>Distância</TableHead><TableHead>Conferência</TableHead></TableRow></TableHeader>
            <TableBody>
              {res.fontes.map((f: any) => (
                <TableRow key={f.url}>
                  <TableCell><Checkbox checked={marcadas.has(f.url)} onCheckedChange={(v) => { const s = new Set(marcadas); v ? s.add(f.url) : s.delete(f.url); setMarcadas(s); }} /></TableCell>
                  <TableCell><div>{f.nome}</div><a href={f.url} target="_blank" rel="noreferrer" className="text-xs underline text-muted-foreground">{f.url}</a></TableCell>
                  <TableCell>{f.municipio}</TableCell>
                  <TableCell>{f.distancia_km != null ? `${f.distancia_km} km` : '—'}</TableCell>
                  <TableCell>{f.verificada ? <span className="flex items-center gap-1 text-primary"><CheckCircle2 className="h-4 w-4" />Confirmada{f.motivo === 'via Linkfy' ? ' (via Linkfy)' : f.motivo === 'endereço corrigido' ? ' (endereço corrigido)' : ''}</span> : <span className="flex items-center gap-1 text-muted-foreground"><XCircle className="h-4 w-4" />Não confirmada ({f.motivo})</span>}</TableCell>
                </TableRow>
              ))}
              {!res.fontes.length && <TableRow><TableCell colSpan={5} className="text-center text-muted-foreground">Nenhuma fonte nova sugerida.</TableCell></TableRow>}
            </TableBody>
          </Table>
          <Button onClick={adicionar} disabled={!marcadas.size}><Plus className="h-4 w-4 mr-2" />Adicionar {marcadas.size} às Fontes monitoradas</Button>
        </>)}
      </CardContent>
    </Card>
  );
}

const corAderencia = (a: number) => (a >= 60 ? 'hsl(var(--primary))' : a >= 30 ? 'hsl(38 92% 50%)' : a > 0 ? 'hsl(25 95% 53%)' : 'hsl(var(--muted-foreground))');

function MapaOportunidades({ rows, perfil, onOpen }: { rows: any[]; perfil: any; onOpen: (r: any) => void }) {
  const el = useRef<HTMLDivElement>(null);
  const map = useRef<L.Map | null>(null);
  const layer = useRef<L.LayerGroup | null>(null);
  const openRef = useRef(onOpen); openRef.current = onOpen;
  const semLocal = rows.filter((r) => r.lat == null).length;

  useEffect(() => {
    if (!el.current || map.current) return;
    map.current = L.map(el.current).setView([-14.2, -51.9], 4);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { attribution: '&copy; OpenStreetMap' }).addTo(map.current);
    layer.current = L.layerGroup().addTo(map.current);
    return () => { map.current?.remove(); map.current = null; };
  }, []);

  useEffect(() => {
    const m = map.current, g = layer.current; if (!m || !g) return;
    g.clearLayers();
    const pts: [number, number][] = [];
    if (perfil?.base_lat != null) {
      L.marker([perfil.base_lat, perfil.base_lng]).bindTooltip(`Cooperativa — ${perfil.base_municipio ?? ''}`).addTo(g);
      if (perfil.raio_km) L.circle([perfil.base_lat, perfil.base_lng], { radius: perfil.raio_km * 1000, color: 'hsl(var(--primary))', weight: 1, fillOpacity: 0.05 }).addTo(g);
      pts.push([perfil.base_lat, perfil.base_lng]);
    }
    const porMun = new Map<string, any[]>();
    rows.filter((r) => r.lat != null).forEach((r) => { const k = `${r.lat},${r.lng}`; porMun.set(k, [...(porMun.get(k) ?? []), r]); });
    porMun.forEach((lst) => {
      const best = Math.max(...lst.map((r) => r.aderencia ?? 0));
      const div = document.createElement('div');
      div.innerHTML = `<b>${lst[0].municipio}/${lst[0].uf}</b> — ${lst.length} chamada(s)`;
      lst.slice(0, 8).forEach((r) => {
        const b = document.createElement('button');
        b.style.cssText = 'display:block;text-align:left;margin-top:6px;text-decoration:underline;font-size:12px';
        b.textContent = `${r.aderencia ?? 0}% · prazo ${r.prazo_final ? new Date(r.prazo_final).toLocaleDateString('pt-BR') : '—'} · ${(r.objeto ?? '').slice(0, 70)}`;
        b.onclick = () => openRef.current(r);
        div.appendChild(b);
      });
      L.circleMarker([lst[0].lat, lst[0].lng], { radius: 7 + Math.min(lst.length, 6) * 2, color: corAderencia(best), fillColor: corAderencia(best), fillOpacity: 0.7, weight: 2 }).bindPopup(div).addTo(g);
      pts.push([lst[0].lat, lst[0].lng]);
    });
    if (pts.length) m.fitBounds(L.latLngBounds(pts).pad(0.2), { maxZoom: 9 });
  }, [rows, perfil]);

  return (
    <Card><CardContent className="p-3 space-y-2">
      <div ref={el} className="h-[560px] w-full rounded-md overflow-hidden" />
      <div className="flex flex-wrap gap-4 text-xs text-muted-foreground">
        {[['Aderência alta (60%+)', 70], ['Média (30–59%)', 40], ['Baixa', 10], ['Sem aderência', 0]].map(([l, a]) => <span key={l as string} className="flex items-center gap-1"><span className="inline-block h-3 w-3 rounded-full" style={{ background: corAderencia(a as number) }} />{l}</span>)}
        {semLocal > 0 && <span>{semLocal} chamada(s) sem localização</span>}
      </div>
    </CardContent></Card>
  );
}

function Produtos({ org }: { org: string }) {
  const [rows, setRows] = useState<any[]>([]);
  const load = async () => { const { data } = await db.from('radar_produtos').select('*').eq('organization_id', org).order('nome'); setRows(data ?? []); };
  useEffect(() => { load(); }, [org]);
  const update = (id: string, patch: any) => setRows((rs) => rs.map((r) => (r.id === id ? { ...r, ...patch } : r)));
  const persist = async (r: any) => { const { error } = await db.from('radar_produtos').update({ nome: r.nome, sinonimos: r.sinonimos, unidade: r.unidade, volume_mensal: r.volume_mensal }).eq('id', r.id); if (error) toast.error(error.message); else invoke({ action: 'recomparar', organization_id: org }).catch(() => {}); };
  const add = async () => { await db.from('radar_produtos').insert({ organization_id: org, nome: 'Novo produto', unidade: 'kg' }); load(); };
  const importar = async () => {
    const { data: prods } = await supabase.from('products').select('name, unit').eq('organization_id', org).eq('is_active', true);
    const exist = new Set(rows.map((r) => r.nome.toLowerCase()));
    const novos = (prods ?? []).filter((p: any) => !exist.has(p.name.toLowerCase())).map((p: any) => ({ organization_id: org, nome: p.name, unidade: (p.unit ?? 'kg').toLowerCase() }));
    if (novos.length) await db.from('radar_produtos').insert(novos);
    toast.success(`${novos.length} produtos importados. Informe os volumes por mês.`); load();
  };
  return (
    <Card className="mt-4"><CardHeader className="flex-row items-center justify-between space-y-0"><div><CardTitle>Produção disponível</CardTitle><CardDescription>Volume confirmado por mês. A minuta nunca propõe mais do que isso. Sinônimos separados por vírgula.</CardDescription></div>
      <div className="flex gap-2"><Button variant="outline" onClick={importar}><PackagePlus className="h-4 w-4 mr-2" />Importar produtos cadastrados</Button><Button onClick={add}><Plus className="h-4 w-4 mr-2" />Adicionar</Button></div></CardHeader>
      <CardContent className="overflow-x-auto">
        <Table>
          <TableHeader><TableRow><TableHead className="min-w-40">Produto</TableHead><TableHead className="min-w-40">Sinônimos</TableHead><TableHead>Un.</TableHead>{MESES.map((m) => <TableHead key={m} className="text-center">{m}</TableHead>)}<TableHead /></TableRow></TableHeader>
          <TableBody>
            {rows.map((r) => (
              <TableRow key={r.id}>
                <TableCell><Input value={r.nome} onChange={(e) => update(r.id, { nome: e.target.value })} onBlur={() => persist(r)} /></TableCell>
                <TableCell><Input defaultValue={(r.sinonimos ?? []).join(', ')} onBlur={(e) => { const s = toList(e.target.value); update(r.id, { sinonimos: s }); persist({ ...r, sinonimos: s }); }} /></TableCell>
                <TableCell><Input className="w-16" value={r.unidade} onChange={(e) => update(r.id, { unidade: e.target.value })} onBlur={() => persist(r)} /></TableCell>
                {MESES.map((_, i) => (
                  <TableCell key={i} className="p-1"><Input className="w-20 px-1 text-center" type="number" min={0} value={r.volume_mensal?.[String(i + 1)] ?? ''} onChange={(e) => update(r.id, { volume_mensal: { ...(r.volume_mensal ?? {}), [String(i + 1)]: e.target.value === '' ? 0 : Number(e.target.value) } })} onBlur={() => persist(rows.find((x) => x.id === r.id))} /></TableCell>
                ))}
                <TableCell><Button size="icon" variant="ghost" onClick={async () => { await db.from('radar_produtos').delete().eq('id', r.id); load(); }}><Trash2 className="h-4 w-4" /></Button></TableCell>
              </TableRow>
            ))}
            {!rows.length && <TableRow><TableCell colSpan={16} className="text-center text-muted-foreground py-6">Importe os produtos cadastrados e informe os volumes.</TableCell></TableRow>}
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  );
}

function Fontes({ org }: { org: string }) {
  const [rows, setRows] = useState<any[]>([]);
  const [testando, setTestando] = useState<string | null>(null);
  const [nome, setNome] = useState(''); const [url, setUrl] = useState('');
  const load = async () => { const { data } = await db.from('radar_fontes').select('*').eq('organization_id', org).order('created_at'); setRows(data ?? []); };
  useEffect(() => { load(); }, [org]);
  const add = async () => {
    try { new URL(url); } catch { toast.error('Informe um endereço válido (https://…)'); return; }
    await db.from('radar_fontes').insert({ organization_id: org, nome: nome || new URL(url).hostname, url }); setNome(''); setUrl(''); load();
  };
  const [linkImp, setLinkImp] = useState('');
  const [importando, setImportando] = useState(false);
  const [reparando, setReparando] = useState(false);
  const [buscandoCg, setBuscandoCg] = useState(false);
  const [progRep, setProgRep] = useState('');
  const [soErro, setSoErro] = useState(false);
  const saude = (st: any) => { const x = String(st ?? ''); if (!x) return 'nao_testada'; if (/funcionando/.test(x)) return 'ok'; if (/sem chamadas encontradas/.test(x)) return 'sem_chamadas'; return 'erro'; };
  const ativas = rows.filter((r) => r.ativo);
  const cont = { ok: ativas.filter((r) => saude(r.ultimo_status) === 'ok').length, sem: ativas.filter((r) => saude(r.ultimo_status) === 'sem_chamadas').length, corr: ativas.filter((r) => /corrigido/.test(r.ultimo_status ?? '')).length, erro: ativas.filter((r) => ['erro', 'nao_testada'].includes(saude(r.ultimo_status))).length };
  const parado = (r: any) => r.ativo && (!r.ultima_leitura_ok || Date.now() - new Date(r.ultima_leitura_ok).getTime() > 7 * 864e5);
  const corrigirTodos = async () => {
    setReparando(true); let desde: string | undefined; let corr = 0, feitos = 0;
    try {
      for (let i = 0; i < 30; i++) {
        const r = await invoke({ action: 'reparar_fontes', organization_id: org, desde });
        desde = r.desde; corr += r.reparadas; feitos += r.resultados.length;
        setProgRep(`Corrigindo e testando: ${feitos} site(s) verificados, ${r.restantes} restantes…`);
        if (!r.resultados.length || r.restantes <= 0) break;
      }
      toast.success(`${feitos} site(s) testados, ${corr} endereço(s) corrigido(s).`);
    } catch (e: any) { toast.error(e.message); } finally { setReparando(false); setProgRep(''); load(); }
  };
  const visiveis = soErro ? rows.filter((r) => r.ativo && (saude(r.ultimo_status) === 'erro' || saude(r.ultimo_status) === 'nao_testada')) : rows;
  return (
    <Card className="mt-4"><CardHeader><CardTitle>Fontes monitoradas</CardTitle><CardDescription>O PNCP é consultado automaticamente. Aqui você adiciona portais oficiais (prefeituras, estado, institutos). O sistema procura a página de licitações de cada site e a IA lê o texto em busca de chamadas de alimentação escolar — só entra o que tiver prova no próprio site.</CardDescription></CardHeader>
      <CardContent className="space-y-4">
        <div className="flex flex-wrap gap-2"><Input placeholder="Nome (ex.: Prefeitura de Goiás)" value={nome} onChange={(e) => setNome(e.target.value)} className="max-w-xs" /><Input placeholder="https://… página de licitações" value={url} onChange={(e) => setUrl(e.target.value)} className="max-w-md" /><Button onClick={add}><Plus className="h-4 w-4 mr-2" />Adicionar</Button></div>
        <div className="flex flex-wrap gap-2 items-center"><Input placeholder="Importar link de licitação (ex.: https://www.ananas.to.gov.br/licitacao/649)" value={linkImp} onChange={(e) => setLinkImp(e.target.value)} className="max-w-xl" /><Button variant="secondary" disabled={!linkImp || importando} onClick={async () => { setImportando(true); try { const r = await invoke({ action: 'importar_link', organization_id: org, url: linkImp.trim() }); toast.success(`${r.chamada?.modalidade ?? 'Licitação'} ${r.chamada?.numero ?? ''} ${r.nova ? 'importada' : 'já estava salva'}.`); setLinkImp(''); } catch (e: any) { toast.error(e.message); } finally { setImportando(false); } }}>{importando ? 'Importando…' : 'Importar link'}</Button><Button variant="outline" disabled={buscandoCg} onClick={async () => { setBuscandoCg(true); try { const r = await invoke({ action: 'sync_codeagro', organization_id: org }); if (r.foraUf) toast.error('SP não está no seu perfil de atuação.'); else if (r.erro) toast.error(r.erro); else toast.success(`CODEAGRO: ${r.total} chamada(s) PNAE abertas, ${r.novas} nova(s).`); } catch (e: any) { toast.error(e.message); } finally { setBuscandoCg(false); } }}>{buscandoCg ? 'Buscando…' : 'Buscar no CODEAGRO'}</Button><Button variant="outline" disabled={reparando} onClick={corrigirTodos}>{reparando ? 'Corrigindo…' : 'Corrigir e testar todos'}</Button></div>
        <div className="flex flex-wrap gap-2 items-center text-sm"><Badge>{cont.ok} funcionando</Badge><Badge variant="secondary">{cont.sem} sem chamadas agora</Badge><Badge variant="outline">{cont.corr} corrigidos</Badge><Badge variant="destructive">{cont.erro} com erro</Badge><label className="flex items-center gap-2 ml-2"><Switch checked={soErro} onCheckedChange={setSoErro} /> Só com erro</label>{progRep && <span className="text-muted-foreground">{progRep}</span>}</div>
        <Table>
          <TableHeader><TableRow><TableHead>Fonte</TableHead><TableHead>Última verificação</TableHead><TableHead>Situação</TableHead><TableHead>Ativa</TableHead><TableHead /></TableRow></TableHeader>
          <TableBody>
            <TableRow><TableCell><b>PNCP</b> — Portal Nacional de Contratações Públicas</TableCell><TableCell colSpan={2} className="text-muted-foreground">Automática (diária e pelo botão "Buscar agora")</TableCell><TableCell><Badge>sempre</Badge></TableCell><TableCell /></TableRow>
            {visiveis.map((r) => (
              <TableRow key={r.id}>
                <TableCell><div>{r.nome}</div><Input className="h-7 text-xs mt-1" defaultValue={r.url} onBlur={async (e) => { const v = e.target.value.trim(); if (v === r.url) return; try { new URL(v); } catch { toast.error('Endereço inválido'); return; } await db.from('radar_fontes').update({ url: v, url_efetiva: null, ultimo_id_lido: null }).eq('id', r.id); toast.success('Endereço salvo — clique em "Testar agora".'); load(); }} />{parado(r) && <div className="text-xs text-destructive mt-1">Sem leitura com sucesso há mais de 7 dias</div>}</TableCell>
                <TableCell>{fmtDate(r.ultima_verificacao)}</TableCell>
                <TableCell><div className="flex items-center gap-2"><Badge variant={String(r.ultimo_status ?? '').startsWith('funcionando') ? 'default' : String(r.ultimo_status ?? '').startsWith('bloqueado') ? 'destructive' : 'secondary'}>{r.ultimo_status ?? 'não testada'}</Badge>
                  <Button size="sm" variant="outline" disabled={testando === r.id} onClick={async () => { setTestando(r.id); try { const t = await invoke({ action: 'testar_fonte', organization_id: org, fonte_id: r.id }); t.erro ? toast.error(`${r.nome}: ${t.erro}`) : toast.success(`${r.nome}: ${t.encontradas} chamada(s), ${t.novas} nova(s)`); } catch (e: any) { toast.error(e.message); } finally { setTestando(null); load(); } }}>{testando === r.id ? 'Testando…' : 'Testar agora'}</Button></div>
                  {r.url_efetiva && r.url_efetiva !== r.url && <a className="text-xs underline text-muted-foreground" href={r.url_efetiva} target="_blank" rel="noreferrer">monitorando: {r.url_efetiva}</a>}</TableCell>
                <TableCell><Switch checked={r.ativo} onCheckedChange={async (v) => { await db.from('radar_fontes').update({ ativo: v }).eq('id', r.id); load(); }} /></TableCell>
                <TableCell><Button size="icon" variant="ghost" onClick={async () => { await db.from('radar_fontes').delete().eq('id', r.id); load(); }}><Trash2 className="h-4 w-4" /></Button></TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  );
}
