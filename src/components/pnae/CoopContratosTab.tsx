import { invokePnae } from '@/lib/pnaeDb';
import React, { useEffect, useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Progress } from '@/components/ui/progress';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from '@/components/ui/dialog';
import { supabase } from '@/integrations/supabase/client';
import { toast } from '@/hooks/use-toast';
import { FileText, Loader2, Eye, CheckCircle, Clock, Edit, Truck, Package, Download } from 'lucide-react';
import { format } from 'date-fns';

interface CoopContratosTabProps {
  cooperativaId: string;
}

const statusBadge = (status: string) => {
  const map: Record<string, { label: string; variant: 'default' | 'secondary' | 'destructive' | 'outline'; icon: React.ReactNode }> = {
    rascunho: { label: 'Rascunho', variant: 'secondary', icon: <Edit className="h-3 w-3" /> },
    aguardando_assinatura: { label: 'Aguardando Assinatura', variant: 'outline', icon: <Clock className="h-3 w-3" /> },
    ativo: { label: 'Ativo', variant: 'default', icon: <CheckCircle className="h-3 w-3" /> },
    concluido: { label: 'Concluído', variant: 'secondary', icon: null },
    cancelado: { label: 'Cancelado', variant: 'destructive', icon: null },
  };
  const s = map[status] || { label: status, variant: 'outline' as const, icon: null };
  return <Badge variant={s.variant} className="gap-1">{s.icon}{s.label}</Badge>;
};

const entregaStatusBadge = (status: string) => {
  const map: Record<string, { label: string; variant: 'default' | 'secondary' | 'destructive' | 'outline' }> = {
    agendada: { label: 'Agendada', variant: 'outline' },
    em_transito: { label: 'Em Trânsito', variant: 'secondary' },
    entregue: { label: 'Entregue', variant: 'default' },
    recebida: { label: 'Recebida', variant: 'default' },
    recusada: { label: 'Recusada', variant: 'destructive' },
    cancelada: { label: 'Cancelada', variant: 'destructive' },
  };
  const s = map[status] || { label: status, variant: 'outline' as const };
  return <Badge variant={s.variant}>{s.label}</Badge>;
};

// ─── Contratos List Sub-Tab ───
const ContratosSubTab: React.FC<{ cooperativaId: string }> = ({ cooperativaId }) => {
  const [contratos, setContratos] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [detailOpen, setDetailOpen] = useState(false);
  const [selectedContrato, setSelectedContrato] = useState<any>(null);
  const [contratoItens, setContratoItens] = useState<any[]>([]);
  const [saldoProdutos, setSaldoProdutos] = useState<any[]>([]);
  const [signOpen, setSignOpen] = useState(false);
  const [signName, setSignName] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => { fetchContratos(); }, [cooperativaId]);

  const fetchContratos = async () => {
    setLoading(true);
    const { data, error } = await invokePnae('pnae-contratos', {
      body: { action: 'list', cooperativa_id: cooperativaId },
    });
    if (error) toast({ title: 'Erro ao buscar contratos', variant: 'destructive' });
    setContratos(data?.contratos || []);
    setLoading(false);
  };

  const openDetail = async (contrato: any) => {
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

    // Fetch saldo por produto for active contracts
    if (['ativo', 'vigente', 'em_execucao'].includes(contrato.status)) {
      const { data: saldoData } = await invokePnae('pnae-execucao', {
        body: { action: 'saldo-contratos', cooperativa_id: cooperativaId },
      });
      const contratoSaldo = (saldoData || []).find((s: any) => s.contrato_id === contrato.id);
      setSaldoProdutos(contratoSaldo?.produtos || []);
    } else {
      setSaldoProdutos([]);
    }
    setDetailOpen(true);
  };

  const handleSign = async () => {
    if (!selectedContrato || !signName.trim()) {
      toast({ title: 'Informe o nome do representante', variant: 'destructive' });
      return;
    }
    setSubmitting(true);
    const { data, error } = await invokePnae('pnae-contratos', {
      body: { action: 'sign-cooperative', contrato_id: selectedContrato.id, assinado_cooperativa_por: signName.trim() },
    });
    setSubmitting(false);
    if (error || data?.error) {
      toast({ title: data?.error || 'Erro ao assinar contrato', variant: 'destructive' });
      return;
    }
    toast({ title: 'Contrato assinado com sucesso!' });
    setSignOpen(false);
    setDetailOpen(false);
    fetchContratos();
  };

  const handleDownloadDoc = async (contratoId: string) => {
    const { data, error } = await invokePnae('pnae-contratos', {
      body: { action: 'get-document-url', contrato_id: contratoId },
    });
    if (error || data?.error) {
      toast({ title: 'Erro ao baixar documento', variant: 'destructive' });
      return;
    }
    if (data?.url) window.open(data.url, '_blank');
  };

  if (loading) return <div className="flex items-center gap-2 p-6 text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" /> Carregando contratos...</div>;

  if (contratos.length === 0) {
    return (
      <Card>
        <CardContent className="py-8 text-center text-muted-foreground">
          <FileText className="h-12 w-12 mx-auto mb-3 opacity-40" />
          <p>Nenhum contrato PNAE encontrado.</p>
          <p className="text-sm">Contratos são gerados a partir de propostas aceitas pelas prefeituras.</p>
        </CardContent>
      </Card>
    );
  }

  return (
    <>
      <Card>
        <CardHeader><CardTitle className="text-lg">Contratos PNAE</CardTitle></CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Nº / Edital</TableHead>
                <TableHead>Total Contratado</TableHead>
                <TableHead>Total Entregue</TableHead>
                <TableHead>Progresso</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Ações</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {contratos.map((c) => {
                const contratado = Number(c.total_contratado || 0);
                const entregue = Number(c.total_entregue || 0);
                const pct = contratado > 0 ? Math.min((entregue / contratado) * 100, 100) : 0;
                return (
                  <TableRow key={c.id} className={c.status === 'aguardando_assinatura' ? 'bg-accent/20' : ''}>
                    <TableCell className="font-medium">
                      {c.numero_contrato && <p className="text-xs text-primary font-semibold">Nº {c.numero_contrato}</p>}
                      <p>{c.edital_titulo || '—'}</p>
                      {c.edital_numero && <p className="text-xs text-muted-foreground">Edital Nº {c.edital_numero}</p>}
                    </TableCell>
                    <TableCell>R$ {contratado.toFixed(2)}</TableCell>
                    <TableCell>R$ {entregue.toFixed(2)}</TableCell>
                    <TableCell>
                      <div className="flex items-center gap-2">
                        <Progress value={pct} className="w-20 h-2" />
                        <span className="text-xs">{pct.toFixed(0)}%</span>
                      </div>
                    </TableCell>
                    <TableCell>{statusBadge(c.status)}</TableCell>
                    <TableCell className="text-right">
                      <Button variant="ghost" size="sm" onClick={() => openDetail(c)}>
                        <Eye className="h-4 w-4 mr-1" />
                        {c.status === 'aguardando_assinatura' ? 'Revisar' : 'Ver'}
                      </Button>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      {/* Detail Modal */}
      <Dialog open={detailOpen} onOpenChange={setDetailOpen}>
        <DialogContent className="max-w-2xl max-h-[80vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Detalhes do Contrato</DialogTitle>
            <DialogDescription>
              {selectedContrato?.edital_titulo} {selectedContrato?.numero_contrato ? `— Nº ${selectedContrato.numero_contrato}` : ''}
            </DialogDescription>
          </DialogHeader>

          {selectedContrato && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-4 text-sm">
                <div>
                  <p className="text-muted-foreground">Status</p>
                  <div className="mt-1">{statusBadge(selectedContrato.status)}</div>
                </div>
                <div>
                  <p className="text-muted-foreground">Valor Contratado</p>
                  <p className="font-bold">R$ {Number(selectedContrato.total_contratado || 0).toFixed(2)}</p>
                </div>
                {selectedContrato.objeto && (
                  <div className="col-span-2">
                    <p className="text-muted-foreground">Objeto</p>
                    <p>{selectedContrato.objeto}</p>
                  </div>
                )}
                {(selectedContrato.vigencia_inicio || selectedContrato.vigencia_fim) && (
                  <div className="col-span-2">
                    <p className="text-muted-foreground">Vigência</p>
                    <p>
                      {selectedContrato.vigencia_inicio ? format(new Date(selectedContrato.vigencia_inicio), 'dd/MM/yyyy') : '—'}
                      {' a '}
                      {selectedContrato.vigencia_fim ? format(new Date(selectedContrato.vigencia_fim), 'dd/MM/yyyy') : '—'}
                    </p>
                  </div>
                )}
              </div>

              {/* Download contract document */}
              {selectedContrato.documento_path && (
                <Button variant="outline" size="sm" onClick={() => handleDownloadDoc(selectedContrato.id)}>
                  <Download className="h-4 w-4 mr-1" /> Baixar Contrato Assinado
                </Button>
              )}

              {/* Signatures */}
              {selectedContrato.assinado_prefeitura_por && (
                <div className="border rounded-md p-3 text-sm bg-muted/30">
                  <h4 className="font-semibold mb-1">Assinatura da Prefeitura</h4>
                  <p>{selectedContrato.assinado_prefeitura_por}
                    {selectedContrato.assinado_prefeitura_em && ` — ${format(new Date(selectedContrato.assinado_prefeitura_em), 'dd/MM/yyyy HH:mm')}`}
                  </p>
                </div>
              )}

              {/* Saldo por Produto */}
              {saldoProdutos.length > 0 && (
                <div>
                  <h4 className="font-semibold text-sm mb-2 flex items-center gap-1"><Package className="h-4 w-4" /> Saldo por Produto</h4>
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Produto</TableHead>
                        <TableHead>Unidade</TableHead>
                        <TableHead>Contratado</TableHead>
                        <TableHead>Entregue</TableHead>
                        <TableHead>Pendente</TableHead>
                        <TableHead>%</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {saldoProdutos.map((p: any, idx: number) => (
                        <TableRow key={idx}>
                          <TableCell className="font-medium">{p.produto}</TableCell>
                          <TableCell>{p.unidade}</TableCell>
                          <TableCell>{p.contratado}</TableCell>
                          <TableCell>{p.entregue}</TableCell>
                          <TableCell className={p.saldo > 0 ? 'text-orange-600 font-semibold' : 'text-green-600'}>{p.saldo}</TableCell>
                          <TableCell>
                            <div className="flex items-center gap-2">
                              <Progress value={p.percentual} className="w-16 h-2" />
                              <span className="text-xs">{p.percentual}%</span>
                            </div>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              )}

              {/* Items */}
              {contratoItens.length > 0 && saldoProdutos.length === 0 && (
                <div>
                  <h4 className="font-semibold text-sm mb-2">Itens do Contrato</h4>
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Produto</TableHead>
                        <TableHead>Quantidade</TableHead>
                        <TableHead>Preço Unit.</TableHead>
                        <TableHead>Subtotal</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {contratoItens.map((item: any) => (
                        <TableRow key={item.id}>
                          <TableCell className="font-medium">{item.nome_produto}</TableCell>
                          <TableCell>{Number(item.quantidade_ofertada)} {item.unidade}</TableCell>
                          <TableCell>R$ {Number(item.preco_ofertado).toFixed(2)}</TableCell>
                          <TableCell>R$ {(Number(item.quantidade_ofertada) * Number(item.preco_ofertado)).toFixed(2)}</TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              )}

              {selectedContrato.status === 'aguardando_assinatura' && (
                <DialogFooter>
                  <Button onClick={() => { setSignName(''); setSignOpen(true); }}>
                    <CheckCircle className="h-4 w-4 mr-1" /> Assinar Contrato
                  </Button>
                </DialogFooter>
              )}
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Sign Modal */}
      <Dialog open={signOpen} onOpenChange={setSignOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Assinar Contrato</DialogTitle>
            <DialogDescription>Ao assinar, o contrato será ativado e a execução poderá iniciar.</DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div>
              <Label>Nome Completo do Representante Legal *</Label>
              <Input placeholder="Nome completo" value={signName} onChange={e => setSignName(e.target.value)} />
            </div>
            <div className="text-sm text-muted-foreground border rounded-md p-3 bg-muted/30">
              Declaro que li e concordo com os termos do contrato acima e confirmo que as informações prestadas são verdadeiras.
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setSignOpen(false)}>Cancelar</Button>
            <Button onClick={handleSign} disabled={submitting || !signName.trim()}>
              <CheckCircle className="h-4 w-4 mr-1" /> Assinar Contrato
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
};

// ─── Entregas Agendadas Sub-Tab ───
const EntregasSubTab: React.FC<{ cooperativaId: string }> = ({ cooperativaId }) => {
  const [entregas, setEntregas] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState('all');

  useEffect(() => { fetchEntregas(); }, [cooperativaId]);

  const fetchEntregas = async () => {
    setLoading(true);
    const { data, error } = await invokePnae('pnae-execucao', {
      body: { action: 'list-entregas', cooperativa_id: cooperativaId },
    });
    if (error) toast({ title: 'Erro ao buscar entregas', variant: 'destructive' });
    setEntregas(data || []);
    setLoading(false);
  };

  const filtered = statusFilter === 'all' ? entregas : entregas.filter((e: any) => e.status === statusFilter);

  if (loading) return <div className="flex items-center gap-2 p-6 text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" /> Carregando entregas...</div>;

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center justify-between">
          <CardTitle className="text-lg flex items-center gap-2"><Truck className="h-5 w-5" /> Entregas Agendadas</CardTitle>
          <Select value={statusFilter} onValueChange={setStatusFilter}>
            <SelectTrigger className="w-[180px]">
              <SelectValue placeholder="Filtrar status" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Todos</SelectItem>
              <SelectItem value="agendada">Agendada</SelectItem>
              <SelectItem value="em_transito">Em Trânsito</SelectItem>
              <SelectItem value="entregue">Entregue</SelectItem>
              <SelectItem value="recebida">Recebida</SelectItem>
              <SelectItem value="recusada">Recusada</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </CardHeader>
      <CardContent>
        {filtered.length === 0 ? (
          <div className="py-8 text-center text-muted-foreground">
            <Truck className="h-12 w-12 mx-auto mb-3 opacity-40" />
            <p>Nenhuma entrega encontrada.</p>
          </div>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Data Prevista</TableHead>
                <TableHead>Produto</TableHead>
                <TableHead>Quantidade</TableHead>
                <TableHead>Ponto de Entrega</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Valor Estimado</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filtered.map((e: any) => {
                const produto = e.pnae_proposta_itens?.pnae_edital_itens?.nome_produto || '—';
                const unidade = e.pnae_proposta_itens?.pnae_edital_itens?.unidade || '';
                const ponto = e.pnae_pontos_entrega?.nome || '—';
                const preco = Number(e.pnae_proposta_itens?.preco_ofertado || 0);
                const valor = Number(e.quantidade || 0) * preco;
                return (
                  <TableRow key={e.id}>
                    <TableCell>{e.data_prevista ? format(new Date(e.data_prevista + 'T00:00:00'), 'dd/MM/yyyy') : '—'}</TableCell>
                    <TableCell className="font-medium">{produto}</TableCell>
                    <TableCell>{Number(e.quantidade)} {unidade}</TableCell>
                    <TableCell>{ponto}</TableCell>
                    <TableCell>{entregaStatusBadge(e.status)}</TableCell>
                    <TableCell>R$ {valor.toFixed(2)}</TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        )}
      </CardContent>
    </Card>
  );
};

// ─── Main Component ───
const CoopContratosTab: React.FC<CoopContratosTabProps> = ({ cooperativaId }) => {
  return (
    <Tabs defaultValue="contratos" className="space-y-4">
      <TabsList>
        <TabsTrigger value="contratos"><FileText className="h-4 w-4 mr-1" /> Contratos</TabsTrigger>
        <TabsTrigger value="entregas"><Truck className="h-4 w-4 mr-1" /> Entregas Agendadas</TabsTrigger>
      </TabsList>
      <TabsContent value="contratos">
        <ContratosSubTab cooperativaId={cooperativaId} />
      </TabsContent>
      <TabsContent value="entregas">
        <EntregasSubTab cooperativaId={cooperativaId} />
      </TabsContent>
    </Tabs>
  );
};

export default CoopContratosTab;
