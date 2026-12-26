import React, { useEffect, useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Plus, Pencil, Trash2, Copy, Users, ExternalLink } from 'lucide-react';
import { buildClientUrl, buildPublicClientUrl, APEX_DOMAIN } from '@/lib/appUrl';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';
import ExternalUserModal from '@/components/ExternalUserModal';
import ClientRequestsTab from '@/components/logistics/ClientRequestsTab';
import { useOrganization } from '@/contexts/OrganizationContext';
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

interface ExternalUserRow {
  id: string;
  user_id: string;
  contract_id: string;
  is_active: boolean;
  profiles: { name: string; email: string };
}

const MAX_USERS = 2;

export default function ContractClientAppTab({ contractId }: { contractId: string }) {
  const { currentOrganization } = useOrganization();
  const [users, setUsers] = useState<ExternalUserRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<ExternalUserRow | null>(null);
  const [deletingUserId, setDeletingUserId] = useState<string | null>(null);

  const slug = currentOrganization?.slug || '';
  const productionUrl = slug ? buildPublicClientUrl(slug) : '';
  const previewUrl = slug ? buildClientUrl(slug) : '';

  const fetchUsers = async () => {
    setLoading(true);
    const { data, error } = await supabase
      .from('external_users')
      .select('id, user_id, contract_id, is_active')
      .eq('contract_id', contractId)
      .order('created_at', { ascending: false });

    if (error) {
      toast.error('Erro ao carregar acessos do cliente');
      setLoading(false);
      return;
    }

    const enriched = await Promise.all(
      (data || []).map(async (u) => {
        const { data: profile } = await supabase
          .from('profiles')
          .select('name, email')
          .eq('user_id', u.user_id)
          .maybeSingle();
        return { ...u, profiles: profile || { name: '', email: '' } } as ExternalUserRow;
      }),
    );
    setUsers(enriched);
    setLoading(false);
  };

  useEffect(() => {
    if (contractId) fetchUsers();
  }, [contractId]);

  const activeCount = users.filter((u) => u.is_active).length;
  const limitReached = activeCount >= MAX_USERS;

  const handleDelete = async () => {
    if (!deletingUserId) return;
    const user = users.find((u) => u.id === deletingUserId);
    const { error } = await supabase.from('external_users').delete().eq('id', deletingUserId);
    if (error) {
      toast.error('Erro ao remover acesso');
    } else {
      if (user) {
        await supabase.from('user_roles').delete().eq('user_id', user.user_id).eq('role', 'external');
      }
      toast.success('Acesso removido');
      fetchUsers();
    }
    setDeletingUserId(null);
  };

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Users className="h-5 w-5" />
              <CardTitle>Acessos do cliente</CardTitle>
              <Badge variant="secondary">{activeCount} de {MAX_USERS} acessos</Badge>
            </div>
            <Button
              onClick={() => { setEditingUser(null); setIsModalOpen(true); }}
              disabled={limitReached}
              title={limitReached ? 'Limite de 2 acessos ativos por contrato atingido' : undefined}
            >
              <Plus className="h-4 w-4 mr-2" />
              Novo acesso
            </Button>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          {limitReached && (
            <p className="text-sm text-muted-foreground">
              Limite de 2 acessos ativos por contrato atingido. Desative ou remova um acesso para criar outro.
            </p>
          )}

          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Nome</TableHead>
                <TableHead>Email</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="w-[110px]">Ações</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {users.map((u) => (
                <TableRow key={u.id}>
                  <TableCell>{u.profiles?.name}</TableCell>
                  <TableCell>{u.profiles?.email}</TableCell>
                  <TableCell>
                    <Badge variant={u.is_active ? 'default' : 'secondary'}>
                      {u.is_active ? 'Ativo' : 'Inativo'}
                    </Badge>
                  </TableCell>
                  <TableCell>
                    <div className="flex gap-1">
                      <Button variant="ghost" size="sm" onClick={() => { setEditingUser(u); setIsModalOpen(true); }}>
                        <Pencil className="h-4 w-4" />
                      </Button>
                      <Button variant="ghost" size="sm" onClick={() => setDeletingUserId(u.id)}>
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              ))}
              {!loading && users.length === 0 && (
                <TableRow>
                  <TableCell colSpan={4} className="text-center text-muted-foreground">
                    Nenhum acesso criado para este contrato
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>

          {!slug ? (
            <p className="text-sm text-muted-foreground">
              Defina o <strong>slug</strong> da cooperativa em Configurações para gerar o link do Portal do Cliente.
            </p>
          ) : (
            <div className="space-y-4">
              <div className="space-y-2">
                <p className="text-sm font-medium">Link oficial do Portal do Cliente</p>
                <div className="flex gap-2">
                  <Input readOnly value={productionUrl} />
                  <Button
                    variant="outline"
                    size="icon"
                    onClick={() => { navigator.clipboard.writeText(productionUrl); toast.success('Link copiado'); }}
                  >
                    <Copy className="h-4 w-4" />
                  </Button>
                  <Button variant="outline" size="icon" asChild>
                    <a href={productionUrl} target="_blank" rel="noreferrer">
                      <ExternalLink className="h-4 w-4" />
                    </a>
                  </Button>
                </div>
                <p className="text-xs text-muted-foreground">
                  Mesmo padrão do App do Cooperado: {APEX_DOMAIN}/{slug}/cliente
                </p>
              </div>

              <div className="space-y-2">
                <p className="text-sm font-medium">Link de teste (ambiente atual)</p>
                <div className="flex gap-2">
                  <Input readOnly value={previewUrl} />
                  <Button
                    variant="outline"
                    size="icon"
                    onClick={() => { navigator.clipboard.writeText(previewUrl); toast.success('Link copiado'); }}
                  >
                    <Copy className="h-4 w-4" />
                  </Button>
                  <Button variant="outline" size="icon" asChild>
                    <a href={previewUrl} target="_blank" rel="noreferrer">
                      <ExternalLink className="h-4 w-4" />
                    </a>
                  </Button>
                </div>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      <div>
        <h3 className="text-lg font-semibold mb-3">Pedidos deste contrato</h3>
        <ClientRequestsTab contractId={contractId} />
      </div>

      <ExternalUserModal
        isOpen={isModalOpen}
        onClose={() => { setIsModalOpen(false); setEditingUser(null); }}
        editingUser={editingUser as any}
        onSuccess={fetchUsers}
        lockedContractId={contractId}
      />

      <AlertDialog open={!!deletingUserId} onOpenChange={() => setDeletingUserId(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Confirmar exclusão</AlertDialogTitle>
            <AlertDialogDescription>
              Tem certeza que deseja remover este acesso do cliente? Esta ação não pode ser desfeita.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={handleDelete}>Excluir</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
