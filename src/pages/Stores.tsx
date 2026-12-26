import React, { useState, useEffect } from 'react';
import { format, parseISO } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { Button } from '@/components/ui/button';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Badge } from '@/components/ui/badge';
import { Plus, Edit, Trash2, Store, Package, TrendingUp, TrendingDown, DollarSign, Filter } from 'lucide-react';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { supabase } from '@/integrations/supabase/client';
import { useToast } from '@/hooks/use-toast';
import { useOrganizationQuery } from '@/hooks/useOrganizationId';
import ExportButtons from '@/components/ExportButtons';
import StoreForm from '@/components/stores/StoreForm';
import StoreProductsModal from '@/components/stores/StoreProductsModal';
import StockMovementModal from '@/components/stores/StockMovementModal';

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
  product_name?: string;
  store_name?: string;
}

const Stores = () => {
  const { organizationId, loading: orgLoading } = useOrganizationQuery();
  const [stores, setStores] = useState<Store[]>([]);
  const [products, setProducts] = useState<StoreProduct[]>([]);
  const [movements, setMovements] = useState<StockMovement[]>([]);
  const [showForm, setShowForm] = useState(false);
  const [showProductsModal, setShowProductsModal] = useState(false);
  const [showMovementModal, setShowMovementModal] = useState(false);
  const [editingStore, setEditingStore] = useState<Store | null>(null);
  const [editingMovement, setEditingMovement] = useState<StockMovement | null>(null);
  const [selectedStore, setSelectedStore] = useState<Store | null>(null);
  const [selectedProduct, setSelectedProduct] = useState<string>('all');
  const [isLoading, setIsLoading] = useState(false);
  const [activeTab, setActiveTab] = useState('stores');
  const { toast } = useToast();

  useEffect(() => {
    if (organizationId) {
      fetchData();
    }
  }, [organizationId]);

  const fetchData = async () => {
    console.log('Atualizando dados...');
    await Promise.all([fetchStores(), fetchProducts(), fetchMovements()]);
  };

  const fetchStores = async () => {
    if (!organizationId) return;
    try {
      const { data, error } = await supabase
        .from('stores')
        .select('*')
        .eq('organization_id', organizationId)
        .order('name');

      if (error) throw error;
      setStores(data || []);
    } catch (error) {
      console.error('Error fetching stores:', error);
      toast({
        title: 'Erro',
        description: 'Erro ao carregar lojas',
        variant: 'destructive'
      });
    }
  };

  const fetchProducts = async () => {
    if (!organizationId) return;
    try {
      const { data, error } = await supabase
        .from('store_products')
        .select(`
          *,
          stores!inner(name, organization_id)
        `)
        .eq('stores.organization_id', organizationId)
        .eq('is_active', true)
        .order('name');

      if (error) throw error;
      setProducts(data || []);
      console.log('Produtos atualizados:', data?.length);
    } catch (error) {
      console.error('Error fetching products:', error);
    }
  };

  const fetchMovements = async () => {
    if (!organizationId) return;
    try {
      const { data, error } = await supabase
        .from('stock_movements')
        .select(`
          *,
          store_products!product_id(name),
          stores!store_id(name, organization_id)
        `)
        .eq('stores.organization_id', organizationId)
        .order('movement_date', { ascending: false })
        .limit(100);

      if (error) throw error;
      
      const movementsWithNames = data?.map(item => ({
        ...item,
        product_name: item.store_products?.name,
        store_name: item.stores?.name
      })) || [];
      
      setMovements(movementsWithNames);
      console.log('Movimentações atualizadas:', movementsWithNames.length);
    } catch (error) {
      console.error('Error fetching movements:', error);
    }
  };

  const handleMovementUpdate = async () => {
    console.log('Atualizando dados após movimentação...');
    // Aguardar um pouco para garantir que a transação foi commitada
    setTimeout(async () => {
      await fetchData();
    }, 500);
  };

  const handleSubmit = async (storeData: any) => {
    setIsLoading(true);
    try {
      if (editingStore) {
        const { error } = await supabase
          .from('stores')
          .update(storeData)
          .eq('id', editingStore.id);

        if (error) throw error;
        toast({
          title: 'Sucesso',
          description: 'Loja atualizada com sucesso'
        });
      } else {
        const { error } = await supabase
          .from('stores')
          .insert([storeData]);

        if (error) throw error;
        toast({
          title: 'Sucesso',
          description: 'Loja cadastrada com sucesso'
        });
      }

      fetchStores();
      setShowForm(false);
      setEditingStore(null);
    } catch (error) {
      console.error('Error saving store:', error);
      toast({
        title: 'Erro',
        description: 'Erro ao salvar loja',
        variant: 'destructive'
      });
    } finally {
      setIsLoading(false);
    }
  };

  const handleDelete = async (id: string) => {
    if (!confirm('Tem certeza que deseja excluir esta loja?')) return;

    try {
      const { error } = await supabase
        .from('stores')
        .update({ is_active: false })
        .eq('id', id);

      if (error) throw error;
      
      toast({
        title: 'Sucesso',
        description: 'Loja desativada com sucesso'
      });
      fetchStores();
    } catch (error) {
      console.error('Error deleting store:', error);
      toast({
        title: 'Erro',
        description: 'Erro ao desativar loja',
        variant: 'destructive'
      });
    }
  };

  const handleEdit = (store: Store) => {
    setEditingStore(store);
    setShowForm(true);
  };

  const handleCancel = () => {
    setShowForm(false);
    setEditingStore(null);
  };

  const getStoreTypeText = (type: string) => {
    switch (type) {
      case 'general': return 'Geral';
      case 'crafts': return 'Artesanato';
      case 'food': return 'Alimentícios';
      case 'clothing': return 'Vestuário';
      case 'electronics': return 'Eletrônicos';
      default: return type;
    }
  };

  const getMovementTypeColor = (type: string) => {
    switch (type) {
      case 'in': return 'bg-green-100 text-green-800';
      case 'out': return 'bg-red-100 text-red-800';
      case 'adjustment': return 'bg-blue-100 text-blue-800';
      default: return 'bg-gray-100 text-gray-800';
    }
  };

  const getMovementTypeText = (type: string) => {
    switch (type) {
      case 'in': return 'Entrada';
      case 'out': return 'Saída';
      case 'adjustment': return 'Ajuste';
      default: return type;
    }
  };

  const getStockAlert = (product: StoreProduct) => {
    if (product.current_stock <= 0) {
      return { color: 'bg-red-100 text-red-800', text: 'Sem Estoque' };
    } else if (product.min_stock && product.current_stock <= product.min_stock) {
      return { color: 'bg-yellow-100 text-yellow-800', text: 'Estoque Baixo' };
    }
    return { color: 'bg-green-100 text-green-800', text: 'Normal' };
  };

  if (showForm) {
    return (
      <div className="flex justify-center">
        <StoreForm
          store={editingStore}
          onSubmit={handleSubmit}
          onCancel={handleCancel}
          isLoading={isLoading}
        />
      </div>
    );
  }

  const activeStores = stores.filter(s => s.is_active);
  const lowStockProducts = products.filter(p => p.min_stock && p.current_stock <= p.min_stock);
  const outOfStockProducts = products.filter(p => p.current_stock <= 0);

  const filteredProducts = selectedProduct === 'all' 
    ? products 
    : products.filter(p => p.id === selectedProduct);

  const getProductStockInfo = () => {
    if (selectedProduct === 'all') {
      const totalStock = products.reduce((sum, p) => sum + p.current_stock, 0);
      const totalValue = products.reduce((sum, p) => sum + (p.current_stock * p.sale_price), 0);
      return { totalStock, totalValue, productName: 'Todos os Produtos' };
    } else {
      const product = products.find(p => p.id === selectedProduct);
      if (product) {
        return {
          totalStock: product.current_stock,
          totalValue: product.current_stock * product.sale_price,
          productName: product.name
        };
      }
    }
    return { totalStock: 0, totalValue: 0, productName: 'Nenhum Produto' };
  };

  const stockInfo = getProductStockInfo();

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <h1 className="text-3xl font-bold">Gestão de Lojas</h1>
        <div className="flex space-x-2">
          <ExportButtons
            data={activeTab === 'stores' ? activeStores : 
                  activeTab === 'products' ? products :
                  movements}
            exportOptions={{
              title: `Relatório de ${activeTab === 'stores' ? 'Lojas' : 
                               activeTab === 'products' ? 'Produtos' : 'Movimentações'}`,
              filename: `lojas-${activeTab}`,
              columns: activeTab === 'stores' ? [
                { header: 'Nome', dataKey: 'name' },
                { header: 'Tipo', dataKey: 'store_type' },
                { header: 'Gerente', dataKey: 'manager_name' },
                { header: 'Cidade', dataKey: 'city' },
                { header: 'Telefone', dataKey: 'phone' },
                { header: 'Status', dataKey: 'is_active' }
              ] : activeTab === 'products' ? [
                { header: 'Produto', dataKey: 'name' },
                { header: 'Categoria', dataKey: 'category' },
                { header: 'Preço Venda', dataKey: 'sale_price' },
                { header: 'Estoque Atual', dataKey: 'current_stock' },
                { header: 'Estoque Mínimo', dataKey: 'min_stock' }
              ] : [
                { header: 'Loja', dataKey: 'store_name' },
                { header: 'Produto', dataKey: 'product_name' },
                { header: 'Tipo', dataKey: 'movement_type' },
                { header: 'Quantidade', dataKey: 'quantity' },
                { header: 'Data', dataKey: 'movement_date' }
              ]
            }}
          />
          <Button onClick={() => setShowForm(true)} className="flex items-center space-x-2">
            <Plus className="h-4 w-4" />
            <span>Nova Loja</span>
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-5 gap-4">
        <Card className="md:col-span-1">
          <CardContent className="p-6">
            <div className="space-y-2">
              <p className="text-sm font-medium text-gray-600 flex items-center">
                <Filter className="h-4 w-4 mr-2" />Filtrar Produto
              </p>
              <Select value={selectedProduct} onValueChange={setSelectedProduct}>
                <SelectTrigger>
                  <SelectValue placeholder="Selecione um produto" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Todos os Produtos</SelectItem>
                  {products.map((product) => (
                    <SelectItem key={product.id} value={product.id}>
                      {product.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-6">
            <div className="flex items-center">
              <Store className="h-8 w-8 text-blue-600" />
              <div className="ml-4">
                <p className="text-sm font-medium text-gray-600">Lojas Ativas</p>
                <p className="text-2xl font-bold">{activeStores.length}</p>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-6">
            <div className="flex items-center">
              <Package className="h-8 w-8 text-green-600" />
              <div className="ml-4">
                <p className="text-sm font-medium text-gray-600">Estoque Atual</p>
                <p className="text-2xl font-bold">{stockInfo.totalStock}</p>
                <p className="text-xs text-gray-500">{stockInfo.productName}</p>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-6">
            <div className="flex items-center">
              <DollarSign className="h-8 w-8 text-green-600" />
              <div className="ml-4">
                <p className="text-sm font-medium text-gray-600">Valor em Estoque</p>
                <p className="text-2xl font-bold">R$ {stockInfo.totalValue.toFixed(2)}</p>
                <p className="text-xs text-gray-500">{stockInfo.productName}</p>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-6">
            <div className="flex items-center">
              <TrendingDown className="h-8 w-8 text-red-600" />
              <div className="ml-4">
                <p className="text-sm font-medium text-gray-600">Alertas</p>
                <p className="text-lg font-bold text-red-600">{outOfStockProducts.length} Sem Estoque</p>
                <p className="text-lg font-bold text-yellow-600">{lowStockProducts.length} Estoque Baixo</p>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      <Tabs value={activeTab} onValueChange={setActiveTab}>
        <TabsList>
          <TabsTrigger value="stores">Lojas ({activeStores.length})</TabsTrigger>
          <TabsTrigger value="products">Produtos ({products.length})</TabsTrigger>
          <TabsTrigger value="movements">Movimentações</TabsTrigger>
        </TabsList>

        <TabsContent value="stores">
          <Card>
            <CardHeader>
              <CardTitle>Lojas da Cooperativa</CardTitle>
            </CardHeader>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Nome</TableHead>
                    <TableHead>Tipo</TableHead>
                    <TableHead>Gerente</TableHead>
                    <TableHead>Cidade</TableHead>
                    <TableHead>Telefone</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Ações</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {activeStores.map((store) => (
                    <TableRow key={store.id}>
                      <TableCell className="font-medium">{store.name}</TableCell>
                      <TableCell>
                        <Badge variant="outline">
                          {getStoreTypeText(store.store_type)}
                        </Badge>
                      </TableCell>
                      <TableCell>{store.manager_name || '-'}</TableCell>
                      <TableCell>{store.city || '-'}</TableCell>
                      <TableCell>{store.phone || '-'}</TableCell>
                      <TableCell>
                        <Badge variant={store.is_active ? "default" : "secondary"}>
                          {store.is_active ? 'Ativa' : 'Inativa'}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        <div className="flex space-x-2">
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => {
                              setSelectedStore(store);
                              setShowProductsModal(true);
                            }}
                          >
                            <Package className="h-4 w-4" />
                          </Button>
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => handleEdit(store)}
                          >
                            <Edit className="h-4 w-4" />
                          </Button>
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => handleDelete(store.id)}
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="products">
          <Card>
            <CardHeader>
              <div className="flex justify-between items-center">
                <CardTitle>Produtos das Lojas</CardTitle>
                <Button
                  onClick={() => {
                    setSelectedStore(null);
                    setShowProductsModal(true);
                  }}
                >
                  <Plus className="h-4 w-4 mr-2" />
                  Novo Produto
                </Button>
              </div>
            </CardHeader>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Produto</TableHead>
                    <TableHead>Loja</TableHead>
                    <TableHead>Categoria</TableHead>
                    <TableHead>Preço Venda</TableHead>
                    <TableHead>Estoque</TableHead>
                    <TableHead>Alerta</TableHead>
                    <TableHead>Ações</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredProducts.map((product) => {
                    const alert = getStockAlert(product);
                    return (
                      <TableRow key={product.id}>
                        <TableCell className="font-medium">{product.name}</TableCell>
                        <TableCell>Loja Principal</TableCell>
                        <TableCell>{product.category || '-'}</TableCell>
                        <TableCell>R$ {product.sale_price.toFixed(2)}</TableCell>
                        <TableCell>{product.current_stock} {product.unit}</TableCell>
                        <TableCell>
                          <Badge variant="outline" className={alert.color}>
                            {alert.text}
                          </Badge>
                        </TableCell>
                        <TableCell>
                          <div className="flex space-x-2">
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => {
                                setEditingMovement({
                                  id: '',
                                  store_id: product.store_id,
                                  product_id: product.id,
                                  movement_type: 'in',
                                  quantity: 0,
                                  reason: '',
                                  movement_date: new Date().toISOString().split('T')[0],
                                  integrated_to_cashflow: false,
                                  created_at: '',
                                  updated_at: ''
                                });
                                setShowMovementModal(true);
                              }}
                            >
                              <Plus className="h-4 w-4" />
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="movements">
          <Card>
            <CardHeader>
              <div className="flex justify-between items-center">
                <CardTitle>Movimentações de Estoque</CardTitle>
                <Button
                  onClick={() => {
                    setEditingMovement(null);
                    setShowMovementModal(true);
                  }}
                >
                  <Plus className="h-4 w-4 mr-2" />
                  Nova Movimentação
                </Button>
              </div>
            </CardHeader>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Data</TableHead>
                    <TableHead>Loja</TableHead>
                    <TableHead>Produto</TableHead>
                    <TableHead>Tipo</TableHead>
                    <TableHead>Quantidade</TableHead>
                    <TableHead>Motivo</TableHead>
                    <TableHead>Valor</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {movements.map((movement) => (
                    <TableRow key={movement.id}>
                      <TableCell>
                        {format(parseISO(movement.movement_date), 'dd/MM/yyyy', { locale: ptBR })}
                      </TableCell>
                      <TableCell>{movement.store_name}</TableCell>
                      <TableCell>{movement.product_name}</TableCell>
                      <TableCell>
                        <Badge className={getMovementTypeColor(movement.movement_type)}>
                          {getMovementTypeText(movement.movement_type)}
                        </Badge>
                      </TableCell>
                      <TableCell>{movement.quantity}</TableCell>
                      <TableCell>{movement.reason || '-'}</TableCell>
                      <TableCell>
                        {movement.total_cost ? `R$ ${movement.total_cost.toFixed(2)}` : 
                         movement.total_revenue ? `R$ ${movement.total_revenue.toFixed(2)}` : '-'}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      <StoreProductsModal
        isOpen={showProductsModal}
        onClose={() => {
          setShowProductsModal(false);
          setSelectedStore(null);
        }}
        store={selectedStore}
        onUpdate={handleMovementUpdate}
      />

      <StockMovementModal
        isOpen={showMovementModal}
        onClose={() => {
          setShowMovementModal(false);
          setEditingMovement(null);
        }}
        movement={editingMovement}
        stores={stores}
        onUpdate={handleMovementUpdate}
      />
    </div>
  );
};

export default Stores;
