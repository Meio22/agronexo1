import { pnaeDb, invokePnae } from '@/lib/pnaeDb';
import React, { useEffect, useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from '@/components/ui/dialog';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { supabase } from '@/integrations/supabase/client';
import { usePnaeAuth } from '@/contexts/PnaeAuthContext';
import { toast } from '@/hooks/use-toast';
import { Label } from '@/components/ui/label';
import { Search, Eye, CheckCircle, XCircle, Download, FileText, AlertTriangle, MessageSquare, Send, Plus, Pencil } from 'lucide-react';
import { format, differenceInDays, parseISO, addDays } from 'date-fns';
import { ptBR } from 'date-fns/locale';

interface Cooperativa {
  id: string;
  nome: string;
  cnpj: string;
  cidade: string | null;
  estado: string | null;
  responsavel: string | null;
  email: string | null;
  telefone: string | null;
  endereco: string | null;
  status_homologacao: string;
  observacao_rejeicao: string | null;
  data_limite_pendencia: string | null;
  created_at: string;
}

interface Documento {
  id: string;
  tipo: string;
  nome_arquivo: string;
  file_path: string;
  status: string;
  solicitado_por: string | null;
}

interface Mensagem {
  id: string;
  autor_tipo: string;
  autor_nome: string;
  mensagem: string;
  tipo: string;
  created_at: string;
}

const PnaeHomologacao = () => {
  const { pnaeUser } = usePnaeAuth();
  const [cooperativas, setCooperativas] = useState<Cooperativa[]>([]);
  const [filteredCoops, setFilteredCoops] = useState<Cooperativa[]>([]);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('todos');
  const [loading, setLoading] = useState(true);
  const [selectedCoop, setSelectedCoop] = useState<Cooperativa | null>(null);
  const [documentos, setDocumentos] = useState<Documento[]>([]);
  const [mensagens, setMensagens] = useState<Mensagem[]>([]);
  const [detailOpen, setDetailOpen] = useState(false);
  const [rejectOpen, setRejectOpen] = useState(false);
  const [rejectReason, setRejectReason] = useState('');
  const [pendenciaOpen, setPendenciaOpen] = useState(false);
  const [pendenciaMsg, setPendenciaMsg] = useState('');
  const [prazoPendencia, setPrazoPendencia] = useState(15);
  const [configs, setConfigs] = useState<Record<string, string>>({});
  const [registerOpen, setRegisterOpen] = useState(false);
  const [registerLoading, setRegisterLoading] = useState(false);
  const [registerForm, setRegisterForm] = useState({
    nome: '', cnpj: '', email: '', senha: '', cidade: '', estado: '', telefone: '', responsavel: '',
  });
  const [editing, setEditing] = useState(false);
  const [editForm, setEditForm] = useState<Partial<Cooperativa>>({});
  const [editLoading, setEditLoading] = useState(false);

  useEffect(() => {
    fetchCooperativas();
    fetchConfigs();
  }, []);

  useEffect(() => {
    let filtered = cooperativas;
    if (search) {
      const s = search.toLowerCase();
      filtered = filtered.filter(c => c.nome.toLowerCase().includes(s) || c.cnpj.includes(s));
    }
    if (statusFilter !== 'todos') {
      filtered = filtered.filter(c => c.status_homologacao === statusFilter);
    }
    setFilteredCoops(filtered);
  }, [search, statusFilter, cooperativas]);

  const fetchConfigs = async () => {
    const { data } = await pnaeDb.from('pnae_configuracoes').select('chave, valor');
    if (data) {
      const map: Record<string, string> = {};
      data.forEach(c => { map[c.chave] = c.valor; });
      setConfigs(map);
      setPrazoPendencia(parseInt(map['prazo_pendencia_dias'] || '15'));
    }
  };

  const fetchCooperativas = async () => {
    try {
      const { data, error } = await invokePnae('pnae-cooperativas', {
        body: { action: 'list' },
      });
      if (error) throw error;
      if (data?.error) throw new Error(data.error);
      setCooperativas(data?.cooperativas || []);
    } catch (err) {
      console.error('Error fetching cooperativas:', err);
    } finally {
      setLoading(false);
    }
  };

  const updateCooperativa = async (id: string, updates: Record<string, any>) => {
    const { data, error } = await invokePnae('pnae-cooperativas', {
      body: { action: 'update', id, updates },
    });
    if (error) throw error;
    if (data?.error) throw new Error(data.error);
    return data;
  };

  const openDetail = async (coop: Cooperativa) => {
    setSelectedCoop(coop);
    setEditing(false);
    const [docsRes, msgsRes] = await Promise.all([
      pnaeDb.from('pnae_documentos').select('*').eq('cooperativa_id', coop.id),
      pnaeDb.from('pnae_homologacao_mensagens').select('*').eq('cooperativa_id', coop.id).order('created_at', { ascending: true }),
    ]);
    setDocumentos(docsRes.data || []);
    setMensagens(msgsRes.data || []);

    // Auto-transition pendente → em_analise
    if (coop.status_homologacao === 'pendente') {
      try {
        await updateCooperativa(coop.id, { status_homologacao: 'em_analise' });
        coop.status_homologacao = 'em_analise';
        setSelectedCoop({ ...coop });
        fetchCooperativas();
      } catch {}
    }

    setDetailOpen(true);
  };

  const startEditing = () => {
    if (!selectedCoop) return;
    setEditForm({
      nome: selectedCoop.nome,
      cnpj: selectedCoop.cnpj,
      email: selectedCoop.email || '',
      telefone: selectedCoop.telefone || '',
      responsavel: selectedCoop.responsavel || '',
      cidade: selectedCoop.cidade || '',
      estado: selectedCoop.estado || '',
      endereco: selectedCoop.endereco || '',
    });
    setEditing(true);
  };

  const handleSaveEdit = async () => {
    if (!selectedCoop) return;
    setEditLoading(true);
    try {
      await updateCooperativa(selectedCoop.id, {
        nome: editForm.nome,
        cnpj: editForm.cnpj,
        email: editForm.email,
        telefone: editForm.telefone,
        responsavel: editForm.responsavel,
        cidade: editForm.cidade,
        estado: editForm.estado,
        endereco: editForm.endereco,
      });
      toast({ title: 'Dados atualizados com sucesso!' });
      setEditing(false);
      fetchCooperativas();
      // Update selected coop locally
      setSelectedCoop(prev => prev ? { ...prev, ...editForm } : null);
    } catch (err: any) {
      toast({ title: 'Erro ao salvar', description: err.message, variant: 'destructive' });
    } finally {
      setEditLoading(false);
    }
  };

  const handleHomologar = async () => {
    if (!selectedCoop) return;
    try {
      await updateCooperativa(selectedCoop.id, {
        status_homologacao: 'homologada',
        observacao_rejeicao: null,
        data_limite_pendencia: null,
      });
      await pnaeDb.from('pnae_homologacao_mensagens').insert({
        cooperativa_id: selectedCoop.id,
        autor_tipo: 'prefeitura',
        autor_nome: pnaeUser?.nome || 'Prefeitura',
        mensagem: 'Cooperativa homologada com sucesso.',
        tipo: 'observacao',
      });
      toast({ title: 'Cooperativa homologada com sucesso!' });
      setDetailOpen(false);
      fetchCooperativas();
    } catch (err: any) {
      toast({ title: 'Erro', description: err.message, variant: 'destructive' });
    }
  };

  const handleRejeitar = async () => {
    if (!selectedCoop || !rejectReason.trim()) return;
    try {
      await updateCooperativa(selectedCoop.id, {
        status_homologacao: 'rejeitada',
        observacao_rejeicao: rejectReason,
      });
      await pnaeDb.from('pnae_homologacao_mensagens').insert({
        cooperativa_id: selectedCoop.id,
        autor_tipo: 'prefeitura',
        autor_nome: pnaeUser?.nome || 'Prefeitura',
        mensagem: `Cadastro rejeitado: ${rejectReason}`,
        tipo: 'observacao',
      });
      toast({ title: 'Cooperativa rejeitada.' });
      setRejectOpen(false);
      setDetailOpen(false);
      setRejectReason('');
      fetchCooperativas();
    } catch (err: any) {
      toast({ title: 'Erro', description: err.message, variant: 'destructive' });
    }
  };

  const handleSolicitarPendencia = async () => {
    if (!selectedCoop || !pendenciaMsg.trim()) return;
    const deadline = addDays(new Date(), prazoPendencia).toISOString();
    try {
      await updateCooperativa(selectedCoop.id, {
        status_homologacao: 'pendencia',
        data_limite_pendencia: deadline,
      });
      await pnaeDb.from('pnae_homologacao_mensagens').insert({
        cooperativa_id: selectedCoop.id,
        autor_tipo: 'prefeitura',
        autor_nome: pnaeUser?.nome || 'Prefeitura',
        mensagem: pendenciaMsg.trim(),
        tipo: 'solicitacao',
      });
      toast({ title: 'Solicitação enviada à cooperativa!' });
      setPendenciaOpen(false);
      setPendenciaMsg('');
      setDetailOpen(false);
      fetchCooperativas();
    } catch (err: any) {
      toast({ title: 'Erro', variant: 'destructive' });
    }
  };

  const handleRegisterCooperativa = async () => {
    if (!registerForm.nome || !registerForm.cnpj || !registerForm.email || !registerForm.senha) {
      toast({ title: 'Preencha todos os campos obrigatórios', variant: 'destructive' });
      return;
    }
    if (registerForm.senha.length < 6) {
      toast({ title: 'A senha deve ter pelo menos 6 caracteres', variant: 'destructive' });
      return;
    }
    setRegisterLoading(true);
    try {
      const { data, error } = await invokePnae('pnae-register-cooperativa', {
        body: {
          ...registerForm,
          prefeitura_id: pnaeUser?.id,
        },
      });
      if (error) throw new Error(error.message);
      if (data?.error) throw new Error(data.error);
      toast({ title: 'Cooperativa cadastrada com sucesso!', description: `A cooperativa já pode acessar o sistema de gestão em /auth com o email: ${registerForm.email}` });
      setRegisterOpen(false);
      setRegisterForm({ nome: '', cnpj: '', email: '', senha: '', cidade: '', estado: '', telefone: '', responsavel: '' });
      fetchCooperativas();
    } catch (err: any) {
      toast({ title: 'Erro ao cadastrar', description: err.message, variant: 'destructive' });
    } finally {
      setRegisterLoading(false);
    }
  };

  const downloadDoc = async (doc: Documento) => {
    const { data } = await supabase.storage.from('pnae-documents').createSignedUrl(doc.file_path, 3600);
    if (data?.signedUrl) window.open(data.signedUrl, '_blank');
  };

  const prazoHomologacao = parseInt(configs['prazo_homologacao_dias'] || '30');

  const getDaysInfo = (coop: Cooperativa) => {
    const created = parseISO(coop.created_at);
    const daysElapsed = differenceInDays(new Date(), created);
    const remaining = prazoHomologacao - daysElapsed;
    return { daysElapsed, remaining };
  };

  const statusBadge = (status: string) => {
    const map: Record<string, { variant: 'default' | 'secondary' | 'destructive' | 'outline'; label: string }> = {
      pendente: { variant: 'secondary', label: 'Pendente' },
      em_analise: { variant: 'outline', label: 'Em Análise' },
      pendencia: { variant: 'outline', label: 'Pendência' },
      homologada: { variant: 'default', label: 'Homologada' },
      rejeitada: { variant: 'destructive', label: 'Rejeitada' },
    };
    const config = map[status] || { variant: 'secondary' as const, label: status };
    return <Badge variant={config.variant}>{config.label}</Badge>;
  };

  return (
    <>
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-3xl font-bold tracking-tight">Homologação de Cooperativas</h1>
            <p className="text-muted-foreground">Analise e aprove os cadastros das cooperativas</p>
          </div>
          <Button onClick={() => setRegisterOpen(true)}>
            <Plus className="h-4 w-4 mr-1" /> Cadastrar Cooperativa
          </Button>
        </div>

        {/* Summary Cards */}
        <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
          {[
            { label: 'Pendentes', count: cooperativas.filter(c => c.status_homologacao === 'pendente').length, color: 'text-muted-foreground' },
            { label: 'Em Análise', count: cooperativas.filter(c => c.status_homologacao === 'em_analise').length, color: 'text-blue-500' },
            { label: 'Pendência', count: cooperativas.filter(c => c.status_homologacao === 'pendencia').length, color: 'text-yellow-500' },
            { label: 'Homologadas', count: cooperativas.filter(c => c.status_homologacao === 'homologada').length, color: 'text-primary' },
            { label: 'Rejeitadas', count: cooperativas.filter(c => c.status_homologacao === 'rejeitada').length, color: 'text-destructive' },
          ].map(s => (
            <Card key={s.label}>
              <CardContent className="pt-4 pb-3 text-center">
                <p className={`text-2xl font-bold ${s.color}`}>{s.count}</p>
                <p className="text-xs text-muted-foreground">{s.label}</p>
              </CardContent>
            </Card>
          ))}
        </div>

        <Card>
          <CardHeader>
            <div className="flex flex-col sm:flex-row gap-4 items-start sm:items-center justify-between">
              <CardTitle>Solicitações de Cadastro</CardTitle>
              <div className="flex gap-2 w-full sm:w-auto">
                <div className="relative flex-1 sm:w-64">
                  <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
                  <Input placeholder="Buscar por nome ou CNPJ..." value={search} onChange={e => setSearch(e.target.value)} className="pl-8" />
                </div>
                <Select value={statusFilter} onValueChange={setStatusFilter}>
                  <SelectTrigger className="w-[160px]">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="todos">Todos</SelectItem>
                    <SelectItem value="pendente">Pendente</SelectItem>
                    <SelectItem value="em_analise">Em Análise</SelectItem>
                    <SelectItem value="pendencia">Pendência</SelectItem>
                    <SelectItem value="homologada">Homologada</SelectItem>
                    <SelectItem value="rejeitada">Rejeitada</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
          </CardHeader>
          <CardContent>
            {loading ? (
              <p className="text-muted-foreground text-sm">Carregando...</p>
            ) : filteredCoops.length === 0 ? (
              <p className="text-muted-foreground text-sm">Nenhuma cooperativa encontrada.</p>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Nome</TableHead>
                    <TableHead>CNPJ</TableHead>
                    <TableHead>Cidade/UF</TableHead>
                    <TableHead>Solicitação</TableHead>
                    <TableHead>Prazo</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="text-right">Ações</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredCoops.map(coop => {
                    const { remaining } = getDaysInfo(coop);
                    const isOverdue = remaining < 0 && !['homologada', 'rejeitada'].includes(coop.status_homologacao);
                    return (
                      <TableRow key={coop.id} className={isOverdue ? 'bg-destructive/5' : ''}>
                        <TableCell className="font-medium">{coop.nome}</TableCell>
                        <TableCell>{coop.cnpj}</TableCell>
                        <TableCell>{[coop.cidade, coop.estado].filter(Boolean).join('/') || '—'}</TableCell>
                        <TableCell>{format(new Date(coop.created_at), 'dd/MM/yyyy')}</TableCell>
                        <TableCell>
                          {!['homologada', 'rejeitada'].includes(coop.status_homologacao) && (
                            <span className={`text-xs ${isOverdue ? 'text-destructive font-medium' : 'text-muted-foreground'}`}>
                              {isOverdue ? `${Math.abs(remaining)}d vencido` : `${remaining}d restantes`}
                            </span>
                          )}
                        </TableCell>
                        <TableCell>{statusBadge(coop.status_homologacao)}</TableCell>
                        <TableCell className="text-right">
                          <Button variant="ghost" size="sm" onClick={() => openDetail(coop)}>
                            <Eye className="h-4 w-4 mr-1" /> Ver
                          </Button>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Detail Modal */}
      <Dialog open={detailOpen} onOpenChange={(open) => { setDetailOpen(open); if (!open) setEditing(false); }}>
        <DialogContent className="max-w-2xl max-h-[80vh] overflow-y-auto">
          <DialogHeader>
            <div className="flex items-center justify-between">
              <DialogTitle>{selectedCoop?.nome}</DialogTitle>
              {!editing && (
                <Button variant="ghost" size="sm" onClick={startEditing}>
                  <Pencil className="h-4 w-4 mr-1" /> Editar
                </Button>
              )}
            </div>
            <DialogDescription>Detalhes do cadastro e documentos da cooperativa</DialogDescription>
          </DialogHeader>

          {selectedCoop && (
            <div className="space-y-6">
              {editing ? (
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <Label>Nome</Label>
                    <Input value={editForm.nome || ''} onChange={e => setEditForm(f => ({ ...f, nome: e.target.value }))} />
                  </div>
                  <div>
                    <Label>CNPJ</Label>
                    <Input value={editForm.cnpj || ''} onChange={e => setEditForm(f => ({ ...f, cnpj: e.target.value }))} />
                  </div>
                  <div>
                    <Label>E-mail</Label>
                    <Input value={editForm.email || ''} onChange={e => setEditForm(f => ({ ...f, email: e.target.value }))} />
                  </div>
                  <div>
                    <Label>Telefone</Label>
                    <Input value={editForm.telefone || ''} onChange={e => setEditForm(f => ({ ...f, telefone: e.target.value }))} />
                  </div>
                  <div>
                    <Label>Responsável</Label>
                    <Input value={editForm.responsavel || ''} onChange={e => setEditForm(f => ({ ...f, responsavel: e.target.value }))} />
                  </div>
                  <div>
                    <Label>Endereço</Label>
                    <Input value={editForm.endereco || ''} onChange={e => setEditForm(f => ({ ...f, endereco: e.target.value }))} />
                  </div>
                  <div>
                    <Label>Cidade</Label>
                    <Input value={editForm.cidade || ''} onChange={e => setEditForm(f => ({ ...f, cidade: e.target.value }))} />
                  </div>
                  <div>
                    <Label>Estado</Label>
                    <Input value={editForm.estado || ''} onChange={e => setEditForm(f => ({ ...f, estado: e.target.value }))} maxLength={2} />
                  </div>
                  <div className="col-span-2 flex gap-2 justify-end">
                    <Button variant="outline" onClick={() => setEditing(false)} disabled={editLoading}>Cancelar</Button>
                    <Button onClick={handleSaveEdit} disabled={editLoading}>
                      {editLoading ? 'Salvando...' : 'Salvar Alterações'}
                    </Button>
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-4 text-sm">
                  <div><span className="text-muted-foreground">CNPJ:</span> {selectedCoop.cnpj}</div>
                  <div><span className="text-muted-foreground">Responsável:</span> {selectedCoop.responsavel || '—'}</div>
                  <div><span className="text-muted-foreground">E-mail:</span> {selectedCoop.email || '—'}</div>
                  <div><span className="text-muted-foreground">Telefone:</span> {selectedCoop.telefone || '—'}</div>
                  <div><span className="text-muted-foreground">Endereço:</span> {selectedCoop.endereco || '—'}</div>
                  <div><span className="text-muted-foreground">Cidade/UF:</span> {[selectedCoop.cidade, selectedCoop.estado].filter(Boolean).join('/') || '—'}</div>
                  <div><span className="text-muted-foreground">Status:</span> {statusBadge(selectedCoop.status_homologacao)}</div>
                </div>
              )}

              {selectedCoop.observacao_rejeicao && (
                <div className="rounded-md border border-destructive/50 bg-destructive/10 p-3 text-sm">
                  <strong>Motivo da rejeição:</strong> {selectedCoop.observacao_rejeicao}
                </div>
              )}

              {/* Documentos */}
              <div>
                <h4 className="font-semibold mb-2">Documentos</h4>
                {documentos.length === 0 ? (
                  <p className="text-sm text-muted-foreground">Nenhum documento enviado.</p>
                ) : (
                  <div className="space-y-2">
                    {documentos.map(doc => (
                      <div key={doc.id} className="flex items-center justify-between border rounded-md p-3">
                        <div className="flex items-center gap-2">
                          <FileText className="h-4 w-4 text-muted-foreground" />
                          <div>
                            <p className="text-sm font-medium">{doc.nome_arquivo}</p>
                            <p className="text-xs text-muted-foreground">{doc.tipo}</p>
                          </div>
                        </div>
                        <Button variant="ghost" size="sm" onClick={() => downloadDoc(doc)}>
                          <Download className="h-4 w-4" />
                        </Button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Timeline de mensagens */}
              {mensagens.length > 0 && (
                <div>
                  <h4 className="font-semibold mb-2 flex items-center gap-2">
                    <MessageSquare className="h-4 w-4" /> Histórico de Interações
                  </h4>
                  <div className="space-y-2 max-h-48 overflow-y-auto">
                    {mensagens.map(msg => (
                      <div key={msg.id} className={`rounded-md p-3 text-sm ${
                        msg.autor_tipo === 'prefeitura' ? 'bg-primary/10' : 'bg-muted'
                      }`}>
                        <div className="flex justify-between items-start">
                          <span className="text-xs font-medium">{msg.autor_nome} ({msg.autor_tipo})</span>
                          <span className="text-[10px] text-muted-foreground">
                            {format(parseISO(msg.created_at), "dd/MM 'às' HH:mm", { locale: ptBR })}
                          </span>
                        </div>
                        <p className="mt-1">{msg.mensagem}</p>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {!editing && (
                <DialogFooter className="gap-2 flex-wrap">
                  {!['homologada', 'rejeitada'].includes(selectedCoop.status_homologacao) && (
                    <>
                      <Button variant="outline" onClick={() => { setDetailOpen(false); setPendenciaOpen(true); }}>
                        <AlertTriangle className="h-4 w-4 mr-1" /> Solicitar Documentos
                      </Button>
                      <Button variant="destructive" onClick={() => { setDetailOpen(false); setRejectOpen(true); }}>
                        <XCircle className="h-4 w-4 mr-1" /> Rejeitar
                      </Button>
                      <Button onClick={handleHomologar}>
                        <CheckCircle className="h-4 w-4 mr-1" /> Homologar
                      </Button>
                    </>
                  )}
                </DialogFooter>
              )}
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Reject Modal */}
      <Dialog open={rejectOpen} onOpenChange={setRejectOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Rejeitar Cooperativa</DialogTitle>
            <DialogDescription>Informe o motivo da rejeição para {selectedCoop?.nome}</DialogDescription>
          </DialogHeader>
          <Textarea placeholder="Descreva o motivo da rejeição..." value={rejectReason} onChange={e => setRejectReason(e.target.value)} rows={4} />
          <DialogFooter>
            <Button variant="outline" onClick={() => setRejectOpen(false)}>Cancelar</Button>
            <Button variant="destructive" onClick={handleRejeitar} disabled={!rejectReason.trim()}>Confirmar Rejeição</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Pendencia Modal */}
      <Dialog open={pendenciaOpen} onOpenChange={setPendenciaOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Solicitar Documentos/Correções</DialogTitle>
            <DialogDescription>A cooperativa receberá esta solicitação e terá {prazoPendencia} dias para responder.</DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <Textarea
              placeholder="Descreva os documentos ou correções necessárias..."
              value={pendenciaMsg}
              onChange={e => setPendenciaMsg(e.target.value)}
              rows={4}
            />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setPendenciaOpen(false)}>Cancelar</Button>
            <Button onClick={handleSolicitarPendencia} disabled={!pendenciaMsg.trim()}>
              <Send className="h-4 w-4 mr-1" /> Enviar Solicitação
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Register Cooperativa Modal */}
      <Dialog open={registerOpen} onOpenChange={setRegisterOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Cadastrar Nova Cooperativa</DialogTitle>
            <DialogDescription>Crie o acesso para uma cooperativa. As credenciais serão enviadas à cooperativa.</DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <div>
                <Label>Nome da Cooperativa *</Label>
                <Input value={registerForm.nome} onChange={e => setRegisterForm(f => ({ ...f, nome: e.target.value }))} placeholder="Nome da cooperativa" />
              </div>
              <div>
                <Label>CNPJ *</Label>
                <Input value={registerForm.cnpj} onChange={e => setRegisterForm(f => ({ ...f, cnpj: e.target.value }))} placeholder="00.000.000/0000-00" />
              </div>
              <div>
                <Label>Email de acesso *</Label>
                <Input type="email" value={registerForm.email} onChange={e => setRegisterForm(f => ({ ...f, email: e.target.value }))} placeholder="cooperativa@email.com" />
              </div>
              <div>
                <Label>Senha temporária *</Label>
                <Input type="text" value={registerForm.senha} onChange={e => setRegisterForm(f => ({ ...f, senha: e.target.value }))} placeholder="Mínimo 6 caracteres" />
              </div>
              <div>
                <Label>Responsável</Label>
                <Input value={registerForm.responsavel} onChange={e => setRegisterForm(f => ({ ...f, responsavel: e.target.value }))} placeholder="Nome do responsável" />
              </div>
              <div>
                <Label>Telefone</Label>
                <Input value={registerForm.telefone} onChange={e => setRegisterForm(f => ({ ...f, telefone: e.target.value }))} placeholder="(00) 00000-0000" />
              </div>
              <div>
                <Label>Cidade</Label>
                <Input value={registerForm.cidade} onChange={e => setRegisterForm(f => ({ ...f, cidade: e.target.value }))} />
              </div>
              <div>
                <Label>Estado</Label>
                <Input value={registerForm.estado} onChange={e => setRegisterForm(f => ({ ...f, estado: e.target.value }))} placeholder="UF" maxLength={2} />
              </div>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setRegisterOpen(false)} disabled={registerLoading}>Cancelar</Button>
            <Button onClick={handleRegisterCooperativa} disabled={registerLoading || !registerForm.nome || !registerForm.cnpj || !registerForm.email || !registerForm.senha}>
              {registerLoading ? 'Cadastrando...' : 'Cadastrar Cooperativa'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
};

export default PnaeHomologacao;
