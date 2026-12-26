import { useEffect, useState } from 'react';
import MemberAppLayout from '@/components/app/MemberAppLayout';
import { useMemberAppApi } from '@/hooks/useMemberAppApi';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Plus, Edit, Trash2 } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useAppPath } from '@/hooks/useAppPath';
import { format } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { toast } from 'sonner';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from '@/components/ui/alert-dialog';

const statusLabels: Record<string, { label: string; variant: any }> = {
  available: { label: 'Disponível', variant: 'default' },
  reserved: { label: 'Reservada', variant: 'secondary' },
  delivered: { label: 'Entregue', variant: 'outline' },
  rejected: { label: 'Rejeitada', variant: 'destructive' },
};

export default function AppProducoes() {
  const { call } = useMemberAppApi();
  const appPath = useAppPath();
  const [items, setItems] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    setLoading(true);
    try {
      const data = await call('productions');
      setItems(data.productions || []);
    } catch (e: any) { toast.error(e.message); }
    setLoading(false);
  };

  useEffect(() => { load(); }, []);

  const handleDelete = async (id: string) => {
    try {
      await call('productions', { method: 'DELETE', body: { id } });
      toast.success('Produção excluída');
      load();
    } catch (e: any) { toast.error(e.message); }
  };

  return (
    <MemberAppLayout title="Minhas Produções">
      <Link to={appPath('/producoes/nova')}>
        <Button className="w-full mb-4"><Plus className="h-4 w-4 mr-2" />Nova Produção</Button>
      </Link>

      {loading && <p className="text-sm text-muted-foreground">Carregando...</p>}
      {!loading && items.length === 0 && <p className="text-sm text-muted-foreground text-center py-8">Nenhuma produção registrada ainda.</p>}

      <div className="space-y-3">
        {items.map((p) => {
          const st = statusLabels[p.status] || { label: p.status, variant: 'secondary' as const };
          const editable = p.status === 'available';
          return (
            <Card key={p.id}>
              <CardContent className="p-4">
                <div className="flex items-start justify-between gap-2 mb-2">
                  <div>
                    <div className="font-semibold">{p.product_type}</div>
                    <div className="text-xs text-muted-foreground">{format(new Date(p.production_date), "dd 'de' MMM yyyy", { locale: ptBR })}</div>
                  </div>
                  <Badge variant={st.variant}>{st.label}</Badge>
                </div>
                <div className="text-sm">{Number(p.quantity)} {p.unit}{p.is_organic && ' · Orgânico'}</div>
                {p.notes && <div className="text-xs text-muted-foreground mt-1">{p.notes}</div>}
                {editable && (
                  <div className="flex gap-2 mt-3">
                    <Link to={appPath(`/producoes/${p.id}/editar`)} className="flex-1">
                      <Button variant="outline" size="sm" className="w-full"><Edit className="h-3.5 w-3.5 mr-1" />Editar</Button>
                    </Link>
                    <AlertDialog>
                      <AlertDialogTrigger asChild>
                        <Button variant="outline" size="sm" className="text-destructive"><Trash2 className="h-3.5 w-3.5" /></Button>
                      </AlertDialogTrigger>
                      <AlertDialogContent>
                        <AlertDialogHeader>
                          <AlertDialogTitle>Excluir produção?</AlertDialogTitle>
                          <AlertDialogDescription>Essa ação não pode ser desfeita.</AlertDialogDescription>
                        </AlertDialogHeader>
                        <AlertDialogFooter>
                          <AlertDialogCancel>Cancelar</AlertDialogCancel>
                          <AlertDialogAction onClick={() => handleDelete(p.id)}>Excluir</AlertDialogAction>
                        </AlertDialogFooter>
                      </AlertDialogContent>
                    </AlertDialog>
                  </div>
                )}
              </CardContent>
            </Card>
          );
        })}
      </div>
    </MemberAppLayout>
  );
}
