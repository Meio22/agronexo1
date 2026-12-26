
import React, { useState } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Plus, Edit, Trash2 } from 'lucide-react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useToast } from '@/hooks/use-toast';
import { formatDateBR, formatCurrencyBR } from '@/utils/dateUtils';
import { useOrganizationId } from '@/hooks/useOrganizationId';

interface CashOutflow {
  id: string;
  bank_account_id?: string;
  member_id?: string;
  payment_date: string;
  amount: number;
  destination: string;
  beneficiary: string;
  payment_method: string;
  description: string;
  payment_file_path?: string;
  expense_type_id?: string;
  created_at: string;
}

export const OutflowsTab = () => {
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [editingOutflow, setEditingOutflow] = useState<CashOutflow | null>(null);
  const { toast } = useToast();
  const organizationId = useOrganizationId();
  const queryClient = useQueryClient();

  const { data: outflows = [], isLoading } = useQuery({
    queryKey: ['cash-outflows'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('cash_outflows')
        .select(`
          *,
          expense_types(name)
        `)
        .order('payment_date', { ascending: false });
      
      if (error) throw error;
      return data as CashOutflow[];
    },
  });

  const { data: bankAccounts = [] } = useQuery({
    queryKey: ['bank-accounts'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('bank_accounts')
        .select('id, bank_name, account_number');
      
      if (error) throw error;
      return data;
    },
  });

  const { data: members = [] } = useQuery({
    queryKey: ['members'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('members')
        .select('id, name');
      
      if (error) throw error;
      return data;
    },
  });

  const { data: expenseTypes = [] } = useQuery({
    queryKey: ['expense-types'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('expense_types')
        .select('id, name')
        .eq('is_active', true)
        .order('name');
      
      if (error) throw error;
      return data;
    },
  });

  const createOutflowMutation = useMutation({
    mutationFn: async (outflowData: Omit<CashOutflow, 'id' | 'created_at'>) => {
      const { data, error } = await supabase
        .from('cash_outflows')
        .insert([outflowData])
        .select()
        .single();
      
      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['cash-outflows'] });
      setIsDialogOpen(false);
      toast({ title: 'Despesa registrada com sucesso!' });
    },
    onError: (error) => {
      toast({
        title: 'Erro ao registrar despesa',
        description: error.message,
        variant: 'destructive',
      });
    },
  });

  const updateOutflowMutation = useMutation({
    mutationFn: async ({ id, ...outflowData }: Partial<CashOutflow> & { id: string }) => {
      const { data, error } = await supabase
        .from('cash_outflows')
        .update(outflowData)
        .eq('id', id)
        .select()
        .single();
      
      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['cash-outflows'] });
      setIsDialogOpen(false);
      setEditingOutflow(null);
      toast({ title: 'Despesa atualizada com sucesso!' });
    },
    onError: (error) => {
      toast({
        title: 'Erro ao atualizar despesa',
        description: error.message,
        variant: 'destructive',
      });
    },
  });

  const deleteOutflowMutation = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase
        .from('cash_outflows')
        .delete()
        .eq('id', id);
      
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['cash-outflows'] });
      toast({ title: 'Despesa excluída com sucesso!' });
    },
    onError: (error) => {
      toast({
        title: 'Erro ao excluir despesa',
        description: error.message,
        variant: 'destructive',
      });
    },
  });

  const handleSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const formData = new FormData(e.currentTarget);
    
    const outflowData = {
      bank_account_id: formData.get('bank_account_id') as string || undefined,
      member_id: formData.get('member_id') as string || undefined,
      expense_type_id: formData.get('expense_type_id') as string || undefined,
      payment_date: formData.get('payment_date') as string,
      amount: parseFloat(formData.get('amount') as string),
      destination: formData.get('destination') as string,
      beneficiary: formData.get('beneficiary') as string,
      payment_method: formData.get('payment_method') as string,
      description: formData.get('description') as string,
      organization_id: organizationId,
    };

    if (editingOutflow) {
      updateOutflowMutation.mutate({ id: editingOutflow.id, ...outflowData });
    } else {
      createOutflowMutation.mutate(outflowData);
    }
  };

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center justify-between">
          <div>
            <CardTitle>Despesas</CardTitle>
            <CardDescription>
              Registre as saídas de dinheiro da cooperativa
            </CardDescription>
          </div>
          <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
            <DialogTrigger asChild>
              <Button>
                <Plus className="mr-2 h-4 w-4" />
                Nova Despesa
              </Button>
            </DialogTrigger>
            <DialogContent className="max-w-md">
              <DialogHeader>
                <DialogTitle>
                  {editingOutflow ? 'Editar Despesa' : 'Nova Despesa'}
                </DialogTitle>
                <DialogDescription>
                  Registre uma nova saída de dinheiro
                </DialogDescription>
              </DialogHeader>
              <form onSubmit={handleSubmit} className="space-y-4">
                <div>
                  <Label htmlFor="payment_date">Data do Pagamento</Label>
                  <Input
                    id="payment_date"
                    name="payment_date"
                    type="date"
                    defaultValue={editingOutflow?.payment_date}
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
                    defaultValue={editingOutflow?.amount}
                    required
                  />
                </div>
                <div>
                  <Label htmlFor="expense_type_id">Tipo de Despesa</Label>
                  <Select name="expense_type_id" defaultValue={editingOutflow?.expense_type_id}>
                    <SelectTrigger>
                      <SelectValue placeholder="Selecione o tipo de despesa" />
                    </SelectTrigger>
                    <SelectContent>
                      {expenseTypes.map((type) => (
                        <SelectItem key={type.id} value={type.id}>
                          {type.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div>
                  <Label htmlFor="destination">Destino</Label>
                  <Input
                    id="destination"
                    name="destination"
                    defaultValue={editingOutflow?.destination}
                    placeholder="Ex: Fornecedores, Funcionários, etc."
                    required
                  />
                </div>
                <div>
                  <Label htmlFor="beneficiary">Beneficiário</Label>
                  <Input
                    id="beneficiary"
                    name="beneficiary"
                    defaultValue={editingOutflow?.beneficiary}
                    placeholder="Nome do beneficiário"
                    required
                  />
                </div>
                <div>
                  <Label htmlFor="payment_method">Forma de Pagamento</Label>
                  <Select name="payment_method" defaultValue={editingOutflow?.payment_method}>
                    <SelectTrigger>
                      <SelectValue placeholder="Selecione a forma de pagamento" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="dinheiro">Dinheiro</SelectItem>
                      <SelectItem value="pix">PIX</SelectItem>
                      <SelectItem value="transferencia">Transferência</SelectItem>
                      <SelectItem value="boleto">Boleto</SelectItem>
                      <SelectItem value="cartao">Cartão</SelectItem>
                      <SelectItem value="cheque">Cheque</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div>
                  <Label htmlFor="bank_account_id">Conta Bancária</Label>
                  <Select name="bank_account_id" defaultValue={editingOutflow?.bank_account_id}>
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
                  <Label htmlFor="member_id">Membro (opcional)</Label>
                  <Select name="member_id" defaultValue={editingOutflow?.member_id}>
                    <SelectTrigger>
                      <SelectValue placeholder="Selecione o membro" />
                    </SelectTrigger>
                    <SelectContent>
                      {members.map((member) => (
                        <SelectItem key={member.id} value={member.id}>
                          {member.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div>
                  <Label htmlFor="description">Descrição</Label>
                  <Input
                    id="description"
                    name="description"
                    defaultValue={editingOutflow?.description}
                    required
                  />
                </div>
                <div className="flex justify-end space-x-2">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => {
                      setIsDialogOpen(false);
                      setEditingOutflow(null);
                    }}
                  >
                    Cancelar
                  </Button>
                  <Button type="submit">
                    {editingOutflow ? 'Atualizar' : 'Registrar'}
                  </Button>
                </div>
              </form>
            </DialogContent>
          </Dialog>
        </div>
      </CardHeader>
      <CardContent>
        {isLoading ? (
          <div>Carregando despesas...</div>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Data</TableHead>
                <TableHead>Valor</TableHead>
                <TableHead>Tipo</TableHead>
                <TableHead>Destino</TableHead>
                <TableHead>Beneficiário</TableHead>
                <TableHead>Forma Pagto.</TableHead>
                <TableHead>Descrição</TableHead>
                <TableHead>Ações</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {outflows.map((outflow: any) => (
                <TableRow key={outflow.id}>
                  <TableCell>
                    {formatDateBR(outflow.payment_date)}
                  </TableCell>
                  <TableCell>
                    {formatCurrencyBR(outflow.amount)}
                  </TableCell>
                  <TableCell>{outflow.expense_types?.name || '-'}</TableCell>
                  <TableCell>{outflow.destination}</TableCell>
                  <TableCell>{outflow.beneficiary}</TableCell>
                  <TableCell>{outflow.payment_method}</TableCell>
                  <TableCell>{outflow.description}</TableCell>
                  <TableCell>
                    <div className="flex space-x-2">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => {
                          setEditingOutflow(outflow);
                          setIsDialogOpen(true);
                        }}
                      >
                        <Edit className="h-4 w-4" />
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => deleteOutflowMutation.mutate(outflow.id)}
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
