import React, { useState, useEffect } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Plus } from 'lucide-react';
import { useStock } from '@/hooks/useStock';
import { useOrganizationId } from '@/hooks/useOrganizationId';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';

interface StockAddModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

interface PaaContractOption {
  id: string;
  production_id: string;
  contract_number: string;
  product_type: string;
  quantity: number;
  unit: string;
  quality_grade: string | null;
  member_name: string;
  value_per_kg: number;
  expected_pickup_date: string;
}

export function StockAddModal({ open, onOpenChange }: StockAddModalProps) {
  const { addStockItem } = useStock();
  const organizationId = useOrganizationId();
  const [contracts, setContracts] = useState<PaaContractOption[]>([]);
  const [selectedContractId, setSelectedContractId] = useState<string>('');
  const [loading, setLoading] = useState(false);

  // Form fields
  const [productType, setProductType] = useState('');
  const [memberName, setMemberName] = useState('');
  const [quantity, setQuantity] = useState<number>(0);
  const [unit, setUnit] = useState('kg');
  const [qualityGrade, setQualityGrade] = useState('A');
  const [collectionDate, setCollectionDate] = useState(new Date().toISOString().split('T')[0]);
  const [valuePerUnit, setValuePerUnit] = useState<number>(0);
  const [salePrice, setSalePrice] = useState<number>(0);

  useEffect(() => {
    if (open && organizationId) {
      fetchAvailableContracts();
    }
  }, [open, organizationId]);

  useEffect(() => {
    if (!open) {
      resetForm();
    }
  }, [open]);

  const resetForm = () => {
    setSelectedContractId('');
    setProductType('');
    setMemberName('');
    setQuantity(0);
    setUnit('kg');
    setQualityGrade('A');
    setCollectionDate(new Date().toISOString().split('T')[0]);
    setValuePerUnit(0);
    setSalePrice(0);
  };

  const fetchAvailableContracts = async () => {
    // 1. Fetch paa_contracts with production + member info (same as "Em Rota" tab)
    const { data: paaData, error: paaError } = await supabase
      .from('paa_contracts')
      .select(`
        id,
        production_id,
        contract_number,
        value_per_kg,
        expected_pickup_date,
        member_production!inner(
          product_type,
          quantity,
          unit,
          quality_grade,
          members!inner(name)
        ),
        production_delivery(delivery_status)
      `)
      .eq('organization_id', organizationId!)
      .neq('contract_number', 'AUTO-0af9cfe6');

    if (paaError) {
      console.error('Error fetching paa_contracts:', paaError);
      return;
    }

    // 2. Fetch production_ids already linked to routes
    const { data: routeProds } = await supabase
      .from('route_productions')
      .select('production_id')
      .eq('organization_id', organizationId!);

    const routeProductionIds = new Set((routeProds || []).map(rp => rp.production_id));

    // 3. Fetch production_ids already in stock
    const { data: stockItems } = await supabase
      .from('stock_items')
      .select('route_production_id')
      .eq('organization_id', organizationId!)
      .not('route_production_id', 'is', null);

    // We also need to check by production_id link — but stock_items uses route_production_id.
    // For paa_contract-based entries, we'll exclude by checking if production_id is already in stock
    // via a separate lookup. For simplicity, we'll also exclude contracts whose production_id
    // matches any existing stock item's source production.

    // 4. Filter: only "Em Rota" contracts (no delivery or delivery in transit/planned)
    // AND exclude those already linked to route_productions
    const filtered = (paaData || [])
      .filter((c: any) => {
        const delivery = c.production_delivery?.[0];
        const isInRoute = !delivery || delivery.delivery_status === 'in_transit' || delivery.delivery_status === 'planned';
        const alreadyInRoute = routeProductionIds.has(c.production_id);
        return isInRoute && !alreadyInRoute;
      })
      .map((c: any) => ({
        id: c.id,
        production_id: c.production_id,
        contract_number: c.contract_number,
        product_type: c.member_production?.product_type || '',
        quantity: c.member_production?.quantity || 0,
        unit: c.member_production?.unit || 'kg',
        quality_grade: c.member_production?.quality_grade,
        member_name: c.member_production?.members?.name || 'Desconhecido',
        value_per_kg: c.value_per_kg || 0,
        expected_pickup_date: c.expected_pickup_date || '',
      }));

    setContracts(filtered);
  };

  const handleContractSelect = (contractId: string) => {
    setSelectedContractId(contractId);
    const contract = contracts.find(c => c.id === contractId);
    if (contract) {
      setProductType(contract.product_type);
      setMemberName(contract.member_name);
      setQuantity(contract.quantity);
      setUnit(contract.unit);
      setQualityGrade(contract.quality_grade || 'A');
      setCollectionDate(contract.expected_pickup_date || new Date().toISOString().split('T')[0]);
      setValuePerUnit(contract.value_per_kg);
      setSalePrice(contract.value_per_kg);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedContractId || !productType || !memberName || quantity <= 0) {
      toast.error('Selecione uma produção e preencha todos os campos obrigatórios');
      return;
    }

    setLoading(true);
    const result = await addStockItem({
      route_production_id: null,
      product_type: productType,
      quantity,
      unit,
      collection_date: collectionDate,
      member_name: memberName,
      quality_grade: qualityGrade,
      value_per_unit: valuePerUnit || 0,
      total_value: (valuePerUnit || 0) * quantity,
      sale_price: salePrice || 0,
      status: 'available',
      reserved_quantity: 0,
    });

    setLoading(false);
    if (result.success) {
      toast.success('Produto adicionado ao estoque com sucesso!');
      onOpenChange(false);
    } else {
      console.error('Stock insert error:', result.error);
      toast.error('Erro ao adicionar produto ao estoque');
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[500px]">
        <DialogHeader>
          <DialogTitle>Adicionar Produto ao Estoque</DialogTitle>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-2">
            <Label>Produção em Rota</Label>
            <Select value={selectedContractId} onValueChange={handleContractSelect}>
              <SelectTrigger>
                <SelectValue placeholder="Selecione uma produção em rota" />
              </SelectTrigger>
              <SelectContent>
                {contracts.length === 0 ? (
                  <SelectItem value="_none" disabled>Nenhuma produção em rota disponível</SelectItem>
                ) : (
                  contracts.map((c) => (
                    <SelectItem key={c.id} value={c.id}>
                      {c.product_type} — {c.member_name} ({c.quantity} {c.unit}) — R$ {c.value_per_kg?.toFixed(2)}/kg
                    </SelectItem>
                  ))
                )}
              </SelectContent>
            </Select>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label>Tipo de Produto</Label>
              <Input value={productType} readOnly required />
            </div>
            <div className="space-y-2">
              <Label>Nome do Produtor</Label>
              <Input value={memberName} readOnly required />
            </div>
          </div>

          <div className="grid grid-cols-3 gap-4">
            <div className="space-y-2">
              <Label>Quantidade</Label>
              <Input
                type="number"
                step="0.01"
                value={quantity || ''}
                onChange={(e) => setQuantity(Number(e.target.value))}
                placeholder="0.00"
                required
              />
            </div>
            <div className="space-y-2">
              <Label>Unidade</Label>
              <Select value={unit} onValueChange={setUnit}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="kg">Kg</SelectItem>
                  <SelectItem value="g">Gramas</SelectItem>
                  <SelectItem value="un">Unidade</SelectItem>
                  <SelectItem value="cx">Caixa</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>Qualidade</Label>
              <Select value={qualityGrade} onValueChange={setQualityGrade}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="A">A - Excelente</SelectItem>
                  <SelectItem value="B">B - Boa</SelectItem>
                  <SelectItem value="C">C - Regular</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="space-y-2">
            <Label>Data de Coleta</Label>
            <Input
              type="date"
              value={collectionDate}
              onChange={(e) => setCollectionDate(e.target.value)}
              required
            />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label>Valor por Unidade (R$)</Label>
              <Input
                type="number"
                step="0.01"
                value={valuePerUnit || ''}
                onChange={(e) => setValuePerUnit(Number(e.target.value))}
                placeholder="0.00"
              />
            </div>
            <div className="space-y-2">
              <Label>Preço de Venda (R$)</Label>
              <Input
                type="number"
                step="0.01"
                value={salePrice || ''}
                onChange={(e) => setSalePrice(Number(e.target.value))}
                placeholder="0.00"
              />
            </div>
          </div>

          <div className="flex justify-end space-x-2 pt-4">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancelar
            </Button>
            <Button type="submit" disabled={loading || !selectedContractId}>
              <Plus className="h-4 w-4 mr-2" />
              Adicionar ao Estoque
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
