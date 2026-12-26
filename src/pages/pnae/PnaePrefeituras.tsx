import { invokePnae } from '@/lib/pnaeDb';
import React, { useEffect, useState } from 'react';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Badge } from '@/components/ui/badge';
import { Checkbox } from '@/components/ui/checkbox';
import { supabase } from '@/integrations/supabase/client';
import { toast } from '@/hooks/use-toast';
import { Plus, Search, Building2, Link2 } from 'lucide-react';

interface Prefeitura {
  id: string;
  nome: string;
  cnpj: string;
  cidade: string | null;
  estado: string | null;
  responsavel: string | null;
  email: string | null;
  telefone: string | null;
  status: string;
  created_at: string;
}

interface CooperativaOption {
  id: string;
  nome: string;
  cidade: string | null;
  estado: string | null;
  status_homologacao: string;
}

const PnaePrefeituras = () => {
  const [prefeituras, setPrefeituras] = useState<Prefeitura[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    nome: '', cnpj: '', cidade: '', estado: '', responsavel: '', email: '', telefone: '', senha: '',
  });

  // Vinculos modal state
  const [vinculosOpen, setVinculosOpen] = useState(false);
  const [vinculosPrefeitura, setVinculosPrefeitura] = useState<Prefeitura | null>(null);
  const [allCooperativas, setAllCooperativas] = useState<CooperativaOption[]>([]);
  const [selectedCoopIds, setSelectedCoopIds] = useState<Set<string>>(new Set());
  const [vinculosLoading, setVinculosLoading] = useState(false);
  const [vinculosSaving, setVinculosSaving] = useState(false);

  const fetchPrefeituras = async () => {
    setLoading(true);
    const { data, error } = await invokePnae('pnae-prefeituras', { body: {} });
    if (!error && data?.prefeituras) setPrefeituras(data.prefeituras);
    setLoading(false);
  };

  useEffect(() => { fetchPrefeituras(); }, []);

  const handleCreate = async () => {
    if (!form.nome || !form.cnpj || !form.email || !form.senha) {
      toast({ title: 'Erro', description: 'Preencha os campos obrigatórios', variant: 'destructive' });
      return;
    }
    setSaving(true);
    const { data, error } = await invokePnae('pnae-prefeituras', {
      body: { action: 'create', ...form },
    });
    if (error || data?.error) {
      toast({ title: 'Erro', description: data?.error || 'Erro ao cadastrar', variant: 'destructive' });
    } else {
      toast({ title: 'Sucesso', description: 'Prefeitura cadastrada com sucesso!' });
      setModalOpen(false);
      setForm({ nome: '', cnpj: '', cidade: '', estado: '', responsavel: '', email: '', telefone: '', senha: '' });
      fetchPrefeituras();
    }
    setSaving(false);
  };

  const openVinculos = async (pref: Prefeitura) => {
    setVinculosPrefeitura(pref);
    setVinculosOpen(true);
    setVinculosLoading(true);

    // Fetch homologated cooperativas and current vinculos in parallel
    const [coopsRes, vinculosRes] = await Promise.all([
      invokePnae('pnae-prefeituras', { body: { action: 'list-cooperativas-homologadas' } }),
      invokePnae('pnae-prefeituras', { body: { action: 'list-vinculos', prefeitura_id: pref.id } }),
    ]);

    setAllCooperativas(coopsRes.data?.cooperativas || []);
    setSelectedCoopIds(new Set(vinculosRes.data?.cooperativa_ids || []));
    setVinculosLoading(false);
  };

  const toggleCoop = (id: string) => {
    setSelectedCoopIds(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  };

  const saveVinculos = async () => {
    if (!vinculosPrefeitura) return;
    setVinculosSaving(true);
    const { data, error } = await invokePnae('pnae-prefeituras', {
      body: {
        action: 'update-vinculos',
        prefeitura_id: vinculosPrefeitura.id,
        cooperativa_ids: Array.from(selectedCoopIds),
      },
    });
    if (error || data?.error) {
      toast({ title: 'Erro', description: data?.error || 'Erro ao salvar vínculos', variant: 'destructive' });
    } else {
      toast({ title: 'Sucesso', description: 'Vínculos atualizados!' });
      setVinculosOpen(false);
    }
    setVinculosSaving(false);
  };

  const filtered = prefeituras.filter(p =>
    p.nome.toLowerCase().includes(search.toLowerCase()) ||
    (p.cidade || '').toLowerCase().includes(search.toLowerCase()) ||
    p.cnpj.includes(search)
  );

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-foreground">Prefeituras</h1>
          <p className="text-muted-foreground">Gestão das prefeituras cadastradas no Hub PNAE</p>
        </div>
        <Button onClick={() => setModalOpen(true)}>
          <Plus className="h-4 w-4 mr-2" />
          Nova Prefeitura
        </Button>
      </div>

      <Card>
        <CardHeader>
          <div className="flex items-center gap-4">
            <div className="relative flex-1 max-w-sm">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input placeholder="Buscar por nome, cidade ou CNPJ..." value={search} onChange={e => setSearch(e.target.value)} className="pl-10" />
            </div>
            <Badge variant="secondary">{prefeituras.length} prefeitura(s)</Badge>
          </div>
        </CardHeader>
        <CardContent>
          {loading ? (
            <div className="flex justify-center py-8">
              <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary" />
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Nome</TableHead>
                  <TableHead>CNPJ</TableHead>
                  <TableHead>Cidade/UF</TableHead>
                  <TableHead>Responsável</TableHead>
                  <TableHead>Email</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Ações</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filtered.length === 0 ? (
                  <TableRow><TableCell colSpan={7} className="text-center text-muted-foreground py-8">Nenhuma prefeitura cadastrada</TableCell></TableRow>
                ) : (
                  filtered.map(p => (
                    <TableRow key={p.id}>
                      <TableCell className="font-medium">
                        <div className="flex items-center gap-2">
                          <Building2 className="h-4 w-4 text-muted-foreground" />
                          {p.nome}
                        </div>
                      </TableCell>
                      <TableCell>{p.cnpj}</TableCell>
                      <TableCell>{[p.cidade, p.estado].filter(Boolean).join('/') || '-'}</TableCell>
                      <TableCell>{p.responsavel || '-'}</TableCell>
                      <TableCell>{p.email || '-'}</TableCell>
                      <TableCell>
                        <Badge variant={p.status === 'ativa' ? 'default' : 'secondary'}>{p.status}</Badge>
                      </TableCell>
                      <TableCell>
                        <Button variant="outline" size="sm" onClick={() => openVinculos(p)}>
                          <Link2 className="h-4 w-4 mr-1" />
                          Cooperativas
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      {/* Create Modal */}
      <Dialog open={modalOpen} onOpenChange={setModalOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Cadastrar Prefeitura</DialogTitle>
          </DialogHeader>
          <div className="grid gap-4">
            <div className="grid grid-cols-2 gap-4">
              <div><Label>Nome *</Label><Input value={form.nome} onChange={e => setForm({ ...form, nome: e.target.value })} placeholder="Prefeitura de..." /></div>
              <div><Label>CNPJ *</Label><Input value={form.cnpj} onChange={e => setForm({ ...form, cnpj: e.target.value })} placeholder="00.000.000/0000-00" /></div>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div><Label>Cidade</Label><Input value={form.cidade} onChange={e => setForm({ ...form, cidade: e.target.value })} /></div>
              <div><Label>Estado</Label><Input value={form.estado} onChange={e => setForm({ ...form, estado: e.target.value })} placeholder="UF" maxLength={2} /></div>
            </div>
            <div><Label>Responsável</Label><Input value={form.responsavel} onChange={e => setForm({ ...form, responsavel: e.target.value })} /></div>
            <div className="grid grid-cols-2 gap-4">
              <div><Label>Email *</Label><Input type="email" value={form.email} onChange={e => setForm({ ...form, email: e.target.value })} /></div>
              <div><Label>Telefone</Label><Input value={form.telefone} onChange={e => setForm({ ...form, telefone: e.target.value })} /></div>
            </div>
            <div><Label>Senha de Acesso *</Label><Input type="password" value={form.senha} onChange={e => setForm({ ...form, senha: e.target.value })} placeholder="Senha para login no Hub PNAE" /></div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setModalOpen(false)}>Cancelar</Button>
            <Button onClick={handleCreate} disabled={saving}>{saving ? 'Cadastrando...' : 'Cadastrar'}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Vinculos Modal */}
      <Dialog open={vinculosOpen} onOpenChange={setVinculosOpen}>
        <DialogContent className="max-w-lg max-h-[80vh] flex flex-col">
          <DialogHeader>
            <DialogTitle>Cooperativas vinculadas — {vinculosPrefeitura?.nome}</DialogTitle>
          </DialogHeader>
          {vinculosLoading ? (
            <div className="flex justify-center py-8">
              <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary" />
            </div>
          ) : allCooperativas.length === 0 ? (
            <p className="text-center text-muted-foreground py-8">Nenhuma cooperativa homologada encontrada.</p>
          ) : (
            <div className="flex-1 overflow-auto space-y-2">
              {allCooperativas.map(c => (
                <label key={c.id} className="flex items-center gap-3 p-3 rounded-lg border cursor-pointer hover:bg-accent/50 transition-colors">
                  <Checkbox
                    checked={selectedCoopIds.has(c.id)}
                    onCheckedChange={() => toggleCoop(c.id)}
                  />
                  <div className="flex-1 min-w-0">
                    <p className="font-medium text-sm truncate">{c.nome}</p>
                    <p className="text-xs text-muted-foreground">{[c.cidade, c.estado].filter(Boolean).join('/') || 'Sem localização'}</p>
                  </div>
                </label>
              ))}
            </div>
          )}
          <DialogFooter>
            <Badge variant="secondary">{selectedCoopIds.size} selecionada(s)</Badge>
            <Button variant="outline" onClick={() => setVinculosOpen(false)}>Cancelar</Button>
            <Button onClick={saveVinculos} disabled={vinculosSaving}>
              {vinculosSaving ? 'Salvando...' : 'Salvar Vínculos'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default PnaePrefeituras;
