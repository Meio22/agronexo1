import { Link } from 'react-router-dom';
import React, { useEffect, useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Building2, Users, Package, FileText, BarChart3, TrendingUp } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid } from 'recharts';

interface Metrics {
  totals: {
    organizations: number;
    organizations_active: number;
    members: number;
    productions: number;
    production_volume: number;
    contracts: number;
    master_users: number;
  };
  by_organization: Array<{
    id: string; name: string; is_active: boolean;
    total_members: number; total_productions: number;
    production_volume: number; total_contracts: number;
  }>;
  monthly_productions: Array<{ month: string; productions: number; volume: number }>;
}

const Kpi = ({ icon: Icon, label, value, hint }: any) => (
  <Card>
    <CardContent className="p-4">
      <div className="flex items-center justify-between">
        <div>
          <p className="text-xs text-muted-foreground uppercase tracking-wide">{label}</p>
          <p className="text-2xl font-bold mt-1">{value}</p>
          {hint && <p className="text-xs text-muted-foreground mt-1">{hint}</p>}
        </div>
        <div className="h-10 w-10 rounded-lg bg-primary/10 flex items-center justify-center">
          <Icon className="h-5 w-5 text-primary" />
        </div>
      </div>
    </CardContent>
  </Card>
);

const GestorMonitoramento = () => {
  const [data, setData] = useState<Metrics | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
      const { data: res, error } = await supabase.rpc('get_system_metrics');
      if (error) {
        toast.error('Erro ao carregar métricas');
      } else {
        setData(res as any);
      }
      setLoading(false);
    })();
  }, []);

  if (loading) return <div className="text-center py-12 text-muted-foreground">Carregando indicadores...</div>;
  if (!data) return <div className="text-center py-12 text-muted-foreground">Sem dados disponíveis.</div>;

  const t = data.totals;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold flex items-center gap-2"><BarChart3 className="h-6 w-6" /> Monitoramento do Sistema</h1>
        <p className="text-sm text-muted-foreground">Indicadores consolidados de uso e adesão das cooperativas.</p>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <Kpi icon={Building2} label="Cooperativas" value={t.organizations} hint={`${t.organizations_active} ativas`} />
        <Kpi icon={Users} label="Total de Membros" value={t.members.toLocaleString('pt-BR')} />
        <Kpi icon={Package} label="Produções Registradas" value={t.productions.toLocaleString('pt-BR')} hint={`Volume: ${Number(t.production_volume).toLocaleString('pt-BR')}`} />
        <Kpi icon={FileText} label="Contratos Registrados" value={t.contracts.toLocaleString('pt-BR')} />
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base"><TrendingUp className="h-4 w-4" />Produções nos últimos 12 meses</CardTitle>
        </CardHeader>
        <CardContent>
          {data.monthly_productions.length === 0 ? (
            <div className="text-center py-8 text-muted-foreground text-sm">Sem dados no período</div>
          ) : (
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data.monthly_productions}>
                  <CartesianGrid strokeDasharray="3 3" className="opacity-30" />
                  <XAxis dataKey="month" fontSize={12} />
                  <YAxis fontSize={12} />
                  <Tooltip />
                  <Bar dataKey="productions" name="Produções" fill="hsl(var(--primary))" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle className="text-base">Detalhes por Cooperativa</CardTitle></CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Cooperativa</TableHead>
                <TableHead className="text-right">Membros</TableHead>
                <TableHead className="text-right">Produções</TableHead>
                <TableHead className="text-right">Volume</TableHead>
                <TableHead className="text-right">Contratos</TableHead>
                <TableHead>Status</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {data.by_organization.map((o) => (
                <TableRow key={o.id}>
                  <TableCell className="font-medium"><Link className="hover:underline text-primary" to={`/gestor/organizacoes/${o.id}`}>{o.name}</Link></TableCell>
                  <TableCell className="text-right">{Number(o.total_members).toLocaleString('pt-BR')}</TableCell>
                  <TableCell className="text-right">{Number(o.total_productions).toLocaleString('pt-BR')}</TableCell>
                  <TableCell className="text-right">{Number(o.production_volume).toLocaleString('pt-BR')}</TableCell>
                  <TableCell className="text-right">{Number(o.total_contracts).toLocaleString('pt-BR')}</TableCell>
                  <TableCell><Badge variant={o.is_active ? 'default' : 'secondary'}>{o.is_active ? 'Ativa' : 'Inativa'}</Badge></TableCell>
                </TableRow>
              ))}
              {data.by_organization.length === 0 && (
                <TableRow><TableCell colSpan={6} className="text-center py-8 text-muted-foreground">Nenhuma cooperativa cadastrada</TableCell></TableRow>
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
};

export default GestorMonitoramento;
