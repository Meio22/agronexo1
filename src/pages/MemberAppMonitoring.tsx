import React, { useMemo, useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { LogIn, BellRing, Users, Download, Activity } from 'lucide-react';
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid, Legend } from 'recharts';
import { useMemberAppMonitoring, PeriodKey, MemberAppRow } from '@/hooks/useMemberAppMonitoring';
import { exportToXLSX } from '@/utils/xlsxExport';
import { formatCPF, formatRegistration } from '@/utils/documentFormat';

const SITUATIONS: Record<MemberAppRow['situation'], { label: string; variant: 'default' | 'secondary' | 'destructive' | 'outline' }> = {
  ativo: { label: 'Ativo', variant: 'default' },
  inativo: { label: 'Inativo', variant: 'destructive' },
  nunca_acessou: { label: 'Nunca acessou', variant: 'outline' },
  sem_acesso: { label: 'Sem acesso', variant: 'secondary' },
};

const Kpi = ({ icon: Icon, label, value, hint, progress }: any) => (
  <Card>
    <CardContent className="p-4">
      <div className="flex items-start justify-between">
        <div className="min-w-0">
          <p className="text-xs text-muted-foreground uppercase tracking-wide">{label}</p>
          <p className="text-2xl font-bold mt-1">{value}</p>
          {hint && <p className="text-xs text-muted-foreground mt-1">{hint}</p>}
        </div>
        <div className="h-10 w-10 rounded-lg bg-primary/10 flex items-center justify-center shrink-0">
          <Icon className="h-5 w-5 text-primary" />
        </div>
      </div>
      {typeof progress === 'number' && <Progress value={progress} className="h-2 mt-3" />}
    </CardContent>
  </Card>
);

const fmtDate = (v: string | null) =>
  v ? new Date(v).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', dateStyle: 'short', timeStyle: 'short' }) : '—';

const MemberAppMonitoring = () => {
  const [period, setPeriod] = useState<PeriodKey>('30');
  const [search, setSearch] = useState('');
  const [situation, setSituation] = useState<string>('all');
  const { data, isLoading } = useMemberAppMonitoring(period);

  const filtered = useMemo(() => {
    const rows = data?.rows || [];
    const term = search.trim().toLowerCase();
    return rows
      .filter((r) => (situation === 'all' ? true : r.situation === situation))
      .filter((r) => (!term ? true : r.name?.toLowerCase().includes(term) || (r.cpf || '').includes(term)))
      .sort((a, b) => {
        const av = a.app_last_login_at ? new Date(a.app_last_login_at).getTime() : -1;
        const bv = b.app_last_login_at ? new Date(b.app_last_login_at).getTime() : -1;
        return bv - av;
      });
  }, [data, search, situation]);

  const handleExport = () => {
    exportToXLSX({
      title: 'Monitoramento do App do Cooperado',
      filename: 'monitoramento-app-cooperado',
      columns: [
        { header: 'Matrícula', dataKey: 'matricula' },
        { header: 'Nome', dataKey: 'name', width: 32 },
        { header: 'CPF', dataKey: 'cpfFmt' },
        { header: 'Situação', dataKey: 'situacao' },
        { header: 'Último acesso', dataKey: 'app_last_login_at', type: 'date' },
        { header: 'Acesso liberado em', dataKey: 'app_password_set_at', type: 'date' },
        { header: 'Push', dataKey: 'push' },
        { header: 'Lançamentos', dataKey: 'entries', type: 'number' },
        { header: 'Adesões', dataKey: 'adhesions', type: 'number' },
        { header: 'Produções', dataKey: 'productions', type: 'number' },
      ],
      data: filtered.map((r) => ({
        ...r,
        matricula: r.registration_number ? formatRegistration(r.registration_number) : '-',
        cpfFmt: r.cpf ? formatCPF(r.cpf) : '-',
        situacao: SITUATIONS[r.situation].label,
        push: r.push_enabled ? 'Sim' : 'Não',
      })),
    });
  };

  const t = data?.totals;
  const adoption = t && t.members > 0 ? (t.withAccess / t.members) * 100 : 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
        <p className="text-sm text-muted-foreground">Adoção e uso do aplicativo pelos cooperados da sua organização.</p>
        <Select value={period} onValueChange={(v) => setPeriod(v as PeriodKey)}>
          <SelectTrigger className="w-[190px]"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="7">Últimos 7 dias</SelectItem>
            <SelectItem value="30">Últimos 30 dias</SelectItem>
            <SelectItem value="90">Últimos 90 dias</SelectItem>
            <SelectItem value="month">Mês corrente</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {isLoading || !t ? (
        <div className="text-center py-12 text-muted-foreground">Carregando indicadores...</div>
      ) : (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <Kpi icon={Users} label="Acesso liberado" value={t.withAccess} hint={`de ${t.members} membros · ${adoption.toFixed(1)}% de adoção`} progress={adoption} />
            <Kpi icon={LogIn} label="Já acessaram" value={t.everLogged} hint={`${t.withAccess - t.everLogged} nunca acessaram`} />
            <Kpi icon={Activity} label="Ativos (30 dias)" value={t.active30} hint={`${t.active7} nos últimos 7 dias`} />
            <Kpi icon={BellRing} label="Push habilitado" value={t.pushMembers} hint={`${t.pushDevices} dispositivos registrados`} />
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            <Card>
              <CardHeader><CardTitle className="text-base">Evolução nos últimos 12 meses</CardTitle></CardHeader>
              <CardContent>
                <div className="h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={data.monthly}>
                      <CartesianGrid strokeDasharray="3 3" className="opacity-30" />
                      <XAxis dataKey="month" fontSize={11} />
                      <YAxis fontSize={11} allowDecimals={false} />
                      <Tooltip />
                      <Legend />
                      <Bar dataKey="liberados" name="Acessos liberados" fill="hsl(var(--primary))" radius={[4, 4, 0, 0]} />
                      <Bar dataKey="acessos" name="Últimos acessos" fill="hsl(var(--muted-foreground))" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader><CardTitle className="text-base">Uso por funcionalidade no período</CardTitle></CardHeader>
              <CardContent>
                <div className="h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={data.usage} layout="vertical" margin={{ left: 40 }}>
                      <CartesianGrid strokeDasharray="3 3" className="opacity-30" />
                      <XAxis type="number" fontSize={11} allowDecimals={false} />
                      <YAxis type="category" dataKey="feature" fontSize={11} width={130} />
                      <Tooltip />
                      <Bar dataKey="total" name="Registros" fill="hsl(var(--primary))" radius={[0, 4, 4, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </CardContent>
            </Card>
          </div>

          <Card>
            <CardHeader className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
              <CardTitle className="text-base">Cooperados ({filtered.length})</CardTitle>
              <div className="flex flex-wrap gap-2">
                <Input placeholder="Buscar por nome ou CPF" value={search} onChange={(e) => setSearch(e.target.value)} className="w-[220px]" />
                <Select value={situation} onValueChange={setSituation}>
                  <SelectTrigger className="w-[170px]"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">Todas as situações</SelectItem>
                    <SelectItem value="ativo">Ativo</SelectItem>
                    <SelectItem value="inativo">Inativo</SelectItem>
                    <SelectItem value="nunca_acessou">Nunca acessou</SelectItem>
                    <SelectItem value="sem_acesso">Sem acesso</SelectItem>
                  </SelectContent>
                </Select>
                <Button variant="outline" onClick={handleExport}><Download className="h-4 w-4 mr-2" />Exportar</Button>
              </div>
            </CardHeader>
            <CardContent className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Matrícula</TableHead>
                    <TableHead>Nome</TableHead>
                    <TableHead>Situação</TableHead>
                    <TableHead>Último acesso</TableHead>
                    <TableHead>Push</TableHead>
                    <TableHead className="text-right">Lançamentos</TableHead>
                    <TableHead className="text-right">Adesões</TableHead>
                    <TableHead className="text-right">Produções</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filtered.map((r) => (
                    <TableRow key={r.id}>
                      <TableCell className="font-mono text-xs">{r.registration_number ? formatRegistration(r.registration_number) : '—'}</TableCell>
                      <TableCell className="font-medium">{r.name}</TableCell>
                      <TableCell>
                        <Badge variant={SITUATIONS[r.situation].variant}>{SITUATIONS[r.situation].label}</Badge>
                        {r.situation === 'inativo' && r.daysSinceLogin !== null && (
                          <span className="text-xs text-muted-foreground ml-2">há {r.daysSinceLogin} dias</span>
                        )}
                      </TableCell>
                      <TableCell className="text-sm">{fmtDate(r.app_last_login_at)}</TableCell>
                      <TableCell>{r.push_enabled ? <Badge variant="outline">Sim</Badge> : <span className="text-muted-foreground text-sm">—</span>}</TableCell>
                      <TableCell className="text-right">{r.entries}</TableCell>
                      <TableCell className="text-right">{r.adhesions}</TableCell>
                      <TableCell className="text-right">{r.productions}</TableCell>
                    </TableRow>
                  ))}
                  {filtered.length === 0 && (
                    <TableRow><TableCell colSpan={8} className="text-center py-8 text-muted-foreground">Nenhum cooperado encontrado</TableCell></TableRow>
                  )}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
};

export default MemberAppMonitoring;
