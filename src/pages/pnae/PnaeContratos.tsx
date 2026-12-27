import { pnaeDb, invokePnae } from '@/lib/pnaeDb';
import React, { useEffect, useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Progress } from '@/components/ui/progress';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { supabase } from '@/integrations/supabase/client';
import { usePnaeAuth } from '@/contexts/PnaeAuthContext';
import { toast } from '@/hooks/use-toast';
import { Search, Eye, FileText, Truck, CheckCircle, Clock, AlertTriangle, Package, Plus, DollarSign, Download, Send, Edit, Upload } from 'lucide-react';
import { generateContractTemplatePDF } from '@/utils/contractTemplatePrint';
import { format } from 'date-fns';

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL as string;

interface Contrato {
  id: string;
  proposta_id: string;
  edital_id: string;
  cooperativa_id: string;
  status: string;
  total_contratado: number;
  total_entregue: number;
  numero_contrato?: string;
  objeto?: string;
  vigencia_inicio?: string;
  vigencia_fim?: string;
  observacoes?: string;
  assinado_cooperativa_por?: string;
  assinado_cooperativa_em?: string;
  assinado_prefeitura_por?: string;
  assinado_prefeitura_em?: string;
  documento_path?: string;
  created_at: string;
  updated_at: string;
  edital_titulo?: string;
  edital_numero?: string;
  cooperativa_nome?: string;
  cooperativa_cnpj?: string;
}

interface Entrega {
  id: string;
  contrato_id: string;
  data_entrega: string;
  quantidade: number;
  observacao: string | null;
  guia_file_path: string | null;
  created_at: string;
}

interface ContratoItem {
  id: string;
  nome_produto: string;
  quantidade_ofertada: number;
  preco_ofertado: number;
  unidade: string;
  quantidade_demandada?: number;
}

const PnaeContratos = () => {
  const { pnaeUser, isPrefeitura, isCooperativa } = usePnaeAuth();
  const [contratos, setContratos] = useState<Contrato[]>([]);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('todos');
  const [loading, setLoading] = useState(true);

  const [detailOpen, setDetailOpen] = useState(false);
  const [selectedContrato, setSelectedContrato] = useState<Contrato | null>(null);
  const [contratoItens, setContratoItens] = useState<ContratoItem[]>([]);
  const [entregas, setEntregas] = useState<Entrega[]>([]);

  // Edit draft
  const [editOpen, setEditOpen] = useState(false);
  const [editForm, setEditForm] = useState({
    numero_contrato: '',
    objeto: '',
    vigencia_inicio: '',
    vigencia_fim: '',
    observacoes: '',
    assinado_prefeitura_por: '',
  });

  // Delivery
  const [entregaOpen, setEntregaOpen] = useState(false);
  const [entregaForm, setEntregaForm] = useState({ data_entrega: '', quantidade: '', observacao: '' });
  const [submitting, setSubmitting] = useState(false);

  // Cooperative sign
  const [signOpen, setSignOpen] = useState(false);
  const [signName, setSignName] = useState('');
  const [uploading, setUploading] = useState(false);
  const [editDocumentoPath, setEditDocumentoPath] = useState<string | null>(null);

  useEffect(() => {
    if (pnaeUser) fetchContratos();
  }, [pnaeUser]);

  const fetchContratos = async () => {
    try {
      const body: any = { action: 'list' };
      if (isPrefeitura()) {
        body.prefeitura_id = pnaeUser!.prefeitura_id;
      } else if (isCooperativa()) {
        const { data: myCoop } = await pnaeDb
          .from('pnae_cooperativas')
          .select('id')
          .eq('email', pnaeUser!.email)
          .maybeSingle();
        if (myCoop) body.cooperativa_id = myCoop.id;
        else { setContratos([]); setLoading(false); return; }
      }

      const { data, error } = await invokePnae('pnae-contratos', { body });
      if (error) console.error('Error fetching contratos:', error);
      setContratos(data?.contratos || []);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const filtered = contratos.filter(c => {
    const matchSearch = !search ||
      c.edital_titulo?.toLowerCase().includes(search.toLowerCase()) ||
      c.cooperativa_nome?.toLowerCase().includes(search.toLowerCase()) ||
      c.numero_contrato?.toLowerCase().includes(search.toLowerCase());
    const matchStatus = statusFilter === 'todos' || c.status === statusFilter;
    return matchSearch && matchStatus;
  });

  const openDetail = async (contrato: Contrato) => {
    // Fetch full detail via edge function
    const { data } = await invokePnae('pnae-contratos', {
      body: { action: 'get-detail', contrato_id: contrato.id },
    });

    if (data?.contrato) {
      setSelectedContrato(data.contrato);
      setContratoItens(data.itens || []);
    } else {
      setSelectedContrato(contrato);
      setContratoItens([]);
    }

    // Fetch entregas
    const { data: entregasData } = await pnaeDb
      .from('pnae_entregas')
      .select('*')
      .eq('contrato_id', contrato.id)
      .order('data_entrega', { ascending: false });
    setEntregas(entregasData || []);
    setDetailOpen(true);
  };

  const openEdit = () => {
    if (!selectedContrato) return;
    setEditForm({
      numero_contrato: selectedContrato.numero_contrato || '',
      objeto: selectedContrato.objeto || '',
      vigencia_inicio: selectedContrato.vigencia_inicio || '',
      vigencia_fim: selectedContrato.vigencia_fim || '',
      observacoes: selectedContrato.observacoes || '',
      assinado_prefeitura_por: selectedContrato.assinado_prefeitura_por || '',
    });
    setEditDocumentoPath(selectedContrato.documento_path || null);
    setEditOpen(true);
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !selectedContrato) return;
    if (file.type !== 'application/pdf') {
      toast({ title: 'Apenas arquivos PDF são permitidos', variant: 'destructive' });
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      toast({ title: 'Arquivo muito grande (máx 10MB)', variant: 'destructive' });
      return;
    }
    setUploading(true);
    const filePath = `contratos/${selectedContrato.id}-${Date.now()}.pdf`;
    const { error } = await supabase.storage.from('pnae-documents').upload(filePath, file);
    setUploading(false);
    if (error) {
      toast({ title: 'Erro no upload', description: error.message, variant: 'destructive' });
      return;
    }
    setEditDocumentoPath(filePath);
    toast({ title: 'Documento anexado!' });
    e.target.value = '';
  };

  const handleDownloadContrato = async (contratoId: string) => {
    const { data, error } = await invokePnae('pnae-contratos', {
      body: { action: 'get-document-url', contrato_id: contratoId },
    });
    if (error || data?.error) {
      toast({ title: data?.error || 'Erro ao gerar link', variant: 'destructive' });
      return;
    }
    window.open(data.url, '_blank');
  };

  const handleSaveEdit = async () => {
    if (!selectedContrato) return;
    setSubmitting(true);
    const { data, error } = await invokePnae('pnae-contratos', {
      body: {
        action: 'update',
        contrato_id: selectedContrato.id,
        ...editForm,
        documento_path: editDocumentoPath || undefined,
      },
    });
    setSubmitting(false);
    if (error || data?.error) {
      toast({ title: data?.error || 'Erro ao salvar', variant: 'destructive' });
      return;
    }
    toast({ title: 'Contrato atualizado!' });
    setEditOpen(false);
    setSelectedContrato({
      ...selectedContrato,
      ...editForm,
      documento_path: editDocumentoPath || undefined,
    });
    fetchContratos();
  };

  const handleSendToCooperative = async () => {
    if (!selectedContrato) return;
    if (!editForm.assinado_prefeitura_por && !selectedContrato.assinado_prefeitura_por) {
      toast({ title: 'Informe o nome do representante da prefeitura', variant: 'destructive' });
      return;
    }
    setSubmitting(true);
    const { data, error } = await invokePnae('pnae-contratos', {
      body: {
        action: 'send-to-cooperative',
        contrato_id: selectedContrato.id,
        assinado_prefeitura_por: editForm.assinado_prefeitura_por || selectedContrato.assinado_prefeitura_por,
      },
    });
    setSubmitting(false);
    if (error || data?.error) {
      toast({ title: data?.error || 'Erro ao enviar', variant: 'destructive' });
      return;
    }
    toast({ title: 'Contrato enviado para a cooperativa!' });
    setEditOpen(false);
    setDetailOpen(false);
    fetchContratos();
  };

  const handleSignCooperative = async () => {
    if (!selectedContrato || !signName.trim()) {
      toast({ title: 'Informe o nome do representante', variant: 'destructive' });
      return;
    }
    setSubmitting(true);
    const { data, error } = await invokePnae('pnae-contratos', {
      body: {
        action: 'sign-cooperative',
        contrato_id: selectedContrato.id,
        assinado_cooperativa_por: signName.trim(),
      },
    });
    setSubmitting(false);
    if (error || data?.error) {
      toast({ title: data?.error || 'Erro ao assinar', variant: 'destructive' });
      return;
    }
    toast({ title: 'Contrato assinado com sucesso! Agora está ativo.' });
    setSignOpen(false);
    setDetailOpen(false);
    fetchContratos();
  };

  const handleAddEntrega = async () => {
    if (!selectedContrato || !entregaForm.data_entrega || !entregaForm.quantidade) return;
    setSubmitting(true);
    const qtd = parseFloat(entregaForm.quantidade);
    const { error } = await pnaeDb.from('pnae_entregas').insert({
      contrato_id: selectedContrato.id,
      data_entrega: entregaForm.data_entrega,
      quantidade: qtd,
      observacao: entregaForm.observacao || null,
    } as any);
    if (error) {
      toast({ title: 'Erro ao registrar entrega', description: error.message, variant: 'destructive' });
      setSubmitting(false);
      return;
    }
    const newTotal = Number(selectedContrato.total_entregue) + qtd;
    await pnaeDb
      .from('pnae_contratos')
      .update({ total_entregue: newTotal } as any)
      .eq('id', selectedContrato.id);
    toast({ title: 'Entrega registrada com sucesso!' });
    setEntregaOpen(false);
    setEntregaForm({ data_entrega: '', quantidade: '', observacao: '' });
    setSubmitting(false);
    setSelectedContrato({ ...selectedContrato, total_entregue: newTotal });
    const { data } = await pnaeDb
      .from('pnae_entregas')
      .select('*')
      .eq('contrato_id', selectedContrato.id)
      .order('data_entrega', { ascending: false });
    setEntregas(data || []);
    fetchContratos();
  };

  const statusConfig: Record<string, { variant: 'default' | 'secondary' | 'destructive' | 'outline'; label: string; icon: React.ReactNode }> = {
    rascunho: { variant: 'secondary', label: 'Rascunho', icon: <Edit className="h-3 w-3" /> },
    aguardando_assinatura: { variant: 'outline', label: 'Aguardando Assinatura', icon: <Clock className="h-3 w-3" /> },
    ativo: { variant: 'default', label: 'Ativo', icon: <CheckCircle className="h-3 w-3" /> },
    em_execucao: { variant: 'outline', label: 'Em Execução', icon: <Truck className="h-3 w-3" /> },
    concluido: { variant: 'secondary', label: 'Concluído', icon: <Package className="h-3 w-3" /> },
    cancelado: { variant: 'destructive', label: 'Cancelado', icon: <AlertTriangle className="h-3 w-3" /> },
  };

  const renderStatusBadge = (status: string) => {
    const config = statusConfig[status] || { variant: 'secondary' as const, label: status, icon: null };
    return <Badge variant={config.variant} className="gap-1">{config.icon}{config.label}</Badge>;
  };

  const progressPercent = (contrato: Contrato) => {
    if (Number(contrato.total_contratado) <= 0) return 0;
    return Math.min(100, (Number(contrato.total_entregue) / Number(contrato.total_contratado)) * 100);
  };

  const totalContratos = contratos.length;
  const totalAtivos = contratos.filter(c => ['ativo', 'em_execucao'].includes(c.status)).length;
  const totalValor = contratos.reduce((s, c) => s + Number(c.total_contratado), 0);
  const totalEntregue = contratos.reduce((s, c) => s + Number(c.total_entregue), 0);

  return (
    <>
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-3xl font-bold tracking-tight">
              {isPrefeitura() ? 'Contratos PNAE' : 'Meus Contratos'}
            </h1>
            <p className="text-muted-foreground">
              {isPrefeitura()
                ? 'Gerencie contratos firmados com cooperativas'
                : 'Acompanhe seus contratos e registre entregas'}
            </p>
          </div>
          {isPrefeitura() && (
            <Button variant="outline" size="sm" onClick={() => generateContractTemplatePDF()}>
              <Download className="h-4 w-4 mr-1" /> Modelo em Branco
            </Button>
          )}
        </div>

        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <Card>
            <CardContent className="pt-4 pb-3">
              <div className="flex items-center gap-2">
                <FileText className="h-4 w-4 text-muted-foreground" />
                <div>
                  <p className="text-2xl font-bold">{totalContratos}</p>
                  <p className="text-xs text-muted-foreground">Total de Contratos</p>
                </div>
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="pt-4 pb-3">
              <div className="flex items-center gap-2">
                <CheckCircle className="h-4 w-4 text-primary" />
                <div>
                  <p className="text-2xl font-bold text-primary">{totalAtivos}</p>
                  <p className="text-xs text-muted-foreground">Ativos</p>
                </div>
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="pt-4 pb-3">
              <div className="flex items-center gap-2">
                <DollarSign className="h-4 w-4 text-muted-foreground" />
                <div>
                  <p className="text-2xl font-bold">
                    {totalValor.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}
                  </p>
                  <p className="text-xs text-muted-foreground">Valor Contratado</p>
                </div>
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="pt-4 pb-3">
              <div className="flex items-center gap-2">
                <Truck className="h-4 w-4 text-muted-foreground" />
                <div>
                  <p className="text-2xl font-bold">
                    {totalValor > 0 ? `${((totalEntregue / totalValor) * 100).toFixed(0)}%` : '0%'}
                  </p>
                  <p className="text-xs text-muted-foreground">Execução Geral</p>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>

        <Card>
          <CardHeader>
            <div className="flex flex-col sm:flex-row gap-4 items-start sm:items-center justify-between">
              <CardTitle>Contratos</CardTitle>
              <div className="flex gap-2 w-full sm:w-auto">
                <div className="relative flex-1 sm:w-64">
                  <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
                  <Input placeholder="Buscar..." value={search} onChange={e => setSearch(e.target.value)} className="pl-8" />
                </div>
                <Select value={statusFilter} onValueChange={setStatusFilter}>
                  <SelectTrigger className="w-[180px]">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="todos">Todos</SelectItem>
                    <SelectItem value="rascunho">Rascunho</SelectItem>
                    <SelectItem value="aguardando_assinatura">Aguardando Assinatura</SelectItem>
                    <SelectItem value="ativo">Ativo</SelectItem>
                    <SelectItem value="em_execucao">Em Execução</SelectItem>
                    <SelectItem value="concluido">Concluído</SelectItem>
                    <SelectItem value="cancelado">Cancelado</SelectItem>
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
                <FileText className="h-12 w-12 text-muted-foreground/30 mx-auto mb-3" />
                <p className="text-sm text-muted-foreground">Nenhum contrato encontrado.</p>
                <p className="text-xs text-muted-foreground mt-1">
                  Contratos são gerados a partir de propostas aceitas nos editais.
                </p>
              </div>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Nº / Edital</TableHead>
                    {isPrefeitura() && <TableHead>Cooperativa</TableHead>}
                    <TableHead>Valor Contratado</TableHead>
                    <TableHead>Execução</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Data</TableHead>
                    <TableHead className="text-right">Ações</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filtered.map(c => (
                    <TableRow key={c.id} className={c.status === 'aguardando_assinatura' && isCooperativa() ? 'bg-accent/20' : ''}>
                      <TableCell className="font-medium">
                        <div>
                          {c.numero_contrato && <p className="text-xs text-primary font-semibold">Nº {c.numero_contrato}</p>}
                          <p>{c.edital_titulo}</p>
                          {c.edital_numero && <p className="text-xs text-muted-foreground">Edital Nº {c.edital_numero}</p>}
                        </div>
                      </TableCell>
                      {isPrefeitura() && (
                        <TableCell>
                          <div>
                            <p className="text-sm">{c.cooperativa_nome}</p>
                            <p className="text-xs text-muted-foreground">{c.cooperativa_cnpj}</p>
                          </div>
                        </TableCell>
                      )}
                      <TableCell>
                        {Number(c.total_contratado).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}
                      </TableCell>
                      <TableCell>
                        <div className="w-24">
                          <Progress value={progressPercent(c)} className="h-2" />
                          <p className="text-xs text-muted-foreground mt-1">{progressPercent(c).toFixed(0)}%</p>
                        </div>
                      </TableCell>
                      <TableCell>{renderStatusBadge(c.status)}</TableCell>
                      <TableCell>{format(new Date(c.created_at), 'dd/MM/yyyy')}</TableCell>
                      <TableCell className="text-right">
                        <Button variant="ghost" size="sm" onClick={() => openDetail(c)}>
                          <Eye className="h-4 w-4 mr-1" /> Detalhes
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

      {/* Contract Detail Modal */}
      <Dialog open={detailOpen} onOpenChange={setDetailOpen}>
        <DialogContent className="max-w-3xl max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Detalhes do Contrato</DialogTitle>
            <DialogDescription>
              {selectedContrato?.edital_titulo} {selectedContrato?.edital_numero ? `— Edital Nº ${selectedContrato.edital_numero}` : ''}
            </DialogDescription>
          </DialogHeader>

          {selectedContrato && (
            <div className="space-y-6">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <p className="text-xs text-muted-foreground">Cooperativa</p>
                  <p className="font-medium">{selectedContrato.cooperativa_nome}</p>
                  <p className="text-xs text-muted-foreground">{selectedContrato.cooperativa_cnpj}</p>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground">Status</p>
                  <div className="mt-1">{renderStatusBadge(selectedContrato.status)}</div>
                </div>
                {selectedContrato.numero_contrato && (
                  <div>
                    <p className="text-xs text-muted-foreground">Nº Contrato</p>
                    <p className="font-medium">{selectedContrato.numero_contrato}</p>
                  </div>
                )}
                {selectedContrato.objeto && (
                  <div className="col-span-2">
                    <p className="text-xs text-muted-foreground">Objeto</p>
                    <p className="text-sm">{selectedContrato.objeto}</p>
                  </div>
                )}
                {(selectedContrato.vigencia_inicio || selectedContrato.vigencia_fim) && (
                  <div className="col-span-2">
                    <p className="text-xs text-muted-foreground">Vigência</p>
                    <p className="text-sm">
                      {selectedContrato.vigencia_inicio ? format(new Date(selectedContrato.vigencia_inicio), 'dd/MM/yyyy') : '—'}
                      {' a '}
                      {selectedContrato.vigencia_fim ? format(new Date(selectedContrato.vigencia_fim), 'dd/MM/yyyy') : '—'}
                    </p>
                  </div>
                )}
                <div>
                  <p className="text-xs text-muted-foreground">Valor Contratado</p>
                  <p className="font-bold text-lg">
                    {Number(selectedContrato.total_contratado).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground">Valor Entregue</p>
                  <p className="font-bold text-lg">
                    {Number(selectedContrato.total_entregue).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}
                  </p>
                </div>
              </div>

              {/* Download contract document */}
              {selectedContrato.documento_path && (
                <div className="col-span-2">
                  <Button variant="outline" size="sm" onClick={() => handleDownloadContrato(selectedContrato.id)}>
                    <Download className="h-4 w-4 mr-1" /> Baixar Contrato Assinado
                  </Button>
                </div>
              )}

              {/* Signatures */}
              {(selectedContrato.assinado_prefeitura_por || selectedContrato.assinado_cooperativa_por) && (
                <div className="border rounded-md p-3 text-sm bg-muted/30 space-y-2">
                  <h4 className="font-semibold">Assinaturas</h4>
                  {selectedContrato.assinado_prefeitura_por && (
                    <p>
                      <span className="text-muted-foreground">Prefeitura:</span> {selectedContrato.assinado_prefeitura_por}
                      {selectedContrato.assinado_prefeitura_em && ` — ${format(new Date(selectedContrato.assinado_prefeitura_em), 'dd/MM/yyyy HH:mm')}`}
                    </p>
                  )}
                  {selectedContrato.assinado_cooperativa_por && (
                    <p>
                      <span className="text-muted-foreground">Cooperativa:</span> {selectedContrato.assinado_cooperativa_por}
                      {selectedContrato.assinado_cooperativa_em && ` — ${format(new Date(selectedContrato.assinado_cooperativa_em), 'dd/MM/yyyy HH:mm')}`}
                    </p>
                  )}
                </div>
              )}

              {/* Items from proposta */}
              {contratoItens.length > 0 && (
                <div>
                  <h4 className="font-semibold text-sm mb-2">Itens do Contrato</h4>
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Produto</TableHead>
                        <TableHead>Qtd Ofertada</TableHead>
                        <TableHead>Preço Unitário</TableHead>
                        <TableHead>Subtotal</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {contratoItens.map((item: any) => (
                        <TableRow key={item.id}>
                          <TableCell className="font-medium">{item.nome_produto}</TableCell>
                          <TableCell>{Number(item.quantidade_ofertada)} {item.unidade}</TableCell>
                          <TableCell>R$ {Number(item.preco_ofertado).toFixed(2)}</TableCell>
                          <TableCell className="font-medium">
                            R$ {(Number(item.quantidade_ofertada) * Number(item.preco_ofertado)).toFixed(2)}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              )}

              {/* Progress */}
              {['ativo', 'em_execucao', 'concluido'].includes(selectedContrato.status) && (
                <div>
                  <div className="flex justify-between text-sm mb-1">
                    <span className="text-muted-foreground">Progresso de Execução</span>
                    <span className="font-medium">{progressPercent(selectedContrato).toFixed(1)}%</span>
                  </div>
                  <Progress value={progressPercent(selectedContrato)} className="h-3" />
                </div>
              )}

              {/* Deliveries */}
              {['ativo', 'em_execucao', 'concluido'].includes(selectedContrato.status) && (
                <div>
                  <div className="flex items-center justify-between mb-3">
                    <h4 className="font-semibold text-sm">Entregas Registradas</h4>
                    {selectedContrato.status !== 'concluido' && selectedContrato.status !== 'cancelado' && (
                      <Button size="sm" variant="outline" onClick={() => {
                        setEntregaForm({ data_entrega: '', quantidade: '', observacao: '' });
                        setEntregaOpen(true);
                      }}>
                        <Plus className="h-3 w-3 mr-1" /> Registrar Entrega
                      </Button>
                    )}
                  </div>
                  {entregas.length === 0 ? (
                    <p className="text-sm text-muted-foreground text-center py-6">Nenhuma entrega registrada ainda.</p>
                  ) : (
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Data</TableHead>
                          <TableHead>Quantidade</TableHead>
                          <TableHead>Observação</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {entregas.map(e => (
                          <TableRow key={e.id}>
                            <TableCell>{format(new Date(e.data_entrega), 'dd/MM/yyyy')}</TableCell>
                            <TableCell className="font-medium">
                              {Number(e.quantidade).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}
                            </TableCell>
                            <TableCell className="text-sm text-muted-foreground">{e.observacao || '—'}</TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  )}
                </div>
              )}

              {/* Observations */}
              {selectedContrato.observacoes && (
                <div>
                  <p className="text-xs text-muted-foreground">Observações</p>
                  <p className="text-sm">{selectedContrato.observacoes}</p>
                </div>
              )}

              {/* Actions */}
              <DialogFooter className="gap-2">
                {/* Prefecture: edit draft */}
                {isPrefeitura() && selectedContrato.status === 'rascunho' && (
                  <Button onClick={openEdit}>
                    <Edit className="h-4 w-4 mr-1" /> Editar e Enviar
                  </Button>
                )}
                {/* Prefecture: waiting */}
                {isPrefeitura() && selectedContrato.status === 'aguardando_assinatura' && (
                  <p className="text-sm text-muted-foreground">Aguardando assinatura da cooperativa...</p>
                )}
                {/* Prefecture: active contract actions */}
                {isPrefeitura() && selectedContrato.status === 'ativo' && (
                  <>
                    <Button variant="outline" size="sm" onClick={() => {
                      generateContractTemplatePDF({
                        cooperativaNome: selectedContrato.cooperativa_nome,
                        cooperativaCnpj: selectedContrato.cooperativa_cnpj,
                        valorTotal: Number(selectedContrato.total_contratado).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }),
                        ano: new Date().getFullYear().toString(),
                        dataContrato: format(new Date(selectedContrato.created_at), 'dd/MM/yyyy'),
                      });
                    }}>
                      <FileText className="h-4 w-4 mr-1" /> Gerar PDF
                    </Button>
                  </>
                )}
                {/* Cooperative: sign */}
                {isCooperativa() && selectedContrato.status === 'aguardando_assinatura' && (
                  <Button onClick={() => { setSignName(''); setSignOpen(true); }}>
                    <CheckCircle className="h-4 w-4 mr-1" /> Assinar Contrato
                  </Button>
                )}
              </DialogFooter>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Edit Draft Contract Modal */}
      <Dialog open={editOpen} onOpenChange={setEditOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Editar Contrato</DialogTitle>
            <DialogDescription>Preencha os dados do contrato antes de enviar à cooperativa</DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div>
              <Label>Número do Contrato</Label>
              <Input
                placeholder="Ex: 001/2026"
                value={editForm.numero_contrato}
                onChange={e => setEditForm(f => ({ ...f, numero_contrato: e.target.value }))}
              />
            </div>
            <div>
              <Label>Objeto do Contrato</Label>
              <Textarea
                placeholder="Aquisição de gêneros alimentícios da agricultura familiar..."
                value={editForm.objeto}
                onChange={e => setEditForm(f => ({ ...f, objeto: e.target.value }))}
                rows={3}
              />
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <Label>Vigência Início</Label>
                <Input
                  type="date"
                  value={editForm.vigencia_inicio}
                  onChange={e => setEditForm(f => ({ ...f, vigencia_inicio: e.target.value }))}
                />
              </div>
              <div>
                <Label>Vigência Fim</Label>
                <Input
                  type="date"
                  value={editForm.vigencia_fim}
                  onChange={e => setEditForm(f => ({ ...f, vigencia_fim: e.target.value }))}
                />
              </div>
            </div>
            <div>
              <Label>Observações</Label>
              <Textarea
                placeholder="Observações adicionais..."
                value={editForm.observacoes}
                onChange={e => setEditForm(f => ({ ...f, observacoes: e.target.value }))}
                rows={2}
              />
            </div>
            <div>
              <Label>Nome do Representante da Prefeitura *</Label>
              <Input
                placeholder="Nome completo"
                value={editForm.assinado_prefeitura_por}
                onChange={e => setEditForm(f => ({ ...f, assinado_prefeitura_por: e.target.value }))}
              />
            </div>
            <div>
              <Label>Contrato Assinado (PDF)</Label>
              {editDocumentoPath ? (
                <div className="flex items-center gap-2 p-3 border rounded-lg bg-muted/50 mt-1">
                  <FileText className="h-4 w-4" />
                  <span className="flex-1 text-sm">Documento anexado</span>
                  <Button variant="outline" size="sm" onClick={() => setEditDocumentoPath(null)}>
                    Remover
                  </Button>
                </div>
              ) : (
                <Input
                  type="file"
                  accept=".pdf"
                  onChange={handleFileUpload}
                  disabled={uploading}
                  className="mt-1 file:mr-2 file:py-1 file:px-2 file:rounded file:border-0 file:text-sm file:bg-muted file:text-muted-foreground"
                />
              )}
              {uploading && <p className="text-xs text-muted-foreground mt-1">Enviando...</p>}
              <p className="text-xs text-muted-foreground mt-1">Anexe o contrato assinado em PDF (máx 10MB)</p>
            </div>
          </div>
          <DialogFooter className="gap-2">
            <Button variant="outline" onClick={() => setEditOpen(false)}>Cancelar</Button>
            <Button variant="secondary" onClick={handleSaveEdit} disabled={submitting}>
              Salvar Rascunho
            </Button>
            <Button onClick={handleSendToCooperative} disabled={submitting || !editForm.assinado_prefeitura_por}>
              <Send className="h-4 w-4 mr-1" /> Enviar para Cooperativa
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Cooperative Sign Modal */}
      <Dialog open={signOpen} onOpenChange={setSignOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Assinar Contrato</DialogTitle>
            <DialogDescription>
              Ao assinar, o contrato será ativado e a execução poderá iniciar.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div>
              <Label>Nome Completo do Representante Legal *</Label>
              <Input
                placeholder="Nome completo"
                value={signName}
                onChange={e => setSignName(e.target.value)}
              />
            </div>
            <div className="text-sm text-muted-foreground border rounded-md p-3 bg-muted/30">
              Declaro que li e concordo com os termos do contrato acima e confirmo que as informações prestadas são verdadeiras.
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setSignOpen(false)}>Cancelar</Button>
            <Button onClick={handleSignCooperative} disabled={submitting || !signName.trim()}>
              <CheckCircle className="h-4 w-4 mr-1" /> Assinar Contrato
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Register Delivery Modal */}
      <Dialog open={entregaOpen} onOpenChange={setEntregaOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Registrar Entrega</DialogTitle>
            <DialogDescription>Informe os dados da entrega realizada</DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div>
              <Label>Data da Entrega *</Label>
              <Input
                type="date"
                value={entregaForm.data_entrega}
                onChange={e => setEntregaForm(f => ({ ...f, data_entrega: e.target.value }))}
              />
            </div>
            <div>
              <Label>Valor Entregue (R$) *</Label>
              <Input
                type="number"
                step="0.01"
                min="0"
                placeholder="0,00"
                value={entregaForm.quantidade}
                onChange={e => setEntregaForm(f => ({ ...f, quantidade: e.target.value }))}
              />
            </div>
            <div>
              <Label>Observação</Label>
              <Textarea
                placeholder="Detalhes sobre a entrega..."
                value={entregaForm.observacao}
                onChange={e => setEntregaForm(f => ({ ...f, observacao: e.target.value }))}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setEntregaOpen(false)}>Cancelar</Button>
            <Button onClick={handleAddEntrega} disabled={submitting}>
              {submitting ? 'Salvando...' : 'Registrar'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
};

export default PnaeContratos;
