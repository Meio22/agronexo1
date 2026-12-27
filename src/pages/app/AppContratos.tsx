import { useEffect, useState } from 'react';
import MemberAppLayout from '@/components/app/MemberAppLayout';
import { useMemberAppApi } from '@/hooks/useMemberAppApi';
import { Card, CardContent } from '@/components/ui/card';
import { Progress } from '@/components/ui/progress';
import { FileText } from 'lucide-react';
import { toast } from 'sonner';
import { nomeMes } from '@/lib/vendas';

export default function AppContratos() {
  const { call } = useMemberAppApi();
  const [items, setItems] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
      try {
        const data = await call('contracts');
        setItems(data.contracts || []);
      } catch (e: any) { toast.error(e.message); }
      setLoading(false);
    })();
  }, []);

  return (
    <MemberAppLayout title="Meus Contratos">
      {loading && <p className="text-sm text-muted-foreground">Carregando...</p>}
      {!loading && items.length === 0 && <p className="text-sm text-muted-foreground text-center py-8">Você não está vinculado a contratos no momento.</p>}

      <div className="space-y-3">
        {items.map((link) => {
          const cp = link.contract_products;
          const c = cp?.contracts;
          const meses = [...(link.contract_product_member_months || [])].sort((a: any, b: any) => a.mes.localeCompare(b.mes));
          const linked = meses.reduce((s: number, m: any) => s + Number(m.quantity), 0);
          const totalUsed = Number(cp?.used_quantity || 0);
          const totalQty = Number(cp?.quantity || 0);
          const pct = totalQty > 0 ? Math.min(100, (totalUsed / totalQty) * 100) : 0;
          return (
            <Card key={link.id}>
              <CardContent className="p-4 space-y-2">
                <div className="flex items-start gap-2">
                  <FileText className="h-5 w-5 text-primary mt-0.5" />
                  <div className="flex-1 min-w-0">
                    <div className="font-semibold text-sm">{c?.name || 'Contrato'}</div>
                    <div className="text-xs text-muted-foreground">{[c?.cliente?.nome, [c?.forma, c?.numero].filter(Boolean).join(' ')].filter(Boolean).join(' · ')}</div>
                  </div>
                </div>
                <div className="text-sm"><span className="font-medium">Produto:</span> {cp?.product_type}</div>
                <div className="text-sm">
                  <span className="font-medium">Você entrega:</span> {linked ? `${linked.toLocaleString('pt-BR')} ${cp?.unit}` : 'quantidade a combinar'}
                </div>
                {meses.length > 0 && (
                  <ul className="flex flex-wrap gap-1.5 text-xs">
                    {meses.map((m: any) => <li key={m.mes} className="rounded-md bg-muted px-2 py-1">{nomeMes(m.mes)}: <b>{Number(m.quantity).toLocaleString('pt-BR')}</b></li>)}
                  </ul>
                )}
                <div>
                  <div className="flex justify-between text-xs text-muted-foreground mb-1">
                    <span>Execução do produto</span>
                    <span>{totalUsed} / {totalQty} {cp?.unit}</span>
                  </div>
                  <Progress value={pct} />
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>
    </MemberAppLayout>
  );
}
