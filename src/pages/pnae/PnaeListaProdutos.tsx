import { invokePnae } from '@/lib/pnaeDb';
import React, { useEffect, useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { supabase } from '@/integrations/supabase/client';
import { usePnaeAuth } from '@/contexts/PnaeAuthContext';
import { toast } from '@/hooks/use-toast';
import { Plus, Trash2, Package, Search } from 'lucide-react';

interface ListaProduto {
  id: string;
  prefeitura_id: string;
  nome_produto: string;
  categoria: string | null;
  quantidade_estimada: number;
  unidade: string;
  periodicidade: string;
  observacoes: string | null;
  is_active: boolean;
  created_at: string;
  prefeitura_nome?: string;
}

const CATEGORIAS = [
  'Frutas', 'Verduras', 'Legumes', 'Grãos e Cereais', 'Tubérculos',
  'Laticínios', 'Carnes', 'Ovos', 'Panificados', 'Processados', 'Outros'
];

const PnaeListaProdutos = () => {
  const { pnaeUser, isPrefeitura, isCooperativa } = usePnaeAuth();
  const [produtos, setProdutos] = useState<ListaProduto[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [catFilter, setCatFilter] = useState('todos');
  const [createOpen, setCreateOpen] = useState(false);
  const [form, setForm] = useState({
    nome_produto: '', categoria: '', quantidade_estimada: '', unidade: 'kg', periodicidade: 'mensal', observacoes: ''
  });

  useEffect(() => { if (pnaeUser) fetchProdutos(); }, [pnaeUser]);

  const fetchProdutos = async () => {
    setLoading(true);
    const { data, error } = await invokePnae('pnae-lista-produtos', {
      body: { action: 'list', user_id: pnaeUser?.id },
    });
    if (error) {
      toast({ title: 'Erro ao carregar produtos', variant: 'destructive' });
    } else {
      setProdutos(data?.produtos || []);
    }
    setLoading(false);
  };

  const filtered = produtos.filter(p => {
    const matchSearch = !search || p.nome_produto.toLowerCase().includes(search.toLowerCase());
    const matchCat = catFilter === 'todos' || p.categoria === catFilter;
    return matchSearch && matchCat;
  });

  const handleCreate = async () => {
    if (!form.nome_produto) {
      toast({ title: 'Informe o nome do produto', variant: 'destructive' });
      return;
    }
    const { data, error } = await invokePnae('pnae-lista-produtos', {
      body: {
        action: 'create',
        user_id: pnaeUser?.id,
        nome_produto: form.nome_produto,
        categoria: form.categoria,
        quantidade_estimada: parseFloat(form.quantidade_estimada) || 0,
        unidade: form.unidade,
        periodicidade: form.periodicidade,
        observacoes: form.observacoes,
      },
    });

    if (error || data?.error) {
      toast({ title: 'Erro ao adicionar produto', description: data?.error || error?.message, variant: 'destructive' });
      return;
    }
    toast({ title: 'Produto adicionado à lista!' });
    setCreateOpen(false);
    setForm({ nome_produto: '', categoria: '', quantidade_estimada: '', unidade: 'kg', periodicidade: 'mensal', observacoes: '' });
    fetchProdutos();
  };

  const handleDelete = async (id: string) => {
    const { data, error } = await invokePnae('pnae-lista-produtos', {
      body: { action: 'delete', user_id: pnaeUser?.id, produto_id: id },
    });
    if (error || data?.error) {
      toast({ title: 'Erro ao remover produto', variant: 'destructive' });
      return;
    }
    toast({ title: 'Produto removido da lista' });
    fetchProdutos();
  };

  const categories = [...new Set(produtos.map(p => p.categoria).filter(Boolean))] as string[];

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Lista de Produtos</h1>
          <p className="text-muted-foreground">
            {isPrefeitura()
              ? 'Defina os produtos demandados pela merenda escolar'
              : 'Produtos demandados pelas prefeituras vinculadas'}
          </p>
        </div>
        {isPrefeitura() && (
          <Button onClick={() => setCreateOpen(true)}>
            <Plus className="h-4 w-4 mr-1" /> Adicionar Produto
          </Button>
        )}
      </div>

      <Card>
        <CardHeader>
          <div className="flex flex-col sm:flex-row gap-4 items-start sm:items-center justify-between">
            <CardTitle>Produtos Demandados</CardTitle>
            <div className="flex gap-2 w-full sm:w-auto">
              <div className="relative flex-1 sm:w-64">
                <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
                <Input placeholder="Buscar produto..." value={search} onChange={e => setSearch(e.target.value)} className="pl-8" />
              </div>
              <Select value={catFilter} onValueChange={setCatFilter}>
                <SelectTrigger className="w-[160px]">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="todos">Todas Categorias</SelectItem>
                  {categories.map(c => (
                    <SelectItem key={c} value={c}>{c}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          {loading ? (
            <p className="text-sm text-muted-foreground">Carregando...</p>
          ) : filtered.length === 0 ? (
            <div className="text-center py-12">
              <Package className="h-12 w-12 text-muted-foreground/30 mx-auto mb-3" />
              <p className="text-sm text-muted-foreground">Nenhum produto cadastrado.</p>
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Produto</TableHead>
                  <TableHead>Categoria</TableHead>
                  {isCooperativa() && <TableHead>Prefeitura</TableHead>}
                  <TableHead>Qtd Estimada</TableHead>
                  <TableHead>Unidade</TableHead>
                  <TableHead>Periodicidade</TableHead>
                  {isPrefeitura() && <TableHead className="text-right">Ações</TableHead>}
                </TableRow>
              </TableHeader>
              <TableBody>
                {filtered.map(p => (
                  <TableRow key={p.id}>
                    <TableCell className="font-medium">{p.nome_produto}</TableCell>
                    <TableCell>
                      {p.categoria ? <Badge variant="secondary">{p.categoria}</Badge> : '—'}
                    </TableCell>
                    {isCooperativa() && <TableCell>{p.prefeitura_nome || '—'}</TableCell>}
                    <TableCell>{p.quantidade_estimada}</TableCell>
                    <TableCell>{p.unidade}</TableCell>
                    <TableCell className="capitalize">{p.periodicidade}</TableCell>
                    {isPrefeitura() && (
                      <TableCell className="text-right">
                        <Button variant="ghost" size="sm" onClick={() => handleDelete(p.id)}>
                          <Trash2 className="h-4 w-4 text-destructive" />
                        </Button>
                      </TableCell>
                    )}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      {/* Create Product Modal */}
      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Adicionar Produto à Lista</DialogTitle>
            <DialogDescription>Informe o produto demandado pela merenda escolar</DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div>
              <Label>Nome do Produto *</Label>
              <Input value={form.nome_produto} onChange={e => setForm({ ...form, nome_produto: e.target.value })} placeholder="Ex: Banana Prata" />
            </div>
            <div>
              <Label>Categoria</Label>
              <Select value={form.categoria} onValueChange={v => setForm({ ...form, categoria: v })}>
                <SelectTrigger><SelectValue placeholder="Selecione..." /></SelectTrigger>
                <SelectContent>
                  {CATEGORIAS.map(c => <SelectItem key={c} value={c}>{c}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <Label>Quantidade Estimada</Label>
                <Input type="number" value={form.quantidade_estimada} onChange={e => setForm({ ...form, quantidade_estimada: e.target.value })} />
              </div>
              <div>
                <Label>Unidade</Label>
                <Select value={form.unidade} onValueChange={v => setForm({ ...form, unidade: v })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="kg">kg</SelectItem>
                    <SelectItem value="un">unidade</SelectItem>
                    <SelectItem value="l">litro</SelectItem>
                    <SelectItem value="dz">dúzia</SelectItem>
                    <SelectItem value="maço">maço</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div>
              <Label>Periodicidade</Label>
              <Select value={form.periodicidade} onValueChange={v => setForm({ ...form, periodicidade: v })}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="semanal">Semanal</SelectItem>
                  <SelectItem value="quinzenal">Quinzenal</SelectItem>
                  <SelectItem value="mensal">Mensal</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>Observações</Label>
              <Textarea value={form.observacoes} onChange={e => setForm({ ...form, observacoes: e.target.value })} rows={2} placeholder="Especificações, preferências..." />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setCreateOpen(false)}>Cancelar</Button>
            <Button onClick={handleCreate}>Adicionar</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default PnaeListaProdutos;
