import React, { useState } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Badge } from '@/components/ui/badge';
import { Plus, Edit, Trash2, Play, Pause } from 'lucide-react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useToast } from '@/hooks/use-toast';
import { useOrganizationId } from '@/hooks/useOrganizationId';

interface RecurringTransaction {
  id: string;
  description: string;
  amount: number;
  frequency: string;
  transaction_type: string;
  start_date: string;
  end_date?: string;
  next_due_date: string;
  is_active: boolean;
  bank_account_id?: string;
  project_id?: string;
  created_at: string;
}

export const RecurringTab = () => {
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [editingTransaction, setEditingTransaction] = useState<RecurringTransaction | null>(null);
  const organizationId = useOrganizationId();
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const { data: transactions = [], isLoading, isError: transactionsError } = useQuery({
    queryKey: ['recurring-transactions'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('recurring_transactions')
        .select(`
          *,
          projects(name)
        `)
        .order('created_at', { ascending: false });
      
      if (error) throw error;
      return (data || []) as (RecurringTransaction & { projects?: { name: string } })[];
    },
  });

  const { data: bankAccounts = [] } = useQuery({
    queryKey: ['bank-accounts'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('bank_accounts')
        .select('id, bank_name, account_number');
      
      if (error) throw error;
      return data || [];
    },
  });

  const { data: projects = [] } = useQuery({
    queryKey: ['projects'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('projects')
        .select('id, name')
        .order('name');
      
      if (error) throw error;
      return data || [];
    },
  });

  const createTransactionMutation = useMutation({
    mutationFn: async (transactionData: Omit<RecurringTransaction, 'id' | 'created_at'>) => {
      const { data, error } = await supabase
        .from('recurring_transactions')
        .insert([transactionData])
        .select()
        .single();
      
      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['recurring-transactions'] });
      setIsDialogOpen(false);
      toast({ title: 'Transação recorrente criada com sucesso!' });
    },
    onError: (error) => {
      toast({
        title: 'Erro ao criar transação recorrente',
        description: error.message,
        variant: 'destructive',
      });
    },
  });

  const updateTransactionMutation = useMutation({
    mutationFn: async ({ id, ...transactionData }: Partial<RecurringTransaction> & { id: string }) => {
      const { data, error } = await supabase
        .from('recurring_transactions')
        .update(transactionData)
        .eq('id', id)
        .select()
        .single();
      
      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['recurring-transactions'] });
      setIsDialogOpen(false);
      setEditingTransaction(null);
      toast({ title: 'Transação recorrente atualizada com sucesso!' });
    },
    onError: (error) => {
      toast({
        title: 'Erro ao atualizar transação recorrente',
        description: error.message,
        variant: 'destructive',
      });
    },
  });

  const deleteTransactionMutation = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase
        .from('recurring_transactions')
        .delete()
        .eq('id', id);
      
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['recurring-transactions'] });
      toast({ title: 'Transação recorrente excluída com sucesso!' });
    },
    onError: (error) => {
      toast({
        title: 'Erro ao excluir transação recorrente',
        description: error.message,
        variant: 'destructive',
      });
    },
  });

  const toggleTransactionMutation = useMutation({
    mutationFn: async ({ id, is_active }: { id: string; is_active: boolean }) => {
      const { data, error } = await supabase
        .from('recurring_transactions')
        .update({ is_active })
        .eq('id', id)
        .select()
        .single();
      
      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['recurring-transactions'] });
      toast({ title: 'Status da transação atualizado!' });
    },
    onError: (error) => {
      toast({
        title: 'Erro ao atualizar status',
        description: error.message,
        variant: 'destructive',
      });
    },
  });

  const handleSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const formData = new FormData(e.currentTarget);
    
    const transactionData = {
      description: formData.get('description') as string,
      amount: parseFloat(formData.get('amount') as string),
      frequency: formData.get('frequency') as string,
      transaction_type: formData.get('transaction_type') as string,
      start_date: formData.get('start_date') as string,
      end_date: formData.get('end_date') as string || undefined,
      next_due_date: formData.get('next_due_date') as string,
      bank_account_id: formData.get('bank_account_id') as string || undefined,
      project_id: formData.get('project_id') as string || undefined,
      is_active: true,
      organization_id: organizationId,
    };

    if (editingTransaction) {
      updateTransactionMutation.mutate({ id: editingTransaction.id, ...transactionData });
    } else {
      createTransactionMutation.mutate(transactionData);
    }
  };

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center justify-between">
          <div>
            <CardTitle>Lançamentos Recorrentes</CardTitle>
            <CardDescription>
              Configure receitas e despesas que se repetem automaticamente
            </CardDescription>
          </div>
          <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
            <DialogTrigger asChild>
              <Button onClick={() => setEditingTransaction(null)}>
                <Plus className="mr-2 h-4 w-4" />
                Novo Recorrente
              </Button>
            </DialogTrigger>
            <DialogContent className="max-w-md max-h-[90vh] overflow-y-auto">
              <DialogHeader>
                <DialogTitle>
                  {editingTransaction ? 'Editar Transação Recorrente' : 'Nova Transação Recorrente'}
                </DialogTitle>
                <DialogDescription>
                  Configure uma transação que se repete automaticamente
                </DialogDescription>
              </DialogHeader>
              <form onSubmit={handleSubmit} className="space-y-4">
                <div>
                  <Label htmlFor="description">Descrição</Label>
                  <Input
                    id="description"
                    name="description"
                    defaultValue={editingTransaction?.description}
                    required
                  />
                </div>
                <div>
                  <Label htmlFor="amount">Valor (R$)</Label>
                  <Input
                    id="amount"
                    name="amount"
                    type="number"
                    step="0.01"
                    defaultValue={editingTransaction?.amount}
                    required
                  />
                </div>
                <div>
                  <Label htmlFor="project_id">Projeto</Label>
                  <Select name="project_id" defaultValue={editingTransaction?.project_id}>
                    <SelectTrigger>
                      <SelectValue placeholder="Selecione o projeto" />
                    </SelectTrigger>
                    <SelectContent>
                      {projects.map((project) => (
                        <SelectItem key={project.id} value={project.id}>
                          {project.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div>
                  <Label htmlFor="transaction_type">Tipo</Label>
                  <Select name="transaction_type" defaultValue={editingTransaction?.transaction_type}>
                    <SelectTrigger>
                      <SelectValue placeholder="Selecione o tipo" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="inflow">Receita</SelectItem>
                      <SelectItem value="outflow">Despesa</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div>
                  <Label htmlFor="frequency">Frequência</Label>
                  <Select name="frequency" defaultValue={editingTransaction?.frequency}>
                    <SelectTrigger>
                      <SelectValue placeholder="Selecione a frequência" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="daily">Diário</SelectItem>
                      <SelectItem value="weekly">Semanal</SelectItem>
                      <SelectItem value="monthly">Mensal</SelectItem>
                      <SelectItem value="quarterly">Trimestral</SelectItem>
                      <SelectItem value="yearly">Anual</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <Label htmlFor="start_date">Data de Início</Label>
                    <Input
                      id="start_date"
                      name="start_date"
                      type="date"
                      defaultValue={editingTransaction?.start_date}
                      required
                    />
                  </div>
                  <div>
                    <Label htmlFor="end_date">Data de Fim (opcional)</Label>
                    <Input
                      id="end_date"
                      name="end_date"
                      type="date"
                      defaultValue={editingTransaction?.end_date}
                    />
                  </div>
                </div>
                <div>
                  <Label htmlFor="next_due_date">Próximo Vencimento</Label>
                  <Input
                    id="next_due_date"
                    name="next_due_date"
                    type="date"
                    defaultValue={editingTransaction?.next_due_date}
                    required
                  />
                </div>
                <div>
                  <Label htmlFor="bank_account_id">Conta Bancária</Label>
                  <Select name="bank_account_id" defaultValue={editingTransaction?.bank_account_id}>
                    <SelectTrigger>
                      <SelectValue placeholder="Selecione a conta" />
                    </SelectTrigger>
                    <SelectContent>
                      {bankAccounts.map((account) => (
                        <SelectItem key={account.id} value={account.id}>
                          {account.bank_name} - {account.account_number}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="flex justify-end space-x-2">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => {
                      setIsDialogOpen(false);
                      setEditingTransaction(null);
                    }}
                  >
                    Cancelar
                  </Button>
                  <Button type="submit">
                    {editingTransaction ? 'Atualizar' : 'Criar'}
                  </Button>
                </div>
              </form>
            </DialogContent>
          </Dialog>
        </div>
      </CardHeader>
      <CardContent>
        {isLoading ? (
          <div>Carregando transações recorrentes...</div>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Descrição</TableHead>
                <TableHead>Projeto</TableHead>
                <TableHead>Tipo</TableHead>
                <TableHead>Valor</TableHead>
                <TableHead>Frequência</TableHead>
                <TableHead>Próximo Vencimento</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Ações</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {transactions.map((transaction: any) => (
                <TableRow key={transaction.id}>
                  <TableCell>{transaction.description}</TableCell>
                  <TableCell>{transaction.projects?.name || '-'}</TableCell>
                  <TableCell>
                    <Badge variant={transaction.transaction_type === 'inflow' ? 'default' : 'destructive'}>
                      {transaction.transaction_type === 'inflow' ? 'Receita' : 'Despesa'}
                    </Badge>
                  </TableCell>
                  <TableCell>
                    R$ {Number(transaction.amount ?? 0).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                  </TableCell>
                  <TableCell>{transaction.frequency}</TableCell>
                  <TableCell>
                    {new Date(transaction.next_due_date).toLocaleDateString('pt-BR')}
                  </TableCell>
                  <TableCell>
                    <Badge variant={transaction.is_active ? 'default' : 'secondary'}>
                      {transaction.is_active ? 'Ativo' : 'Inativo'}
                    </Badge>
                  </TableCell>
                  <TableCell>
                    <div className="flex space-x-2">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => toggleTransactionMutation.mutate({
                          id: transaction.id,
                          is_active: !transaction.is_active
                        })}
                      >
                        {transaction.is_active ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => {
                          setEditingTransaction(transaction);
                          setIsDialogOpen(true);
                        }}
                      >
                        <Edit className="h-4 w-4" />
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => deleteTransactionMutation.mutate(transaction.id)}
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
      </CardContent>
    </Card>
  );
};
