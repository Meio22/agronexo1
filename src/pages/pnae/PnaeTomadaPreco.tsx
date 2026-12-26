import { pnaeDb } from '@/lib/pnaeDb';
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

import { Scale, Plus, Eye, Trash2, Send, DollarSign, Clock, CheckCircle, FileText, Users } from 'lucide-react';
import { format } from 'date-fns';

interface TomadaPreco {
  id: string;
  titulo: string;
  descricao: string | null;
  status: string;
  data_limite: string;
  prefeitura_id: string | null;
  created_at: string;
}

interface TomadaItem {
  id: string;
  tomada_preco_id: string;
  nome_produto: string;
  quantidade: number;
  unidade: string;
  especificacao: string | null;
}

interface Resposta {
  id: string;
  tomada_preco_id: string;
  cooperativa_id: string;
  item_id: string;
  preco_ofertado: number;
  observacao: string | null;
  cooperativa_nome?: string;
}

const PnaeTomadaPreco = () => {
  const { pnaeUser, isPrefeitura, isCooperativa } = usePnaeAuth();
  const [tomadas, setTomadas] = useState<TomadaPreco[]>([]);
  const [loading, setLoading] = useState(true);

  // Create modal
  const [createOpen, setCreateOpen] = useState(false);
  const [form, setForm] = useState({ titulo: '', descricao: '', data_limite: '' });
  const [itens, setItens] = useState<{ nome_produto: string; quantidade: string; unidade: string; especificacao: string }[]>([
    { nome_produto: '', quantidade: '', unidade: 'kg', especificacao: '' }
  ]);
  const [submitting, setSubmitting] = useState(false);

  // Detail modal
  const [detailOpen, setDetailOpen] = useState(false);
  const [selectedTomada, setSelectedTomada] = useState<TomadaPreco | null>(null);
  const [tomadaItens, setTomadaItens] = useState<TomadaItem[]>([]);
  const [respostas, setRespostas] = useState<Resposta[]>([]);

  // Cooperativa response modal
  const [respondOpen, setRespondOpen] = useState(false);
  const [respostaValues, setRespostaValues] = useState<Record<string, { preco: string; obs: string }>>({});

  useEffect(() => {
    if (pnaeUser) fetchTomadas();
  }, [pnaeUser]);

  const fetchTomadas = async () => {
    let query = pnaeDb
      .from('pnae_tomada_precos')
      .select('*')
      .order('created_at', { ascending: false });

    // Prefeitura: filter only own tomadas
    if (isPrefeitura()) {
      const prefId = pnaeUser?.prefeitura_id || pnaeUser?.id;
      query = query.eq('prefeitura_id', prefId);
    }

    const { data } = await query;
    let result = (data || []) as TomadaPreco[];

    // Cooperativas: filter by linked prefeituras
    if (isCooperativa()) {
      const { data: myCoop } = await pnaeDb
        .from('pnae_cooperativas').select('id').eq('email', pnaeUser!.email).maybeSingle();
      if (myCoop) {
        const { data: vinculos } = await pnaeDb
          .from('pnae_cooperativa_prefeitura').select('prefeitura_id').eq('cooperativa_id', myCoop.id);
        const linkedPrefIds = (vinculos || []).map(v => v.prefeitura_id);
        result = result.filter(t => !t.prefeitura_id || linkedPrefIds.includes(t.prefeitura_id));
      }
    }

    setTomadas(result);
    setLoading(false);
  };

  const handleCreate = async () => {
    if (!form.titulo || !form.data_limite) return;
    const validItens = itens.filter(i => i.nome_produto && i.quantidade);
    if (validItens.length === 0) {
      toast({ title: 'Adicione pelo menos um item', variant: 'destructive' });
      return;
    }

    setSubmitting(true);

    const { data: tomada, error } = await pnaeDb
      .from('pnae_tomada_precos')
      .insert({
        titulo: form.titulo,
        descricao: form.descricao || null,
        data_limite: form.data_limite,
        prefeitura_id: pnaeUser?.prefeitura_id || pnaeUser?.id || null,
      } as any)
      .select()
      .single();

    if (error || !tomada) {
      toast({ title: 'Erro ao criar tomada de preço', description: error?.message, variant: 'destructive' });
      setSubmitting(false);
      return;
    }

    // Insert items
    const itemsToInsert = validItens.map(i => ({
      tomada_preco_id: tomada.id,
      nome_produto: i.nome_produto,
      quantidade: parseFloat(i.quantidade),
      unidade: i.unidade,
      especificacao: i.especificacao || null,
    }));

    await pnaeDb.from('pnae_tomada_preco_itens').insert(itemsToInsert as any);

    toast({ title: 'Tomada de Preço criada com sucesso!', description: 'As cooperativas homologadas serão notificadas.' });
    setCreateOpen(false);
    setForm({ titulo: '', descricao: '', data_limite: '' });
    setItens([{ nome_produto: '', quantidade: '', unidade: 'kg', especificacao: '' }]);
    setSubmitting(false);
    fetchTomadas();
  };

  const openDetail = async (tomada: TomadaPreco) => {
    setSelectedTomada(tomada);

    const [itensRes, respostasRes] = await Promise.all([
      pnaeDb.from('pnae_tomada_preco_itens').select('*').eq('tomada_preco_id', tomada.id),
      pnaeDb.from('pnae_tomada_preco_respostas').select('*').eq('tomada_preco_id', tomada.id),
    ]);

    const items = itensRes.data || [];
    const resps = respostasRes.data || [];

    // Enrich respostas with cooperativa names
    const coopIds = [...new Set(resps.map(r => r.cooperativa_id))];
    let coopMap = new Map<string, string>();
    if (coopIds.length > 0) {
      const { data: coops } = await pnaeDb
        .from('pnae_cooperativas')
        .select('id, nome')
        .in('id', coopIds);
      coopMap = new Map((coops || []).map(c => [c.id, c.nome]));
    }

    setTomadaItens(items as TomadaItem[]);
    setRespostas(resps.map(r => ({ ...r, cooperativa_nome: coopMap.get(r.cooperativa_id) || 'Cooperativa' })) as Resposta[]);

    // Pre-fill cooperativa response if needed
    if (isCooperativa()) {
      const vals: Record<string, { preco: string; obs: string }> = {};
      items.forEach((item: any) => {
        const existing = resps.find(r => r.item_id === item.id);
        vals[item.id] = {
          preco: existing ? String(existing.preco_ofertado) : '',
          obs: existing ? existing.observacao || '' : '',
        };
      });
      setRespostaValues(vals);
    }

    setDetailOpen(true);
  };

  const handleSubmitResposta = async () => {
    if (!selectedTomada || !pnaeUser) return;
    setSubmitting(true);

    // Find cooperativa for this user
    const { data: myCoop } = await pnaeDb
      .from('pnae_cooperativas')
      .select('id')
      .eq('email', pnaeUser.email)
      .maybeSingle();

    if (!myCoop) {
      toast({ title: 'Cooperativa não encontrada', variant: 'destructive' });
      setSubmitting(false);
      return;
    }

    // Delete existing responses and re-insert
    await pnaeDb
      .from('pnae_tomada_preco_respostas')
      .delete()
      .eq('tomada_preco_id', selectedTomada.id)
      .eq('cooperativa_id', myCoop.id);

    const respsToInsert = Object.entries(respostaValues)
      .filter(([_, v]) => v.preco)
      .map(([itemId, v]) => ({
        tomada_preco_id: selectedTomada.id,
        cooperativa_id: myCoop.id,
        item_id: itemId,
        preco_ofertado: parseFloat(v.preco),
        observacao: v.obs || null,
      }));

    if (respsToInsert.length > 0) {
      await pnaeDb.from('pnae_tomada_preco_respostas').insert(respsToInsert as any);
    }

    toast({ title: 'Cotação enviada com sucesso!' });
    setSubmitting(false);
    setDetailOpen(false);
    fetchTomadas();
  };

  const handleEncerrar = async () => {
    if (!selectedTomada) return;
    await pnaeDb
      .from('pnae_tomada_precos')
      .update({ status: 'encerrada' } as any)
      .eq('id', selectedTomada.id);
    toast({ title: 'Tomada de preço encerrada' });
    setDetailOpen(false);
    fetchTomadas();
  };

  const addItem = () => {
    setItens([...itens, { nome_produto: '', quantidade: '', unidade: 'kg', especificacao: '' }]);
  };

  const removeItem = (index: number) => {
    setItens(itens.filter((_, i) => i !== index));
  };

  const updateItem = (index: number, field: string, value: string) => {
    setItens(itens.map((item, i) => i === index ? { ...item, [field]: value } : item));
  };

  // Calculate average prices per item
  const getPrecoMedio = (itemId: string) => {
    const itemResps = respostas.filter(r => r.item_id === itemId);
    if (itemResps.length === 0) return null;
    const total = itemResps.reduce((s, r) => s + Number(r.preco_ofertado), 0);
    return total / itemResps.length;
  };

  const totalTomadas = tomadas.length;
  const abertas = tomadas.filter(t => t.status === 'aberta').length;
  const encerradas = tomadas.filter(t => t.status === 'encerrada').length;

  return (
    <>
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-3xl font-bold tracking-tight">Tomada de Preço</h1>
            <p className="text-muted-foreground">
              {isPrefeitura()
                ? 'Solicite cotações de preços às cooperativas para formação de preço médio'
                : 'Responda às solicitações de cotação das prefeituras'}
            </p>
          </div>
          {isPrefeitura() && (
            <Button onClick={() => setCreateOpen(true)}>
              <Plus className="h-4 w-4 mr-2" /> Nova Tomada de Preço
            </Button>
          )}
        </div>

        {/* Summary */}
        <div className="grid grid-cols-3 gap-4">
          <Card>
            <CardContent className="pt-4 pb-3">
              <div className="flex items-center gap-2">
                <Scale className="h-4 w-4 text-muted-foreground" />
                <div>
                  <p className="text-2xl font-bold">{totalTomadas}</p>
                  <p className="text-xs text-muted-foreground">Total</p>
                </div>
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="pt-4 pb-3">
              <div className="flex items-center gap-2">
                <Clock className="h-4 w-4 text-primary" />
                <div>
                  <p className="text-2xl font-bold text-primary">{abertas}</p>
                  <p className="text-xs text-muted-foreground">Abertas</p>
                </div>
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="pt-4 pb-3">
              <div className="flex items-center gap-2">
                <CheckCircle className="h-4 w-4 text-muted-foreground" />
                <div>
                  <p className="text-2xl font-bold">{encerradas}</p>
                  <p className="text-xs text-muted-foreground">Encerradas</p>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* List */}
        <Card>
          <CardHeader>
            <CardTitle>Tomadas de Preço</CardTitle>
          </CardHeader>
          <CardContent>
            {loading ? (
              <p className="text-sm text-muted-foreground">Carregando...</p>
            ) : tomadas.length === 0 ? (
              <div className="text-center py-12">
                <Scale className="h-12 w-12 text-muted-foreground/30 mx-auto mb-3" />
                <p className="text-sm text-muted-foreground">Nenhuma tomada de preço criada.</p>
              </div>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Título</TableHead>
                    <TableHead>Data Limite</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Criação</TableHead>
                    <TableHead className="text-right">Ações</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {tomadas.map(t => (
                    <TableRow key={t.id}>
                      <TableCell className="font-medium">{t.titulo}</TableCell>
                      <TableCell>{format(new Date(t.data_limite), 'dd/MM/yyyy')}</TableCell>
                      <TableCell>
                        <Badge variant={t.status === 'aberta' ? 'default' : 'secondary'}>
                          {t.status === 'aberta' ? 'Aberta' : 'Encerrada'}
                        </Badge>
                      </TableCell>
                      <TableCell>{format(new Date(t.created_at), 'dd/MM/yyyy')}</TableCell>
                      <TableCell className="text-right">
                        <Button variant="ghost" size="sm" onClick={() => openDetail(t)}>
                          <Eye className="h-4 w-4 mr-1" />
                          {isCooperativa() && t.status === 'aberta' ? 'Responder' : 'Detalhes'}
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Create Modal */}
      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="max-w-2xl max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Nova Tomada de Preço</DialogTitle>
            <DialogDescription>Defina os produtos para cotação junto às cooperativas</DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div>
              <Label>Título *</Label>
              <Input
                placeholder="Ex: Cotação Merenda Escolar - Março 2026"
                value={form.titulo}
                onChange={e => setForm(f => ({ ...f, titulo: e.target.value }))}
              />
            </div>
            <div>
              <Label>Descrição</Label>
              <Textarea
                placeholder="Detalhes sobre esta tomada de preço..."
                value={form.descricao}
                onChange={e => setForm(f => ({ ...f, descricao: e.target.value }))}
              />
            </div>
            <div>
              <Label>Data Limite para Respostas *</Label>
              <Input
                type="date"
                value={form.data_limite}
                onChange={e => setForm(f => ({ ...f, data_limite: e.target.value }))}
              />
            </div>

            <div className="border-t pt-4">
              <div className="flex items-center justify-between mb-3">
                <Label className="text-base font-semibold">Itens para Cotação</Label>
                <Button type="button" variant="outline" size="sm" onClick={addItem}>
                  <Plus className="h-3 w-3 mr-1" /> Adicionar Item
                </Button>
              </div>

              <div className="space-y-3">
                {itens.map((item, i) => (
                  <div key={i} className="grid grid-cols-12 gap-2 items-end">
                    <div className="col-span-4">
                      {i === 0 && <Label className="text-xs">Produto</Label>}
                      <Input
                        placeholder="Nome do produto"
                        value={item.nome_produto}
                        onChange={e => updateItem(i, 'nome_produto', e.target.value)}
                      />
                    </div>
                    <div className="col-span-2">
                      {i === 0 && <Label className="text-xs">Quantidade</Label>}
                      <Input
                        type="number"
                        placeholder="0"
                        value={item.quantidade}
                        onChange={e => updateItem(i, 'quantidade', e.target.value)}
                      />
                    </div>
                    <div className="col-span-2">
                      {i === 0 && <Label className="text-xs">Unidade</Label>}
                      <Select value={item.unidade} onValueChange={v => updateItem(i, 'unidade', v)}>
                        <SelectTrigger><SelectValue /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="kg">kg</SelectItem>
                          <SelectItem value="un">un</SelectItem>
                          <SelectItem value="l">litro</SelectItem>
                          <SelectItem value="dz">dúzia</SelectItem>
                          <SelectItem value="maço">maço</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="col-span-3">
                      {i === 0 && <Label className="text-xs">Especificação</Label>}
                      <Input
                        placeholder="Detalhes..."
                        value={item.especificacao}
                        onChange={e => updateItem(i, 'especificacao', e.target.value)}
                      />
                    </div>
                    <div className="col-span-1">
                      {itens.length > 1 && (
                        <Button variant="ghost" size="icon" onClick={() => removeItem(i)} className="h-10 w-10">
                          <Trash2 className="h-4 w-4 text-destructive" />
                        </Button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setCreateOpen(false)}>Cancelar</Button>
            <Button onClick={handleCreate} disabled={submitting}>
              <Send className="h-4 w-4 mr-2" />
              {submitting ? 'Criando...' : 'Criar e Notificar'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Detail / Response Modal */}
      <Dialog open={detailOpen} onOpenChange={setDetailOpen}>
        <DialogContent className="max-w-4xl max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{selectedTomada?.titulo}</DialogTitle>
            <DialogDescription>
              {selectedTomada?.descricao || 'Tomada de preço'} — Limite: {selectedTomada && format(new Date(selectedTomada.data_limite), 'dd/MM/yyyy')}
            </DialogDescription>
          </DialogHeader>

          {selectedTomada && (
            <div className="space-y-6">
              {/* Items table with average prices (prefeitura view) */}
              {isPrefeitura() && (
                <>
                  <div>
                    <h4 className="font-semibold text-sm mb-3 flex items-center gap-2">
                      <DollarSign className="h-4 w-4" /> Itens e Preço Médio
                    </h4>
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Produto</TableHead>
                          <TableHead>Quantidade</TableHead>
                          <TableHead>Unidade</TableHead>
                          <TableHead>Cotações</TableHead>
                          <TableHead>Preço Médio</TableHead>
                          <TableHead>Valor Total Estimado</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {tomadaItens.map(item => {
                          const pm = getPrecoMedio(item.id);
                          const cotacoes = respostas.filter(r => r.item_id === item.id).length;
                          return (
                            <TableRow key={item.id}>
                              <TableCell className="font-medium">{item.nome_produto}</TableCell>
                              <TableCell>{Number(item.quantidade).toLocaleString('pt-BR')}</TableCell>
                              <TableCell>{item.unidade}</TableCell>
                              <TableCell>
                                <Badge variant="outline">{cotacoes} resposta(s)</Badge>
                              </TableCell>
                              <TableCell className="font-bold">
                                {pm !== null
                                  ? pm.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
                                  : '—'}
                              </TableCell>
                              <TableCell>
                                {pm !== null
                                  ? (pm * Number(item.quantidade)).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
                                  : '—'}
                              </TableCell>
                            </TableRow>
                          );
                        })}
                      </TableBody>
                    </Table>
                  </div>

                  {/* Responses by cooperativa */}
                  {respostas.length > 0 && (
                    <div>
                      <h4 className="font-semibold text-sm mb-3 flex items-center gap-2">
                        <Users className="h-4 w-4" /> Respostas por Cooperativa
                      </h4>
                      <Table>
                        <TableHeader>
                          <TableRow>
                            <TableHead>Cooperativa</TableHead>
                            <TableHead>Produto</TableHead>
                            <TableHead>Preço Ofertado</TableHead>
                            <TableHead>Observação</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {respostas.map(r => {
                            const item = tomadaItens.find(i => i.id === r.item_id);
                            return (
                              <TableRow key={r.id}>
                                <TableCell className="font-medium">{r.cooperativa_nome}</TableCell>
                                <TableCell>{item?.nome_produto || '—'}</TableCell>
                                <TableCell>
                                  {Number(r.preco_ofertado).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}
                                </TableCell>
                                <TableCell className="text-sm text-muted-foreground">{r.observacao || '—'}</TableCell>
                              </TableRow>
                            );
                          })}
                        </TableBody>
                      </Table>
                    </div>
                  )}

                  {selectedTomada.status === 'aberta' && (
                    <DialogFooter>
                      <Button variant="destructive" size="sm" onClick={handleEncerrar}>
                        Encerrar Tomada de Preço
                      </Button>
                    </DialogFooter>
                  )}
                </>
              )}

              {/* Cooperativa response form */}
              {isCooperativa() && selectedTomada.status === 'aberta' && (
                <div>
                  <h4 className="font-semibold text-sm mb-3">Informe seus preços</h4>
                  <div className="space-y-3">
                    {tomadaItens.map(item => (
                      <div key={item.id} className="grid grid-cols-12 gap-3 items-end border-b pb-3">
                        <div className="col-span-4">
                          <Label className="text-xs text-muted-foreground">Produto</Label>
                          <p className="font-medium text-sm">{item.nome_produto}</p>
                          <p className="text-xs text-muted-foreground">{Number(item.quantidade)} {item.unidade}</p>
                        </div>
                        <div className="col-span-3">
                          <Label className="text-xs">Preço por {item.unidade} (R$)</Label>
                          <Input
                            type="number"
                            step="0.01"
                            placeholder="0,00"
                            value={respostaValues[item.id]?.preco || ''}
                            onChange={e => setRespostaValues(v => ({
                              ...v,
                              [item.id]: { ...v[item.id], preco: e.target.value }
                            }))}
                          />
                        </div>
                        <div className="col-span-5">
                          <Label className="text-xs">Observação</Label>
                          <Input
                            placeholder="Ex: produção orgânica..."
                            value={respostaValues[item.id]?.obs || ''}
                            onChange={e => setRespostaValues(v => ({
                              ...v,
                              [item.id]: { ...v[item.id], obs: e.target.value }
                            }))}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                  <DialogFooter className="mt-4">
                    <Button onClick={handleSubmitResposta} disabled={submitting}>
                      <Send className="h-4 w-4 mr-2" />
                      {submitting ? 'Enviando...' : 'Enviar Cotação'}
                    </Button>
                  </DialogFooter>
                </div>
              )}

              {/* Cooperativa: read-only when closed */}
              {isCooperativa() && selectedTomada.status !== 'aberta' && (
                <div className="text-center py-6">
                  <p className="text-sm text-muted-foreground">Esta tomada de preço foi encerrada.</p>
                </div>
              )}
            </div>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
};

export default PnaeTomadaPreco;
