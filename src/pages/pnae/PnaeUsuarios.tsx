import { invokePnae } from '@/lib/pnaeDb';
import React, { useEffect, useState } from 'react';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { supabase } from '@/integrations/supabase/client';
import { usePnaeAuth } from '@/contexts/PnaeAuthContext';
import { toast } from '@/hooks/use-toast';
import { Plus, Users, UserCheck, UserX } from 'lucide-react';


interface PontoEntrega {
  id: string;
  nome: string;
}

interface PontoUsuario {
  id: string;
  ponto_entrega_id: string;
  prefeitura_id: string;
  nome: string;
  email: string;
  tipo: string;
  is_active: boolean;
  created_at: string;
  ponto_nome?: string;
}

const tipoUsuarioLabels: Record<string, string> = {
  gestor: 'Gestor',
  orgao_recebedor: 'Órgão Recebedor',
};

const PnaeUsuarios = () => {
  const { pnaeUser } = usePnaeAuth();
  const [usuarios, setUsuarios] = useState<PontoUsuario[]>([]);
  const [pontos, setPontos] = useState<PontoEntrega[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({ nome: '', email: '', senha: '', tipo: 'orgao_recebedor', ponto_entrega_id: '' });
  const [editingUser, setEditingUser] = useState<PontoUsuario | null>(null);
  const [showEditPonto, setShowEditPonto] = useState(false);
  const [editPontoId, setEditPontoId] = useState('');

  const prefeituraId = pnaeUser?.prefeitura_id;

  const fetchData = async () => {
    if (!prefeituraId) return;
    setLoading(true);

    const [usuariosRes, pontosRes] = await Promise.all([
      invokePnae('pnae-execucao', {
        body: { action: 'list-usuarios', prefeitura_id: prefeituraId },
      }),
      invokePnae('pnae-execucao', {
        body: { action: 'list-pontos', prefeitura_id: prefeituraId },
      }),
    ]);

    const pontosData: PontoEntrega[] = (pontosRes.data || []).filter((p: any) => p.is_active);
    setPontos(pontosData);

    const pontoMap = Object.fromEntries(pontosData.map(p => [p.id, p.nome]));
    const usersData = (usuariosRes.data || []).map((u: any) => ({
      ...u,
      ponto_nome: pontoMap[u.ponto_entrega_id] || '—',
    }));
    setUsuarios(usersData);
    setLoading(false);
  };

  useEffect(() => { fetchData(); }, [prefeituraId]);

  const handleCreate = async () => {
    if (!form.nome || !form.email || !form.senha || !form.ponto_entrega_id) {
      toast({ title: 'Preencha todos os campos obrigatórios', variant: 'destructive' });
      return;
    }
    const { data, error } = await invokePnae('pnae-execucao', {
      body: {
        action: 'create-usuario',
        ponto_entrega_id: form.ponto_entrega_id,
        prefeitura_id: prefeituraId,
        nome: form.nome,
        email: form.email,
        senha: form.senha,
        tipo: form.tipo,
      },
    });
    if (error || data?.error) {
      toast({ title: data?.error || 'Erro ao criar usuário', variant: 'destructive' });
      return;
    }
    toast({ title: 'Usuário criado com sucesso' });
    setShowForm(false);
    setForm({ nome: '', email: '', senha: '', tipo: 'orgao_recebedor', ponto_entrega_id: '' });
    fetchData();
  };

  const toggleActive = async (u: PontoUsuario) => {
    await invokePnae('pnae-execucao', {
      body: { action: 'update-usuario', id: u.id, is_active: !u.is_active },
    });
    toast({ title: u.is_active ? 'Usuário desativado' : 'Usuário ativado' });
    fetchData();
  };

  const openEditPonto = (u: PontoUsuario) => {
    setEditingUser(u);
    setEditPontoId(u.ponto_entrega_id);
    setShowEditPonto(true);
  };

  const handleUpdatePonto = async () => {
    if (!editingUser || !editPontoId) return;
    await invokePnae('pnae-execucao', {
      body: { action: 'update-usuario', id: editingUser.id, ponto_entrega_id: editPontoId },
    });
    toast({ title: 'Ponto de entrega atualizado' });
    setShowEditPonto(false);
    setEditingUser(null);
    fetchData();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
          <div>
            <h1 className="text-2xl font-bold text-foreground">Usuários</h1>
            <p className="text-muted-foreground">Gerencie gestores e órgãos recebedores</p>
          </div>
          <Button onClick={() => { setForm({ nome: '', email: '', senha: '', tipo: 'orgao_recebedor', ponto_entrega_id: '' }); setShowForm(true); }}>
            <Plus className="h-4 w-4 mr-2" /> Novo Usuário
          </Button>
        </div>

        {loading ? (
          <div className="text-center py-12 text-muted-foreground">Carregando...</div>
        ) : usuarios.length === 0 ? (
          <Card>
            <CardContent className="py-12 text-center text-muted-foreground">
              <Users className="h-12 w-12 mx-auto mb-4 opacity-50" />
              <p>Nenhum usuário cadastrado</p>
              <Button className="mt-4" onClick={() => setShowForm(true)}>
                <Plus className="h-4 w-4 mr-2" /> Cadastrar Primeiro Usuário
              </Button>
            </CardContent>
          </Card>
        ) : (
          <Card>
            <CardContent className="p-0">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Nome</TableHead>
                    <TableHead>Email</TableHead>
                    <TableHead>Tipo</TableHead>
                    <TableHead>Ponto de Entrega</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Ações</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {usuarios.map((u) => (
                    <TableRow key={u.id}>
                      <TableCell className="font-medium">{u.nome}</TableCell>
                      <TableCell>{u.email}</TableCell>
                      <TableCell>
                        <Badge variant={u.tipo === 'gestor' ? 'default' : 'outline'}>
                          {tipoUsuarioLabels[u.tipo] || u.tipo}
                        </Badge>
                      </TableCell>
                      <TableCell>{u.ponto_nome}</TableCell>
                      <TableCell>
                        <Badge variant={u.is_active ? 'default' : 'secondary'}>
                          {u.is_active ? 'Ativo' : 'Inativo'}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        <div className="flex gap-1">
                          <Button size="sm" variant="ghost" onClick={() => openEditPonto(u)} title="Alterar ponto">
                            ✏️
                          </Button>
                          <Button size="sm" variant="ghost" onClick={() => toggleActive(u)} title={u.is_active ? 'Desativar' : 'Ativar'}>
                            {u.is_active ? <UserX className="h-4 w-4 text-destructive" /> : <UserCheck className="h-4 w-4 text-green-600" />}
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        )}

        {/* Create User Modal */}
        <Dialog open={showForm} onOpenChange={setShowForm}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Novo Usuário</DialogTitle>
            </DialogHeader>
            <div className="space-y-4">
              <div><Label>Nome *</Label><Input value={form.nome} onChange={(e) => setForm({ ...form, nome: e.target.value })} /></div>
              <div><Label>Email *</Label><Input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></div>
              <div><Label>Senha *</Label><Input type="password" value={form.senha} onChange={(e) => setForm({ ...form, senha: e.target.value })} /></div>
              <div>
                <Label>Tipo de Usuário *</Label>
                <Select value={form.tipo} onValueChange={(v) => setForm({ ...form, tipo: v })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="gestor">Gestor</SelectItem>
                    <SelectItem value="orgao_recebedor">Órgão Recebedor</SelectItem>
                  </SelectContent>
                </Select>
                <p className="text-xs text-muted-foreground mt-1">
                  {form.tipo === 'gestor' ? 'Acesso ao painel completo da prefeitura' : 'Acesso apenas à interface de recebimento de entregas'}
                </p>
              </div>
              <div>
                <Label>Ponto de Entrega *</Label>
                <Select value={form.ponto_entrega_id} onValueChange={(v) => setForm({ ...form, ponto_entrega_id: v })}>
                  <SelectTrigger><SelectValue placeholder="Selecione o ponto" /></SelectTrigger>
                  <SelectContent>
                    {pontos.map((p) => (
                      <SelectItem key={p.id} value={p.id}>{p.nome}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setShowForm(false)}>Cancelar</Button>
              <Button onClick={handleCreate}>Criar</Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        {/* Edit Ponto Modal */}
        <Dialog open={showEditPonto} onOpenChange={setShowEditPonto}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Alterar Ponto de Entrega — {editingUser?.nome}</DialogTitle>
            </DialogHeader>
            <div className="space-y-4">
              <div>
                <Label>Ponto de Entrega</Label>
                <Select value={editPontoId} onValueChange={setEditPontoId}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {pontos.map((p) => (
                      <SelectItem key={p.id} value={p.id}>{p.nome}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setShowEditPonto(false)}>Cancelar</Button>
              <Button onClick={handleUpdatePonto}>Salvar</Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
    </div>
  );
};

export default PnaeUsuarios;
