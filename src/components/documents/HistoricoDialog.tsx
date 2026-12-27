import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { useVersoes } from '@/hooks/useDocumentos';
import type { Documento } from '@/lib/documentos';
import { dataBR } from '@/lib/vendas';

export function HistoricoDialog({ doc, abrir, onClose }: { doc: Documento; abrir: (caminho: string) => void; onClose: () => void }) {
  const { data, isError } = useVersoes(doc.id);
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90vh] max-w-lg overflow-y-auto">
        <DialogHeader><DialogTitle>Versões de {doc.name}</DialogTitle><DialogDescription>A versão {doc.version} é a que vale hoje.</DialogDescription></DialogHeader>
        {isError ? <p className="text-sm text-destructive">Não foi possível carregar o histórico.</p> : !data ? <p className="text-sm text-muted-foreground">Carregando...</p> : (
          <ul className="divide-y">
            {[{ ...doc, replaced_at: null as string | null }, ...data].map((v) => (
              <li key={v.version} className="flex items-center justify-between gap-3 py-3 text-sm">
                <div className="min-w-0">
                  <p className="font-medium">Versão {v.version}{v.replaced_at ? '' : ' (atual)'}</p>
                  <p className="text-muted-foreground">{[v.document_number && `Nº ${v.document_number}`, v.issue_date && `emitida em ${dataBR(v.issue_date)}`, v.expiry_date ? `válida até ${dataBR(v.expiry_date)}` : 'sem vencimento', v.replaced_at && `trocada em ${new Date(v.replaced_at).toLocaleDateString('pt-BR')}`].filter(Boolean).join(', ')}</p>
                </div>
                {v.file_path ? <Button size="sm" variant="outline" onClick={() => abrir(v.file_path!)}>Abrir<span className="sr-only"> versão {v.version}</span></Button> : <span className="text-xs text-muted-foreground">Sem arquivo</span>}
              </li>
            ))}
          </ul>
        )}
      </DialogContent>
    </Dialog>
  );
}
