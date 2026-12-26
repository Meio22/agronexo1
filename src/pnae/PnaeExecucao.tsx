import { invokePnae } from '@/lib/pnaeDb';
import React, { useEffect, useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { Progress } from '@/components/ui/progress';
import { supabase } from '@/integrations/supabase/client';
import { usePnaeAuth } from '@/contexts/PnaeAuthContext';
import { toast } from '@/hooks/use-toast';
import { format } from 'date-fns';
import { Plus, CheckCircle, Clock, XCircle, RefreshCw, Truck, Package, Filter, AlertTriangle, ChevronDown, ChevronRight, MapPin } from 'lucide-react';

interface Entrega {
  id: string;
  contrato_id: string;
  ponto_entrega_id: string;
  proposta_item_id: string | null;
  data_prevista: string;
  quantidade: number;
  status: string;
  data_efetiva: string | null;
  quantidade_recebida: number | null;
  observacao: string | null;
  cooperativa_nome?: string;
  pnae_pontos_entrega?: { id: string; nome: string; tipo: string };
  pnae_contratos?: { id: string; numero_contrato: string };
  pnae_proposta_itens?: { id: string; pnae_edital_itens: { nome_produto: string; unidade: string } };
  pnae_ponto_usuarios?: { id: string; nome: string };
}

interface DashboardData {
  total: number;
  agendada: number;
  entregue: number;
  cancelada: number;
  trocada: number;
}

const statusConfig: Record<string, { label: string; color: string; icon: React.ReactNode }> = {
  agendada: { label: 'Agendada', color: 'bg-blue-100 text-blue-800', icon: <Clock className="h-4 w-4" /> },
  entregue: { label: 'Entregue', color: 'bg-green-100 text-green-800', icon: <CheckCircle className="h-4 w-4" /> },
  cancelada: { label: 'Cancelada', color: 'bg-red-100 text-red-800', icon: <XCircle className="h-4 w-4" /> },
  trocada: { label: 'Trocada', color: 'bg-yellow-100 text-yellow-800', icon: <RefreshCw className="h-4 w-4" /> },
};

const PnaeExecucao = () => {
  const { pnaeUser, isOrgaoRecebedor } = usePnaeAuth();
  const prefeituraId = pnaeUser?.prefeitura_id;
  const pontoEntregaId = pnaeUser?.ponto_entrega_id;

  const [dashboard, setDashboard] = useState<DashboardData>({ total: 0, agendada: 0, entregue: 0, cancelada: 0, trocada: 0 });
  const [entregas, setEntregas] = useState<Entrega[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState('');
  const [saldoPontos, setSaldoPontos] = useState<any[]>([]);
  const [saldoLoading, setSaldoLoading] = useState(false);
  const [openPontos, setOpenPontos] = useState<Record<string, boolean>>({});
  const [saldoContratos, setSaldoContratos] = useState<any[]>([]);
  const [saldoContratosLoading, setSaldoContratosLoading] = useState(false);
  const [openContratos, setOpenContratos] = useState<Record<string, boolean>>({});

  // Agendar
  const [showAgendar, setShowAgendar] = useState(false);
  const [contratos, setContratos] = useState<any[]>([]);
  const [pontos, setPontos] = useState<any[]>([]);
  const [propostaItens, setPropostaItens] = useState<any[]>([]);
  const [agendarForm, setAgendarForm] = useState({
    contrato_id: '', ponto_entrega_id: '', proposta_item_id: '', data_prevista: '', quantidade: '',
  });

  // Atualizar status
  const [showStatus, setShowStatus] = useState(false);
  const [selectedEntrega, setSelectedEntrega] = useState<Entrega | null>(null);
  const [statusForm, setStatusForm] = useState({ status: '', quantidade_recebida: '', observacao: '' });

  const fetchDashboard = async () => {
    const { data } = await invokePnae('pnae-execucao', {
      body: { action: 'dashboard', prefeitura_id: prefeituraId },
    });
    if (data) setDashboard(data);
  };

  const fetchEntregas = async () => {
    setLoading(true);
    const body: any = { action: 'list-entregas', prefeitura_id: prefeituraId };
    if (statusFilter) body.status = statusFilter;
    if (isOrgaoRecebedor() && pontoEntregaId) body.ponto_entrega_id = pontoEntregaId;
    const { data } = await invokePnae('pnae-execucao', { body });
    setEntregas(data || []);
    setLoading(false);
  };

  const fetchSaldoPontos = async () => {
    setSaldoLoading(true);
    const { data } = await invokePnae('pnae-execucao', {
      body: { action: 'saldo-pontos', prefeitura_id: prefeituraId },
    });
    setSaldoPontos(data || []);
    setSaldoLoading(false);
  };

  const fetchSaldoContratos = async () => {
    setSaldoContratosLoading(true);
    const { data } = await invokePnae('pnae-execucao', {
      body: { action: 'saldo-contratos', prefeitura_id: prefeituraId },
    });
    setSaldoContratos(data || []);
    setSaldoContratosLoading(false);
  };

  useEffect(() => {
    if (prefeituraId) {
      fetchDashboard();
      fetchEntregas();
      fetchSaldoPontos();
      fetchSaldoContratos();
    }
  }, [prefeituraId, statusFilter]);

  const openAgendar = async () => {
    const [{ data: c }, { data: p }] = await Promise.all([
      invokePnae('pnae-execucao', { body: { action: 'list-contratos-entrega', prefeitura_id: prefeituraId } }),
      invokePnae('pnae-execucao', { body: { action: 'list-pontos', prefeitura_id: prefeituraId } }),
    ]);
    setContratos(c || []);
    setPontos((p || []).filter((pt: any) => pt.is_active));
    setAgendarForm({ contrato_id: '', ponto_entrega_id: '', proposta_item_id: '', data_prevista: '', quantidade: '' });
    setPropostaItens([]);
    setShowAgendar(true);
  };

  const onContratoChange = async (cid: string) => {
    setAgendarForm(prev => ({ ...prev, contrato_id: cid, proposta_item_id: '', quantidade: '' }));
    const { data } = await invokePnae('pnae-execucao', {
      body: { action: 'list-proposta-itens', contrato_id: cid },
    });
    setPropostaItens(data || []);
  };

  const selectedItem = propostaItens.find((i: any) => i.id === agendarForm.proposta_item_id);
  const saldoDisponivel = selectedItem?.saldo_disponivel ?? 0;

  const handleAgendar = async () => {
    if (!agendarForm.contrato_id || !agendarForm.ponto_entrega_id || !agendarForm.proposta_item_id || !agendarForm.data_prevista || !agendarForm.quantidade) {
      toast({ title: 'Preencha todos os campos obrigatórios (incluindo produto)', variant: 'destructive' });
      return;
    }
    if (Number(agendarForm.quantidade) > saldoDisponivel) {
      toast({ title: `Quantidade excede o saldo disponível (${saldoDisponivel})`, variant: 'destructive' });
      return;
    }
    const { data, error } = await invokePnae('pnae-execucao', {
      body: {
        action: 'agendar-entrega',
        contrato_id: agendarForm.contrato_id,
        ponto_entrega_id: agendarForm.ponto_entrega_id,
        proposta_item_id: agendarForm.proposta_item_id,
        data_prevista: agendarForm.data_prevista,
        quantidade: Number(agendarForm.quantidade),
      },
    });
    if (error || data?.error) {
      toast({ title: data?.error || 'Erro ao agendar', variant: 'destructive' });
      return;
    }
    toast({ title: 'Entrega agendada com sucesso!' });
    setShowAgendar(false);
    fetchEntregas();
    fetchDashboard();
  };

  const openStatusUpdate = (e: Entrega) => {
    setSelectedEntrega(e);
    setStatusForm({ status: '', quantidade_recebida: String(e.quantidade), observacao: '' });
    setShowStatus(true);
  };

  const handleStatusUpdate = async () => {
    if (!statusForm.status) {
      toast({ title: 'Selecione um status', variant: 'destructive' });
      return;
    }
    const { data, error } = await invokePnae('pnae-execucao', {
      body: {
        action: 'atualizar-status',
        id: selectedEntrega!.id,
        status: statusForm.status,
        quantidade_recebida: statusForm.status === 'entregue' ? Number(statusForm.quantidade_recebida) : null,
        observacao: statusForm.observacao || null,
      },
    });
    if (error || data?.error) {
      toast({ title: data?.error || 'Erro ao atualizar', variant: 'destructive' });
      return;
    }
    toast({ title: 'Status atualizado!' });
    setShowStatus(false);
    fetchEntregas();
    fetchDashboard();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-2xl font-bold text-foreground">Execução Contratual</h1>
          <p className="text-muted-foreground">Acompanhe as entregas dos contratos</p>
        </div>
        {!isOrgaoRecebedor() && (
          <Button onClick={openAgendar}>
            <Plus className="h-4 w-4 mr-2" /> Agendar Entrega
          </Button>
        )}
      </div>

      {/* Dashboard Cards */}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
        <Card className="cursor-pointer hover:shadow-md" onClick={() => setStatusFilter('')}>
          <CardContent className="p-4 text-center">
            <Package className="h-6 w-6 mx-auto mb-1 text-muted-foreground" />
            <p className="text-2xl font-bold">{dashboard.total}</p>
            <p className="text-xs text-muted-foreground">Total</p>
          </CardContent>
        </Card>
        <Card className="cursor-pointer hover:shadow-md border-blue-200" onClick={() => setStatusFilter('agendada')}>
          <CardContent className="p-4 text-center">
            <Clock className="h-6 w-6 mx-auto mb-1 text-blue-500" />
            <p className="text-2xl font-bold text-blue-600">{dashboard.agendada}</p>
            <p className="text-xs text-muted-foreground">Agendadas</p>
          </CardContent>
        </Card>
        <Card className="cursor-pointer hover:shadow-md border-green-200" onClick={() => setStatusFilter('entregue')}>
          <CardContent className="p-4 text-center">
            <CheckCircle className="h-6 w-6 mx-auto mb-1 text-green-500" />
            <p className="text-2xl font-bold text-green-600">{dashboard.entregue}</p>
            <p className="text-xs text-muted-foreground">Entregues</p>
          </CardContent>
        </Card>
        <Card className="cursor-pointer hover:shadow-md border-red-200" onClick={() => setStatusFilter('cancelada')}>
          <CardContent className="p-4 text-center">
            <XCircle className="h-6 w-6 mx-auto mb-1 text-red-500" />
            <p className="text-2xl font-bold text-red-600">{dashboard.cancelada}</p>
            <p className="text-xs text-muted-foreground">Canceladas</p>
          </CardContent>
        </Card>
        <Card className="cursor-pointer hover:shadow-md border-yellow-200" onClick={() => setStatusFilter('trocada')}>
          <CardContent className="p-4 text-center">
            <RefreshCw className="h-6 w-6 mx-auto mb-1 text-yellow-500" />
            <p className="text-2xl font-bold text-yellow-600">{dashboard.trocada}</p>
            <p className="text-xs text-muted-foreground">Trocadas</p>
          </CardContent>
        </Card>
      </div>

      {/* Filters */}
      {statusFilter && (
        <div className="flex items-center gap-2">
          <Filter className="h-4 w-4 text-muted-foreground" />
          <Badge variant="secondary">{statusConfig[statusFilter]?.label || statusFilter}</Badge>
          <Button size="sm" variant="ghost" onClick={() => setStatusFilter('')}>Limpar</Button>
        </div>
      )}

      {/* Saldo Contratual por Produto */}
      <Card>
        <CardHeader>
          <CardTitle className="text-lg flex items-center gap-2">
            <Package className="h-5 w-5" /> Saldo Contratual por Produto
          </CardTitle>
        </CardHeader>
        <CardContent>
          {saldoContratosLoading ? (
            <p className="text-center py-4 text-muted-foreground">Carregando...</p>
          ) : saldoContratos.length === 0 ? (
            <p className="text-center py-4 text-muted-foreground">Nenhum contrato ativo encontrado</p>
          ) : (
            <div className="space-y-3">
              {saldoContratos.map((contrato: any) => (
                <Collapsible
                  key={contrato.contrato_id}
                  open={openContratos[contrato.contrato_id] || false}
                  onOpenChange={(open) => setOpenContratos(prev => ({ ...prev, [contrato.contrato_id]: open }))}
                >
                  <CollapsibleTrigger className="w-full">
                    <div className="flex items-center justify-between p-3 rounded-lg border bg-card hover:bg-accent/50 transition-colors">
                      <div className="flex items-center gap-3">
                        {openContratos[contrato.contrato_id] ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
                        <div className="text-left">
                          <p className="font-medium text-sm">Contrato {contrato.numero_contrato}</p>
                          <p className="text-xs text-muted-foreground">{contrato.cooperativa}</p>
                        </div>
                      </div>
                      <div className="flex items-center gap-3">
                        <div className="flex items-center gap-2 w-32">
                          <Progress value={contrato.percentualGeral} className="h-2 flex-1" />
                          <span className="text-xs font-medium">{contrato.percentualGeral}%</span>
                        </div>
                        {contrato.percentualGeral === 100 ? (
                          <Badge className="text-xs bg-green-100 text-green-800">Completo</Badge>
                        ) : (
                          <Badge variant="secondary" className="text-xs">{contrato.produtos.length} produto(s)</Badge>
                        )}
                      </div>
                    </div>
                  </CollapsibleTrigger>
                  <CollapsibleContent>
                    <div className="mt-2 border rounded-lg overflow-hidden">
                      <Table>
                        <TableHeader>
                          <TableRow>
                            <TableHead className="text-xs">Produto</TableHead>
                            <TableHead className="text-xs">Unidade</TableHead>
                            <TableHead className="text-xs text-right">Contratado</TableHead>
                            <TableHead className="text-xs text-right">Entregue</TableHead>
                            <TableHead className="text-xs text-right">Saldo</TableHead>
                            <TableHead className="text-xs w-32">% Execução</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {contrato.produtos.map((prod: any, idx: number) => (
                            <TableRow key={idx} className={prod.percentual === 0 ? 'bg-destructive/5' : prod.percentual === 100 ? 'bg-green-50' : ''}>
                              <TableCell className="text-sm font-medium">{prod.produto}</TableCell>
                              <TableCell className="text-sm text-muted-foreground">{prod.unidade}</TableCell>
                              <TableCell className="text-sm text-right">{prod.contratado}</TableCell>
                              <TableCell className="text-sm text-right text-green-600 font-medium">{prod.entregue}</TableCell>
                              <TableCell className="text-sm text-right font-medium">
                                <span className={prod.saldo > 0 ? 'text-destructive' : 'text-green-600'}>
                                  {prod.saldo}
                                </span>
                              </TableCell>
                              <TableCell>
                                <div className="flex items-center gap-2">
                                  <Progress value={prod.percentual} className="h-2 flex-1" />
                                  <span className="text-xs font-medium w-10 text-right">{prod.percentual}%</span>
                                </div>
                              </TableCell>
                            </TableRow>
                          ))}
                        </TableBody>
                      </Table>
                    </div>
                  </CollapsibleContent>
                </Collapsible>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Saldo por Ponto de Entrega */}
      <Card>
        <CardHeader>
          <CardTitle className="text-lg flex items-center gap-2">
            <MapPin className="h-5 w-5" /> Saldo por Ponto de Entrega
          </CardTitle>
        </CardHeader>
        <CardContent>
          {saldoLoading ? (
            <p className="text-center py-4 text-muted-foreground">Carregando...</p>
          ) : saldoPontos.length === 0 ? (
            <p className="text-center py-4 text-muted-foreground">Nenhum ponto com entregas</p>
          ) : (
            <div className="space-y-3">
              {saldoPontos.map((ponto: any) => (
                <Collapsible
                  key={ponto.id}
                  open={openPontos[ponto.id] || false}
                  onOpenChange={(open) => setOpenPontos(prev => ({ ...prev, [ponto.id]: open }))}
                >
                  <CollapsibleTrigger className="w-full">
                    <div className="flex items-center justify-between p-3 rounded-lg border bg-card hover:bg-accent/50 transition-colors">
                      <div className="flex items-center gap-3">
                        {openPontos[ponto.id] ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
                        <div className="text-left">
                          <p className="font-medium text-sm">{ponto.nome}</p>
                          <p className="text-xs text-muted-foreground">{ponto.tipo}</p>
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        {ponto.totalPendente > 0 ? (
                          <Badge variant="destructive" className="text-xs">{ponto.totalPendente} pendente(s)</Badge>
                        ) : (
                          <Badge className="text-xs bg-green-100 text-green-800">Completo</Badge>
                        )}
                        <Badge variant="secondary" className="text-xs">{ponto.itens.length} produto(s)</Badge>
                      </div>
                    </div>
                  </CollapsibleTrigger>
                  <CollapsibleContent>
                    <div className="mt-2 border rounded-lg overflow-hidden">
                      <Table>
                        <TableHeader>
                          <TableRow>
                            <TableHead className="text-xs">Produto</TableHead>
                            <TableHead className="text-xs">Cooperativa</TableHead>
                            <TableHead className="text-xs text-right">Agendado</TableHead>
                            <TableHead className="text-xs text-right">Entregue</TableHead>
                            <TableHead className="text-xs text-right">Pendente</TableHead>
                            <TableHead className="text-xs w-32">Execução</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {ponto.itens.map((item: any, idx: number) => (
                            <TableRow key={idx} className={item.percentual === 0 ? 'bg-destructive/5' : ''}>
                              <TableCell className="text-sm">
                                {item.produto}
                                <span className="text-xs text-muted-foreground ml-1">({item.unidade})</span>
                              </TableCell>
                              <TableCell className="text-sm">{item.cooperativa}</TableCell>
                              <TableCell className="text-sm text-right">{item.agendado}</TableCell>
                              <TableCell className="text-sm text-right text-green-600 font-medium">{item.entregue}</TableCell>
                              <TableCell className="text-sm text-right font-medium">
                                <span className={item.pendente > 0 ? 'text-destructive' : 'text-green-600'}>
                                  {item.pendente}
                                </span>
                              </TableCell>
                              <TableCell>
                                <div className="flex items-center gap-2">
                                  <Progress value={item.percentual} className="h-2 flex-1" />
                                  <span className="text-xs font-medium w-10 text-right">{item.percentual}%</span>
                                </div>
                              </TableCell>
                            </TableRow>
                          ))}
                        </TableBody>
                      </Table>
                    </div>
                  </CollapsibleContent>
                </Collapsible>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Entregas Table */}
      <Card>
        <CardHeader>
          <CardTitle className="text-lg">Entregas</CardTitle>
        </CardHeader>
        <CardContent>
          {loading ? (
            <p className="text-center py-8 text-muted-foreground">Carregando...</p>
          ) : entregas.length === 0 ? (
            <p className="text-center py-8 text-muted-foreground">Nenhuma entrega encontrada</p>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Data Prevista</TableHead>
                    <TableHead>Ponto</TableHead>
                    <TableHead>Produto</TableHead>
                    <TableHead>Contrato</TableHead>
                    <TableHead>Cooperativa</TableHead>
                    <TableHead>Qtd</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Ações</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {entregas.map((e) => {
                    const sc = statusConfig[e.status] || statusConfig.agendada;
                    return (
                      <TableRow key={e.id}>
                        <TableCell>{format(new Date(e.data_prevista + 'T12:00:00'), 'dd/MM/yyyy')}</TableCell>
                        <TableCell>{e.pnae_pontos_entrega?.nome || '—'}</TableCell>
                        <TableCell>{e.pnae_proposta_itens?.pnae_edital_itens?.nome_produto || '—'}</TableCell>
                        <TableCell>{e.pnae_contratos?.numero_contrato || e.contrato_id?.slice(0, 8) || '—'}</TableCell>
                        <TableCell>{e.cooperativa_nome || '—'}</TableCell>
                        <TableCell>
                          {e.quantidade}
                          {e.status === 'entregue' && e.quantidade_recebida !== null && (
                            <span className="text-green-600 ml-1">(rec: {e.quantidade_recebida})</span>
                          )}
                        </TableCell>
                        <TableCell>
                          <span className={`inline-flex items-center gap-1 px-2 py-1 rounded-full text-xs font-medium ${sc.color}`}>
                            {sc.icon} {sc.label}
                          </span>
                        </TableCell>
                        <TableCell>
                          {e.status === 'agendada' && (
                            <Button size="sm" variant="outline" onClick={() => openStatusUpdate(e)}>
                              Atualizar
                            </Button>
                          )}
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Agendar Dialog */}
      <Dialog open={showAgendar} onOpenChange={setShowAgendar}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Agendar Entrega</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div>
              <Label>Contrato *</Label>
              <Select value={agendarForm.contrato_id} onValueChange={onContratoChange}>
                <SelectTrigger><SelectValue placeholder="Selecione" /></SelectTrigger>
                <SelectContent>
                  {contratos.map((c) => (
                    <SelectItem key={c.id} value={c.id}>
                      {c.numero_contrato || c.id.slice(0, 8)} — {c.cooperativa_nome}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>Ponto de Entrega *</Label>
              <Select value={agendarForm.ponto_entrega_id} onValueChange={(v) => setAgendarForm(prev => ({ ...prev, ponto_entrega_id: v }))}>
                <SelectTrigger><SelectValue placeholder="Selecione" /></SelectTrigger>
                <SelectContent>
                  {pontos.map((p) => (
                    <SelectItem key={p.id} value={p.id}>{p.nome}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            {/* Product balance table */}
            {agendarForm.contrato_id && propostaItens.length > 0 && (
              <div>
                <Label className="mb-2 block">Produtos do Contrato</Label>
                <div className="border rounded-md overflow-hidden">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead className="text-xs">Produto</TableHead>
                        <TableHead className="text-xs text-right">Contratado</TableHead>
                        <TableHead className="text-xs text-right">Agendado</TableHead>
                        <TableHead className="text-xs text-right">Saldo</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {propostaItens.map((i: any) => (
                        <TableRow
                          key={i.id}
                          className={`cursor-pointer ${agendarForm.proposta_item_id === i.id ? 'bg-primary/10' : ''} ${i.saldo_disponivel <= 0 ? 'opacity-50' : ''}`}
                          onClick={() => {
                            if (i.saldo_disponivel > 0) {
                              setAgendarForm(prev => ({ ...prev, proposta_item_id: i.id, quantidade: '' }));
                            }
                          }}
                        >
                          <TableCell className="text-sm">
                            {i.pnae_edital_itens?.nome_produto || '—'}
                            <span className="text-xs text-muted-foreground ml-1">({i.pnae_edital_itens?.unidade || 'kg'})</span>
                          </TableCell>
                          <TableCell className="text-sm text-right">{i.quantidade_ofertada}</TableCell>
                          <TableCell className="text-sm text-right">{i.quantidade_ja_agendada}</TableCell>
                          <TableCell className={`text-sm text-right font-medium ${i.saldo_disponivel <= 0 ? 'text-destructive' : 'text-green-600'}`}>
                            {i.saldo_disponivel}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
                {agendarForm.proposta_item_id && selectedItem?.cronograma_entrega && (
                  <p className="text-xs text-muted-foreground mt-1">
                    📅 Cronograma: {selectedItem.cronograma_entrega}
                  </p>
                )}
              </div>
            )}
            {agendarForm.contrato_id && propostaItens.length === 0 && (
              <div className="flex items-center gap-2 p-3 bg-yellow-50 rounded-md border border-yellow-200">
                <AlertTriangle className="h-4 w-4 text-yellow-600" />
                <p className="text-sm text-yellow-800">Nenhum produto encontrado neste contrato</p>
              </div>
            )}
            <div>
              <Label>Data Prevista *</Label>
              <Input type="date" value={agendarForm.data_prevista} onChange={(e) => setAgendarForm(prev => ({ ...prev, data_prevista: e.target.value }))} />
            </div>
            <div>
              <Label>Quantidade * {selectedItem ? `(máx: ${saldoDisponivel} ${selectedItem.pnae_edital_itens?.unidade || 'kg'})` : ''}</Label>
              <Input
                type="number"
                min={1}
                max={saldoDisponivel || undefined}
                value={agendarForm.quantidade}
                onChange={(e) => setAgendarForm(prev => ({ ...prev, quantidade: e.target.value }))}
                disabled={!agendarForm.proposta_item_id}
              />
              {agendarForm.quantidade && Number(agendarForm.quantidade) > saldoDisponivel && (
                <p className="text-xs text-destructive mt-1 flex items-center gap-1">
                  <AlertTriangle className="h-3 w-3" /> Quantidade excede o saldo disponível
                </p>
              )}
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowAgendar(false)}>Cancelar</Button>
            <Button onClick={handleAgendar}>Agendar</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Status Update Dialog */}
      <Dialog open={showStatus} onOpenChange={setShowStatus}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Atualizar Status</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div>
              <Label>Novo Status *</Label>
              <Select value={statusForm.status} onValueChange={(v) => setStatusForm(prev => ({ ...prev, status: v }))}>
                <SelectTrigger><SelectValue placeholder="Selecione" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="entregue">✅ Entregue</SelectItem>
                  <SelectItem value="cancelada">❌ Cancelada</SelectItem>
                  <SelectItem value="trocada">🔄 Trocada</SelectItem>
                </SelectContent>
              </Select>
            </div>
            {statusForm.status === 'entregue' && (
              <div>
                <Label>Quantidade Recebida</Label>
                <Input type="number" value={statusForm.quantidade_recebida} onChange={(e) => setStatusForm(prev => ({ ...prev, quantidade_recebida: e.target.value }))} />
              </div>
            )}
            <div>
              <Label>Observação</Label>
              <Textarea value={statusForm.observacao} onChange={(e) => setStatusForm(prev => ({ ...prev, observacao: e.target.value }))} />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowStatus(false)}>Cancelar</Button>
            <Button onClick={handleStatusUpdate}>Confirmar</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default PnaeExecucao;
