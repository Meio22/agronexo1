import React, { useState } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { BarChart3, FileText, TrendingUp, ClipboardList } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer, PieChart as RechartsPieChart, Cell, Pie, BarChart, Bar, ComposedChart, Area } from 'recharts';
import { format, startOfMonth, endOfMonth, subMonths, eachMonthOfInterval } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { AccountabilityReport } from './AccountabilityReport';
import { useOrganizationId } from '@/hooks/useOrganizationId';

export const ReportsTab = () => {
  const [selectedPeriod, setSelectedPeriod] = useState('current_month');
  const [selectedProject, setSelectedProject] = useState('all');
  const [selectedAccountHolder, setSelectedAccountHolder] = useState('all');
  const [customStartDate, setCustomStartDate] = useState('');
  const [customEndDate, setCustomEndDate] = useState('');
  const organizationId = useOrganizationId();

  const { data: projects = [], isError: projectsError } = useQuery({
    queryKey: ['projects'],
    queryFn: async () => {
      const { data, error } = await supabase.from('projects').select('id, name').order('name');
      if (error) throw error;
      return data || [];
    }
  });

  const { data: bankAccounts = [] } = useQuery({
    queryKey: ['bank-accounts', organizationId],
    queryFn: async () => {
      if (!organizationId) return [];
      const { data, error } = await supabase.from('bank_accounts').select('id, account_holder').eq('organization_id', organizationId).order('account_holder');
      if (error) throw error;
      return data || [];
    },
    enabled: !!organizationId
  });

  const accountHolders = React.useMemo(() => {
    const holders = new Set<string>();
    bankAccounts.forEach((account: any) => {
      if (account.account_holder) {
        holders.add(account.account_holder);
      }
    });
    return Array.from(holders).sort();
  }, [bankAccounts]);

  const getPeriodDates = () => {
    const now = new Date();
    switch (selectedPeriod) {
      case 'current_month':
        return {
          start: startOfMonth(now),
          end: endOfMonth(now)
        };
      case 'last_month':
        const lastMonth = subMonths(now, 1);
        return {
          start: startOfMonth(lastMonth),
          end: endOfMonth(lastMonth)
        };
      case 'last_3_months':
        return {
          start: startOfMonth(subMonths(now, 2)),
          end: endOfMonth(now)
        };
      case 'custom':
        return {
          start: customStartDate ? new Date(customStartDate) : startOfMonth(now),
          end: customEndDate ? new Date(customEndDate) : endOfMonth(now)
        };
      default:
        return {
          start: startOfMonth(now),
          end: endOfMonth(now)
        };
    }
  };

  const { start: startDate, end: endDate } = getPeriodDates();

  const { data: inflowsData = [], isError: inflowsError } = useQuery({
    queryKey: ['report-inflows', startDate, endDate, selectedProject, selectedAccountHolder],
    queryFn: async () => {
      let query = supabase
        .from('cash_inflows')
        .select(`
          *,
          revenue_types(name),
          projects(name),
          bank_accounts(account_holder)
        `)
        .gte('receipt_date', format(startDate, 'yyyy-MM-dd'))
        .lte('receipt_date', format(endDate, 'yyyy-MM-dd'));
      
      if (selectedProject !== 'all') {
        query = query.eq('project_id', selectedProject);
      }
      
      const { data, error } = await query;
      if (error) throw error;
      return (data || []).filter((item: any) =>
        selectedAccountHolder === 'all' || item.bank_accounts?.account_holder === selectedAccountHolder
      );
    }
  });

  const { data: outflowsData = [], isError: outflowsError } = useQuery({
    queryKey: ['report-outflows', startDate, endDate, selectedProject, selectedAccountHolder],
    queryFn: async () => {
      let query = supabase
        .from('cash_outflows')
        .select(`
          *,
          expense_types(name),
          projects(name),
          bank_accounts(account_holder)
        `)
        .gte('payment_date', format(startDate, 'yyyy-MM-dd'))
        .lte('payment_date', format(endDate, 'yyyy-MM-dd'));
      
      if (selectedProject !== 'all') {
        query = query.eq('project_id', selectedProject);
      }
      
      const { data, error } = await query;
      if (error) throw error;
      return (data || []).filter((item: any) =>
        selectedAccountHolder === 'all' || item.bank_accounts?.account_holder === selectedAccountHolder
      );
    }
  });

  // Query para dados históricos mensais (últimos 12 meses para evolução)
  const { data: monthlyEvolutionData = [] } = useQuery({
    queryKey: ['monthly-evolution', selectedProject, selectedAccountHolder],
    queryFn: async () => {
      const now = new Date();
      const twelveMonthsAgo = subMonths(startOfMonth(now), 11);
      
      let inflowsQuery = supabase
        .from('cash_inflows')
        .select('receipt_date, amount, project_id, projects(name), bank_accounts(account_holder)')
        .gte('receipt_date', format(twelveMonthsAgo, 'yyyy-MM-dd'))
        .lte('receipt_date', format(endOfMonth(now), 'yyyy-MM-dd'));

      let outflowsQuery = supabase
        .from('cash_outflows')
        .select('payment_date, amount, project_id, projects(name), bank_accounts(account_holder)')
        .gte('payment_date', format(twelveMonthsAgo, 'yyyy-MM-dd'))
        .lte('payment_date', format(endOfMonth(now), 'yyyy-MM-dd'));

      const [inflowsRes, outflowsRes] = await Promise.all([inflowsQuery, outflowsQuery]);
      
      if (inflowsRes.error) throw inflowsRes.error;
      if (outflowsRes.error) throw outflowsRes.error;

      const inflowsEvolution = (inflowsRes.data || []).filter((item: any) =>
        selectedAccountHolder === 'all' || item.bank_accounts?.account_holder === selectedAccountHolder
      );
      const outflowsEvolution = (outflowsRes.data || []).filter((item: any) =>
        selectedAccountHolder === 'all' || item.bank_accounts?.account_holder === selectedAccountHolder
      );

      // Gerar array de meses
      const months = eachMonthOfInterval({
        start: twelveMonthsAgo,
        end: now
      });

      // Agrupar por mês e projeto
      const monthlyData = months.map(month => {
        const monthKey = format(month, 'yyyy-MM');
        const monthLabel = format(month, 'MMM/yy', { locale: ptBR });

        // Filtrar dados do mês
        const monthInflows = inflowsEvolution.filter((item: any) => 
          format(new Date(item.receipt_date), 'yyyy-MM') === monthKey
        );
        const monthOutflows = outflowsEvolution.filter((item: any) => 
          format(new Date(item.payment_date), 'yyyy-MM') === monthKey
        );

        // Calcular totais gerais
        const totalInflows = monthInflows.reduce((sum: number, item: any) => sum + Number(item.amount), 0);
        const totalOutflows = monthOutflows.reduce((sum: number, item: any) => sum + Number(item.amount), 0);

        // Agrupar por projeto
        const projectsMap = new Map<string, { inflows: number; outflows: number; name: string }>();
        
        monthInflows.forEach((item: any) => {
          const projectId = item.project_id || 'sem_projeto';
          const projectName = item.projects?.name || 'Sem Projeto';
          if (!projectsMap.has(projectId)) {
            projectsMap.set(projectId, { inflows: 0, outflows: 0, name: projectName });
          }
          projectsMap.get(projectId)!.inflows += Number(item.amount);
        });

        monthOutflows.forEach((item: any) => {
          const projectId = item.project_id || 'sem_projeto';
          const projectName = item.projects?.name || 'Sem Projeto';
          if (!projectsMap.has(projectId)) {
            projectsMap.set(projectId, { inflows: 0, outflows: 0, name: projectName });
          }
          projectsMap.get(projectId)!.outflows += Number(item.amount);
        });

        // Converter para objeto com projetos como chaves
        const projectData: Record<string, number> = {};
        projectsMap.forEach((data, projectId) => {
          projectData[`${data.name}_inflows`] = data.inflows;
          projectData[`${data.name}_outflows`] = data.outflows;
          projectData[`${data.name}_balance`] = data.inflows - data.outflows;
        });

        return {
          month: monthLabel,
          monthKey,
          totalInflows,
          totalOutflows,
          totalBalance: totalInflows - totalOutflows,
          ...projectData
        };
      });

      return monthlyData;
    }
  });

  // Preparar dados para o gráfico de fluxo de caixa
  const cashFlowData = React.useMemo(() => {
    const dataMap = new Map();

    inflowsData.forEach((inflow: any) => {
      const date = format(new Date(inflow.receipt_date), 'yyyy-MM-dd');
      if (!dataMap.has(date)) {
        dataMap.set(date, { date, inflows: 0, outflows: 0 });
      }
      dataMap.get(date).inflows += Number(inflow.amount);
    });

    outflowsData.forEach((outflow: any) => {
      const date = format(new Date(outflow.payment_date), 'yyyy-MM-dd');
      if (!dataMap.has(date)) {
        dataMap.set(date, { date, inflows: 0, outflows: 0 });
      }
      dataMap.get(date).outflows += Number(outflow.amount);
    });

    return Array.from(dataMap.values())
      .sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime())
      .map(item => ({
        ...item,
        net: item.inflows - item.outflows,
        dateFormatted: format(new Date(item.date), 'dd/MM', { locale: ptBR })
      }));
  }, [inflowsData, outflowsData]);

  // Preparar dados para categorias usando os tipos de receita/despesa
  const categoryData = React.useMemo(() => {
    const inflowCategories = inflowsData.reduce((acc: any, item: any) => {
      const category = item.revenue_types?.name || item.origin || 'Sem categoria';
      acc[category] = (acc[category] || 0) + Number(item.amount);
      return acc;
    }, {});

    const outflowCategories = outflowsData.reduce((acc: any, item: any) => {
      const category = item.expense_types?.name || item.destination || 'Sem categoria';
      acc[category] = (acc[category] || 0) + Number(item.amount);
      return acc;
    }, {});

    const inflowData = Object.entries(inflowCategories).map(([name, value]) => ({
      name,
      value,
      type: 'Receita'
    }));

    const outflowData = Object.entries(outflowCategories).map(([name, value]) => ({
      name,
      value,
      type: 'Despesa'
    }));

    return { inflows: inflowData, outflows: outflowData };
  }, [inflowsData, outflowsData]);

  // Dados por projeto
  const projectData = React.useMemo(() => {
    const inflowsByProject = inflowsData.reduce((acc: any, item: any) => {
      const project = item.projects?.name || 'Sem projeto';
      acc[project] = (acc[project] || 0) + Number(item.amount);
      return acc;
    }, {});

    const outflowsByProject = outflowsData.reduce((acc: any, item: any) => {
      const project = item.projects?.name || 'Sem projeto';
      acc[project] = (acc[project] || 0) + Number(item.amount);
      return acc;
    }, {});

    const allProjects = new Set([...Object.keys(inflowsByProject), ...Object.keys(outflowsByProject)]);
    
    return Array.from(allProjects).map(project => ({
      name: project,
      inflows: inflowsByProject[project] || 0,
      outflows: outflowsByProject[project] || 0,
      balance: (inflowsByProject[project] || 0) - (outflowsByProject[project] || 0)
    }));
  }, [inflowsData, outflowsData]);

  const totalInflows = inflowsData.reduce((sum: number, item: any) => sum + Number(item.amount), 0);
  const totalOutflows = outflowsData.reduce((sum: number, item: any) => sum + Number(item.amount), 0);
  const netResult = totalInflows - totalOutflows;

  const COLORS = ['#0088FE', '#00C49F', '#FFBB28', '#FF8042', '#8884D8', '#82CA9D'];

  const generateDREReport = () => {
    const report = {
      periodo: `${format(startDate, 'dd/MM/yyyy')} - ${format(endDate, 'dd/MM/yyyy')}`,
      projeto: selectedProject === 'all' ? 'Todos' : projects.find(p => p.id === selectedProject)?.name,
      receitas: {
        total: totalInflows,
        categorias: categoryData.inflows
      },
      despesas: {
        total: totalOutflows,
        categorias: categoryData.outflows
      },
      resultado: netResult,
      porProjeto: projectData
    };
    console.log('Relatório DRE:', report);
    // Aqui você pode implementar a geração de PDF ou exportação
  };

  return (
    <Tabs defaultValue="general" className="space-y-6">
      <TabsList className="grid w-full grid-cols-2 lg:w-auto lg:inline-grid">
        <TabsTrigger value="general" className="gap-2">
          <BarChart3 className="h-4 w-4" />
          Visão Geral
        </TabsTrigger>
        <TabsTrigger value="accountability" className="gap-2">
          <ClipboardList className="h-4 w-4" />
          Prestação de Contas
        </TabsTrigger>
      </TabsList>

      <TabsContent value="general" className="space-y-6">
      {/* Controles de Período */}
      <Card>
        <CardHeader>
          <CardTitle>Filtros de Relatório</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <Label htmlFor="period">Período</Label>
              <Select value={selectedPeriod} onValueChange={setSelectedPeriod}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="current_month">Mês Atual</SelectItem>
                  <SelectItem value="last_month">Mês Passado</SelectItem>
                  <SelectItem value="last_3_months">Últimos 3 Meses</SelectItem>
                  <SelectItem value="custom">Período Personalizado</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label htmlFor="project">Projeto</Label>
              <Select value={selectedProject} onValueChange={setSelectedProject}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Todos os projetos</SelectItem>
                  {projects.map((project) => (
                    <SelectItem key={project.id} value={project.id}>{project.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label htmlFor="account-holder">Titular da Conta</Label>
              <Select value={selectedAccountHolder} onValueChange={setSelectedAccountHolder}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Todos os titulares</SelectItem>
                  {accountHolders.map((holder) => (
                    <SelectItem key={holder} value={holder}>{holder}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            {selectedPeriod === 'custom' && (
              <>
                <div>
                  <Label htmlFor="start_date">Data Início</Label>
                  <Input
                    id="start_date"
                    type="date"
                    value={customStartDate}
                    onChange={(e) => setCustomStartDate(e.target.value)}
                  />
                </div>
                <div>
                  <Label htmlFor="end_date">Data Fim</Label>
                  <Input
                    id="end_date"
                    type="date"
                    value={customEndDate}
                    onChange={(e) => setCustomEndDate(e.target.value)}
                  />
                </div>
              </>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Cards de Resumo */}
      <div className="grid gap-4 md:grid-cols-3">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Total de Receitas</CardTitle>
            <TrendingUp className="h-4 w-4 text-green-600" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-green-600">
              R$ {totalInflows.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Total de Despesas</CardTitle>
            <TrendingUp className="h-4 w-4 text-red-600 rotate-180" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-red-600">
              R$ {totalOutflows.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Resultado Líquido</CardTitle>
            <BarChart3 className={`h-4 w-4 ${netResult >= 0 ? 'text-green-600' : 'text-red-600'}`} />
          </CardHeader>
          <CardContent>
            <div className={`text-2xl font-bold ${netResult >= 0 ? 'text-green-600' : 'text-red-600'}`}>
              R$ {netResult.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Resumo por Projeto */}
      {selectedProject === 'all' && projectData.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>Resumo por Projeto</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
              {projectData.map((project, index) => (
                <Card key={project.name} className="border">
                  <CardHeader className="pb-2">
                    <CardTitle className="text-sm font-medium">{project.name}</CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-1 text-sm">
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">Receitas:</span>
                      <span className="text-green-600 font-medium">
                        R$ {project.inflows.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">Despesas:</span>
                      <span className="text-red-600 font-medium">
                        R$ {project.outflows.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                      </span>
                    </div>
                    <div className="flex justify-between border-t pt-1">
                      <span className="text-muted-foreground">Saldo:</span>
                      <span className={`font-bold ${project.balance >= 0 ? 'text-green-600' : 'text-red-600'}`}>
                        R$ {project.balance.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                      </span>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Gráfico de Evolução Mensal por Projeto */}
      <Card>
        <CardHeader>
          <CardTitle>Evolução do Fluxo de Caixa - Comparativo Mensal</CardTitle>
          <CardDescription>Últimos 12 meses com visão geral e por projeto</CardDescription>
        </CardHeader>
        <CardContent>
          <ResponsiveContainer width="100%" height={400}>
            <ComposedChart data={monthlyEvolutionData}>
              <CartesianGrid strokeDasharray="3 3" className="stroke-muted" />
              <XAxis dataKey="month" className="text-xs" tick={{ fill: 'hsl(var(--muted-foreground))' }} />
              <YAxis tick={{ fill: 'hsl(var(--muted-foreground))' }}
                tickFormatter={(value) => `R$ ${(value / 1000).toFixed(0)}k`}
                className="text-xs"
              />
              <Tooltip
                formatter={(value: number, name: string) => [
                  `R$ ${value.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}`,
                  name === 'totalInflows' ? 'Receitas' : 
                  name === 'totalOutflows' ? 'Despesas' : 
                  name === 'totalBalance' ? 'Saldo' : name
                ]}
                labelFormatter={(label) => `Mês: ${label}`}
                contentStyle={{ 
                  backgroundColor: 'hsl(var(--background))', 
                  border: '1px solid hsl(var(--border))',
                  borderRadius: '8px'
                }}
              />
              <Legend />
              <Bar dataKey="totalInflows" fill="#10B981" name="Receitas" radius={[4, 4, 0, 0]} />
              <Bar dataKey="totalOutflows" fill="#EF4444" name="Despesas" radius={[4, 4, 0, 0]} />
              <Line 
                type="monotone" 
                dataKey="totalBalance" 
                stroke="#3B82F6" 
                strokeWidth={3} 
                name="Saldo Acumulado"
                dot={{ fill: '#3B82F6', strokeWidth: 2, r: 4 }}
              />
            </ComposedChart>
          </ResponsiveContainer>
        </CardContent>
      </Card>

      {/* Gráfico de Evolução por Projeto */}
      {selectedProject === 'all' && projects.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>Evolução do Saldo por Projeto</CardTitle>
            <CardDescription>Comparativo mensal do saldo (receitas - despesas) de cada projeto</CardDescription>
          </CardHeader>
          <CardContent>
            <ResponsiveContainer width="100%" height={350}>
              <LineChart data={monthlyEvolutionData}>
                <CartesianGrid strokeDasharray="3 3" className="stroke-muted" />
                <XAxis dataKey="month" className="text-xs" tick={{ fill: 'hsl(var(--muted-foreground))' }} />
                <YAxis tick={{ fill: 'hsl(var(--muted-foreground))' }}
                  tickFormatter={(value) => `R$ ${(value / 1000).toFixed(0)}k`}
                  className="text-xs"
                />
                <Tooltip
                  formatter={(value: number, name: string) => [
                    `R$ ${value.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}`,
                    name.replace('_balance', '')
                  ]}
                  labelFormatter={(label) => `Mês: ${label}`}
                  contentStyle={{ 
                    backgroundColor: 'hsl(var(--background))', 
                    border: '1px solid hsl(var(--border))',
                    borderRadius: '8px'
                  }}
                />
                <Legend />
                {projects.map((project, index) => (
                  <Line
                    key={project.id}
                    type="monotone"
                    dataKey={`${project.name}_balance`}
                    stroke={COLORS[index % COLORS.length]}
                    strokeWidth={2}
                    name={project.name}
                    dot={{ fill: COLORS[index % COLORS.length], r: 3 }}
                    connectNulls
                  />
                ))}
              </LineChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
      )}

      {/* Gráfico de Fluxo de Caixa Diário */}
      <Card>
        <CardHeader>
          <CardTitle>Fluxo de Caixa Diário</CardTitle>
          <CardDescription>Movimentações detalhadas no período selecionado</CardDescription>
        </CardHeader>
        <CardContent>
          <ResponsiveContainer width="100%" height={300}>
            <LineChart data={cashFlowData}>
              <CartesianGrid strokeDasharray="3 3" className="stroke-muted" />
              <XAxis dataKey="dateFormatted" tick={{ fill: 'hsl(var(--muted-foreground))' }} />
              <YAxis tick={{ fill: 'hsl(var(--muted-foreground))' }} />
              <Tooltip
                formatter={(value: number) => [
                  `R$ ${value.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}`,
                  ''
                ]}
                contentStyle={{ 
                  backgroundColor: 'hsl(var(--background))', 
                  border: '1px solid hsl(var(--border))',
                  borderRadius: '8px'
                }}
              />
              <Legend />
              <Line type="monotone" dataKey="inflows" stroke="#10B981" name="Receitas" />
              <Line type="monotone" dataKey="outflows" stroke="#EF4444" name="Despesas" />
              <Line type="monotone" dataKey="net" stroke="#3B82F6" name="Resultado" strokeWidth={2} />
            </LineChart>
          </ResponsiveContainer>
        </CardContent>
      </Card>

      {/* Gráficos de Categorias */}
      <div className="grid gap-6 md:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Receitas por Tipo</CardTitle>
          </CardHeader>
          <CardContent>
            <ResponsiveContainer width="100%" height={300}>
              <RechartsPieChart>
                <Pie
                  dataKey="value"
                  data={categoryData.inflows}
                  cx="50%"
                  cy="50%"
                  outerRadius={80}
                  label={(entry: any) => `${entry.name}: R$ ${entry.value.toLocaleString('pt-BR')}`}
                >
                  {categoryData.inflows.map((entry, index) => (
                    <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip
                  formatter={(value: number) => [
                    `R$ ${value.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}`,
                    'Valor'
                  ]}
                />
              </RechartsPieChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Despesas por Tipo</CardTitle>
          </CardHeader>
          <CardContent>
            <ResponsiveContainer width="100%" height={300}>
              <RechartsPieChart>
                <Pie
                  dataKey="value"
                  data={categoryData.outflows}
                  cx="50%"
                  cy="50%"
                  outerRadius={80}
                  label={(entry: any) => `${entry.name}: R$ ${entry.value.toLocaleString('pt-BR')}`}
                >
                  {categoryData.outflows.map((entry, index) => (
                    <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip
                  formatter={(value: number) => [
                    `R$ ${value.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}`,
                    'Valor'
                  ]}
                />
              </RechartsPieChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
      </div>

      {/* Ações de Relatório */}
      <Card>
        <CardHeader>
          <CardTitle>Ações</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="space-y-4">
            <Button onClick={generateDREReport} className="w-full md:w-auto">
              <FileText className="mr-2 h-4 w-4" />
              Gerar Relatório DRE
            </Button>
          </div>
        </CardContent>
      </Card>
      </TabsContent>

      <TabsContent value="accountability">
        <AccountabilityReport />
      </TabsContent>
    </Tabs>
  );
};
