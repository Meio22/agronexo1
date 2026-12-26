import React, { useState, useMemo } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Package, Plus, Search, Edit, Trash2, ChevronDown, ChevronRight, List, Layers, User } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { useStock } from '@/hooks/useStock';
import { StockAddModal } from '@/components/StockAddModal';
import { TransferToStockModal } from '@/components/TransferToStockModal';
import { StockEditModal } from '@/components/StockEditModal';
import { useToast } from '@/hooks/use-toast';
import { format } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';

type ViewMode = 'detailed' | 'product' | 'producer';

interface GroupedStock {
  key: string;
  label: string;
  totalQuantity: number;
  totalValue: number;
  itemCount: number;
  unit: string;
  items: any[];
}

const Stock = () => {
  const { stockItems, loading, getStockMetrics, refetch, deleteStockItem } = useStock();
  const [showAddModal, setShowAddModal] = useState(false);
  const [showTransferModal, setShowTransferModal] = useState(false);
  const [showEditModal, setShowEditModal] = useState(false);
  const [editingItem, setEditingItem] = useState(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [viewMode, setViewMode] = useState<ViewMode>('product');
  const [expandedGroups, setExpandedGroups] = useState<Set<string>>(new Set());
  
  const metrics = getStockMetrics();
  const { toast } = useToast();
  
  const filteredItems = stockItems.filter(item =>
    item.product_type?.toLowerCase().includes(searchTerm.toLowerCase()) ||
    item.member_name?.toLowerCase().includes(searchTerm.toLowerCase())
  );

  const groupedData = useMemo((): GroupedStock[] => {
    if (viewMode === 'detailed') return [];

    const groupKey = viewMode === 'product' ? 'product_type' : 'member_name';
    const groups = new Map<string, GroupedStock>();

    filteredItems.forEach(item => {
      const key = item[groupKey] || 'Sem nome';
      if (!groups.has(key)) {
        groups.set(key, {
          key,
          label: key,
          totalQuantity: 0,
          totalValue: 0,
          itemCount: 0,
          unit: item.unit,
          items: [],
        });
      }
      const group = groups.get(key)!;
      group.totalQuantity += item.quantity;
      group.totalValue += (item.sale_price || item.value_per_unit || 0) * item.quantity;
      group.itemCount += 1;
      group.items.push(item);
    });

    return Array.from(groups.values()).sort((a, b) => a.label.localeCompare(b.label));
  }, [filteredItems, viewMode]);

  const toggleGroup = (key: string) => {
    setExpandedGroups(prev => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const handleEditItem = (item: any) => {
    setEditingItem(item);
    setShowEditModal(true);
  };

  const handleDeleteItem = async (id: string) => {
    if (!confirm('Tem certeza que deseja excluir este item do estoque?')) return;
    try {
      const result = await deleteStockItem(id);
      if (result.success) {
        toast({ title: "Sucesso", description: "Item removido do estoque." });
      } else {
        throw new Error('Erro');
      }
    } catch {
      toast({ title: "Erro", description: "Erro ao excluir item do estoque.", variant: "destructive" });
    }
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'available': return <Badge variant="default">Disponível</Badge>;
      case 'reserved': return <Badge variant="secondary">Reservado</Badge>;
      case 'delivered': return <Badge variant="outline">Entregue</Badge>;
      default: return <Badge variant="outline">{status}</Badge>;
    }
  };

  const renderItemRow = (item: any) => (
    <TableRow key={item.id}>
      <TableCell>
        <div>
          <div className="font-medium">{item.product_type}</div>
          <div className="text-sm text-muted-foreground">Produtor: {item.member_name}</div>
        </div>
      </TableCell>
      <TableCell>{item.quantity}</TableCell>
      <TableCell>{item.unit}</TableCell>
      <TableCell>
        <div className="font-medium text-foreground">
          {item.sale_price ? `R$ ${item.sale_price.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}` : 'Não definido'}
        </div>
      </TableCell>
      <TableCell>
        {format(new Date(item.collection_date), 'dd/MM/yyyy', { locale: ptBR })}
      </TableCell>
      <TableCell>{getStatusBadge(item.status)}</TableCell>
      <TableCell>
        <div className="flex space-x-2">
          <Button variant="outline" size="sm" onClick={() => handleEditItem(item)}>
            <Edit className="h-4 w-4" />
          </Button>
          <Button variant="outline" size="sm" onClick={() => handleDeleteItem(item.id)}>
            <Trash2 className="h-4 w-4" />
          </Button>
        </div>
      </TableCell>
    </TableRow>
  );

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-3xl font-bold">Estoque</h1>
          <p className="text-muted-foreground">Gerencie produtos coletados disponíveis para entrega</p>
        </div>
        <div className="flex space-x-2">
          <Button variant="outline" onClick={() => setShowTransferModal(true)}>
            <Package className="h-4 w-4 mr-2" />
            Verificar Rotas Concluídas
          </Button>
          <Button onClick={() => setShowAddModal(true)}>
            <Plus className="h-4 w-4 mr-2" />
            Adicionar ao Estoque
          </Button>
        </div>
      </div>

      <div className="flex gap-4 items-center">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-muted-foreground h-4 w-4" />
          <Input
            placeholder="Buscar produtos..."
            className="pl-10"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
          />
        </div>
        <div className="flex border rounded-md">
          <Button
            variant={viewMode === 'product' ? 'default' : 'ghost'}
            size="sm"
            onClick={() => setViewMode('product')}
            className="rounded-r-none"
          >
            <Layers className="h-4 w-4 mr-1" />
            Por Produto
          </Button>
          <Button
            variant={viewMode === 'producer' ? 'default' : 'ghost'}
            size="sm"
            onClick={() => setViewMode('producer')}
            className="rounded-none border-x"
          >
            <User className="h-4 w-4 mr-1" />
            Por Produtor
          </Button>
          <Button
            variant={viewMode === 'detailed' ? 'default' : 'ghost'}
            size="sm"
            onClick={() => setViewMode('detailed')}
            className="rounded-l-none"
          >
            <List className="h-4 w-4 mr-1" />
            Detalhado
          </Button>
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Total em Estoque</CardTitle>
            <Package className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{metrics.totalItems}</div>
            <p className="text-xs text-muted-foreground">produtos disponíveis</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Reservados</CardTitle>
            <Package className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{metrics.reservedItems}</div>
            <p className="text-xs text-muted-foreground">para entrega</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Valor Total</CardTitle>
            <Package className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              R$ {metrics.totalValue.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
            </div>
            <p className="text-xs text-muted-foreground">valor em estoque</p>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>
            {viewMode === 'product' ? 'Estoque por Produto' : viewMode === 'producer' ? 'Estoque por Produtor' : 'Produtos em Estoque'}
          </CardTitle>
        </CardHeader>
        <CardContent>
          {loading ? (
            <div className="text-center text-muted-foreground py-8">Carregando...</div>
          ) : viewMode === 'detailed' ? (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Produto</TableHead>
                  <TableHead>Quantidade</TableHead>
                  <TableHead>Unidade</TableHead>
                  <TableHead>Preço de Venda</TableHead>
                  <TableHead>Data Coleta</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Ações</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredItems.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={7} className="text-center text-muted-foreground py-8">
                      {searchTerm ? 'Nenhum produto encontrado' : 'Nenhum produto em estoque'}
                    </TableCell>
                  </TableRow>
                ) : (
                  filteredItems.map(renderItemRow)
                )}
              </TableBody>
            </Table>
          ) : groupedData.length === 0 ? (
            <div className="text-center text-muted-foreground py-8">
              {searchTerm ? 'Nenhum produto encontrado' : 'Nenhum produto em estoque'}
            </div>
          ) : (
            <div className="space-y-2">
              {groupedData.map((group) => (
                <Collapsible
                  key={group.key}
                  open={expandedGroups.has(group.key)}
                  onOpenChange={() => toggleGroup(group.key)}
                >
                  <CollapsibleTrigger asChild>
                    <div className="flex items-center justify-between p-4 rounded-lg border cursor-pointer hover:bg-muted/50 transition-colors">
                      <div className="flex items-center gap-3">
                        {expandedGroups.has(group.key) ? (
                          <ChevronDown className="h-4 w-4 text-muted-foreground" />
                        ) : (
                          <ChevronRight className="h-4 w-4 text-muted-foreground" />
                        )}
                        <div>
                          <div className="font-medium">{group.label}</div>
                          <div className="text-sm text-muted-foreground">
                            {group.itemCount} {group.itemCount === 1 ? 'item' : 'itens'}
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-6 text-sm">
                        <div className="text-right">
                          <div className="font-medium">{group.totalQuantity.toLocaleString('pt-BR')} {group.unit}</div>
                          <div className="text-muted-foreground">quantidade total</div>
                        </div>
                        <div className="text-right">
                          <div className="font-medium">
                            R$ {group.totalValue.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                          </div>
                          <div className="text-muted-foreground">valor total</div>
                        </div>
                      </div>
                    </div>
                  </CollapsibleTrigger>
                  <CollapsibleContent>
                    <div className="ml-7 mt-1 border rounded-lg overflow-hidden">
                      <Table>
                        <TableHeader>
                          <TableRow>
                            <TableHead>Produto</TableHead>
                            <TableHead>Quantidade</TableHead>
                            <TableHead>Unidade</TableHead>
                            <TableHead>Preço de Venda</TableHead>
                            <TableHead>Data Coleta</TableHead>
                            <TableHead>Status</TableHead>
                            <TableHead>Ações</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {group.items.map(renderItemRow)}
                        </TableBody>
                      </Table>
                    </div>
                  </CollapsibleContent>
                </Collapsible>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
      
      <StockAddModal open={showAddModal} onOpenChange={setShowAddModal} />
      <TransferToStockModal open={showTransferModal} onOpenChange={setShowTransferModal} onTransferComplete={refetch} />
      <StockEditModal
        open={showEditModal}
        onOpenChange={(open) => { setShowEditModal(open); if (!open) setEditingItem(null); }}
        stockItem={editingItem}
      />
    </div>
  );
};

export default Stock;
