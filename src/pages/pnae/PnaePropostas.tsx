import { pnaeDb, invokePnae } from '@/lib/pnaeDb';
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
import { Search, Eye, Plus, Send, CheckCircle, XCircle, Clock, FileText, Download, Upload } from 'lucide-react';
import { format } from 'date-fns';

interface Proposta {
  id: string;
  edital_id: string;
  cooperativa_id: string;
  status: string;
  observacoes: string | null;
  created_at: string;
  updated_at: string;
  edital_titulo?: string;
  edital_numero?: string;
  cooperativa_nome?: string;
  assinado_por?: string;
  assinado_em?: string;
}

interface PropostaItem {
  id: string;
  proposta_id: string;
  edital_item_id: string;
  quantidade_ofertada: number;
  preco_ofertado: number;
  nome_produto?: string;
  quantidade_demandada?: number;
  unidade?: string;
  preco_teto?: number;
}

interface EditalAberto {
  id: string;
  titulo: string;
  numero_edital: string | null;
  data_fechamento: string;
}

interface EditalItem {
  id: string;
  nome_produto: string;
  quantidade: number;
  unidade: string;
  preco_teto: number;
  especificacao: string | null;
}

const PnaePropostas = () => {
  const { pnaeUser, isPrefeitura, isCooperativa } = usePnaeAuth();
  const [propostas, setPropostas] = useState<Proposta[]>([]);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('todos');
  const [loading, setLoading] = useState(true);

  const [createOpen, setCreateOpen] = useState(false);
  const [editaisAbertos, setEditaisAbertos] = useState<EditalAberto[]>([]);
  const [selectedEditalId, setSelectedEditalId] = useState('');
  const [editalItens, setEditalItens] = useState<EditalItem[]>([]);
  const [ofertaItens, setOfertaItens] = useState<Record<string, { quantidade: number; preco: number }>>({});
  const [observacoes, setObservacoes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [cooperativaId, setCooperativaId] = useState<string | null>(null);

  const [detailOpen, setDetailOpen] = useState(false);
  const [selectedProposta, setSelectedProposta] = useState<Proposta | null>(null);
  const [propostaItens, setPropostaItens] = useState<PropostaItem[]>([]);
  const [propostaDocs, setPropostaDocs] = useState<any[]>([]);

  useEffect(() => {
    if (pnaeUser) {
      fetchPropostas();
      if (isCooperativa()) fetchCooperativaId();
    }
  }, [pnaeUser]);

  const fetchCooperativaId = async () => {
    const { data } = await pnaeDb
      .from('pnae_cooperativas')
      .select('id')
      .eq('email', pnaeUser!.email)
      .eq('status_homologacao', 'homologada')
      .maybeSingle();
    if (data) setCooperativaId(data.id);
  };

  const fetchPropostas = async () => {
    try {
      if (isPrefeitura()) {
        const { data, error } = await invokePnae('pnae-propostas', {
          body: { action: 'list-by-prefeitura', prefeitura_id: pnaeUser!.prefeitura_id },
        });
        if (error) console.error('Error fetching propostas for prefeitura:', error);
        setPropostas(data?.propostas || []);
      } else if (isCooperativa()) {
        const { data: myCoop } = await pnaeDb
          .from('pnae_cooperativas')
          .select('id')
          .eq('email', pnaeUser!.email)
          .maybeSingle();
        if (myCoop) {
          const { data, error } = await invokePnae('pnae-propostas', {
            body: { action: 'list-by-cooperativa', cooperativa_id: myCoop.id },
          });
          if (error) console.error('Error fetching propostas for coop:', error);
          setPropostas(data?.propostas || []);
        } else {
          setPropostas([]);
        }
      } else {
        const { data: rawPropostas } = await pnaeDb
          .from('pnae_propostas')
          .select('*')
          .order('created_at', { ascending: false });
        if (!rawPropostas) { setPropostas([]); setLoading(false); return; }
        const editalIds = [...new Set(rawPropostas.map(p => p.edital_id))];
        const coopIds = [...new Set(rawPropostas.map(p => p.cooperativa_id))];
        const [editaisRes, coopsRes] = await Promise.all([
          editalIds.length > 0 ? pnaeDb.from('pnae_editais').select('id, titulo, numero_edital').in('id', editalIds) : { data: [] },
          coopIds.length > 0 ? pnaeDb.from('pnae_cooperativas').select('id, nome').in('id', coopIds) : { data: [] },
        ]);
        const editaisMap = new Map<string, any>((editaisRes.data || []).map((e: any) => [e.id, e]));
        const coopsMap = new Map<string, any>((coopsRes.data || []).map((c: any) => [c.id, c]));
        setPropostas(rawPropostas.map(p => ({
          ...p,
          edital_titulo: editaisMap.get(p.edital_id)?.titulo || '—',
          edital_numero: editaisMap.get(p.edital_id)?.numero_edital || '',
          cooperativa_nome: coopsMap.get(p.cooperativa_id)?.nome || '—',
        })));
      }
    } catch (err) {
      console.error('Error fetching propostas:', err);
    } finally {
      setLoading(false);
    }
  };

  const filtered = propostas.filter(p => {
    const matchSearch = !search ||
      p.edital_titulo?.toLowerCase().includes(search.toLowerCase()) ||
      p.cooperativa_nome?.toLowerCase().includes(search.toLowerCase());
    const matchStatus = statusFilter === 'todos' || p.status === statusFilter;
    return matchSearch && matchStatus;
  });

  const openCreate = async () => {
    if (!cooperativaId) {
      toast({ title: 'Sua cooperativa precisa estar homologada para enviar propostas', variant: 'destructive' });
      return;
    }
    const { data: vinculos } = await pnaeDb
      .from('pnae_cooperativa_prefeitura')
      .select('prefeitura_id')
      .eq('cooperativa_id', cooperativaId);
    const linkedPrefIds = (vinculos || []).map(v => v.prefeitura_id);
    const { data } = await pnaeDb
      .from('pnae_editais')
      .select('id, titulo, numero_edital, data_fechamento, prefeitura_id')
      .eq('status', 'aberto')
      .gte('data_fechamento', new Date().toISOString().split('T')[0]);
    const filteredEditais = (data || []).filter((e: any) =>
      linkedPrefIds.length === 0 || !e.prefeitura_id || linkedPrefIds.includes(e.prefeitura_id)
    );
    setEditaisAbertos(filteredEditais);
    setSelectedEditalId('');
    setEditalItens([]);
    setOfertaItens({});
    setObservacoes('');
    setCreateOpen(true);
  };

  const onEditalSelect = async (editalId: string) => {
    setSelectedEditalId(editalId);
    const { data } = await pnaeDb.from('pnae_edital_itens').select('*').eq('edital_id', editalId);
    setEditalItens(data || []);
    const defaults: Record<string, { quantidade: number; preco: number }> = {};
    (data || []).forEach(item => {
      defaults[item.id] = { quantidade: 0, preco: 0 };
    });
    setOfertaItens(defaults);
  };

  const updateOferta = (itemId: string, field: 'quantidade' | 'preco', value: number) => {
    setOfertaItens(prev => ({ ...prev, [itemId]: { ...prev[itemId], [field]: value } }));
  };

  const handleSubmit = async () => {
    if (!cooperativaId || !selectedEditalId) return;
    const itensToSubmit = Object.entries(ofertaItens).filter(([_, v]) => v.quantidade > 0 && v.preco > 0);
    if (itensToSubmit.length === 0) {
      toast({ title: 'Preencha pelo menos um item com quantidade e preço', variant: 'destructive' });
      return;
    }
    for (const [itemId, oferta] of itensToSubmit) {
      const editalItem = editalItens.find(i => i.id === itemId);
      if (editalItem && oferta.preco > Number(editalItem.preco_teto)) {
        toast({ title: `Preço de ${editalItem.nome_produto} excede o teto de R$ ${Number(editalItem.preco_teto).toFixed(2)}`, variant: 'destructive' });
        return;
      }
    }
    setSubmitting(true);
    const { data: proposta, error } = await pnaeDb.from('pnae_propostas').insert({
      edital_id: selectedEditalId,
      cooperativa_id: cooperativaId,
      status: 'enviada',
      observacoes: observacoes || null,
    } as any).select().single();
    if (error || !proposta) {
      toast({ title: 'Erro ao criar proposta', description: error?.message, variant: 'destructive' });
      setSubmitting(false);
      return;
    }
    const batch = itensToSubmit.map(([editalItemId, oferta]) => ({
      proposta_id: proposta.id,
      edital_item_id: editalItemId,
      quantidade_ofertada: oferta.quantidade,
      preco_ofertado: oferta.preco,
    }));
    const { error: itensError } = await pnaeDb.from('pnae_proposta_itens').insert(batch);
    if (itensError) {
      toast({ title: 'Proposta criada mas erro nos itens', description: itensError.message, variant: 'destructive' });
    } else {
      toast({ title: 'Proposta enviada com sucesso!' });
    }
    setCreateOpen(false);
    setSubmitting(false);
    fetchPropostas();
  };

  const openDetail = async (proposta: Proposta) => {
    setSelectedProposta(proposta);
    const docsRes = await invokePnae('pnae-propostas', {
      body: { action: 'list-documentos', proposta_id: proposta.id },
    });
    setPropostaDocs(docsRes.data?.documentos || []);

    // Use pre-loaded itens from edge function (already includes pnae_edital_itens join)
    const preLoadedItens = (proposta as any).itens;
    if (preLoadedItens && preLoadedItens.length > 0) {
      setPropostaItens(preLoadedItens.map((i: any) => ({
        ...i,
        nome_produto: i.pnae_edital_itens?.nome_produto || i.nome_produto || '—',
        quantidade_demandada: i.pnae_edital_itens?.quantidade || i.quantidade_demandada,
        unidade: i.pnae_edital_itens?.unidade || i.unidade || 'kg',
        preco_teto: i.pnae_edital_itens?.preco_teto || i.preco_teto,
      })));
    } else {
      setPropostaItens([]);
    }
    setDetailOpen(true);
  };

  const handleUpdateStatus = async (status: string) => {
    if (!selectedProposta) return;
    const { data, error } = await invokePnae('pnae-propostas', {
      body: { action: 'update-status', proposta_id: selectedProposta.id, status },
    });
    if (error || data?.error) {
      toast({ title: data?.error || 'Erro ao atualizar status', variant: 'destructive' });
      return;
    }
    toast({ title: `Proposta ${status === 'aceita' ? 'aceita' : status === 'rejeitada' ? 'rejeitada' : 'atualizada'}!` });
    setDetailOpen(false);
    fetchPropostas();
  };

  const handleElaborarContrato = async () => {
    if (!selectedProposta) return;
    setSubmitting(true);
    const { data, error } = await invokePnae('pnae-contratos', {
      body: { action: 'create-from-proposta', proposta_id: selectedProposta.id },
    });
    setSubmitting(false);
    if (error || data?.error) {
      toast({ title: data?.error || 'Erro ao criar contrato', variant: 'destructive' });
      return;
    }
    if (data?.already_exists) {
      toast({ title: 'Já existe um contrato para esta proposta. Acesse a aba Contratos.' });
    } else {
      toast({ title: 'Contrato criado como rascunho! Acesse a aba Contratos para editá-lo.' });
    }
    setDetailOpen(false);
  };

  const statusBadge = (status: string) => {
    const map: Record<string, { variant: 'default' | 'secondary' | 'destructive' | 'outline'; label: string }> = {
      rascunho: { variant: 'secondary', label: 'Rascunho' },
      enviada: { variant: 'outline', label: 'Enviada' },
      em_analise: { variant: 'outline', label: 'Em Análise' },
      aceita: { variant: 'default', label: 'Aceita' },
      rejeitada: { variant: 'destructive', label: 'Rejeitada' },
    };
    const config = map[status] || { variant: 'secondary' as const, label: status };
    return <Badge variant={config.variant}>{config.label}</Badge>;
  };

  const totalProposta = (itens: PropostaItem[]) =>
    itens.reduce((sum, i) => sum + Number(i.quantidade_ofertada) * Number(i.preco_ofertado), 0);

  return (
    <>
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-3xl font-bold tracking-tight">
              {isPrefeitura() ? 'Propostas Recebidas' : 'Minhas Propostas'}
            </h1>
            <p className="text-muted-foreground">
              {isPrefeitura()
                ? 'Analise e compare as propostas das cooperativas'
                : 'Envie propostas para os editais abertos'}
            </p>
          </div>
          {isCooperativa() && (
            <Button onClick={openCreate}>
              <Plus className="h-4 w-4 mr-1" /> Nova Proposta
            </Button>
          )}
        </div>

        {isPrefeitura() && (
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            {[
              { label: 'Enviadas', count: propostas.filter(p => p.status === 'enviada').length, color: 'text-blue-500' },
              { label: 'Em Análise', count: propostas.filter(p => p.status === 'em_analise').length, color: 'text-yellow-500' },
              { label: 'Aceitas', count: propostas.filter(p => p.status === 'aceita').length, color: 'text-primary' },
              { label: 'Rejeitadas', count: propostas.filter(p => p.status === 'rejeitada').length, color: 'text-destructive' },
            ].map(s => (
              <Card key={s.label}>
                <CardContent className="pt-4 pb-3 text-center">
                  <p className={`text-2xl font-bold ${s.color}`}>{s.count}</p>
                  <p className="text-xs text-muted-foreground">{s.label}</p>
                </CardContent>
              </Card>
            ))}
          </div>
        )}

        <Card>
          <CardHeader>
            <div className="flex flex-col sm:flex-row gap-4 items-start sm:items-center justify-between">
              <CardTitle>Propostas</CardTitle>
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
                    <SelectItem value="enviada">Enviada</SelectItem>
                    <SelectItem value="em_analise">Em Análise</SelectItem>
                    <SelectItem value="aceita">Aceita</SelectItem>
                    <SelectItem value="rejeitada">Rejeitada</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
          </CardHeader>
          <CardContent>
            {loading ? (
              <p className="text-sm text-muted-foreground">Carregando...</p>
            ) : filtered.length === 0 ? (
              <p className="text-sm text-muted-foreground">Nenhuma proposta encontrada.</p>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Edital</TableHead>
                    {isPrefeitura() && <TableHead>Cooperativa</TableHead>}
                    <TableHead>Data Envio</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="text-right">Ações</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filtered.map(p => (
                    <TableRow key={p.id}>
                      <TableCell className="font-medium">
                        <div>
                          <p>{p.edital_titulo}</p>
                          {p.edital_numero && <p className="text-xs text-muted-foreground">Nº {p.edital_numero}</p>}
                        </div>
                      </TableCell>
                      {isPrefeitura() && <TableCell>{p.cooperativa_nome}</TableCell>}
                      <TableCell>{format(new Date(p.created_at), 'dd/MM/yyyy')}</TableCell>
                      <TableCell>{statusBadge(p.status)}</TableCell>
                      <TableCell className="text-right">
                        <Button variant="ghost" size="sm" onClick={() => openDetail(p)}>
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
      </div>

      {/* Create Proposal Modal */}
      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="max-w-3xl max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Nova Proposta</DialogTitle>
            <DialogDescription>Selecione um edital aberto e preencha sua oferta</DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div>
              <Label>Edital *</Label>
              <Select value={selectedEditalId} onValueChange={onEditalSelect}>
                <SelectTrigger>
                  <SelectValue placeholder="Selecione um edital..." />
                </SelectTrigger>
                <SelectContent>
                  {editaisAbertos.map(e => (
                    <SelectItem key={e.id} value={e.id}>
                      {e.titulo} {e.numero_edital ? `(Nº ${e.numero_edital})` : ''} — até {format(new Date(e.data_fechamento), 'dd/MM/yyyy')}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            {editalItens.length > 0 && (
              <div>
                <h4 className="font-semibold mb-3 text-sm">Itens do Edital — Preencha sua oferta</h4>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Produto</TableHead>
                      <TableHead>Demanda</TableHead>
                      <TableHead>Preço Teto</TableHead>
                      <TableHead>Sua Qtd</TableHead>
                      <TableHead>Seu Preço (R$)</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {editalItens.map(item => (
                      <TableRow key={item.id}>
                        <TableCell>
                          <div>
                            <p className="font-medium">{item.nome_produto}</p>
                            {item.especificacao && <p className="text-xs text-muted-foreground">{item.especificacao}</p>}
                          </div>
                        </TableCell>
                        <TableCell>{Number(item.quantidade)} {item.unidade}</TableCell>
                        <TableCell>R$ {Number(item.preco_teto).toFixed(2)}</TableCell>
                        <TableCell>
                          <Input
                            type="number"
                            min={0}
                            max={Number(item.quantidade)}
                            className="w-24"
                            value={ofertaItens[item.id]?.quantidade || ''}
                            onChange={e => updateOferta(item.id, 'quantidade', Number(e.target.value))}
                          />
                        </TableCell>
                        <TableCell>
                          <Input
                            type="number"
                            min={0}
                            step={0.01}
                            max={Number(item.preco_teto)}
                            className="w-28"
                            value={ofertaItens[item.id]?.preco || ''}
                            onChange={e => updateOferta(item.id, 'preco', Number(e.target.value))}
                          />
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            )}
            <div>
              <Label>Observações</Label>
              <Textarea
                value={observacoes}
                onChange={e => setObservacoes(e.target.value)}
                rows={2}
                placeholder="Informações adicionais sobre a proposta..."
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setCreateOpen(false)}>Cancelar</Button>
            <Button onClick={handleSubmit} disabled={submitting || !selectedEditalId}>
              <Send className="h-4 w-4 mr-1" /> Enviar Proposta
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Detail Modal */}
      <Dialog open={detailOpen} onOpenChange={setDetailOpen}>
        <DialogContent className="max-w-2xl max-h-[80vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Proposta — {selectedProposta?.edital_titulo}</DialogTitle>
            <DialogDescription>
              {isPrefeitura() ? `Cooperativa: ${selectedProposta?.cooperativa_nome}` : `Edital: ${selectedProposta?.edital_numero || selectedProposta?.edital_titulo}`}
            </DialogDescription>
          </DialogHeader>

          {selectedProposta && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-4 text-sm">
                <div><span className="text-muted-foreground">Status:</span> {statusBadge(selectedProposta.status)}</div>
                <div><span className="text-muted-foreground">Enviada em:</span> {format(new Date(selectedProposta.created_at), 'dd/MM/yyyy HH:mm')}</div>
                {selectedProposta.observacoes && (
                  <div className="col-span-2"><span className="text-muted-foreground">Observações:</span> {selectedProposta.observacoes}</div>
                )}
              </div>

              <div>
                <h4 className="font-semibold mb-2">Itens da Proposta</h4>
                {propostaItens.length === 0 ? (
                  <p className="text-sm text-muted-foreground">Nenhum item.</p>
                ) : (
                  <>
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Produto</TableHead>
                          <TableHead>Demanda</TableHead>
                          <TableHead>Ofertado</TableHead>
                          <TableHead>Preço Teto</TableHead>
                          <TableHead>Preço Ofertado</TableHead>
                          <TableHead>Subtotal</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {propostaItens.map(i => (
                          <TableRow key={i.id}>
                            <TableCell className="font-medium">{i.nome_produto}</TableCell>
                            <TableCell>{i.quantidade_demandada} {i.unidade}</TableCell>
                            <TableCell>{Number(i.quantidade_ofertada)} {i.unidade}</TableCell>
                            <TableCell>R$ {Number(i.preco_teto || 0).toFixed(2)}</TableCell>
                            <TableCell>R$ {Number(i.preco_ofertado).toFixed(2)}</TableCell>
                            <TableCell className="font-medium">
                              R$ {(Number(i.quantidade_ofertada) * Number(i.preco_ofertado)).toFixed(2)}
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                    <div className="text-right mt-2">
                      <span className="text-sm text-muted-foreground">Total: </span>
                      <span className="font-bold">R$ {totalProposta(propostaItens).toFixed(2)}</span>
                    </div>
                  </>
                )}
              </div>

              {/* Signature info */}
              {(selectedProposta as any).assinado_por && (
                <div className="border rounded-md p-3 text-sm bg-muted/30">
                  <h4 className="font-semibold mb-1">Assinatura</h4>
                  <p><span className="text-muted-foreground">Assinado por:</span> {(selectedProposta as any).assinado_por}</p>
                  {(selectedProposta as any).assinado_em && (
                    <p><span className="text-muted-foreground">Data:</span> {format(new Date((selectedProposta as any).assinado_em), 'dd/MM/yyyy HH:mm')}</p>
                  )}
                </div>
              )}

              {/* Attached documents */}
              {propostaDocs.length > 0 && (
                <div>
                  <h4 className="font-semibold mb-2">Documentos Anexados</h4>
                  <div className="border rounded-md divide-y">
                    {propostaDocs.map((doc: any) => (
                      <div key={doc.id} className="flex items-center justify-between p-3 text-sm">
                        <div>
                          <p className="font-medium">{doc.nome_arquivo}</p>
                          <p className="text-xs text-muted-foreground">{doc.tipo_documento}</p>
                        </div>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={async () => {
                            const { data, error } = await supabase.storage
                              .from('pnae-documents')
                              .createSignedUrl(doc.file_path, 3600);
                            if (data?.signedUrl) {
                              window.open(data.signedUrl, '_blank');
                            } else {
                              toast({ title: 'Erro ao gerar link do documento', variant: 'destructive' });
                            }
                          }}
                        >
                          <Download className="h-4 w-4 mr-1" /> Baixar
                        </Button>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Prefeitura Actions */}
              {isPrefeitura() && (
                <DialogFooter className="gap-2">
                  {!['aceita', 'rejeitada'].includes(selectedProposta.status) && (
                    <>
                      {selectedProposta.status === 'enviada' && (
                        <Button variant="outline" onClick={() => handleUpdateStatus('em_analise')}>
                          <Clock className="h-4 w-4 mr-1" /> Marcar Em Análise
                        </Button>
                      )}
                      <Button variant="destructive" onClick={() => handleUpdateStatus('rejeitada')}>
                        <XCircle className="h-4 w-4 mr-1" /> Rejeitar
                      </Button>
                      <Button onClick={() => handleUpdateStatus('aceita')}>
                        <CheckCircle className="h-4 w-4 mr-1" /> Aceitar
                      </Button>
                    </>
                  )}
                  {selectedProposta.status === 'aceita' && (
                    <Button onClick={handleElaborarContrato} disabled={submitting}>
                      <FileText className="h-4 w-4 mr-1" /> Elaborar Contrato
                    </Button>
                  )}
                </DialogFooter>
              )}
            </div>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
};

export default PnaePropostas;
