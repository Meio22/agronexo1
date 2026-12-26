import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import MemberAppLayout from '@/components/app/MemberAppLayout';
import { useAppPath } from '@/hooks/useAppPath';
import { useMemberAppApi } from '@/hooks/useMemberAppApi';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { toast } from 'sonner';

export default function AppProducaoForm() {
  const { id } = useParams();
  const editing = !!id;
  const { call } = useMemberAppApi();
  const appPath = useAppPath();
  const navigate = useNavigate();
  const [products, setProducts] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [form, setForm] = useState({
    product_type: '',
    quantity: '',
    unit: 'kg',
    production_date: new Date().toISOString().slice(0, 10),
    notes: '',
    is_organic: false,
  });

  useEffect(() => {
    (async () => {
      try {
        const p = await call('products');
        setProducts(p.products || []);
        if (editing) {
          const all = await call('productions');
          const found = (all.productions || []).find((x: any) => x.id === id);
          if (found) {
            setForm({
              product_type: found.product_type,
              quantity: String(found.quantity),
              unit: found.unit,
              production_date: found.production_date.slice(0, 10),
              notes: found.notes || '',
              is_organic: !!found.is_organic,
            });
          }
        }
      } catch (e: any) { toast.error(e.message); }
    })();
  }, []);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      if (editing) {
        await call('productions', { method: 'PATCH', body: { id, ...form, quantity: Number(form.quantity) } });
        toast.success('Atualizado');
      } else {
        await call('productions', { method: 'POST', body: { ...form, quantity: Number(form.quantity) } });
        toast.success('Produção registrada');
      }
      navigate(appPath('/producoes'));
    } catch (e: any) { toast.error(e.message); }
    setLoading(false);
  };

  return (
    <MemberAppLayout title={editing ? 'Editar Produção' : 'Nova Produção'}>
      <form onSubmit={submit} className="space-y-4">
        <div>
          <Label>Produto</Label>
          <Select value={form.product_type} onValueChange={(v) => {
            const prod = products.find((p) => p.name === v);
            setForm({ ...form, product_type: v, unit: prod?.unit || form.unit });
          }} required>
            <SelectTrigger><SelectValue placeholder="Selecione o produto" /></SelectTrigger>
            <SelectContent>
              {products.map((p) => <SelectItem key={p.id} value={p.name}>{p.name}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <Label>Quantidade</Label>
            <Input type="number" step="0.01" min="0" value={form.quantity} onChange={(e) => setForm({ ...form, quantity: e.target.value })} required />
          </div>
          <div>
            <Label>Unidade</Label>
            <Input value={form.unit} onChange={(e) => setForm({ ...form, unit: e.target.value })} required />
          </div>
        </div>
        <div>
          <Label>Data prevista</Label>
          <Input type="date" value={form.production_date} onChange={(e) => setForm({ ...form, production_date: e.target.value })} required />
        </div>
        <div className="flex items-center justify-between p-3 bg-muted rounded-lg">
          <Label className="m-0">Orgânico</Label>
          <Switch checked={form.is_organic} onCheckedChange={(v) => setForm({ ...form, is_organic: v })} />
        </div>
        <div>
          <Label>Observações</Label>
          <Textarea value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} rows={3} />
        </div>
        <div className="flex gap-2 pt-2">
          <Button type="button" variant="outline" className="flex-1" onClick={() => navigate(appPath('/producoes'))}>Cancelar</Button>
          <Button type="submit" className="flex-1" disabled={loading || !form.product_type}>{loading ? 'Salvando...' : 'Salvar'}</Button>
        </div>
      </form>
    </MemberAppLayout>
  );
}
