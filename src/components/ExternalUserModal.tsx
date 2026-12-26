import React, { useState, useEffect } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';
import { z } from 'zod';

interface Contract {
  id: string;
  name: string;
}

interface ExternalUser {
  id: string;
  user_id: string;
  contract_id: string;
  is_active: boolean;
  profiles: {
    name: string;
    email: string;
  };
}

interface ExternalUserModalProps {
  isOpen: boolean;
  onClose: () => void;
  editingUser: ExternalUser | null;
  onSuccess: () => void;
  lockedContractId?: string;
}

const userSchema = z.object({
  email: z.string().email('Email inválido').max(255),
  password: z.string().min(6, 'Senha deve ter no mínimo 6 caracteres').max(100).optional(),
  name: z.string().min(2, 'Nome deve ter no mínimo 2 caracteres').max(100),
  contract_id: z.string().uuid('Selecione um contrato'),
});

const ExternalUserModal = ({ isOpen, onClose, editingUser, onSuccess, lockedContractId }: ExternalUserModalProps) => {
  const [contracts, setContracts] = useState<Contract[]>([]);
  const [formData, setFormData] = useState({
    email: '',
    password: '',
    name: '',
    contract_id: '',
    is_active: true
  });
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (isOpen) {
      fetchContracts();
      if (editingUser) {
        setFormData({
          email: (editingUser.profiles as any)?.email || '',
          password: '',
          name: (editingUser.profiles as any)?.name || '',
          contract_id: editingUser.contract_id,
          is_active: editingUser.is_active
        });
      } else {
        setFormData({
          email: '',
          password: '',
          name: '',
          contract_id: lockedContractId || '',
          is_active: true
        });
      }
    }
  }, [isOpen, editingUser, lockedContractId]);

  const fetchContracts = async () => {
    try {
      const { data, error } = await supabase
        .from('contracts')
        .select('id, name')
        .eq('is_active', true)
        .order('name');

      if (error) throw error;
      setContracts(data || []);
    } catch (error) {
      console.error('Error fetching contracts:', error);
      toast.error('Erro ao carregar contratos');
    }
  };

  const handleSubmit = async () => {
    try {
      // Validar dados
      const validationData = editingUser 
        ? { email: formData.email, name: formData.name, contract_id: formData.contract_id }
        : { ...formData };
      
      userSchema.parse(validationData);

      setIsSubmitting(true);

      if (editingUser) {
        // Atualizar usuário externo existente
        const { error: updateError } = await supabase
          .from('external_users')
          .update({
            contract_id: formData.contract_id,
            is_active: formData.is_active
          })
          .eq('id', editingUser.id);

        if (updateError) throw updateError;

        // Atualizar perfil
        const { error: profileError } = await supabase
          .from('profiles')
          .update({ name: formData.name })
          .eq('user_id', editingUser.user_id);

        if (profileError) throw profileError;

        toast.success('Usuário externo atualizado com sucesso');
      } else {
        // Criar novo usuário via Edge Function (mantém a sessão do admin intacta)
        const { data, error } = await supabase.functions.invoke('create-external-user', {
          body: {
            name: formData.name,
            email: formData.email,
            password: formData.password,
            contract_id: formData.contract_id,
            is_active: formData.is_active,
          },
        });

        if (error) {
          const ctx: any = (error as any).context;
          let msg = error.message;
          try {
            const body = await ctx?.json?.();
            if (body?.error) msg = body.error;
          } catch { /* ignore */ }
          throw new Error(msg);
        }
        if ((data as any)?.error) throw new Error((data as any).error);

        toast.success('Acesso criado com sucesso! Informe o e-mail e a senha ao cliente.');
      }

      onSuccess();
      onClose();
    } catch (error: any) {
      console.error('Error:', error);
      if (error instanceof z.ZodError) {
        toast.error(error.errors[0].message);
      } else {
        toast.error(error.message || 'Erro ao salvar usuário externo');
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>
            {editingUser ? 'Editar Usuário Externo' : 'Novo Usuário Externo'}
          </DialogTitle>
        </DialogHeader>

        <div className="space-y-4">
          <div>
            <Label htmlFor="name">Nome *</Label>
            <Input
              id="name"
              value={formData.name}
              onChange={(e) => setFormData({ ...formData, name: e.target.value })}
              placeholder="Nome completo"
            />
          </div>

          <div>
            <Label htmlFor="email">Email *</Label>
            <Input
              id="email"
              type="email"
              value={formData.email}
              onChange={(e) => setFormData({ ...formData, email: e.target.value })}
              placeholder="email@exemplo.com"
              disabled={!!editingUser}
            />
          </div>

          {!editingUser && (
            <div>
              <Label htmlFor="password">Senha *</Label>
              <Input
                id="password"
                type="password"
                value={formData.password}
                onChange={(e) => setFormData({ ...formData, password: e.target.value })}
                placeholder="Mínimo 6 caracteres"
              />
            </div>
          )}

          {!lockedContractId && (
          <div>
            <Label htmlFor="contract">Contrato *</Label>
            <Select
              value={formData.contract_id}
              onValueChange={(value) => setFormData({ ...formData, contract_id: value })}
            >
              <SelectTrigger>
                <SelectValue placeholder="Selecione um contrato" />
              </SelectTrigger>
              <SelectContent>
                {contracts.map((contract) => (
                  <SelectItem key={contract.id} value={contract.id}>
                    {contract.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          )}

          {editingUser && (
            <div className="flex items-center justify-between">
              <Label htmlFor="is_active">Usuário Ativo</Label>
              <Switch
                id="is_active"
                checked={formData.is_active}
                onCheckedChange={(checked) => setFormData({ ...formData, is_active: checked })}
              />
            </div>
          )}

          <div className="flex justify-end gap-2 pt-4">
            <Button variant="outline" onClick={onClose} disabled={isSubmitting}>
              Cancelar
            </Button>
            <Button onClick={handleSubmit} disabled={isSubmitting}>
              {isSubmitting ? 'Salvando...' : 'Salvar'}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
};

export default ExternalUserModal;