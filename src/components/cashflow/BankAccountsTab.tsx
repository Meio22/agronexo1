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
import { useOrganizationId } from '@/hooks/useOrganizationId';

interface BankAccount {
  id: string;
  bank_name: string;
  bank_number?: string;
  agency: string;
  account_number: string;
  account_holder: string;
  account_purpose: string;
  project_id?: string;
  created_at: string;
}

export const BankAccountsTab = () => {
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [editingAccount, setEditingAccount] = useState<BankAccount | null>(null);
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const organizationId = useOrganizationId();

  const { data: accounts = [], isLoading, isError: accountsError } = useQuery({
    queryKey: ['bank-accounts'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('bank_accounts')
        .select(`
          *,
          projects(name)
        `)
        .order('created_at', { ascending: false });
      
      if (error) throw error;
      return (data || []) as (BankAccount & { projects?: { name: string } })[];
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

  const createAccountMutation = useMutation({
    mutationFn: async (accountData: Omit<BankAccount, 'id' | 'created_at'>) => {
      const { data, error } = await supabase
        .from('bank_accounts')
        .insert([accountData])
        .select()
        .single();
      
      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['bank-accounts'] });
      setIsDialogOpen(false);
      toast({ title: 'Conta bancária criada com sucesso!' });
    },
    onError: (error) => {
      toast({
        title: 'Erro ao criar conta bancária',
        description: error.message,
        variant: 'destructive',
      });
    },
  });

  const updateAccountMutation = useMutation({
    mutationFn: async ({ id, ...accountData }: Partial<BankAccount> & { id: string }) => {
      const { data, error } = await supabase
        .from('bank_accounts')
        .update(accountData)
        .eq('id', id)
        .select()
        .single();
      
      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['bank-accounts'] });
      setIsDialogOpen(false);
      setEditingAccount(null);
      toast({ title: 'Conta bancária atualizada com sucesso!' });
    },
    onError: (error) => {
      toast({
        title: 'Erro ao atualizar conta bancária',
        description: error.message,
        variant: 'destructive',
      });
    },
  });

  const deleteAccountMutation = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase
        .from('bank_accounts')
        .delete()
        .eq('id', id);
      
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['bank-accounts'] });
      toast({ title: 'Conta bancária excluída com sucesso!' });
    },
    onError: (error) => {
      toast({
        title: 'Erro ao excluir conta bancária',
        description: error.message,
        variant: 'destructive',
      });
    },
  });

  const handleSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const formData = new FormData(e.currentTarget);
    
    const accountData = {
      bank_name: formData.get('bank_name') as string,
      bank_number: formData.get('bank_number') as string,
      agency: formData.get('agency') as string,
      account_number: formData.get('account_number') as string,
      account_holder: formData.get('account_holder') as string,
      account_purpose: formData.get('account_purpose') as string,
      project_id: formData.get('project_id') as string || null,
      organization_id: organizationId,
    };

    if (editingAccount) {
      updateAccountMutation.mutate({ id: editingAccount.id, ...accountData });
    } else {
      createAccountMutation.mutate(accountData);
    }
  };

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center justify-between">
          <div>
            <CardTitle>Contas Bancárias</CardTitle>
            <CardDescription>
              Gerencie as contas bancárias da cooperativa
            </CardDescription>
          </div>
          <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
            <DialogTrigger asChild>
              <Button onClick={() => setEditingAccount(null)}>
                <Plus className="mr-2 h-4 w-4" />
                Nova Conta
              </Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>
                  {editingAccount ? 'Editar Conta Bancária' : 'Nova Conta Bancária'}
                </DialogTitle>
                <DialogDescription>
                  Preencha os dados da conta bancária
                </DialogDescription>
              </DialogHeader>
              <form onSubmit={handleSubmit} className="space-y-4">
                <div>
                  <Label htmlFor="bank_name">Nome do Banco</Label>
                  <Input
                    id="bank_name"
                    name="bank_name"
                    defaultValue={editingAccount?.bank_name}
                    required
                  />
                </div>
                <div>
                  <Label htmlFor="bank_number">Código do Banco</Label>
                  <Input
                    id="bank_number"
                    name="bank_number"
                    defaultValue={editingAccount?.bank_number}
                  />
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <Label htmlFor="agency">Agência</Label>
                    <Input
                      id="agency"
                      name="agency"
                      defaultValue={editingAccount?.agency}
                      required
                    />
                  </div>
                  <div>
                    <Label htmlFor="account_number">Número da Conta</Label>
                    <Input
                      id="account_number"
                      name="account_number"
                      defaultValue={editingAccount?.account_number}
                      required
                    />
                  </div>
                </div>
                <div>
                  <Label htmlFor="account_holder">Titular da Conta</Label>
                  <Input
                    id="account_holder"
                    name="account_holder"
                    defaultValue={editingAccount?.account_holder}
                    required
                  />
                </div>
                <div>
                  <Label htmlFor="account_purpose">Finalidade da Conta</Label>
                  <Input
                    id="account_purpose"
                    name="account_purpose"
                    defaultValue={editingAccount?.account_purpose}
                    placeholder="Ex: Conta Corrente Principal, Poupança, etc."
                    required
                  />
                </div>
                <div>
                  <Label htmlFor="project_id">Projeto</Label>
                  <Select name="project_id" defaultValue={editingAccount?.project_id}>
                    <SelectTrigger>
                      <SelectValue placeholder="Selecione o projeto (opcional)" />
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
                <div className="flex justify-end space-x-2">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => {
                      setIsDialogOpen(false);
                      setEditingAccount(null);
                    }}
                  >
                    Cancelar
                  </Button>
                  <Button type="submit">
                    {editingAccount ? 'Atualizar' : 'Criar'}
                  </Button>
                </div>
              </form>
            </DialogContent>
          </Dialog>
        </div>
      </CardHeader>
      <CardContent>
        {isLoading ? (
          <div>Carregando contas...</div>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Banco</TableHead>
                <TableHead>Agência</TableHead>
                <TableHead>Conta</TableHead>
                <TableHead>Titular</TableHead>
                <TableHead>Projeto</TableHead>
                <TableHead>Finalidade</TableHead>
                <TableHead>Ações</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {accounts.map((account: any) => (
                <TableRow key={account.id}>
                  <TableCell>
                    {account.bank_name}
                    {account.bank_number && ` (${account.bank_number})`}
                  </TableCell>
                  <TableCell>{account.agency}</TableCell>
                  <TableCell>{account.account_number}</TableCell>
                  <TableCell>{account.account_holder}</TableCell>
                  <TableCell>{account.projects?.name || '-'}</TableCell>
                  <TableCell>{account.account_purpose}</TableCell>
                  <TableCell>
                    <div className="flex space-x-2">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => {
                          setEditingAccount(account);
                          setIsDialogOpen(true);
                        }}
                      >
                        <Edit className="h-4 w-4" />
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => deleteAccountMutation.mutate(account.id)}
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
