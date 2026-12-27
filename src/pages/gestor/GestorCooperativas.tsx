import React, { useEffect, useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Badge } from '@/components/ui/badge';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Plus, Pencil, Search, Building2 } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { LimitsEditor, LimitForm, defaultLimits } from '@/components/usage/LimitsEditor';
import { Copy } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { API_SERVICES, UsageRow, currentMonth, usageStatus } from '@/lib/apiUsage';
import { UsageBar } from '@/components/usage/UsageBar';
import { MasterInviteCell } from '@/components/gestor/MasterInvite';
import { loadMasterStatus, sendMasterInvite } from '@/lib/masterInvite';
import { LoadError } from '@/components/ui/LoadError';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';

const slugify = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40);
const emptyWizard = { name: '', slug: '', org_type: 'cooperativa', cnpj: '', address: '', city: '', state: '', zip_code: '', phone: '', email: '', logo_url: '' };
const emptyAdmin = { mode: 'convite', name: '', email: '', password: '' };

interface Org {
  id: string;
  name: string;
  slug: string;
  cnpj: string | null;
  email: string | null;
  phone: string | null;
  city: string | null;
  state: string | null;
  is_active: boolean | null;
  org_type?: string;
  created_at: string | null;
}

const empty = { name: '', slug: '', cnpj: '', email: '', phone: '', city: '', state: '', is_active: true };

const GestorCooperativas = () => {
  const [orgs, setOrgs] = useState<Org[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Org | null>(null);
  const [form, setForm] = useState<any>(empty);
  const navigate = useNavigate();
  const [usage, setUsage] = useState<Record<string, UsageRow>>({});
  const [fTipo, setFTipo] = useState('all');
  const [fStatus, setFStatus] = useState('all');
  const [fLimite, setFLimite] = useState(false);
  useEffect(() => {
    supabase.rpc('get_api_usage_summary' as any, { p_month: currentMonth() }).then(({ data }) =>
      setUsage(Object.fromEntries(((data as any[]) || []).map((r) => [r.organization_id, r]))));
  }, []);
  const nearLimit = (id: string) => { const r = usage[id]; if (!r) return false;
    return API_SERVICES.some((s) => { const l = r.limits?.[s.key]; if (!l) return false; const lv = usageStatus(Number(r[s.key] || 0), l.limit, l.enabled).level; return lv === 'alerta' || lv === 'bloqueado'; }); };
  const [master, setMaster] = useState<Awaited<ReturnType<typeof loadMasterStatus>> | null>(null);
  const [masterFailed, setMasterFailed] = useState(false);
  const fetchMaster = async () => {
    try { setMaster(await loadMasterStatus()); setMasterFailed(false); } catch { setMasterFailed(true); }
  };
  useEffect(() => { fetchMaster(); }, []);
  const [wizOpen, setWizOpen] = useState(false);
  const [step, setStep] = useState(1);
  const [wiz, setWiz] = useState<any>(emptyWizard);
  const [adm, setAdm] = useState<any>(emptyAdmin);
  const [lims, setLims] = useState<LimitForm[]>(defaultLimits());
  const [saving, setSaving] = useState(false);
  const [slugTouched, setSlugTouched] = useState(false);

  const openWizard = () => { setWiz(emptyWizard); setAdm(emptyAdmin); setLims(defaultLimits()); setStep(1); setSlugTouched(false); setWizOpen(true); };
  const slugOk = /^[a-z0-9][a-z0-9-]{1,38}[a-z0-9]$/.test(wiz.slug);
  const step1Ok = wiz.name.trim().length >= 2 && slugOk;
  const step2Ok = adm.name.trim().length >= 2 && /\S+@\S+\.\S+/.test(adm.email) && (adm.mode === 'convite' || adm.password.length >= 8);
  const finishWizard = async () => {
    setSaving(true);
    const { data, error } = await supabase.functions.invoke('gestor-create-organization', { body: { org: wiz, admin: adm.mode === 'convite' ? null : { name: adm.name, email: adm.email, password: adm.password }, limits: lims } });
    const msg = (data as any)?.error || (error && (await (error as any).context?.json?.().then((j: any) => j.error).catch(() => null))) || error?.message;
    if (msg) { setSaving(false); return toast.error(msg); }
    if (adm.mode === 'convite') {
      const r = await sendMasterInvite({ organizationId: (data as any).organization_id, name: adm.name, email: adm.email });
      if (r.error) toast.error(`Cooperativa criada, mas o convite não foi enviado: ${r.error} Use "Convidar usuário master" na lista.`, { duration: 12000 });
      else toast.success(`Cooperativa criada e convite enviado para ${adm.email}.`);
    } else toast.success(`Cooperativa criada. O administrador já pode entrar com ${adm.email}.`);
    setSaving(false);
    setWizOpen(false); fetchOrgs(); fetchMaster();
  };
  const copy = (t: string) => { navigator.clipboard.writeText(t); toast.success('Link copiado'); };

  const fetchOrgs = async () => {
    setLoading(true);
    const { data, error } = await supabase.from('organizations').select('*').order('name');
    if (error) toast.error('Erro ao carregar cooperativas');
    else setOrgs(data as Org[]);
    setLoading(false);
  };

  useEffect(() => { fetchOrgs(); }, []);

  const openNew = () => {
    setEditing(null);
    setForm(empty);
    setOpen(true);
  };

  const openEdit = (o: Org) => {
    setEditing(o);
    setForm({
      name: o.name, slug: o.slug, cnpj: o.cnpj || '', email: o.email || '',
      phone: o.phone || '', city: o.city || '', state: o.state || '', is_active: o.is_active ?? true,
    });
    setOpen(true);
  };

  const handleSave = async () => {
    if (!form.name || !form.slug) {
      toast.error('Nome e slug são obrigatórios');
      return;
    }
    const payload = {
      name: form.name,
      slug: form.slug.toLowerCase().replace(/\s+/g, '-'),
      cnpj: form.cnpj || null,
      email: form.email || null,
      phone: form.phone || null,
      city: form.city || null,
      state: form.state || null,
      is_active: form.is_active,
    };
    if (editing) {
      const { error } = await supabase.from('organizations').update(payload).eq('id', editing.id);
      if (error) return toast.error(error.message);
      toast.success('Cooperativa atualizada');
    } else {
      const { error } = await supabase.from('organizations').insert(payload);
      if (error) return toast.error(error.message);
      toast.success('Cooperativa criada');
    }
    setOpen(false);
    fetchOrgs();
  };

  const toggleActive = async (o: Org) => {
    const { error } = await supabase.from('organizations').update({ is_active: !o.is_active }).eq('id', o.id);
    if (error) return toast.error(error.message);
    fetchOrgs();
  };

  const filtered = orgs.filter((o) =>
    (fTipo === 'all' || o.org_type === fTipo) && (fStatus === 'all' || (fStatus === 'ativa') === !!o.is_active) && (!fLimite || nearLimit(o.id)) &&
    [o.name, o.slug, o.cnpj, o.city].filter(Boolean).some((v) => v!.toLowerCase().includes(search.toLowerCase()))
  );

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold flex items-center gap-2"><Building2 className="h-6 w-6" /> Organizações</h1>
          <p className="text-sm text-muted-foreground">Cadastro e gestão de todas as cooperativas do sistema.</p>
        </div>
        <Button onClick={openWizard}><Plus className="h-4 w-4 mr-2" />Nova Cooperativa</Button>
      </div>

      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center gap-2">
            <Search className="h-4 w-4 text-muted-foreground" />
            <Input placeholder="Buscar por nome, CNPJ, cidade..." value={search} onChange={(e) => setSearch(e.target.value)} className="max-w-sm" />
            <Select value={fTipo} onValueChange={setFTipo}><SelectTrigger className="w-40"><SelectValue /></SelectTrigger>
              <SelectContent><SelectItem value="all">Todos os tipos</SelectItem><SelectItem value="cooperativa">Cooperativa</SelectItem><SelectItem value="associacao">Associação</SelectItem><SelectItem value="prefeitura">Prefeitura</SelectItem></SelectContent></Select>
            <Select value={fStatus} onValueChange={setFStatus}><SelectTrigger className="w-36"><SelectValue /></SelectTrigger>
              <SelectContent><SelectItem value="all">Todas</SelectItem><SelectItem value="ativa">Ativas</SelectItem><SelectItem value="inativa">Inativas</SelectItem></SelectContent></Select>
            <label className="flex items-center gap-2 text-sm"><Switch checked={fLimite} onCheckedChange={setFLimite} />Perto do limite</label>
          </div>
        </CardHeader>
        <CardContent>
          {masterFailed && <div className="mb-4"><LoadError what="os convites" onRetry={fetchMaster} /></div>}
          {loading ? (
            <div className="text-center py-8 text-muted-foreground">Carregando...</div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Nome</TableHead>
                  <TableHead>CNPJ</TableHead>
                  <TableHead>Cidade/UF</TableHead>
                  <TableHead>Uso do mês</TableHead>
                  <TableHead>Usuário master</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Ações</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filtered.map((o) => (
                  <TableRow key={o.id}>
                    <TableCell>
                      <button className="font-medium hover:underline text-primary text-left" onClick={() => navigate(`/gestor/organizacoes/${o.id}`)}>{o.name}</button>
                      <div className="text-xs text-muted-foreground flex flex-wrap gap-2">
                        <button className="hover:underline flex items-center gap-1" onClick={() => copy(`${window.location.origin}/${o.slug}/app`)}><Copy className="h-3 w-3" />/{o.slug}/app</button>
                        <button className="hover:underline flex items-center gap-1" onClick={() => copy(`${window.location.origin}/${o.slug}/catalogo`)}><Copy className="h-3 w-3" />/{o.slug}/catalogo</button>
                      </div>
                    </TableCell>
                    <TableCell>{o.cnpj || '-'}</TableCell>
                    <TableCell>{[o.city, o.state].filter(Boolean).join('/') || '-'}</TableCell>
                    <TableCell>
                      <div className="grid grid-cols-2 gap-x-3 gap-y-1 w-64">
                        {usage[o.id] && API_SERVICES.map((s) => { const l = usage[o.id].limits?.[s.key]; return (
                          <div key={s.key}><div className="text-[10px] text-muted-foreground">{s.label}</div>
                            <UsageBar used={Number(usage[o.id][s.key] || 0)} limit={l ? l.limit : null} enabled={l ? l.enabled : true} /></div>); })}
                      </div>
                    </TableCell>
                    <TableCell>{master && <MasterInviteCell org={o} invite={master.invites[o.id]} hasOwner={master.owners.has(o.id)} onSent={fetchMaster} />}</TableCell>
                    <TableCell>
                      <div className="flex items-center gap-2">
                        <Switch checked={!!o.is_active} onCheckedChange={() => toggleActive(o)} />
                        <Badge variant={o.is_active ? 'default' : 'secondary'}>{o.is_active ? 'Ativa' : 'Inativa'}</Badge>
                      </div>
                    </TableCell>
                    <TableCell className="text-right">
                      <Button variant="outline" size="sm" onClick={() => navigate(`/gestor/organizacoes/${o.id}`)}>Abrir</Button>
                      <Button variant="ghost" size="sm" onClick={() => openEdit(o)}><Pencil className="h-4 w-4" /></Button>
                    </TableCell>
                  </TableRow>
                ))}
                {filtered.length === 0 && (
                  <TableRow><TableCell colSpan={7} className="text-center py-8 text-muted-foreground">Nenhuma cooperativa encontrada</TableCell></TableRow>
                )}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>{editing ? 'Editar Cooperativa' : 'Nova Cooperativa'}</DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <div><Label>Nome *</Label><Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></div>
            <div><Label>Slug *</Label><Input value={form.slug} onChange={(e) => setForm({ ...form, slug: e.target.value })} placeholder="ex: cooperativa-x" /></div>
            <div className="grid grid-cols-2 gap-3">
              <div><Label>CNPJ</Label><Input value={form.cnpj} onChange={(e) => setForm({ ...form, cnpj: e.target.value })} /></div>
              <div><Label>Telefone</Label><Input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} /></div>
            </div>
            <div><Label>E-mail</Label><Input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></div>
            <div className="grid grid-cols-3 gap-3">
              <div className="col-span-2"><Label>Cidade</Label><Input value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} /></div>
              <div><Label>UF</Label><Input maxLength={2} value={form.state} onChange={(e) => setForm({ ...form, state: e.target.value.toUpperCase() })} /></div>
            </div>
            <div className="flex items-center gap-2 pt-2">
              <Switch checked={form.is_active} onCheckedChange={(v) => setForm({ ...form, is_active: v })} />
              <Label>Cooperativa ativa</Label>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>Cancelar</Button>
            <Button onClick={handleSave}>{editing ? 'Salvar' : 'Criar'}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={wizOpen} onOpenChange={setWizOpen}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Nova cooperativa — passo {step} de 3</DialogTitle>
            <div className="flex gap-2 text-xs pt-1">
              {['Dados', 'Administrador', 'Módulos e limites'].map((t, i) => (
                <Badge key={t} variant={step === i + 1 ? 'default' : 'secondary'}>{i + 1}. {t}</Badge>
              ))}
            </div>
          </DialogHeader>
          {step === 1 && (
            <div className="space-y-3">
              <div><Label>Nome *</Label><Input value={wiz.name} onChange={(e) => setWiz({ ...wiz, name: e.target.value, slug: slugTouched ? wiz.slug : slugify(e.target.value) })} /></div>
              <div className="grid grid-cols-2 gap-3">
                <div><Label>Tipo</Label>
                  <Select value={wiz.org_type} onValueChange={(v) => setWiz({ ...wiz, org_type: v })}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent><SelectItem value="cooperativa">Cooperativa</SelectItem><SelectItem value="associacao">Associação</SelectItem><SelectItem value="prefeitura">Prefeitura</SelectItem></SelectContent>
                  </Select></div>
                <div><Label>CNPJ</Label><Input value={wiz.cnpj} onChange={(e) => setWiz({ ...wiz, cnpj: e.target.value })} /></div>
              </div>
              <div><Label>Endereço no link *</Label>
                <Input value={wiz.slug} onChange={(e) => { setSlugTouched(true); setWiz({ ...wiz, slug: slugify(e.target.value) }); }} />
                <p className={`text-xs ${slugOk || !wiz.slug ? 'text-muted-foreground' : 'text-destructive'}`}>App do cooperado: {window.location.origin}/{wiz.slug || 'nome'}/app {!slugOk && wiz.slug && '— use 3 a 40 letras, números ou hífens'}</p></div>
              <div><Label>Endereço</Label><Input value={wiz.address} onChange={(e) => setWiz({ ...wiz, address: e.target.value })} /></div>
              <div className="grid grid-cols-4 gap-3">
                <div className="col-span-2"><Label>Município</Label><Input value={wiz.city} onChange={(e) => setWiz({ ...wiz, city: e.target.value })} /></div>
                <div><Label>UF</Label><Input maxLength={2} value={wiz.state} onChange={(e) => setWiz({ ...wiz, state: e.target.value.toUpperCase() })} /></div>
                <div><Label>CEP</Label><Input value={wiz.zip_code} onChange={(e) => setWiz({ ...wiz, zip_code: e.target.value })} /></div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div><Label>Telefone</Label><Input value={wiz.phone} onChange={(e) => setWiz({ ...wiz, phone: e.target.value })} /></div>
                <div><Label>E-mail</Label><Input type="email" value={wiz.email} onChange={(e) => setWiz({ ...wiz, email: e.target.value })} /></div>
              </div>
              <div><Label>Logo (link da imagem)</Label><Input value={wiz.logo_url} onChange={(e) => setWiz({ ...wiz, logo_url: e.target.value })} placeholder="https://..." /></div>
            </div>
          )}
          {step === 2 && (
            <div className="space-y-3">
              <p className="text-sm text-muted-foreground">Usuário master (dono) da cooperativa. Ele poderá cadastrar os demais usuários.</p>
              <div><Label>Nome *</Label><Input value={adm.name} onChange={(e) => setAdm({ ...adm, name: e.target.value })} /></div>
              <div><Label>E-mail *</Label><Input type="email" value={adm.email} onChange={(e) => setAdm({ ...adm, email: e.target.value.trim() })} /></div>
              <RadioGroup value={adm.mode} onValueChange={(mode) => setAdm({ ...adm, mode })} className="gap-2 pt-1">
                <label className="flex items-center gap-2 text-sm"><RadioGroupItem value="convite" />Enviar convite por e-mail para ele criar a senha (recomendado)</label>
                <label className="flex items-center gap-2 text-sm"><RadioGroupItem value="senha" />Definir uma senha inicial agora</label>
              </RadioGroup>
              {adm.mode === 'senha' && <div><Label>Senha inicial * (mín. 8 caracteres)</Label><Input type="text" value={adm.password} onChange={(e) => setAdm({ ...adm, password: e.target.value })} />
                <p className="text-xs text-muted-foreground">Envie ao administrador; ele será orientado a trocar no primeiro acesso.</p></div>}
            </div>
          )}
          {step === 3 && <LimitsEditor value={lims} onChange={setLims} />}
          <DialogFooter className="gap-2">
            {step > 1 && <Button variant="outline" onClick={() => setStep(step - 1)}>Voltar</Button>}
            {step < 3 && <Button disabled={step === 1 ? !step1Ok : !step2Ok} onClick={() => setStep(step + 1)}>Próximo</Button>}
            {step === 3 && <Button disabled={saving} onClick={finishWizard}>{saving ? 'Criando...' : 'Criar cooperativa'}</Button>}
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default GestorCooperativas;
