import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { supabase } from '@/integrations/supabase/client';
import type { Municipio, PerfilRadar } from '@/hooks/useMapaOportunidades';

/** Grava só a base e o raio no perfil do Radar. Estados e cidades atendidos continuam em Radar PNAE > Perfil de atuação. */
export default function TerritorioDialog({ perfil, organizationId, onFechar, onSalvo }: { perfil: PerfilRadar | null; organizationId: string; onFechar: () => void; onSalvo: () => void }) {
  const [busca, setBusca] = useState(perfil?.base_municipio ?? ''), [opcoes, setOpcoes] = useState<Municipio[]>([]), [mun, setMun] = useState<Municipio | null>(null);
  const [raio, setRaio] = useState(String(perfil?.raio_km ?? 100)), [salvando, setSalvando] = useState(false);
  const mudou = busca !== (perfil?.base_municipio ?? '') && !mun;
  useEffect(() => {
    const nome = busca.split('/')[0].trim();
    if (!mudou || nome.length < 3) { setOpcoes([]); return; }
    let vale = true;
    const t = setTimeout(async () => { const { data } = await supabase.from('radar_municipios').select('codigo_ibge,nome,uf,lat,lng').ilike('nome', `%${nome.replace(/[%_\\]/g, '')}%`).order('nome').limit(8); if (vale) setOpcoes((data ?? []) as Municipio[]); }, 250);
    return () => { vale = false; clearTimeout(t); };
  }, [busca, mudou]);
  const km = Number(raio), pronto = (!!mun || (!mudou && !!perfil?.base_codigo_ibge)) && Number.isInteger(km) && km >= 5 && km <= 1000;
  const salvar = async () => {
    setSalvando(true);
    const base = mun ? { base_municipio: `${mun.nome}/${mun.uf}`, base_codigo_ibge: mun.codigo_ibge, base_lat: mun.lat, base_lng: mun.lng } : {};
    const { error } = perfil
      ? await supabase.from('radar_perfil').update({ ...base, raio_km: km }).eq('organization_id', organizationId)
      : await supabase.from('radar_perfil').insert({ organization_id: organizationId, ...base, raio_km: km, ufs: [mun!.uf], monitor_ativo: false });
    setSalvando(false);
    if (error) { toast.error(error.message); return; }
    toast.success('Território atualizado.'); onSalvo(); onFechar();
  };
  return (
    <Dialog open onOpenChange={(o) => !o && onFechar()}>
      <DialogContent className="max-w-md">
        <DialogHeader><DialogTitle>Território da cooperativa</DialogTitle><DialogDescription>De onde a cooperativa sai para entregar e até que distância. O Radar PNAE usa a mesma base.</DialogDescription></DialogHeader>
        <div className="space-y-4">
          <div>
            <Label htmlFor="t-mun">Município de partida</Label>
            <Input id="t-mun" autoComplete="off" value={busca} onChange={(e) => { setBusca(e.target.value); setMun(null); }} placeholder="Digite e escolha na lista" />
            {!!opcoes.length && <ul className="mt-1 divide-y rounded-lg border">{opcoes.map((m) => <li key={m.codigo_ibge}><button type="button" className="w-full px-3 py-2 text-left text-sm hover:bg-muted" onClick={() => { setMun(m); setBusca(`${m.nome}/${m.uf}`); setOpcoes([]); }}>{m.nome}/{m.uf}</button></li>)}</ul>}
          </div>
          <div><Label htmlFor="t-raio">Raio de atuação (km)</Label><Input id="t-raio" type="number" min={5} max={1000} value={raio} onChange={(e) => setRaio(e.target.value)} /></div>
        </div>
        <DialogFooter><Button variant="outline" onClick={onFechar}>Cancelar</Button><Button disabled={!pronto || salvando} onClick={salvar}>{salvando ? 'Salvando...' : 'Salvar território'}</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
