import { useEffect, useMemo, useState } from 'react';
import MemberAppLayout from '@/components/app/MemberAppLayout';
import { useMemberAppApi } from '@/hooks/useMemberAppApi';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Card, CardContent } from '@/components/ui/card';
import { Plus, Trash2, ChevronLeft, ChevronRight } from 'lucide-react';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { toast } from 'sonner';

const MONTHS = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];

export default function AppPlanejamento() {
  const { call } = useMemberAppApi();
  const [year, setYear] = useState(new Date().getFullYear());
  const [plan, setPlan] = useState<any[]>([]);
  const [products, setProducts] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [addOpen, setAddOpen] = useState(false);
  const [newProduct, setNewProduct] = useState('');

  const load = async () => {
    setLoading(true);
    try {
      const [p, pr] = await Promise.all([call('plan', { query: { year } }), call('products')]);
      setPlan(p.plan || []);
      setProducts(pr.products || []);
    } catch (e: any) { toast.error(e.message); }
    setLoading(false);
  };

  useEffect(() => { load(); }, [year]);

  // Group by product
  const grouped = useMemo(() => {
    const map = new Map<string, Record<number, any>>();
    for (const row of plan) {
      if (!map.has(row.product_type)) map.set(row.product_type, {});
      map.get(row.product_type)![row.month] = row;
    }
    return Array.from(map.entries());
  }, [plan]);

  const updateCell = async (product_type: string, month: number, value: string) => {
    const qty = Number(value || 0);
    const existing = grouped.find(([p]) => p === product_type)?.[1][month];
    const unit = existing?.unit || products.find((p) => p.name === product_type)?.unit || 'kg';
    try {
      await call('plan', { method: 'POST', body: { product_type, year, month, estimated_quantity: qty, unit } });
      await load();
    } catch (e: any) { toast.error(e.message); }
  };

  const addProduct = async () => {
    if (!newProduct) return;
    if (grouped.find(([p]) => p === newProduct)) {
      toast.info('Produto já está no planejamento');
      setAddOpen(false);
      return;
    }
    const unit = products.find((p) => p.name === newProduct)?.unit || 'kg';
    try {
      await call('plan', { method: 'POST', body: { product_type: newProduct, year, month: 1, estimated_quantity: 0, unit } });
      setNewProduct('');
      setAddOpen(false);
      await load();
    } catch (e: any) { toast.error(e.message); }
  };

  const removeProduct = async (product_type: string) => {
    if (!confirm(`Remover ${product_type} do planejamento?`)) return;
    try {
      await call('plan', { method: 'DELETE', body: { product_type, year } });
      await load();
    } catch (e: any) { toast.error(e.message); }
  };

  return (
    <MemberAppLayout title="Planejamento Anual">
      <div className="flex items-center justify-between mb-4 gap-2">
        <Button variant="outline" size="icon" onClick={() => setYear(year - 1)}><ChevronLeft className="h-4 w-4" /></Button>
        <div className="text-lg font-semibold">{year}</div>
        <Button variant="outline" size="icon" onClick={() => setYear(year + 1)}><ChevronRight className="h-4 w-4" /></Button>
      </div>

      <Dialog open={addOpen} onOpenChange={setAddOpen}>
        <DialogTrigger asChild>
          <Button className="w-full mb-4"><Plus className="h-4 w-4 mr-2" />Adicionar produto</Button>
        </DialogTrigger>
        <DialogContent>
          <DialogHeader><DialogTitle>Novo produto no planejamento</DialogTitle></DialogHeader>
          <div>
            <Label>Produto</Label>
            <Select value={newProduct} onValueChange={setNewProduct}>
              <SelectTrigger><SelectValue placeholder="Selecione" /></SelectTrigger>
              <SelectContent>
                {products.map((p) => <SelectItem key={p.id} value={p.name}>{p.name}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setAddOpen(false)}>Cancelar</Button>
            <Button onClick={addProduct} disabled={!newProduct}>Adicionar</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {loading && <p className="text-sm text-muted-foreground">Carregando...</p>}
      {!loading && grouped.length === 0 && <p className="text-sm text-muted-foreground text-center py-8">Nenhum produto planejado para {year}.</p>}

      <div className="space-y-3">
        {grouped.map(([product, months]) => {
          const unit = Object.values(months)[0]?.unit || 'kg';
          const total = Object.values(months).reduce((s: number, m: any) => s + Number(m.estimated_quantity || 0), 0);
          return (
            <Card key={product}>
              <CardContent className="p-3">
                <div className="flex items-center justify-between mb-2">
                  <div>
                    <div className="font-semibold" translate="no">{product}</div>
                    <div className="text-xs text-muted-foreground">Total: {total} {unit}</div>
                  </div>
                  <Button variant="ghost" size="icon" onClick={() => removeProduct(product)}><Trash2 className="h-4 w-4 text-destructive" /></Button>
                </div>
                <div className="grid grid-cols-4 gap-2">
                  {MONTHS.map((label, idx) => {
                    const m = idx + 1;
                    const val = months[m]?.estimated_quantity ?? '';
                    return (
                      <div key={m}>
                        <div className="text-[10px] text-muted-foreground text-center">{label}</div>
                        <Input
                          type="number"
                          min="0"
                          step="0.01"
                          defaultValue={val}
                          className="h-8 text-center text-xs px-1"
                          onBlur={(e) => {
                            if (String(val) !== e.target.value) updateCell(product, m, e.target.value);
                          }}
                        />
                      </div>
                    );
                  })}
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>
    </MemberAppLayout>
  );
}
