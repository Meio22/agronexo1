import { useEffect, useMemo, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useOrganization } from '@/contexts/OrganizationContext';
import { useOrganizationId } from '@/hooks/useOrganizationId';
import { toast } from 'sonner';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from '@/components/ui/table';
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from '@/components/ui/select';
import {
  Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle,
} from '@/components/ui/dialog';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import {
  Plus, Download, Pencil, Trash2, FileText, AlertTriangle, CheckCircle2,
  Clock, Search, Upload, Building2,
} from 'lucide-react';

const BUCKET = 'cooperative-documents';

const DOCUMENT_TYPES: { value: string; label: string }[] = [
  { value: 'certidao_federal', label: 'Certidão Negativa Federal' },
  { value: 'certidao_estadual', label: 'Certidão Negativa Estadual' },
  { value: 'certidao_municipal', label: 'Certidão Negativa Municipal' },
  { value: 'certidao_trabalhista', label: 'Certidão Trabalhista (CNDT)' },
  { value: 'certidao_fgts', label: 'Certidão FGTS' },
  { value: 'alvara_funcionamento', label: 'Alvará de Funcionamento' },
  { value: 'licenca_operacao', label: 'Licença de Operação' },
  { value: 'licenca_sanitaria', label: 'Licença Sanitária' },
  { value: 'licenca_ambiental', label: 'Licença Ambiental' },
  { value: 'dedetizacao', label: 'Dedetização / Controle de Pragas' },
  { value: 'laudo_bombeiros', label: 'Laudo / Vistoria Bombeiros' },
  { value: 'avcb', label: 'AVCB' },
  { value: 'outro', label: 'Outro' },
];

const typeLabel = (t: string, custom?: string | null) =>
  t === 'outro' && custom ? custom : (DOCUMENT_TYPES.find(d => d.value === t)?.label ?? t);

type DocStatus = 'vigente' | 'vencendo' | 'vencido' | 'sem_vencimento';

const getStatus = (expiry?: string | null): DocStatus => {
  if (!expiry) return 'sem_vencimento';
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const exp = new Date(expiry + 'T00:00:00');
  const diffDays = Math.ceil((exp.getTime() - today.getTime()) / 86400000);
  if (diffDays < 0) return 'vencido';
  if (diffDays <= 30) return 'vencendo';
  return 'vigente';
};

const StatusBadge = ({ status }: { status: DocStatus }) => {
  const map: Record<DocStatus, { label: string; variant: any; icon: any }> = {
    vigente: { label: 'Vigente', variant: 'default', icon: CheckCircle2 },
    vencendo: { label: 'Vence em ≤30d', variant: 'secondary', icon: Clock },
    vencido: { label: 'Vencido', variant: 'destructive', icon: AlertTriangle },
    sem_vencimento: { label: 'Sem vencimento', variant: 'outline', icon: FileText },
  };
  const { label, variant, icon: Icon } = map[status];
  return (
    <Badge variant={variant} className="gap-1">
      <Icon className="h-3 w-3" /> {label}
    </Badge>
  );
};

type CoopDoc = {
  id: string;
  organization_id: string;
  document_type: string;
  custom_type_label: string | null;
  name: string;
  document_number: string | null;
  issuer: string | null;
  issue_date: string | null;
  expiry_date: string | null;
  file_path: string | null;
  file_name: string | null;
  notes: string | null;
  created_at: string;
  updated_at: string;
};

const emptyForm = {
  document_type: 'certidao_federal',
  custom_type_label: '',
  name: '',
  document_number: '',
  issuer: '',
  issue_date: '',
  expiry_date: '',
  notes: '',
};

const CooperativeDocuments = () => {
  const orgId = useOrganizationId();
  const { currentOrganization, isOrgManager, isOrgAdmin, refetch } = useOrganization();

  const [orgEditOpen, setOrgEditOpen] = useState(false);
  const [orgForm, setOrgForm] = useState({
    name: '', cnpj: '', email: '', phone: '', address: '', city: '', state: '',
  });
  const [orgSaving, setOrgSaving] = useState(false);

  const openOrgEdit = () => {
    if (!currentOrganization) return;
    setOrgForm({
      name: currentOrganization.name ?? '',
      cnpj: currentOrganization.cnpj ?? '',
      email: currentOrganization.email ?? '',
      phone: currentOrganization.phone ?? '',
      address: currentOrganization.address ?? '',
      city: currentOrganization.city ?? '',
      state: currentOrganization.state ?? '',
    });
    setOrgEditOpen(true);
  };

  const saveOrg = async () => {
    if (!currentOrganization) return;
    if (!orgForm.name.trim()) {
      toast.error('Informe a razão social.');
      return;
    }
    setOrgSaving(true);
    try {
      const { error } = await supabase
        .from('organizations')
        .update({
          name: orgForm.name.trim(),
          cnpj: orgForm.cnpj.trim() || null,
          email: orgForm.email.trim() || null,
          phone: orgForm.phone.trim() || null,
          address: orgForm.address.trim() || null,
          city: orgForm.city.trim() || null,
          state: orgForm.state.trim() || null,
        })
        .eq('id', currentOrganization.id);
      if (error) throw error;
      toast.success('Dados cadastrais atualizados.');
      setOrgEditOpen(false);
      await refetch();
    } catch (e: any) {
      toast.error('Erro ao atualizar: ' + (e?.message ?? 'desconhecido'));
    } finally {
      setOrgSaving(false);
    }
  };


  const [docs, setDocs] = useState<CoopDoc[]>([]);
  const [loading, setLoading] = useState(true);
  const [filterType, setFilterType] = useState<string>('all');
  const [filterStatus, setFilterStatus] = useState<string>('all');
  const [search, setSearch] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<CoopDoc | null>(null);
  const [form, setForm] = useState({ ...emptyForm });
  const [file, setFile] = useState<File | null>(null);
  const [saving, setSaving] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<CoopDoc | null>(null);

  const canManage = isOrgManager();
  const canDelete = isOrgAdmin();

  const load = async () => {
    if (!orgId) return;
    setLoading(true);
    const { data, error } = await supabase
      .from('cooperative_documents' as any)
      .select('*')
      .eq('organization_id', orgId)
      .order('expiry_date', { ascending: true, nullsFirst: false });
    if (error) {
      toast.error('Erro ao carregar documentos: ' + error.message);
      setDocs([]);
    } else {
      setDocs((data as any[]) as CoopDoc[]);
    }
    setLoading(false);
  };

  useEffect(() => { load(); /* eslint-disable-next-line */ }, [orgId]);

  const filtered = useMemo(() => {
    return docs.filter(d => {
      if (filterType !== 'all' && d.document_type !== filterType) return false;
      if (filterStatus !== 'all' && getStatus(d.expiry_date) !== filterStatus) return false;
      if (search && !`${d.name} ${d.document_number ?? ''} ${d.issuer ?? ''}`
        .toLowerCase().includes(search.toLowerCase())) return false;
      return true;
    });
  }, [docs, filterType, filterStatus, search]);

  const stats = useMemo(() => {
    let vencidos = 0, vencendo = 0, vigentes = 0;
    docs.forEach(d => {
      const s = getStatus(d.expiry_date);
      if (s === 'vencido') vencidos++;
      else if (s === 'vencendo') vencendo++;
      else if (s === 'vigente') vigentes++;
    });
    return { vencidos, vencendo, vigentes, total: docs.length };
  }, [docs]);

  const openCreate = () => {
    setEditing(null);
    setForm({ ...emptyForm });
    setFile(null);
    setModalOpen(true);
  };

  const openEdit = (doc: CoopDoc) => {
    setEditing(doc);
    setForm({
      document_type: doc.document_type,
      custom_type_label: doc.custom_type_label ?? '',
      name: doc.name,
      document_number: doc.document_number ?? '',
      issuer: doc.issuer ?? '',
      issue_date: doc.issue_date ?? '',
      expiry_date: doc.expiry_date ?? '',
      notes: doc.notes ?? '',
    });
    setFile(null);
    setModalOpen(true);
  };

  const handleSave = async () => {
    if (!orgId) return;
    if (!form.name.trim()) {
      toast.error('Informe o nome do documento.');
      return;
    }
    if (form.document_type === 'outro' && !form.custom_type_label.trim()) {
      toast.error('Informe o tipo personalizado.');
      return;
    }
    setSaving(true);
    try {
      const payload: any = {
        organization_id: orgId,
        document_type: form.document_type,
        custom_type_label: form.document_type === 'outro' ? form.custom_type_label.trim() : null,
        name: form.name.trim(),
        document_number: form.document_number.trim() || null,
        issuer: form.issuer.trim() || null,
        issue_date: form.issue_date || null,
        expiry_date: form.expiry_date || null,
        notes: form.notes.trim() || null,
      };

      let docId = editing?.id;
      let filePath = editing?.file_path ?? null;
      let fileName = editing?.file_name ?? null;

      if (!editing) {
        const { data, error } = await supabase
          .from('cooperative_documents' as any)
          .insert(payload)
          .select('id')
          .single();
        if (error) throw error;
        docId = (data as any).id;
      }

      if (file && docId) {
        const ext = file.name.split('.').pop() || 'bin';
        const safe = file.name.replace(/[^a-zA-Z0-9.-]/g, '_');
        const path = `${orgId}/${docId}/${Date.now()}_${safe}`;
        const { error: upErr } = await supabase.storage
          .from(BUCKET)
          .upload(path, file, { upsert: true, contentType: file.type });
        if (upErr) throw upErr;
        // remove previous file if substituting
        if (editing?.file_path && editing.file_path !== path) {
          await supabase.storage.from(BUCKET).remove([editing.file_path]);
        }
        filePath = path;
        fileName = file.name;
      }

      const updatePayload = { ...payload, file_path: filePath, file_name: fileName };
      const { error: updErr } = await supabase
        .from('cooperative_documents' as any)
        .update(updatePayload)
        .eq('id', docId!);
      if (updErr) throw updErr;

      toast.success(editing ? 'Documento atualizado.' : 'Documento cadastrado.');
      setModalOpen(false);
      await load();
    } catch (e: any) {
      toast.error('Erro ao salvar: ' + (e?.message ?? 'desconhecido'));
    } finally {
      setSaving(false);
    }
  };

  const handleDownload = async (doc: CoopDoc) => {
    if (!doc.file_path) return;
    const { data, error } = await supabase.storage
      .from(BUCKET)
      .createSignedUrl(doc.file_path, 300);
    if (error || !data?.signedUrl) {
      toast.error('Não foi possível gerar o link.');
      return;
    }
    window.open(data.signedUrl, '_blank');
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    try {
      if (deleteTarget.file_path) {
        await supabase.storage.from(BUCKET).remove([deleteTarget.file_path]);
      }
      const { error } = await supabase
        .from('cooperative_documents' as any)
        .delete()
        .eq('id', deleteTarget.id);
      if (error) throw error;
      toast.success('Documento removido.');
      setDeleteTarget(null);
      await load();
    } catch (e: any) {
      toast.error('Erro ao remover: ' + (e?.message ?? 'desconhecido'));
    }
  };

  return (
    <div className="container mx-auto p-6 space-y-6">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Documentos da Cooperativa</h1>
          <p className="text-muted-foreground">
            Gerencie dados cadastrais, certidões, alvarás, licenças e dedetizações com controle de vencimento.
          </p>
        </div>
        {canManage && (
          <Button onClick={openCreate}>
            <Plus className="h-4 w-4 mr-2" /> Novo documento
          </Button>
        )}
      </div>

      {/* Dados cadastrais */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between gap-2">
          <CardTitle className="flex items-center gap-2">
            <Building2 className="h-5 w-5" /> Dados Cadastrais
          </CardTitle>
          {canManage && currentOrganization && (
            <Button size="sm" variant="outline" onClick={openOrgEdit}>
              <Pencil className="h-4 w-4 mr-1" /> Editar
            </Button>
          )}
        </CardHeader>
        <CardContent>
          {currentOrganization ? (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 text-sm">
              <div><span className="text-muted-foreground">Razão Social:</span><div className="font-medium">{currentOrganization.name}</div></div>
              <div><span className="text-muted-foreground">CNPJ:</span><div className="font-medium">{currentOrganization.cnpj ?? '—'}</div></div>
              <div><span className="text-muted-foreground">E-mail:</span><div className="font-medium">{currentOrganization.email ?? '—'}</div></div>
              <div><span className="text-muted-foreground">Telefone:</span><div className="font-medium">{currentOrganization.phone ?? '—'}</div></div>
              <div><span className="text-muted-foreground">Endereço:</span><div className="font-medium">{currentOrganization.address ?? '—'}</div></div>
              <div><span className="text-muted-foreground">Cidade/UF:</span><div className="font-medium">{[currentOrganization.city, currentOrganization.state].filter(Boolean).join(' / ') || '—'}</div></div>
            </div>
          ) : (
            <p className="text-muted-foreground">Nenhuma organização selecionada.</p>
          )}
        </CardContent>
      </Card>

      {/* Resumo */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <Card><CardContent className="pt-6"><div className="text-sm text-muted-foreground">Total</div><div className="text-2xl font-bold">{stats.total}</div></CardContent></Card>
        <Card><CardContent className="pt-6"><div className="text-sm text-muted-foreground">Vigentes</div><div className="text-2xl font-bold text-green-600">{stats.vigentes}</div></CardContent></Card>
        <Card><CardContent className="pt-6"><div className="text-sm text-muted-foreground">Vencem em ≤30d</div><div className="text-2xl font-bold text-amber-600">{stats.vencendo}</div></CardContent></Card>
        <Card><CardContent className="pt-6"><div className="text-sm text-muted-foreground">Vencidos</div><div className="text-2xl font-bold text-destructive">{stats.vencidos}</div></CardContent></Card>
      </div>

      {/* Filtros + tabela */}
      <Card>
        <CardHeader>
          <div className="flex flex-wrap gap-3 items-end">
            <div className="flex-1 min-w-[200px]">
              <Label>Buscar</Label>
              <div className="relative">
                <Search className="h-4 w-4 absolute left-2 top-3 text-muted-foreground" />
                <Input className="pl-8" placeholder="Nome, número, órgão emissor..." value={search} onChange={e => setSearch(e.target.value)} />
              </div>
            </div>
            <div>
              <Label>Tipo</Label>
              <Select value={filterType} onValueChange={setFilterType}>
                <SelectTrigger className="w-[220px]"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Todos</SelectItem>
                  {DOCUMENT_TYPES.map(t => <SelectItem key={t.value} value={t.value}>{t.label}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>Status</Label>
              <Select value={filterStatus} onValueChange={setFilterStatus}>
                <SelectTrigger className="w-[180px]"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Todos</SelectItem>
                  <SelectItem value="vigente">Vigentes</SelectItem>
                  <SelectItem value="vencendo">Vence em ≤30d</SelectItem>
                  <SelectItem value="vencido">Vencidos</SelectItem>
                  <SelectItem value="sem_vencimento">Sem vencimento</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          {loading ? (
            <div className="text-center py-10 text-muted-foreground">Carregando...</div>
          ) : filtered.length === 0 ? (
            <div className="text-center py-10 text-muted-foreground">Nenhum documento encontrado.</div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Tipo</TableHead>
                  <TableHead>Nome / Nº</TableHead>
                  <TableHead>Órgão emissor</TableHead>
                  <TableHead>Emissão</TableHead>
                  <TableHead>Vencimento</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Arquivo</TableHead>
                  <TableHead className="text-right">Ações</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filtered.map(d => (
                  <TableRow key={d.id}>
                    <TableCell>{typeLabel(d.document_type, d.custom_type_label)}</TableCell>
                    <TableCell>
                      <div className="font-medium">{d.name}</div>
                      {d.document_number && <div className="text-xs text-muted-foreground">{d.document_number}</div>}
                    </TableCell>
                    <TableCell>{d.issuer ?? '—'}</TableCell>
                    <TableCell>{d.issue_date ? new Date(d.issue_date + 'T00:00:00').toLocaleDateString('pt-BR') : '—'}</TableCell>
                    <TableCell>{d.expiry_date ? new Date(d.expiry_date + 'T00:00:00').toLocaleDateString('pt-BR') : '—'}</TableCell>
                    <TableCell><StatusBadge status={getStatus(d.expiry_date)} /></TableCell>
                    <TableCell>
                      {d.file_path ? (
                        <Button size="sm" variant="ghost" onClick={() => handleDownload(d)}>
                          <Download className="h-4 w-4 mr-1" /> Baixar
                        </Button>
                      ) : (
                        <span className="text-muted-foreground text-xs">—</span>
                      )}
                    </TableCell>
                    <TableCell className="text-right space-x-1">
                      {canManage && (
                        <Button size="sm" variant="ghost" onClick={() => openEdit(d)}>
                          <Pencil className="h-4 w-4" />
                        </Button>
                      )}
                      {canDelete && (
                        <Button size="sm" variant="ghost" onClick={() => setDeleteTarget(d)}>
                          <Trash2 className="h-4 w-4 text-destructive" />
                        </Button>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      {/* Modal criar/editar */}
      <Dialog open={modalOpen} onOpenChange={setModalOpen}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>{editing ? 'Editar documento' : 'Novo documento'}</DialogTitle>
          </DialogHeader>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <Label>Tipo *</Label>
              <Select value={form.document_type} onValueChange={v => setForm(f => ({ ...f, document_type: v }))}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {DOCUMENT_TYPES.map(t => <SelectItem key={t.value} value={t.value}>{t.label}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            {form.document_type === 'outro' && (
              <div>
                <Label>Tipo personalizado *</Label>
                <Input value={form.custom_type_label} onChange={e => setForm(f => ({ ...f, custom_type_label: e.target.value }))} />
              </div>
            )}
            <div className="md:col-span-2">
              <Label>Nome / Descrição *</Label>
              <Input value={form.name} onChange={e => setForm(f => ({ ...f, name: e.target.value }))} placeholder="Ex.: Certidão Negativa Federal 2026" />
            </div>
            <div>
              <Label>Número do documento</Label>
              <Input value={form.document_number} onChange={e => setForm(f => ({ ...f, document_number: e.target.value }))} />
            </div>
            <div>
              <Label>Órgão emissor</Label>
              <Input value={form.issuer} onChange={e => setForm(f => ({ ...f, issuer: e.target.value }))} placeholder="Ex.: Receita Federal" />
            </div>
            <div>
              <Label>Data de emissão</Label>
              <Input type="date" value={form.issue_date} onChange={e => setForm(f => ({ ...f, issue_date: e.target.value }))} />
            </div>
            <div>
              <Label>Data de vencimento</Label>
              <Input type="date" value={form.expiry_date} onChange={e => setForm(f => ({ ...f, expiry_date: e.target.value }))} />
            </div>
            <div className="md:col-span-2">
              <Label>Arquivo (PDF/imagem)</Label>
              <div className="flex items-center gap-2">
                <Input type="file" accept=".pdf,image/*" onChange={e => setFile(e.target.files?.[0] ?? null)} />
                {editing?.file_name && !file && (
                  <span className="text-xs text-muted-foreground flex items-center gap-1">
                    <Upload className="h-3 w-3" /> atual: {editing.file_name}
                  </span>
                )}
              </div>
            </div>
            <div className="md:col-span-2">
              <Label>Observações</Label>
              <Textarea value={form.notes} onChange={e => setForm(f => ({ ...f, notes: e.target.value }))} rows={3} />
            </div>
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setModalOpen(false)} disabled={saving}>Cancelar</Button>
            <Button onClick={handleSave} disabled={saving}>{saving ? 'Salvando...' : 'Salvar'}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Confirmação de exclusão */}
      <AlertDialog open={!!deleteTarget} onOpenChange={o => !o && setDeleteTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Remover documento?</AlertDialogTitle>
            <AlertDialogDescription>
              Esta ação remove permanentemente o registro e o arquivo associado. Não é possível desfazer.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={handleDelete}>Remover</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Edit dados cadastrais */}
      <Dialog open={orgEditOpen} onOpenChange={setOrgEditOpen}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>Editar Dados Cadastrais</DialogTitle>
          </DialogHeader>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div className="md:col-span-2">
              <Label>Razão Social *</Label>
              <Input value={orgForm.name} onChange={e => setOrgForm({ ...orgForm, name: e.target.value })} maxLength={200} />
            </div>
            <div>
              <Label>CNPJ</Label>
              <Input value={orgForm.cnpj} onChange={e => setOrgForm({ ...orgForm, cnpj: e.target.value })} maxLength={20} />
            </div>
            <div>
              <Label>Telefone</Label>
              <Input value={orgForm.phone} onChange={e => setOrgForm({ ...orgForm, phone: e.target.value })} maxLength={30} />
            </div>
            <div className="md:col-span-2">
              <Label>E-mail</Label>
              <Input type="email" value={orgForm.email} onChange={e => setOrgForm({ ...orgForm, email: e.target.value })} maxLength={150} />
            </div>
            <div className="md:col-span-2">
              <Label>Endereço</Label>
              <Input value={orgForm.address} onChange={e => setOrgForm({ ...orgForm, address: e.target.value })} maxLength={250} />
            </div>
            <div>
              <Label>Cidade</Label>
              <Input value={orgForm.city} onChange={e => setOrgForm({ ...orgForm, city: e.target.value })} maxLength={100} />
            </div>
            <div>
              <Label>UF</Label>
              <Input value={orgForm.state} onChange={e => setOrgForm({ ...orgForm, state: e.target.value.toUpperCase() })} maxLength={2} />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOrgEditOpen(false)} disabled={orgSaving}>Cancelar</Button>
            <Button onClick={saveOrg} disabled={orgSaving}>{orgSaving ? 'Salvando...' : 'Salvar'}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default CooperativeDocuments;
