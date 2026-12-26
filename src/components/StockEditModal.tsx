import React, { useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectValue, SelectContent, SelectItem, SelectTrigger } from '@/components/ui/select';
import { useStock } from '@/hooks/useStock';
import { useToast } from '@/hooks/use-toast';

interface StockItem {
  id: string;
  product_type: string;
  quantity: number;
  unit: string;
  sale_price: number | null;
  value_per_unit: number | null;
  status: string;
  member_name: string;
}

interface StockEditModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  stockItem: StockItem | null;
}

interface StockFormData {
  quantity: number;
  sale_price: number;
  status: string;
}

export const StockEditModal: React.FC<StockEditModalProps> = ({
  open,
  onOpenChange,
  stockItem
}) => {
  const { updateStockItem } = useStock();
  const { toast } = useToast();
  
  const { register, handleSubmit, setValue, watch, reset } = useForm<StockFormData>({
    defaultValues: {
      quantity: 0,
      sale_price: 0,
      status: 'available'
    }
  });

  const status = watch('status');

  useEffect(() => {
    if (stockItem) {
      setValue('quantity', stockItem.quantity);
      setValue('sale_price', stockItem.sale_price || stockItem.value_per_unit || 0);
      setValue('status', stockItem.status);
    } else {
      reset();
    }
  }, [stockItem, setValue, reset]);

  const onSubmit = async (data: StockFormData) => {
    if (!stockItem) return;

    try {
      const result = await updateStockItem(stockItem.id, {
        quantity: data.quantity,
        sale_price: data.sale_price,
        status: data.status,
        total_value: data.sale_price * data.quantity
      });

      if (result.success) {
        toast({
          title: "Sucesso",
          description: "Item de estoque atualizado com sucesso.",
        });
        onOpenChange(false);
      } else {
        throw new Error('Erro ao atualizar item');
      }
    } catch (error) {
      console.error('Error updating stock item:', error);
      toast({
        title: "Erro",
        description: "Erro ao atualizar item de estoque.",
        variant: "destructive",
      });
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[425px]">
        <DialogHeader>
          <DialogTitle>Editar Item de Estoque</DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <div>
            <Label htmlFor="product">Produto</Label>
            <Input 
              id="product" 
              value={stockItem?.product_type || ''} 
              disabled 
              className="bg-muted"
            />
          </div>
          
          <div>
            <Label htmlFor="member">Produtor</Label>
            <Input 
              id="member" 
              value={stockItem?.member_name || ''} 
              disabled 
              className="bg-muted"
            />
          </div>

          <div>
            <Label htmlFor="quantity">Quantidade</Label>
            <Input
              id="quantity"
              type="number"
              step="0.01"
              min="0"
              {...register('quantity', { required: true, min: 0 })}
            />
          </div>

          <div>
            <Label htmlFor="sale_price">Preço de Venda (R$)</Label>
            <Input
              id="sale_price"
              type="number"
              step="0.01"
              min="0"
              {...register('sale_price', { required: true, min: 0 })}
            />
          </div>

          <div>
            <Label htmlFor="status">Status</Label>
            <Select value={status} onValueChange={(value) => setValue('status', value)}>
              <SelectTrigger>
                <SelectValue placeholder="Selecione o status" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="available">Disponível</SelectItem>
                <SelectItem value="reserved">Reservado</SelectItem>
                <SelectItem value="delivered">Entregue</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="flex justify-end space-x-2">
            <Button 
              type="button" 
              variant="outline" 
              onClick={() => onOpenChange(false)}
            >
              Cancelar
            </Button>
            <Button type="submit">
              Salvar Alterações
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
};