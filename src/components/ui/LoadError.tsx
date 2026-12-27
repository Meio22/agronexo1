import { useState } from 'react';
import { Button } from '@/components/ui/button';

/** Aviso de que os dados não vieram do servidor, no lugar de números zerados que parecem reais. */
export function LoadError({ what, onRetry }: { what: string; onRetry: () => unknown }) {
  const [trying, setTrying] = useState(false);
  const retry = async () => {
    setTrying(true);
    try { await onRetry(); } finally { setTrying(false); }
  };
  return (
    <div role="alert" className="flex flex-wrap items-center gap-3 rounded-lg border p-3 text-sm">
      Não foi possível carregar {what}.
      <Button variant="outline" size="sm" onClick={retry} disabled={trying}>{trying ? 'Tentando...' : 'Tentar de novo'}</Button>
    </div>
  );
}
