import React, { useState, useEffect } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { CheckCircle, Package } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';
import { useOrganizationId } from '@/hooks/useOrganizationId';
import { format } from 'date-fns';
import { ptBR } from 'date-fns/locale';

interface CompletedRouteProduct {
  route_id: string;
  route_name: string;
  route_date: string;
  route_production_id: string;
  validation_status: string;
  validated_quantity: number;
  original_quantity: number;
  product_type: string;
  unit: string;
  quality_grade: string;
  member_name: string;
  already_in_stock: boolean;
  contract_price?: number;
}

interface TransferToStockModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onTransferComplete: () => void;
}

export function TransferToStockModal({ open, onOpenChange, onTransferComplete }: TransferToStockModalProps) {
  const [completedProducts, setCompletedProducts] = useState<CompletedRouteProduct[]>([]);
  const [loading, setLoading] = useState(false);
  const [transferring, setTransferring] = useState(false);
  const [selectedProducts, setSelectedProducts] = useState<string[]>([]);
  const organizationId = useOrganizationId();

  useEffect(() => {
    if (open) {
      fetchCompletedRouteProducts();
    }
  }, [open]);

  const fetchCompletedRouteProducts = async () => {
    setLoading(true);
    try {
      // Buscar produtos validados de rotas concluídas com preços dos contratos
      const { data: routeData, error: routeError } = await supabase
        .from('delivery_routes')
        .select(`
          id,
          route_name,
          route_date,
          status,
          route_productions!inner (
            id,
            validation_status,
            validated_quantity,
            original_quantity,
            production_id,
            member_production!inner (
              id,
              product_type,
              unit,
              quality_grade,
              member_id,
              members!inner (
                id,
                name
              ),
              production_contract_links (
                id,
                linked_quantity,
                contract_products!inner (
                  id,
                  value_per_unit,
                  product_type
                )
              )
            )
          )
        `)
        .eq('status', 'completed');

      if (routeError) throw routeError;

      // Buscar produtos já no estoque
      const { data: stockData, error: stockError } = await supabase
        .from('stock_items')
        .select('route_production_id');

      if (stockError) throw stockError;

      const stockProductionIds = new Set(stockData?.map(item => item.route_production_id) || []);

      // Processar dados
      const products: CompletedRouteProduct[] = [];
      
      routeData?.forEach(route => {
        route.route_productions?.forEach(rp => {
          const mp = rp.member_production;
          if (mp && mp.members) {
            // Buscar preço do contrato se disponível
            let contractPrice = 0;
            const contractLink = mp.production_contract_links?.[0];
            if (contractLink && contractLink.contract_products) {
              contractPrice = contractLink.contract_products.value_per_unit || 0;
            }

            products.push({
              route_id: route.id,
              route_name: route.route_name,
              route_date: route.route_date,
              route_production_id: rp.id,
              validation_status: rp.validation_status,
              validated_quantity: rp.validated_quantity || rp.original_quantity,
              original_quantity: rp.original_quantity,
              product_type: mp.product_type,
              unit: mp.unit,
              quality_grade: mp.quality_grade,
              member_name: mp.members.name,
              already_in_stock: stockProductionIds.has(rp.id),
              contract_price: contractPrice
            });
          }
        });
      });

      setCompletedProducts(products);
      
      // Selecionar automaticamente produtos que ainda não estão no estoque
      const notInStock = products
        .filter(p => !p.already_in_stock)
        .map(p => p.route_production_id);
      setSelectedProducts(notInStock);

    } catch (error) {
      console.error('Error fetching completed route products:', error);
      toast.error('Erro ao buscar produtos das rotas concluídas');
    } finally {
      setLoading(false);
    }
  };

  const transferSelectedToStock = async () => {
    if (selectedProducts.length === 0) {
      toast.warning('Selecione pelo menos um produto para transferir');
      return;
    }

    setTransferring(true);
    try {
      const productsToTransfer = completedProducts.filter(p => 
        selectedProducts.includes(p.route_production_id) && !p.already_in_stock
      );

      const stockItems = productsToTransfer.map(product => ({
        route_production_id: product.route_production_id,
        product_type: product.product_type,
        quantity: product.validated_quantity,
        unit: product.unit,
        collection_date: product.route_date,
        member_name: product.member_name,
        quality_grade: product.quality_grade,
        value_per_unit: product.contract_price || 0,
        total_value: (product.contract_price || 0) * product.validated_quantity,
        sale_price: product.contract_price || 0,
        status: 'available',
        reserved_quantity: 0,
        organization_id: organizationId
      }));

      const { error } = await supabase
        .from('stock_items')
        .insert(stockItems);

      if (error) throw error;

      toast.success(`${productsToTransfer.length} produtos transferidos para o estoque com sucesso!`);
      onTransferComplete();
      onOpenChange(false);

    } catch (error) {
      console.error('Error transferring to stock:', error);
      toast.error('Erro ao transferir produtos para o estoque');
    } finally {
      setTransferring(false);
    }
  };

  const toggleProductSelection = (productionId: string) => {
    setSelectedProducts(prev =>
      prev.includes(productionId)
        ? prev.filter(id => id !== productionId)
        : [...prev, productionId]
    );
  };

  const selectAll = () => {
    const availableProducts = completedProducts
      .filter(p => !p.already_in_stock)
      .map(p => p.route_production_id);
    setSelectedProducts(availableProducts);
  };

  const selectNone = () => {
    setSelectedProducts([]);
  };

  const availableForTransfer = completedProducts.filter(p => !p.already_in_stock);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-4xl max-h-[80vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Package className="h-5 w-5" />
            Transferir Produtos das Rotas Concluídas para Estoque
          </DialogTitle>
        </DialogHeader>

        {loading ? (
          <div className="text-center py-8">Carregando produtos...</div>
        ) : completedProducts.length === 0 ? (
          <div className="text-center py-8 text-muted-foreground">
            Nenhum produto validado encontrado em rotas concluídas
          </div>
        ) : (
          <div className="space-y-4">
            <div className="flex justify-between items-center">
              <div className="text-sm text-muted-foreground">
                {completedProducts.length} produtos encontrados, {availableForTransfer.length} disponíveis para transferência
              </div>
              <div className="space-x-2">
                <Button variant="outline" size="sm" onClick={selectAll}>
                  Selecionar Disponíveis
                </Button>
                <Button variant="outline" size="sm" onClick={selectNone}>
                  Limpar Seleção
                </Button>
              </div>
            </div>

            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-12">Sel.</TableHead>
                  <TableHead>Rota</TableHead>
                  <TableHead>Produto</TableHead>
                  <TableHead>Produtor</TableHead>
                  <TableHead>Quantidade</TableHead>
                  <TableHead>Preço Contrato</TableHead>
                  <TableHead>Data</TableHead>
                  <TableHead>Status</TableHead>
                </TableRow>
              </TableHeader>
                <TableBody>
                {completedProducts.map((product) => (
                  <TableRow key={product.route_production_id}>
                    <TableCell>
                      <input
                        type="checkbox"
                        checked={selectedProducts.includes(product.route_production_id)}
                        onChange={() => toggleProductSelection(product.route_production_id)}
                        disabled={product.already_in_stock}
                        className="h-4 w-4"
                      />
                    </TableCell>
                    <TableCell>
                      <div>
                        <div className="font-medium">{product.route_name}</div>
                        <div className="text-sm text-muted-foreground">
                          {format(new Date(product.route_date), 'dd/MM/yyyy', { locale: ptBR })}
                        </div>
                      </div>
                    </TableCell>
                    <TableCell>
                      <div>
                        <div className="font-medium">{product.product_type}</div>
                        <div className="text-sm text-muted-foreground">
                          Qualidade: {product.quality_grade}
                        </div>
                      </div>
                    </TableCell>
                    <TableCell>{product.member_name}</TableCell>
                    <TableCell>
                      {product.validated_quantity} {product.unit}
                    </TableCell>
                    <TableCell>
                      <div className="font-medium">
                        {product.contract_price ? 
                          `R$ ${product.contract_price.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}` : 
                          'Não definido'
                        }
                      </div>
                    </TableCell>
                    <TableCell>
                      {format(new Date(product.route_date), 'dd/MM/yyyy', { locale: ptBR })}
                    </TableCell>
                    <TableCell>
                      {product.already_in_stock ? (
                        <Badge variant="secondary">
                          <CheckCircle className="h-3 w-3 mr-1" />
                          No Estoque
                        </Badge>
                      ) : (
                        <Badge variant="default">Disponível</Badge>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>

            <div className="flex justify-end space-x-2 pt-4">
              <Button variant="outline" onClick={() => onOpenChange(false)}>
                Cancelar
              </Button>
              <Button 
                onClick={transferSelectedToStock}
                disabled={transferring || selectedProducts.length === 0}
              >
                {transferring ? 'Transferindo...' : `Transferir ${selectedProducts.length} Produtos`}
              </Button>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}