import { useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { StatusPill } from '@/components/ui/StatusPill';
import { Download, Upload } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { ReviewRow, SheetData } from '@/lib/spreadsheet';

export interface SaveResult { saved: number; failures: { line: number; title: string; message: string }[] }

interface Props<T> {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description: string;
  onTemplate: () => void;
  read: (bytes: Uint8Array, name: string) => { sheet: SheetData; rows: ReviewRow<T>[] };
  save: (rows: ReviewRow<T>[], onProgress: (done: number) => void) => Promise<SaveResult>;
}

const KINDS = {
  new: { label: 'Novos', pill: 'Novo', tone: 'ok' },
  update: { label: 'Alterações', pill: 'Altera', tone: 'warn' },
  error: { label: 'Com erro', pill: 'Erro', tone: 'bad' },
  same: { label: 'Sem mudança', pill: 'Igual', tone: 'neutral' },
} as const;
type Kind = keyof typeof KINDS;
const SHOWN = 200;

/** Escolher arquivo → conferir linha a linha → gravar. Nada vai para o banco antes do botão Gravar. */
export function ImportDialog<T>({ open, onOpenChange, title, description, onTemplate, read, save }: Props<T>) {
  const input = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState('');
  const [error, setError] = useState('');
  const [review, setReview] = useState<{ ignored: string[]; rows: ReviewRow<T>[] } | null>(null);
  const [skipped, setSkipped] = useState<Set<number>>(new Set());
  const [show, setShow] = useState<Kind | null>(null);
  const [progress, setProgress] = useState<number | null>(null);
  const [result, setResult] = useState<SaveResult | null>(null);

  const reset = () => { setFile(''); setError(''); setReview(null); setSkipped(new Set()); setShow(null); setResult(null); };
  const close = (next: boolean) => {
    if (progress !== null) return;
    if (!next) reset();
    onOpenChange(next);
  };

  const pick = async (f?: File) => {
    if (!f) return;
    reset();
    setFile(f.name);
    try {
      const { sheet, rows } = read(new Uint8Array(await f.arrayBuffer()), f.name);
      if (!rows.length) throw new Error('Não há linhas preenchidas na primeira aba da planilha.');
      setReview({ ignored: sheet.ignored, rows });
    } catch (e) { setError((e as Error).message); }
  };

  const savable = (r: ReviewRow<T>) => r.kind === 'new' || r.kind === 'update';
  const chosen = review?.rows.filter((r) => savable(r) && !skipped.has(r.line)) ?? [];
  const visible = review?.rows.filter((r) => !show || r.kind === show) ?? [];

  const confirm = async () => {
    setProgress(0);
    setError('');
    try { setResult(await save(chosen, setProgress)); } catch (e) { setError(`Nem tudo foi gravado: ${(e as Error).message} Você pode tentar de novo; o que já entrou não será duplicado.`); }
    setProgress(null);
  };

  return (
    <Dialog open={open} onOpenChange={close}>
      <DialogContent className="flex max-h-[90vh] max-w-4xl flex-col">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>

        <input ref={input} type="file" accept=".xlsx,.xls,.csv" className="hidden" aria-label="Arquivo da planilha"
          onChange={(e) => { pick(e.target.files?.[0]); e.target.value = ''; }} />

        {error && <p role="alert" className="rounded-md bg-red-100 p-3 text-sm text-red-800">{error}</p>}

        {result ? (
          <div className="space-y-3 overflow-y-auto text-sm" role="status">
            <p className="text-base font-semibold">{result.saved} {result.saved === 1 ? 'linha gravada' : 'linhas gravadas'}.</p>
            {result.failures.length > 0 && (
              <>
                <p>{result.failures.length} não {result.failures.length === 1 ? 'foi gravada' : 'foram gravadas'} por completo:</p>
                <ul className="space-y-1">
                  {result.failures.map((f) => <li key={f.line}>Linha {f.line}, {f.title}: {f.message}</li>)}
                </ul>
              </>
            )}
          </div>
        ) : !review ? (
          <div className="flex flex-wrap gap-3">
            <Button variant="outline" onClick={onTemplate}><Download className="mr-2 h-4 w-4" />Baixar modelo</Button>
            <Button onClick={() => input.current?.click()}><Upload className="mr-2 h-4 w-4" />Escolher planilha</Button>
          </div>
        ) : (
          <>
            <div className="flex flex-wrap items-center gap-2 text-sm">
              <span className="text-muted-foreground">{file}</span>
              {(Object.keys(KINDS) as Kind[]).map((k) => {
                const n = review.rows.filter((r) => r.kind === k).length;
                return n > 0 && (
                  <button key={k} type="button" aria-pressed={show === k} onClick={() => setShow(show === k ? null : k)}
                    className={cn('rounded-full border px-3 py-1', show === k && 'border-primary ring-1 ring-primary')}>
                    {KINDS[k].label}: <strong>{n}</strong>
                  </button>
                );
              })}
            </div>
            {review.ignored.length > 0 && <p className="text-xs text-muted-foreground">Colunas que não serão importadas: {review.ignored.join(', ')}.</p>}
            <div className="min-h-0 flex-1 overflow-auto rounded-md border">
              <table className="w-full text-sm">
                <thead className="sticky top-0 bg-card text-left text-muted-foreground">
                  <tr><th className="p-2 font-medium">Gravar</th><th className="p-2 font-medium">Linha</th><th className="p-2 font-medium">Situação</th><th className="p-2 font-medium">O que muda</th></tr>
                </thead>
                <tbody>
                  {visible.slice(0, SHOWN).map((r) => (
                    <tr key={r.line} className="border-t align-top">
                      <td className="p-2">
                        {savable(r) && (
                          <input type="checkbox" className="h-4 w-4 accent-primary" aria-label={`Gravar linha ${r.line}`} disabled={progress !== null} checked={!skipped.has(r.line)}
                            onChange={() => setSkipped((s) => { const n = new Set(s); if (!n.delete(r.line)) n.add(r.line); return n; })} />
                        )}
                      </td>
                      <td className="p-2 tabular-nums text-muted-foreground">{r.line}</td>
                      <td className="p-2"><StatusPill tone={KINDS[r.kind].tone}>{KINDS[r.kind].pill}</StatusPill></td>
                      <td className="p-2">
                        <div className="font-medium">{r.title}</div>
                        {r.notes.map((n) => <div key={n} className={r.kind === 'error' ? 'text-red-800' : 'text-yellow-800'}>{n}</div>)}
                        {r.changes.length > 0 && (
                          <div className="text-xs text-muted-foreground">
                            {r.changes.map((c) => (
                              <span key={c.label} className="mr-3 inline-block">{c.label}: {r.kind === 'update' && <><s>{c.from || 'vazio'}</s> → </>}<span className="text-foreground">{c.to}</span></span>
                            ))}
                          </div>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {visible.length > SHOWN && <p className="p-2 text-xs text-muted-foreground">Mostrando as primeiras {SHOWN} de {visible.length} linhas. Todas as marcadas serão gravadas.</p>}
            </div>
          </>
        )}

        <DialogFooter className="gap-2">
          {result || !review ? (
            <Button variant="outline" onClick={() => close(false)}>Fechar</Button>
          ) : (
            <>
              <Button variant="outline" disabled={progress !== null} onClick={() => input.current?.click()}>Trocar arquivo</Button>
              <Button disabled={progress !== null || !chosen.length} onClick={confirm}>
                {progress !== null ? `Gravando ${progress} de ${chosen.length}...` : chosen.length ? `Gravar ${chosen.length} ${chosen.length === 1 ? 'linha' : 'linhas'}` : 'Nada para gravar'}
              </Button>
            </>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
