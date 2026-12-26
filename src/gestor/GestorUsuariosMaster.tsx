import React, { useEffect, useState } from 'react';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Plus, Users, Copy, Search, KeyRound, MoreHorizontal, RotateCcw, Power, Trash2 } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';

interface Master {
  user_id: string;
  organization_id: string;
  role: string;
  created_at: string;
  profile: { name: string; email: string; is_active: boolean } | null;
  organization: { name: string } | null;
}

interface Org { id: string; name: string; is_active: boolean | null }

const GestorUsuariosMaster = () => {
  const [list, setList] = useState<Master[]>([]);
  const [orgs, setOrgs] = useState<Org[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ name: '', email: '', organizationId: '' });
  const [submitting, setSubmitting] = useState(false);
  const [credentials, setCredentials] = useState<{ email: string; password: string } | null>(null);
  const [removeTarget, setRemoveTarget] = useState<Master | null>(null);
  const [busyKey, setBusyKey] = useState<string | null>(null);

  const callManage = async (payload: Record<string, unknown>) => {
    const { data, error } = await supabase.functions.invoke('manage-master-user', { body: payload });
    if (error || (data as any)?.error) {
      throw new Error((data as any)?.error || error?.message || 'Erro');
    }
    return data as any;
  };

  const handleResetPassword = async (m: Master) => {
    const key = `${m.user_id}-reset`;
    setBusyKey(key);
    try {
      const data = await callManage({ action: 'reset_password', userId: m.user_id });
      setCredentials({ email: m.profile?.email || '', password: data.temporary_password });
    } catch (e: any) {
      toast.error(e.message);
    } finally {
      setBusyKey(null);
    }
  };

  const handleToggleActive = async (m: Master) => {
    const key = `${m.user_id}-toggle`;
    setBusyKey(key);
    try {
      await callManage({ action: 'set_active', userId: m.user_id, isActive: !m.profile?.is_active });
      toast.success(m.profile?.is_active ? 'Usuário desativado' : 'Usuário ativado');
      fetchAll();
    } catch (e: any) {
      toast.error(e.message);
    } finally {
      setBusyKey(null);
    }
  };

  const handleConfirmRemove = async () => {
    if (!removeTarget) return;
    const key = `${removeTarget.user_id}-remove`;
    setBusyKey(key);
    try {
      await callManage({ action: 'remove', userId: removeTarget.user_id, organizationId: removeTarget.organization_id });
      toast.success('Acesso master removido');
      setRemoveTarget(null);
      fetchAll();
    } catch (e: any) {
      toast.error(e.message);
    } finally {
      setBusyKey(null);
    }
  };

  const fetchAll = async () => {
    setLoading(true);
    const [{ data: links, error: linksError }, { data: organizations }] = await Promise.all([
      supabase.rpc('get_master_users_for_system_manager' as any),
      supabase.from('organizations').select('id, name, is_active').order('name'),
    ]);
    if (linksError) {
      toast.error(linksError.message);
    }
    const mapped: Master[] = ((links as any[]) || []).map((r) => ({
      user_id: r.user_id,
      organization_id: r.organization_id,
      role: r.role,
      created_at: r.created_at,
      profile: { name: r.profile_name, email: r.profile_email, is_active: r.profile_is_active },
      organization: { name: r.organization_name },
    }));
    setList(mapped);
    setOrgs((organizations as any) || []);
    setLoading(false);
  };

  useEffect(() => { fetchAll(); }, []);

  const handleCreate = async () => {
    if (!form.name || !form.email || !form.organizationId) {
      toast.error('Preencha todos os campos');
      return;
    }
    setSubmitting(true);
    const { data, error } = await supabase.functions.invoke('create-master-user', { body: form });
    setSubmitting(false);
    if (error || (data as any)?.error) {
      toast.error((data as any)?.error || error?.message || 'Erro ao criar usuário');
      return;
    }
    setCredentials({ email: form.email, password: (data as any).temporary_password });
    setOpen(false);
    setForm({ name: '', email: '', organizationId: '' });
    fetchAll();
  };

  const copyPassword = () => {
    if (!credentials) return;
    navigator.clipboard.writeText(`E-mail: ${credentials.email}\nSenha: ${credentials.password}`);
    toast.success('Credenciais copiadas');
  };

  const filtered = list.filter((m) => {
    const t = `${m.profile?.name || ''} ${m.profile?.email || ''} ${m.organization?.name || ''}`.toLowerCase();
    return t.includes(search.toLowerCase());
  });

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold flex items-center gap-2"><Users className="h-6 w-6" /> Usuários Master</h1>
          <p className="text-sm text-muted-foreground">Credenciais iniciais para o usuário Master de cada cooperativa.</p>
        </div>
        <Button onClick={() => setOpen(true)}><Plus className="h-4 w-4 mr-2" />Novo Usuário Master</Button>
      </div>

      <Card>
        <CardHeader>
          <div className="flex items-center gap-2">
            <Search className="h-4 w-4 text-muted-foreground" />
            <Input placeholder="Buscar por nome, e-mail ou cooperativa" value={search} onChange={(e) => setSearch(e.target.value)} className="max-w-sm" />
          </div>
        </CardHeader>
        <CardContent>
          {loading ? <div className="text-center py-8 text-muted-foreground">Carregando...</div> : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Nome</TableHead>
                  <TableHead>E-mail</TableHead>
                  <TableHead>Cooperativa</TableHead>
                  <TableHead>Papel</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Criado em</TableHead>
                  <TableHead className="text-right">Ações</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filtered.map((m) => (
                  <TableRow key={`${m.user_id}-${m.organization_id}`}>
                    <TableCell className="font-medium">{m.profile?.name || '-'}</TableCell>
                    <TableCell>{m.profile?.email || '-'}</TableCell>
                    <TableCell>{m.organization?.name || '-'}</TableCell>
                    <TableCell>
                      <Badge variant={m.role === 'owner' ? 'default' : 'secondary'}>
                        {m.role === 'owner' ? 'Proprietário' : 'Administrador'}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      <Badge variant={m.profile?.is_active ? 'default' : 'secondary'}>
                        {m.profile?.is_active ? 'Ativo' : 'Inativo'}
                      </Badge>
                    </TableCell>
                    <TableCell>{new Date(m.created_at).toLocaleDateString('pt-BR')}</TableCell>
                    <TableCell className="text-right">
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button variant="ghost" size="icon" disabled={!!busyKey && busyKey.startsWith(m.user_id)}>
                            <MoreHorizontal className="h-4 w-4" />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          <DropdownMenuItem onClick={() => handleResetPassword(m)}>
                            <RotateCcw className="h-4 w-4 mr-2" /> Resetar senha
                          </DropdownMenuItem>
                          <DropdownMenuItem onClick={() => handleToggleActive(m)}>
                            <Power className="h-4 w-4 mr-2" />
                            {m.profile?.is_active ? 'Desativar' : 'Ativar'}
                          </DropdownMenuItem>
                          <DropdownMenuSeparator />
                          <DropdownMenuItem className="text-destructive focus:text-destructive" onClick={() => setRemoveTarget(m)}>
                            <Trash2 className="h-4 w-4 mr-2" /> Remover acesso
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </TableCell>
                  </TableRow>
                ))}
                {filtered.length === 0 && (
                  <TableRow><TableCell colSpan={7} className="text-center py-8 text-muted-foreground">Nenhum usuário master encontrado</TableCell></TableRow>
                )}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Novo Usuário Master</DialogTitle>
            <DialogDescription>Será gerada uma senha inicial exibida apenas uma vez.</DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div><Label>Nome *</Label><Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></div>
            <div><Label>E-mail *</Label><Input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></div>
            <div>
              <Label>Cooperativa *</Label>
              <Select value={form.organizationId} onValueChange={(v) => setForm({ ...form, organizationId: v })}>
                <SelectTrigger><SelectValue placeholder="Selecione" /></SelectTrigger>
                <SelectContent>
                  {orgs.filter((o) => o.is_active).map((o) => <SelectItem key={o.id} value={o.id}>{o.name}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>Cancelar</Button>
            <Button onClick={handleCreate} disabled={submitting}>{submitting ? 'Criando...' : 'Criar e gerar senha'}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!credentials} onOpenChange={(o) => !o && setCredentials(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2"><KeyRound className="h-5 w-5" /> Credenciais geradas</DialogTitle>
            <DialogDescription>
              Copie e envie ao usuário agora. A senha não poderá ser visualizada novamente — gere uma nova caso necessário.
            </DialogDescription>
          </DialogHeader>
          {credentials && (
            <div className="space-y-3">
              <div><Label>E-mail</Label><Input readOnly value={credentials.email} /></div>
              <div><Label>Senha inicial</Label><Input readOnly value={credentials.password} className="font-mono" /></div>
              <Button onClick={copyPassword} className="w-full"><Copy className="h-4 w-4 mr-2" />Copiar credenciais</Button>
            </div>
          )}
          <DialogFooter>
            <Button onClick={() => setCredentials(null)}>Fechar</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog open={!!removeTarget} onOpenChange={(o) => !o && setRemoveTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Remover acesso master?</AlertDialogTitle>
            <AlertDialogDescription>
              O vínculo de <strong>{removeTarget?.profile?.name}</strong> com a cooperativa <strong>{removeTarget?.organization?.name}</strong> será removido. Se este for o único vínculo, a conta também será excluída. Esta ação não pode ser desfeita.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={handleConfirmRemove} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">
              Remover
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
};

export default GestorUsuariosMaster;
