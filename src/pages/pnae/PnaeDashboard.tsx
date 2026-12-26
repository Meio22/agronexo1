import { invokePnae } from '@/lib/pnaeDb';
import React from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { supabase } from '@/integrations/supabase/client';
import { FileText, DollarSign, Truck, Users } from 'lucide-react';
import { format } from 'date-fns';
import { useQuery } from '@tanstack/react-query';
import { usePnaeAuth } from '@/contexts/PnaeAuthContext';

const PnaeDashboard = () => {
  const { pnaeUser } = usePnaeAuth();

  const { data, isLoading } = useQuery({
    queryKey: ['pnae-dashboard', pnaeUser?.prefeitura_id],
    queryFn: async () => {
      const { data, error } = await invokePnae('pnae-execucao', {
        body: { action: 'dashboard', prefeitura_id: pnaeUser?.prefeitura_id },
      });
      if (error) throw error;
      return data;
    },
    enabled: !!pnaeUser?.prefeitura_id,
  });

  const metrics = {
    cooperativasHomologadas: data?.cooperativasHomologadas || 0,
    cooperativasPendentes: data?.cooperativasPendentes || 0,
    editaisAtivos: data?.editaisAtivos || 0,
    totalInvestido: data?.totalInvestido || 0,
    entregasMes: data?.entregasMes || 0,
  };
  const recentEditais = data?.recentEditais || [];
  const recentPropostas = data?.recentPropostas || [];

  const statusBadge = (status: string) => {
    const map: Record<string, { variant: 'default' | 'secondary' | 'destructive' | 'outline'; label: string }> = {
      aberto: { variant: 'default', label: 'Aberto' },
      rascunho: { variant: 'secondary', label: 'Rascunho' },
      encerrado: { variant: 'destructive', label: 'Encerrado' },
      em_analise: { variant: 'outline', label: 'Em Análise' },
      enviada: { variant: 'outline', label: 'Enviada' },
      aprovada: { variant: 'default', label: 'Aprovada' },
      rejeitada: { variant: 'destructive', label: 'Rejeitada' },
    };
    const config = map[status] || { variant: 'secondary' as const, label: status };
    return <Badge variant={config.variant}>{config.label}</Badge>;
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Hub PNAE</h1>
        <p className="text-muted-foreground">Painel de gestão de compras públicas — alimentação escolar</p>
      </div>

      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Cooperativas Homologadas</CardTitle>
            <Users className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{metrics.cooperativasHomologadas}</div>
            <p className="text-xs text-muted-foreground">{metrics.cooperativasPendentes} pendentes de análise</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Editais Ativos</CardTitle>
            <FileText className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{metrics.editaisAtivos}</div>
            <p className="text-xs text-muted-foreground">Chamadas públicas abertas</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Total Investido</CardTitle>
            <DollarSign className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              {metrics.totalInvestido.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}
            </div>
            <p className="text-xs text-muted-foreground">Via contratos PNAE</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Entregas no Mês</CardTitle>
            <Truck className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{metrics.entregasMes.toLocaleString('pt-BR')} kg</div>
            <p className="text-xs text-muted-foreground">Alimentos entregues</p>
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Editais Recentes</CardTitle>
          </CardHeader>
          <CardContent>
            {recentEditais.length === 0 ? (
              <p className="text-sm text-muted-foreground">Nenhum edital cadastrado.</p>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Título</TableHead>
                    <TableHead>Fechamento</TableHead>
                    <TableHead>Status</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {recentEditais.map((e: any) => (
                    <TableRow key={e.id}>
                      <TableCell className="font-medium">{e.titulo}</TableCell>
                      <TableCell>{e.data_fechamento ? format(new Date(e.data_fechamento), 'dd/MM/yyyy') : '—'}</TableCell>
                      <TableCell>{statusBadge(e.status)}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Propostas Recentes</CardTitle>
          </CardHeader>
          <CardContent>
            {recentPropostas.length === 0 ? (
              <p className="text-sm text-muted-foreground">Nenhuma proposta recebida.</p>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Cooperativa</TableHead>
                    <TableHead>Edital</TableHead>
                    <TableHead>Status</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {recentPropostas.map((p: any) => (
                    <TableRow key={p.id}>
                      <TableCell className="font-medium">{p.pnae_cooperativas?.nome || '—'}</TableCell>
                      <TableCell>{p.pnae_editais?.titulo || '—'}</TableCell>
                      <TableCell>{statusBadge(p.status)}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
};

export default PnaeDashboard;
