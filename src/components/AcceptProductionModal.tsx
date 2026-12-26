
import React, { useState, useEffect } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Calculator, AlertCircle } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { Contract, ContractProduct } from '@/types';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { productKey, formatProductLabel } from '@/utils/productKey';

interface AcceptProductionModalProps {
  isOpen: boolean;
  onClose: () => void;
  onAccept: (contractData: any) => void;
  production: any;
  isLoading: boolean;
}

interface ContractProductWithAvailable extends ContractProduct {
  available_quantity: number;
}

interface Product {
  id: string;
  name: string;
  category?: string;
  unit: string;
  description?: string;
  is_active: boolean;
}

const AcceptProductionModal = ({ isOpen, onClose, onAccept, production, isLoading }: AcceptProductionModalProps) => {
  const [contracts, setContracts] = useState<Contract[]>([]);
  const [contractProducts, setContractProducts] = useState<ContractProductWithAvailable[]>([]);
  const [selectedContractProduct, setSelectedContractProduct] = useState<ContractProductWithAvailable | null>(null);
  const [registeredProducts, setRegisteredProducts] = useState<Product[]>([]);
  const [otherUnitContracts, setOtherUnitContracts] = useState<string[]>([]);
  const [formData, setFormData] = useState({
    contract_id: '',
    contract_product_id: '',
    expected_pickup_date: '',
    linked_quantity: '',
    message_to_producer: `Olá! Sua produção de ${production?.product_type || ''} foi aceita. Aguarde mais informações sobre a coleta.`
  });

  useEffect(() => {
    if (isOpen) {
      fetchRegisteredProducts();
      if (production?.product_type) {
        fetchRelevantContracts();
      }
    }
  }, [isOpen, production]);

  useEffect(() => {
    if (formData.contract_id) {
      fetchContractProducts();
    } else {
      setContractProducts([]);
      setSelectedContractProduct(null);
    }
  }, [formData.contract_id]);

  const fetchRegisteredProducts = async () => {
    try {
      const { data, error } = await supabase
        .from('products')
        .select('*')
        .eq('is_active', true)
        .order('name', { ascending: true });

      if (error) throw error;
      setRegisteredProducts(data || []);
    } catch (error) {
      console.error('Erro ao carregar produtos cadastrados:', error);
    }
  };

  // Identidade do produto = nome + unidade (kg e un são produtos distintos)
  const productIdentity = productKey(production?.product_type, production?.unit);
  const nameOnly = (s?: string | null) =>
    (s || '').trim().replace(/\s+/g, ' ').toUpperCase();

  const fetchRelevantContracts = async () => {
    try {
      if (!production?.product_type) return;

      // Busca todos contratos ativos e seus produtos; filtra por nome + unidade no cliente
      // (tolera diferenças de caixa/espaços entre o cadastro da produção e o contrato).
      const { data, error } = await supabase
        .from('contracts')
        .select(`
          *,
          contract_products!inner(
            id,
            product_type,
            unit,
            quantity,
            used_quantity
          )
        `)
        .eq('is_active', true)
        .order('name', { ascending: true });

      if (error) throw error;

      const contractsWithAvailability = (data || [])
        .map((contract: any) => ({
          ...contract,
          contract_products: contract.contract_products.filter(
            (cp: any) => productKey(cp.product_type, cp.unit) === productIdentity
          ),
        }))
        .filter((contract: any) =>
          contract.contract_products.some(
            (cp: any) => cp.quantity - (cp.used_quantity || 0) > 0
          )
        );

      // Detecta saldo existente apenas em OUTRA unidade (ex.: contrato em kg, produção em un)
      const otherUnits = new Set<string>();
      (data || []).forEach((contract: any) => {
        contract.contract_products.forEach((cp: any) => {
          if (
            nameOnly(cp.product_type) === nameOnly(production?.product_type) &&
            productKey(cp.product_type, cp.unit) !== productIdentity &&
            cp.quantity - (cp.used_quantity || 0) > 0
          ) {
            otherUnits.add((cp.unit || '').toUpperCase());
          }
        });
      });
      setOtherUnitContracts(
        contractsWithAvailability.length === 0 ? Array.from(otherUnits) : []
      );

      setContracts(contractsWithAvailability);
    } catch (error) {
      console.error('Erro ao carregar contratos:', error);
    }
  };

  const fetchContractProducts = async () => {
    try {
      if (!production?.product_type) return;

      const { data, error } = await supabase
        .from('contract_products')
        .select('*')
        .eq('contract_id', formData.contract_id);

      if (error) throw error;

      const productsWithAvailable = (data || [])
        .filter((cp: any) => productKey(cp.product_type, cp.unit) === productIdentity)
        .map((cp: any) => ({
          ...cp,
          available_quantity: cp.quantity - (cp.used_quantity || 0),
        }))
        .filter((cp: any) => cp.available_quantity > 0);

      setContractProducts(productsWithAvailable);
    } catch (error) {
      console.error('Erro ao carregar produtos do contrato:', error);
    }
  };

  const handleContractProductChange = (productId: string) => {
    const product = contractProducts.find(p => p.id === productId);
    setSelectedContractProduct(product || null);
    setFormData(prev => ({ 
      ...prev, 
      contract_product_id: productId,
      linked_quantity: ''
    }));
  };

  const isContractSelected = !!formData.contract_product_id && !!selectedContractProduct;
  const hasContractCandidates = contracts.length > 0;
  const contractRequired = hasContractCandidates; // obrigatório quando há contrato ativo compatível

  const canAccept = () => {
    if (!formData.linked_quantity || !formData.expected_pickup_date) return false;
    const requestedQuantity = parseFloat(formData.linked_quantity);
    if (requestedQuantity <= 0 || requestedQuantity > (production?.quantity || 0)) return false;

    // Se há contratos disponíveis, obriga vinculação (evita produções órfãs)
    if (contractRequired && !isContractSelected) return false;

    // Se contrato selecionado, validar também contra disponibilidade do contrato
    if (isContractSelected && selectedContractProduct) {
      if (requestedQuantity > selectedContractProduct.available_quantity) return false;
    }

    return true;
  };

  const getQuantityError = () => {
    if (!formData.linked_quantity || !production?.quantity) return null;
    const requestedQuantity = parseFloat(formData.linked_quantity);
    
    if (requestedQuantity > production.quantity) {
      return `Quantidade solicitada (${requestedQuantity}) excede a produção disponível (${production.quantity})`;
    }
    
    if (isContractSelected && selectedContractProduct && requestedQuantity > selectedContractProduct.available_quantity) {
      return `Quantidade solicitada (${requestedQuantity}) excede a disponibilidade do contrato (${selectedContractProduct.available_quantity})`;
    }
    
    return null;
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canAccept()) return;
    
    onAccept({
      ...formData,
      production_id: production?.id,
      linked_quantity: parseFloat(formData.linked_quantity)
    });
  };

  const handleChange = (field: string, value: string) => {
    setFormData(prev => ({ ...prev, [field]: value }));
  };

  if (!production) {
    return null;
  }

  const quantityError = getQuantityError();

  const matchingRegisteredProduct = registeredProducts.find(
    product => productKey(product.name, product.unit) === productKey(production?.product_type, production?.unit)
  );

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Aceitar Produção</DialogTitle>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Informações da Produção */}
          <Card className="border-blue-200">
            <CardHeader className="pb-3">
              <CardTitle className="text-base">Informações da Produção</CardTitle>
            </CardHeader>
            <CardContent className="grid grid-cols-2 gap-4 text-sm">
              <div>
                <span className="font-medium">Produto:</span>{' '}
                {production?.product_type
                  ? formatProductLabel(production.product_type, production.unit)
                  : 'N/A'}
                {matchingRegisteredProduct && (
                  <span className="text-green-600 ml-2">(Cadastrado)</span>
                )}
              </div>
              <div>
                <span className="font-medium">Quantidade:</span> {production?.quantity || 0} {production?.unit || ''}
              </div>
              <div>
                <span className="font-medium">Qualidade:</span> {production?.quality_grade || 'N/A'}
              </div>
              <div>
                <span className="font-medium">Membro:</span> {production?.member_name || 'N/A'}
              </div>
            </CardContent>
          </Card>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* Seleção de Contrato */}
            <div className="space-y-4">
              {!hasContractCandidates && (
                <Alert variant="destructive" className="bg-yellow-50 border-yellow-300 text-yellow-900">
                  <AlertCircle className="h-4 w-4" />
                  <AlertDescription className="text-xs">
                    Nenhum contrato ativo com este produto <strong>nesta unidade ({(production?.unit || '').toUpperCase()})</strong> foi encontrado.
                    {otherUnitContracts.length > 0 && (
                      <> Existe saldo apenas em outra unidade ({otherUnitContracts.join(', ')}) — produtos em unidades diferentes são tratados separadamente.</>
                    )}{' '}
                    A produção será aceita <strong>sem vínculo</strong> e não será contabilizada no dashboard de contratos.
                  </AlertDescription>
                </Alert>
              )}
              <div>
                <Label htmlFor="contract_id">
                  Contrato {contractRequired ? <span className="text-red-600">*</span> : <span className="text-muted-foreground">(opcional)</span>}
                </Label>
                <Select value={formData.contract_id} onValueChange={(value) => handleChange('contract_id', value)}>
                  <SelectTrigger>
                    <SelectValue placeholder={contractRequired ? 'Selecione o contrato' : 'Sem contrato vinculado'} />
                  </SelectTrigger>
                  <SelectContent>
                    {contracts.map((contract) => (
                      <SelectItem key={contract.id} value={contract.id}>
                        {contract.name} - {contract.type}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {contractRequired && !isContractSelected && (
                  <p className="text-xs text-red-600 mt-1">
                    Selecione um contrato — existem contratos ativos aguardando este produto.
                  </p>
                )}
              </div>

              {contractProducts.length > 0 && (
                <div>
                  <Label htmlFor="contract_product_id">Produto do Contrato</Label>
                  <Select value={formData.contract_product_id} onValueChange={handleContractProductChange}>
                    <SelectTrigger>
                      <SelectValue placeholder="Selecione o produto do contrato" />
                    </SelectTrigger>
                    <SelectContent>
                      {contractProducts.map((product) => (
                        <SelectItem key={product.id} value={product.id}>
                          {formatProductLabel(product.product_type, product.unit)} - Disponível: {product.available_quantity} {product.unit}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              )}

              <div>
                <Label htmlFor="expected_pickup_date">Data Prevista de Coleta *</Label>
                <Input
                  id="expected_pickup_date"
                  type="date"
                  value={formData.expected_pickup_date}
                  onChange={(e) => handleChange('expected_pickup_date', e.target.value)}
                  required
                />
              </div>
            </div>

            {/* Quantidade e Informações */}
            <div className="space-y-4">
              <div>
                <Label htmlFor="linked_quantity">Quantidade a Aceitar ({production?.unit || ''}) *</Label>
                <Input
                  id="linked_quantity"
                  type="number"
                  step="0.01"
                  max={isContractSelected && selectedContractProduct 
                    ? Math.min(production?.quantity || 0, selectedContractProduct.available_quantity)
                    : production?.quantity || 0
                  }
                  value={formData.linked_quantity}
                  onChange={(e) => handleChange('linked_quantity', e.target.value)}
                  placeholder={`Máximo: ${isContractSelected && selectedContractProduct 
                    ? Math.min(production?.quantity || 0, selectedContractProduct.available_quantity) 
                    : production?.quantity || 0}`}
                  required
                />
                <div className="text-xs text-muted-foreground mt-1 space-y-1">
                  <p>Produção disponível: {production?.quantity || 0} {production?.unit || ''}</p>
                  {isContractSelected && selectedContractProduct && (
                    <>
                      <p>Contrato: {selectedContractProduct.available_quantity} {selectedContractProduct.unit}</p>
                      <p>Valor/unidade: R$ {selectedContractProduct.value_per_unit.toFixed(2)}</p>
                      {formData.linked_quantity && (
                        <p className="text-green-600 font-medium">
                          Total: R$ {(parseFloat(formData.linked_quantity) * selectedContractProduct.value_per_unit).toFixed(2)}
                        </p>
                      )}
                    </>
                  )}
                </div>
                {quantityError && (
                  <Alert variant="destructive" className="mt-2">
                    <AlertCircle className="h-4 w-4" />
                    <AlertDescription className="text-xs">{quantityError}</AlertDescription>
                  </Alert>
                )}
              </div>

              {/* Informações do Processo */}
              <div className="bg-blue-50 p-3 rounded-lg">
                <h4 className="font-medium text-blue-900 mb-2 text-sm">Informações do Processo</h4>
                <ul className="text-xs text-blue-800 space-y-1">
                  {isContractSelected ? (
                    <>
                      <li>• Produção será vinculada ao contrato</li>
                      <li>• Quantidade disponível será reduzida</li>
                    </>
                  ) : (
                    <li>• Produção aceita sem vínculo a contrato</li>
                  )}
                  <li>• Mensagem enviada via WhatsApp</li>
                  <li>• Status alterado para "aceita"</li>
                  {matchingRegisteredProduct && (
                    <li>• Usando produto cadastrado: {matchingRegisteredProduct.name}</li>
                  )}
                </ul>
              </div>
            </div>
          </div>

          {/* Mensagem */}
          <div>
            <Label htmlFor="message_to_producer">Mensagem para o Produtor</Label>
            <Textarea
              id="message_to_producer"
              value={formData.message_to_producer}
              onChange={(e) => handleChange('message_to_producer', e.target.value)}
              rows={3}
              placeholder="Mensagem via WhatsApp"
              className="text-sm"
            />
          </div>

          {/* Botões */}
          <div className="flex justify-end space-x-2 pt-2">
            <Button type="button" variant="outline" onClick={onClose}>
              Cancelar
            </Button>
            <Button 
              type="submit" 
              disabled={isLoading || !canAccept()}
            >
              {isLoading ? 'Processando...' : 'Aceitar Produção'}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
};

export default AcceptProductionModal;
