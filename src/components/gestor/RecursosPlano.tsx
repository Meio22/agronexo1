import { useState } from 'react';
import { Checkbox } from '@/components/ui/checkbox';
import { alternarRecursos, GRUPOS_RECURSOS, RECURSOS, recursosAvulsos } from '@/lib/recursosPlano';

/** Funcionalidades do plano em caixas de seleção, com "Selecionar todas". */
export function RecursosPlano({ value, onChange, disabled }: { value: string[]; onChange: (r: string[]) => void; disabled?: boolean }) {
  // Guardados ao abrir: desmarcar um item antigo não o faz sumir da tela
  const [avulsos] = useState(() => recursosAvulsos(value));
  const todos = [...RECURSOS, ...avulsos];
  const n = todos.filter((r) => value.includes(r)).length;
  const grupos = avulsos.length ? [...GRUPOS_RECURSOS, { grupo: 'Outras', itens: avulsos }] : GRUPOS_RECURSOS;
  const opcao = 'flex cursor-pointer items-center gap-2 text-sm';
  return (
    <fieldset disabled={disabled}>
      <legend className="mb-1 text-sm font-medium">Funcionalidades incluídas</legend>
      <div className="rounded-md border bg-card">
        <div className="flex items-center justify-between gap-2 border-b px-3 py-2">
          <label className={`${opcao} font-medium`}>
            <Checkbox checked={n === todos.length} onCheckedChange={() => onChange(alternarRecursos(value, todos, n < todos.length))} />Selecionar todas
          </label>
          <span className="text-xs text-muted-foreground" aria-live="polite">{n} de {todos.length}</span>
        </div>
        <div className="relative max-h-60 space-y-3 overflow-y-auto p-3">
          {grupos.map((g) => (
            <div key={g.grupo} role="group" aria-label={g.grupo}>
              <p className="mb-1.5 text-xs text-muted-foreground">{g.grupo}</p>
              <div className="grid gap-x-3 gap-y-2 sm:grid-cols-2">
                {g.itens.map((r) => (
                  <label key={r} className={opcao}><Checkbox checked={value.includes(r)} onCheckedChange={(c) => onChange(alternarRecursos(value, [r], c === true))} />{r}</label>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    </fieldset>
  );
}
