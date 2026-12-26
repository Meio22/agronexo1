import { invokePnae } from '@/lib/pnaeDb';
import React, { useEffect, useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { supabase } from '@/integrations/supabase/client';
import { usePnaeAuth } from '@/contexts/PnaeAuthContext';
import { toast } from '@/hooks/use-toast';
import { Plus, Edit, Trash2, MapPin, School, Building, Package } from 'lucide-react';

interface PontoEntrega {
  id: string;
  prefeitura_id: string;
  nome: string;
  tipo: string;
  endereco: string;
  responsavel_nome: string;
  telefone: string;
  is_active: boolean;
}

const tipoLabels: Record<string, string> = {
  escola: 'Escola',
  creche: 'Creche',
  deposito: 'Depósito',
  outro: 'Outro',
};

const tipoIcons: Record<string, React.ReactNode> = {
  escola: <School className="h-4 w-4" />,
  creche: <Building className="h-4 w-4" />,
  deposito: <Package className="h-4 w-4" />,
  outro: <MapPin className="h-4 w-4" />,
};

const PnaePontosEntrega = () => {
  const { pnaeUser } = usePnaeAuth();
  const [pontos, setPontos] = useState<PontoEntrega[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [editingPonto, setEditingPonto] = useState<PontoEntrega | null>(null);
  const [form, setForm] = useState({ nome: '', tipo: 'escola', endereco: '', responsavel_nome: '', telefone: '' });

  const prefeituraId = pnaeUser?.prefeitura_id;

  const fetchPontos = async () => {
    if (!prefeituraId) return;
    setLoading(true);
    const { data } = await invokePnae('pnae-execucao', {
      body: { action: 'list-pontos', prefeitura_id: prefeituraId },
    });
    setPontos((data || []).filter((p: PontoEntrega) => p.is_active));
    setLoading(false);
  };

  useEffect(() => { fetchPontos(); }, [prefeituraId]);

  const handleSavePonto = async () => {
    if (!form.nome.trim()) {
      toast({ title: 'Nome é obrigatório', variant: 'destructive' });
      return;
    }
    if (editingPonto) {
      await invokePnae('pnae-execucao', {
        body: { action: 'update-ponto', id: editingPonto.id, ...form },
      });
      toast({ title: 'Ponto atualizado' });
    } else {
      await invokePnae('pnae-execucao', {
        body: { action: 'create-ponto', prefeitura_id: prefeituraId, ...form },
      });
      toast({ title: 'Ponto criado' });
    }
    setShowForm(false);
    setEditingPonto(null);
    setForm({ nome: '', tipo: 'escola', endereco: '', responsavel_nome: '', telefone: '' });
    fetchPontos();
  };

  const handleDeletePonto = async (id: string) => {
    if (!confirm('Desativar este ponto de entrega?')) return;
    await invokePnae('pnae-execucao', {
      body: { action: 'delete-ponto', id },
    });
    toast({ title: 'Ponto desativado' });
    fetchPontos();
  };

  const openEdit = (p: PontoEntrega) => {
    setEditingPonto(p);
    setForm({ nome: p.nome, tipo: p.tipo, endereco: p.endereco || '', responsavel_nome: p.responsavel_nome || '', telefone: p.telefone || '' });
    setShowForm(true);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-2xl font-bold text-foreground">Pontos de Entrega</h1>
          <p className="text-muted-foreground">Gerencie escolas, creches e depósitos de recebimento</p>
        </div>
        <Button onClick={() => { setEditingPonto(null); setForm({ nome: '', tipo: 'escola', endereco: '', responsavel_nome: '', telefone: '' }); setShowForm(true); }}>
          <Plus className="h-4 w-4 mr-2" /> Novo Ponto
        </Button>
      </div>

      {loading ? (
        <div className="text-center py-12 text-muted-foreground">Carregando...</div>
      ) : pontos.length === 0 ? (
        <Card>
          <CardContent className="py-12 text-center text-muted-foreground">
            <MapPin className="h-12 w-12 mx-auto mb-4 opacity-50" />
            <p>Nenhum ponto de entrega cadastrado</p>
            <Button className="mt-4" onClick={() => setShowForm(true)}>
              <Plus className="h-4 w-4 mr-2" /> Cadastrar Primeiro Ponto
            </Button>
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {pontos.map((p) => (
            <Card key={p.id} className="hover:shadow-md transition-shadow">
              <CardHeader className="pb-3">
                <div className="flex items-start justify-between">
                  <div className="flex items-center gap-2">
                    {tipoIcons[p.tipo] || tipoIcons.outro}
                    <CardTitle className="text-base">{p.nome}</CardTitle>
                  </div>
                  <Badge variant="secondary">{tipoLabels[p.tipo] || p.tipo}</Badge>
                </div>
              </CardHeader>
              <CardContent className="space-y-2">
                {p.endereco && <p className="text-sm text-muted-foreground">{p.endereco}</p>}
                {p.responsavel_nome && <p className="text-sm">Responsável: {p.responsavel_nome}</p>}
                {p.telefone && <p className="text-sm">Tel: {p.telefone}</p>}
                <div className="flex gap-2 pt-2">
                  <Button size="sm" variant="outline" onClick={() => openEdit(p)}>
                    <Edit className="h-3 w-3 mr-1" /> Editar
                  </Button>
                  <Button size="sm" variant="ghost" className="text-destructive" onClick={() => handleDeletePonto(p.id)}>
                    <Trash2 className="h-3 w-3" />
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {/* Form Modal */}
      <Dialog open={showForm} onOpenChange={setShowForm}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{editingPonto ? 'Editar Ponto' : 'Novo Ponto de Entrega'}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div><Label>Nome *</Label><Input value={form.nome} onChange={(e) => setForm({ ...form, nome: e.target.value })} placeholder="Ex: Escola Municipal ABC" /></div>
            <div>
              <Label>Tipo</Label>
              <Select value={form.tipo} onValueChange={(v) => setForm({ ...form, tipo: v })}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="escola">Escola</SelectItem>
                  <SelectItem value="creche">Creche</SelectItem>
                  <SelectItem value="deposito">Depósito</SelectItem>
                  <SelectItem value="outro">Outro</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div><Label>Endereço</Label><Input value={form.endereco} onChange={(e) => setForm({ ...form, endereco: e.target.value })} /></div>
            <div><Label>Responsável</Label><Input value={form.responsavel_nome} onChange={(e) => setForm({ ...form, responsavel_nome: e.target.value })} /></div>
            <div><Label>Telefone</Label><Input value={form.telefone} onChange={(e) => setForm({ ...form, telefone: e.target.value })} /></div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowForm(false)}>Cancelar</Button>
            <Button onClick={handleSavePonto}>{editingPonto ? 'Salvar' : 'Criar'}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default PnaePontosEntrega;
