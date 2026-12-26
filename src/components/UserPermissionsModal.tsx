import React, { useState, useEffect } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';
import { Label } from '@/components/ui/label';
import { UserProfile, useUserProfile } from '@/hooks/useUserProfile';
import { useUserPermissions, UserPermission } from '@/hooks/useUserPermissions';
import { AVAILABLE_PAGES } from '@/lib/pagePermissions';
import { toast } from 'sonner';

interface UserPermissionsModalProps {
  isOpen: boolean;
  onClose: () => void;
  user: UserProfile | null;
}

const UserPermissionsModal = ({ isOpen, onClose, user }: UserPermissionsModalProps) => {
  const { getUserPermissions, setUserPagePermission } = useUserPermissions();
  const { impersonateUser, impersonatingUserId } = useUserProfile();
  const [userPermissions, setUserPermissions] = useState<UserPermission[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (isOpen && user) {
      fetchUserPermissions();
    }
  }, [isOpen, user]);

  const fetchUserPermissions = async () => {
    if (!user) return;
    
    setLoading(true);
    try {
      const permissions = await getUserPermissions(user.user_id);
      setUserPermissions(permissions);
    } catch (error) {
      console.error('Error fetching user permissions:', error);
    } finally {
      setLoading(false);
    }
  };

  const getPermissionForPage = (pageRoute: string) => {
    const permission = userPermissions.find(p => p.page_route === pageRoute);
    return permission ? permission.can_access : true; // Default to true if no permission set
  };

  const handlePermissionChange = async (pageRoute: string, canAccess: boolean) => {
    if (!user) return;

    try {
      const result = await setUserPagePermission(user.user_id, pageRoute, canAccess);
      
      if (result.success) {
        toast.success(`Permissão ${canAccess ? 'concedida' : 'removida'} com sucesso!`);
        await fetchUserPermissions();
      } else {
        toast.error('Erro ao atualizar permissão');
      }
    } catch (error) {
      console.error('Error updating permission:', error);
      toast.error('Erro ao atualizar permissão');
    }
  };

  if (!user) return null;

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="sm:max-w-2xl max-h-[80vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Gerenciar Permissões - {user.name}</DialogTitle>
        </DialogHeader>
        
        <div className="space-y-4">
          <div className="text-sm text-muted-foreground">
            {user.role === 'admin'
              ? 'Este usuário é administrador e sempre acessa todas as páginas. As escolhas abaixo só valem se ele deixar de ser administrador.'
              : 'Configure quais páginas este usuário pode acessar. Por padrão, todas ficam liberadas. A mudança vale na próxima página que ele abrir, em até 30 segundos.'}
          </div>

          {loading ? (
            <div className="flex items-center justify-center py-8">
              <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
            </div>
          ) : (
            <div className="grid gap-4">
              {AVAILABLE_PAGES.map((page) => (
                <div key={page.route} className={`flex items-center justify-between p-3 border rounded-lg ${page.parent ? 'ml-6' : ''}`}>
                  <div>
                    <Label className="text-sm font-medium">{page.name}</Label>
                    <p className="text-xs text-muted-foreground">{page.route}</p>
                  </div>
                  <Switch
                    aria-label={page.name}
                    checked={getPermissionForPage(page.route) && (!page.parent || getPermissionForPage(page.parent))}
                    disabled={!!page.parent && !getPermissionForPage(page.parent)}
                    onCheckedChange={(checked) => handlePermissionChange(page.route, checked)}
                  />
                </div>
              ))}
            </div>
          )}

          <div className="flex justify-between items-center pt-4 border-t">
            <div className="flex items-center space-x-2">
              {user && (
                <Button
                  variant={impersonatingUserId === user.user_id ? "default" : "outline"}
                  size="sm"
                  onClick={() => {
                    if (impersonatingUserId === user.user_id) {
                      impersonateUser(null);
                      toast.success('Modo normal restaurado');
                    } else {
                      impersonateUser(user.user_id);
                      toast.success(`Visualizando como: ${user.name}`);
                    }
                  }}
                >
                  {impersonatingUserId === user.user_id ? 'Parar Visualização' : 'Visualizar Como Este Usuário'}
                </Button>
              )}
            </div>
            <Button variant="outline" onClick={onClose}>
              Fechar
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
};

export default UserPermissionsModal;