import { useEffect, useState } from 'react';
import MemberAppLayout from '@/components/app/MemberAppLayout';
import { useMemberAppApi } from '@/hooks/useMemberAppApi';
import { Card, CardContent } from '@/components/ui/card';
import { Progress } from '@/components/ui/progress';
import { FileText } from 'lucide-react';
import { toast } from 'sonner';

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
          const linked = Number(link.linked_quantity || 0);
          const totalUsed = Number(cp?.used_quantity || 0);
          const totalQty = Number(cp?.quantity || 0);
          const pct = totalQty > 0 ? Math.min(100, (totalUsed / totalQty) * 100) : 0;
          return (
            <Card key={link.id}>
              <CardContent className="p-4 space-y-2">
                <div className="flex items-start gap-2">
                  <FileText className="h-5 w-5 text-primary mt-0.5" />
                  <div className="flex-1 min-w-0">
                    <div className="font-semibold text-sm">Contrato {c?.contract_number || ''}</div>
                    <div className="text-xs text-muted-foreground">{c?.government_entities?.name || 'Comprador'}</div>
                  </div>
                </div>
                <div className="text-sm"><span className="font-medium">Produto:</span> {cp?.product_type}</div>
                <div className="text-sm">
                  <span className="font-medium">Sua cota:</span> {linked} {cp?.unit}
                </div>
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
