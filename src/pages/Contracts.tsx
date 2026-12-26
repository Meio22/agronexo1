import { openStorageFile } from '@/utils/fileUpload';
import React, { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Badge } from '@/components/ui/badge';
import { Plus, Edit, Trash2, Eye, Download, FileText, Package, Filter, CheckCircle2 } from 'lucide-react';
import { Progress } from '@/components/ui/progress';
import { Link } from 'react-router-dom';


import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useToast } from '@/hooks/use-toast';
import { useOrganizationQuery } from '@/hooks/useOrganizationId';
import { ContractFileUpload } from '@/components/ContractFileUpload';
import { downloadContractFile } from '@/utils/contractFileUpload';
import ContractProductsModal from '@/components/ContractProductsModal';
import ContractsDashboard from '@/components/ContractsDashboard';
import ContractMembersExportDialog from '@/components/contracts/ContractMembersExportDialog';
import { Contract } from '@/types/index';

const Contracts = () => {
  const { organizationId, loading: orgLoading } = useOrganizationQuery();
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [editingContract, setEditingContract] = useState<Contract | null>(null);
  const [selectedContractForProducts, setSelectedContractForProducts] = useState<Contract | null>(null);
  const [isProductsModalOpen, setIsProductsModalOpen] = useState(false);
  const [filterType, setFilterType] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'delivered' | 'cancelled'>('all');
  const [pageSize, setPageSize] = useState<number>(30);
  const [page, setPage] = useState<number>(1);
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const { data: contracts = [], isLoading } = useQuery({
    queryKey: ['contracts', organizationId],
    queryFn: async () => {
      if (!organizationId) return [];
      const { data, error } = await supabase
        .from('contracts')
        .select('*')
        .eq('organization_id', organizationId)
        .order('created_at', { ascending: false });
      
      if (error) throw error;
      return data as Contract[];
    },
    enabled: !!organizationId,
  });

  const { data: contractProducts = [] } = useQuery({
    queryKey: ['contract-products-all', organizationId],
    queryFn: async () => {
      if (!organizationId) return [];
      const { data, error } = await supabase
        .from('contract_products')
        .select('contract_id, quantity, used_quantity, total_value, value_per_unit')
        .eq('organization_id', organizationId);
      if (error) throw error;
      return data || [];
    },
    enabled: !!organizationId,
  });

  const contractTypes = [...new Set(contracts.map(c => c.type))];
  const filteredContracts = React.useMemo(() => {
    return contracts.filter((c: any) => {
      if (filterType !== 'all' && c.type !== filterType) return false;
      if (statusFilter === 'active') return c.is_active && !c.delivered_at;
      if (statusFilter === 'delivered') return !!c.delivered_at;
      if (statusFilter === 'cancelled') return !c.is_active && !c.delivered_at;
      return true;
    });
  }, [contracts, filterType, statusFilter]);

  React.useEffect(() => { setPage(1); }, [filterType, statusFilter, pageSize]);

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


  const createContractMutation = useMutation({
    mutationFn: async (contractData: Omit<Contract, 'id' | 'created_at' | 'updated_at'>) => {
      const { data, error } = await supabase
        .from('contracts')
        .insert([contractData])
        .select()
        .single();
      
      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['contracts'] });
      setIsDialogOpen(false);
      setEditingContract(null);
      toast({ title: 'Contrato criado com sucesso!' });
    },
    onError: (error) => {
      toast({
        title: 'Erro ao criar contrato',
        description: error.message,
        variant: 'destructive',
      });
    },
  });

  const updateContractMutation = useMutation({
    mutationFn: async ({ id, ...contractData }: Partial<Contract> & { id: string }) => {
      const { data, error } = await supabase
        .from('contracts')
        .update(contractData)
        .eq('id', id)
        .select()
        .single();
      
      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['contracts'] });
      setIsDialogOpen(false);
      setEditingContract(null);
      toast({ title: 'Contrato atualizado com sucesso!' });
    },
    onError: (error) => {
      toast({
        title: 'Erro ao atualizar contrato',
        description: error.message,
        variant: 'destructive',
      });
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
      toast({ title: 'Contrato excluído com sucesso!' });
    },
    onError: (error) => {
      toast({
        title: 'Erro ao excluir contrato',
        description: error.message,
        variant: 'destructive',
      });
    },
  });

  const handleSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const formData = new FormData(e.currentTarget);
    
    const contractData = {
      name: formData.get('name') as string,
      type: formData.get('type') as string,
      description: formData.get('description') as string || undefined,
      start_date: formData.get('start_date') as string || undefined,
      end_date: formData.get('end_date') as string || undefined,
      total_value: formData.get('total_value') ? parseFloat(formData.get('total_value') as string) : undefined,
      is_active: true,
      contract_file_path: editingContract?.contract_file_path,
      organization_id: organizationId,
    };

    if (editingContract) {
      updateContractMutation.mutate({ id: editingContract.id, ...contractData });
    } else {
      createContractMutation.mutate(contractData as any);
    }
  };

  const handleFileUploaded = (filePath: string) => {
    if (editingContract) {
      updateContractMutation.mutate({
        id: editingContract.id,
        contract_file_path: filePath,
      });
      setEditingContract({ ...editingContract, contract_file_path: filePath });
    }
  };

  const handleFileDeleted = () => {
    if (editingContract) {
      updateContractMutation.mutate({
        id: editingContract.id,
        contract_file_path: null,
      });
      setEditingContract({ ...editingContract, contract_file_path: undefined });
    }
  };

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

  const handleManageProducts = (contract: Contract) => {
    setSelectedContractForProducts(contract);
    setIsProductsModalOpen(true);
  };

  return (
    <div className="space-y-6">
      {/* Dashboard */}
      <ContractsDashboard contracts={contracts} contractProducts={contractProducts} />

      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Contratos</h1>
          <p className="text-muted-foreground">
            Gerencie contratos de fornecimento e documentos
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Select value={filterType} onValueChange={setFilterType}>
            <SelectTrigger className="w-40">
              <SelectValue placeholder="Filtrar tipo" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Todos os tipos</SelectItem>
              {contractTypes.map(type => (
                <SelectItem key={type} value={type}>{type}</SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select value={statusFilter} onValueChange={(v) => setStatusFilter(v as any)}>
            <SelectTrigger className="w-44">
              <SelectValue placeholder="Status" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Todos os status</SelectItem>
              <SelectItem value="active">Ativos</SelectItem>
              <SelectItem value="delivered">Entregues</SelectItem>
              <SelectItem value="cancelled">Cancelados</SelectItem>
            </SelectContent>
          </Select>
          <ContractMembersExportDialog contracts={contracts as any} />
          <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
            <DialogTrigger asChild>
              <Button>
                <Plus className="mr-2 h-4 w-4" />
                Novo Contrato
              </Button>
            </DialogTrigger>
            <DialogContent className="max-w-md">
              <DialogHeader>
                <DialogTitle>
                  {editingContract ? 'Editar Contrato' : 'Novo Contrato'}
                </DialogTitle>
                <DialogDescription>
                  Crie ou edite informações do contrato
                </DialogDescription>
              </DialogHeader>
              <form onSubmit={handleSubmit} className="space-y-4">
                <div>
                  <Label htmlFor="name">Nome do Contrato</Label>
                  <Input
                    id="name"
                    name="name"
                    defaultValue={editingContract?.name}
                    required
                  />
                </div>
                <div>
                  <Label htmlFor="type">Tipo</Label>
                  <Select name="type" defaultValue={editingContract?.type}>
                    <SelectTrigger>
                      <SelectValue placeholder="Selecione o tipo" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="PAA">PAA</SelectItem>
                      <SelectItem value="PNAE">PNAE</SelectItem>
                      <SelectItem value="Fornecimento">Fornecimento</SelectItem>
                      <SelectItem value="Cooperação">Cooperação</SelectItem>
                      <SelectItem value="Outros">Outros</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div>
                  <Label htmlFor="start_date">Data de Início</Label>
                  <Input
                    id="start_date"
                    name="start_date"
                    type="date"
                    defaultValue={editingContract?.start_date}
                  />
                </div>
                <div>
                  <Label htmlFor="end_date">Data de Fim</Label>
                  <Input
                    id="end_date"
                    name="end_date"
                    type="date"
                    defaultValue={editingContract?.end_date}
                  />
                </div>
                <div>
                  <Label htmlFor="total_value">Valor Total (R$)</Label>
                  <Input
                    id="total_value"
                    name="total_value"
                    type="number"
                    step="0.01"
                    defaultValue={editingContract?.total_value}
                  />
                </div>
                <div>
                  <Label htmlFor="description">Descrição</Label>
                  <Textarea
                    id="description"
                    name="description"
                    defaultValue={editingContract?.description}
                  />
                </div>
                
                {editingContract && (
                  <ContractFileUpload
                    contractId={editingContract.id}
                    currentFilePath={editingContract.contract_file_path}
                    onFileUploaded={handleFileUploaded}
                    onFileDeleted={handleFileDeleted}
                  />
                )}
                
                <div className="flex justify-end space-x-2">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => {
                      setIsDialogOpen(false);
                      setEditingContract(null);
                    }}
                  >
                    Cancelar
                  </Button>
                  <Button type="submit">
                    {editingContract ? 'Atualizar' : 'Criar'}
                  </Button>
                </div>
              </form>
            </DialogContent>
          </Dialog>
        </div>
      </div>

        <Card>
          <CardHeader>
            <CardTitle>Lista de Contratos</CardTitle>
            <CardDescription>
              {filterType === 'all' ? 'Todos os contratos cadastrados' : `Contratos do tipo ${filterType}`}
            </CardDescription>
          </CardHeader>
          <CardContent>
            {isLoading ? (
              <div>Carregando contratos...</div>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Nome</TableHead>
                    <TableHead>Tipo</TableHead>
                    <TableHead>Período</TableHead>
                    <TableHead>Valor Total</TableHead>
                    <TableHead>Entrega</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Documento</TableHead>
                    <TableHead>Ações</TableHead>

                  </TableRow>
                </TableHeader>
                <TableBody>
                  {paginatedContracts.map((contract) => (
                    <TableRow key={contract.id}>
                      <TableCell className="font-medium">{contract.name}</TableCell>
                      <TableCell>
                        <Badge variant="secondary">{contract.type}</Badge>
                      </TableCell>
                      <TableCell>
                        {contract.start_date && contract.end_date ? (
                          <>
                            {new Date(contract.start_date).toLocaleDateString('pt-BR')} - {' '}
                            {new Date(contract.end_date).toLocaleDateString('pt-BR')}
                          </>
                        ) : (
                          '-'
                        )}
                      </TableCell>
                      <TableCell>
                        {contract.total_value
                          ? `R$ ${contract.total_value.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}`
                          : '-'
                        }
                      </TableCell>
                      <TableCell className="min-w-[220px]">
                        {(() => {
                          const d = deliveryMap.get(contract.id);
                          const isDelivered = !!(contract as any).delivered_at;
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
                        {(contract as any).delivered_at ? (
                          <Badge className="bg-green-600 hover:bg-green-700">Entregue</Badge>
                        ) : (
                          <Badge variant={contract.is_active ? 'default' : 'secondary'}>
                            {contract.is_active ? 'Ativo' : 'Inativo'}
                          </Badge>
                        )}
                      </TableCell>
                      <TableCell>

                        {contract.contract_file_path ? (
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => handleDownloadContract(contract.contract_file_path!)}
                          >
                            <FileText className="h-4 w-4 mr-1" />
                            Ver
                          </Button>
                        ) : (
                          <span className="text-muted-foreground text-sm">Sem arquivo</span>
                        )}
                      </TableCell>
                      <TableCell>
                        <div className="flex space-x-2">
                          <Link to={`/contracts/${contract.id}`}>
                            <Button variant="outline" size="sm" title="Abrir contrato (App do Cliente)">
                              <Eye className="h-4 w-4" />
                            </Button>
                          </Link>
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => handleManageProducts(contract)}
                            title="Gerenciar Produtos"
                          >
                            <Package className="h-4 w-4" />
                          </Button>

                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => {
                              setEditingContract(contract);
                              setIsDialogOpen(true);
                            }}
                          >
                            <Edit className="h-4 w-4" />
                          </Button>
                          {contract.is_active && !(contract as any).delivered_at && (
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
                            onClick={() => deleteContractMutation.mutate(contract.id)}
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

