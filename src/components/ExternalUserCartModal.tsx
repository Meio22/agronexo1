import React, { useState } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Trash2, Package, Truck, MapPin, Calendar } from 'lucide-react';
import { toast } from 'sonner';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useOrganizationId } from '@/hooks/useOrganizationId';
import { format } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';

interface CartItem {
  production_id: string;
  product_type: string;
  member_name: string;
  requested_quantity: number;
  unit: string;
  estimated_price?: number;
}

interface ExternalUserCartModalProps {
  isOpen: boolean;
  onClose: () => void;
  cart: CartItem[];
  onRemoveItem: (productionId: string) => void;
  onClearCart: () => void;
  contractId: string;
  contractName: string;
}

const ExternalUserCartModal = ({ 
  isOpen, 
  onClose, 
  cart, 
  onRemoveItem, 
  onClearCart,
  contractId,
  contractName
}: ExternalUserCartModalProps) => {
  const [selectedDeliveryPoint, setSelectedDeliveryPoint] = useState('');
  const [routeDate, setRouteDate] = useState('');
  const [notes, setNotes] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const queryClient = useQueryClient();
  const organizationId = useOrganizationId();

  // Buscar pontos de entrega do contrato
  const { data: deliveryPoints = [] } = useQuery({
    queryKey: ['delivery-points', contractId],
    enabled: !!contractId && isOpen,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('delivery_points')
        .select('*')
        .eq('contract_id', contractId)
        .eq('is_active', true);

      if (error) throw error;
      return data || [];
    }
  });

  const createDeliveryRouteMutation = useMutation({
    mutationFn: async (data: {
      cart: CartItem[];
      deliveryPointId: string;
      routeDate: string;
      notes: string;
    }) => {
      const deliveryPoint = deliveryPoints.find(dp => dp.id === data.deliveryPointId);
      const routeName = `Pedido ${contractName} - ${format(new Date(data.routeDate), 'dd/MM/yyyy', { locale: ptBR })}`;
      
      // Criar a rota de entrega
      const { data: route, error: routeError } = await supabase
        .from('delivery_routes')
        .insert({
          route_name: routeName,
          route_date: data.routeDate,
          status: 'planned',
          notes: `contract:${contractId}\nPonto de Entrega: ${deliveryPoint?.name || 'N/A'}\n${data.notes}`,
          organization_id: organizationId
        })
        .select()
        .single();

      if (routeError) throw routeError;

      // Criar route_productions para cada item do carrinho
      const routeProductions = data.cart.map((item, index) => ({
        route_id: route.id,
        production_id: item.production_id,
        delivery_order: index + 1,
        original_quantity: item.requested_quantity,
        organization_id: organizationId
      }));

      const { error: productionsError } = await supabase
        .from('route_productions')
        .insert(routeProductions);

      if (productionsError) throw productionsError;

      // Atualizar quantidades:
      // - Dar baixa na quantidade disponível em member_production
      // - Incrementar used_quantity no contract_products

      const normalizeType = (value: string) => value.trim().toUpperCase().replace(/\s+/g, ' ');

      // Carregar todos os contract_products do contrato uma única vez
      const { data: allContractProducts, error: cpError } = await supabase
        .from('contract_products')
        .select('id, used_quantity, quantity, product_type')
        .eq('contract_id', contractId);

      if (cpError) {
        console.error('Error fetching contract products:', cpError);
      }

      for (const item of data.cart) {
        // 1) Dar baixa no estoque/oferta do marketplace
        const { data: mpRow, error: mpError } = await supabase
          .from('member_production')
          .select('id, quantity')
          .eq('id', item.production_id)
          .single();

        if (mpError) {
          console.error('Error fetching member_production:', mpError);
        } else if (mpRow) {
          const newQty = Math.max(0, Number(mpRow.quantity) - Number(item.requested_quantity));
          const { error: mpUpdateError } = await supabase
            .from('member_production')
            .update({ quantity: newQty })
            .eq('id', item.production_id);

          if (mpUpdateError) {
            console.error('Error updating member_production quantity:', mpUpdateError);
          }
        }

        // 2) Incrementar used_quantity no contract_products (escolhe a linha com maior saldo)
        const normalizedItemType = normalizeType(item.product_type);
        const matches = (allContractProducts || []).filter(
          (cp) => normalizeType(cp.product_type) === normalizedItemType
        );

        if (matches.length === 0) {
          console.log(`No matching contract product found for: ${item.product_type}`);
          continue;
        }

        const bestMatch = matches
          .map((cp) => ({
            ...cp,
            remaining: Number(cp.quantity) - Number(cp.used_quantity || 0),
          }))
          .sort((a, b) => b.remaining - a.remaining)[0];

        const nextUsed = Number(bestMatch.used_quantity || 0) + Number(item.requested_quantity);

        const { error: updateError } = await supabase
          .from('contract_products')
          .update({ used_quantity: nextUsed })
          .eq('id', bestMatch.id);

        if (updateError) {
          console.error('Error updating used_quantity:', updateError);
        } else {
          console.log(
            `Updated contract product ${bestMatch.product_type}: ${bestMatch.used_quantity} -> ${nextUsed}`
          );

          // manter cache local coerente para itens seguintes
          if (allContractProducts) {
            const idx = allContractProducts.findIndex((cp) => cp.id === bestMatch.id);
            if (idx >= 0) allContractProducts[idx].used_quantity = nextUsed as any;
          }
        }
      }

      return route;
    },
    onSuccess: () => {
      toast.success('Pedido criado com sucesso! Uma rota de entrega foi gerada.');
      onClearCart();
      setSelectedDeliveryPoint('');
      setRouteDate('');
      setNotes('');
      onClose();
      queryClient.invalidateQueries({ queryKey: ['marketplace-offers'] });
      queryClient.invalidateQueries({ queryKey: ['delivery-routes'] });
      queryClient.invalidateQueries({ queryKey: ['contract-dashboard'] });
      queryClient.invalidateQueries({ queryKey: ['external-user-orders'] });
    },
    onError: (error) => {
      toast.error('Erro ao criar pedido: ' + error.message);
    }
  });

  const handleSubmit = async () => {
    if (!selectedDeliveryPoint) {
      toast.error('Selecione um ponto de entrega');
      return;
    }

    if (!routeDate) {
      toast.error('Selecione a data de entrega desejada');
      return;
    }

    if (cart.length === 0) {
      toast.error('Carrinho vazio');
      return;
    }

    setIsSubmitting(true);
    try {
      await createDeliveryRouteMutation.mutateAsync({
        cart,
        deliveryPointId: selectedDeliveryPoint,
        routeDate,
        notes
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const totalItems = cart.reduce((sum, item) => sum + item.requested_quantity, 0);

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="max-w-2xl max-h-[80vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Package className="h-5 w-5" />
            Finalizar Pedido ({cart.length} itens)
          </DialogTitle>
        </DialogHeader>

        <div className="space-y-4">
          {cart.length === 0 ? (
            <div className="text-center py-8">
              <Package className="h-12 w-12 text-muted-foreground mx-auto mb-4" />
              <h3 className="text-lg font-medium">Carrinho vazio</h3>
              <p className="text-muted-foreground">
                Adicione produtos do marketplace para criar um pedido.
              </p>
            </div>
          ) : (
            <>
              {/* Contract Info */}
              <div className="bg-muted/50 rounded-lg p-3">
                <p className="text-sm font-medium">Contrato: {contractName}</p>
              </div>

              {/* Cart Items */}
              <div className="space-y-2 max-h-48 overflow-y-auto">
                {cart.map((item) => (
                  <Card key={item.production_id}>
                    <CardContent className="p-3">
                      <div className="flex items-center justify-between">
                        <div className="flex-1">
                          <div className="flex items-center gap-2">
                            <h4 className="font-medium">{item.product_type}</h4>
                            <Badge variant="outline" className="text-xs">
                              {item.requested_quantity} {item.unit}
                            </Badge>
                          </div>
                          <p className="text-sm text-muted-foreground">
                            Produtor: {item.member_name}
                          </p>
                        </div>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => onRemoveItem(item.production_id)}
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </div>

              {/* Summary */}
              <div className="border-t pt-4">
                <div className="text-sm">
                  <span className="text-muted-foreground">Total de itens:</span>
                  <p className="font-medium">{totalItems}</p>
                </div>
              </div>

              {/* Delivery Configuration */}
              <div className="border-t pt-4 space-y-4">
                <h3 className="font-medium flex items-center gap-2">
                  <Truck className="h-4 w-4" />
                  Configurar Entrega
                </h3>
                
                <div className="space-y-4">
                  <div className="space-y-2">
                    <Label htmlFor="delivery-point" className="flex items-center gap-1">
                      <MapPin className="h-3 w-3" />
                      Ponto de Entrega
                    </Label>
                    {deliveryPoints.length === 0 ? (
                      <p className="text-sm text-muted-foreground p-3 bg-muted rounded-md">
                        Nenhum ponto de entrega cadastrado para este contrato.
                        Entre em contato com a cooperativa.
                      </p>
                    ) : (
                      <Select value={selectedDeliveryPoint} onValueChange={setSelectedDeliveryPoint}>
                        <SelectTrigger>
                          <SelectValue placeholder="Selecione o ponto de entrega" />
                        </SelectTrigger>
                        <SelectContent>
                          {deliveryPoints.map((point) => (
                            <SelectItem key={point.id} value={point.id}>
                              {point.name} - {point.address}, {point.city}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    )}
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="route-date" className="flex items-center gap-1">
                      <Calendar className="h-3 w-3" />
                      Data de Entrega Desejada
                    </Label>
                    <Input
                      id="route-date"
                      type="date"
                      value={routeDate}
                      onChange={(e) => setRouteDate(e.target.value)}
                      min={new Date().toISOString().split('T')[0]}
                    />
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="notes">Observações (opcional)</Label>
                    <Textarea
                      id="notes"
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                      placeholder="Instruções especiais para a entrega..."
                      rows={2}
                    />
                  </div>
                </div>

                <div className="flex gap-2 pt-2">
                  <Button
                    variant="outline"
                    onClick={onClearCart}
                    className="flex-1"
                  >
                    Limpar Carrinho
                  </Button>
                  <Button
                    onClick={handleSubmit}
                    disabled={isSubmitting || !selectedDeliveryPoint || !routeDate || deliveryPoints.length === 0}
                    className="flex-1"
                  >
                    {isSubmitting ? 'Criando Pedido...' : 'Confirmar Pedido'}
                  </Button>
                </div>
              </div>
            </>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
};

export default ExternalUserCartModal;
