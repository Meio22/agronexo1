import React, { useState, useEffect } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Package, Plus, Trash2, AlertCircle, Link2 } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';
import { DeliveryRouteOut } from '@/hooks/useDeliveryRoutesOut';
import {
  fetchContractCandidates,
  createDeliveryContractLink,
  resolveStockProduction,
  type ContractCandidate,
} from '@/utils/contractDeliveryLinks';


interface StockItem {
  id: string;
  product_type: string;
  quantity: number;
  unit: string;
  member_name: string;
  quality_grade: string;
  status: string;
  reserved_quantity: number;
  route_production_id: string | null;
  organization_id: string;
}

interface RouteStockItemsModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  route: DeliveryRouteOut | null;
  onAddItem: (routeId: string, stockItemId: string, quantity: number, deliveryPoint: string) => Promise<void>;
  onRemoveItem: (itemId: string, stockItemId: string, quantity: number) => Promise<void>;
}

interface DeliveryPoint {
  id: string;
  name: string;
  address: string;
  city: string;
  state: string;
  is_active: boolean;
}

interface RouteItemWithStock {
  id: string;
  stock_item_id: string;
  quantity: number;
  delivery_point: string;
  stock_item?: StockItem;
}


export function RouteStockItemsModal({ 
  open, 
  onOpenChange, 
  route, 
  onAddItem, 
  onRemoveItem 
}: RouteStockItemsModalProps) {
  const [stockItems, setStockItems] = useState<StockItem[]>([]);
  const [routeItems, setRouteItems] = useState<RouteItemWithStock[]>([]);
  const [deliveryPoints, setDeliveryPoints] = useState<DeliveryPoint[]>([]);
  const [loading, setLoading] = useState(false);
  const [selectedStockItem, setSelectedStockItem] = useState('');
  const [quantity, setQuantity] = useState('');
  const [deliveryPoint, setDeliveryPoint] = useState('');

  // Vínculo a contrato da entrega
  const [productionId, setProductionId] = useState<string | null>(null);
  const [alreadyLinked, setAlreadyLinked] = useState(false);
  const [contractCandidates, setContractCandidates] = useState<ContractCandidate[]>([]);
  const [selectedContractProductId, setSelectedContractProductId] = useState('');
  const [checkingLink, setCheckingLink] = useState(false);

  useEffect(() => {
    const fetchData = async () => {
      if (!open || !route) return;
      
      setLoading(true);
      try {
        // Itens de estoque com saldo real, independentemente do status
        const { data: stockData } = await supabase
          .from('stock_items')
          .select('*')
          .in('status', ['available', 'reserved'])
          .gt('quantity', 0);

        const withBalance = (stockData || []).filter(
          (it: any) => (Number(it.quantity) || 0) - (Number(it.reserved_quantity) || 0) > 0
        );
        setStockItems(withBalance as StockItem[]);

        const { data: deliveryPointsData } = await supabase
          .from('delivery_points')
          .select('*')
          .eq('is_active', true)
          .order('name');

        setDeliveryPoints(deliveryPointsData || []);

        if (route.delivery_route_items && route.delivery_route_items.length > 0) {
          const itemsWithDetails = await Promise.all(
            route.delivery_route_items.map(async (item) => {
              const { data: stockDetail } = await supabase
                .from('stock_items')
                .select('*')
                .eq('id', item.stock_item_id)
                .single();

              return {
                ...item,
                stock_item: stockDetail || undefined
              };
            })
          );
          setRouteItems(itemsWithDetails as RouteItemWithStock[]);
        } else {
          setRouteItems([]);
        }
      } catch (error) {
        console.error('Error fetching data:', error);
        toast.error('Erro ao buscar dados');
      } finally {
        setLoading(false);
      }
    };

    fetchData();
  }, [open, route]);

  // Ao selecionar um item de estoque, oferecer vínculo com contrato ativo compatível.
  // Se a produção subjacente já estiver vinculada, não oferece (evita dupla contagem).
  useEffect(() => {
    const check = async () => {
      setProductionId(null);
      setAlreadyLinked(false);
      setContractCandidates([]);
      setSelectedContractProductId('');

      if (!selectedStockItem) return;
      const item = stockItems.find((s) => s.id === selectedStockItem);
      if (!item) return;

      setCheckingLink(true);
      try {
        const { productionId: prodId, alreadyLinked: linked } = await resolveStockProduction(
          item.route_production_id,
        );
        setProductionId(prodId);
        if (linked) {
          setAlreadyLinked(true);
          return;
        }

        const cands = await fetchContractCandidates(item.organization_id, item.product_type, item.unit);
        setContractCandidates(cands);
      } finally {
        setCheckingLink(false);
      }
    };
    check();
  }, [selectedStockItem, stockItems]);

  const handleAddItem = async () => {
    if (!selectedStockItem || !quantity || !deliveryPoint || !route) {
      toast.error('Preencha todos os campos');
      return;
    }

    const selectedItem = stockItems.find(item => item.id === selectedStockItem);
    const requestedQty = parseFloat(quantity);
    
    if (!selectedItem) return;

    const availableQty = selectedItem.quantity - selectedItem.reserved_quantity;
    if (requestedQty > availableQty) {
      toast.error(`Quantidade disponível: ${availableQty} ${selectedItem.unit}`);
      return;
    }

    try {
      await onAddItem(route.id, selectedStockItem, requestedQty, deliveryPoint);

      // Vincula a entrega ao contrato escolhido (origem produção ou estoque avulso)
      if (!alreadyLinked && selectedContractProductId) {
        const cand = contractCandidates.find((c) => c.id === selectedContractProductId);
        const linkQty = Math.min(requestedQty, cand?.available ?? requestedQty);
        const { error: linkErr } = await createDeliveryContractLink({
          organizationId: selectedItem.organization_id,
          contractProductId: selectedContractProductId,
          quantity: linkQty,
          stockItemId: selectedItem.id,
          deliveryRouteOutId: route.id,
          deliveredAt: route.route_date ?? null,
          productionId,
          sourceMemberName: selectedItem.member_name,
        });
        if (linkErr) {
          toast.error(`Item adicionado, mas falha ao vincular ao contrato: ${linkErr.message}`);
        } else {
          toast.success('Entrega vinculada ao contrato');
        }
      }

      setSelectedStockItem('');
      setQuantity('');
      setDeliveryPoint('');
      setSelectedContractProductId('');
    } catch (error) {
      console.error('Error adding item:', error);
    }
  };


  const handleRemoveItem = async (itemId: string, stockItemId: string, itemQuantity: number) => {
    try {
      await onRemoveItem(itemId, stockItemId, itemQuantity);
    } catch (error) {
      console.error('Error removing item:', error);
    }
  };

  if (!route) return null;

  const selectedItem = stockItems.find(item => item.id === selectedStockItem);
  const availableQuantity = selectedItem
    ? selectedItem.quantity - (selectedItem.reserved_quantity || 0)
    : 0;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-4xl max-h-[80vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Package className="h-5 w-5" />
            Gerenciar Produtos da Rota: {route.route_code}
          </DialogTitle>
        </DialogHeader>

        <div className="space-y-6">
          {/* Adicionar novo item */}
          <div className="border rounded-lg p-4 space-y-4">
            <h3 className="font-semibold">Adicionar Produto à Rota</h3>
            
            <div className="grid grid-cols-4 gap-4">
              <div className="space-y-2">
                <Label>Produto do Estoque</Label>
                <Select value={selectedStockItem} onValueChange={setSelectedStockItem}>
                  <SelectTrigger>
                    <SelectValue placeholder="Selecionar produto" />
                  </SelectTrigger>
                  <SelectContent>
                    {stockItems.map((item) => (
                      <SelectItem key={item.id} value={item.id}>
                        {item.product_type} - {item.member_name} 
                        ({(item.quantity - item.reserved_quantity)} {item.unit} disponível)
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-2">
                <Label>Quantidade</Label>
                <Input
                  type="number"
                  step="0.01"
                  min="0.01"
                  max={availableQuantity}
                  value={quantity}
                  onChange={(e) => setQuantity(e.target.value)}
                  placeholder="Quantidade"
                />
                {selectedStockItem && (
                  <p className="text-sm text-muted-foreground">
                    Disponível: {availableQuantity} {selectedItem?.unit}
                  </p>
                )}
              </div>

              <div className="space-y-2">
                <Label>Ponto de Entrega</Label>
                <Select value={deliveryPoint} onValueChange={setDeliveryPoint}>
                  <SelectTrigger className="w-full">
                    <SelectValue placeholder="Selecionar ponto" />
                  </SelectTrigger>
                  <SelectContent className="z-50 bg-background border">
                    {deliveryPoints.map((point) => (
                      <SelectItem key={point.id} value={point.name} className="cursor-pointer">
                        {point.name} - {point.city}/{point.state}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {deliveryPoints.length === 0 && (
                  <p className="text-sm text-muted-foreground">
                    Nenhum ponto de entrega cadastrado
                  </p>
                )}
              </div>

              <div className="flex items-end">
                <Button onClick={handleAddItem} className="w-full">
                  <Plus className="h-4 w-4 mr-2" />
                  Adicionar
                </Button>
              </div>
            </div>

            {/* Vínculo com contrato — para qualquer item de estoque ainda não vinculado */}
            {selectedStockItem && !checkingLink && !alreadyLinked && (
              contractCandidates.length > 0 ? (
                <div className="rounded-md border border-yellow-300 bg-yellow-50 p-3 space-y-2">
                  <div className="flex items-center gap-2 text-sm font-medium text-yellow-900">
                    <Link2 className="h-4 w-4" />
                    Vincular esta entrega a um contrato
                  </div>
                  <p className="text-xs text-yellow-900">
                    Selecione o contrato para que esta entrega seja contabilizada na execução do contrato.
                  </p>
                  <Select value={selectedContractProductId} onValueChange={setSelectedContractProductId}>
                    <SelectTrigger className="bg-background">
                      <SelectValue placeholder="Selecionar contrato (opcional)" />
                    </SelectTrigger>
                    <SelectContent>
                      {contractCandidates.map((c) => (
                        <SelectItem key={c.id} value={c.id}>
                          {c.contract_name} — disponível {c.available} {c.unit}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              ) : (
                <Alert variant="destructive" className="bg-yellow-50 border-yellow-300 text-yellow-900">
                  <AlertCircle className="h-4 w-4" />
                  <AlertDescription className="text-xs">
                    Nenhum contrato ativo compatível (produto + unidade) com saldo disponível. A entrega não será contabilizada na execução de contratos.
                  </AlertDescription>
                </Alert>
              )
            )}
            {selectedStockItem && alreadyLinked && (
              <p className="text-xs text-muted-foreground">
                Esta produção já está vinculada a um contrato.
              </p>
            )}

          </div>

          {/* Lista de itens da rota */}
          <div>
            <h3 className="font-semibold mb-4">Produtos da Rota</h3>
            
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Produto</TableHead>
                  <TableHead>Produtor</TableHead>
                  <TableHead>Quantidade</TableHead>
                  <TableHead>Ponto de Entrega</TableHead>
                  <TableHead>Qualidade</TableHead>
                  <TableHead>Ações</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {loading ? (
                  <TableRow>
                    <TableCell colSpan={6} className="text-center">
                      Carregando...
                    </TableCell>
                  </TableRow>
                ) : routeItems.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={6} className="text-center text-muted-foreground">
                      Nenhum item adicionado à rota
                    </TableCell>
                  </TableRow>
                ) : (
                  routeItems.map((item) => (
                    <TableRow key={item.id}>
                      <TableCell className="font-medium">
                        {item.stock_item?.product_type || 'N/A'}
                      </TableCell>
                      <TableCell>{item.stock_item?.member_name || 'N/A'}</TableCell>
                      <TableCell>
                        {item.quantity} {item.stock_item?.unit || 'kg'}
                      </TableCell>
                      <TableCell>{item.delivery_point}</TableCell>
                      <TableCell>
                        <Badge variant="outline">
                          {item.stock_item?.quality_grade || 'N/A'}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => handleRemoveItem(item.id, item.stock_item_id, item.quantity)}
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>
        </div>

        <div className="flex justify-end pt-4">
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Fechar
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
