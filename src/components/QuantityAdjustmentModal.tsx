
import React, { useState } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { supabase } from '@/integrations/supabase/client';
import { useToast } from '@/hooks/use-toast';

interface QuantityAdjustmentModalProps {
  isOpen: boolean;
  onClose: () => void;
  production: any;
  onSuccess: () => void;
}

const QuantityAdjustmentModal = ({ isOpen, onClose, production, onSuccess }: QuantityAdjustmentModalProps) => {
  const [newQuantity, setNewQuantity] = useState(production?.quantity || 0);
  const [reason, setReason] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const { toast } = useToast();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);

    try {
      const { error } = await supabase
        .from('member_production')
        .update({ 
          quantity: newQuantity,
          notes: production.notes ? `${production.notes}\n[Ajuste de quantidade]: ${reason}` : `[Ajuste de quantidade]: ${reason}`
        })
        .eq('id', production.id);

      if (error) throw error;

      toast({
        title: 'Sucesso',
        description: 'Quantidade ajustada com sucesso'
      });

      onSuccess();
      onClose();
    } catch (error) {
      console.error('Error adjusting quantity:', error);
      toast({
        title: 'Erro',
        description: 'Erro ao ajustar quantidade',
        variant: 'destructive'
      });
    } finally {
      setIsLoading(false);
    }
  };

  if (!production) return null;

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Ajustar Quantidade</DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-2">
            <div className="text-sm text-gray-600">
              <strong>Produto:</strong> {production.product_type}
            </div>
            <div className="text-sm text-gray-600">
              <strong>Quantidade atual:</strong> {production.quantity} {production.unit}
            </div>
            <div className="text-sm text-gray-600">
              <strong>Produtor:</strong> {production.members?.name}
            </div>
          </div>

          <div>
            <Label htmlFor="newQuantity">Nova Quantidade</Label>
            <Input
              id="newQuantity"
              type="number"
              step="0.01"
              value={newQuantity}
              onChange={(e) => setNewQuantity(parseFloat(e.target.value) || 0)}
              required
            />
          </div>

          <div>
            <Label htmlFor="reason">Motivo do Ajuste</Label>
            <Textarea
              id="reason"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Descreva o motivo do ajuste..."
              required
              rows={3}
            />
          </div>

          <div className="flex justify-end space-x-2">
            <Button type="button" variant="outline" onClick={onClose}>
              Cancelar
            </Button>
            <Button type="submit" disabled={isLoading}>
              {isLoading ? 'Ajustando...' : 'Ajustar Quantidade'}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
};

export default QuantityAdjustmentModal;
