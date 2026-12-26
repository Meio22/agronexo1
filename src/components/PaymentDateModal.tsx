
import React, { useState } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Calendar, DollarSign } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { useToast } from '@/hooks/use-toast';
import { useOrganizationId } from '@/hooks/useOrganizationId';

interface PaymentDateModalProps {
  isOpen: boolean;
  onClose: () => void;
  production: any;
  routeId: string;
  onSuccess: () => void;
}

const PaymentDateModal = ({ isOpen, onClose, production, routeId, onSuccess }: PaymentDateModalProps) => {
  const [paymentDate, setPaymentDate] = useState('');
  const [notes, setNotes] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const { toast } = useToast();
  const organizationId = useOrganizationId();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!paymentDate) {
      toast({
        title: 'Erro',
        description: 'Data de pagamento é obrigatória',
        variant: 'destructive'
      });
      return;
    }

    if (!production) {
      toast({
        title: 'Erro',
        description: 'Dados da produção não encontrados',
        variant: 'destructive'
      });
      return;
    }

    setIsLoading(true);
    try {
      const { error } = await supabase
        .from('production_payments')
        .insert({
          production_id: production.id,
          route_id: routeId,
          payment_date: paymentDate,
          notes: notes || null,
          status: 'pending',
          organization_id: organizationId
        });

      if (error) throw error;

      toast({
        title: 'Sucesso',
        description: 'Data de pagamento salva com sucesso'
      });
      
      onSuccess();
      onClose();
      setPaymentDate('');
      setNotes('');
    } catch (error) {
      console.error('Error saving payment date:', error);
      toast({
        title: 'Erro',
        description: 'Erro ao salvar data de pagamento',
        variant: 'destructive'
      });
    } finally {
      setIsLoading(false);
    }
  };

  const handleClose = () => {
    onClose();
    setPaymentDate('');
    setNotes('');
  };

  if (!production) {
    return null;
  }

  return (
    <Dialog open={isOpen} onOpenChange={handleClose}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <DollarSign className="h-5 w-5" />
            Definir Data de Pagamento
          </DialogTitle>
        </DialogHeader>
        
        <div className="space-y-4">
          <div className="p-3 bg-gray-50 rounded-lg">
            <div className="font-medium">{production.members?.name || 'Nome não disponível'}</div>
            <div className="text-sm text-gray-600">
              {production.product_type} - {production.quantity} {production.unit}
            </div>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="paymentDate">Data de Pagamento *</Label>
              <div className="relative">
                <Calendar className="absolute left-3 top-3 h-4 w-4 text-gray-400" />
                <Input
                  id="paymentDate"
                  type="date"
                  value={paymentDate}
                  onChange={(e) => setPaymentDate(e.target.value)}
                  className="pl-10"
                  required
                />
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="notes">Observações</Label>
              <Textarea
                id="notes"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Informações adicionais sobre o pagamento..."
                rows={3}
              />
            </div>

            <div className="flex justify-end space-x-2">
              <Button type="button" variant="outline" onClick={handleClose}>
                Cancelar
              </Button>
              <Button type="submit" disabled={isLoading}>
                {isLoading ? 'Salvando...' : 'Salvar'}
              </Button>
            </div>
          </form>
        </div>
      </DialogContent>
    </Dialog>
  );
};

export default PaymentDateModal;
