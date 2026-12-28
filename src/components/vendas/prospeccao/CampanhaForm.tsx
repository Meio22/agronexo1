import { useState } from 'react';
import { Loader2, Search, Wand2 } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { useOrganizationId } from '@/hooks/useOrganizationId';
import { useToast } from '@/hooks/use-toast';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Progress } from '@/components/ui/progress';
import { erroFn, TIPOS } from '@/lib/prospeccao';

interface Props {
  produtos: { id: string; name: string }[];
  /** Leads que a IA ainda não analisou. */
  pendentes: string[];
  onFim: () => Promise<unknown> | unknown;
  /** Avisa quem abriu para não fechar no meio da busca. */
  onRodando?: (r: boolean) => void;
  cidadeInicial?: string;
  estadoInicial?: string;
  tiposIniciais?: string[];
  focoInicial?: string[];
  cidades?: string[];
}

/** Busca na Linkfy, importa sem repetir e pede a nota à IA. Usado em Prospecção IA e no Mapa de Oportunidades. */
export default function CampanhaForm({ produtos, pendentes, onFim, onRodando, cidadeInicial = '', estadoInicial = 'TO', tiposIniciais = ['Restaurantes', 'Supermercados'], focoInicial = [], cidades }: Props) {
  const organizationId = useOrganizationId();
  const { toast } = useToast();
  const [tipos, setTipos] = useState<string[]>(tiposIniciais);
  const [cidade, setCidade] = useState(cidadeInicial);
  const [estado, setEstado] = useState(estadoInicial);
  const [foco, setFoco] = useState<string[]>(focoInicial);
  const [limite, setLimite] = useState(20);
  const [enriquecer, setEnriquecer] = useState(true);
  const [rodando, setRodandoEstado] = useState(false);
  const [progresso, setProgresso] = useState({ msg: '', pct: 0 });
  const setRodando = (r: boolean) => { setRodandoEstado(r); onRodando?.(r); };
  const carregar = async () => { await onFim(); };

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
      await carregar(); // o que já foi importado aparece mesmo se a análise falhar
    }
    setRodando(false);
    setProgresso({ msg: '', pct: 0 });
  };

  const triarPendentes = async () => {
    const ids = pendentes.slice(0, 50);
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

  return (
    <div className="space-y-4">
      <div>
        <Label>Tipos de estabelecimento</Label>
        <div className="flex flex-wrap gap-2 mt-2">
          {TIPOS.map((t) => (
            <Badge key={t} variant={tipos.includes(t) ? 'default' : 'outline'} className="cursor-pointer" onClick={() => setTipos((x) => (x.includes(t) ? x.filter((y) => y !== t) : [...x, t]))}>{t}</Badge>
          ))}
        </div>
      </div>
      <div className="grid gap-3 md:grid-cols-4">
        <div className="md:col-span-2"><Label>Cidade</Label><Input list="campanha-cidades" value={cidade} onChange={(e) => setCidade(e.target.value)} placeholder="Ex.: Araguaína" />{!!cidades?.length && <datalist id="campanha-cidades">{cidades.map((c) => <option key={c} value={c} />)}</datalist>}</div>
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
        <Button variant="outline" onClick={triarPendentes} disabled={rodando} className="gap-2"><Wand2 className="h-4 w-4" />Analisar leads sem nota ({pendentes.length})</Button>
      </div>
    </div>
  );
}
