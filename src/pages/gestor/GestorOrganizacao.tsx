import { useEffect, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { ArrowLeft, Copy, Building2, Plus, KeyRound, Power } from 'lucide-react';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, Legend } from 'recharts';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';
import { API_SERVICES, UsageRow, currentMonth } from '@/lib/apiUsage';
import { UsageBar } from '@/components/usage/UsageBar';
import { MasterInviteCell } from '@/components/gestor/MasterInvite';
import { loadMasterStatus } from '@/lib/masterInvite';
import { LoadError } from '@/components/ui/LoadError';
import { LimitsEditor, LimitForm, defaultLimits } from '@/components/usage/LimitsEditor';

const lastMonths = (n: number) => {
  const [y, m] = currentMonth().split('-').map(Number);
  return Array.from({ length: n }, (_, i) => { const d = new Date(y, m - 1 - (n - 1 - i), 1); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`; });
};
const FIELDS: [string, string][] = [['name', 'Nome'], ['cnpj', 'CNPJ'], ['address', 'Endereço (rua, avenida, sítio)'], ['address_number', 'Número (S/N se não houver)'], ['address_complement', 'Complemento'], ['neighborhood', 'Bairro ou comunidade'], ['city', 'Município'], ['state', 'UF'], ['zip_code', 'CEP'], ['phone', 'Telefone'], ['email', 'E-mail'], ['logo_url', 'Logo (link)'], ['legal_rep_name', 'Representante legal'], ['legal_rep_cpf', 'CPF do representante'], ['bank_name', 'Banco'], ['bank_branch', 'Agência'], ['bank_account', 'Conta']];
const TIPO: Record<string, string> = { cooperativa: 'Cooperativa', associacao: 'Associação', prefeitura: 'Prefeitura' };

const Stat = ({ label, value }: { label: string; value: any }) => (
  <Card><CardContent className="pt-4"><div className="text-xs text-muted-foreground">{label}</div><div className="text-2xl font-bold">{Number(value || 0).toLocaleString('pt-BR')}</div></CardContent></Card>
);

const GestorOrganizacao = () => {
  const { id } = useParams();
  const [params, setParams] = useSearchParams();
  const tab = params.get('tab') || 'geral';
  const [org, setOrg] = useState<any>(null);
  const [form, setForm] = useState<any>({});
  const [metrics, setMetrics] = useState<any>({});
  const [usage, setUsage] = useState<UsageRow | null>(null);
  const [hist, setHist] = useState<any[]>([]);
  const [errors, setErrors] = useState<any[]>([]);
  const [limits, setLimits] = useState<LimitForm[]>([]);
  const [users, setUsers] = useState<any[]>([]);
  const [newUser, setNewUser] = useState<{ name: string; email: string } | null>(null);
  const [cred, setCred] = useState<{ email: string; password: string } | null>(null);

  const loadOrg = async () => {
    const { data } = await supabase.from('organizations').select('*').eq('id', id!).maybeSingle();
    setOrg(data); setForm(data || {});
  };
  const loadUsage = async () => {
    const { data } = await supabase.rpc('get_api_usage_summary' as any, { p_month: currentMonth(), p_org: id });
    const r: UsageRow | null = ((data as any) || [])[0] || null;
    setUsage(r);
    setLimits(defaultLimits().map((d) => { const l = r?.limits?.[d.service]; return l ? { service: d.service, enabled: l.enabled, monthly_limit: l.limit } : { ...d, monthly_limit: null }; }));
  };
  const [master, setMaster] = useState<Awaited<ReturnType<typeof loadMasterStatus>> | null>(null);
  const [masterFailed, setMasterFailed] = useState(false);
  const loadMaster = async () => {
    try { setMaster(await loadMasterStatus()); setMasterFailed(false); } catch { setMasterFailed(true); }
  };
  const loadUsers = async () => {
    const { data } = await supabase.rpc('get_master_users_for_system_manager' as any);
    setUsers(((data as any[]) || []).filter((u) => u.organization_id === id));
  };

  useEffect(() => {
    if (!id) return;
    loadOrg(); loadUsage(); loadUsers(); loadMaster();
    supabase.rpc('get_org_metrics' as any, { p_org: id }).then(({ data }) => setMetrics(data || {}));
    supabase.from('api_usage_log' as any).select('created_at,service,action,error').eq('organization_id', id).eq('success', false).order('created_at', { ascending: false }).limit(15).then(({ data }) => setErrors((data as any) || []));
    const months = lastMonths(6);
    Promise.all(months.map((m) => supabase.rpc('get_api_usage_summary' as any, { p_month: m, p_org: id }))).then((res) =>
      setHist(months.map((m, i) => {
        const r: any = ((res[i].data as any) || [])[0] || {};
        const o: any = { mes: m.slice(5) + '/' + m.slice(2, 4) };
        API_SERVICES.filter((s) => s.key !== 'app_cooperado').forEach((s) => { o[s.label] = Number(r[s.key] || 0); });
        return o;
      })));
  }, [id]);

  const toggleActive = async () => {
    const { error } = await supabase.from('organizations').update({ is_active: !org.is_active }).eq('id', id!);
    if (error) return toast.error(error.message);
    loadOrg();
  };
  const saveData = async () => {
    const payload: any = {};
    FIELDS.forEach(([k]) => { payload[k] = form[k] === '' ? null : form[k] ?? null; });
    if (!payload.name) return toast.error('Nome é obrigatório');
    const { error } = await supabase.from('organizations').update(payload).eq('id', id!);
    if (error) return toast.error(error.message);
    toast.success('Dados salvos'); loadOrg();
  };
  const saveLimits = async () => {
    const { error } = await supabase.from('organization_api_limits' as any).upsert(limits.map((l) => ({ ...l, organization_id: id })), { onConflict: 'organization_id,service' });
    if (error) return toast.error(error.message);
    toast.success('Limites salvos'); loadUsage();
  };
  const manage = async (payload: any) => {
    const { data, error } = await supabase.functions.invoke('manage-master-user', { body: payload });
    if (error || (data as any)?.error) throw new Error((data as any)?.error || error?.message);
    return data as any;
  };
  const createUser = async () => {
    if (!newUser?.name || !newUser.email) return toast.error('Preencha nome e e-mail');
    const { data, error } = await supabase.functions.invoke('create-master-user', { body: { ...newUser, organizationId: id } });
    if (error || (data as any)?.error) return toast.error((data as any)?.error || error?.message || 'Erro');
    setCred({ email: newUser.email, password: (data as any).temporary_password }); setNewUser(null); loadUsers();
  };
  const copy = (t: string) => { navigator.clipboard.writeText(t); toast.success('Copiado'); };

  if (!org) return <div className="py-10 text-center text-muted-foreground">Carregando...</div>;
  const appUrl = `${window.location.origin}/${org.slug}/app`;
  const catUrl = `${window.location.origin}/${org.slug}/catalogo`;

  return (
    <div className="space-y-6">
      <Link to="/gestor/cooperativas" className="text-sm text-muted-foreground flex items-center gap-1 hover:underline"><ArrowLeft className="h-4 w-4" /> Todas as organizações</Link>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex items-center gap-3">
          {org.logo_url ? <img src={org.logo_url} alt={org.name} className="h-14 w-14 object-contain rounded border bg-card" /> : <div className="h-14 w-14 rounded border flex items-center justify-center bg-muted"><Building2 className="h-6 w-6" /></div>}
          <div>
            <h1 className="text-2xl font-bold">{org.name}</h1>
            <div className="text-sm text-muted-foreground">{TIPO[org.org_type] || org.org_type} · {[org.city, org.state].filter(Boolean).join('/') || 'sem cidade'}</div>
            <div className="flex flex-wrap gap-3 text-xs mt-1">
              <button className="flex items-center gap-1 hover:underline" onClick={() => copy(appUrl)}><Copy className="h-3 w-3" />/{org.slug}/app</button>
              <button className="flex items-center gap-1 hover:underline" onClick={() => copy(catUrl)}><Copy className="h-3 w-3" />/{org.slug}/catalogo</button>
            </div>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Switch checked={!!org.is_active} onCheckedChange={toggleActive} />
          <Badge variant={org.is_active ? 'default' : 'secondary'}>{org.is_active ? 'Ativa' : 'Inativa'}</Badge>
          <Button variant="outline" size="sm" onClick={() => setParams({ tab: 'dados' })}>Editar dados</Button>
        </div>
      </div>

      <Tabs value={tab} onValueChange={(v) => setParams({ tab: v })}>
        <TabsList>
          <TabsTrigger value="geral">Visão geral</TabsTrigger>
          <TabsTrigger value="uso">Uso e limites</TabsTrigger>
          <TabsTrigger value="usuarios">Usuários</TabsTrigger>
          <TabsTrigger value="dados">Dados cadastrais</TabsTrigger>
        </TabsList>

        <TabsContent value="geral" className="space-y-4">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <Stat label="Membros" value={metrics.members} />
            <Stat label="Membros ativos" value={metrics.members_active} />
            <Stat label="Produções" value={metrics.productions} />
            <Stat label="Volume produzido" value={metrics.production_volume} />
            <Stat label="Contratos" value={metrics.contracts} />
            <Stat label="Notas autorizadas no mês" value={metrics.nfe_month} />
            <Stat label="Cooperados no app" value={metrics.app_users} />
            <Stat label="Usuários do sistema" value={metrics.users} />
          </div>
        </TabsContent>

        <TabsContent value="uso" className="space-y-4">
          <Card><CardHeader><CardTitle className="text-base">Uso do mês</CardTitle></CardHeader>
            <CardContent className="space-y-3">
              {usage && API_SERVICES.map((s) => { const l = usage.limits?.[s.key]; return (
                <div key={s.key} className="grid sm:grid-cols-[220px_1fr] gap-2 items-center">
                  <div className="text-sm font-medium">{s.label}</div>
                  <UsageBar used={Number(usage[s.key] || 0)} limit={l ? l.limit : null} enabled={l ? l.enabled : true} unit={s.unit} />
                </div>); })}
            </CardContent></Card>
          <Card><CardHeader><CardTitle className="text-base">Limites</CardTitle></CardHeader>
            <CardContent className="space-y-3"><LimitsEditor value={limits} onChange={setLimits} /><Button onClick={saveLimits}>Salvar limites</Button></CardContent></Card>
          <div className="grid lg:grid-cols-2 gap-4">
            <Card><CardHeader><CardTitle className="text-base">Últimos 6 meses</CardTitle></CardHeader>
              <CardContent className="h-72"><ResponsiveContainer><BarChart data={hist}><XAxis dataKey="mes" /><YAxis /><Tooltip /><Legend />
                {API_SERVICES.filter((s) => s.key !== 'app_cooperado').map((s, i) => <Bar key={s.key} dataKey={s.label} fill={`hsl(var(--${['primary', 'secondary', 'accent', 'muted-foreground'][i]}))`} />)}
              </BarChart></ResponsiveContainer></CardContent></Card>
            <Card><CardHeader><CardTitle className="text-base">Últimas chamadas com erro</CardTitle></CardHeader>
              <CardContent className="text-sm space-y-2 max-h-72 overflow-auto">
                {errors.length === 0 && <div className="text-muted-foreground">Nenhum erro registrado.</div>}
                {errors.map((e, i) => <div key={i} className="border-b pb-1"><div className="text-xs text-muted-foreground">{new Date(e.created_at).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' })} · {API_SERVICES.find((s) => s.key === e.service)?.label || e.service}</div><div className="truncate">{e.error || e.action}</div></div>)}
              </CardContent></Card>
          </div>
        </TabsContent>

        <TabsContent value="usuarios" className="space-y-4">
          <Card><CardHeader><CardTitle className="text-base">Usuário master</CardTitle></CardHeader>
            <CardContent>
              {masterFailed && <LoadError what="o convite" onRetry={loadMaster} />}
              {master && <MasterInviteCell org={org} invite={master.invites[org.id]} hasOwner={master.owners.has(org.id)} onSent={loadMaster} />}
            </CardContent></Card>
          <Card><CardHeader className="flex flex-row items-center justify-between"><CardTitle className="text-base">Administradores</CardTitle>
            <Button size="sm" onClick={() => setNewUser({ name: '', email: '' })}><Plus className="h-4 w-4 mr-1" />Novo administrador</Button></CardHeader>
            <CardContent>
              <Table><TableHeader><TableRow><TableHead>Nome</TableHead><TableHead>E-mail</TableHead><TableHead>Papel</TableHead><TableHead>Status</TableHead><TableHead /></TableRow></TableHeader>
                <TableBody>
                  {users.map((u) => (
                    <TableRow key={u.user_id}>
                      <TableCell>{u.profile_name}</TableCell><TableCell>{u.profile_email}</TableCell>
                      <TableCell>{u.role === 'owner' ? 'Dono' : 'Admin'}</TableCell>
                      <TableCell><Badge variant={u.profile_is_active ? 'default' : 'secondary'}>{u.profile_is_active ? 'Ativo' : 'Inativo'}</Badge></TableCell>
                      <TableCell className="text-right space-x-1">
                        <Button size="sm" variant="outline" onClick={async () => { try { const d = await manage({ action: 'reset_password', userId: u.user_id }); setCred({ email: u.profile_email, password: d.temporary_password }); } catch (e: any) { toast.error(e.message); } }}><KeyRound className="h-4 w-4" /></Button>
                        <Button size="sm" variant="outline" onClick={async () => { try { await manage({ action: 'set_active', userId: u.user_id, isActive: !u.profile_is_active }); loadUsers(); } catch (e: any) { toast.error(e.message); } }}><Power className="h-4 w-4" /></Button>
                      </TableCell>
                    </TableRow>
                  ))}
                  {users.length === 0 && <TableRow><TableCell colSpan={5} className="text-center text-muted-foreground py-6">Nenhum administrador</TableCell></TableRow>}
                </TableBody></Table>
            </CardContent></Card>
        </TabsContent>

        <TabsContent value="dados">
          <Card><CardContent className="pt-6 space-y-4">
            <div className="grid sm:grid-cols-2 gap-3">
              {FIELDS.map(([k, l]) => <div key={k}><Label>{l}</Label><Input value={form[k] ?? ''} maxLength={k === 'state' ? 2 : undefined} onChange={(e) => setForm({ ...form, [k]: k === 'state' ? e.target.value.toUpperCase() : e.target.value })} /></div>)}
            </div>
            <Button onClick={saveData}>Salvar dados</Button>
          </CardContent></Card>
        </TabsContent>
      </Tabs>

      <Dialog open={!!newUser} onOpenChange={(o) => !o && setNewUser(null)}>
        <DialogContent><DialogHeader><DialogTitle>Novo administrador</DialogTitle></DialogHeader>
          <div className="space-y-3">
            <div><Label>Nome</Label><Input value={newUser?.name || ''} onChange={(e) => setNewUser({ ...newUser!, name: e.target.value })} /></div>
            <div><Label>E-mail</Label><Input type="email" value={newUser?.email || ''} onChange={(e) => setNewUser({ ...newUser!, email: e.target.value.trim() })} /></div>
          </div>
          <DialogFooter><Button onClick={createUser}>Criar</Button></DialogFooter>
        </DialogContent>
      </Dialog>
      <Dialog open={!!cred} onOpenChange={(o) => !o && setCred(null)}>
        <DialogContent><DialogHeader><DialogTitle>Senha temporária</DialogTitle></DialogHeader>
          <div className="text-sm space-y-1"><div>E-mail: <b>{cred?.email}</b></div><div>Senha: <b className="font-mono">{cred?.password}</b></div></div>
          <DialogFooter><Button onClick={() => { copy(`E-mail: ${cred?.email}\nSenha: ${cred?.password}`); setCred(null); }}>Copiar e fechar</Button></DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};
export default GestorOrganizacao;
