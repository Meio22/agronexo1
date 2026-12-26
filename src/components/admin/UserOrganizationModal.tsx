import React, { useState, useEffect } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { Badge } from '@/components/ui/badge';
import { Plus, Trash2 } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';

interface Organization {
  id: string;
  name: string;
}

interface UserOrganization {
  id: string;
  organization_id: string;
  role: string;
  is_default: boolean;
  organization: {
    name: string;
  };
}

interface User {
  id: string;
  user_id: string;
  name: string;
  email: string;
}

interface UserOrganizationModalProps {
  isOpen: boolean;
  onClose: () => void;
  user: User | null;
  organizations: Organization[];
  onSuccess: () => void;
}

const UserOrganizationModal = ({ isOpen, onClose, user, organizations, onSuccess }: UserOrganizationModalProps) => {
  const [loading, setLoading] = useState(false);
  const [userOrgs, setUserOrgs] = useState<UserOrganization[]>([]);
  const [newOrgId, setNewOrgId] = useState('');
  const [newOrgRole, setNewOrgRole] = useState<'admin' | 'manager' | 'owner' | 'user'>('user');

  useEffect(() => {
    if (isOpen && user) {
      fetchUserOrganizations();
    }
  }, [isOpen, user]);

  const fetchUserOrganizations = async () => {
    if (!user) return;

    try {
      const { data, error } = await supabase
        .from('user_organizations')
        .select(`
          id,
          organization_id,
          role,
          is_default,
          organization:organizations(name)
        `)
        .eq('user_id', user.user_id);

      if (error) throw error;

      const mappedData = data?.map(item => ({
        id: item.id,
        organization_id: item.organization_id,
        role: item.role,
        is_default: item.is_default,
        organization: {
          name: (item.organization as any)?.name || 'Desconhecida'
        }
      })) || [];

      setUserOrgs(mappedData);
    } catch (error) {
      console.error('Error fetching user organizations:', error);
    }
  };

  const handleAddOrganization = async () => {
    if (!newOrgId || !user) {
      toast.error('Selecione uma organização');
      return;
    }

    const exists = userOrgs.some(uo => uo.organization_id === newOrgId);
    if (exists) {
      toast.error('Usuário já está vinculado a esta organização');
      return;
    }

    setLoading(true);
    try {
      const { error } = await supabase
        .from('user_organizations')
        .insert([{
          user_id: user.user_id,
          organization_id: newOrgId,
          role: newOrgRole as 'admin' | 'manager' | 'owner' | 'user',
          is_default: userOrgs.length === 0
        }]);

      if (error) throw error;

      toast.success('Organização vinculada com sucesso!');
      setNewOrgId('');
      setNewOrgRole('user');
      fetchUserOrganizations();
      onSuccess();
    } catch (error: any) {
      console.error('Error adding organization:', error);
      toast.error('Erro ao vincular organização: ' + error.message);
    } finally {
      setLoading(false);
    }
  };

  const handleRemoveOrganization = async (orgId: string) => {
    if (!confirm('Remover vínculo com esta organização?')) return;

    setLoading(true);
    try {
      const { error } = await supabase
        .from('user_organizations')
        .delete()
        .eq('id', orgId);

      if (error) throw error;

      toast.success('Vínculo removido com sucesso!');
      fetchUserOrganizations();
      onSuccess();
    } catch (error: any) {
      console.error('Error removing organization:', error);
      toast.error('Erro ao remover vínculo: ' + error.message);
    } finally {
      setLoading(false);
    }
  };

  const handleSetDefault = async (orgId: string) => {
    if (!user) return;

    setLoading(true);
    try {
      // Remove default from all
      await supabase
        .from('user_organizations')
        .update({ is_default: false })
        .eq('user_id', user.user_id);

      // Set new default
      await supabase
        .from('user_organizations')
        .update({ is_default: true })
        .eq('id', orgId);

      toast.success('Organização padrão atualizada!');
      fetchUserOrganizations();
      onSuccess();
    } catch (error: any) {
      console.error('Error setting default:', error);
      toast.error('Erro ao definir padrão: ' + error.message);
    } finally {
      setLoading(false);
    }
  };

  const handleRoleChange = async (orgId: string, role: 'admin' | 'manager' | 'owner' | 'user') => {
    setLoading(true);
    try {
      const { error } = await supabase
        .from('user_organizations')
        .update({ role })
        .eq('id', orgId);

      if (error) throw error;

      toast.success('Papel atualizado!');
      fetchUserOrganizations();
      onSuccess();
    } catch (error: any) {
      console.error('Error updating role:', error);
      toast.error('Erro ao atualizar papel: ' + error.message);
    } finally {
      setLoading(false);
    }
  };

  const getRoleBadgeColor = (role: string) => {
    switch (role) {
      case 'owner': return 'bg-purple-100 text-purple-800';
      case 'admin': return 'bg-blue-100 text-blue-800';
      case 'manager': return 'bg-yellow-100 text-yellow-800';
      default: return 'bg-gray-100 text-gray-800';
    }
  };

  const getRoleLabel = (role: string) => {
    switch (role) {
      case 'owner': return 'Proprietário';
      case 'admin': return 'Admin';
      case 'manager': return 'Gerente';
      default: return 'Usuário';
    }
  };

  const availableOrgs = organizations.filter(
    org => !userOrgs.some(uo => uo.organization_id === org.id)
  );

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Organizações de {user?.name}</DialogTitle>
        </DialogHeader>
        
        <div className="space-y-4">
          {/* Current organizations */}
          <div>
            <Label className="text-sm font-medium">Organizações Vinculadas</Label>
            {userOrgs.length === 0 ? (
              <p className="text-sm text-muted-foreground mt-2">
                Nenhuma organização vinculada
              </p>
            ) : (
              <div className="space-y-2 mt-2">
                {userOrgs.map((uo) => (
                  <div key={uo.id} className="flex items-center justify-between p-3 bg-muted rounded-lg">
                    <div className="flex items-center gap-2">
                      <span className="font-medium">{uo.organization.name}</span>
                      <Badge className={getRoleBadgeColor(uo.role)}>
                        {getRoleLabel(uo.role)}
                      </Badge>
                      {uo.is_default && (
                        <Badge variant="outline" className="text-xs">Padrão</Badge>
                      )}
                    </div>
                    <div className="flex items-center gap-2">
                      <Select
                        value={uo.role}
                        onValueChange={(value: 'admin' | 'manager' | 'owner' | 'user') => handleRoleChange(uo.id, value)}
                        disabled={loading}
                      >
                        <SelectTrigger className="w-32 h-8">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="user">Usuário</SelectItem>
                          <SelectItem value="manager">Gerente</SelectItem>
                          <SelectItem value="admin">Admin</SelectItem>
                          <SelectItem value="owner">Proprietário</SelectItem>
                        </SelectContent>
                      </Select>
                      {!uo.is_default && (
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => handleSetDefault(uo.id)}
                          disabled={loading}
                          title="Definir como padrão"
                        >
                          ★
                        </Button>
                      )}
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => handleRemoveOrganization(uo.id)}
                        disabled={loading}
                        className="text-red-500 hover:text-red-700"
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Add new organization */}
          {availableOrgs.length > 0 && (
            <div className="border-t pt-4">
              <Label className="text-sm font-medium">Vincular Nova Organização</Label>
              <div className="flex gap-2 mt-2">
                <Select value={newOrgId} onValueChange={setNewOrgId}>
                  <SelectTrigger className="flex-1">
                    <SelectValue placeholder="Selecione uma organização" />
                  </SelectTrigger>
                  <SelectContent>
                    {availableOrgs.map((org) => (
                      <SelectItem key={org.id} value={org.id}>
                        {org.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Select value={newOrgRole} onValueChange={(value: 'admin' | 'manager' | 'owner' | 'user') => setNewOrgRole(value)}>
                  <SelectTrigger className="w-32">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="user">Usuário</SelectItem>
                    <SelectItem value="manager">Gerente</SelectItem>
                    <SelectItem value="admin">Admin</SelectItem>
                    <SelectItem value="owner">Proprietário</SelectItem>
                  </SelectContent>
                </Select>
                <Button onClick={handleAddOrganization} disabled={loading || !newOrgId}>
                  <Plus className="h-4 w-4" />
                </Button>
              </div>
            </div>
          )}
        </div>

        <div className="flex justify-end pt-4">
          <Button variant="outline" onClick={onClose}>
            Fechar
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
};

export default UserOrganizationModal;
