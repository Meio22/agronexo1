import { useEffect, useRef } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import type { PerfilRadar, Player } from '@/hooks/useMapaOportunidades';
import { temRaio } from '@/lib/mercado';

export const FAIXAS = [
  { min: 75, cor: 'hsl(var(--success))', texto: 'Nota 75 ou mais' },
  { min: 60, cor: 'hsl(var(--warning))', texto: 'Nota 60 a 74' },
  { min: 0, cor: 'hsl(var(--danger))', texto: 'Nota abaixo de 60' },
  { min: null, cor: 'hsl(var(--muted-foreground))', texto: 'Ainda sem nota' },
];
const cor = (score: number | null) => FAIXAS.find((f) => (f.min == null ? score == null : score != null && score >= f.min))!.cor;

export default function MapaPlayers({ players, perfil, sel, onSel }: { players: Player[]; perfil: PerfilRadar | null; sel: string | null; onSel: (id: string) => void }) {
  const el = useRef<HTMLDivElement>(null), map = useRef<L.Map | null>(null), camada = useRef<L.LayerGroup | null>(null), marcas = useRef(new Map<string, L.CircleMarker>());
  const onSelRef = useRef(onSel); onSelRef.current = onSel;

  useEffect(() => {
    if (!el.current || map.current) return;
    // Sem animação de zoom: se a pessoa troca de aba no meio dela, o Leaflet falha ao terminar num mapa que já saiu
    const m = L.map(el.current, { zoomAnimation: false }).setView([-14.2, -51.9], 4);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { attribution: '&copy; OpenStreetMap', maxZoom: 19 }).addTo(m);
    camada.current = L.layerGroup().addTo(m);
    map.current = m;
    const ob = new ResizeObserver(() => m.invalidateSize());
    ob.observe(el.current);
    return () => { ob.disconnect(); m.remove(); map.current = null; };
  }, []);

  useEffect(() => {
    const m = map.current, g = camada.current;
    if (!m || !g) return;
    g.clearLayers(); marcas.current.clear();
    const area = L.latLngBounds([]);
    if (temRaio(perfil)) {
      const c = L.circle([perfil!.base_lat!, perfil!.base_lng!], { radius: perfil!.raio_km! * 1000, color: 'hsl(var(--chart))', weight: 1.5, fillOpacity: 0.04, interactive: false });
      c.addTo(g);
      L.circleMarker([perfil!.base_lat!, perfil!.base_lng!], { radius: 5, color: 'hsl(var(--chart))', fillColor: '#fff', fillOpacity: 1, weight: 3 }).bindTooltip(document.createTextNode(`Base da cooperativa: ${perfil!.base_municipio ?? ''}`) as unknown as HTMLElement).addTo(g);
      area.extend(c.getBounds());
    }
    // De trás para a frente: as melhores notas ficam por cima
    [...players].reverse().forEach((p) => {
      if (p.lat == null) return;
      const mk = L.circleMarker([p.lat, p.lng!], { radius: 9, color: p.aproximado ? cor(p.score) : '#fff', weight: 2, dashArray: p.aproximado ? '3 3' : undefined, fillColor: cor(p.score), fillOpacity: p.aproximado ? 0.35 : 0.9 });
      const dica = document.createElement('span'); // nomes vêm de fora: nunca como HTML
      dica.textContent = `${p.nome} · ${p.categoria}${p.score != null ? ` · nota ${p.score}` : ''}`;
      mk.bindTooltip(dica).on('click', () => onSelRef.current(p.id)).addTo(g);
      const no = mk.getElement();
      if (no) { no.setAttribute('role', 'button'); no.setAttribute('tabindex', '0'); no.setAttribute('aria-label', dica.textContent); no.addEventListener('keydown', (e) => { if (['Enter', ' '].includes((e as KeyboardEvent).key)) { e.preventDefault(); onSelRef.current(p.id); } }); }
      marcas.current.set(p.id, mk);
      if (!temRaio(perfil)) area.extend([p.lat, p.lng!]);
    });
    if (area.isValid()) m.fitBounds(area.pad(0.08), { maxZoom: 13, animate: false });
  }, [players, perfil]);

  useEffect(() => {
    marcas.current.forEach((mk, id) => mk.setRadius(id === sel ? 15 : 9));
    const mk = sel ? marcas.current.get(sel) : null;
    if (!mk || !map.current) return;
    mk.bringToFront();
    map.current.setView(mk.getLatLng(), Math.max(map.current.getZoom(), 13), { animate: !window.matchMedia('(prefers-reduced-motion: reduce)').matches });
  }, [sel, players]);

  // isolate: as camadas do Leaflet têm z-index alto e passariam por cima das janelas
  return <div ref={el} role="region" aria-label="Mapa dos compradores" className="isolate h-[22rem] w-full overflow-hidden rounded-[10px] border bg-muted lg:h-[36rem]" />;
}
