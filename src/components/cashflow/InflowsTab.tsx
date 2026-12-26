
import React, { useState, useEffect } from 'react';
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
import { formatDateBR, formatDateForInput, formatCurrencyBR } from '@/utils/dateUtils';
import { useOrganizationId } from '@/hooks/useOrganizationId';
import { MemberCombobox } from './MemberCombobox';

interface CashInflow {
  id: string;
  bank_account_id?: string;
  member_id?: string;
  receipt_date: string;
  amount: number;
  origin: string;
  payment_method: string;
  description: string;
  receipt_file_path?: string;
  revenue_type_id?: string;
  created_at: string;
}

export const InflowsTab = () => {
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [editingInflow, setEditingInflow] = useState<CashInflow | null>(null);
  const [selectedMemberId, setSelectedMemberId] = useState('');
  const { toast } = useToast();
  const organizationId = useOrganizationId();
  const queryClient = useQueryClient();

  const { data: inflows = [], isLoading } = useQuery({
    queryKey: ['cash-inflows'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('cash_inflows')
        .select(`
          *,
          revenue_types(name)
        `)
        .order('receipt_date', { ascending: false });
      
      if (error) throw error;
      return data as CashInflow[];
    },
  });

  const { data: bankAccounts = [] } = useQuery({
    queryKey: ['bank-accounts'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('bank_accounts')
        .select('id, bank_name, account_number, account_holder, projects(name)');
      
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

  const { data: revenueTypes = [] } = useQuery({
    queryKey: ['revenue-types'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('revenue_types')
        .select('id, name')
        .eq('is_active', true)
        .order('name');
      
      if (error) throw error;
      return data;
    },
  });

  const createInflowMutation = useMutation({
    mutationFn: async (inflowData: Omit<CashInflow, 'id' | 'created_at'>) => {
      const { data, error } = await supabase
        .from('cash_inflows')
        .insert([inflowData])
        .select()
        .single();
      
      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['cash-inflows'] });
      setIsDialogOpen(false);
      toast({ title: 'Receita registrada com sucesso!' });
    },
    onError: (error) => {
      toast({
        title: 'Erro ao registrar receita',
        description: error.message,
        variant: 'destructive',
      });
    },
  });

  const updateInflowMutation = useMutation({
    mutationFn: async ({ id, ...inflowData }: Partial<CashInflow> & { id: string }) => {
      const { data, error } = await supabase
        .from('cash_inflows')
        .update(inflowData)
        .eq('id', id)
        .select()
        .single();
      
      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['cash-inflows'] });
      setIsDialogOpen(false);
      setEditingInflow(null);
      toast({ title: 'Receita atualizada com sucesso!' });
    },
    onError: (error) => {
      toast({
        title: 'Erro ao atualizar receita',
        description: error.message,
        variant: 'destructive',
      });
    },
  });

  const deleteInflowMutation = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase
        .from('cash_inflows')
        .delete()
        .eq('id', id);
      
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['cash-inflows'] });
      toast({ title: 'Receita excluída com sucesso!' });
    },
    onError: (error) => {
      toast({
        title: 'Erro ao excluir receita',
        description: error.message,
        variant: 'destructive',
      });
    },
  });

  const handleSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const formData = new FormData(e.currentTarget);
    
    const inflowData = {
      bank_account_id: formData.get('bank_account_id') as string || undefined,
      member_id: selectedMemberId || undefined,
      revenue_type_id: formData.get('revenue_type_id') as string || undefined,
      receipt_date: formData.get('receipt_date') as string,
      amount: parseFloat(formData.get('amount') as string),
      origin: formData.get('origin') as string,
      payment_method: formData.get('payment_method') as string,
      description: formData.get('description') as string,
      organization_id: organizationId,
    };

    if (editingInflow) {
      updateInflowMutation.mutate({ id: editingInflow.id, ...inflowData });
    } else {
      createInflowMutation.mutate(inflowData);
    }
  };

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center justify-between">
          <div>
            <CardTitle>Receitas</CardTitle>
            <CardDescription>
              Registre as entradas de dinheiro da cooperativa
            </CardDescription>
          </div>
          <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
            <DialogTrigger asChild>
              <Button>
                <Plus className="mr-2 h-4 w-4" />
                Nova Receita
              </Button>
            </DialogTrigger>
            <DialogContent className="max-w-md">
              <DialogHeader>
                <DialogTitle>
                  {editingInflow ? 'Editar Receita' : 'Nova Receita'}
                </DialogTitle>
                <DialogDescription>
                  Registre uma nova entrada de dinheiro
                </DialogDescription>
              </DialogHeader>
              <form onSubmit={handleSubmit} className="space-y-4">
                <div>
                  <Label htmlFor="receipt_date">Data do Recebimento</Label>
                  <Input
                    id="receipt_date"
                    name="receipt_date"
                    type="date"
                    defaultValue={editingInflow?.receipt_date ? formatDateForInput(editingInflow.receipt_date) : ''}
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
                    defaultValue={editingInflow?.amount}
                    required
                  />
                </div>
                <div>
                  <Label htmlFor="revenue_type_id">Tipo de Receita</Label>
                  <Select name="revenue_type_id" defaultValue={editingInflow?.revenue_type_id}>
                    <SelectTrigger>
                      <SelectValue placeholder="Selecione o tipo de receita" />
                    </SelectTrigger>
                    <SelectContent>
                      {revenueTypes.map((type) => (
                        <SelectItem key={type.id} value={type.id}>
                          {type.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div>
                  <Label htmlFor="origin">Origem</Label>
                  <Input
                    id="origin"
                    name="origin"
                    defaultValue={editingInflow?.origin}
                    placeholder="Ex: Venda de produtos, Cotas, etc."
                    required
                  />
                </div>
                <div>
                  <Label htmlFor="payment_method">Forma de Pagamento</Label>
                  <Select name="payment_method" defaultValue={editingInflow?.payment_method}>
                    <SelectTrigger>
                      <SelectValue placeholder="Selecione a forma de pagamento" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="dinheiro">Dinheiro</SelectItem>
                      <SelectItem value="pix">PIX</SelectItem>
                      <SelectItem value="transferencia">Transferência</SelectItem>
                      <SelectItem value="boleto">Boleto</SelectItem>
                      <SelectItem value="cartao">Cartão</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div>
                  <Label htmlFor="bank_account_id">Conta Bancária</Label>
                  <Select name="bank_account_id" defaultValue={editingInflow?.bank_account_id}>
                    <SelectTrigger>
                      <SelectValue placeholder="Selecione a conta" />
                    </SelectTrigger>
                    <SelectContent>
                      {bankAccounts.map((account: any) => (
                        <SelectItem key={account.id} value={account.id}>
                          {account.bank_name} - {account.account_number}
                          {account.account_holder ? ` | Titular: ${account.account_holder}` : ''}
                          {account.projects?.name ? ` | Projeto: ${account.projects.name}` : ''}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div>
                  <Label htmlFor="member_id">Membro (opcional)</Label>
                  <MemberCombobox members={members} value={selectedMemberId} onValueChange={setSelectedMemberId} />
                </div>
                <div>
                  <Label htmlFor="description">Descrição</Label>
                  <Input
                    id="description"
                    name="description"
                    defaultValue={editingInflow?.description}
                    required
                  />
                </div>
                <div className="flex justify-end space-x-2">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => {
                      setIsDialogOpen(false);
                      setEditingInflow(null);
                      setSelectedMemberId('');
                    }}
                  >
                    Cancelar
                  </Button>
                  <Button type="submit">
                    {editingInflow ? 'Atualizar' : 'Registrar'}
                  </Button>
                </div>
              </form>
            </DialogContent>
          </Dialog>
        </div>
      </CardHeader>
      <CardContent>
        {isLoading ? (
          <div>Carregando receitas...</div>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Data</TableHead>
                <TableHead>Valor</TableHead>
                <TableHead>Tipo</TableHead>
                <TableHead>Origem</TableHead>
                <TableHead>Forma Pagto.</TableHead>
                <TableHead>Descrição</TableHead>
                <TableHead>Ações</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {inflows.map((inflow: any) => (
                <TableRow key={inflow.id}>
                  <TableCell>
                    {formatDateBR(inflow.receipt_date)}
                  </TableCell>
                  <TableCell>
                    {formatCurrencyBR(Number(inflow.amount ?? 0))}
                  </TableCell>
                  <TableCell>{inflow.revenue_types?.name || '-'}</TableCell>
                  <TableCell>{inflow.origin}</TableCell>
                  <TableCell>{inflow.payment_method}</TableCell>
                  <TableCell>{inflow.description}</TableCell>
                  <TableCell>
                    <div className="flex space-x-2">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => {
                          setEditingInflow(inflow);
                          setSelectedMemberId(inflow.member_id || '');
                          setIsDialogOpen(true);
                        }}
                      >
                        <Edit className="h-4 w-4" />
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => deleteInflowMutation.mutate(inflow.id)}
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
