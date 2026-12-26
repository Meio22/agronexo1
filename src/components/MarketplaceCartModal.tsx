import React, { useState } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Trash2, Package, AlertTriangle } from 'lucide-react';
import { toast } from 'sonner';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useOrganizationId } from '@/hooks/useOrganizationId';

interface CartItem {
  production_id: string;
  product_type: string;
  member_name: string;
  requested_quantity: number;
  unit: string;
  estimated_price?: number;
}

interface MarketplaceCartModalProps {
  isOpen: boolean;
  onClose: () => void;
  cart: CartItem[];
  onRemoveItem: (productionId: string) => void;
  onClearCart: () => void;
}

const MarketplaceCartModal = ({ 
  isOpen, 
  onClose, 
  cart, 
  onRemoveItem, 
  onClearCart 
}: MarketplaceCartModalProps) => {
  const [selectedEntity, setSelectedEntity] = useState('');
  const [contractType, setContractType] = useState('PAA');
  const [isGenerating, setIsGenerating] = useState(false);
  const queryClient = useQueryClient();
  const organizationId = useOrganizationId();

  const generateContractMutation = useMutation({
    mutationFn: async (data: {
      cart: CartItem[];
      entityId: string;
      contractType: string;
    }) => {
      // Create contract
      const { data: contract, error: contractError } = await supabase
        .from('contracts')
        .insert({
          name: `Contrato ${data.contractType} - ${new Date().toISOString().split('T')[0]}`,
          type: data.contractType,
          description: `Contrato gerado automaticamente via Marketplace B2G`,
          start_date: new Date().toISOString().split('T')[0],
          is_active: true,
          organization_id: organizationId
        })
        .select()
        .single();

      if (contractError) throw contractError;

      // Create contract products
      const contractProducts = data.cart.map(item => ({
        contract_id: contract.id,
        product_type: item.product_type,
        quantity: item.requested_quantity,
        unit: item.unit,
        value_per_unit: item.estimated_price || 0,
        organization_id: organizationId
      }));

      const { error: productsError } = await supabase
        .from('contract_products')
        .insert(contractProducts);

      if (productsError) throw productsError;

      // Update production status to accepted
      const productionIds = data.cart.map(item => item.production_id);
      const { error: updateError } = await supabase
        .from('member_production')
        .update({ status: 'accepted' })
        .in('id', productionIds);

      if (updateError) throw updateError;

      // Create marketplace contract record
      const { error: marketplaceError } = await supabase
        .from('marketplace_contracts')
        .insert({
          contract_id: contract.id,
          government_entity_id: data.entityId,
          total_amount: contractProducts.reduce((sum, cp) => sum + cp.value_per_unit * cp.quantity, 0),
          program_type: data.contractType
        });

      if (marketplaceError) throw marketplaceError;

      return contract;
    },
    onSuccess: (contract) => {
      toast.success('Contrato gerado com sucesso!');
      onClearCart();
      onClose();
      queryClient.invalidateQueries({ queryKey: ['marketplace-offers'] });
      queryClient.invalidateQueries({ queryKey: ['contracts'] });
    },
    onError: (error) => {
      toast.error('Erro ao gerar contrato: ' + error.message);
    }
  });

  const handleGenerateContract = async () => {
    if (!selectedEntity) {
      toast.error('Selecione uma entidade governamental');
      return;
    }

    if (cart.length === 0) {
      toast.error('Carrinho vazio');
      return;
    }

    setIsGenerating(true);
    try {
      await generateContractMutation.mutateAsync({
        cart,
        entityId: selectedEntity,
        contractType
      });
    } finally {
      setIsGenerating(false);
    }
  };

  const totalItems = cart.reduce((sum, item) => sum + item.requested_quantity, 0);
  const estimatedTotal = cart.reduce((sum, item) => 
    sum + (item.estimated_price || 0) * item.requested_quantity, 0
  );

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="max-w-2xl max-h-[80vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Package className="h-5 w-5" />
            Carrinho de Compras ({cart.length} itens)
          </DialogTitle>
        </DialogHeader>

        <div className="space-y-4">
          {cart.length === 0 ? (
            <div className="text-center py-8">
              <Package className="h-12 w-12 text-muted-foreground mx-auto mb-4" />
              <h3 className="text-lg font-medium">Carrinho vazio</h3>
              <p className="text-muted-foreground">
                Adicione produtos do marketplace para gerar um contrato.
              </p>
            </div>
          ) : (
            <>
              {/* Cart Items */}
              <div className="space-y-2 max-h-60 overflow-y-auto">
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
                          {item.estimated_price && (
                            <p className="text-sm font-medium">
                              R$ {(item.estimated_price * item.requested_quantity).toFixed(2)}
                            </p>
                          )}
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
                <div className="grid grid-cols-2 gap-4 text-sm">
                  <div>
                    <span className="text-muted-foreground">Total de itens:</span>
                    <p className="font-medium">{totalItems}</p>
                  </div>
                  <div>
                    <span className="text-muted-foreground">Valor estimado:</span>
                    <p className="font-medium">
                      {estimatedTotal > 0 ? `R$ ${estimatedTotal.toFixed(2)}` : 'A calcular'}
                    </p>
                  </div>
                </div>
              </div>

              {/* Contract Generation */}
              <div className="border-t pt-4 space-y-4">
                <h3 className="font-medium">Gerar Contrato</h3>
                
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <Label htmlFor="entity">Entidade Governamental</Label>
                    <select
                      id="entity"
                      className="w-full border rounded-md p-2"
                      value={selectedEntity}
                      onChange={(e) => setSelectedEntity(e.target.value)}
                    >
                      <option value="">Selecione uma entidade</option>
                      <option value="temp-municipal">Prefeitura Municipal</option>
                      <option value="temp-state">Secretaria Estadual</option>
                      <option value="temp-federal">Órgão Federal</option>
                    </select>
                  </div>
                  
                  <div>
                    <Label htmlFor="contract-type">Tipo de Programa</Label>
                    <select
                      id="contract-type"
                      className="w-full border rounded-md p-2"
                      value={contractType}
                      onChange={(e) => setContractType(e.target.value)}
                    >
                      <option value="PAA">PAA - Programa de Aquisição de Alimentos</option>
                      <option value="PNAE">PNAE - Programa Nacional de Alimentação Escolar</option>
                    </select>
                  </div>
                </div>

                <div className="flex items-start gap-2 p-3 bg-yellow-50 border border-yellow-200 rounded-md">
                  <AlertTriangle className="h-4 w-4 text-yellow-600 mt-0.5" />
                  <div className="text-sm">
                    <p className="font-medium text-yellow-800">Atenção</p>
                    <p className="text-yellow-700">
                      Ao gerar o contrato, os produtos selecionados serão marcados como aceitos
                      e não estarão mais disponíveis no marketplace.
                    </p>
                  </div>
                </div>

                <div className="flex gap-2">
                  <Button
                    variant="outline"
                    onClick={onClearCart}
                    className="flex-1"
                  >
                    Limpar Carrinho
                  </Button>
                  <Button
                    onClick={handleGenerateContract}
                    disabled={isGenerating || !selectedEntity}
                    className="flex-1"
                  >
                    {isGenerating ? 'Gerando...' : 'Gerar Contrato'}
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

export default MarketplaceCartModal;