import React, { useState, useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { DollarSign, Calendar, User, Package, CheckCircle, Edit, Trash2 } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { useToast } from '@/hooks/use-toast';
import QuantityAdjustmentModal from './QuantityAdjustmentModal';
import PaymentDateModal from './PaymentDateModal';
import { formatDateBR } from '@/utils/dateUtils';

interface PendingPayment {
  id: string;
  production_id: string;
  route_id: string;
  payment_date: string;
  status: string;
  notes: string;
  created_at: string;
  member_production: {
    id: string;
    product_type: string;
    quantity: number;
    unit: string;
    members: {
      name: string;
      city?: string;
      phone?: string;
      communities?: {
        name: string;
      };
    };
  };
  delivery_routes: {
    route_name: string;
    route_date: string;
  };
}

const PendingPaymentsTab = () => {
  const [pendingPayments, setPendingPayments] = useState<PendingPayment[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [isQuantityModalOpen, setIsQuantityModalOpen] = useState(false);
  const [isPaymentModalOpen, setIsPaymentModalOpen] = useState(false);
  const [selectedProduction, setSelectedProduction] = useState<any>(null);
  const [selectedPayment, setSelectedPayment] = useState<PendingPayment | null>(null);
  const { toast } = useToast();

  useEffect(() => {
    fetchPendingPayments();
  }, []);

  const fetchPendingPayments = async () => {
    setIsLoading(true);
    try {
      const { data, error } = await supabase
        .from('production_payments')
        .select(`
          *,
          member_production:production_id(
            id,
            product_type,
            quantity,
            unit,
            members:member_id(
              name,
              city,
              phone,
              communities:community_id(name)
            )
          ),
          delivery_routes:route_id(
            route_name,
            route_date
          )
        `)
        .eq('status', 'pending')
        .order('payment_date', { ascending: true });

      if (error) throw error;
      
      // Filter out any payments with missing relations
      const validPayments = data?.filter(payment => 
        payment.member_production && payment.delivery_routes
      ) || [];
      
      setPendingPayments(validPayments as PendingPayment[]);
    } catch (error) {
      console.error('Error fetching pending payments:', error);
      toast({
        title: 'Erro',
        description: 'Erro ao carregar pagamentos pendentes',
        variant: 'destructive'
      });
    } finally {
      setIsLoading(false);
    }
  };

  const handleMarkAsPaid = async (paymentId: string) => {
    try {
      const { error } = await supabase
        .from('production_payments')
        .update({ status: 'paid' })
        .eq('id', paymentId);

      if (error) throw error;

      toast({
        title: 'Sucesso',
        description: 'Pagamento marcado como pago'
      });
      
      fetchPendingPayments();
    } catch (error) {
      console.error('Error marking payment as paid:', error);
      toast({
        title: 'Erro',
        description: 'Erro ao marcar pagamento como pago',
        variant: 'destructive'
      });
    }
  };

  const handleEditPayment = (payment: PendingPayment) => {
    setSelectedPayment(payment);
    setSelectedProduction(payment.member_production);
    setIsPaymentModalOpen(true);
  };

  const handleDeletePayment = async (paymentId: string) => {
    if (!confirm('Tem certeza que deseja excluir este pagamento?')) return;

    try {
      const { error } = await supabase
        .from('production_payments')
        .delete()
        .eq('id', paymentId);

      if (error) throw error;

      toast({
        title: 'Sucesso',
        description: 'Pagamento excluído com sucesso'
      });
      
      fetchPendingPayments();
    } catch (error) {
      console.error('Error deleting payment:', error);
      toast({
        title: 'Erro',
        description: 'Erro ao excluir pagamento',
        variant: 'destructive'
      });
    }
  };

  const handleAdjustQuantity = (production: any) => {
    setSelectedProduction(production);
    setIsQuantityModalOpen(true);
  };

  if (isLoading) {
    return (
      <Card>
        <CardContent className="p-6">
          <div className="text-center">Carregando pagamentos pendentes...</div>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <DollarSign className="h-5 w-5" />
            Pagamentos Pendentes ({pendingPayments.length})
          </CardTitle>
        </CardHeader>
        <CardContent>
          {pendingPayments.length === 0 ? (
            <div className="text-center py-8 text-gray-500">
              Nenhum pagamento pendente encontrado
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Produtor</TableHead>
                  <TableHead>Produto</TableHead>
                  <TableHead>Quantidade</TableHead>
                  <TableHead>Rota</TableHead>
                  <TableHead>Data da Rota</TableHead>
                  <TableHead>Data de Pagamento</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Ações</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {pendingPayments.map((payment) => (
                  <TableRow key={payment.id}>
                    <TableCell>
                      <div>
                        <div className="font-medium">{payment.member_production.members.name}</div>
                        <div className="text-sm text-gray-600">
                          {payment.member_production.members.communities?.name} - {payment.member_production.members.city}
                        </div>
                      </div>
                    </TableCell>
                    <TableCell>{payment.member_production.product_type}</TableCell>
                    <TableCell>
                      <div className="flex items-center gap-2">
                        {payment.member_production.quantity} {payment.member_production.unit}
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => handleAdjustQuantity(payment.member_production)}
                          title="Ajustar Quantidade"
                        >
                          <Edit className="h-4 w-4" />
                        </Button>
                      </div>
                    </TableCell>
                    <TableCell>{payment.delivery_routes.route_name}</TableCell>
                    <TableCell>
                      {formatDateBR(payment.delivery_routes.route_date)}
                    </TableCell>
                    <TableCell>
                      <div className="flex items-center gap-1">
                        <Calendar className="h-4 w-4 text-gray-400" />
                        {formatDateBR(payment.payment_date)}
                      </div>
                    </TableCell>
                    <TableCell>
                      <span className="px-2 py-1 rounded-full text-xs bg-yellow-100 text-yellow-800">
                        Pendente
                      </span>
                    </TableCell>
                    <TableCell>
                      <div className="flex space-x-2">
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => handleMarkAsPaid(payment.id)}
                          title="Marcar como Pago"
                        >
                          <CheckCircle className="h-4 w-4" />
                        </Button>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => handleEditPayment(payment)}
                          title="Editar Pagamento"
                        >
                          <Edit className="h-4 w-4" />
                        </Button>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => handleDeletePayment(payment.id)}
                          title="Excluir Pagamento"
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <QuantityAdjustmentModal
        isOpen={isQuantityModalOpen}
        onClose={() => setIsQuantityModalOpen(false)}
        production={selectedProduction}
        onSuccess={() => {
          fetchPendingPayments();
          setIsQuantityModalOpen(false);
        }}
      />

      {selectedPayment && (
        <PaymentDateModal
          isOpen={isPaymentModalOpen}
          onClose={() => {
            setIsPaymentModalOpen(false);
            setSelectedPayment(null);
            setSelectedProduction(null);
          }}
          production={selectedProduction}
          routeId={selectedPayment.route_id}
          onSuccess={() => {
            fetchPendingPayments();
            setIsPaymentModalOpen(false);
            setSelectedPayment(null);
            setSelectedProduction(null);
          }}
        />
      )}
    </div>
  );
};

export default PendingPaymentsTab;
