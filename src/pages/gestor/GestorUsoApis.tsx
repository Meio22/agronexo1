import { Link } from 'react-router-dom';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useEffect, useMemo, useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Badge } from '@/components/ui/badge';
import { Gauge, Settings2, AlertTriangle } from 'lucide-react';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, Legend } from 'recharts';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';
import { API_SERVICES, UsageRow, currentMonth, usageStatus, ApiService } from '@/lib/apiUsage';
import { UsageBar } from '@/components/usage/UsageBar';
import { LimitsEditor, LimitForm, defaultLimits } from '@/components/usage/LimitsEditor';

const lastMonths = (n: number) => {
  const [y, m] = currentMonth().split('-').map(Number);
  return Array.from({ length: n }, (_, i) => { const d = new Date(y, m - 1 - (n - 1 - i), 1); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`; });
};

const GestorUsoApis = () => {
  const [month, setMonth] = useState(currentMonth());
  const [orgFilter, setOrgFilter] = useState('all');
  const [rows, setRows] = useState<UsageRow[]>([]);
  const [hist, setHist] = useState<any[]>([]);
  const [errors, setErrors] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState<UsageRow | null>(null);
  const [limits, setLimits] = useState<LimitForm[]>([]);

  const load = async () => {
    setLoading(true);
    const { data, error } = await supabase.rpc('get_api_usage_summary' as any, { p_month: month });
    if (error) toast.error('Erro ao carregar uso: ' + error.message);
    setRows((data as any) || []);
    const { data: errs } = await supabase.from('api_usage_log' as any).select('created_at,service,action,error,organization_id').eq('success', false).order('created_at', { ascending: false }).limit(15);
    setErrors((errs as any) || []);
    setLoading(false);
  };
  useEffect(() => { load(); }, [month]);

  useEffect(() => {
    (async () => {
      const months = lastMonths(6);
      const res = await Promise.all(months.map((m) => supabase.rpc('get_api_usage_summary' as any, { p_month: m })));
      setHist(months.map((m, i) => {
        const rs: UsageRow[] = (res[i].data as any) || [];
        const o: any = { mes: m.slice(5) + '/' + m.slice(2, 4) };
        API_SERVICES.filter((s) => s.key !== 'app_cooperado').forEach((s) => { o[s.label] = rs.reduce((t, r) => t + Number(r[s.key] || 0), 0); });
        return o;
      }));
    })();
  }, []);

  const totals = useMemo(() => Object.fromEntries(API_SERVICES.map((s) => [s.key, rows.reduce((t, r) => t + Number(r[s.key] || 0), 0)])) as Record<ApiService, number>, [rows]);
  const alerts = useMemo(() => rows.flatMap((r) => API_SERVICES.filter((s) => {
    const l = r.limits?.[s.key]; if (!l) return false;
    const lv = usageStatus(Number(r[s.key] || 0), l.limit, l.enabled).level; return lv === 'alerta' || lv === 'bloqueado';
  }).map((s) => ({ org: r.name, service: s.label }))), [rows]);
  const orgName = (id: string) => rows.find((r) => r.organization_id === id)?.name || '—';

  const openLimits = (r: UsageRow) => {
    setEditing(r);
    setLimits(defaultLimits().map((d) => { const l = r.limits?.[d.service]; return l ? { service: d.service, enabled: l.enabled, monthly_limit: l.limit } : { ...d, monthly_limit: null }; }));
  };
  const saveLimits = async () => {
    if (!editing) return;
    const { error } = await supabase.from('organization_api_limits' as any).upsert(limits.map((l) => ({ ...l, organization_id: editing.organization_id })), { onConflict: 'organization_id,service' });
    if (error) return toast.error(error.message);
    toast.success('Limites salvos'); setEditing(null); load();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold flex items-center gap-2"><Gauge className="h-6 w-6" /> Uso das APIs</h1>
          <p className="text-sm text-muted-foreground">Consumo e limites mensais de cada cooperativa.</p>
        </div>
        <div className="flex gap-3 items-end">
        <div><label className="text-xs text-muted-foreground">Organização</label>
          <Select value={orgFilter} onValueChange={setOrgFilter}><SelectTrigger className="w-64"><SelectValue /></SelectTrigger>
            <SelectContent><SelectItem value="all">Todas</SelectItem>{rows.map((r) => <SelectItem key={r.organization_id} value={r.organization_id}>{r.name}</SelectItem>)}</SelectContent></Select></div>
        <div><label className="text-xs text-muted-foreground">Mês</label><Input type="month" value={month} onChange={(e) => e.target.value && setMonth(e.target.value)} className="w-44" /></div>
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        {API_SERVICES.map((s) => (
          <Card key={s.key}><CardContent className="pt-4">
            <div className="text-xs text-muted-foreground">{s.label}</div>
            <div className="text-2xl font-bold">{(totals[s.key] || 0).toLocaleString('pt-BR')}</div>
            <div className="text-xs text-muted-foreground">{s.unit}{s.key === 'app_cooperado' ? ' (total)' : ' no mês'}</div>
          </CardContent></Card>
        ))}
      </div>

      {alerts.length > 0 && (
        <Card className="border-destructive/50"><CardContent className="pt-4 text-sm space-y-1">
          <div className="font-medium flex items-center gap-2"><AlertTriangle className="h-4 w-4 text-destructive" /> Perto ou acima do limite</div>
          {alerts.map((a, i) => <div key={i}>{a.org} — {a.service}</div>)}
        </CardContent></Card>
      )}

      <Card>
        <CardHeader><CardTitle className="text-base">Por cooperativa</CardTitle></CardHeader>
        <CardContent className="overflow-x-auto">
          {loading ? <div className="py-8 text-center text-muted-foreground">Carregando...</div> : (
            <Table>
              <TableHeader><TableRow>
                <TableHead>Cooperativa</TableHead>
                {API_SERVICES.map((s) => <TableHead key={s.key}>{s.label}</TableHead>)}
                <TableHead>Erros</TableHead><TableHead />
              </TableRow></TableHeader>
              <TableBody>
                {rows.filter((r) => orgFilter === 'all' || r.organization_id === orgFilter).map((r) => (
                  <TableRow key={r.organization_id}>
                    <TableCell><Link to={`/gestor/organizacoes/${r.organization_id}?tab=uso`} className="font-medium hover:underline text-primary">{r.name}</Link>{!r.is_active && <Badge variant="secondary">Inativa</Badge>}</TableCell>
                    {API_SERVICES.map((s) => {
                      const l = r.limits?.[s.key];
                      return <TableCell key={s.key}>
                        <UsageBar used={Number(r[s.key] || 0)} limit={l ? l.limit : null} enabled={l ? l.enabled : true} />
                        {s.key === 'uazapi' && <div className="text-[10px] text-muted-foreground">{r.uazapi_instancias} instância(s)</div>}
                        {s.key === 'notaas' && r.notaas_falhas > 0 && <div className="text-[10px] text-muted-foreground">{r.notaas_falhas} rejeitada/cancelada</div>}
                        {s.key === 'app_cooperado' && <div className="text-[10px] text-muted-foreground">{r.app_ativos} entraram no mês</div>}
                      </TableCell>;
                    })}
                    <TableCell>{r.erros}</TableCell>
                    <TableCell><Button size="sm" variant="outline" onClick={() => openLimits(r)}><Settings2 className="h-4 w-4 mr-1" />Limites</Button></TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <div className="grid lg:grid-cols-2 gap-6">
        <Card>
          <CardHeader><CardTitle className="text-base">Últimos 6 meses</CardTitle></CardHeader>
          <CardContent className="h-72">
            <ResponsiveContainer><BarChart data={hist}><XAxis dataKey="mes" /><YAxis /><Tooltip /><Legend />
              {API_SERVICES.filter((s) => s.key !== 'app_cooperado').map((s, i) => <Bar key={s.key} dataKey={s.label} fill={`hsl(var(--${['primary', 'secondary', 'accent', 'muted-foreground'][i]}))`} />)}
            </BarChart></ResponsiveContainer>
          </CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle className="text-base">Últimas chamadas com erro</CardTitle></CardHeader>
          <CardContent className="text-sm space-y-2 max-h-72 overflow-auto">
            {errors.length === 0 && <div className="text-muted-foreground">Nenhum erro registrado.</div>}
            {errors.map((e, i) => (
              <div key={i} className="border-b pb-1">
                <div className="text-xs text-muted-foreground">{new Date(e.created_at).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' })} · {orgName(e.organization_id)} · {API_SERVICES.find((s) => s.key === e.service)?.label || e.service}</div>
                <div className="truncate">{e.error || e.action}</div>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>

      <Dialog open={!!editing} onOpenChange={(o) => !o && setEditing(null)}>
        <DialogContent className="max-w-2xl">
          <DialogHeader><DialogTitle>Limites — {editing?.name}</DialogTitle></DialogHeader>
          <LimitsEditor value={limits} onChange={setLimits} />
          <DialogFooter><Button variant="outline" onClick={() => setEditing(null)}>Cancelar</Button><Button onClick={saveLimits}>Salvar</Button></DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};
export default GestorUsoApis;
