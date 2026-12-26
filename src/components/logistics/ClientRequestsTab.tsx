import React, { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useOrganizationId } from '@/hooks/useOrganizationId';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import { toast } from 'sonner';
import { REQUEST_STATUS, formatCurrency } from '@/hooks/useClientContract';

interface Row {
  id: string;
  status: string;
  requested_date: string;
  created_at: string;
  notes: string | null;
  review_notes: string | null;
  contracts: { name: string } | null;
  delivery_points: { name: string } | null;
  client_delivery_request_items: { id: string; product_type: string; quantity: number; unit: string; value_per_unit: number }[];
}

export default function ClientRequestsTab({ contractId }: { contractId?: string } = {}) {
  const organizationId = useOrganizationId();
  const queryClient = useQueryClient();
  const [reviewNotes, setReviewNotes] = useState<Record<string, string>>({});

  const { data, isLoading } = useQuery({
    queryKey: ['admin-client-requests', organizationId, contractId ?? 'all'],
    enabled: !!organizationId,
    queryFn: async () => {
      let query = supabase
        .from('client_delivery_requests')
        .select('id, status, requested_date, created_at, notes, review_notes, contracts(name), delivery_points(name), client_delivery_request_items(id, product_type, quantity, unit, value_per_unit)')
        .eq('organization_id', organizationId as string);
      if (contractId) query = query.eq('contract_id', contractId);
      const { data, error } = await query.order('created_at', { ascending: false });
      if (error) throw error;
      return (data || []) as unknown as Row[];
    },
  });

  const updateStatus = async (id: string, status: string) => {
    const { data: auth } = await supabase.auth.getUser();
    const { error } = await supabase
      .from('client_delivery_requests')
      .update({
        status,
        review_notes: reviewNotes[id]?.trim() || null,
        reviewed_by: auth?.user?.id ?? null,
        reviewed_at: new Date().toISOString(),
      })
      .eq('id', id);
    if (error) return toast.error('Não foi possível atualizar o pedido.');
    toast.success('Pedido atualizado.');
    queryClient.invalidateQueries({ queryKey: ['admin-client-requests'] });
  };

  if (isLoading) return <Skeleton className="h-64 w-full" />;

  const rows = data || [];
  const pending = rows.filter((r) => r.status === 'requested');
  const inProgress = rows.filter((r) => ['approved', 'in_route'].includes(r.status));
  const closed = rows.filter((r) => ['delivered', 'rejected', 'cancelled'].includes(r.status));

  const renderCard = (r: Row) => {
    const total = r.client_delivery_request_items.reduce((s, i) => s + Number(i.quantity) * Number(i.value_per_unit), 0);
    return (
      <Card key={r.id}>
        <CardHeader className="flex-row items-start justify-between gap-3 space-y-0">
          <div>
            <CardTitle className="text-base">
              {contractId
                ? `Pedido de ${new Date(r.created_at).toLocaleDateString('pt-BR')}`
                : r.contracts?.name || 'Contrato'}
            </CardTitle>
            <p className="text-xs text-muted-foreground">
              Entrega desejada: {new Date(r.requested_date + 'T12:00:00').toLocaleDateString('pt-BR')}
              {r.delivery_points?.name ? ` • ${r.delivery_points.name}` : ''}
            </p>
          </div>
          <Badge variant={REQUEST_STATUS[r.status]?.variant || 'neutral'}>
            {REQUEST_STATUS[r.status]?.label || r.status}
          </Badge>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="space-y-1">
            {r.client_delivery_request_items.map((i) => (
              <div key={i.id} className="flex justify-between text-sm">
                <span>{i.product_type}</span>
                <span className="text-muted-foreground">
                  {Number(i.quantity).toLocaleString('pt-BR')} {i.unit} • {formatCurrency(Number(i.quantity) * Number(i.value_per_unit))}
                </span>
              </div>
            ))}
          </div>
          {r.notes && <p className="text-sm text-muted-foreground">Obs. do cliente: {r.notes}</p>}
          {r.review_notes && <p className="text-sm text-muted-foreground">Retorno: {r.review_notes}</p>}
          <p className="font-semibold">{formatCurrency(total)}</p>

          {r.status === 'requested' && (
            <div className="space-y-2 border-t pt-3">
              <Textarea
                placeholder="Observações para o cliente (opcional)"
                rows={2}
                value={reviewNotes[r.id] || ''}
                onChange={(e) => setReviewNotes((p) => ({ ...p, [r.id]: e.target.value }))}
              />
              <div className="flex gap-2">
                <Button size="sm" onClick={() => updateStatus(r.id, 'approved')}>Aprovar</Button>
                <Button size="sm" variant="outline" onClick={() => updateStatus(r.id, 'rejected')}>Recusar</Button>
              </div>
            </div>
          )}
          {r.status === 'approved' && (
            <div className="flex gap-2 border-t pt-3">
              <Button size="sm" onClick={() => updateStatus(r.id, 'in_route')}>Marcar em rota</Button>
            </div>
          )}
          {r.status === 'in_route' && (
            <div className="flex gap-2 border-t pt-3">
              <Button size="sm" onClick={() => updateStatus(r.id, 'delivered')}>Marcar como entregue</Button>
            </div>
          )}
        </CardContent>
      </Card>
    );
  };

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-xl font-semibold">Pedidos de clientes</h2>
        <p className="text-sm text-muted-foreground">
          Solicitações de entrega enviadas pelos clientes PNAE/PAA no portal do contrato.
        </p>
      </div>
      <Tabs defaultValue="pending">
        <TabsList>
          <TabsTrigger value="pending">Pendentes ({pending.length})</TabsTrigger>
          <TabsTrigger value="progress">Em andamento ({inProgress.length})</TabsTrigger>
          <TabsTrigger value="closed">Finalizados ({closed.length})</TabsTrigger>
        </TabsList>
        <TabsContent value="pending" className="space-y-3 mt-4">
          {pending.length === 0 ? <p className="text-sm text-muted-foreground">Nenhum pedido pendente.</p> : pending.map(renderCard)}
        </TabsContent>
        <TabsContent value="progress" className="space-y-3 mt-4">
          {inProgress.length === 0 ? <p className="text-sm text-muted-foreground">Nenhum pedido em andamento.</p> : inProgress.map(renderCard)}
        </TabsContent>
        <TabsContent value="closed" className="space-y-3 mt-4">
          {closed.length === 0 ? <p className="text-sm text-muted-foreground">Nenhum pedido finalizado.</p> : closed.map(renderCard)}
        </TabsContent>
      </Tabs>
    </div>
  );
}
