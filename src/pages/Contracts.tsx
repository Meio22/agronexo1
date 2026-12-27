import { openStorageFile } from '@/utils/fileUpload';
import React, { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Plus, Sparkles, Edit, Trash2, Eye, Download, FileText, Package, Filter, CheckCircle2 } from 'lucide-react';
import { Progress } from '@/components/ui/progress';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { KpiCard } from '@/components/ui/KpiCard';
import { StatusPill } from '@/components/ui/StatusPill';
import { EntregasMes } from '@/components/contracts/EntregasMes';
import { SaldoLivre } from '@/components/contracts/SaldoLivre';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { VendaFormDialog } from '@/components/contracts/VendaFormDialog';
import { LerDocumentoDialog, type VendaLida } from '@/components/contracts/LerDocumentoDialog';
import { Oportunidades } from '@/components/contracts/Oportunidades';
import { deleteContractFile, uploadContractFile } from '@/utils/contractFileUpload';
import { useCadastrosVenda } from '@/hooks/useVendas';
import { fetchAll } from '@/lib/fetchAll';
import { ETAPAS, canalDe, dataBR, emAndamento, firmada, situacao, vendaDaChamada, type ItemBanco, type Venda } from '@/lib/vendas';


import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useToast } from '@/hooks/use-toast';
import { useOrganizationQuery } from '@/hooks/useOrganizationId';
import ContractProductsModal from '@/components/ContractProductsModal';
import ContractsDashboard from '@/components/ContractsDashboard';
import ContractMembersExportDialog from '@/components/contracts/ContractMembersExportDialog';
import { Contract } from '@/types/index';

const Contracts = () => {
  const { organizationId, loading: orgLoading } = useOrganizationQuery();
  const [formAberto, setFormAberto] = useState(false);
  const [editando, setEditando] = useState<{ venda: Venda; itens: ItemBanco[] } | null>(null);
  const [inicial, setInicial] = useState<VendaLida | null>(null);
  const [lendo, setLendo] = useState(false);
  const [aba, setAba] = useState('vendas');
  const [etapa, setEtapa] = useState<string | null>(null);
  const location = useLocation();
  const navigate = useNavigate();
  const [selectedContractForProducts, setSelectedContractForProducts] = useState<Contract | null>(null);
  const [isProductsModalOpen, setIsProductsModalOpen] = useState(false);
  const [filterType, setFilterType] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'open' | 'active' | 'delivered' | 'cancelled'>('all');
  const [pageSize, setPageSize] = useState<number>(30);
  const [page, setPage] = useState<number>(1);
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const { data: contracts = [], isLoading } = useQuery({
    queryKey: ['contracts', organizationId],
    queryFn: async () => {
      if (!organizationId) return [];
      return fetchAll<Venda>((a, b) => supabase.from('contracts').select('*').eq('organization_id', organizationId).order('created_at', { ascending: false }).order('id').range(a, b));
    },
    enabled: !!organizationId,
  });

  const { data: contractProducts = [] } = useQuery({
    queryKey: ['contract-products-all', organizationId],
    queryFn: async () => {
      if (!organizationId) return [];
      return fetchAll<{ contract_id: string; quantity: number; used_quantity: number; total_value: number | null; value_per_unit: number }>((a, b) => supabase.from('contract_products')
        .select('contract_id, quantity, used_quantity, total_value, value_per_unit').eq('organization_id', organizationId).order('id').range(a, b));
    },
    enabled: !!organizationId,
  });

  const { data: cadastros } = useCadastrosVenda(organizationId);
  // Chegou do Radar PNAE: abre a venda já preenchida com os itens da chamada
  const doRadar = (location.state as { chamada?: Parameters<typeof vendaDaChamada>[0]; itens?: Parameters<typeof vendaDaChamada>[1] } | null);
  React.useEffect(() => {
    if (!doRadar?.chamada || !cadastros) return;
    const { form, fora } = vendaDaChamada(doRadar.chamada, doRadar.itens ?? [], cadastros.clientes, cadastros.produtos);
    setInicial({ form, aviso: `Preenchido com a chamada do Radar. Confira quantidades, preços e período antes de salvar.${fora.length ? ` ${fora.length === 1 ? 'Ficou de fora 1 item' : `Ficaram de fora ${fora.length} itens`} que a cooperativa não produz.` : ''}` });
    setEditando(null);
    setFormAberto(true);
    navigate(location.pathname, { replace: true, state: null });
  }, [doRadar, cadastros, navigate, location.pathname]);

  const editar = async (venda: Venda) => {
    const { data, error } = await supabase.from('contract_products').select('*, contract_product_months(mes, quantity)').eq('contract_id', venda.id).order('created_at').order('id');
    if (error) { toast({ title: 'Não foi possível abrir a venda', description: error.message, variant: 'destructive' }); return; }
    setInicial(null);
    setEditando({ venda, itens: data as unknown as ItemBanco[] });
    setFormAberto(true);
  };

  const clienteNome = new Map((cadastros?.clientes ?? []).map((c) => [c.id, c.nome]));
  const firmadas = contracts.filter(firmada);
  const idsFirmados = new Set(firmadas.map((c) => c.id));
  const contractTypes = [...new Set(contracts.map(canalDe))].sort();
  const filteredContracts = React.useMemo(() => {
    return contracts.filter((c) => {
      if (filterType !== 'all' && canalDe(c) !== filterType) return false;
      if (etapa) return emAndamento(c) && c.etapa === etapa;
      if (statusFilter === 'open') return !firmada(c) && !c.encerrada_em;
      if (statusFilter === 'active') return c.is_active && !c.delivered_at;
      if (statusFilter === 'delivered') return !!c.delivered_at;
      if (statusFilter === 'cancelled') return firmada(c) ? !c.is_active && !c.delivered_at : !!c.encerrada_em;
      return true;
    });
  }, [contracts, filterType, statusFilter, etapa]);

  React.useEffect(() => { setPage(1); }, [filterType, statusFilter, etapa, pageSize]);

  const totalItems = filteredContracts.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  const currentPage = Math.min(page, totalPages);
  const paginatedContracts = filteredContracts.slice((currentPage - 1) * pageSize, currentPage * pageSize);
  const fromItem = totalItems === 0 ? 0 : (currentPage - 1) * pageSize + 1;
  const toItem = Math.min(currentPage * pageSize, totalItems);

  // Mapa de entrega por contrato (quantidade e valor)
  const deliveryMap = React.useMemo(() => {
    const map = new Map<string, { used: number; total: number; pct: number; usedValue: number; totalValue: number; pctValue: number }>();
    contractProducts.forEach((cp: any) => {
      const cur = map.get(cp.contract_id) || { used: 0, total: 0, pct: 0, usedValue: 0, totalValue: 0, pctValue: 0 };
      const qty = Number(cp.quantity) || 0;
      const used = Number(cp.used_quantity) || 0;
      const vpu = Number(cp.value_per_unit) || 0;
      const tv = Number(cp.total_value) || qty * vpu;
      cur.used += used;
      cur.total += qty;
      cur.usedValue += used * vpu;
      cur.totalValue += tv;
      map.set(cp.contract_id, cur);
    });
    map.forEach((v) => {
      v.pct = v.total > 0 ? (v.used / v.total) * 100 : 0;
      v.pctValue = v.totalValue > 0 ? (v.usedValue / v.totalValue) * 100 : 0;
    });
    return map;
  }, [contractProducts]);


  const markAsDeliveredMutation = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase
        .from('contracts')
        .update({ delivered_at: new Date().toISOString(), is_active: false } as any)
        .eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['contracts'] });
      toast({ title: 'Contrato marcado como entregue!' });
    },
    onError: (error: any) => {
      toast({ title: 'Erro ao marcar entrega', description: error.message, variant: 'destructive' });
    },
  });


  const deleteContractMutation = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase
        .from('contracts')
        .delete()
        .eq('id', id);
      
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['contracts'] });
      toast({ title: 'Venda excluída' });
    },
    onError: (error) => {
      toast({
        title: 'Erro ao excluir a venda',
        description: error.message,
        variant: 'destructive',
      });
    },
  });

  const handleDownloadContract = async (filePath: string) => {
    try {
      await openStorageFile('contracts', filePath);
    } catch (error) {
      toast({
        title: 'Erro no download',
        description: error instanceof Error ? error.message : 'Erro desconhecido',
        variant: 'destructive',
      });
    }
  };

  const abrirPreenchida = (v: VendaLida) => { setEditando(null); setInicial(v); setFormAberto(true); };
  const aoSalvar = async (id: string) => {
    setFormAberto(false);
    toast({ title: 'Venda salva' });
    if (editando) return;
    if (inicial?.arquivo) {
      try {
        const caminho = await uploadContractFile(inicial.arquivo, id);
        const { data, error } = await supabase.from('contracts').update({ contract_file_path: caminho }).eq('id', id).select('id');
        if (error || !data.length) { await deleteContractFile(caminho).catch(() => undefined); throw new Error(); }
        await queryClient.invalidateQueries({ queryKey: ['contracts'] });
      } catch { toast({ title: 'A venda foi salva, mas o arquivo não foi anexado', description: 'Anexe de novo na página da venda.', variant: 'destructive' }); }
    }
    navigate(`/contracts/${id}`);
  };

  const handleManageProducts = (contract: Contract) => {
    setSelectedContractForProducts(contract);
    setIsProductsModalOpen(true);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Vendas e contratos</h1>
          <p className="text-muted-foreground">
            Da demanda do cliente ao contrato em execução
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {aba === 'vendas' && <>
          <Select value={filterType} onValueChange={setFilterType}>
            <SelectTrigger className="w-40">
              <SelectValue placeholder="Filtrar canal" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Todos os canais</SelectItem>
              {contractTypes.map(type => (
                <SelectItem key={type} value={type}>{type}</SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select value={statusFilter} onValueChange={(v) => { setEtapa(null); setStatusFilter(v as typeof statusFilter); }}>
            <SelectTrigger className="w-44">
              <SelectValue placeholder="Status" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Todos os status</SelectItem>
              <SelectItem value="open">Em negociação</SelectItem>
              <SelectItem value="active">Contratos ativos</SelectItem>
              <SelectItem value="delivered">Entregues</SelectItem>
              <SelectItem value="cancelled">Inativos e não fechados</SelectItem>
            </SelectContent>
          </Select>
          </>}
          <ContractMembersExportDialog contracts={firmadas} />
          <Button variant="outline" onClick={() => setLendo(true)}>
            <Sparkles className="mr-2 h-4 w-4" />
            Ler documento com IA
          </Button>
          <Button onClick={() => { setInicial(null); setEditando(null); setFormAberto(true); }}>
            <Plus className="mr-2 h-4 w-4" />
            Nova venda
          </Button>
        </div>
      </div>

      <Tabs value={aba} onValueChange={setAba} className="space-y-6">
        <TabsList>
          <TabsTrigger value="vendas">Vendas</TabsTrigger>
          <TabsTrigger value="entregas">Entregas do mês</TabsTrigger>
          <TabsTrigger value="saldo">Saldo livre</TabsTrigger>
          <TabsTrigger value="oportunidades">Oportunidades</TabsTrigger>
        </TabsList>
        <TabsContent value="entregas">{organizationId && <EntregasMes organizationId={organizationId} />}</TabsContent>
        <TabsContent value="saldo">{organizationId && <SaldoLivre organizationId={organizationId} />}</TabsContent>
        <TabsContent value="oportunidades">{organizationId && <Oportunidades organizationId={organizationId} onCotar={(form) => abrirPreenchida({ form })} />}</TabsContent>
        <TabsContent value="vendas" className="space-y-6">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {ETAPAS.map((e) => {
          const vs = contracts.filter((c) => c.etapa === e.id && emAndamento(c));
          const valor = vs.reduce((t, c) => t + (Number(c.total_value) || deliveryMap.get(c.id)?.totalValue || 0), 0);
          return <KpiCard key={e.id} label={e.plural} value={vs.length} detail={valor.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })} active={etapa === e.id} onClick={() => { setStatusFilter('all'); setEtapa(etapa === e.id ? null : e.id); }} />;
        })}
      </div>

        <Card>
          <CardHeader>
            <CardTitle>{ETAPAS.find((e) => e.id === etapa)?.plural ?? 'Todas as vendas'}</CardTitle>
            <CardDescription>
              Clique no nome para ver o próximo passo.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {isLoading ? (
              <div>Carregando vendas...</div>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Nome</TableHead>
                    <TableHead>Canal</TableHead>
                    <TableHead>Período</TableHead>
                    <TableHead>Valor Total</TableHead>
                    <TableHead>Entrega</TableHead>
                    <TableHead>Etapa</TableHead>
                    <TableHead>Ações</TableHead>

                  </TableRow>
                </TableHeader>
                <TableBody>
                  {!paginatedContracts.length && <TableRow><TableCell colSpan={7} className="py-8 text-center text-muted-foreground">Nenhuma venda aqui.</TableCell></TableRow>}
                  {paginatedContracts.map((contract) => (
                    <TableRow key={contract.id}>
                      <TableCell className="font-medium"><Link className="hover:underline focus-visible:underline" to={`/contracts/${contract.id}`}>{contract.name}</Link><span className="block text-xs font-normal text-muted-foreground">{[contract.cliente_id && clienteNome.get(contract.cliente_id), `${contract.forma}${contract.numero ? ` ${contract.numero}` : ''}`].filter(Boolean).join(' · ')}</span></TableCell>
                      <TableCell>
                        <Badge variant="secondary">{canalDe(contract)}</Badge>
                      </TableCell>
                      <TableCell>
                        {contract.start_date || contract.end_date ? `${dataBR(contract.start_date) || '…'} a ${dataBR(contract.end_date) || '…'}` : '-'}
                      </TableCell>
                      <TableCell className="whitespace-nowrap">
                        {contract.total_value
                          ? `R$ ${contract.total_value.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}`
                          : '-'
                        }
                      </TableCell>
                      <TableCell className="min-w-[180px]">
                        {(() => {
                          const d = deliveryMap.get(contract.id);
                          const isDelivered = !!contract.delivered_at;
                          const fmt = (n: number) => `R$ ${n.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
                          const totalValue = d?.totalValue || contract.total_value || 0;
                          if (isDelivered) {
                            return (
                              <div className="space-y-1.5">
                                <div>
                                  <Progress value={100} className="h-1.5" />
                                  <div className="text-[11px] text-muted-foreground">
                                    Unid: 100% · {d && d.total > 0 ? `${d.total.toLocaleString('pt-BR')}/${d.total.toLocaleString('pt-BR')}` : 'Entregue'}
                                  </div>
                                </div>
                                <div>
                                  <Progress value={100} className="h-1.5" />
                                  <div className="text-[11px] text-muted-foreground">
                                    Valor: 100% · {fmt(totalValue)}
                                  </div>
                                </div>
                              </div>
                            );
                          }
                          if (!d || d.total === 0) return <span className="text-muted-foreground text-sm">—</span>;
                          return (
                            <div className="space-y-1.5">
                              <div>
                                <Progress value={d.pct} className="h-1.5" />
                                <div className="text-[11px] text-muted-foreground">
                                  Unid: {d.pct.toFixed(1)}% · {d.used.toLocaleString('pt-BR')}/{d.total.toLocaleString('pt-BR')}
                                </div>
                              </div>
                              <div>
                                <Progress value={d.pctValue} className="h-1.5" />
                                <div className="text-[11px] text-muted-foreground">
                                  Valor: {d.pctValue.toFixed(1)}% · {fmt(d.usedValue)}/{fmt(d.totalValue)}
                                </div>
                              </div>
                            </div>
                          );
                        })()}
                      </TableCell>


                      <TableCell>
                        <StatusPill tone={situacao(contract).tone}>{situacao(contract).texto}</StatusPill>
                      </TableCell>
                      <TableCell>
                        <div className="flex space-x-1">
                          <Link to={`/contracts/${contract.id}`}>
                            <Button variant="outline" size="sm" title="Abrir venda">
                              <Eye className="h-4 w-4" />
                            </Button>
                          </Link>
                          {contract.contract_file_path && (
                            <Button variant="outline" size="sm" title="Abrir documento" aria-label={`Abrir documento de ${contract.name}`} onClick={() => handleDownloadContract(contract.contract_file_path!)}>
                              <FileText className="h-4 w-4" />
                            </Button>
                          )}
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => handleManageProducts(contract as Contract)}
                            title="Gerenciar Produtos"
                          >
                            <Package className="h-4 w-4" />
                          </Button>

                          <Button
                            variant="outline"
                            size="sm"
                            title="Editar"
                            aria-label={`Editar ${contract.name}`}
                            onClick={() => void editar(contract)}
                          >
                            <Edit className="h-4 w-4" />
                          </Button>
                          {contract.is_active && !contract.delivered_at && (
                            <Button
                              variant="outline"
                              size="sm"
                              className="text-green-700 hover:text-green-800"
                              title="Marcar como entregue"
                              onClick={() => {
                                if (window.confirm(`Marcar o contrato "${contract.name}" como entregue? O contrato será encerrado.`)) {
                                  markAsDeliveredMutation.mutate(contract.id);
                                }
                              }}
                            >
                              <CheckCircle2 className="h-4 w-4" />
                            </Button>
                          )}

                          <Button
                            variant="outline"
                            size="sm"
                            title="Excluir"
                            aria-label={`Excluir ${contract.name}`}
                            onClick={() => { if (window.confirm(`Excluir "${contract.name}" com todos os itens? Não dá para desfazer.`)) deleteContractMutation.mutate(contract.id); }}
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 mt-4">
              <div className="flex items-center gap-3 text-sm text-muted-foreground">
                <div className="flex items-center gap-2">
                  <span>Itens por página:</span>
                  <Select value={String(pageSize)} onValueChange={(v) => setPageSize(Number(v))}>
                    <SelectTrigger className="w-20 h-8">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="10">10</SelectItem>
                      <SelectItem value="30">30</SelectItem>
                      <SelectItem value="50">50</SelectItem>
                      <SelectItem value="100">100</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <span>Mostrando {fromItem}–{toItem} de {totalItems}</span>
              </div>
              <div className="flex items-center gap-2">
                <Button variant="outline" size="sm" disabled={currentPage <= 1} onClick={() => setPage(p => Math.max(1, p - 1))}>Anterior</Button>
                <span className="text-sm">Página {currentPage} de {totalPages}</span>
                <Button variant="outline" size="sm" disabled={currentPage >= totalPages} onClick={() => setPage(p => Math.min(totalPages, p + 1))}>Próximo</Button>
              </div>
            </div>
          </CardContent>
        </Card>

      {/* Só o que foi firmado entra nos totais de contratos */}
      <ContractsDashboard contracts={firmadas as Contract[]} contractProducts={contractProducts.filter((p) => idsFirmados.has(p.contract_id))} />
        </TabsContent>
      </Tabs>

        {organizationId && (
          <VendaFormDialog open={formAberto} onOpenChange={setFormAberto} organizationId={organizationId} venda={editando} inicial={inicial}
            onSaved={(id) => void aoSalvar(id)} />
        )}
        {organizationId && (
          <LerDocumentoDialog open={lendo} onOpenChange={setLendo} organizationId={organizationId} onPronto={(v) => { setLendo(false); abrirPreenchida(v); }} />
        )}

        {/* Modal de Produtos do Contrato */}
        {selectedContractForProducts && (
          <ContractProductsModal
            isOpen={isProductsModalOpen}
            onClose={() => {
              setIsProductsModalOpen(false);
              setSelectedContractForProducts(null);
            }}
            contract={selectedContractForProducts}
          />
        )}
      </div>
  );
};

export default Contracts;

