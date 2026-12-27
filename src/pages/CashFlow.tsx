import { useState } from 'react';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { BankAccountsTab } from '@/components/cashflow/BankAccountsTab';
import { CashMovementsTab, MovementFilters } from '@/components/cashflow/CashMovementsTab';
import { AccountsManagementTab } from '@/components/cashflow/AccountsManagementTab';
import { RecurringTab } from '@/components/cashflow/RecurringTab';
import { ReconciliationTab } from '@/components/cashflow/ReconciliationTab';
import { ReportsTab } from '@/components/cashflow/ReportsTab';
import MemberPaymentsTab from '@/components/cashflow/MemberPaymentsTab';
import { CashflowTabWrapper } from '@/components/cashflow/CashflowErrorBoundary';
import { CashflowSummaryCards } from '@/components/cashflow/CashflowSummaryCards';
import { CotasPanel } from '@/components/repasse/CotasPanel';
import { ComprasReceber } from '@/components/repasse/ComprasReceber';
import { RegrasDialog } from '@/components/repasse/RegrasDialog';
import { useRegras } from '@/hooks/useRepasse';
import { useOrganizationId } from '@/hooks/useOrganizationId';
import { Button } from '@/components/ui/button';
import ExportButtons from '@/components/ExportButtons';
import { Repeat, Users, Building2, ArrowRightLeft, FileText, Percent, PiggyBank, ShoppingCart } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { matchesPeriod, monthsBounds } from '@/utils/cashflowFilters';

const toISO = (date: Date) => date.toISOString().split('T')[0];

const defaultFilters = (): MovementFilters => ({
  type: 'all',
  project: 'all',
  accountHolder: 'all',
  startDate: '',
  endDate: '',
  year: String(new Date().getFullYear()),
  months: [],
});

const CashFlow = () => {
  const [activeTab, setActiveTab] = useState(() => (new URLSearchParams(window.location.search).get('aba') === 'quota' ? 'quota' : 'movements'));
  const orgId = useOrganizationId();
  const { data: regras } = useRegras(orgId);
  const [regrasAbertas, setRegrasAbertas] = useState(false);
  const [filters, setFilters] = useState<MovementFilters>(defaultFilters());

  const handleFilterChange = (key: keyof MovementFilters, value: string | string[]) =>
    setFilters((prev) => ({ ...prev, [key]: value }));

  const handleClearFilters = () => setFilters(defaultFilters());

  const selectedProject = filters.project;

  // Período efetivo: filtros informados, meses selecionados ou mês corrente
  const now = new Date();
  const defaultStart = toISO(new Date(now.getFullYear(), now.getMonth(), 1));
  const defaultEnd = toISO(new Date(now.getFullYear(), now.getMonth() + 1, 0));
  const bounds = monthsBounds(filters.year, filters.months);
  const startDate = filters.startDate || bounds?.start || defaultStart;
  const endDate = filters.endDate || bounds?.end || defaultEnd;
  const isCustomPeriod = Boolean(filters.startDate || filters.endDate || filters.months.length > 0);
  const periodLabel = isCustomPeriod ? 'período' : 'mês';


  // Buscar dados de receitas do período
  const { data: inflowsData = [] } = useQuery({
    queryKey: ['cash-inflows-monthly', selectedProject, startDate, endDate, filters.year, filters.months.join(','), filters.accountHolder],
    queryFn: async () => {
      let query = supabase
        .from('cash_inflows')
        .select('amount, receipt_date, project_id, bank_accounts(account_holder)')
        .gte('receipt_date', startDate)
        .lte('receipt_date', endDate);

      if (selectedProject !== 'all') {
        query = query.eq('project_id', selectedProject);
      }

      const { data, error } = await query;
      if (error) throw error;
      return (data || [])
        .filter((row: any) => matchesPeriod(row.receipt_date, { year: filters.year, months: filters.months }))
        .filter((row: any) => filters.accountHolder === 'all' || row.bank_accounts?.account_holder === filters.accountHolder);
    }
  });

  // Buscar dados de despesas do período
  const { data: outflowsData = [] } = useQuery({
    queryKey: ['cash-outflows-monthly', selectedProject, startDate, endDate, filters.year, filters.months.join(','), filters.accountHolder],
    queryFn: async () => {
      let query = supabase
        .from('cash_outflows')
        .select('amount, payment_date, project_id, bank_accounts(account_holder)')
        .gte('payment_date', startDate)
        .lte('payment_date', endDate);

      if (selectedProject !== 'all') {
        query = query.eq('project_id', selectedProject);
      }

      const { data, error } = await query;
      if (error) throw error;
      return (data || [])
        .filter((row: any) => matchesPeriod(row.payment_date, { year: filters.year, months: filters.months }))
        .filter((row: any) => filters.accountHolder === 'all' || row.bank_accounts?.account_holder === filters.accountHolder);
    }
  });


  // Buscar contas a pagar pendentes
  const { data: payablesData = [] } = useQuery({
    queryKey: ['accounts-payable-pending', selectedProject],
    queryFn: async () => {
      let query = supabase
        .from('accounts_payable')
        .select('amount, project_id')
        .eq('status', 'pending');
      
      if (selectedProject !== 'all') {
        query = query.eq('project_id', selectedProject);
      }
      
      const { data, error } = await query;
      if (error) throw error;
      return data || [];
    }
  });

  // Buscar contas a receber pendentes
  const { data: receivablesData = [] } = useQuery({
    queryKey: ['accounts-receivable-pending', selectedProject],
    queryFn: async () => {
      let query = supabase
        .from('accounts_receivable')
        .select('amount, project_id')
        .eq('status', 'pending');
      
      if (selectedProject !== 'all') {
        query = query.eq('project_id', selectedProject);
      }
      
      const { data, error } = await query;
      if (error) throw error;
      return data || [];
    }
  });

  // Queries para dados de exportação
  const { data: bankAccountsData = [] } = useQuery({
    queryKey: ['bank-accounts-export'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('bank_accounts')
        .select('*, projects(name)')
        .order('created_at', { ascending: false });
      if (error) throw error;
      return data || [];
    }
  });

  const { data: allInflowsData = [] } = useQuery({
    queryKey: ['cash-inflows-export'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('cash_inflows')
        .select(`
          *,
          bank_accounts(bank_name, account_holder),
          members(name),
          projects(name)
        `)
        .order('receipt_date', { ascending: false });
      if (error) throw error;
      return data || [];
    }
  });

  const { data: allOutflowsData = [] } = useQuery({
    queryKey: ['cash-outflows-export'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('cash_outflows')
        .select(`
          *,
          bank_accounts(bank_name, account_holder),
          members(name),
          projects(name)
        `)
        .order('payment_date', { ascending: false });
      if (error) throw error;
      return data || [];
    }
  });

  // Aplicar filtros de titular e tipo (os demais já vão na query)
  const matchesHolder = (item: any) =>
    filters.accountHolder === 'all' || item.bank_accounts?.account_holder === filters.accountHolder;

  const monthlyInflows = filters.type === 'outflow'
    ? 0
    : inflowsData.filter(matchesHolder).reduce((sum, item: any) => sum + Number(item.amount || 0), 0);
  const monthlyOutflows = filters.type === 'inflow'
    ? 0
    : outflowsData.filter(matchesHolder).reduce((sum, item: any) => sum + Number(item.amount || 0), 0);
  const totalCash = monthlyInflows - monthlyOutflows;
  const totalPayable = payablesData.reduce((sum, item) => sum + Number(item.amount || 0), 0);
  const totalReceivable = receivablesData.reduce((sum, item) => sum + Number(item.amount || 0), 0);
  const projectedBalance = totalCash + totalReceivable - totalPayable;


  const getExportData = () => {
    switch (activeTab) {
      case 'accounts':
        return {
          data: bankAccountsData.map((account: any) => ({
            bank_name: account.bank_name,
            bank_number: account.bank_number || '-',
            agency: account.agency,
            account_number: account.account_number,
            account_holder: account.account_holder,
            project: account.projects?.name || '-',
            account_purpose: account.account_purpose,
            created_at: account.created_at
          })),
          options: {
            title: 'Relatório de Contas Bancárias',
            filename: 'contas-bancarias',
            columns: [
              { header: 'Banco', dataKey: 'bank_name', width: 25 },
              { header: 'Código', dataKey: 'bank_number', width: 15 },
              { header: 'Agência', dataKey: 'agency', width: 15 },
              { header: 'Conta', dataKey: 'account_number', width: 20 },
              { header: 'Titular', dataKey: 'account_holder', width: 30 },
              { header: 'Projeto', dataKey: 'project', width: 25 },
              { header: 'Finalidade', dataKey: 'account_purpose', width: 25 },
              { header: 'Criado em', dataKey: 'created_at', width: 20 }
            ]
          }
        };
      case 'movements':
        const movements = [
          ...allInflowsData.map((inflow: any) => ({
            type: 'Receita',
            date: inflow.receipt_date,
            origin: inflow.origin,
            description: inflow.description,
            amount: inflow.amount,
            payment_method: inflow.payment_method,
            project: inflow.projects?.name || '-',
            bank_account: inflow.bank_accounts?.bank_name || '-',
            member: inflow.members?.name || '-'
          })),
          ...allOutflowsData.map((outflow: any) => ({
            type: 'Despesa',
            date: outflow.payment_date,
            origin: outflow.destination,
            description: outflow.description,
            amount: outflow.amount,
            payment_method: outflow.payment_method,
            project: outflow.projects?.name || '-',
            bank_account: outflow.bank_accounts?.bank_name || '-',
            member: outflow.members?.name || '-'
          }))
        ].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());

        return {
          data: movements,
          options: {
            title: 'Relatório de Movimentações',
            filename: 'movimentacoes',
            columns: [
              { header: 'Tipo', dataKey: 'type', width: 15 },
              { header: 'Data', dataKey: 'date', width: 20 },
              { header: 'Origem/Destino', dataKey: 'origin', width: 25 },
              { header: 'Descrição', dataKey: 'description', width: 35 },
              { header: 'Valor', dataKey: 'amount', width: 20 },
              { header: 'Método', dataKey: 'payment_method', width: 20 },
              { header: 'Projeto', dataKey: 'project', width: 25 },
              { header: 'Conta', dataKey: 'bank_account', width: 25 }
            ]
          }
        };
      default:
        return {
          data: [],
          options: {
            title: 'Relatório',
            filename: 'relatorio',
            columns: []
          }
        };
    }
  };

  const exportData = getExportData();

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Fluxo de Caixa</h1>
          <p className="text-muted-foreground">
            Gerencie contas bancárias, movimentações, contas a pagar/receber e reconciliação financeira
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-4">
          <Button variant="outline" disabled={!regras} onClick={() => setRegrasAbertas(true)}>
            <Percent className="mr-2 h-4 w-4" /> Taxa e valor da cota
          </Button>
          <ExportButtons
            data={exportData.data}
            exportOptions={exportData.options}
          />
        </div>
      </div>

      <CashflowSummaryCards
        periodLabel={periodLabel}
        inflows={monthlyInflows}
        outflows={monthlyOutflows}
        balance={totalCash}
        receivable={totalReceivable}
        payable={totalPayable}
        projectedBalance={projectedBalance}
      />


      <Tabs value={activeTab} className="space-y-4" onValueChange={setActiveTab}>
        <TabsList className="flex flex-wrap h-auto gap-1">
          <TabsTrigger value="movements" className="flex items-center gap-1">
            <ArrowRightLeft className="h-4 w-4" />
            Movimentações
          </TabsTrigger>
          <TabsTrigger value="accounts-management" className="flex items-center gap-1">
            <FileText className="h-4 w-4" />
            Contas
          </TabsTrigger>
          <TabsTrigger value="accounts" className="flex items-center gap-1">
            <Building2 className="h-4 w-4" />
            Contas Bancárias
          </TabsTrigger>
          <TabsTrigger value="member-payments" className="flex items-center gap-1">
            <Users className="h-4 w-4" />
            Pagamentos
          </TabsTrigger>
          <TabsTrigger value="recurring" className="flex items-center gap-1">
            <Repeat className="h-4 w-4" />
            Recorrentes
          </TabsTrigger>
          <TabsTrigger value="reconciliation">Reconciliação</TabsTrigger>
          <TabsTrigger value="reports">Relatórios</TabsTrigger>
          <TabsTrigger value="quota" className="flex items-center gap-1">
            <PiggyBank className="h-4 w-4" />
            Cota Parte
          </TabsTrigger>
          <TabsTrigger value="group-purchases" className="flex items-center gap-1">
            <ShoppingCart className="h-4 w-4" />
            Compras coletivas
          </TabsTrigger>
        </TabsList>
        
        <TabsContent value="movements">
          <CashflowTabWrapper tabName="Movimentações">
            <CashMovementsTab filters={filters} onFilterChange={handleFilterChange} onClearFilters={handleClearFilters} />
          </CashflowTabWrapper>
        </TabsContent>
        
        <TabsContent value="accounts-management">
          <CashflowTabWrapper tabName="Contas">
            <AccountsManagementTab />
          </CashflowTabWrapper>
        </TabsContent>
        
        <TabsContent value="accounts">
          <CashflowTabWrapper tabName="Contas Bancárias">
            <BankAccountsTab />
          </CashflowTabWrapper>
        </TabsContent>
        
        <TabsContent value="member-payments">
          <CashflowTabWrapper tabName="Pagamentos">
            <MemberPaymentsTab />
          </CashflowTabWrapper>
        </TabsContent>
        
        <TabsContent value="recurring">
          <CashflowTabWrapper tabName="Recorrentes">
            <RecurringTab />
          </CashflowTabWrapper>
        </TabsContent>
        
        <TabsContent value="reconciliation">
          <CashflowTabWrapper tabName="Reconciliação">
            <ReconciliationTab />
          </CashflowTabWrapper>
        </TabsContent>
        
        <TabsContent value="reports">
          <CashflowTabWrapper tabName="Relatórios">
            <ReportsTab />
          </CashflowTabWrapper>
        </TabsContent>

        <TabsContent value="quota">
          <CashflowTabWrapper tabName="Cota Parte">
            <CotasPanel />
          </CashflowTabWrapper>
        </TabsContent>

        <TabsContent value="group-purchases">
          <CashflowTabWrapper tabName="Compras coletivas">
            <ComprasReceber />
          </CashflowTabWrapper>
        </TabsContent>
      </Tabs>
      {regrasAbertas && regras && orgId && <RegrasDialog org={orgId} regras={regras} onClose={() => setRegrasAbertas(false)} />}
    </div>
  );
};

export default CashFlow;
