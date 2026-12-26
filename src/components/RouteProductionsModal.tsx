import React, { useState, useEffect } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Trash2, Plus, Package, CheckCircle2, AlertTriangle } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { supabase } from '@/integrations/supabase/client';
import { formatDateBR, getCurrentDateBR } from '@/utils/dateUtils';
import { useOrganizationId } from '@/hooks/useOrganizationId';

interface RouteProductionsModalProps {
  isOpen: boolean;
  onClose: () => void;
  routeId: string;
  routeName: string;
}

interface Production {
  id: string;
  member_id: string;
  product_type: string;
  quantity: number;
  unit: string;
  production_date: string;
  status: string;
  member: {
    name: string;
  };
}

interface RouteProduction {
  id: string;
  route_id: string;
  production_id: string;
  delivery_order: number;
  validated_quantity?: number;
  original_quantity?: number;
  validation_status: 'pending' | 'validated' | 'discrepancy';
  validated_at?: string;
  validated_by?: string;
  validation_notes?: string;
  production: Production;
}

const RouteProductionsModal = ({ isOpen, onClose, routeId, routeName }: RouteProductionsModalProps) => {
  const [routeProductions, setRouteProductions] = useState<RouteProduction[]>([]);
  const [availableProductions, setAvailableProductions] = useState<Production[]>([]);
  const [selectedProductionId, setSelectedProductionId] = useState('');
  const [deliveryOrder, setDeliveryOrder] = useState(1);
  const [loading, setLoading] = useState(false);
  const [validationModal, setValidationModal] = useState<{ open: boolean; routeProduction?: RouteProduction }>({ open: false });
  const [validatedQuantity, setValidatedQuantity] = useState<number>(0);
  const [validationNotes, setValidationNotes] = useState('');
  const { toast } = useToast();
  const organizationId = useOrganizationId();

  const fetchRouteProductions = async () => {
    if (!routeId) return;

    try {
      const { data, error } = await supabase
        .from('route_productions')
        .select(`
          *,
          production:member_production(
            *,
            member:members(name)
          )
        `)
        .eq('route_id', routeId)
        .order('delivery_order');

      if (error) throw error;

      const formatted = data?.map(rp => ({
        ...rp,
        validation_status: (rp.validation_status as 'pending' | 'validated' | 'discrepancy') || 'pending',
        production: {
          ...rp.production,
          member: rp.production.member
        }
      })) || [];

      setRouteProductions(formatted);
    } catch (error) {
      console.error('Error fetching route productions:', error);
      toast({
        title: "Erro",
        description: "Erro ao carregar produções da rota.",
        variant: "destructive",
      });
    }
  };

  const fetchAvailableProductions = async () => {
    try {
      const { data, error } = await supabase
        .from('member_production')
        .select(`
          *,
          member:members(name)
        `)
        .eq('status', 'accepted')
        .not('id', 'in', `(${routeProductions.map(rp => rp.production_id).join(',')})`)
        .order('production_date', { ascending: false });

      if (error) throw error;

      const formatted = data?.map(p => ({
        ...p,
        member: p.member
      })) || [];

      setAvailableProductions(formatted);
    } catch (error) {
      console.error('Error fetching available productions:', error);
    }
  };

  useEffect(() => {
    if (isOpen && routeId) {
      fetchRouteProductions();
    }
  }, [isOpen, routeId]);

  useEffect(() => {
    if (routeProductions.length >= 0) {
      fetchAvailableProductions();
    }
  }, [routeProductions]);

  const handleAddProduction = async () => {
    if (!selectedProductionId) {
      toast({
        title: "Erro",
        description: "Selecione uma produção.",
        variant: "destructive",
      });
      return;
    }

    const selectedProduction = availableProductions.find(p => p.id === selectedProductionId);
    if (!selectedProduction) return;

    setLoading(true);
    try {
      const { error } = await supabase
        .from('route_productions')
        .insert({
          route_id: routeId,
          production_id: selectedProductionId,
          delivery_order: deliveryOrder,
          original_quantity: selectedProduction.quantity,
          validation_status: 'pending',
          organization_id: organizationId
        });

      if (error) throw error;

      toast({
        title: "Sucesso",
        description: "Produção vinculada à rota com sucesso.",
      });

      setSelectedProductionId('');
      setDeliveryOrder(routeProductions.length + 2);
      fetchRouteProductions();
    } catch (error) {
      console.error('Error adding production to route:', error);
      toast({
        title: "Erro",
        description: "Erro ao vincular produção à rota.",
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  };

  const handleRemoveProduction = async (routeProductionId: string) => {
    if (!confirm('Tem certeza que deseja remover esta produção da rota?')) return;

    try {
      const { error } = await supabase
        .from('route_productions')
        .delete()
        .eq('id', routeProductionId);

      if (error) throw error;

      toast({
        title: "Sucesso",
        description: "Produção removida da rota com sucesso.",
      });

      fetchRouteProductions();
    } catch (error) {
      console.error('Error removing production from route:', error);
      toast({
        title: "Erro",
        description: "Erro ao remover produção da rota.",
        variant: "destructive",
      });
    }
  };

  const handleValidateQuantity = (routeProduction: RouteProduction) => {
    setValidationModal({ open: true, routeProduction });
    setValidatedQuantity(routeProduction.validated_quantity || routeProduction.original_quantity || routeProduction.production.quantity);
    setValidationNotes(routeProduction.validation_notes || '');
  };

  const handleSaveValidation = async () => {
    const { routeProduction } = validationModal;
    if (!routeProduction) return;

    try {
      const originalQty = routeProduction.original_quantity || routeProduction.production.quantity;
      const status = Math.abs(validatedQuantity - originalQty) > 0.01 ? 'discrepancy' : 'validated';

      const { error } = await supabase
        .from('route_productions')
        .update({
          validated_quantity: validatedQuantity,
          validation_status: status,
          validated_at: getCurrentDateBR().toISOString(),
          validation_notes: validationNotes
        })
        .eq('id', routeProduction.id);

      if (error) throw error;

      toast({
        title: "Sucesso",
        description: "Quantidade validada com sucesso.",
      });

      setValidationModal({ open: false });
      fetchRouteProductions();
    } catch (error) {
      console.error('Error validating quantity:', error);
      toast({
        title: "Erro",
        description: "Erro ao validar quantidade.",
        variant: "destructive",
      });
    }
  };

  const getStatusBadge = (status: string) => {
    const statusMap = {
      'pending': { label: 'Pendente', variant: 'secondary' as const },
      'accepted': { label: 'Aceita', variant: 'default' as const },
      'collected': { label: 'Coletada', variant: 'default' as const },
      'delivered': { label: 'Entregue', variant: 'default' as const }
    };

    const statusInfo = statusMap[status as keyof typeof statusMap] || { label: status, variant: 'secondary' as const };
    return <Badge variant={statusInfo.variant}>{statusInfo.label}</Badge>;
  };

  const getValidationStatusBadge = (status: string) => {
    const statusMap = {
      'pending': { label: 'Pendente Validação', variant: 'secondary' as const, color: 'text-yellow-600' },
      'validated': { label: 'Validado', variant: 'default' as const, color: 'text-green-600' },
      'discrepancy': { label: 'Discrepância', variant: 'destructive' as const, color: 'text-red-600' }
    };

    const statusInfo = statusMap[status as keyof typeof statusMap] || { label: status, variant: 'secondary' as const, color: 'text-gray-600' };
    return <Badge variant={statusInfo.variant} className={statusInfo.color}>{statusInfo.label}</Badge>;
  };

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Gerenciar Produções - {routeName}</DialogTitle>
        </DialogHeader>

        <div className="space-y-6">
          {/* Adicionar nova produção */}
          <Card>
            <CardContent className="pt-6">
              <div className="flex gap-4 items-end">
                <div className="flex-1">
                  <Label htmlFor="production">Produção</Label>
                  <Select value={selectedProductionId} onValueChange={setSelectedProductionId}>
                    <SelectTrigger>
                      <SelectValue placeholder="Selecione uma produção" />
                    </SelectTrigger>
                    <SelectContent>
                      {availableProductions.map((production) => (
                        <SelectItem key={production.id} value={production.id}>
                          {production.member.name} - {production.product_type} ({production.quantity} {production.unit})
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="w-32">
                  <Label htmlFor="order">Ordem</Label>
                  <Input
                    id="order"
                    type="number"
                    value={deliveryOrder}
                    onChange={(e) => setDeliveryOrder(Number(e.target.value))}
                    min={1}
                  />
                </div>
                <Button onClick={handleAddProduction} disabled={loading}>
                  <Plus className="h-4 w-4 mr-2" />
                  Adicionar
                </Button>
              </div>
            </CardContent>
          </Card>

          {/* Lista de produções vinculadas */}
          <div className="space-y-4">
            <h3 className="text-lg font-semibold">Produções Vinculadas ({routeProductions.length})</h3>
            
            {routeProductions.length === 0 ? (
              <Card>
                <CardContent className="py-8 text-center text-muted-foreground">
                  <Package className="h-12 w-12 mx-auto mb-4 opacity-50" />
                  <p>Nenhuma produção vinculada a esta rota.</p>
                </CardContent>
              </Card>
            ) : (
              <div className="grid gap-4">
                {routeProductions.map((rp) => (
                  <Card key={rp.id}>
                    <CardContent className="pt-4">
                      <div className="flex justify-between items-start">
                        <div className="flex-1">
                          <div className="flex items-center gap-2 mb-2">
                            <span className="font-medium">{rp.production.member.name}</span>
                            {getStatusBadge(rp.production.status)}
                            {getValidationStatusBadge(rp.validation_status)}
                            <Badge variant="outline">Ordem: {rp.delivery_order}</Badge>
                          </div>
                          <div className="text-sm text-muted-foreground mb-3">
                            <p><strong>Produto:</strong> {rp.production.product_type}</p>
                            <p><strong>Quantidade Original:</strong> {rp.original_quantity || rp.production.quantity} {rp.production.unit}</p>
                            {rp.validated_quantity && (
                              <p><strong>Quantidade Validada:</strong> {rp.validated_quantity} {rp.production.unit}</p>
                            )}
                            <p><strong>Data de Produção:</strong> {formatDateBR(rp.production.production_date)}</p>
                            {rp.validation_notes && (
                              <p><strong>Observações:</strong> {rp.validation_notes}</p>
                            )}
                          </div>
                          
                          {/* Botão de validação de quantidade */}
                          <div className="flex gap-2">
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => handleValidateQuantity(rp)}
                              className="flex items-center gap-2"
                            >
                              {rp.validation_status === 'validated' ? (
                                <CheckCircle2 className="h-4 w-4 text-green-600" />
                              ) : rp.validation_status === 'discrepancy' ? (
                                <AlertTriangle className="h-4 w-4 text-yellow-600" />
                              ) : (
                                <CheckCircle2 className="h-4 w-4" />
                              )}
                              {rp.validation_status === 'pending' ? 'Validar Quantidade' : 'Revisar Validação'}
                            </Button>
                          </div>
                        </div>
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() => handleRemoveProduction(rp.id)}
                          className="text-destructive hover:text-destructive"
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </div>
            )}
          </div>
        </div>
      </DialogContent>

      {/* Modal de Validação de Quantidade */}
      <Dialog open={validationModal.open} onOpenChange={(open) => setValidationModal({ open })}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Validar Quantidade</DialogTitle>
          </DialogHeader>
          
          {validationModal.routeProduction && (
            <div className="space-y-4">
              <div className="text-sm">
                <p><strong>Produtor:</strong> {validationModal.routeProduction.production.member.name}</p>
                <p><strong>Produto:</strong> {validationModal.routeProduction.production.product_type}</p>
                <p><strong>Quantidade Original:</strong> {validationModal.routeProduction.original_quantity || validationModal.routeProduction.production.quantity} {validationModal.routeProduction.production.unit}</p>
              </div>

              <div>
                <Label htmlFor="validated-quantity">Quantidade Validada ({validationModal.routeProduction.production.unit})</Label>
                <Input
                  id="validated-quantity"
                  type="number"
                  step="0.01"
                  value={validatedQuantity}
                  onChange={(e) => setValidatedQuantity(Number(e.target.value))}
                  className="mt-1"
                />
              </div>

              <div>
                <Label htmlFor="validation-notes">Observações</Label>
                <Textarea
                  id="validation-notes"
                  placeholder="Adicione observações sobre a validação (opcional)"
                  value={validationNotes}
                  onChange={(e) => setValidationNotes(e.target.value)}
                  className="mt-1"
                />
              </div>

              <div className="flex justify-end gap-2">
                <Button variant="outline" onClick={() => setValidationModal({ open: false })}>
                  Cancelar
                </Button>
                <Button onClick={handleSaveValidation}>
                  Confirmar Validação
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </Dialog>
  );
};

export default RouteProductionsModal;