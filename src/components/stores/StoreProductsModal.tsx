import React, { useState, useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Plus, Edit, Trash2 } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { useToast } from '@/hooks/use-toast';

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

interface StoreProductsModalProps {
  isOpen: boolean;
  onClose: () => void;
  store: Store | null;
  onUpdate: () => void;
}

const StoreProductsModal = ({ isOpen, onClose, store, onUpdate }: StoreProductsModalProps) => {
  const [products, setProducts] = useState<StoreProduct[]>([]);
  const [showForm, setShowForm] = useState(false);
  const [editingProduct, setEditingProduct] = useState<StoreProduct | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const { toast } = useToast();

  const [formData, setFormData] = useState({
    name: '',
    description: '',
    category: '',
    unit: 'un',
    cost_price: 0,
    sale_price: 0,
    current_stock: 0,
    min_stock: 0,
    max_stock: 0,
    barcode: ''
  });

  useEffect(() => {
    if (isOpen && store) {
      fetchProducts();
    }
  }, [isOpen, store]);

  useEffect(() => {
    if (editingProduct) {
      setFormData({
        name: editingProduct.name,
        description: editingProduct.description || '',
        category: editingProduct.category || '',
        unit: editingProduct.unit,
        cost_price: editingProduct.cost_price || 0,
        sale_price: editingProduct.sale_price,
        current_stock: editingProduct.current_stock,
        min_stock: editingProduct.min_stock || 0,
        max_stock: editingProduct.max_stock || 0,
        barcode: editingProduct.barcode || ''
      });
    } else {
      setFormData({
        name: '',
        description: '',
        category: '',
        unit: 'un',
        cost_price: 0,
        sale_price: 0,
        current_stock: 0,
        min_stock: 0,
        max_stock: 0,
        barcode: ''
      });
    }
  }, [editingProduct]);

  const fetchProducts = async () => {
    if (!store) return;

    try {
      const { data, error } = await supabase
        .from('store_products')
        .select('*')
        .eq('store_id', store.id)
        .eq('is_active', true)
        .order('name');

      if (error) throw error;
      setProducts(data || []);
    } catch (error) {
      console.error('Error fetching products:', error);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!store) return;

    setIsLoading(true);
    try {
      const productData = {
        ...formData,
        store_id: store.id
      };

      if (editingProduct) {
        const { error } = await supabase
          .from('store_products')
          .update(productData)
          .eq('id', editingProduct.id);

        if (error) throw error;
        toast({
          title: 'Sucesso',
          description: 'Produto atualizado com sucesso'
        });
      } else {
        const { error } = await supabase
          .from('store_products')
          .insert([productData]);

        if (error) throw error;
        toast({
          title: 'Sucesso',
          description: 'Produto cadastrado com sucesso'
        });
      }

      fetchProducts();
      onUpdate();
      setShowForm(false);
      setEditingProduct(null);
    } catch (error) {
      console.error('Error saving product:', error);
      toast({
        title: 'Erro',
        description: 'Erro ao salvar produto',
        variant: 'destructive'
      });
    } finally {
      setIsLoading(false);
    }
  };

  const handleDelete = async (id: string) => {
    if (!confirm('Tem certeza que deseja excluir este produto?')) return;

    try {
      const { error } = await supabase
        .from('store_products')
        .update({ is_active: false })
        .eq('id', id);

      if (error) throw error;
      
      toast({
        title: 'Sucesso',
        description: 'Produto removido com sucesso'
      });
      fetchProducts();
      onUpdate();
    } catch (error) {
      console.error('Error deleting product:', error);
      toast({
        title: 'Erro',
        description: 'Erro ao remover produto',
        variant: 'destructive'
      });
    }
  };

  const handleChange = (field: string, value: string | number) => {
    setFormData(prev => ({ ...prev, [field]: value }));
  };

  const getStockAlert = (product: StoreProduct) => {
    if (product.current_stock <= 0) {
      return { color: 'bg-red-100 text-red-800', text: 'Sem Estoque' };
    } else if (product.min_stock && product.current_stock <= product.min_stock) {
      return { color: 'bg-yellow-100 text-yellow-800', text: 'Estoque Baixo' };
    }
    return { color: 'bg-green-100 text-green-800', text: 'Normal' };
  };

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="max-w-6xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>
            Produtos - {store?.name}
            <Button
              onClick={() => setShowForm(true)}
              size="sm"
              className="ml-4"
            >
              <Plus className="h-4 w-4 mr-2" />
              Novo Produto
            </Button>
          </DialogTitle>
        </DialogHeader>

        {showForm && (
          <form onSubmit={handleSubmit} className="space-y-4 border-b pb-4 mb-4">
            <div className="grid grid-cols-2 gap-4">
              <div>
                <Label htmlFor="name">Nome do Produto *</Label>
                <Input
                  id="name"
                  value={formData.name}
                  onChange={(e) => handleChange('name', e.target.value)}
                  required
                />
              </div>

              <div>
                <Label htmlFor="category">Categoria</Label>
                <Input
                  id="category"
                  value={formData.category}
                  onChange={(e) => handleChange('category', e.target.value)}
                />
              </div>
            </div>

            <div>
              <Label htmlFor="description">Descrição</Label>
              <Textarea
                id="description"
                value={formData.description}
                onChange={(e) => handleChange('description', e.target.value)}
                rows={2}
              />
            </div>

            <div className="grid grid-cols-4 gap-4">
              <div>
                <Label htmlFor="cost_price">Preço de Custo</Label>
                <Input
                  id="cost_price"
                  type="number"
                  step="0.01"
                  value={formData.cost_price}
                  onChange={(e) => handleChange('cost_price', parseFloat(e.target.value) || 0)}
                />
              </div>

              <div>
                <Label htmlFor="sale_price">Preço de Venda *</Label>
                <Input
                  id="sale_price"
                  type="number"
                  step="0.01"
                  value={formData.sale_price}
                  onChange={(e) => handleChange('sale_price', parseFloat(e.target.value) || 0)}
                  required
                />
              </div>

              <div>
                <Label htmlFor="unit">Unidade</Label>
                <Select value={formData.unit} onValueChange={(value) => handleChange('unit', value)}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="un">Unidade</SelectItem>
                    <SelectItem value="kg">Quilograma</SelectItem>
                    <SelectItem value="l">Litro</SelectItem>
                    <SelectItem value="m">Metro</SelectItem>
                    <SelectItem value="pc">Peça</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div>
                <Label htmlFor="barcode">Código de Barras</Label>
                <Input
                  id="barcode"
                  value={formData.barcode}
                  onChange={(e) => handleChange('barcode', e.target.value)}
                />
              </div>
            </div>

            <div className="grid grid-cols-3 gap-4">
              <div>
                <Label htmlFor="current_stock">Estoque Atual</Label>
                <Input
                  id="current_stock"
                  type="number"
                  step="0.01"
                  value={formData.current_stock}
                  onChange={(e) => handleChange('current_stock', parseFloat(e.target.value) || 0)}
                />
              </div>

              <div>
                <Label htmlFor="min_stock">Estoque Mínimo</Label>
                <Input
                  id="min_stock"
                  type="number"
                  step="0.01"
                  value={formData.min_stock}
                  onChange={(e) => handleChange('min_stock', parseFloat(e.target.value) || 0)}
                />
              </div>

              <div>
                <Label htmlFor="max_stock">Estoque Máximo</Label>
                <Input
                  id="max_stock"
                  type="number"
                  step="0.01"
                  value={formData.max_stock}
                  onChange={(e) => handleChange('max_stock', parseFloat(e.target.value) || 0)}
                />
              </div>
            </div>

            <div className="flex justify-end space-x-2">
              <Button 
                type="button" 
                variant="outline" 
                onClick={() => {
                  setShowForm(false);
                  setEditingProduct(null);
                }}
              >
                Cancelar
              </Button>
              <Button type="submit" disabled={isLoading}>
                {isLoading ? 'Salvando...' : (editingProduct ? 'Atualizar' : 'Cadastrar')}
              </Button>
            </div>
          </form>
        )}

        <div className="space-y-4">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Produto</TableHead>
                <TableHead>Categoria</TableHead>
                <TableHead>Preço Venda</TableHead>
                <TableHead>Estoque</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Ações</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {products.map((product) => {
                const stockAlert = getStockAlert(product);
                return (
                  <TableRow key={product.id}>
                    <TableCell className="font-medium">{product.name}</TableCell>
                    <TableCell>{product.category || '-'}</TableCell>
                    <TableCell>R$ {product.sale_price.toFixed(2)}</TableCell>
                    <TableCell>{product.current_stock} {product.unit}</TableCell>
                    <TableCell>
                      <Badge className={stockAlert.color}>
                        {stockAlert.text}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      <div className="flex space-x-2">
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => {
                            setEditingProduct(product);
                            setShowForm(true);
                          }}
                        >
                          <Edit className="h-4 w-4" />
                        </Button>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => handleDelete(product.id)}
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>
      </DialogContent>
    </Dialog>
  );
};

export default StoreProductsModal;