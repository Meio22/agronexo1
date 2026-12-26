import React, { useState, useEffect } from 'react';
import { format } from 'date-fns';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { DollarSign } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { useToast } from '@/hooks/use-toast';
import { useOrganizationId } from '@/hooks/useOrganizationId';

interface Store {
  id: string;
  name: string;
  description?: string;
  address?: string;
  city?: string;
  state?: string;
  zip_code?: string;
  phone?: string;
  email?: string;
  manager_name?: string;
  is_active: boolean;
  store_type: string;
  created_at: string;
  updated_at: string;
}

interface StoreProduct {
  id: string;
  store_id: string;
  name: string;
  description?: string;
  category?: string;
  unit: string;
  cost_price?: number;
  sale_price: number;
  current_stock: number;
  min_stock?: number;
  max_stock?: number;
  barcode?: string;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

interface StockMovementModalProps {
  isOpen: boolean;
  onClose: () => void;
  stores: Store[];
  movement?: StockMovement | null;
  onUpdate: () => void;
}

interface StockMovement {
  id: string;
  store_id: string;
  product_id: string;
  movement_type: string;
  quantity: number;
  unit_cost?: number;
  unit_price?: number;
  total_cost?: number;
  total_revenue?: number;
  reason?: string;
  notes?: string;
  reference_document?: string;
  movement_date: string;
  integrated_to_cashflow: boolean;
  created_at: string;
  updated_at: string;
}

const StockMovementModal = ({ isOpen, onClose, stores, movement, onUpdate }: StockMovementModalProps) => {
  const [products, setProducts] = useState<StoreProduct[]>([]);
  const [selectedProduct, setSelectedProduct] = useState<StoreProduct | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [isIntegrating, setIsIntegrating] = useState(false);
  const { toast } = useToast();
  const organizationId = useOrganizationId();

  const [formData, setFormData] = useState({
    store_id: '',
    product_id: '',
    movement_type: 'in',
    quantity: 0,
    unit_cost: 0,
    unit_price: 0,
    reason: 'purchase',
    notes: '',
    reference_document: '',
    movement_date: format(new Date(), 'yyyy-MM-dd\'T\'HH:mm')
  });

  useEffect(() => {
    if (movement) {
      setFormData({
        store_id: movement.store_id,
        product_id: movement.product_id,
        movement_type: movement.movement_type,
        quantity: movement.quantity,
        unit_cost: movement.unit_cost || 0,
        unit_price: movement.unit_price || 0,
        reason: movement.reason || 'purchase',
        notes: movement.notes || '',
        reference_document: movement.reference_document || '',
        movement_date: format(new Date(movement.movement_date), 'yyyy-MM-dd\'T\'HH:mm')
      });
    } else {
      resetForm();
    }
  }, [movement, isOpen]);

  useEffect(() => {
    if (formData.store_id) {
      fetchProducts();
    }
  }, [formData.store_id]);

  useEffect(() => {
    if (formData.product_id) {
      const product = products.find(p => p.id === formData.product_id);
      setSelectedProduct(product || null);
      if (product) {
        setFormData(prev => ({
          ...prev,
          unit_cost: product.cost_price || 0,
          unit_price: product.sale_price || 0
        }));
      }
    }
  }, [formData.product_id, products]);

  const fetchProducts = async () => {
    if (!formData.store_id) return;

    try {
      const { data, error } = await supabase
        .from('store_products')
        .select('*')
        .eq('store_id', formData.store_id)
        .eq('is_active', true)
        .order('name');

      if (error) throw error;
      setProducts(data || []);
    } catch (error) {
      console.error('Error fetching products:', error);
    }
  };

  const updateProductStock = async (productId: string, movementType: string, quantity: number) => {
    try {
      // Buscar o produto atual
      const { data: product, error: fetchError } = await supabase
        .from('store_products')
        .select('current_stock')
        .eq('id', productId)
        .single();

      if (fetchError) throw fetchError;

      let newStock = product.current_stock;

      // Calcular o novo estoque baseado no tipo de movimentação
      if (movementType === 'in') {
        newStock = product.current_stock + quantity;
      } else if (movementType === 'out') {
        newStock = product.current_stock - quantity;
      } else if (movementType === 'adjustment') {
        newStock = quantity;
      }

      // Atualizar o estoque do produto
      const { error: updateError } = await supabase
        .from('store_products')
        .update({ current_stock: newStock })
        .eq('id', productId);

      if (updateError) throw updateError;

      console.log(`Estoque atualizado: ${product.current_stock} -> ${newStock}`);
    } catch (error) {
      console.error('Erro ao atualizar estoque:', error);
      throw error;
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);

    try {
      const movementData = {
        ...formData,
        total_cost: formData.movement_type === 'in' ? formData.quantity * formData.unit_cost : null,
        total_revenue: formData.movement_type === 'out' ? formData.quantity * formData.unit_price : null,
        movement_date: new Date(formData.movement_date).toISOString()
      };

      if (movement) {
        // Atualizar movimento existente
        const { error } = await supabase
          .from('stock_movements')
          .update(movementData)
          .eq('id', movement.id);

        if (error) throw error;

        toast({
          title: 'Sucesso',
          description: 'Movimentação atualizada com sucesso'
        });
      } else {
        // Criar nova movimentação
        const { error } = await supabase
          .from('stock_movements')
          .insert([movementData]);

        if (error) throw error;

        // Atualizar o estoque do produto após inserir a movimentação
        await updateProductStock(formData.product_id, formData.movement_type, formData.quantity);

        toast({
          title: 'Sucesso',
          description: 'Movimentação registrada e estoque atualizado com sucesso'
        });
      }

      onUpdate();
      onClose();
      resetForm();
    } catch (error) {
      console.error('Error saving movement:', error);
      toast({
        title: 'Erro',
        description: movement ? 'Erro ao atualizar movimentação' : 'Erro ao registrar movimentação',
        variant: 'destructive'
      });
    } finally {
      setIsLoading(false);
    }
  };

  const handleIntegrateToCashflow = async () => {
    if (!selectedProduct || formData.movement_type === 'adjustment') return;

    setIsIntegrating(true);
    try {
      const amount = formData.movement_type === 'in' 
        ? formData.quantity * formData.unit_cost
        : formData.quantity * formData.unit_price;
      
      const description = `${formData.movement_type === 'in' ? 'Compra' : 'Venda'} - ${selectedProduct.name}`;
      const paymentDate = formData.movement_date.split('T')[0];

      if (formData.movement_type === 'in') {
        // Registrar como saída no fluxo de caixa (compra)
        const { error } = await supabase
          .from('cash_outflows')
          .insert([{
            amount,
            description,
            payment_method: 'dinheiro',
            payment_date: paymentDate,
            destination: 'fornecedor',
            beneficiary: 'Fornecedor - ' + selectedProduct.name,
            organization_id: organizationId
          }]);

        if (error) throw error;
      } else {
        // Registrar como entrada no fluxo de caixa (venda)
        const { error } = await supabase
          .from('cash_inflows')
          .insert([{
            amount,
            description,
            payment_method: 'dinheiro',
            origin: 'venda_loja',
            receipt_date: paymentDate,
            organization_id: organizationId
          }]);

        if (error) throw error;
      }

      toast({
        title: 'Sucesso',
        description: 'Movimentação integrada ao fluxo de caixa'
      });
    } catch (error) {
      console.error('Error integrating to cashflow:', error);
      toast({
        title: 'Erro',
        description: 'Erro ao integrar ao fluxo de caixa',
        variant: 'destructive'
      });
    } finally {
      setIsIntegrating(false);
    }
  };

  const resetForm = () => {
    setFormData({
      store_id: '',
      product_id: '',
      movement_type: 'in',
      quantity: 0,
      unit_cost: 0,
      unit_price: 0,
      reason: 'purchase',
      notes: '',
      reference_document: '',
      movement_date: format(new Date(), 'yyyy-MM-dd\'T\'HH:mm')
    });
    setSelectedProduct(null);
  };

  const handleChange = (field: string, value: string | number) => {
    setFormData(prev => ({ ...prev, [field]: value }));
  };

  const getReasonOptions = () => {
    switch (formData.movement_type) {
      case 'in':
        return [
          { value: 'purchase', label: 'Compra' },
          { value: 'return', label: 'Devolução' },
          { value: 'production', label: 'Produção' }
        ];
      case 'out':
        return [
          { value: 'sale', label: 'Venda' },
          { value: 'return', label: 'Devolução' },
          { value: 'loss', label: 'Perda' },
          { value: 'transfer', label: 'Transferência' }
        ];
      case 'adjustment':
        return [
          { value: 'adjustment', label: 'Ajuste de Estoque' },
          { value: 'inventory', label: 'Inventário' }
        ];
      default:
        return [];
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>{movement ? 'Editar Movimentação de Estoque' : 'Nova Movimentação de Estoque'}</DialogTitle>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <div>
              <Label htmlFor="store_id">Loja *</Label>
              <Select value={formData.store_id} onValueChange={(value) => handleChange('store_id', value)} required>
                <SelectTrigger>
                  <SelectValue placeholder="Selecione uma loja" />
                </SelectTrigger>
                <SelectContent>
                  {stores.map((store) => (
                    <SelectItem key={store.id} value={store.id}>
                      {store.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div>
              <Label htmlFor="product_id">Produto *</Label>
              <Select 
                value={formData.product_id} 
                onValueChange={(value) => handleChange('product_id', value)} 
                required
                disabled={!formData.store_id}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Selecione um produto" />
                </SelectTrigger>
                <SelectContent>
                  {products.map((product) => (
                    <SelectItem key={product.id} value={product.id}>
                      {product.name} - Estoque: {product.current_stock} {product.unit}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <Label htmlFor="movement_type">Tipo de Movimentação *</Label>
              <Select value={formData.movement_type} onValueChange={(value) => handleChange('movement_type', value)}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="in">Entrada</SelectItem>
                  <SelectItem value="out">Saída</SelectItem>
                  <SelectItem value="adjustment">Ajuste</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div>
              <Label htmlFor="reason">Motivo</Label>
              <Select value={formData.reason} onValueChange={(value) => handleChange('reason', value)}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {getReasonOptions().map((option) => (
                    <SelectItem key={option.value} value={option.value}>
                      {option.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-4">
            <div>
              <Label htmlFor="quantity">Quantidade *</Label>
              <Input
                id="quantity"
                type="number"
                step="0.01"
                value={formData.quantity}
                onChange={(e) => handleChange('quantity', parseFloat(e.target.value) || 0)}
                required
              />
            </div>

            {formData.movement_type !== 'adjustment' && (
              <>
                <div>
                  <Label htmlFor="unit_cost">Preço Unitário de Custo</Label>
                  <Input
                    id="unit_cost"
                    type="number"
                    step="0.01"
                    value={formData.unit_cost}
                    onChange={(e) => handleChange('unit_cost', parseFloat(e.target.value) || 0)}
                  />
                </div>

                <div>
                  <Label htmlFor="unit_price">Preço Unitário de Venda</Label>
                  <Input
                    id="unit_price"
                    type="number"
                    step="0.01"
                    value={formData.unit_price}
                    onChange={(e) => handleChange('unit_price', parseFloat(e.target.value) || 0)}
                  />
                </div>
              </>
            )}
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <Label htmlFor="movement_date">Data e Hora *</Label>
              <Input
                id="movement_date"
                type="datetime-local"
                value={formData.movement_date}
                onChange={(e) => handleChange('movement_date', e.target.value)}
                required
              />
            </div>

            <div>
              <Label htmlFor="reference_document">Documento de Referência</Label>
              <Input
                id="reference_document"
                value={formData.reference_document}
                onChange={(e) => handleChange('reference_document', e.target.value)}
                placeholder="Nº da NF, recibo, etc."
              />
            </div>
          </div>

          <div>
            <Label htmlFor="notes">Observações</Label>
            <Textarea
              id="notes"
              value={formData.notes}
              onChange={(e) => handleChange('notes', e.target.value)}
              rows={2}
            />
          </div>

          {selectedProduct && formData.quantity > 0 && (
            <div className="bg-gray-50 p-4 rounded-lg">
              <h4 className="font-medium text-gray-900 mb-2">Simulação de Estoque</h4>
              <div className="text-sm text-gray-600">
                <p>Estoque atual: {selectedProduct.current_stock} {selectedProduct.unit}</p>
                <p>
                  Estoque após movimentação: {' '}
                  <span className="font-medium">
                    {formData.movement_type === 'in' 
                      ? selectedProduct.current_stock + formData.quantity
                      : formData.movement_type === 'out'
                      ? selectedProduct.current_stock - formData.quantity
                      : formData.quantity
                    } {selectedProduct.unit}
                  </span>
                </p>
              </div>
            </div>
          )}

          {formData.movement_type !== 'adjustment' && (
            <div className="bg-blue-50 p-4 rounded-lg">
              <div className="flex items-center justify-between">
                <div>
                  <h4 className="font-medium text-blue-900">Integração com Fluxo de Caixa</h4>
                  <p className="text-sm text-blue-700">
                    Valor total: R$ {(
                      formData.movement_type === 'in' 
                        ? formData.quantity * formData.unit_cost
                        : formData.quantity * formData.unit_price
                    ).toFixed(2)}
                  </p>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  onClick={handleIntegrateToCashflow}
                  disabled={!selectedProduct || isIntegrating}
                  className="flex items-center space-x-2"
                >
                  <DollarSign className="h-4 w-4" />
                  <span>{isIntegrating ? 'Integrando...' : 'Integrar ao Fluxo'}</span>
                </Button>
              </div>
            </div>
          )}

          <div className="flex justify-end space-x-2 pt-4">
            <Button type="button" variant="outline" onClick={onClose}>
              Cancelar
            </Button>
            <Button type="submit" disabled={isLoading}>
              {isLoading ? 'Registrando...' : 'Registrar Movimentação'}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
};

export default StockMovementModal;
