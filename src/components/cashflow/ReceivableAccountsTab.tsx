import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Plus, Pencil, Trash2, Check, X } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { useOrganizationId } from '@/hooks/useOrganizationId';

interface AccountReceivable {
  id: string;
  bank_account_id?: string;
  customer: string;
  description: string;
  amount: number;
  due_date: string;
  receipt_date?: string;
  payment_method?: string;
  document_number?: string;
  notes?: string;
  status: string;
  integrated_to_cashflow: boolean;
  cashflow_integration_id?: string;
  created_at: string;
}

const ReceivableAccountsTab = () => {
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [editingReceivable, setEditingReceivable] = useState<AccountReceivable | null>(null);
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const organizationId = useOrganizationId();

  const { data: receivables = [] } = useQuery({
    queryKey: ['accounts-receivable'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('accounts_receivable')
        .select(`
          *,
          bank_accounts(bank_name, account_holder)
        `)
        .order('due_date', { ascending: true });
      if (error) throw error;
      return data || [];
    }
  });

  const { data: bankAccounts = [] } = useQuery({
    queryKey: ['bank-accounts-simple'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('bank_accounts')
        .select('id, bank_name, account_holder')
        .order('bank_name');
      if (error) throw error;
      return data || [];
    }
  });

  const createReceivableMutation = useMutation({
    mutationFn: async (receivableData: Omit<AccountReceivable, 'id' | 'created_at'>) => {
      const { data, error } = await supabase
        .from('accounts_receivable')
        .insert(receivableData)
        .select()
        .single();
      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['accounts-receivable'] });
      toast({ title: "Conta a receber criada com sucesso!" });
      setIsDialogOpen(false);
    }
  });

  const updateReceivableMutation = useMutation({
    mutationFn: async ({ id, ...receivableData }: Partial<AccountReceivable> & { id: string }) => {
      const { data, error } = await supabase
        .from('accounts_receivable')
        .update(receivableData)
        .eq('id', id)
        .select()
        .single();
      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['accounts-receivable'] });
      toast({ title: "Conta a receber atualizada com sucesso!" });
      setIsDialogOpen(false);
      setEditingReceivable(null);
    }
  });

  const deleteReceivableMutation = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase
        .from('accounts_receivable')
        .delete()
        .eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['accounts-receivable'] });
      toast({ title: "Conta a receber excluída com sucesso!" });
    }
  });

  const integrateToFlowMutation = useMutation({
    mutationFn: async (receivable: AccountReceivable) => {
      // First, create an inflow record
      const { data: inflow, error: inflowError } = await supabase
        .from('cash_inflows')
        .insert({
          bank_account_id: receivable.bank_account_id,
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

      // Then update the receivable to mark as integrated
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
      toast({ title: "Conta integrada ao fluxo de caixa!" });
    }
  });

  const handleSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const formData = new FormData(e.currentTarget);
    
    const receivableData = {
      bank_account_id: formData.get('bank_account_id') as string || null,
      customer: formData.get('customer') as string,
      description: formData.get('description') as string,
      amount: parseFloat(formData.get('amount') as string),
      due_date: formData.get('due_date') as string,
      payment_method: formData.get('payment_method') as string || null,
      document_number: formData.get('document_number') as string || null,
      notes: formData.get('notes') as string || null,
      status: formData.get('status') as string || 'pending',
      integrated_to_cashflow: false,
      organization_id: organizationId,
    };

    if (editingReceivable) {
      updateReceivableMutation.mutate({ id: editingReceivable.id, ...receivableData });
    } else {
      createReceivableMutation.mutate(receivableData);
    }
  };

  const formatCurrency = (value: number) => {
    return new Intl.NumberFormat('pt-BR', {
      style: 'currency',
      currency: 'BRL'
    }).format(value);
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'received':
        return <Badge variant="default" className="bg-green-100 text-green-800">Recebido</Badge>;
      case 'overdue':
        return <Badge variant="destructive">Vencido</Badge>;
      default:
        return <Badge variant="secondary">Pendente</Badge>;
    }
  };

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center justify-between">
          <div>
            <CardTitle>Contas a Receber</CardTitle>
            <CardDescription>
              Gerencie suas contas a receber e integre recebimentos ao fluxo de caixa
            </CardDescription>
          </div>
          <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
            <DialogTrigger asChild>
              <Button onClick={() => setEditingReceivable(null)}>
                <Plus className="h-4 w-4 mr-2" />
                Nova Conta a Receber
              </Button>
            </DialogTrigger>
            <DialogContent className="max-w-2xl">
              <DialogHeader>
                <DialogTitle>
                  {editingReceivable ? 'Editar Conta a Receber' : 'Nova Conta a Receber'}
                </DialogTitle>
              </DialogHeader>
              <form onSubmit={handleSubmit} className="space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <Label htmlFor="customer">Cliente *</Label>
                    <Input
                      id="customer"
                      name="customer"
                      defaultValue={editingReceivable?.customer}
                      required
                    />
                  </div>
                  <div>
                    <Label htmlFor="amount">Valor *</Label>
                    <Input
                      id="amount"
                      name="amount"
                      type="number"
                      step="0.01"
                      defaultValue={editingReceivable?.amount}
                      required
                    />
                  </div>
                </div>

                <div>
                  <Label htmlFor="description">Descrição *</Label>
                  <Input
                    id="description"
                    name="description"
                    defaultValue={editingReceivable?.description}
                    required
                  />
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <Label htmlFor="due_date">Data de Vencimento *</Label>
                    <Input
                      id="due_date"
                      name="due_date"
                      type="date"
                      defaultValue={editingReceivable?.due_date}
                      required
                    />
                  </div>
                  <div>
                    <Label htmlFor="bank_account_id">Conta Bancária</Label>
                    <Select name="bank_account_id" defaultValue={editingReceivable?.bank_account_id}>
                      <SelectTrigger>
                        <SelectValue placeholder="Selecione a conta" />
                      </SelectTrigger>
                      <SelectContent>
                        {bankAccounts.map((account) => (
                          <SelectItem key={account.id} value={account.id}>
                            {account.bank_name} - {account.account_holder}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <Label htmlFor="payment_method">Método de Pagamento</Label>
                    <Select name="payment_method" defaultValue={editingReceivable?.payment_method}>
                      <SelectTrigger>
                        <SelectValue placeholder="Selecione o método" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="transfer">Transferência</SelectItem>
                        <SelectItem value="check">Cheque</SelectItem>
                        <SelectItem value="cash">Dinheiro</SelectItem>
                        <SelectItem value="pix">PIX</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div>
                    <Label htmlFor="document_number">Número do Documento</Label>
                    <Input
                      id="document_number"
                      name="document_number"
                      defaultValue={editingReceivable?.document_number}
                    />
                  </div>
                </div>

                <div>
                  <Label htmlFor="status">Status</Label>
                  <Select name="status" defaultValue={editingReceivable?.status || 'pending'}>
                    <SelectTrigger>
                      <SelectValue placeholder="Selecione o status" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="pending">Pendente</SelectItem>
                      <SelectItem value="overdue">Vencido</SelectItem>
                      <SelectItem value="received">Recebido</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div>
                  <Label htmlFor="notes">Observações</Label>
                  <Textarea
                    id="notes"
                    name="notes"
                    rows={3}
                    defaultValue={editingReceivable?.notes}
                  />
                </div>

                <div className="flex justify-end space-x-2">
                  <Button type="button" variant="outline" onClick={() => setIsDialogOpen(false)}>
                    Cancelar
                  </Button>
                  <Button type="submit">
                    {editingReceivable ? 'Atualizar' : 'Criar'}
                  </Button>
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
              <TableHead>Descrição</TableHead>
              <TableHead>Valor</TableHead>
              <TableHead>Vencimento</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>Integrado</TableHead>
              <TableHead>Ações</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {receivables.map((receivable: any) => (
              <TableRow key={receivable.id}>
                <TableCell>{receivable.customer}</TableCell>
                <TableCell>{receivable.description}</TableCell>
                <TableCell>{formatCurrency(receivable.amount)}</TableCell>
                <TableCell>
                  {new Date(receivable.due_date).toLocaleDateString('pt-BR')}
                </TableCell>
                <TableCell>{getStatusBadge(receivable.status)}</TableCell>
                <TableCell>
                  {receivable.integrated_to_cashflow ? (
                    <Badge variant="default" className="bg-blue-100 text-blue-800">
                      <Check className="h-3 w-3 mr-1" />
                      Sim
                    </Badge>
                  ) : (
                    <Badge variant="outline">
                      <X className="h-3 w-3 mr-1" />
                      Não
                    </Badge>
                  )}
                </TableCell>
                <TableCell>
                  <div className="flex space-x-2">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        setEditingReceivable(receivable);
                        setIsDialogOpen(true);
                      }}
                    >
                      <Pencil className="h-3 w-3" />
                    </Button>
                    {!receivable.integrated_to_cashflow && receivable.status === 'pending' && (
                      <Button
                        size="sm"
                        variant="default"
                        onClick={() => integrateToFlowMutation.mutate(receivable)}
                      >
                        Integrar
                      </Button>
                    )}
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => deleteReceivableMutation.mutate(receivable.id)}
                    >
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
  );
};

export default ReceivableAccountsTab;