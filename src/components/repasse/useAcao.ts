import { useState } from 'react';
import { useToast } from '@/hooks/use-toast';
import { useGravarRepasse } from '@/hooks/useRepasse';

/** Executa uma gravação, mostra o aviso de sucesso e guarda a mensagem de erro para a tela. */
export function useAcao() {
  const { toast } = useToast();
  const gravar = useGravarRepasse();
  const [erro, setErro] = useState('');
  const executar = async (acao: () => Promise<unknown>, ok: string) => {
    setErro('');
    try { await gravar.mutateAsync(acao); toast({ title: ok }); return true; } catch (e) { setErro((e as Error).message); return false; }
  };
  return { executar, erro, setErro, ocupado: gravar.isPending };
}
