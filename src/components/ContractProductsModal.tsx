import React, { useState, useEffect } from 'react';
import { Plus, Edit, Trash2, X, Users } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { supabase } from '@/integrations/supabase/client';
import { Contract, ContractProduct } from '@/types';
import { useToast } from '@/hooks/use-toast';
import { useOrganizationId } from '@/hooks/useOrganizationId';
import ContractProductMembersModal from './ContractProductMembersModal';
import { productKey, formatProductLabel } from '@/utils/productKey';
interface Product {
  id: string;
  name: string;
  category?: string;
  unit: string;
  description?: string;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}
interface ContractProductsModalProps {
  isOpen: boolean;
  onClose: () => void;
  contract: Contract;
}
interface ContractProductWithDelivery extends ContractProduct {
  delivered_quantity: number;
  remaining_quantity: number;
}
interface ContractWithTotal extends Contract {
  total_products_value: number;
}
const ContractProductsModal = ({
  isOpen,
  onClose,
  contract
}: ContractProductsModalProps) => {
  const [products, setProducts] = useState<ContractProductWithDelivery[]>([]);
  const [availableProducts, setAvailableProducts] = useState<Product[]>([]);
  const [allContracts, setAllContracts] = useState<ContractWithTotal[]>([]);
  const [showProductForm, setShowProductForm] = useState(false);
  const [editingProduct, setEditingProduct] = useState<ContractProduct | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [selectedProductForMembers, setSelectedProductForMembers] = useState<ContractProduct | null>(null);
  const [showMembersModal, setShowMembersModal] = useState(false);
  const [productForm, setProductForm] = useState({
    product_type: '',
    quantity: '',
    unit: 'kg',
    value_per_unit: '',
    notes: ''
  });
  const { toast } = useToast();
  const organizationId = useOrganizationId();
  useEffect(() => {
    if (isOpen && contract) {
      fetchProducts();
      fetchAvailableProducts();
      fetchAllContracts();
    }
  }, [isOpen, contract]);
  const fetchProducts = async () => {
    try {
      const {
        data,
        error
      } = await supabase.from('contract_products').select('*').eq('contract_id', contract.id).order('created_at', {
        ascending: false
      });
      if (error) throw error;

      // Calcular quantidades entregues e restantes
      const productsWithDelivery = (data || []).map(product => {
        const deliveredQuantity = product.used_quantity || 0;
        const remainingQuantity = product.quantity - deliveredQuantity;
        return {
          ...product,
          delivered_quantity: deliveredQuantity,
          remaining_quantity: remainingQuantity
        };
      });
      setProducts(productsWithDelivery);
    } catch (error) {
      console.error('Erro ao carregar produtos:', error);
      toast({
        title: "Erro",
        description: "Não foi possível carregar os produtos do contrato",
        variant: "destructive"
      });
    }
  };
  const fetchAvailableProducts = async () => {
    try {
      const {
        data,
        error
      } = await supabase.from('products').select('*').eq('is_active', true).order('name');
      if (error) throw error;
      setAvailableProducts(data || []);
    } catch (error) {
      console.error('Erro ao carregar produtos disponíveis:', error);
      toast({
        title: "Erro",
        description: "Não foi possível carregar os produtos disponíveis",
        variant: "destructive"
      });
    }
  };
  const fetchAllContracts = async () => {
    try {
      const {
        data: contractsData,
        error: contractsError
      } = await supabase.from('contracts').select('*').eq('is_active', true).order('name');
      if (contractsError) throw contractsError;
      if (contractsData && contractsData.length > 0) {
        const contractsWithTotals: ContractWithTotal[] = [];
        for (const contractItem of contractsData) {
          const {
            data: contractProductsData,
            error: contractProductsError
          } = await supabase.from('contract_products').select('*').eq('contract_id', contractItem.id);
          if (!contractProductsError && contractProductsData) {
            const totalValue = contractProductsData.reduce((sum, product) => sum + (product.total_value || 0), 0);
            contractsWithTotals.push({
              ...contractItem,
              total_products_value: totalValue
            });
          } else {
            contractsWithTotals.push({
              ...contractItem,
              total_products_value: 0
            });
          }
        }
        setAllContracts(contractsWithTotals);
      } else {
        setAllContracts([]);
      }
    } catch (error) {
      console.error('Erro ao carregar contratos:', error);
      toast({
        title: "Erro",
        description: "Não foi possível carregar a lista de contratos",
        variant: "destructive"
      });
    }
  };
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);
    try {
      const productData = {
        contract_id: contract.id,
        product_type: productForm.product_type,
        quantity: parseFloat(productForm.quantity),
        unit: productForm.unit,
        value_per_unit: parseFloat(productForm.value_per_unit),
        notes: productForm.notes || null,
        organization_id: organizationId,
      };
      if (editingProduct) {
        const {
          error
        } = await supabase.from('contract_products').update(productData).eq('id', editingProduct.id);
        if (error) throw error;
        toast({
          title: "Sucesso",
          description: "Produto atualizado com sucesso!"
        });
      } else {
        const {
          error
        } = await supabase.from('contract_products').insert([productData]);
        if (error) throw error;
        toast({
          title: "Sucesso",
          description: "Produto adicionado com sucesso!"
        });
      }
      fetchProducts();
      fetchAllContracts(); // Atualizar a lista de contratos para refletir as mudanças
      resetForm();
      setShowProductForm(false);
    } catch (error) {
      console.error('Erro ao salvar produto:', error);
      toast({
        title: "Erro",
        description: "Não foi possível salvar o produto",
        variant: "destructive"
      });
    } finally {
      setIsLoading(false);
    }
  };
  const handleEdit = (product: ContractProduct) => {
    setEditingProduct(product);
    setProductForm({
      product_type: product.product_type,
      quantity: product.quantity.toString(),
      unit: product.unit,
      value_per_unit: product.value_per_unit.toString(),
      notes: product.notes || ''
    });
    setShowProductForm(true);
  };
  const handleDelete = async (id: string) => {
    if (!confirm('Tem certeza que deseja excluir este produto?')) return;
    try {
      const {
        error
      } = await supabase.from('contract_products').delete().eq('id', id);
      if (error) throw error;
      toast({
        title: "Sucesso",
        description: "Produto excluído com sucesso!"
      });
      fetchProducts();
      fetchAllContracts(); // Atualizar a lista de contratos para refletir as mudanças
    } catch (error) {
      console.error('Erro ao excluir produto:', error);
      toast({
        title: "Erro",
        description: "Não foi possível excluir o produto",
        variant: "destructive"
      });
    }
  };
  const resetForm = () => {
    setProductForm({
      product_type: '',
      quantity: '',
      unit: 'kg',
      value_per_unit: '',
      notes: ''
    });
    setEditingProduct(null);
  };
  // Produto = nome + unidade: o seletor usa o ID do cadastro e a unidade vem travada dele.
  const selectedRegisteredProductId = availableProducts.find(
    p => productKey(p.name, p.unit) === productKey(productForm.product_type, productForm.unit)
  )?.id || '';

  const handleProductTypeChange = (productId: string) => {
    const selectedProduct = availableProducts.find(p => p.id === productId);
    if (!selectedProduct) return;
    setProductForm(prev => ({
      ...prev,
      product_type: selectedProduct.name,
      unit: selectedProduct.unit || 'kg'
    }));
  };
  const totalContractValue = products.reduce((sum, product) => sum + (product.total_value || 0), 0);
  const totalDeliveredValue = products.reduce((sum, product) => sum + product.delivered_quantity * product.value_per_unit, 0);
  const totalRemainingValue = totalContractValue - totalDeliveredValue;
  const allContractsTotalValue = allContracts.reduce((sum, contract) => sum + contract.total_products_value, 0);
  return <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="max-w-6xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Produtos do Contrato: {contract.name}</DialogTitle>
        </DialogHeader>
        
        <div className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {/* Informações do Contrato Atual */}
            <Card>
              <CardHeader>
                <CardTitle className="text-lg">Contrato Atual</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="space-y-2 text-sm">
                  <p><strong>Tipo:</strong> {contract.type}</p>
                  <p><strong>Valor Total dos Produtos:</strong> R$ {totalContractValue.toLocaleString('pt-BR', {
                    minimumFractionDigits: 2
                  })}</p>
                  <p><strong>Valor Entregue:</strong> R$ {totalDeliveredValue.toLocaleString('pt-BR', {
                    minimumFractionDigits: 2
                  })}</p>
                  <p><strong>Valor Restante:</strong> R$ {totalRemainingValue.toLocaleString('pt-BR', {
                    minimumFractionDigits: 2
                  })}</p>
                </div>
                <Button onClick={() => setShowProductForm(true)} className="flex items-center space-x-2 mt-4">
                  <Plus className="h-4 w-4" />
                  <span>Adicionar Produto</span>
                </Button>
              </CardContent>
            </Card>

            {/* Lista de Contratos */}
            
          </div>

          {/* Formulário de Produto */}
          {showProductForm && <div className="border rounded-lg p-4 bg-gray-50">
              <div className="flex justify-between items-center mb-4">
                <h3 className="text-lg font-semibold">
                  {editingProduct ? 'Editar Produto' : 'Adicionar Produto'}
                </h3>
                <Button variant="ghost" size="sm" onClick={() => {
              setShowProductForm(false);
              resetForm();
            }}>
                  <X className="h-4 w-4" />
                </Button>
              </div>
              
              <form onSubmit={handleSubmit} className="space-y-4">
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <Label htmlFor="product_type">Tipo de Produto *</Label>
                    <Select value={selectedRegisteredProductId} onValueChange={handleProductTypeChange} required>
                      <SelectTrigger>
                        <SelectValue placeholder="Selecione um produto cadastrado" />
                      </SelectTrigger>
                      <SelectContent>
                        {availableProducts.map(product => <SelectItem key={product.id} value={product.id}>
                            {formatProductLabel(product.name, product.unit)} {product.category && `- ${product.category}`}
                          </SelectItem>)}
                      </SelectContent>
                    </Select>
                    {availableProducts.length === 0 && <p className="text-sm text-gray-500 mt-1">
                        Nenhum produto cadastrado. Acesse "Gerenciar Produtos" para cadastrar novos produtos.
                      </p>}
                  </div>
                  <div>
                    <Label htmlFor="unit">Unidade</Label>
                    <Input value={productForm.unit} readOnly disabled />
                    <p className="text-xs text-muted-foreground mt-1">
                      A unidade vem do cadastro do produto. Produtos em unidades diferentes são itens distintos.
                    </p>
                  </div>
                </div>
                
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <Label htmlFor="quantity">Quantidade *</Label>
                    <Input id="quantity" type="number" step="0.01" value={productForm.quantity} onChange={e => setProductForm(prev => ({
                  ...prev,
                  quantity: e.target.value
                }))} placeholder="0,00" required />
                  </div>
                  <div>
                    <Label htmlFor="value_per_unit">Valor por Unidade (R$) *</Label>
                    <Input id="value_per_unit" type="number" step="0.01" value={productForm.value_per_unit} onChange={e => setProductForm(prev => ({
                  ...prev,
                  value_per_unit: e.target.value
                }))} placeholder="0,00" required />
                  </div>
                </div>
                
                <div>
                  <Label htmlFor="notes">Observações</Label>
                  <Textarea id="notes" value={productForm.notes} onChange={e => setProductForm(prev => ({
                ...prev,
                notes: e.target.value
              }))} placeholder="Observações sobre o produto" rows={2} />
                </div>
                
                {productForm.quantity && productForm.value_per_unit && <div className="text-sm text-gray-600 bg-blue-50 p-2 rounded">
                    <strong>Valor Total: R$ {(parseFloat(productForm.quantity) * parseFloat(productForm.value_per_unit)).toLocaleString('pt-BR', {
                  minimumFractionDigits: 2
                })}</strong>
                  </div>}
                
                <div className="flex justify-end space-x-2">
                  <Button type="button" variant="outline" onClick={() => {
                setShowProductForm(false);
                resetForm();
              }}>
                    Cancelar
                  </Button>
                  <Button type="submit" disabled={isLoading}>
                    {isLoading ? 'Salvando...' : editingProduct ? 'Atualizar' : 'Adicionar'}
                  </Button>
                </div>
              </form>
            </div>}

          {/* Tabela de Produtos do Contrato Atual */}
          <div className="border rounded-lg">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Produto</TableHead>
                  <TableHead>Quantidade Total</TableHead>
                  <TableHead>Quantidade Entregue</TableHead>
                  <TableHead>Quantidade Restante</TableHead>
                  <TableHead>Valor/Unidade</TableHead>
                  <TableHead>Valor Total</TableHead>
                  <TableHead>Observações</TableHead>
                  <TableHead className="text-right">Ações</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {products.map(product => <TableRow key={product.id}>
                    <TableCell className="font-medium">{product.product_type}</TableCell>
                    <TableCell>{product.quantity} {product.unit}</TableCell>
                    <TableCell className="text-orange-600">
                      {product.delivered_quantity} {product.unit}
                    </TableCell>
                    <TableCell className="text-green-600">
                      {product.remaining_quantity} {product.unit}
                    </TableCell>
                    <TableCell>R$ {product.value_per_unit.toLocaleString('pt-BR', {
                    minimumFractionDigits: 2
                  })}</TableCell>
                    <TableCell>R$ {(product.total_value || 0).toLocaleString('pt-BR', {
                    minimumFractionDigits: 2
                  })}</TableCell>
                    <TableCell>{product.notes || '-'}</TableCell>
                    <TableCell className="text-right">
                      <div className="flex justify-end space-x-2">
                        <Button 
                          variant="outline" 
                          size="sm" 
                          onClick={() => {
                            setSelectedProductForMembers(product);
                            setShowMembersModal(true);
                          }}
                          title="Gerenciar Produtores"
                        >
                          <Users className="h-4 w-4" />
                        </Button>
                        <Button variant="outline" size="sm" onClick={() => handleEdit(product)}>
                          <Edit className="h-4 w-4" />
                        </Button>
                        <Button variant="outline" size="sm" onClick={() => handleDelete(product.id)}>
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>)}
                {products.length === 0 && <TableRow>
                    <TableCell colSpan={8} className="text-center py-8 text-gray-500">
                      Nenhum produto encontrado para este contrato
                    </TableCell>
                  </TableRow>}
              </TableBody>
            </Table>
          </div>
        </div>
      </DialogContent>

      {/* Members Modal */}
      {selectedProductForMembers && (
        <ContractProductMembersModal
          isOpen={showMembersModal}
          onClose={() => {
            setShowMembersModal(false);
            setSelectedProductForMembers(null);
          }}
          contractProductId={selectedProductForMembers.id}
          productName={selectedProductForMembers.product_type}
        />
      )}
    </Dialog>;
};
export default ContractProductsModal;