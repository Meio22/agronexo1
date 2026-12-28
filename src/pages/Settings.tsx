import React, { useState, useEffect } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Plus, Pencil, Trash2, LogOut, Users, Settings as SettingsIcon, User, Shield, UserCog, KeyRound, Key } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { useOrganization } from '@/contexts/OrganizationContext';
import { useUserProfile, UserProfile } from '@/hooks/useUserProfile';
import UserPermissionsModal from '@/components/UserPermissionsModal';
import ExternalUsersTab from '@/components/ExternalUsersTab';
import IdCardSettingsTab from '@/components/settings/IdCardSettingsTab';
import AutomacaoPanel from '@/components/whatsapp/AutomacaoPanel';
import { useSearchParams } from 'react-router-dom';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';
import { DoisFatoresCard } from '@/components/settings/DoisFatoresCard';
import { ApiUsageTab } from '@/components/settings/ApiUsageTab';
import { TrainingVideosTab } from '@/components/settings/TrainingVideosTab';

const Settings = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const mainTab = searchParams.get('tab') || 'conta';
  const { signOut } = useAuth();
  const { currentOrganization } = useOrganization();
  const { profile, isAdmin, loading, refetch } = useUserProfile();
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [isCreateUserOpen, setIsCreateUserOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<UserProfile | null>(null);
  const [permissionsUser, setPermissionsUser] = useState<UserProfile | null>(null);
  const [isPermissionsModalOpen, setIsPermissionsModalOpen] = useState(false);
  const [resetPasswordUser, setResetPasswordUser] = useState<UserProfile | null>(null);
  const [resetPasswordData, setResetPasswordData] = useState({ newPassword: '', confirmPassword: '' });
  const [isResettingPassword, setIsResettingPassword] = useState(false);
  const [newUser, setNewUser] = useState({
    email: '',
    password: '',
    name: '',
    role: 'user' as 'admin' | 'user'
  });
  const [passwordData, setPasswordData] = useState({ newPassword: '', confirmPassword: '' });
  const [isChangingPassword, setIsChangingPassword] = useState(false);
  const [linkExistingDialog, setLinkExistingDialog] = useState<{ open: boolean; existingUserId?: string }>({ open: false });
  const [isSubmittingUser, setIsSubmittingUser] = useState(false);

  useEffect(() => {
    if (isAdmin() && currentOrganization) {
      fetchUsers();
    }
  }, [profile, currentOrganization]);

  const fetchUsers = async () => {
    try {
      // Buscar apenas usuários que NÃO são externos
      const { data: externalUserIds, error: extError } = await supabase
        .from('external_users')
        .select('user_id');

      if (extError) {
        console.error('Error fetching external users:', extError);
      }

      const excludeIds = externalUserIds?.map(u => u.user_id) || [];

      // Buscar user_ids vinculados à organização atual
      if (!currentOrganization) return;
      const { data: orgUsers, error: orgError } = await supabase
        .from('user_organizations')
        .select('user_id')
        .eq('organization_id', currentOrganization.id);

      if (orgError) {
        console.error('Error fetching org users:', orgError);
        return;
      }

      const orgUserIds = orgUsers?.map(u => u.user_id) || [];
      if (orgUserIds.length === 0) {
        setUsers([]);
        return;
      }

      const { data, error } = await supabase
        .from('profiles')
        .select('*')
        .in('user_id', orgUserIds)
        .order('created_at', { ascending: false });

      if (error) {
        console.error('Error fetching users:', error);
        return;
      }

      // Filtrar usuários externos da lista
      const internalUsers = (data as UserProfile[]).filter(
        user => !excludeIds.includes(user.user_id)
      );

      setUsers(internalUsers);
    } catch (error) {
      console.error('Error:', error);
    }
  };

  const callCreateUser = async (linkExisting: boolean) => {
    const { data: sessionData } = await supabase.auth.getSession();
    const accessToken = sessionData.session?.access_token;
    const supabaseUrl = import.meta.env.VITE_SUPABASE_URL as string;
    const anonKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string;

    const { data: currentOrg } = await supabase
      .from('user_organizations')
      .select('organization_id')
      .eq('user_id', sessionData.session?.user?.id ?? '')
      .eq('is_default', true)
      .single();

    const res = await fetch(`${supabaseUrl}/functions/v1/create-user`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        apikey: anonKey,
        Authorization: `Bearer ${accessToken ?? anonKey}`,
      },
      body: JSON.stringify({
        email: newUser.email,
        password: newUser.password,
        name: newUser.name,
        organizationId: currentOrg?.organization_id,
        orgRole: newUser.role === 'admin' ? 'admin' : 'user',
        linkExisting,
      }),
    });

    const body = await res.json().catch(() => ({} as any));
    return { status: res.status, body };
  };

  const finalizeUserCreation = async (userId?: string) => {
    if (newUser.role === 'admin' && userId) {
      await supabase.from('profiles').update({ role: 'admin' }).eq('user_id', userId);
    }
    setIsCreateUserOpen(false);
    setNewUser({ email: '', password: '', name: '', role: 'user' });
    setTimeout(() => fetchUsers(), 800);
  };

  const handleCreateUser = async () => {
    if (!newUser.email || !newUser.password || !newUser.name) {
      toast.error('Preencha todos os campos obrigatórios');
      return;
    }
    if (newUser.password.length < 6) {
      toast.error('A senha deve ter pelo menos 6 caracteres');
      return;
    }

    setIsSubmittingUser(true);
    try {
      const { status, body } = await callCreateUser(false);

      if (status === 409 && body?.code === 'email_exists') {
        setLinkExistingDialog({ open: true, existingUserId: body.existing_user_id });
        return;
      }

      if (status >= 400) {
        toast.error('Erro ao criar usuário: ' + (body?.error || `HTTP ${status}`));
        return;
      }

      toast.success('Usuário criado com sucesso!');
      await finalizeUserCreation(body?.user?.id);
    } catch (error: any) {
      console.error('Error creating user:', error);
      toast.error('Erro ao criar usuário: ' + (error?.message || 'erro desconhecido'));
    } finally {
      setIsSubmittingUser(false);
    }
  };

  const handleLinkExisting = async () => {
    setIsSubmittingUser(true);
    try {
      const { status, body } = await callCreateUser(true);
      if (status >= 400) {
        toast.error('Erro ao vincular usuário: ' + (body?.error || `HTTP ${status}`));
        return;
      }
      toast.success('Usuário existente vinculado à cooperativa com sucesso!');
      setLinkExistingDialog({ open: false });
      await finalizeUserCreation(linkExistingDialog.existingUserId || body?.user?.id);
    } catch (error: any) {
      console.error('Error linking user:', error);
      toast.error('Erro ao vincular usuário: ' + (error?.message || 'erro desconhecido'));
    } finally {
      setIsSubmittingUser(false);
    }
  };


  const handleChangePassword = async () => {
    if (!passwordData.newPassword || !passwordData.confirmPassword) {
      toast.error('Preencha todos os campos');
      return;
    }
    if (passwordData.newPassword.length < 6) {
      toast.error('A senha deve ter no mínimo 6 caracteres');
      return;
    }
    if (passwordData.newPassword !== passwordData.confirmPassword) {
      toast.error('As senhas não coincidem');
      return;
    }

    setIsChangingPassword(true);
    try {
      const { error } = await supabase.auth.updateUser({
        password: passwordData.newPassword
      });

      if (error) {
        toast.error('Erro ao alterar senha: ' + error.message);
        return;
      }

      toast.success('Senha alterada com sucesso!');
      setPasswordData({ newPassword: '', confirmPassword: '' });
    } catch (error) {
      console.error('Error changing password:', error);
      toast.error('Erro ao alterar senha');
    } finally {
      setIsChangingPassword(false);
    }
  };

  const handleUpdateUser = async () => {
    if (!editingUser) return;

    try {
      const { error } = await supabase
        .from('profiles')
        .update({
          name: editingUser.name,
          role: editingUser.role,
          is_active: editingUser.is_active,
          // Administrador sempre usa o código; o banco exige mesmo se isto vier desligado
          two_factor_enabled: editingUser.role === 'admin' || !!editingUser.two_factor_enabled
        } as any)
        .eq('id', editingUser.id);

      if (error) {
        toast.error('Erro ao atualizar usuário: ' + error.message);
        return;
      }

      // Mantém o papel do vínculo com a organização igual ao do perfil (usado nas permissões fiscais)
      const authUserId = (editingUser as any).user_id;
      if (authUserId && currentOrganization?.id) {
        await supabase
          .from('user_organizations')
          .update({ role: editingUser.role === 'admin' ? 'admin' : 'user' })
          .eq('user_id', authUserId)
          .eq('organization_id', currentOrganization.id)
          .in('role', ['admin', 'user']);
      }

      toast.success('Usuário atualizado com sucesso!');
      setEditingUser(null);
      fetchUsers();
    } catch (error) {
      console.error('Error updating user:', error);
      toast.error('Erro ao atualizar usuário');
    }
  };

  const handleDeleteUser = async (userId: string) => {
    if (!confirm('Tem certeza que deseja excluir este usuário?')) return;

    try {
      const { error } = await supabase
        .from('profiles')
        .delete()
        .eq('id', userId);

      if (error) {
        toast.error('Erro ao excluir usuário: ' + error.message);
        return;
      }

      toast.success('Usuário excluído com sucesso!');
      fetchUsers();
    } catch (error) {
      console.error('Error deleting user:', error);
      toast.error('Erro ao excluir usuário');
    }
  };

  const handleResetUserPassword = async () => {
    if (!resetPasswordUser) return;
    if (!resetPasswordData.newPassword || !resetPasswordData.confirmPassword) {
      toast.error('Preencha todos os campos');
      return;
    }
    if (resetPasswordData.newPassword.length < 6) {
      toast.error('A senha deve ter no mínimo 6 caracteres');
      return;
    }
    if (resetPasswordData.newPassword !== resetPasswordData.confirmPassword) {
      toast.error('As senhas não coincidem');
      return;
    }

    setIsResettingPassword(true);
    try {
      const { data, error } = await supabase.functions.invoke('update-password', {
        body: {
          userId: resetPasswordUser.user_id,
          newPassword: resetPasswordData.newPassword
        }
      });

      if (error) {
        const msg = data?.error || error.message;
        toast.error('Erro ao alterar senha: ' + msg);
        return;
      }

      if (data?.error) {
        toast.error('Erro ao alterar senha: ' + data.error);
        return;
      }

      toast.success(`Senha de ${resetPasswordUser.name} alterada com sucesso!`);
      setResetPasswordUser(null);
      setResetPasswordData({ newPassword: '', confirmPassword: '' });
    } catch (error) {
      console.error('Error resetting password:', error);
      toast.error('Erro ao alterar senha');
    } finally {
      setIsResettingPassword(false);
    }
  };

  const handleLogout = async () => {
    try {
      await signOut();
      toast.success('Logout realizado com sucesso!');
    } catch (error) {
      toast.error('Erro ao fazer logout');
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="text-center">
          <div className="animate-spin rounded-full h-32 w-32 border-b-2 border-primary"></div>
          <p className="mt-4 text-muted-foreground">Carregando configurações...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header com título e botão logout */}
      <div className="flex items-center justify-between">
        <div className="flex items-center space-x-2">
          <SettingsIcon className="h-6 w-6" />
          <h1 className="text-2xl font-bold">Configurações</h1>
        </div>
        <Button onClick={handleLogout} variant="destructive" className="flex items-center space-x-2">
          <LogOut className="h-4 w-4" />
          <span>Sair do Sistema</span>
        </Button>
      </div>

      <Tabs value={mainTab} onValueChange={(v) => setSearchParams({ tab: v }, { replace: true })} className="w-full space-y-4">
        <TabsList>
          <TabsTrigger value="conta">Minha conta</TabsTrigger>
          {isAdmin() && <TabsTrigger value="usuarios">Usuários</TabsTrigger>}
          {isAdmin() && <TabsTrigger value="carteirinhas">Carteirinhas</TabsTrigger>}
          {isAdmin() && <TabsTrigger value="automacao">Automação</TabsTrigger>}
          {isAdmin() && <TabsTrigger value="plano">Plano e uso</TabsTrigger>}
          <TabsTrigger value="treinamentos">Treinamentos</TabsTrigger>
        </TabsList>
        <TabsContent value="conta" className="space-y-6">
      {/* Perfil do usuário atual */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center space-x-2">
            <User className="h-5 w-5" />
            <span>Meu Perfil</span>
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <Label className="text-sm font-medium">Nome</Label>
              <p className="text-sm text-muted-foreground mt-1">{profile?.name}</p>
            </div>
            <div>
              <Label className="text-sm font-medium">Email</Label>
              <p className="text-sm text-muted-foreground mt-1">{profile?.email}</p>
            </div>
            <div>
              <Label className="text-sm font-medium">Perfil</Label>
              <div className="flex items-center space-x-2 mt-1">
                <span className="text-sm text-muted-foreground">
                  {profile?.role === 'admin' ? 'Administrador' : 'Usuário'}
                </span>
                {profile?.role === 'admin' && (
                  <span className="bg-blue-100 text-blue-800 px-2 py-1 rounded text-xs">
                    Admin
                  </span>
                )}
              </div>
            </div>
            <div>
              <Label className="text-sm font-medium">Status</Label>
              <p className="text-sm text-muted-foreground mt-1">
                <span className={profile?.is_active ? 'text-green-600' : 'text-red-600'}>
                  {profile?.is_active ? 'Ativo' : 'Inativo'}
                </span>
              </p>
            </div>
          </div>
        </CardContent>
      </Card>

      <DoisFatoresCard ligado={!!profile?.two_factor_enabled} onChange={refetch} />

      {/* Alterar Senha */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center space-x-2">
            <KeyRound className="h-5 w-5" />
            <span>Alterar Senha</span>
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <Label htmlFor="new-password">Nova Senha</Label>
              <Input
                id="new-password"
                type="password"
                value={passwordData.newPassword}
                onChange={(e) => setPasswordData(prev => ({ ...prev, newPassword: e.target.value }))}
                placeholder="Mínimo 6 caracteres"
              />
            </div>
            <div>
              <Label htmlFor="confirm-password">Confirmar Nova Senha</Label>
              <Input
                id="confirm-password"
                type="password"
                value={passwordData.confirmPassword}
                onChange={(e) => setPasswordData(prev => ({ ...prev, confirmPassword: e.target.value }))}
                placeholder="Repita a nova senha"
              />
            </div>
          </div>
          <div className="flex justify-end">
            <Button onClick={handleChangePassword} disabled={isChangingPassword}>
              {isChangingPassword ? 'Alterando...' : 'Alterar Senha'}
            </Button>
          </div>
        </CardContent>
      </Card>

        </TabsContent>
      {/* Gerenciamento de usuários - apenas para admins */}
      {isAdmin() && (
        <TabsContent value="usuarios">
        <Tabs defaultValue="internal" className="w-full">
          <TabsList>
            <TabsTrigger value="internal">Internos</TabsTrigger>
            <TabsTrigger value="external">Externos</TabsTrigger>
          </TabsList>
          
          <TabsContent value="internal">
            <Card>
              <CardHeader>
                <div className="flex items-center justify-between">
                  <CardTitle className="flex items-center space-x-2">
                    <Users className="h-5 w-5" />
                    <span>Gerenciar Usuários Internos</span>
                  </CardTitle>
                  <Dialog open={isCreateUserOpen} onOpenChange={setIsCreateUserOpen}>
                    <DialogTrigger asChild>
                      <Button className="flex items-center space-x-2">
                        <Plus className="h-4 w-4" />
                        <span>Novo Usuário</span>
                      </Button>
                    </DialogTrigger>
                    <DialogContent className="sm:max-w-md">
                      <DialogHeader>
                        <DialogTitle>Criar Novo Usuário</DialogTitle>
                      </DialogHeader>
                      <div className="space-y-4">
                        <div>
                          <Label htmlFor="name">Nome Completo</Label>
                          <Input
                            id="name"
                            value={newUser.name}
                            onChange={(e) => setNewUser(prev => ({ ...prev, name: e.target.value }))}
                            placeholder="Nome completo do usuário"
                          />
                        </div>
                        <div>
                          <Label htmlFor="email">Email</Label>
                          <Input
                            id="email"
                            type="email"
                            value={newUser.email}
                            onChange={(e) => setNewUser(prev => ({ ...prev, email: e.target.value }))}
                            placeholder="email@exemplo.com"
                          />
                        </div>
                        <div>
                          <Label htmlFor="password">Senha Temporária</Label>
                          <Input
                            id="password"
                            type="password"
                            value={newUser.password}
                            onChange={(e) => setNewUser(prev => ({ ...prev, password: e.target.value }))}
                            placeholder="Mínimo 6 caracteres"
                          />
                        </div>
                        <div>
                          <Label>Tipo de Usuário</Label>
                          <Select value={newUser.role} onValueChange={(value: 'admin' | 'user') => setNewUser(prev => ({ ...prev, role: value }))}>
                            <SelectTrigger>
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="user">Usuário Padrão</SelectItem>
                              <SelectItem value="admin">Administrador</SelectItem>
                            </SelectContent>
                          </Select>
                        </div>
                        <div className="flex justify-end space-x-2 pt-4">
                          <Button variant="outline" onClick={() => setIsCreateUserOpen(false)}>
                            Cancelar
                          </Button>
                          <Button onClick={handleCreateUser}>
                            Criar Usuário
                          </Button>
                        </div>
                      </div>
                    </DialogContent>
                  </Dialog>
                </div>
              </CardHeader>
              <CardContent>
                <div className="rounded-md border">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Nome</TableHead>
                        <TableHead>Email</TableHead>
                        <TableHead>Perfil</TableHead>
                        <TableHead>Status</TableHead>
                        <TableHead className="text-right">Ações</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {users.length === 0 ? (
                        <TableRow>
                          <TableCell colSpan={5} className="text-center py-6">
                            <div className="text-muted-foreground">
                              <Users className="h-8 w-8 mx-auto mb-2 opacity-50" />
                              <p>Nenhum usuário encontrado</p>
                            </div>
                          </TableCell>
                        </TableRow>
                      ) : (
                        users.map((user) => (
                          <TableRow key={user.id}>
                            <TableCell className="font-medium">{user.name}</TableCell>
                            <TableCell>{user.email}</TableCell>
                            <TableCell>
                              <span className={`inline-flex items-center px-2 py-1 rounded-full text-xs font-medium ${
                                user.role === 'admin' 
                                  ? 'bg-blue-100 text-blue-800' 
                                  : 'bg-gray-100 text-gray-800'
                              }`}>
                                {user.role === 'admin' ? 'Admin' : 'Usuário'}
                              </span>
                            </TableCell>
                            <TableCell>
                              <span className={`inline-flex items-center px-2 py-1 rounded-full text-xs font-medium ${
                                user.is_active 
                                  ? 'bg-green-100 text-green-800' 
                                  : 'bg-red-100 text-red-800'
                              }`}>
                                {user.is_active ? 'Ativo' : 'Inativo'}
                              </span>
                            </TableCell>
                            <TableCell className="text-right">
                              <div className="flex justify-end space-x-2">
                                <Button
                                  size="sm"
                                  variant="outline"
                                  onClick={() => {
                                    setPermissionsUser(user);
                                    setIsPermissionsModalOpen(true);
                                  }}
                                  title="Gerenciar Permissões"
                                >
                                  <Shield className="h-4 w-4" />
                                </Button>
                                <Button
                                  size="sm"
                                  variant="outline"
                                  onClick={() => {
                                    setResetPasswordUser(user);
                                    setResetPasswordData({ newPassword: '', confirmPassword: '' });
                                  }}
                                  title="Alterar Senha"
                                >
                                  <Key className="h-4 w-4" />
                                </Button>
                                <Button
                                  size="sm"
                                  variant="outline"
                                  onClick={() => setEditingUser(user)}
                                  title="Editar Usuário"
                                >
                                  <Pencil className="h-4 w-4" />
                                </Button>
                                {user.id !== profile?.id && (
                                  <Button
                                    size="sm"
                                    variant="destructive"
                                    onClick={() => handleDeleteUser(user.id)}
                                    title="Excluir Usuário"
                                  >
                                    <Trash2 className="h-4 w-4" />
                                  </Button>
                                )}
                              </div>
                            </TableCell>
                          </TableRow>
                        ))
                      )}
                    </TableBody>
                  </Table>
                </div>
              </CardContent>
            </Card>
          </TabsContent>
          
          <TabsContent value="external">
            <ExternalUsersTab />
          </TabsContent>

        </Tabs>
        </TabsContent>
      )}
      {isAdmin() && (
        <TabsContent value="carteirinhas">
          <IdCardSettingsTab />
        </TabsContent>
      )}
      {isAdmin() && (
        <TabsContent value="automacao">
          <AutomacaoPanel />
        </TabsContent>
      )}
      {isAdmin() && (
        <TabsContent value="plano">
          <ApiUsageTab />
        </TabsContent>
      )}
      <TabsContent value="treinamentos">
        <TrainingVideosTab />
      </TabsContent>
      </Tabs>

      {/* Modal de edição de usuário */}
      <Dialog open={!!editingUser} onOpenChange={() => setEditingUser(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Editar Usuário</DialogTitle>
          </DialogHeader>
          {editingUser && (
            <div className="space-y-4">
              <div>
                <Label htmlFor="edit-name">Nome</Label>
                <Input
                  id="edit-name"
                  value={editingUser.name}
                  onChange={(e) => setEditingUser(prev => prev ? { ...prev, name: e.target.value } : null)}
                />
              </div>
              <div>
                <Label>Tipo de Usuário</Label>
                <Select value={editingUser.role} onValueChange={(value: 'admin' | 'user') => setEditingUser(prev => prev ? { ...prev, role: value } : null)}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="user">Usuário Padrão</SelectItem>
                    <SelectItem value="admin">Administrador</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="flex items-center space-x-2">
                <Switch
                  checked={editingUser.is_active}
                  onCheckedChange={(checked) => setEditingUser(prev => prev ? { ...prev, is_active: checked } : null)}
                />
                <Label>Usuário ativo</Label>
              </div>
              <div className="flex items-center space-x-2">
                <Switch
                  id="edit-2fa"
                  checked={editingUser.role === 'admin' || !!editingUser.two_factor_enabled}
                  disabled={editingUser.role === 'admin'}
                  onCheckedChange={(checked) => setEditingUser(prev => prev ? { ...prev, two_factor_enabled: checked } : null)}
                />
                <Label htmlFor="edit-2fa">Pedir código por e-mail ao entrar{editingUser.role === 'admin' && ' (obrigatório para administrador)'}</Label>
              </div>
              <div className="flex justify-end space-x-2 pt-4">
                <Button variant="outline" onClick={() => setEditingUser(null)}>
                  Cancelar
                </Button>
                <Button onClick={handleUpdateUser}>
                  Salvar Alterações
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Modal de alteração de senha de outro usuário */}
      <Dialog open={!!resetPasswordUser} onOpenChange={() => setResetPasswordUser(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Alterar Senha - {resetPasswordUser?.name}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div>
              <Label htmlFor="reset-new-password">Nova Senha</Label>
              <Input
                id="reset-new-password"
                type="password"
                value={resetPasswordData.newPassword}
                onChange={(e) => setResetPasswordData(prev => ({ ...prev, newPassword: e.target.value }))}
                placeholder="Mínimo 6 caracteres"
              />
            </div>
            <div>
              <Label htmlFor="reset-confirm-password">Confirmar Nova Senha</Label>
              <Input
                id="reset-confirm-password"
                type="password"
                value={resetPasswordData.confirmPassword}
                onChange={(e) => setResetPasswordData(prev => ({ ...prev, confirmPassword: e.target.value }))}
                placeholder="Repita a nova senha"
              />
            </div>
            <div className="flex justify-end space-x-2 pt-4">
              <Button variant="outline" onClick={() => setResetPasswordUser(null)}>
                Cancelar
              </Button>
              <Button onClick={handleResetUserPassword} disabled={isResettingPassword}>
                {isResettingPassword ? 'Alterando...' : 'Alterar Senha'}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      <UserPermissionsModal
        isOpen={isPermissionsModalOpen}
        onClose={() => {
          setIsPermissionsModalOpen(false);
          setPermissionsUser(null);
        }}
        user={permissionsUser}
      />
      <AlertDialog open={linkExistingDialog.open} onOpenChange={(open) => setLinkExistingDialog({ open, existingUserId: linkExistingDialog.existingUserId })}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>E-mail já cadastrado</AlertDialogTitle>
            <AlertDialogDescription>
              Este e-mail já existe no sistema. Deseja vincular o usuário existente a <strong>{currentOrganization?.name}</strong> com o papel selecionado? A senha atual dele será mantida.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isSubmittingUser}>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={handleLinkExisting} disabled={isSubmittingUser}>
              {isSubmittingUser ? 'Vinculando...' : 'Vincular usuário'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
};

export default Settings;