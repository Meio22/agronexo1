import { invokePnae } from '@/lib/pnaeDb';
import React, { useState, useEffect, useMemo } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { supabase } from '@/integrations/supabase/client';
import { toast } from '@/hooks/use-toast';
import { format } from 'date-fns';
import { LogIn, LogOut, CheckCircle, XCircle, RefreshCw, Clock, MapPin, Truck, Filter, Search } from 'lucide-react';

interface PontoUser {
  id: string;
  nome: string;
  email: string;
  tipo: string;
  ponto_entrega_id: string;
  prefeitura_id: string;
  pnae_pontos_entrega?: { id: string; nome: string; tipo: string; prefeitura_id: string };
}

interface Entrega {
  id: string;
  contrato_id: string;
  data_prevista: string;
  quantidade: number;
  status: string;
  data_efetiva: string | null;
  quantidade_recebida: number | null;
  observacao: string | null;
  cooperativa_nome?: string;
  pnae_contratos?: { id: string; numero_contrato: string };
  pnae_proposta_itens?: { id: string; pnae_edital_itens: { nome_produto: string; unidade: string } };
}

const statusConfig: Record<string, { label: string; color: string; icon: React.ReactNode }> = {
  agendada: { label: 'Agendada', color: 'bg-blue-100 text-blue-800', icon: <Clock className="h-4 w-4" /> },
  entregue: { label: 'Entregue', color: 'bg-green-100 text-green-800', icon: <CheckCircle className="h-4 w-4" /> },
  cancelada: { label: 'Recusada', color: 'bg-red-100 text-red-800', icon: <XCircle className="h-4 w-4" /> },
  trocada: { label: 'Alterada', color: 'bg-yellow-100 text-yellow-800', icon: <RefreshCw className="h-4 w-4" /> },
};

const PnaePontoAcesso = () => {
  const [user, setUser] = useState<PontoUser | null>(() => {
    const saved = sessionStorage.getItem('pnae_ponto_session');
    return saved ? JSON.parse(saved) : null;
  });
  const [email, setEmail] = useState('');
  const [senha, setSenha] = useState('');
  const [logging, setLogging] = useState(false);
  const [entregas, setEntregas] = useState<Entrega[]>([]);
  const [loading, setLoading] = useState(false);

  // Filters
  const [filterData, setFilterData] = useState('');
  const [filterProduto, setFilterProduto] = useState('');
  const [filterCooperativa, setFilterCooperativa] = useState('all');
  const [showFilters, setShowFilters] = useState(false);

  // Status update
  const [showStatus, setShowStatus] = useState(false);
  const [selectedEntrega, setSelectedEntrega] = useState<Entrega | null>(null);
  const [statusForm, setStatusForm] = useState({ status: '', quantidade_recebida: '', observacao: '' });

  const handleLogin = async () => {
    if (!email || !senha) { toast({ title: 'Preencha email e senha', variant: 'destructive' }); return; }
    setLogging(true);
    const { data, error } = await invokePnae('pnae-execucao', {
      body: { action: 'auth-ponto', email, senha },
    });
    setLogging(false);
    if (error || data?.error) {
      toast({ title: data?.error || 'Erro na autenticação', variant: 'destructive' });
      return;
    }
    setUser(data);
    sessionStorage.setItem('pnae_ponto_session', JSON.stringify(data));
  };

  const handleLogout = () => {
    setUser(null);
    sessionStorage.removeItem('pnae_ponto_session');
    setEntregas([]);
  };

  const fetchEntregas = async () => {
    if (!user) return;
    setLoading(true);
    const { data } = await invokePnae('pnae-execucao', {
      body: { action: 'list-entregas', ponto_entrega_id: user.ponto_entrega_id },
    });
    setEntregas(data || []);
    setLoading(false);
  };

  useEffect(() => { if (user) fetchEntregas(); }, [user]);

  // Derived filter options
  const cooperativas = useMemo(() => {
    const names = [...new Set(entregas.map(e => e.cooperativa_nome).filter(Boolean))];
    return names.sort();
  }, [entregas]);

  // Filtered entregas
  const filteredEntregas = useMemo(() => {
    return entregas.filter(e => {
      if (filterData && e.data_prevista !== filterData) return false;
      if (filterProduto && !(e.pnae_proposta_itens?.pnae_edital_itens?.nome_produto || '').toLowerCase().includes(filterProduto.toLowerCase())) return false;
      if (filterCooperativa && filterCooperativa !== 'all' && e.cooperativa_nome !== filterCooperativa) return false;
      return true;
    });
  }, [entregas, filterData, filterProduto, filterCooperativa]);

  const agendadas = filteredEntregas.filter(e => e.status === 'agendada');
  const historico = filteredEntregas.filter(e => e.status !== 'agendada');

  const openAction = (e: Entrega, action: string) => {
    setSelectedEntrega(e);
    setStatusForm({
      status: action,
      quantidade_recebida: String(e.quantidade),
      observacao: '',
    });
    setShowStatus(true);
  };

  const handleStatusUpdate = async () => {
    if (!statusForm.status) { toast({ title: 'Selecione um status', variant: 'destructive' }); return; }
    if (statusForm.status === 'cancelada' && !statusForm.observacao.trim()) {
      toast({ title: 'Motivo da recusa é obrigatório', variant: 'destructive' });
      return;
    }
    const { data, error } = await invokePnae('pnae-execucao', {
      body: {
        action: 'atualizar-status',
        id: selectedEntrega!.id,
        status: statusForm.status,
        quantidade_recebida: statusForm.status === 'entregue' || statusForm.status === 'trocada' ? Number(statusForm.quantidade_recebida) : null,
        observacao: statusForm.observacao || null,
        registrado_por: user!.id,
      },
    });
    if (error || data?.error) {
      toast({ title: data?.error || 'Erro ao atualizar', variant: 'destructive' });
      return;
    }
    toast({ title: 'Status atualizado com sucesso!' });
    setShowStatus(false);
    fetchEntregas();
  };

  // Login screen
  if (!user) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center p-4">
        <Card className="w-full max-w-md">
          <CardHeader className="text-center">
            <MapPin className="h-10 w-10 mx-auto mb-2 text-primary" />
            <CardTitle className="text-xl">Acesso do Órgão Recebedor</CardTitle>
            <p className="text-sm text-muted-foreground">Entre com suas credenciais para gerenciar entregas</p>
          </CardHeader>
          <CardContent className="space-y-4">
            <div><Label>Email</Label><Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="seu@email.com" /></div>
            <div><Label>Senha</Label><Input type="password" value={senha} onChange={(e) => setSenha(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && handleLogin()} /></div>
            <Button className="w-full" onClick={handleLogin} disabled={logging}>
              <LogIn className="h-4 w-4 mr-2" /> {logging ? 'Entrando...' : 'Entrar'}
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background">
      {/* Header */}
      <div className="border-b bg-card px-4 py-3 sticky top-0 z-10">
        <div className="flex items-center justify-between max-w-4xl mx-auto">
          <div className="flex items-center gap-2">
            <MapPin className="h-5 w-5 text-primary" />
            <div>
              <p className="text-sm font-semibold">{user.pnae_pontos_entrega?.nome || 'Ponto de Entrega'}</p>
              <p className="text-xs text-muted-foreground">{user.nome} • {user.tipo === 'gestor' ? 'Gestor' : 'Órgão Recebedor'}</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Button size="sm" variant="outline" onClick={() => setShowFilters(!showFilters)}>
              <Filter className="h-4 w-4" />
            </Button>
            <Button size="sm" variant="ghost" onClick={handleLogout}>
              <LogOut className="h-4 w-4" />
            </Button>
          </div>
        </div>
      </div>

      <div className="max-w-4xl mx-auto p-4 space-y-4">
        {/* Filters */}
        {showFilters && (
          <Card>
            <CardContent className="p-4 space-y-3">
              <p className="text-sm font-medium flex items-center gap-1"><Filter className="h-4 w-4" /> Filtros</p>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <Label className="text-xs">Data</Label>
                  <Input type="date" value={filterData} onChange={(e) => setFilterData(e.target.value)} />
                </div>
                <div>
                  <Label className="text-xs">Produto</Label>
                  <div className="relative">
                    <Search className="absolute left-2 top-2.5 h-4 w-4 text-muted-foreground" />
                    <Input className="pl-8" placeholder="Buscar produto..." value={filterProduto} onChange={(e) => setFilterProduto(e.target.value)} />
                  </div>
                </div>
                <div>
                  <Label className="text-xs">Cooperativa</Label>
                  <Select value={filterCooperativa} onValueChange={setFilterCooperativa}>
                    <SelectTrigger><SelectValue placeholder="Todas" /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">Todas</SelectItem>
                      {cooperativas.map(c => (
                        <SelectItem key={c} value={c!}>{c}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>
              {(filterData || filterProduto || filterCooperativa !== 'all') && (
                <Button size="sm" variant="ghost" onClick={() => { setFilterData(''); setFilterProduto(''); setFilterCooperativa('all'); }}>
                  Limpar filtros
                </Button>
              )}
            </CardContent>
          </Card>
        )}

        {/* Summary Cards */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <Card><CardContent className="p-3 text-center">
            <p className="text-2xl font-bold text-blue-600">{agendadas.length}</p>
            <p className="text-xs text-muted-foreground">Agendadas</p>
          </CardContent></Card>
          <Card><CardContent className="p-3 text-center">
            <p className="text-2xl font-bold text-green-600">{filteredEntregas.filter(e => e.status === 'entregue').length}</p>
            <p className="text-xs text-muted-foreground">Validadas</p>
          </CardContent></Card>
          <Card><CardContent className="p-3 text-center">
            <p className="text-2xl font-bold text-red-600">{filteredEntregas.filter(e => e.status === 'cancelada').length}</p>
            <p className="text-xs text-muted-foreground">Recusadas</p>
          </CardContent></Card>
          <Card><CardContent className="p-3 text-center">
            <p className="text-2xl font-bold text-yellow-600">{filteredEntregas.filter(e => e.status === 'trocada').length}</p>
            <p className="text-xs text-muted-foreground">Alteradas</p>
          </CardContent></Card>
        </div>

        {/* Agendadas */}
        <div>
          <h2 className="text-lg font-semibold mb-3 flex items-center gap-2">
            <Truck className="h-5 w-5" /> Entregas Pendentes ({agendadas.length})
          </h2>
          {loading ? (
            <p className="text-muted-foreground text-center py-8">Carregando...</p>
          ) : agendadas.length === 0 ? (
            <Card><CardContent className="py-8 text-center text-muted-foreground">Nenhuma entrega pendente</CardContent></Card>
          ) : (
            <div className="space-y-3">
              {agendadas.map((e) => (
                <Card key={e.id} className="hover:shadow-md transition-shadow">
                  <CardContent className="p-4">
                    <div className="flex flex-col gap-3">
                      <div className="space-y-1">
                        <p className="font-medium text-base">
                          {e.pnae_proposta_itens?.pnae_edital_itens?.nome_produto || 'Produto'}
                        </p>
                        <div className="flex flex-wrap gap-2 text-sm text-muted-foreground">
                          <span>📅 {format(new Date(e.data_prevista + 'T12:00:00'), 'dd/MM/yyyy')}</span>
                          <span>📦 {e.quantidade} {e.pnae_proposta_itens?.pnae_edital_itens?.unidade || 'kg'}</span>
                        </div>
                        {e.cooperativa_nome && <p className="text-sm text-muted-foreground">🏭 {e.cooperativa_nome}</p>}
                        {e.pnae_contratos?.numero_contrato && (
                          <p className="text-xs text-muted-foreground">Contrato: {e.pnae_contratos.numero_contrato}</p>
                        )}
                      </div>
                      <div className="flex flex-wrap gap-2">
                        <Button size="sm" className="bg-green-600 hover:bg-green-700 flex-1 sm:flex-none" onClick={() => openAction(e, 'entregue')}>
                          <CheckCircle className="h-4 w-4 mr-1" /> Validar
                        </Button>
                        <Button size="sm" variant="destructive" className="flex-1 sm:flex-none" onClick={() => openAction(e, 'cancelada')}>
                          <XCircle className="h-4 w-4 mr-1" /> Recusar
                        </Button>
                        <Button size="sm" variant="outline" className="flex-1 sm:flex-none" onClick={() => openAction(e, 'trocada')}>
                          <RefreshCw className="h-4 w-4 mr-1" /> Alterar
                        </Button>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </div>

        {/* Histórico */}
        {historico.length > 0 && (
          <div>
            <h2 className="text-lg font-semibold mb-3">Histórico ({historico.length})</h2>
            <div className="space-y-2">
              {historico.map((e) => {
                const sc = statusConfig[e.status] || statusConfig.agendada;
                return (
                  <Card key={e.id} className="opacity-80">
                    <CardContent className="p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div>
                        <p className="text-sm font-medium">{e.pnae_proposta_itens?.pnae_edital_itens?.nome_produto || 'Produto'}</p>
                        <p className="text-xs text-muted-foreground">
                          {format(new Date(e.data_prevista + 'T12:00:00'), 'dd/MM/yyyy')} — {e.quantidade} {e.pnae_proposta_itens?.pnae_edital_itens?.unidade || 'un'}
                          {e.quantidade_recebida !== null && ` (recebido: ${e.quantidade_recebida})`}
                        </p>
                        {e.cooperativa_nome && <p className="text-xs text-muted-foreground">{e.cooperativa_nome}</p>}
                        {e.observacao && <p className="text-xs italic mt-1">{e.observacao}</p>}
                      </div>
                      <span className={`inline-flex items-center gap-1 px-2 py-1 rounded-full text-xs font-medium whitespace-nowrap ${sc.color}`}>
                        {sc.icon} {sc.label}
                      </span>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* Status Dialog */}
      <Dialog open={showStatus} onOpenChange={setShowStatus}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {statusForm.status === 'entregue' && '✅ Validar Entrega'}
              {statusForm.status === 'cancelada' && '❌ Recusar Entrega'}
              {statusForm.status === 'trocada' && '✏️ Alterar Entrega'}
              {!statusForm.status && 'Registrar Status'}
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div className="p-3 bg-muted rounded-lg text-sm">
              <p className="font-medium">{selectedEntrega?.pnae_proposta_itens?.pnae_edital_itens?.nome_produto || 'Produto'}</p>
              <p>Quantidade prevista: {selectedEntrega?.quantidade} {selectedEntrega?.pnae_proposta_itens?.pnae_edital_itens?.unidade || 'un'}</p>
              {selectedEntrega?.cooperativa_nome && <p>Cooperativa: {selectedEntrega.cooperativa_nome}</p>}
            </div>

            {(statusForm.status === 'entregue' || statusForm.status === 'trocada') && (
              <div>
                <Label>Quantidade Recebida *</Label>
                <Input type="number" value={statusForm.quantidade_recebida} onChange={(e) => setStatusForm(prev => ({ ...prev, quantidade_recebida: e.target.value }))} />
              </div>
            )}

            <div>
              <Label>{statusForm.status === 'cancelada' ? 'Motivo da Recusa *' : 'Observação'}</Label>
              <Textarea
                value={statusForm.observacao}
                onChange={(e) => setStatusForm(prev => ({ ...prev, observacao: e.target.value }))}
                placeholder={statusForm.status === 'cancelada' ? 'Informe o motivo da recusa...' : 'Observação opcional...'}
                rows={3}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowStatus(false)}>Cancelar</Button>
            <Button
              onClick={handleStatusUpdate}
              className={statusForm.status === 'entregue' ? 'bg-green-600 hover:bg-green-700' : statusForm.status === 'cancelada' ? '' : ''}
              variant={statusForm.status === 'cancelada' ? 'destructive' : 'default'}
            >
              Confirmar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default PnaePontoAcesso;
