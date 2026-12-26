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
import { Plus, Search, Trash2, Eye } from 'lucide-react';
import { format } from 'date-fns';

interface Edital {
  id: string;
  titulo: string;
  descricao: string | null;
  numero_edital: string | null;
  data_abertura: string;
  data_fechamento: string;
  status: string;
  prefeitura_id: string | null;
  prefeitura_nome?: string;
  created_at: string;
}

interface EditalItem {
  id?: string;
  nome_produto: string;
  quantidade: number;
  unidade: string;
  preco_teto: number;
  especificacao: string;
}

const PnaeEditais = () => {
  const { pnaeUser, isPrefeitura, isCooperativa, isEntidadeGestora } = usePnaeAuth();
  const [editais, setEditais] = useState<Edital[]>([]);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('todos');
  const [loading, setLoading] = useState(true);
  const [createOpen, setCreateOpen] = useState(false);
  const [detailOpen, setDetailOpen] = useState(false);
  const [selectedEdital, setSelectedEdital] = useState<Edital | null>(null);
  const [detailItens, setDetailItens] = useState<EditalItem[]>([]);

  const [form, setForm] = useState({ titulo: '', descricao: '', numero_edital: '', data_abertura: '', data_fechamento: '' });
  const [itens, setItens] = useState<EditalItem[]>([]);
  const [newItem, setNewItem] = useState<EditalItem>({ nome_produto: '', quantidade: 0, unidade: 'kg', preco_teto: 0, especificacao: '' });

  useEffect(() => { if (pnaeUser) fetchEditais(); }, [pnaeUser]);

  const fetchEditais = async () => {
    setLoading(true);
    const { data, error } = await invokePnae('pnae-editais', {
      body: { action: 'list', user_id: pnaeUser?.id },
    });

    if (error) {
      toast({ title: 'Erro ao carregar editais', variant: 'destructive' });
    } else {
      setEditais(data?.editais || []);
    }
    setLoading(false);
  };

  const filtered = editais.filter(e => {
    const matchSearch = !search || e.titulo.toLowerCase().includes(search.toLowerCase());
    const matchStatus = statusFilter === 'todos' || e.status === statusFilter;
    return matchSearch && matchStatus;
  });

  const addItem = () => {
    if (!newItem.nome_produto || newItem.quantidade <= 0 || newItem.preco_teto <= 0) {
      toast({ title: 'Preencha produto, quantidade e preço teto', variant: 'destructive' });
      return;
    }
    setItens([...itens, { ...newItem }]);
    setNewItem({ nome_produto: '', quantidade: 0, unidade: 'kg', preco_teto: 0, especificacao: '' });
  };

  const removeItem = (idx: number) => setItens(itens.filter((_, i) => i !== idx));

  const handleCreate = async () => {
    if (!form.titulo || !form.data_abertura || !form.data_fechamento) {
      toast({ title: 'Preencha os campos obrigatórios', variant: 'destructive' });
      return;
    }
    if (itens.length === 0) {
      toast({ title: 'Adicione pelo menos um item ao edital', variant: 'destructive' });
      return;
    }

    const { data, error } = await invokePnae('pnae-editais', {
      body: {
        action: 'create',
        user_id: pnaeUser?.id,
        titulo: form.titulo,
        descricao: form.descricao,
        numero_edital: form.numero_edital,
        data_abertura: form.data_abertura,
        data_fechamento: form.data_fechamento,
        itens,
      },
    });

    if (error || data?.error) {
      toast({ title: 'Erro ao criar edital', description: data?.error || error?.message, variant: 'destructive' });
      return;
    }

    if (data?.itens_error) {
      toast({ title: 'Edital criado mas erro nos itens', description: data.itens_error, variant: 'destructive' });
    } else {
      toast({ title: 'Edital criado com sucesso!' });
    }

    setCreateOpen(false);
    setForm({ titulo: '', descricao: '', numero_edital: '', data_abertura: '', data_fechamento: '' });
    setItens([]);
    fetchEditais();
  };

  const openDetail = async (edital: Edital) => {
    setSelectedEdital(edital);
    const { data } = await invokePnae('pnae-editais', {
      body: { action: 'detail', user_id: pnaeUser?.id, edital_id: edital.id },
    });
    setDetailItens(data?.itens || []);
    setDetailOpen(true);
  };

  const statusBadge = (status: string) => {
    const map: Record<string, { variant: 'default' | 'secondary' | 'destructive' | 'outline'; label: string }> = {
      aberto: { variant: 'default', label: 'Aberto' },
      rascunho: { variant: 'secondary', label: 'Rascunho' },
      encerrado: { variant: 'destructive', label: 'Encerrado' },
      em_analise: { variant: 'outline', label: 'Em Análise' },
    };
    const config = map[status] || { variant: 'secondary' as const, label: status };
    return <Badge variant={config.variant}>{config.label}</Badge>;
  };

  return (
    <>
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Editais PNAE</h1>
          <p className="text-muted-foreground">
            {isCooperativa() ? 'Editais das prefeituras vinculadas' : 'Gerencie chamadas públicas e demandas de alimentos'}
          </p>
        </div>
        {isPrefeitura() && (
          <Button onClick={() => setCreateOpen(true)}>
            <Plus className="h-4 w-4 mr-1" /> Novo Edital
          </Button>
        )}
      </div>

      <Card>
        <CardHeader>
          <div className="flex flex-col sm:flex-row gap-4 items-start sm:items-center justify-between">
            <CardTitle>Editais</CardTitle>
            <div className="flex gap-2 w-full sm:w-auto">
              <div className="relative flex-1 sm:w-64">
                <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
                <Input placeholder="Buscar..." value={search} onChange={e => setSearch(e.target.value)} className="pl-8" />
              </div>
              <Select value={statusFilter} onValueChange={setStatusFilter}>
                <SelectTrigger className="w-[140px]">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="todos">Todos</SelectItem>
                  <SelectItem value="aberto">Aberto</SelectItem>
                  <SelectItem value="rascunho">Rascunho</SelectItem>
                  <SelectItem value="encerrado">Encerrado</SelectItem>
                  <SelectItem value="em_analise">Em Análise</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          {loading ? (
            <p className="text-sm text-muted-foreground">Carregando...</p>
          ) : filtered.length === 0 ? (
            <p className="text-sm text-muted-foreground">Nenhum edital encontrado.</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Título</TableHead>
                  <TableHead>Nº Edital</TableHead>
                  {!isPrefeitura() && <TableHead>Prefeitura</TableHead>}
                  <TableHead>Abertura</TableHead>
                  <TableHead>Fechamento</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Ações</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filtered.map(e => (
                  <TableRow key={e.id}>
                    <TableCell className="font-medium">{e.titulo}</TableCell>
                    <TableCell>{e.numero_edital || '—'}</TableCell>
                    {!isPrefeitura() && <TableCell>{e.prefeitura_nome || '—'}</TableCell>}
                    <TableCell>{format(new Date(e.data_abertura), 'dd/MM/yyyy')}</TableCell>
                    <TableCell>{format(new Date(e.data_fechamento), 'dd/MM/yyyy')}</TableCell>
                    <TableCell>{statusBadge(e.status)}</TableCell>
                    <TableCell className="text-right">
                      <Button variant="ghost" size="sm" onClick={() => openDetail(e)}>
                        <Eye className="h-4 w-4 mr-1" /> Ver
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      {/* Create Edital Modal */}
      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="max-w-3xl max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Criar Nova Chamada Pública</DialogTitle>
            <DialogDescription>Defina os dados do edital e adicione os itens demandados</DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <div className="col-span-2">
                <Label>Título *</Label>
                <Input value={form.titulo} onChange={e => setForm({ ...form, titulo: e.target.value })} placeholder="Ex: Chamada Pública PNAE 001/2026" />
              </div>
              <div>
                <Label>Nº do Edital</Label>
                <Input value={form.numero_edital} onChange={e => setForm({ ...form, numero_edital: e.target.value })} placeholder="001/2026" />
              </div>
              <div />
              <div>
                <Label>Data de Abertura *</Label>
                <Input type="date" value={form.data_abertura} onChange={e => setForm({ ...form, data_abertura: e.target.value })} />
              </div>
              <div>
                <Label>Data de Fechamento *</Label>
                <Input type="date" value={form.data_fechamento} onChange={e => setForm({ ...form, data_fechamento: e.target.value })} />
              </div>
              <div className="col-span-2">
                <Label>Descrição</Label>
                <Textarea value={form.descricao} onChange={e => setForm({ ...form, descricao: e.target.value })} rows={3} placeholder="Descreva o objeto da chamada pública..." />
              </div>
            </div>

            <div className="border-t pt-4">
              <h4 className="font-semibold mb-3">Itens Demandados</h4>
              {itens.length > 0 && (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Produto</TableHead>
                      <TableHead>Qtd</TableHead>
                      <TableHead>Unid</TableHead>
                      <TableHead>Preço Teto</TableHead>
                      <TableHead />
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {itens.map((item, idx) => (
                      <TableRow key={idx}>
                        <TableCell>{item.nome_produto}</TableCell>
                        <TableCell>{item.quantidade}</TableCell>
                        <TableCell>{item.unidade}</TableCell>
                        <TableCell>R$ {item.preco_teto.toFixed(2)}</TableCell>
                        <TableCell>
                          <Button variant="ghost" size="sm" onClick={() => removeItem(idx)}>
                            <Trash2 className="h-4 w-4 text-destructive" />
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
              <div className="grid grid-cols-5 gap-2 mt-3 items-end">
                <div>
                  <Label className="text-xs">Produto</Label>
                  <Input value={newItem.nome_produto} onChange={e => setNewItem({ ...newItem, nome_produto: e.target.value })} placeholder="Banana Prata" />
                </div>
                <div>
                  <Label className="text-xs">Quantidade</Label>
                  <Input type="number" value={newItem.quantidade || ''} onChange={e => setNewItem({ ...newItem, quantidade: Number(e.target.value) })} />
                </div>
                <div>
                  <Label className="text-xs">Unidade</Label>
                  <Input value={newItem.unidade} onChange={e => setNewItem({ ...newItem, unidade: e.target.value })} />
                </div>
                <div>
                  <Label className="text-xs">Preço Teto (R$)</Label>
                  <Input type="number" step="0.01" value={newItem.preco_teto || ''} onChange={e => setNewItem({ ...newItem, preco_teto: Number(e.target.value) })} />
                </div>
                <Button onClick={addItem} size="sm">
                  <Plus className="h-4 w-4 mr-1" /> Adicionar
                </Button>
              </div>
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setCreateOpen(false)}>Cancelar</Button>
            <Button onClick={handleCreate}>Publicar Edital</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Detail Modal */}
      <Dialog open={detailOpen} onOpenChange={setDetailOpen}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>{selectedEdital?.titulo}</DialogTitle>
            <DialogDescription>{selectedEdital?.descricao || 'Detalhes do edital'}</DialogDescription>
          </DialogHeader>
          {selectedEdital && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-4 text-sm">
                <div><span className="text-muted-foreground">Nº Edital:</span> {selectedEdital.numero_edital || '—'}</div>
                <div><span className="text-muted-foreground">Status:</span> {statusBadge(selectedEdital.status)}</div>
                <div><span className="text-muted-foreground">Abertura:</span> {format(new Date(selectedEdital.data_abertura), 'dd/MM/yyyy')}</div>
                <div><span className="text-muted-foreground">Fechamento:</span> {format(new Date(selectedEdital.data_fechamento), 'dd/MM/yyyy')}</div>
                {selectedEdital.prefeitura_nome && (
                  <div className="col-span-2"><span className="text-muted-foreground">Prefeitura:</span> {selectedEdital.prefeitura_nome}</div>
                )}
              </div>
              <div>
                <h4 className="font-semibold mb-2">Itens Demandados</h4>
                {detailItens.length === 0 ? (
                  <p className="text-sm text-muted-foreground">Nenhum item.</p>
                ) : (
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Produto</TableHead>
                        <TableHead>Quantidade</TableHead>
                        <TableHead>Unidade</TableHead>
                        <TableHead>Preço Teto</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {detailItens.map((item: any) => (
                        <TableRow key={item.id}>
                          <TableCell className="font-medium">{item.nome_produto}</TableCell>
                          <TableCell>{item.quantidade}</TableCell>
                          <TableCell>{item.unidade}</TableCell>
                          <TableCell>R$ {Number(item.preco_teto).toFixed(2)}</TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                )}
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
};

export default PnaeEditais;
