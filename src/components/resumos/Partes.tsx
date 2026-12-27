import { ChevronLeft, ChevronRight } from 'lucide-react';
import { Button } from '@/components/ui/button';

export function Ano({ ano, mudar }: { ano: number; mudar: (a: number) => void }) {
  return (
    <div className="flex items-center gap-1 text-foreground">
      <Button variant="outline" size="icon" aria-label="Ano anterior" onClick={() => mudar(ano - 1)}><ChevronLeft className="h-4 w-4" /></Button>
      <span className="min-w-14 rounded-md bg-background px-2 py-2 text-center font-medium" aria-live="polite">{ano}</span>
      <Button variant="outline" size="icon" aria-label="Próximo ano" onClick={() => mudar(ano + 1)}><ChevronRight className="h-4 w-4" /></Button>
    </div>
  );
}

/** Lista com barras de um mesmo tom: o comprimento mostra o valor, que também está escrito. */
export function Barras({ linhas }: { linhas: { id: string; nome: string; valor: number; texto: string; detalhe?: string }[] }) {
  const max = Math.max(1, ...linhas.map((l) => l.valor));
  return (
    <ul className="space-y-3">
      {linhas.map((l) => (
        <li key={l.id} className="text-sm">
          <div className="flex justify-between gap-3"><span className="min-w-0 font-medium">{l.nome}</span><span className="whitespace-nowrap">{l.texto}</span></div>
          <div className="mt-1 h-2 rounded bg-muted" aria-hidden><div className="h-2 rounded bg-chart" style={{ width: `${Math.max(1, (l.valor / max) * 100)}%` }} /></div>
          {l.detalhe && <p className="mt-1 text-xs text-muted-foreground">{l.detalhe}</p>}
        </li>
      ))}
    </ul>
  );
}
export const Carregando = () => <p className="text-muted-foreground">Carregando...</p>;
export const Falhou = ({ tentar }: { tentar: () => void }) => <p role="alert" className="text-destructive">Não foi possível carregar o resumo. <Button variant="link" className="h-auto p-0" onClick={tentar}>Tentar de novo</Button></p>;
