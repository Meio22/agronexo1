import { useState } from 'react';
import { Loader2 } from 'lucide-react';
import { AlertDialog, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';

export interface Confirmacao { titulo: string; texto: string; botao: string; executar: () => Promise<unknown> }

/** Confirmação que fica aberta, com o erro à vista, até a ação terminar. */
export function ConfirmarDialog({ pedido, onClose }: { pedido: Confirmacao | null; onClose: () => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const fechar = () => { setError(''); onClose(); };
  const confirmar = async () => {
    setBusy(true); setError('');
    try { await pedido!.executar(); fechar(); } catch (e: any) { setError(e.message); } finally { setBusy(false); }
  };
  return (
    <AlertDialog open={!!pedido} onOpenChange={(o) => !o && !busy && fechar()}>
      <AlertDialogContent>
        <AlertDialogHeader><AlertDialogTitle>{pedido?.titulo}</AlertDialogTitle><AlertDialogDescription>{pedido?.texto}</AlertDialogDescription></AlertDialogHeader>
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        <AlertDialogFooter>
          <AlertDialogCancel disabled={busy}>Voltar</AlertDialogCancel>
          <Button variant="destructive" disabled={busy} onClick={confirmar}>{busy && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}{busy ? 'Aguarde...' : pedido?.botao}</Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
