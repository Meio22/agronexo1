import React, { useState, useEffect } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';

interface Organization {
  id: string;
  name: string;
}

interface UserFormModalProps {
  isOpen: boolean;
  onClose: () => void;
  organizations: Organization[];
  onSuccess: () => void;
}

const translateError = (msg: string) => {
  if (!msg) return 'Erro ao criar usuário';
  const m = msg.toLowerCase();
  if (m.includes('already been registered') || m.includes('email_exists') || m.includes('já está cadastrado'))
    return 'Este e-mail já está cadastrado no sistema.';
  if (m.includes('password') && m.includes('6')) return 'A senha deve ter pelo menos 6 caracteres';
  if (m.includes('invalid email')) return 'E-mail inválido';
  return msg;
};

const UserFormModal = ({ isOpen, onClose, organizations, onSuccess }: UserFormModalProps) => {
  const [loading, setLoading] = useState(false);
  const [confirmLink, setConfirmLink] = useState(false);
  const [formData, setFormData] = useState({
    name: '',
    email: '',
    password: '',
    organizationId: '',
    orgRole: 'user',
  });

  useEffect(() => {
    if (isOpen) {
      setFormData({ name: '', email: '', password: '', organizationId: '', orgRole: 'user' });
      setConfirmLink(false);
    }
  }, [isOpen]);

  const submit = async (linkExisting = false) => {
    setLoading(true);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) {
        toast.error('Sessão expirada. Faça login novamente.');
        return;
      }

      const response = await supabase.functions.invoke('create-user', {
        body: {
          email: formData.email,
          password: formData.password,
          name: formData.name,
          organizationId: formData.organizationId || undefined,
          orgRole: formData.orgRole,
          linkExisting,
        },
      });

      // Try to extract structured error from non-2xx response
      const data: any = response.data;
      if (response.error || data?.error) {
        const code = data?.code;
        if (code === 'email_exists' && !linkExisting) {
          if (!formData.organizationId) {
            toast.error('Este e-mail já está cadastrado. Selecione uma organização para vinculá-lo.');
            return;
          }
          setConfirmLink(true);
          return;
        }
        throw new Error(data?.error || response.error?.message || 'Erro desconhecido');
      }

      if (data?.linked) {
        toast.success('Usuário existente vinculado à organização com sucesso!');
      } else {
        toast.success('Usuário criado com sucesso!');
      }
      onSuccess();
      onClose();
    } catch (error: any) {
      console.error('Error creating user:', error);
      toast.error(translateError(error?.message || ''));
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.name || !formData.email || !formData.password) {
      toast.error('Nome, e-mail e senha são obrigatórios');
      return;
    }
    if (formData.password.length < 6) {
      toast.error('A senha deve ter pelo menos 6 caracteres');
      return;
    }
    await submit(false);
  };

  return (
    <>
      <Dialog open={isOpen} onOpenChange={onClose}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Novo Usuário</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <Label htmlFor="name">Nome Completo *</Label>
              <Input
                id="name"
                value={formData.name}
                onChange={(e) => setFormData((p) => ({ ...p, name: e.target.value }))}
                placeholder="Nome completo do usuário"
                required
              />
            </div>
            <div>
              <Label htmlFor="email">Email *</Label>
              <Input
                id="email"
                type="email"
                value={formData.email}
                onChange={(e) => setFormData((p) => ({ ...p, email: e.target.value }))}
                placeholder="email@exemplo.com"
                required
              />
            </div>
            <div>
              <Label htmlFor="password">Senha Temporária *</Label>
              <Input
                id="password"
                type="password"
                value={formData.password}
                onChange={(e) => setFormData((p) => ({ ...p, password: e.target.value }))}
                placeholder="Mínimo 6 caracteres"
                minLength={6}
                required
              />
            </div>
            <div>
              <Label>Organização (opcional)</Label>
              <Select
                value={formData.organizationId}
                onValueChange={(v) => setFormData((p) => ({ ...p, organizationId: v }))}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Selecione uma organização" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="">Nenhuma</SelectItem>
                  {organizations.map((org) => (
                    <SelectItem key={org.id} value={org.id}>
                      {org.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            {formData.organizationId && (
              <div>
                <Label>Papel na Organização</Label>
                <Select
                  value={formData.orgRole}
                  onValueChange={(v) => setFormData((p) => ({ ...p, orgRole: v }))}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="user">Usuário</SelectItem>
                    <SelectItem value="manager">Gerente</SelectItem>
                    <SelectItem value="admin">Administrador</SelectItem>
                    <SelectItem value="owner">Proprietário</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            )}
            <div className="flex justify-end space-x-2 pt-4">
              <Button type="button" variant="outline" onClick={onClose} disabled={loading}>
                Cancelar
              </Button>
              <Button type="submit" disabled={loading}>
                {loading ? 'Processando...' : 'Criar Usuário'}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      <AlertDialog open={confirmLink} onOpenChange={setConfirmLink}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>E-mail já cadastrado</AlertDialogTitle>
            <AlertDialogDescription>
              Este e-mail já existe no sistema. Deseja vincular o usuário existente à organização selecionada com o papel escolhido? A senha atual do usuário será mantida.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={loading}>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              disabled={loading}
              onClick={async (e) => {
                e.preventDefault();
                setConfirmLink(false);
                await submit(true);
              }}
            >
              Vincular
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
};

export default UserFormModal;
