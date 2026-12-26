
import React, { useState } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Badge } from '@/components/ui/badge';
import { Textarea } from '@/components/ui/textarea';
import { Upload, Plus, Check, X, AlertCircle } from 'lucide-react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useToast } from '@/hooks/use-toast';

interface BankReconciliation {
  id: string;
  bank_account_id?: string;
  bank_statement_date: string;
  bank_amount: number;
  bank_description?: string;
  system_transaction_id?: string;
  reconciliation_status: string;
  notes?: string;
  created_at: string;
}

export const ReconciliationTab = () => {
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const { data: reconciliations = [], isLoading, isError: reconciliationsError } = useQuery({
    queryKey: ['bank-reconciliations'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('bank_reconciliation')
        .select('*')
        .order('bank_statement_date', { ascending: false });
      
      if (error) throw error;
      return (data || []) as BankReconciliation[];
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

  const { data: inflows = [] } = useQuery({
    queryKey: ['cash-inflows'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('cash_inflows')
        .select('id, receipt_date, amount, description');
      
      if (error) throw error;
      return data || [];
    },
  });

  const { data: outflows = [] } = useQuery({
    queryKey: ['cash-outflows'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('cash_outflows')
        .select('id, payment_date, amount, description');
      
      if (error) throw error;
      return data || [];
    },
  });

  const createReconciliationMutation = useMutation({
    mutationFn: async (reconciliationData: Omit<BankReconciliation, 'id' | 'created_at'>) => {
      const { data, error } = await supabase
        .from('bank_reconciliation')
        .insert([reconciliationData])
        .select()
        .single();
      
      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['bank-reconciliations'] });
      setIsDialogOpen(false);
      toast({ title: 'Reconciliação criada com sucesso!' });
    },
    onError: (error) => {
      toast({
        title: 'Erro ao criar reconciliação',
        description: error.message,
        variant: 'destructive',
      });
    },
  });

  const updateReconciliationMutation = useMutation({
    mutationFn: async ({ id, status, notes }: { id: string; status: string; notes?: string }) => {
      const { data, error } = await supabase
        .from('bank_reconciliation')
        .update({ reconciliation_status: status, notes })
        .eq('id', id)
        .select()
        .single();
      
      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['bank-reconciliations'] });
      toast({ title: 'Status de reconciliação atualizado!' });
    },
    onError: (error) => {
      toast({
        title: 'Erro ao atualizar reconciliação',
        description: error.message,
        variant: 'destructive',
      });
    },
  });

  const handleSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const formData = new FormData(e.currentTarget);
    
    const reconciliationData = {
      bank_account_id: formData.get('bank_account_id') as string || undefined,
      bank_statement_date: formData.get('bank_statement_date') as string,
      bank_amount: parseFloat(formData.get('bank_amount') as string),
      bank_description: formData.get('bank_description') as string || undefined,
      system_transaction_id: formData.get('system_transaction_id') as string || undefined,
      reconciliation_status: 'pending',
      notes: formData.get('notes') as string || undefined,
    };

    createReconciliationMutation.mutate(reconciliationData);
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'reconciled': return 'default';
      case 'pending': return 'secondary';
      case 'discrepancy': return 'destructive';
      default: return 'secondary';
    }
  };

  const getStatusText = (status: string) => {
    switch (status) {
      case 'reconciled': return 'Reconciliado';
      case 'pending': return 'Pendente';
      case 'discrepancy': return 'Divergência';
      default: return 'Desconhecido';
    }
  };

  const allTransactions = [
    ...(inflows || []).map((t: any) => ({ ...t, type: 'inflow', date: t.receipt_date })),
    ...(outflows || []).map((t: any) => ({ ...t, type: 'outflow', date: t.payment_date }))
  ];

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <div>
              <CardTitle>Reconciliação Bancária</CardTitle>
              <CardDescription>
                Compare os extratos bancários com os lançamentos do sistema
              </CardDescription>
            </div>
            <div className="flex space-x-2">
              <Button variant="outline">
                <Upload className="mr-2 h-4 w-4" />
                Importar Extrato
              </Button>
              <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
                <DialogTrigger asChild>
                  <Button>
                    <Plus className="mr-2 h-4 w-4" />
                    Nova Reconciliação
                  </Button>
                </DialogTrigger>
                <DialogContent className="max-w-md">
                  <DialogHeader>
                    <DialogTitle>Nova Reconciliação</DialogTitle>
                    <DialogDescription>
                      Registre uma transação do extrato bancário para reconciliação
                    </DialogDescription>
                  </DialogHeader>
                  <form onSubmit={handleSubmit} className="space-y-4">
                    <div>
                      <Label htmlFor="bank_account_id">Conta Bancária</Label>
                      <Select name="bank_account_id" required>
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
                    <div>
                      <Label htmlFor="bank_statement_date">Data do Extrato</Label>
                      <Input
                        id="bank_statement_date"
                        name="bank_statement_date"
                        type="date"
                        required
                      />
                    </div>
                    <div>
                      <Label htmlFor="bank_amount">Valor do Banco (R$)</Label>
                      <Input
                        id="bank_amount"
                        name="bank_amount"
                        type="number"
                        step="0.01"
                        required
                      />
                    </div>
                    <div>
                      <Label htmlFor="bank_description">Descrição do Banco</Label>
                      <Input
                        id="bank_description"
                        name="bank_description"
                        placeholder="Descrição conforme extrato"
                      />
                    </div>
                    <div>
                      <Label htmlFor="system_transaction_id">Transação do Sistema (opcional)</Label>
                      <Select name="system_transaction_id">
                        <SelectTrigger>
                          <SelectValue placeholder="Selecione a transação" />
                        </SelectTrigger>
                        <SelectContent>
                          {allTransactions.map((transaction) => (
                            <SelectItem key={`${transaction.type}-${transaction.id}`} value={transaction.id}>
                              {new Date(transaction.date).toLocaleDateString('pt-BR')} - 
                              R$ {Number(transaction.amount ?? 0).toLocaleString('pt-BR', { minimumFractionDigits: 2 })} - 
                              {transaction.description}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                    <div>
                      <Label htmlFor="notes">Observações</Label>
                      <Textarea
                        id="notes"
                        name="notes"
                        placeholder="Observações sobre a reconciliação"
                      />
                    </div>
                    <div className="flex justify-end space-x-2">
                      <Button
                        type="button"
                        variant="outline"
                        onClick={() => setIsDialogOpen(false)}
                      >
                        Cancelar
                      </Button>
                      <Button type="submit">
                        Criar
                      </Button>
                    </div>
                  </form>
                </DialogContent>
              </Dialog>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <div>Carregando reconciliações...</div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Data</TableHead>
                  <TableHead>Valor do Banco</TableHead>
                  <TableHead>Descrição</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Ações</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {reconciliations.map((reconciliation) => (
                  <TableRow key={reconciliation.id}>
                    <TableCell>
                      {new Date(reconciliation.bank_statement_date).toLocaleDateString('pt-BR')}
                    </TableCell>
                    <TableCell>
                      R$ {Number(reconciliation.bank_amount ?? 0).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                    </TableCell>
                    <TableCell>{reconciliation.bank_description || '-'}</TableCell>
                    <TableCell>
                      <Badge variant={getStatusColor(reconciliation.reconciliation_status)}>
                        {getStatusText(reconciliation.reconciliation_status)}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      <div className="flex space-x-2">
                        {reconciliation.reconciliation_status === 'pending' && (
                          <>
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => updateReconciliationMutation.mutate({
                                id: reconciliation.id,
                                status: 'reconciled'
                              })}
                            >
                              <Check className="h-4 w-4" />
                            </Button>
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => updateReconciliationMutation.mutate({
                                id: reconciliation.id,
                                status: 'discrepancy'
                              })}
                            >
                              <X className="h-4 w-4" />
                            </Button>
                          </>
                        )}
                        <Button
                          variant="outline"
                          size="sm"
                        >
                          <AlertCircle className="h-4 w-4" />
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
    </div>
  );
};
