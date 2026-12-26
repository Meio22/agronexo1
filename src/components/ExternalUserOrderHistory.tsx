import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Package, Calendar, MapPin, Truck, Clock, CheckCircle } from 'lucide-react';
import { format } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';

interface ExternalUserOrderHistoryProps {
  contractId: string;
}

interface OrderItem {
  id: string;
  product_type: string;
  member_name: string;
  quantity: number;
  unit: string;
}

interface Order {
  id: string;
  route_name: string;
  route_date: string;
  status: string;
  notes: string | null;
  created_at: string;
  items: OrderItem[];
}

const ExternalUserOrderHistory: React.FC<ExternalUserOrderHistoryProps> = ({ contractId }) => {
  const { data: orders = [], isLoading } = useQuery({
    queryKey: ['external-user-orders', contractId],
    queryFn: async () => {
      // Buscar rotas criadas para este contrato (usando notes como identificador)
      const { data: routes, error } = await supabase
        .from('delivery_routes')
        .select(`
          id,
          route_name,
          route_date,
          status,
          notes,
          created_at,
          route_productions (
            id,
            production_id,
            original_quantity,
            validated_quantity,
            member_production (
              id,
              product_type,
              unit,
              members (
                name
              )
            )
          )
        `)
        .ilike('notes', `%contract:${contractId}%`)
        .order('created_at', { ascending: false });

      if (error) throw error;

      return routes?.map(route => ({
        id: route.id,
        route_name: route.route_name,
        route_date: route.route_date,
        status: route.status,
        notes: route.notes,
        created_at: route.created_at,
        items: route.route_productions?.map((rp: any) => ({
          id: rp.id,
          product_type: rp.member_production?.product_type || 'N/A',
          member_name: rp.member_production?.members?.name || 'N/A',
          quantity: rp.validated_quantity || rp.original_quantity || 0,
          unit: rp.member_production?.unit || 'kg'
        })) || []
      })) || [];
    }
  });

  const pendingOrders = orders.filter(order => 
    order.status === 'planned' || order.status === 'in_progress'
  );
  
  const completedOrders = orders.filter(order => 
    order.status === 'completed'
  );

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'planned':
        return <Badge variant="outline" className="bg-blue-50 text-blue-700 border-blue-200"><Clock className="h-3 w-3 mr-1" />Planejado</Badge>;
      case 'in_progress':
        return <Badge variant="outline" className="bg-yellow-50 text-yellow-700 border-yellow-200"><Truck className="h-3 w-3 mr-1" />Em Andamento</Badge>;
      case 'completed':
        return <Badge variant="outline" className="bg-green-50 text-green-700 border-green-200"><CheckCircle className="h-3 w-3 mr-1" />Concluído</Badge>;
      default:
        return <Badge variant="secondary">{status}</Badge>;
    }
  };

  const OrderCard = ({ order }: { order: Order }) => (
    <Card className="mb-4">
      <CardHeader className="pb-2">
        <div className="flex items-center justify-between">
          <CardTitle className="text-lg">{order.route_name}</CardTitle>
          {getStatusBadge(order.status)}
        </div>
        <div className="flex items-center gap-4 text-sm text-muted-foreground">
          <span className="flex items-center gap-1">
            <Calendar className="h-4 w-4" />
            Entrega: {format(new Date(order.route_date), "dd/MM/yyyy", { locale: ptBR })}
          </span>
          <span className="flex items-center gap-1">
            <Clock className="h-4 w-4" />
            Pedido: {format(new Date(order.created_at), "dd/MM/yyyy HH:mm", { locale: ptBR })}
          </span>
        </div>
      </CardHeader>
      <CardContent>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Produto</TableHead>
              <TableHead>Produtor</TableHead>
              <TableHead className="text-right">Quantidade</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {order.items.map(item => (
              <TableRow key={item.id}>
                <TableCell className="font-medium">{item.product_type}</TableCell>
                <TableCell>{item.member_name}</TableCell>
                <TableCell className="text-right">{item.quantity} {item.unit}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  );

  if (isLoading) {
    return (
      <div className="space-y-4">
        {[...Array(3)].map((_, i) => (
          <Card key={i} className="animate-pulse">
            <CardHeader>
              <div className="h-5 bg-muted rounded w-1/3"></div>
            </CardHeader>
            <CardContent>
              <div className="h-20 bg-muted rounded"></div>
            </CardContent>
          </Card>
        ))}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <Tabs defaultValue="pending" className="w-full">
        <TabsList>
          <TabsTrigger value="pending" className="flex items-center gap-2">
            <Clock className="h-4 w-4" />
            Pendentes ({pendingOrders.length})
          </TabsTrigger>
          <TabsTrigger value="completed" className="flex items-center gap-2">
            <CheckCircle className="h-4 w-4" />
            Concluídos ({completedOrders.length})
          </TabsTrigger>
        </TabsList>

        <TabsContent value="pending" className="mt-4">
          {pendingOrders.length === 0 ? (
            <div className="text-center py-12">
              <Clock className="h-12 w-12 text-muted-foreground mx-auto mb-4" />
              <h3 className="text-lg font-medium">Nenhum pedido pendente</h3>
              <p className="text-muted-foreground">
                Seus pedidos pendentes aparecerão aqui.
              </p>
            </div>
          ) : (
            pendingOrders.map(order => (
              <OrderCard key={order.id} order={order} />
            ))
          )}
        </TabsContent>

        <TabsContent value="completed" className="mt-4">
          {completedOrders.length === 0 ? (
            <div className="text-center py-12">
              <CheckCircle className="h-12 w-12 text-muted-foreground mx-auto mb-4" />
              <h3 className="text-lg font-medium">Nenhum pedido concluído</h3>
              <p className="text-muted-foreground">
                Seus pedidos concluídos aparecerão aqui.
              </p>
            </div>
          ) : (
            completedOrders.map(order => (
              <OrderCard key={order.id} order={order} />
            ))
          )}
        </TabsContent>
      </Tabs>
    </div>
  );
};

export default ExternalUserOrderHistory;
