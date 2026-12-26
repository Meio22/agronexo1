import React, { useEffect, useState } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { AlertCircle, Link2 } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { useToast } from '@/hooks/use-toast';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  production: any | null;
  organizationId: string | null;
  onLinked?: () => void;
}

import { productKey, formatProductLabel } from '@/utils/productKey';

const LinkProductionToContractModal: React.FC<Props> = ({ isOpen, onClose, production, organizationId, onLinked }) => {
  const { toast } = useToast();
  const [candidates, setCandidates] = useState<any[]>([]);
  const [selectedId, setSelectedId] = useState('');
  const [quantity, setQuantity] = useState('');
  const [saving, setSaving] = useState(false);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!isOpen || !production || !organizationId) return;
    setSelectedId('');
    setQuantity(String(production.quantity ?? ''));
    (async () => {
      setLoading(true);
      const { data, error } = await supabase
        .from('contract_products')
        .select('id, product_type, quantity, used_quantity, unit, value_per_unit, contract_id, contracts!inner(name, is_active, organization_id)')
        .eq('contracts.organization_id', organizationId)
        .eq('contracts.is_active', true);
      setLoading(false);
      if (error) { toast({ title: 'Erro ao carregar contratos', variant: 'destructive' }); return; }
      // Produto = nome + unidade (kg e un são produtos distintos)
      const productIdentity = productKey(production.product_type, production.unit);
      const list = (data || [])
        .filter((cp: any) => productKey(cp.product_type, cp.unit) === productIdentity)
        .map((cp: any) => ({
          ...cp,
          available: cp.quantity - (cp.used_quantity || 0),
          contract_name: cp.contracts?.name,
        }))
        .filter((cp: any) => cp.available > 0);
      setCandidates(list);
    })();
  }, [isOpen, production, organizationId]);

  const selected = candidates.find((c) => c.id === selectedId) || null;
  const q = parseFloat(quantity);
  const qtyValid = !isNaN(q) && q > 0 && q <= (production?.quantity ?? 0) && (!selected || q <= selected.available);

  const handleSave = async () => {
    if (!selected || !qtyValid || !production || !organizationId) return;
    setSaving(true);
    const { error } = await supabase.from('production_contract_links').insert([{
      production_id: production.id,
      contract_product_id: selected.id,
      linked_quantity: q,
      organization_id: organizationId,
    }]);
    setSaving(false);
    if (error) { toast({ title: 'Erro ao vincular', description: error.message, variant: 'destructive' }); return; }
    toast({ title: 'Produção vinculada ao contrato com sucesso' });
    onLinked?.();
    onClose();
  };

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2"><Link2 className="h-4 w-4" /> Vincular produção a contrato</DialogTitle>
        </DialogHeader>
        <div className="space-y-4">
          <div className="rounded-md bg-muted p-3 text-sm">
            <div><span className="font-medium">Produto:</span> {formatProductLabel(production?.product_type, production?.unit)}</div>
            <div><span className="font-medium">Quantidade:</span> {production?.quantity} {production?.unit}</div>
            <div><span className="font-medium">Cooperado:</span> {production?.member_name}</div>
          </div>

          {loading ? (
            <p className="text-sm text-muted-foreground">Buscando contratos compatíveis...</p>
          ) : candidates.length === 0 ? (
            <Alert variant="destructive" className="bg-yellow-50 border-yellow-300 text-yellow-900">
              <AlertCircle className="h-4 w-4" />
              <AlertDescription className="text-xs">
                Nenhum contrato ativo com saldo disponível para este produto na unidade{' '}
                <strong>{(production?.unit || '').toUpperCase()}</strong>. Produtos com a mesma
                descrição em unidades diferentes são tratados separadamente.
              </AlertDescription>
            </Alert>
          ) : (
            <>
              <div>
                <Label>Contrato *</Label>
                <Select value={selectedId} onValueChange={setSelectedId}>
                  <SelectTrigger><SelectValue placeholder="Selecione um contrato" /></SelectTrigger>
                  <SelectContent>
                    {candidates.map((c) => (
                      <SelectItem key={c.id} value={c.id}>
                        {c.contract_name} — disponível {c.available} {c.unit}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label>Quantidade a vincular ({production?.unit}) *</Label>
                <Input
                  type="number"
                  step="0.01"
                  value={quantity}
                  onChange={(e) => setQuantity(e.target.value)}
                  max={selected ? Math.min(production?.quantity ?? 0, selected.available) : production?.quantity ?? 0}
                />
                {selected && (
                  <p className="text-xs text-muted-foreground mt-1">
                    Máx: {Math.min(production?.quantity ?? 0, selected.available)} {production?.unit}
                  </p>
                )}
              </div>
            </>
          )}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Cancelar</Button>
          <Button onClick={handleSave} disabled={!selected || !qtyValid || saving}>
            {saving ? 'Vinculando...' : 'Vincular'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

export default LinkProductionToContractModal;
