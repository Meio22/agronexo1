import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { useCotaDoCooperado } from '@/hooks/useRepasse';
import { useOrganizationId } from '@/hooks/useOrganizationId';
import { brl } from '@/lib/compras';
import { todaySaoPaulo } from '@/lib/contractInForce';
import { resumoCota, somar } from '@/lib/cota';
import { DefinirCotaDialog, ReceberCotaDialog } from './CotaDialogs';
import { FaixaCota } from './FaixaCota';
import { ParcelasCota } from './ParcelasCota';

/** Cota dentro da ficha do cooperado. */
export function CotaDoCooperado({ memberId, onChange }: { memberId: string; onChange: () => void }) {
  const org = useOrganizationId(), hoje = todaySaoPaulo();
  const { data: cota } = useCotaDoCooperado(memberId);
  const [dialogo, setDialogo] = useState<'receber' | 'mudar' | null>(null);
  if (!cota || !org) return null;
  const ps = cota.cooperative_quota_payments, r = resumoCota(ps, hoje), fechar = () => { setDialogo(null); onChange(); };
  return (
    <Card>
      <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2 space-y-0"><CardTitle className="text-lg">Parcelas da cota</CardTitle>
        <div className="flex gap-2"><Button size="sm" variant="outline" onClick={() => setDialogo('mudar')}>Mudar valor ou parcelas</Button>{r.aberto > 0 && <Button size="sm" onClick={() => setDialogo('receber')}>Registrar pagamento</Button>}</div></CardHeader>
      <CardContent className="space-y-4">
        <p className="text-sm">Quitado: <b>{brl(somar([r.pago, r.descontado], (n) => n))}</b> · Em aberto: <b>{brl(r.aberto)}</b>{r.atrasado > 0 && <> · Em atraso: <b className="text-red-700">{brl(r.atrasado)}</b></>}</p>
        <div><div className="mb-1 text-xs text-muted-foreground">{hoje.slice(0, 4)}</div><FaixaCota parcelas={ps} ano={Number(hoje.slice(0, 4))} hoje={hoje} /></div>
        {ps.length > 0 && <ParcelasCota cota={cota} hoje={hoje} />}
      </CardContent>
      {dialogo === 'receber' && <ReceberCotaDialog cota={cota} onClose={fechar} />}
      {dialogo === 'mudar' && <DefinirCotaDialog org={org} cota={cota} membros={[{ id: memberId, name: cota.members?.name ?? '' }]} onClose={fechar} />}
    </Card>
  );
}
