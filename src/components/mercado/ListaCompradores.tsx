import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { StatusPill } from '@/components/ui/StatusPill';
import type { Player } from '@/hooks/useMapaOportunidades';
import { brl, ETAPAS } from '@/lib/prospeccao';
import { cn } from '@/lib/utils';
import { tomDaEtapa, tomDaNota } from './FichaPlayer';

const PASSO = 50;
export default function ListaCompradores({ players, sel, onSel }: { players: Player[]; sel: string | null; onSel: (id: string) => void }) {
  const [ate, setAte] = useState(PASSO);
  const caixa = useRef<HTMLOListElement>(null), pos = sel ? players.findIndex((p) => p.id === sel) : -1;
  const mostrar = Math.max(ate, pos + 1);
  // Clique no mapa traz a linha para a vista, sem rolar a página
  useEffect(() => {
    const c = caixa.current, li = c?.querySelector<HTMLElement>(`[data-id="${sel}"]`);
    if (!c || !li) return;
    const t = li.offsetTop - c.offsetTop;
    if (t < c.scrollTop || t + li.offsetHeight > c.scrollTop + c.clientHeight) c.scrollTop = t - 60;
  }, [sel]);
  return (
    <div className="rounded-[10px] border bg-card">
      <div className="hidden grid-cols-[2.5rem_minmax(0,2.2fr)_minmax(0,1.3fr)_minmax(0,1fr)_7rem_7rem_7rem] gap-3 border-b px-4 py-2 text-xs font-bold text-muted-foreground md:grid" aria-hidden><span>#</span><span>Comprador</span><span>Produtos compatíveis</span><span>Cidade</span><span className="text-right">Potencial/mês</span><span>Nota da IA</span><span>Etapa</span></div>
      <ol ref={caixa} className="max-h-[34rem] divide-y overflow-y-auto" aria-label="Compradores por ordem de nota">
        {players.slice(0, mostrar).map((p, i) => (
          <li key={p.id} data-id={p.id}>
            <button type="button" aria-pressed={sel === p.id} onClick={() => onSel(p.id)}
              className={cn('grid w-full grid-cols-[1.75rem_minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 px-4 py-3 text-left text-sm hover:bg-muted/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring md:grid-cols-[2.5rem_minmax(0,2.2fr)_minmax(0,1.3fr)_minmax(0,1fr)_7rem_7rem_7rem]', sel === p.id && 'bg-primary/10')}>
              <span className="tabular-nums text-muted-foreground">{i + 1}</span>
              <span className="min-w-0"><span className="block font-bold">{p.nome}</span><span className="block text-xs text-muted-foreground">{p.categoria}<span className="md:hidden">{p.cidade && `, ${p.cidade}`}</span>{p.lat == null && ', sem localização no mapa'}</span></span>
              <span className="hidden text-xs md:block">{p.produtos.slice(0, 3).join(', ') || '—'}{p.produtos.length > 3 && ` e mais ${p.produtos.length - 3}`}</span>
              <span className="hidden md:block">{p.cidade ?? '—'}{p.distancia != null && <span className="block text-xs text-muted-foreground">{p.distancia.toFixed(0)} km</span>}</span>
              <span className="hidden text-right tabular-nums md:block">{Number(p.potencial_mensal) > 0 ? brl(p.potencial_mensal!) : '—'}</span>
              <span className="justify-self-end md:justify-self-start"><StatusPill tone={tomDaNota(p.score)}>{p.score != null ? `Nota ${p.score}` : 'Sem nota'}</StatusPill></span>
              <span className="hidden md:block"><StatusPill tone={tomDaEtapa[p.etapa] ?? 'neutral'}>{ETAPAS.find((e) => e.id === p.etapa)?.titulo ?? p.etapa}</StatusPill></span>
            </button>
          </li>
        ))}
      </ol>
      {players.length > mostrar && <div className="border-t p-2 text-center"><Button variant="ghost" size="sm" onClick={() => setAte(mostrar + PASSO)}>Mostrar mais ({players.length - mostrar})</Button></div>}
    </div>
  );
}
