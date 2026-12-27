import { faixaDoAno, SITUACOES, type Parcela, type SituacaoParcela } from '@/lib/cota';
import { brl } from '@/lib/compras';
import { cn } from '@/lib/utils';

const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];

/** Janeiro a dezembro, um quadrado por mês. */
export function FaixaCota({ parcelas, ano, hoje, larga }: { parcelas: Parcela[]; ano: number; hoje: string; larga?: boolean }) {
  return (
    <ul className={cn('grid grid-cols-12 gap-1', larga ? 'w-full' : 'w-[300px]')} aria-label={`Cota de janeiro a dezembro de ${ano}`}>
      {faixaDoAno(parcelas, ano, hoje).map((m) => {
        const dica = `${MESES[m.mes]}: ${m.situacao ? `${SITUACOES[m.situacao].nome}, ${brl(m.saldo || m.valor)}` : 'sem parcela'}`;
        return (
          <li key={m.mes} title={dica} className={cn('flex h-6 items-center justify-center rounded border text-[10px] font-semibold uppercase', m.situacao ? SITUACOES[m.situacao].cor : 'border-dashed border-border text-muted-foreground/50')}>
            <span aria-hidden>{MESES[m.mes][0]}</span><span className="sr-only">{dica}</span>
          </li>
        );
      })}
    </ul>
  );
}

export function LegendaCota() {
  return (
    <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
      {(Object.keys(SITUACOES) as SituacaoParcela[]).map((s) => <span key={s} className="flex items-center gap-1.5"><i className={cn('h-3 w-3 rounded-sm border', SITUACOES[s].cor)} />{SITUACOES[s].nome}</span>)}
    </div>
  );
}
