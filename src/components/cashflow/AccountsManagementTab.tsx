import React, { useState } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Plus, Pencil, Trash2, Check, X, TrendingUp, TrendingDown, ArrowRightLeft } from 'lucide-react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useToast } from '@/hooks/use-toast';
import { formatDateBR } from '@/utils/dateUtils';
import { useOrganizationId } from '@/hooks/useOrganizationId';

export const AccountsManagementTab = () => {
  const organizationId = useOrganizationId();
  const [isPayableDialogOpen, setIsPayableDialogOpen] = useState(false);
  const [isReceivableDialogOpen, setIsReceivableDialogOpen] = useState(false);
  const [editingPayable, setEditingPayable] = useState<any>(null);
  const [editingReceivable, setEditingReceivable] = useState<any>(null);
  const [filterProject, setFilterProject] = useState('all');
  const [filterStatus, setFilterStatus] = useState('all');
  const { toast } = useToast();
  const queryClient = useQueryClient();

  // Queries
  const { data: payables = [], isError: payablesError } = useQuery({
    queryKey: ['accounts-payable'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('accounts_payable')
        .select(`*, bank_accounts(bank_name), projects(name)`)
        .order('due_date', { ascending: true });
      if (error) throw error;
      return data || [];
    }
  });

  const { data: receivables = [], isError: receivablesError } = useQuery({
    queryKey: ['accounts-receivable'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('accounts_receivable')
        .select(`*, bank_accounts(bank_name), projects(name)`)
        .order('due_date', { ascending: true });
      if (error) throw error;
      return data || [];
    }
  });

  const { data: projects = [] } = useQuery({
    queryKey: ['projects'],
    queryFn: async () => {
      const { data, error } = await supabase.from('projects').select('id, name').order('name');
      if (error) throw error;
      return data || [];
    }
  });

  const { data: bankAccounts = [] } = useQuery({
    queryKey: ['bank-accounts-simple'],
    queryFn: async () => {
      const { data, error } = await supabase.from('bank_accounts').select('id, bank_name, account_holder').order('bank_name');
      if (error) throw error;
      return data || [];
    }
  });

  // Payable mutations
  const createPayableMutation = useMutation({
    mutationFn: async (data: any) => {
      const { error } = await supabase.from('accounts_payable').insert(data);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['accounts-payable'] });
      setIsPayableDialogOpen(false);
      toast({ title: 'Conta a pagar criada com sucesso!' });
    }
  });

  const updatePayableMutation = useMutation({
    mutationFn: async ({ id, ...data }: any) => {
      const { error } = await supabase.from('accounts_payable').update(data).eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['accounts-payable'] });
      setIsPayableDialogOpen(false);
      setEditingPayable(null);
      toast({ title: 'Conta a pagar atualizada!' });
    }
  });

  const deletePayableMutation = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('accounts_payable').delete().eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['accounts-payable'] });
      toast({ title: 'Conta a pagar excluída!' });
    }
  });

  const integratePayableMutation = useMutation({
    mutationFn: async (payable: any) => {
      const { data: outflow, error: outflowError } = await supabase
        .from('cash_outflows')
        .insert({
          bank_account_id: payable.bank_account_id,
          project_id: payable.project_id,
          payment_date: new Date().toISOString().split('T')[0],
          amount: payable.amount,
          destination: payable.supplier,
          beneficiary: payable.supplier,
          payment_method: payable.payment_method || 'transfer',
          description: `Pagamento: ${payable.description}`,
          organization_id: organizationId
        })
        .select()
        .single();
      if (outflowError) throw outflowError;

      const { error: updateError } = await supabase
        .from('accounts_payable')
        .update({
          status: 'paid',
          payment_date: new Date().toISOString().split('T')[0],
          integrated_to_cashflow: true,
          cashflow_integration_id: outflow.id
        })
        .eq('id', payable.id);
      if (updateError) throw updateError;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['accounts-payable'] });
      queryClient.invalidateQueries({ queryKey: ['cash-outflows-monthly'] });
      toast({ title: 'Conta integrada ao fluxo de caixa!' });
    }
  });

  // Receivable mutations
  const createReceivableMutation = useMutation({
    mutationFn: async (data: any) => {
      const { error } = await supabase.from('accounts_receivable').insert(data);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['accounts-receivable'] });
      setIsReceivableDialogOpen(false);
      toast({ title: 'Conta a receber criada com sucesso!' });
    }
  });

  const updateReceivableMutation = useMutation({
    mutationFn: async ({ id, ...data }: any) => {
      const { error } = await supabase.from('accounts_receivable').update(data).eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['accounts-receivable'] });
      setIsReceivableDialogOpen(false);
      setEditingReceivable(null);
      toast({ title: 'Conta a receber atualizada!' });
    }
  });

  const deleteReceivableMutation = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('accounts_receivable').delete().eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['accounts-receivable'] });
      toast({ title: 'Conta a receber excluída!' });
    }
  });

  const integrateReceivableMutation = useMutation({
    mutationFn: async (receivable: any) => {
      const { data: inflow, error: inflowError } = await supabase
        .from('cash_inflows')
        .insert({
          bank_account_id: receivable.bank_account_id,
          project_id: receivable.project_id,
          receipt_date: new Date().toISOString().split('T')[0],
          amount: receivable.amount,
          origin: receivable.customer,
          payment_method: receivable.payment_method || 'transfer',
          description: `Recebimento: ${receivable.description}`,
          organization_id: organizationId
        })
        .select()
        .single();
      if (inflowError) throw inflowError;

      const { error: updateError } = await supabase
        .from('accounts_receivable')
        .update({
          status: 'received',
          receipt_date: new Date().toISOString().split('T')[0],
          integrated_to_cashflow: true,
          cashflow_integration_id: inflow.id
        })
        .eq('id', receivable.id);
      if (updateError) throw updateError;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['accounts-receivable'] });
      queryClient.invalidateQueries({ queryKey: ['cash-inflows-monthly'] });
      toast({ title: 'Conta integrada ao fluxo de caixa!' });
    }
  });

  const handlePayableSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const formData = new FormData(e.currentTarget);
    const data = {
      supplier: formData.get('supplier') as string,
      description: formData.get('description') as string,
      amount: parseFloat(formData.get('amount') as string),
      due_date: formData.get('due_date') as string,
      project_id: formData.get('project_id') as string || null,
      bank_account_id: formData.get('bank_account_id') as string || null,
      payment_method: formData.get('payment_method') as string || null,
      document_number: formData.get('document_number') as string || null,
      notes: formData.get('notes') as string || null,
      status: formData.get('status') as string || 'pending',
      integrated_to_cashflow: false,
      organization_id: organizationId,
    };

    if (editingPayable) {
      updatePayableMutation.mutate({ id: editingPayable.id, ...data });
    } else {
      createPayableMutation.mutate(data);
    }
  };

  const handleReceivableSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const formData = new FormData(e.currentTarget);
    const data = {
      customer: formData.get('customer') as string,
      description: formData.get('description') as string,
      amount: parseFloat(formData.get('amount') as string),
      due_date: formData.get('due_date') as string,
      project_id: formData.get('project_id') as string || null,
      bank_account_id: formData.get('bank_account_id') as string || null,
      payment_method: formData.get('payment_method') as string || null,
      document_number: formData.get('document_number') as string || null,
      notes: formData.get('notes') as string || null,
      status: formData.get('status') as string || 'pending',
      integrated_to_cashflow: false,
      organization_id: organizationId,
    };

    if (editingReceivable) {
      updateReceivableMutation.mutate({ id: editingReceivable.id, ...data });
    } else {
      createReceivableMutation.mutate(data);
    }
  };

  const formatCurrency = (value: number) => new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(value);

  const getStatusBadge = (status: string, type: 'payable' | 'receivable') => {
    if (type === 'payable') {
      switch (status) {
        case 'paid': return <Badge className="bg-green-100 text-green-800">Pago</Badge>;
        case 'overdue': return <Badge variant="destructive">Vencido</Badge>;
        default: return <Badge variant="secondary">Pendente</Badge>;
      }
    } else {
      switch (status) {
        case 'received': return <Badge className="bg-green-100 text-green-800">Recebido</Badge>;
        case 'overdue': return <Badge variant="destructive">Vencido</Badge>;
        default: return <Badge variant="secondary">Pendente</Badge>;
      }
    }
  };

  // Filter data with defensive checks
  const filteredPayables = (payables || []).filter((p: any) => {
    if (filterProject !== 'all' && p.project_id !== filterProject) return false;
    if (filterStatus !== 'all' && p.status !== filterStatus) return false;
    return true;
  });

  const filteredReceivables = (receivables || []).filter((r: any) => {
    if (filterProject !== 'all' && r.project_id !== filterProject) return false;
    if (filterStatus !== 'all' && r.status !== filterStatus) return false;
    return true;
  });

  // Totals with defensive checks
  const totalPayable = filteredPayables.filter((p: any) => p.status === 'pending').reduce((sum: number, p: any) => sum + Number(p.amount || 0), 0);
  const totalReceivable = filteredReceivables.filter((r: any) => r.status === 'pending').reduce((sum: number, r: any) => sum + Number(r.amount || 0), 0);

  return (
    <div className="space-y-4">
      {/* Summary Cards */}
      <div className="grid gap-4 md:grid-cols-3">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">A Pagar (Pendente)</CardTitle>
            <TrendingDown className="h-4 w-4 text-red-600" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-red-600">{formatCurrency(totalPayable)}</div>
            <p className="text-xs text-muted-foreground">{filteredPayables.filter((p: any) => p.status === 'pending').length} contas pendentes</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">A Receber (Pendente)</CardTitle>
            <TrendingUp className="h-4 w-4 text-green-600" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-green-600">{formatCurrency(totalReceivable)}</div>
            <p className="text-xs text-muted-foreground">{filteredReceivables.filter((r: any) => r.status === 'pending').length} contas pendentes</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Saldo Projetado</CardTitle>
            <ArrowRightLeft className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className={`text-2xl font-bold ${(totalReceivable - totalPayable) >= 0 ? 'text-green-600' : 'text-red-600'}`}>
              {formatCurrency(totalReceivable - totalPayable)}
            </div>
            <p className="text-xs text-muted-foreground">Receber - Pagar</p>
          </CardContent>
        </Card>
      </div>

      {/* Filters */}
      <Card>
        <CardContent className="pt-6">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <Label>Projeto</Label>
              <Select value={filterProject} onValueChange={setFilterProject}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Todos</SelectItem>
                  {projects.map((p) => <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>Status</Label>
              <Select value={filterStatus} onValueChange={setFilterStatus}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Todos</SelectItem>
                  <SelectItem value="pending">Pendente</SelectItem>
                  <SelectItem value="overdue">Vencido</SelectItem>
                  <SelectItem value="paid">Pago/Recebido</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Tabs */}
      <Tabs defaultValue="payable" className="space-y-4">
        <TabsList className="grid w-full grid-cols-2">
          <TabsTrigger value="payable">Contas a Pagar</TabsTrigger>
          <TabsTrigger value="receivable">Contas a Receber</TabsTrigger>
        </TabsList>

        {/* Payable Tab */}
        <TabsContent value="payable">
          <Card>
            <CardHeader>
              <div className="flex items-center justify-between">
                <div>
                  <CardTitle>Contas a Pagar</CardTitle>
                  <CardDescription>Gerencie suas obrigações financeiras</CardDescription>
                </div>
                <Dialog open={isPayableDialogOpen} onOpenChange={setIsPayableDialogOpen}>
                  <DialogTrigger asChild>
                    <Button onClick={() => setEditingPayable(null)}>
                      <Plus className="h-4 w-4 mr-2" />
                      Nova Conta a Pagar
                    </Button>
                  </DialogTrigger>
                  <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
                    <DialogHeader>
                      <DialogTitle>{editingPayable ? 'Editar Conta a Pagar' : 'Nova Conta a Pagar'}</DialogTitle>
                    </DialogHeader>
                    <form onSubmit={handlePayableSubmit} className="space-y-4">
                      <div className="grid grid-cols-2 gap-4">
                        <div>
                          <Label htmlFor="supplier">Fornecedor *</Label>
                          <Input id="supplier" name="supplier" defaultValue={editingPayable?.supplier} required />
                        </div>
                        <div>
                          <Label htmlFor="amount">Valor *</Label>
                          <Input id="amount" name="amount" type="number" step="0.01" defaultValue={editingPayable?.amount} required />
                        </div>
                      </div>
                      <div>
                        <Label htmlFor="description">Descrição *</Label>
                        <Input id="description" name="description" defaultValue={editingPayable?.description} required />
                      </div>
                      <div className="grid grid-cols-2 gap-4">
                        <div>
                          <Label htmlFor="due_date">Vencimento *</Label>
                          <Input id="due_date" name="due_date" type="date" defaultValue={editingPayable?.due_date} required />
                        </div>
                        <div>
                          <Label htmlFor="project_id">Projeto</Label>
                          <Select name="project_id" defaultValue={editingPayable?.project_id}>
                            <SelectTrigger><SelectValue placeholder="Selecione o projeto" /></SelectTrigger>
                            <SelectContent>
                              {projects.map((p) => <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>)}
                            </SelectContent>
                          </Select>
                        </div>
                      </div>
                      <div className="grid grid-cols-2 gap-4">
                        <div>
                          <Label htmlFor="bank_account_id">Conta Bancária</Label>
                          <Select name="bank_account_id" defaultValue={editingPayable?.bank_account_id}>
                            <SelectTrigger><SelectValue placeholder="Selecione" /></SelectTrigger>
                            <SelectContent>
                              {bankAccounts.map((a) => <SelectItem key={a.id} value={a.id}>{a.bank_name} - {a.account_holder}</SelectItem>)}
                            </SelectContent>
                          </Select>
                        </div>
                        <div>
                          <Label htmlFor="payment_method">Método de Pagamento</Label>
                          <Select name="payment_method" defaultValue={editingPayable?.payment_method}>
                            <SelectTrigger><SelectValue placeholder="Selecione" /></SelectTrigger>
                            <SelectContent>
                              <SelectItem value="transfer">Transferência</SelectItem>
                              <SelectItem value="pix">PIX</SelectItem>
                              <SelectItem value="boleto">Boleto</SelectItem>
                              <SelectItem value="cash">Dinheiro</SelectItem>
                            </SelectContent>
                          </Select>
                        </div>
                      </div>
                      <div className="grid grid-cols-2 gap-4">
                        <div>
                          <Label htmlFor="document_number">Nº Documento</Label>
                          <Input id="document_number" name="document_number" defaultValue={editingPayable?.document_number} />
                        </div>
                        <div>
                          <Label htmlFor="status">Status</Label>
                          <Select name="status" defaultValue={editingPayable?.status || 'pending'}>
                            <SelectTrigger><SelectValue /></SelectTrigger>
                            <SelectContent>
                              <SelectItem value="pending">Pendente</SelectItem>
                              <SelectItem value="overdue">Vencido</SelectItem>
                              <SelectItem value="paid">Pago</SelectItem>
                            </SelectContent>
                          </Select>
                        </div>
                      </div>
                      <div>
                        <Label htmlFor="notes">Observações</Label>
                        <Textarea id="notes" name="notes" rows={2} defaultValue={editingPayable?.notes} />
                      </div>
                      <div className="flex justify-end space-x-2">
                        <Button type="button" variant="outline" onClick={() => setIsPayableDialogOpen(false)}>Cancelar</Button>
                        <Button type="submit">{editingPayable ? 'Atualizar' : 'Criar'}</Button>
                      </div>
                    </form>
                  </DialogContent>
                </Dialog>
              </div>
            </CardHeader>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Fornecedor</TableHead>
                    <TableHead>Projeto</TableHead>
                    <TableHead>Descrição</TableHead>
                    <TableHead>Valor</TableHead>
                    <TableHead>Vencimento</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Integrado</TableHead>
                    <TableHead>Ações</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredPayables.map((p: any) => (
                    <TableRow key={p.id}>
                      <TableCell>{p.supplier}</TableCell>
                      <TableCell>{p.projects?.name || '-'}</TableCell>
                      <TableCell className="max-w-[150px] truncate">{p.description}</TableCell>
                      <TableCell>{formatCurrency(p.amount)}</TableCell>
                      <TableCell>{formatDateBR(p.due_date)}</TableCell>
                      <TableCell>{getStatusBadge(p.status, 'payable')}</TableCell>
                      <TableCell>
                        {p.integrated_to_cashflow ? (
                          <Badge className="bg-blue-100 text-blue-800"><Check className="h-3 w-3 mr-1" />Sim</Badge>
                        ) : (
                          <Badge variant="outline"><X className="h-3 w-3 mr-1" />Não</Badge>
                        )}
                      </TableCell>
                      <TableCell>
                        <div className="flex space-x-2">
                          <Button size="sm" variant="outline" onClick={() => { setEditingPayable(p); setIsPayableDialogOpen(true); }}>
                            <Pencil className="h-3 w-3" />
                          </Button>
                          {!p.integrated_to_cashflow && p.status === 'pending' && (
                            <Button size="sm" variant="default" onClick={() => integratePayableMutation.mutate(p)}>Integrar</Button>
                          )}
                          <Button size="sm" variant="outline" onClick={() => deletePayableMutation.mutate(p.id)}>
                            <Trash2 className="h-3 w-3" />
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        {/* Receivable Tab */}
        <TabsContent value="receivable">
          <Card>
            <CardHeader>
              <div className="flex items-center justify-between">
                <div>
                  <CardTitle>Contas a Receber</CardTitle>
                  <CardDescription>Gerencie seus créditos a receber</CardDescription>
                </div>
                <Dialog open={isReceivableDialogOpen} onOpenChange={setIsReceivableDialogOpen}>
                  <DialogTrigger asChild>
                    <Button onClick={() => setEditingReceivable(null)}>
                      <Plus className="h-4 w-4 mr-2" />
                      Nova Conta a Receber
                    </Button>
                  </DialogTrigger>
                  <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
                    <DialogHeader>
                      <DialogTitle>{editingReceivable ? 'Editar Conta a Receber' : 'Nova Conta a Receber'}</DialogTitle>
                    </DialogHeader>
                    <form onSubmit={handleReceivableSubmit} className="space-y-4">
                      <div className="grid grid-cols-2 gap-4">
                        <div>
                          <Label htmlFor="customer">Cliente *</Label>
                          <Input id="customer" name="customer" defaultValue={editingReceivable?.customer} required />
                        </div>
                        <div>
                          <Label htmlFor="amount">Valor *</Label>
                          <Input id="amount" name="amount" type="number" step="0.01" defaultValue={editingReceivable?.amount} required />
                        </div>
                      </div>
                      <div>
                        <Label htmlFor="description">Descrição *</Label>
                        <Input id="description" name="description" defaultValue={editingReceivable?.description} required />
                      </div>
                      <div className="grid grid-cols-2 gap-4">
                        <div>
                          <Label htmlFor="due_date">Vencimento *</Label>
                          <Input id="due_date" name="due_date" type="date" defaultValue={editingReceivable?.due_date} required />
                        </div>
                        <div>
                          <Label htmlFor="project_id">Projeto</Label>
                          <Select name="project_id" defaultValue={editingReceivable?.project_id}>
                            <SelectTrigger><SelectValue placeholder="Selecione o projeto" /></SelectTrigger>
                            <SelectContent>
                              {projects.map((p) => <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>)}
                            </SelectContent>
                          </Select>
                        </div>
                      </div>
                      <div className="grid grid-cols-2 gap-4">
                        <div>
                          <Label htmlFor="bank_account_id">Conta Bancária</Label>
                          <Select name="bank_account_id" defaultValue={editingReceivable?.bank_account_id}>
                            <SelectTrigger><SelectValue placeholder="Selecione" /></SelectTrigger>
                            <SelectContent>
                              {bankAccounts.map((a) => <SelectItem key={a.id} value={a.id}>{a.bank_name} - {a.account_holder}</SelectItem>)}
                            </SelectContent>
                          </Select>
                        </div>
                        <div>
                          <Label htmlFor="payment_method">Método de Pagamento</Label>
                          <Select name="payment_method" defaultValue={editingReceivable?.payment_method}>
                            <SelectTrigger><SelectValue placeholder="Selecione" /></SelectTrigger>
                            <SelectContent>
                              <SelectItem value="transfer">Transferência</SelectItem>
                              <SelectItem value="pix">PIX</SelectItem>
                              <SelectItem value="boleto">Boleto</SelectItem>
                              <SelectItem value="cash">Dinheiro</SelectItem>
                            </SelectContent>
                          </Select>
                        </div>
                      </div>
                      <div className="grid grid-cols-2 gap-4">
                        <div>
                          <Label htmlFor="document_number">Nº Documento</Label>
                          <Input id="document_number" name="document_number" defaultValue={editingReceivable?.document_number} />
                        </div>
                        <div>
                          <Label htmlFor="status">Status</Label>
                          <Select name="status" defaultValue={editingReceivable?.status || 'pending'}>
                            <SelectTrigger><SelectValue /></SelectTrigger>
                            <SelectContent>
                              <SelectItem value="pending">Pendente</SelectItem>
                              <SelectItem value="overdue">Vencido</SelectItem>
                              <SelectItem value="received">Recebido</SelectItem>
                            </SelectContent>
                          </Select>
                        </div>
                      </div>
                      <div>
                        <Label htmlFor="notes">Observações</Label>
                        <Textarea id="notes" name="notes" rows={2} defaultValue={editingReceivable?.notes} />
                      </div>
                      <div className="flex justify-end space-x-2">
                        <Button type="button" variant="outline" onClick={() => setIsReceivableDialogOpen(false)}>Cancelar</Button>
                        <Button type="submit">{editingReceivable ? 'Atualizar' : 'Criar'}</Button>
                      </div>
                    </form>
                  </DialogContent>
                </Dialog>
              </div>
            </CardHeader>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Cliente</TableHead>
                    <TableHead>Projeto</TableHead>
                    <TableHead>Descrição</TableHead>
                    <TableHead>Valor</TableHead>
                    <TableHead>Vencimento</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Integrado</TableHead>
                    <TableHead>Ações</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredReceivables.map((r: any) => (
                    <TableRow key={r.id}>
                      <TableCell>{r.customer}</TableCell>
                      <TableCell>{r.projects?.name || '-'}</TableCell>
                      <TableCell className="max-w-[150px] truncate">{r.description}</TableCell>
                      <TableCell>{formatCurrency(r.amount)}</TableCell>
                      <TableCell>{formatDateBR(r.due_date)}</TableCell>
                      <TableCell>{getStatusBadge(r.status, 'receivable')}</TableCell>
                      <TableCell>
                        {r.integrated_to_cashflow ? (
                          <Badge className="bg-blue-100 text-blue-800"><Check className="h-3 w-3 mr-1" />Sim</Badge>
                        ) : (
                          <Badge variant="outline"><X className="h-3 w-3 mr-1" />Não</Badge>
                        )}
                      </TableCell>
                      <TableCell>
                        <div className="flex space-x-2">
                          <Button size="sm" variant="outline" onClick={() => { setEditingReceivable(r); setIsReceivableDialogOpen(true); }}>
                            <Pencil className="h-3 w-3" />
                          </Button>
                          {!r.integrated_to_cashflow && r.status === 'pending' && (
                            <Button size="sm" variant="default" onClick={() => integrateReceivableMutation.mutate(r)}>Integrar</Button>
                          )}
                          <Button size="sm" variant="outline" onClick={() => deleteReceivableMutation.mutate(r.id)}>
                            <Trash2 className="h-3 w-3" />
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
};
