import { useState } from 'react';
import { Check, Layers, Loader2, Pencil, Plus, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { Confirmacao, ConfirmarDialog } from '@/components/gestor/financeiro/ConfirmarDialog';
import { RecursosPlano } from '@/components/gestor/RecursosPlano';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { LoadError } from '@/components/ui/LoadError';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { Plano, useAtualizarCobrancas, usePlanos } from '@/hooks/useCobrancas';
import { supabase } from '@/integrations/supabase/client';
import { CICLOS, Ciclo, reais } from '@/lib/cobranca';
import { RECURSOS, recursosAvulsos, temTodos } from '@/lib/recursosPlano';

const vazio = { nome: '', descricao: '', valor: '', ciclo: 'MONTHLY' as Ciclo, limite_usuarios: '', limite_produtores: '', recursos: [] as string[], ativo: true };
const limite = (n: number | null) => (n ? n.toLocaleString('pt-BR') : 'Ilimitado');

const GestorPlanos = () => {
  const { data: planos, isLoading, isError, refetch } = usePlanos();
  const atualizar = useAtualizarCobrancas();
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Plano | null>(null);
  const [form, setForm] = useState(vazio);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [pedido, setPedido] = useState<Confirmacao | null>(null);

  const abrir = (p: Plano | null) => {
    setEditing(p); setError('');
    setForm(p ? { nome: p.nome, descricao: p.descricao || '', valor: String(p.valor), ciclo: p.ciclo, limite_usuarios: p.limite_usuarios?.toString() || '', limite_produtores: p.limite_produtores?.toString() || '', recursos: p.recursos, ativo: p.ativo } : vazio);
    setOpen(true);
  };

  const salvar = async (e: React.FormEvent) => {
    e.preventDefault();
    const valor = Number(form.valor);
    const inteiro = (v: string) => (v.trim() ? Number(v) : null);
    const lu = inteiro(form.limite_usuarios), lp = inteiro(form.limite_produtores);
    if (form.nome.trim().length < 2) return setError('Informe o nome do plano.');
    if (!form.valor || !(valor >= 0)) return setError('Informe o valor do plano.');
    if ([lu, lp].some((n) => n !== null && (!Number.isInteger(n) || n < 1))) return setError('Os limites precisam ser números inteiros maiores que zero. Deixe em branco para ilimitado.');
    const row = { nome: form.nome.trim(), descricao: form.descricao.trim() || null, valor, ciclo: form.ciclo, limite_usuarios: lu, limite_produtores: lp, recursos: form.recursos, ativo: form.ativo };
    setSaving(true); setError('');
    const t = supabase.from('planos' as any);
    const { error } = editing ? await t.update(row as any).eq('id', editing.id) : await t.insert(row as any);
    setSaving(false);
    if (error) return setError(`Não foi possível salvar: ${error.message}`);
    toast.success(editing ? 'Plano atualizado' : 'Plano criado');
    setOpen(false); atualizar();
  };

  const alternar = async (p: Plano) => {
    const { error } = await supabase.from('planos' as any).update({ ativo: !p.ativo } as any).eq('id', p.id);
    if (error) return toast.error(`Não foi possível alterar: ${error.message}`);
    toast.success(p.ativo ? 'Plano desativado. Quem já usa continua com ele.' : 'Plano ativado');
    atualizar();
  };

  const excluir = (p: Plano) => setPedido({
    titulo: 'Excluir plano?', botao: 'Excluir plano', texto: `O plano ${p.nome} será apagado. Esta ação não pode ser desfeita.`,
    executar: async () => {
      const { error } = await supabase.from('planos' as any).delete().eq('id', p.id);
      if (error) throw new Error(error.code === '23503' ? 'Este plano já foi usado por uma cooperativa e faz parte do histórico. Desative-o em vez de excluir.' : `Não foi possível excluir: ${error.message}`);
      toast.success('Plano excluído'); atualizar();
    },
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold"><Layers className="h-6 w-6" /> Planos</h1>
          <p className="text-sm text-muted-foreground">Planos oferecidos às cooperativas, com valores e limites.</p>
        </div>
        <Button onClick={() => abrir(null)}><Plus className="mr-2 h-4 w-4" />Novo Plano</Button>
      </div>

      {isError && <LoadError what="os planos" onRetry={refetch} />}
      {isLoading && <div className="py-8 text-center text-muted-foreground">Carregando...</div>}
      {planos?.length === 0 && <Card><CardContent className="py-10 text-center text-muted-foreground">Nenhum plano cadastrado. Crie o primeiro em "Novo Plano".</CardContent></Card>}

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {planos?.map((p) => (
          <Card key={p.id} data-testid="plano"><CardContent className="space-y-4 pt-6">
            <div className="flex items-start justify-between gap-2">
              <div className="space-y-1"><h2 className="text-lg font-bold leading-tight">{p.nome}</h2><Badge variant={p.ativo ? 'ok' : 'neutral'}>{p.ativo ? 'Ativo' : 'Inativo'}</Badge></div>
              <div className="flex items-center gap-1">
                <Switch checked={p.ativo} onCheckedChange={() => alternar(p)} aria-label={`Plano ${p.nome} ativo`} />
                <Button variant="ghost" size="icon" aria-label={`Editar plano ${p.nome}`} onClick={() => abrir(p)}><Pencil className="h-4 w-4" /></Button>
                <Button variant="ghost" size="icon" aria-label={`Excluir plano ${p.nome}`} onClick={() => excluir(p)}><Trash2 className="h-4 w-4" /></Button>
              </div>
            </div>
            <div><span className="text-2xl font-bold tabular-nums">{reais(p.valor)}</span> <span className="text-sm text-muted-foreground">· {CICLOS[p.ciclo].nome}</span></div>
            {p.descricao && <p className="text-sm text-muted-foreground">{p.descricao}</p>}
            <dl className="grid grid-cols-2 gap-2 border-t pt-3 text-sm">
              <div><dt className="text-xs text-muted-foreground">Usuários</dt><dd className="font-medium">{limite(p.limite_usuarios)}</dd></div>
              <div><dt className="text-xs text-muted-foreground">Produtores</dt><dd className="font-medium">{limite(p.limite_produtores)}</dd></div>
            </dl>
            {p.recursos.length > 0 && <ul className="space-y-1 text-sm">{(temTodos(p.recursos) ? [`Todas as funcionalidades (${RECURSOS.length})`, ...recursosAvulsos(p.recursos)] : p.recursos).map((r, i) => <li key={i} className="flex gap-2"><Check className="mt-0.5 h-4 w-4 shrink-0 text-primary" />{r}</li>)}</ul>}
          </CardContent></Card>
        ))}
      </div>

      <Dialog open={open} onOpenChange={(o) => !saving && setOpen(o)}>
        <DialogContent className="max-h-[90vh] max-w-lg overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{editing ? 'Editar plano' : 'Novo plano'}</DialogTitle>
            <DialogDescription>{editing ? 'O novo valor vale para os próximos vínculos. Cooperativas que já usam o plano mantêm o valor combinado.' : 'Depois de criar, vincule o plano às cooperativas em Financeiro.'}</DialogDescription>
          </DialogHeader>
          <form onSubmit={salvar} className="space-y-3" noValidate>
            <div><Label htmlFor="pl-nome">Nome *</Label><Input id="pl-nome" maxLength={80} value={form.nome} onChange={(e) => setForm({ ...form, nome: e.target.value })} placeholder="Ex.: Essencial" /></div>
            <div><Label htmlFor="pl-desc">Descrição</Label><Input id="pl-desc" maxLength={300} value={form.descricao} onChange={(e) => setForm({ ...form, descricao: e.target.value })} /></div>
            <div className="grid grid-cols-2 gap-3">
              <div><Label htmlFor="pl-valor">Valor (R$) *</Label><Input id="pl-valor" type="number" min="0" step="0.01" value={form.valor} onChange={(e) => setForm({ ...form, valor: e.target.value })} /></div>
              <div><Label>Ciclo *</Label><CicloSelect value={form.ciclo} onChange={(ciclo) => setForm({ ...form, ciclo })} /></div>
              <div><Label htmlFor="pl-lu">Limite de usuários</Label><Input id="pl-lu" type="number" min="1" placeholder="Ilimitado" value={form.limite_usuarios} onChange={(e) => setForm({ ...form, limite_usuarios: e.target.value })} /></div>
              <div><Label htmlFor="pl-lp">Limite de produtores</Label><Input id="pl-lp" type="number" min="1" placeholder="Ilimitado" value={form.limite_produtores} onChange={(e) => setForm({ ...form, limite_produtores: e.target.value })} /></div>
            </div>
            <RecursosPlano value={form.recursos} disabled={saving} onChange={(recursos) => setForm({ ...form, recursos })} />
            <label className="flex items-center gap-2 text-sm"><Switch checked={form.ativo} onCheckedChange={(ativo) => setForm({ ...form, ativo })} />Plano ativo</label>
            {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
            <DialogFooter className="gap-2">
              <Button type="button" variant="outline" disabled={saving} onClick={() => setOpen(false)}>Cancelar</Button>
              <Button type="submit" disabled={saving}>{saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}{saving ? 'Salvando...' : editing ? 'Salvar' : 'Criar plano'}</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
      <ConfirmarDialog pedido={pedido} onClose={() => setPedido(null)} />
    </div>
  );
};

export function CicloSelect({ value, onChange, disabled }: { value: Ciclo; onChange: (c: Ciclo) => void; disabled?: boolean }) {
  return (
    <Select value={value} onValueChange={(v) => onChange(v as Ciclo)} disabled={disabled}>
      <SelectTrigger aria-label="Ciclo"><SelectValue /></SelectTrigger>
      <SelectContent>{(Object.keys(CICLOS) as Ciclo[]).map((c) => <SelectItem key={c} value={c}>{CICLOS[c].nome}</SelectItem>)}</SelectContent>
    </Select>
  );
}

export default GestorPlanos;
