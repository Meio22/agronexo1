import { useEffect, useRef, useState } from 'react';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import workerSrc from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { ChevronLeft, ChevronRight, Loader2, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { ELEMENTOS, Elemento, Posicao, Signatario } from '@/lib/contratoAssinatura';

type Onde = 'esta' | 'ALL' | 'ALL_WITHOUT_LAST';
const ONDE: Record<Onde, string> = { esta: 'Só nesta página', ALL: 'Em todas as páginas', ALL_WITHOUT_LAST: 'Em todas, menos a última' };
const aparece = (p: Posicao, pagina: number, total: number) => typeof p.pagina === 'number' ? p.pagina === pagina : p.pagina === 'ALL' || pagina < total;

/** Mostra o PDF e marca, com um clique, onde fica cada campo de cada signatário. */
export function PosicoesDialog({ pdf, signatarios, onSalvar, onClose }: { pdf: Blob; signatarios: Signatario[]; onSalvar: (p: Posicao[][]) => void; onClose: () => void }) {
  const [pos, setPos] = useState(() => signatarios.map((s) => s.posicoes));
  const [quem, setQuem] = useState(0);
  const [elemento, setElemento] = useState<Elemento>('SIGNATURE');
  const [onde, setOnde] = useState<Onde>('esta');
  const [doc, setDoc] = useState<PDFDocumentProxy | null>(null);
  const [pagina, setPagina] = useState(1);
  const [erro, setErro] = useState('');
  const tela = useRef<HTMLCanvasElement>(null);
  const total = doc?.numPages ?? 0;
  const rotulo = (i: number) => signatarios[i].nome.trim() || `Signatário ${i + 1}`;

  useEffect(() => {
    let vivo = true, aberto: PDFDocumentProxy | null = null;
    (async () => {
      try {
        const pdfjs = await import('pdfjs-dist');
        pdfjs.GlobalWorkerOptions.workerSrc = workerSrc;
        aberto = await pdfjs.getDocument({ data: new Uint8Array(await pdf.arrayBuffer()), isEvalSupported: false }).promise;
        if (vivo) setDoc(aberto); else aberto.destroy();
      } catch (e: any) { if (vivo) setErro(e?.name === 'PasswordException' ? 'Este PDF tem senha. Salve uma cópia sem senha e envie de novo.' : 'Não foi possível abrir este PDF. Confira o arquivo.'); }
    })();
    return () => { vivo = false; aberto?.destroy(); };
  }, [pdf]);

  useEffect(() => {
    if (!doc) return;
    let tarefa: { cancel: () => void } | null = null, vivo = true;
    (async () => {
      const p = await doc.getPage(pagina), c = tela.current;
      if (!vivo || !c) return;
      const v = p.getViewport({ scale: 1200 / p.getViewport({ scale: 1 }).width });
      c.width = v.width; c.height = v.height;
      const t = p.render({ canvasContext: c.getContext('2d')!, viewport: v } as any);
      tarefa = t;
      await t.promise.catch(() => { /* página trocada antes de terminar */ });
    })().catch(() => vivo && setErro('Não foi possível mostrar esta página.'));
    return () => { vivo = false; tarefa?.cancel(); };
  }, [doc, pagina]);

  const marcar = (e: React.MouseEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const pc = (n: number) => Math.round(Math.min(100, Math.max(0, n)) * 10) / 10;
    const nova: Posicao = { elemento, pagina: onde === 'esta' ? pagina : onde, x: pc(((e.clientX - r.left) / r.width) * 100), y: pc(((e.clientY - r.top) / r.height) * 100) };
    setPos(pos.map((l, i) => (i === quem ? [...l, nova] : l)));
  };
  const tirar = (i: number, k: number) => setPos(pos.map((l, j) => (j === i ? l.filter((_, n) => n !== k) : l)));
  const marcas = pos.flatMap((l, i) => l.map((p, k) => ({ p, i, k })));

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="flex max-h-[95vh] max-w-4xl flex-col">
        <DialogHeader><DialogTitle>Posicionar no papel</DialogTitle><DialogDescription>Escolha a pessoa e o campo e clique no ponto da página onde ele deve começar. Sem posições, a assinatura vale do mesmo jeito, só não aparece no meio do texto.</DialogDescription></DialogHeader>
        <div className="grid gap-3 sm:grid-cols-3">
          <div><Label htmlFor="p-quem">Pessoa</Label><Select value={String(quem)} onValueChange={(v) => setQuem(+v)}><SelectTrigger id="p-quem"><SelectValue /></SelectTrigger><SelectContent>{signatarios.map((_, i) => <SelectItem key={i} value={String(i)}>{i + 1}. {rotulo(i)}</SelectItem>)}</SelectContent></Select></div>
          <div><Label htmlFor="p-campo">Campo</Label><Select value={elemento} onValueChange={(v) => setElemento(v as Elemento)}><SelectTrigger id="p-campo"><SelectValue /></SelectTrigger><SelectContent>{Object.entries(ELEMENTOS).map(([k, v]) => <SelectItem key={k} value={k}>{v}</SelectItem>)}</SelectContent></Select></div>
          <div><Label htmlFor="p-onde">Onde aparece</Label><Select value={onde} onValueChange={(v) => setOnde(v as Onde)}><SelectTrigger id="p-onde"><SelectValue /></SelectTrigger><SelectContent>{Object.entries(ONDE).map(([k, v]) => <SelectItem key={k} value={k}>{v}</SelectItem>)}</SelectContent></Select></div>
        </div>
        {erro ? <p role="alert" className="py-8 text-center text-sm text-destructive">{erro}</p> : !doc ? <p className="flex items-center justify-center gap-2 py-8 text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" />Abrindo o PDF...</p> : (
          <div className="relative min-h-0 flex-1 overflow-y-auto rounded-lg border bg-muted p-3">
            <div className="relative mx-auto w-full max-w-2xl cursor-crosshair bg-card shadow" data-testid="folha" onClick={marcar}>
              <canvas ref={tela} className="block w-full" aria-label={`Página ${pagina} do contrato`} />
              {marcas.filter((m) => aparece(m.p, pagina, total)).map((m) => (
                <button key={`${m.i}-${m.k}`} type="button" title="Clique para tirar" onClick={(e) => { e.stopPropagation(); tirar(m.i, m.k); }} style={{ left: `${m.p.x}%`, top: `${m.p.y}%` }}
                  className={`absolute whitespace-nowrap rounded border px-1.5 py-0.5 text-xs shadow ${m.i === quem ? 'border-primary bg-primary text-primary-foreground' : 'bg-card text-foreground'}`}>{m.i + 1}. {ELEMENTOS[m.p.elemento]}</button>
              ))}
            </div>
          </div>
        )}
        {total > 1 && <div className="flex items-center justify-center gap-2 text-sm"><Button variant="outline" size="icon" className="h-8 w-8" aria-label="Página anterior" disabled={pagina === 1} onClick={() => setPagina(pagina - 1)}><ChevronLeft className="h-4 w-4" /></Button>Página {pagina} de {total}<Button variant="outline" size="icon" className="h-8 w-8" aria-label="Próxima página" disabled={pagina === total} onClick={() => setPagina(pagina + 1)}><ChevronRight className="h-4 w-4" /></Button></div>}
        {pos[quem].length > 0 && (
          <ul className="max-h-24 shrink-0 space-y-1 overflow-y-auto text-sm" aria-label={`Campos de ${rotulo(quem)}`}>
            {pos[quem].map((p, k) => <li key={k} className="flex items-center justify-between gap-2"><span>{ELEMENTOS[p.elemento]}, {typeof p.pagina === 'number' ? `página ${p.pagina}` : ONDE[p.pagina].toLowerCase()}</span><Button variant="ghost" size="icon" className="h-7 w-7" aria-label={`Tirar ${ELEMENTOS[p.elemento]}`} onClick={() => tirar(quem, k)}><Trash2 className="h-4 w-4" /></Button></li>)}
          </ul>
        )}
        <DialogFooter className="gap-2"><Button variant="outline" onClick={onClose}>Voltar sem mudar</Button><Button disabled={!doc} onClick={() => onSalvar(pos)}>Usar estas posições</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
