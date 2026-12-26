import React, { useState } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { FileText, Paperclip, Download, AlertCircle, CheckCircle } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { startOfMonth, endOfMonth, subMonths } from 'date-fns';
import { toast } from 'sonner';
import { generateAccountabilityPDF } from '@/utils/accountabilityPrint';
import { CashflowAttachmentsModal } from './CashflowAttachmentsModal';
import { formatDateBR, formatDateForInput, getCurrentDateBR } from '@/utils/dateUtils';

export const AccountabilityReport = () => {
  const [selectedProject, setSelectedProject] = useState('');
  const [selectedBankAccount, setSelectedBankAccount] = useState('');
  const [startDate, setStartDate] = useState(formatDateForInput(startOfMonth(subMonths(getCurrentDateBR(), 1))));
  const [attachmentsModal, setAttachmentsModal] = useState<{
    isOpen: boolean;
    movementId: string;
    movementType: 'inflow' | 'outflow';
    movementDescription: string;
  }>({ isOpen: false, movementId: '', movementType: 'inflow', movementDescription: '' });
  const [endDate, setEndDate] = useState(formatDateForInput(endOfMonth(subMonths(getCurrentDateBR(), 1))));
  const [isGenerating, setIsGenerating] = useState(false);

  const hasFilter = !!selectedProject || !!selectedBankAccount;

  const { data: projects = [] } = useQuery({
    queryKey: ['projects-accountability'],
    queryFn: async () => {
      const { data, error } = await supabase.from('projects').select('id, name').order('name');
      if (error) throw error;
      return data || [];
    }
  });

  const { data: bankAccounts = [] } = useQuery({
    queryKey: ['bank-accounts-accountability'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('bank_accounts')
        .select('id, bank_name, account_number, account_holder, agency')
        .order('bank_name');
      if (error) throw error;
      return data || [];
    }
  });

  const { data: inflowsData = [], isLoading: loadingInflows } = useQuery({
    queryKey: ['accountability-inflows', selectedProject, selectedBankAccount, startDate, endDate],
    queryFn: async () => {
      if (!hasFilter) return [];
      
      let query = supabase
        .from('cash_inflows')
        .select(`
          id, receipt_date, origin, description, amount, payment_method,
          revenue_types(name)
        `)
        .gte('receipt_date', startDate)
        .lte('receipt_date', endDate)
        .order('receipt_date', { ascending: true });
      
      if (selectedProject) query = query.eq('project_id', selectedProject);
      if (selectedBankAccount) query = query.eq('bank_account_id', selectedBankAccount);

      const { data: inflows, error } = await query;
      if (error) throw error;

      // Fetch attachments for each inflow
      const inflowIds = (inflows || []).map(i => i.id);
      let attachments: any[] = [];
      
      if (inflowIds.length > 0) {
        const { data } = await supabase
          .from('cashflow_attachments')
          .select('id, file_name, file_type, file_path, inflow_id')
          .in('inflow_id', inflowIds);
        attachments = data || [];
      }

      return (inflows || []).map(inflow => ({
        ...inflow,
        attachments: attachments.filter(a => a.inflow_id === inflow.id)
      }));
    },
    enabled: hasFilter
  });

  const { data: outflowsData = [], isLoading: loadingOutflows } = useQuery({
    queryKey: ['accountability-outflows', selectedProject, selectedBankAccount, startDate, endDate],
    queryFn: async () => {
      if (!hasFilter) return [];
      
      let query = supabase
        .from('cash_outflows')
        .select(`
          id, payment_date, destination, beneficiary, description, amount, payment_method,
          expense_types(name)
        `)
        .gte('payment_date', startDate)
        .lte('payment_date', endDate)
        .order('payment_date', { ascending: true });
      
      if (selectedProject) query = query.eq('project_id', selectedProject);
      if (selectedBankAccount) query = query.eq('bank_account_id', selectedBankAccount);

      const { data: outflows, error } = await query;
      if (error) throw error;

      // Fetch attachments for each outflow
      const outflowIds = (outflows || []).map(o => o.id);
      let attachments: any[] = [];
      
      if (outflowIds.length > 0) {
        const { data } = await supabase
          .from('cashflow_attachments')
          .select('id, file_name, file_type, file_path, outflow_id')
          .in('outflow_id', outflowIds);
        attachments = data || [];
      }

      return (outflows || []).map(outflow => ({
        ...outflow,
        attachments: attachments.filter(a => a.outflow_id === outflow.id)
      }));
    },
    enabled: hasFilter
  });

  const totalInflows = inflowsData.reduce((sum, item) => sum + Number(item.amount), 0);
  const totalOutflows = outflowsData.reduce((sum, item) => sum + Number(item.amount), 0);
  const balance = totalInflows - totalOutflows;
  const totalAttachments = inflowsData.reduce((sum, item) => sum + item.attachments.length, 0) +
    outflowsData.reduce((sum, item) => sum + item.attachments.length, 0);

  const formatCurrency = (value: number) => {
    return `R$ ${value.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}`;
  };

  const formatDate = (dateStr: string) => {
    return formatDateBR(dateStr);
  };

  const handleGeneratePDF = async () => {
    if (!hasFilter) {
      toast.error('Selecione um projeto ou conta bancária para gerar o relatório');
      return;
    }

    const projectName = selectedProject 
      ? projects.find(p => p.id === selectedProject)?.name || 'Projeto'
      : 'Todos os Projetos';
    
    const bankAccount = selectedBankAccount 
      ? bankAccounts.find(b => b.id === selectedBankAccount) 
      : null;
    const bankAccountName = bankAccount 
      ? `${bankAccount.bank_name} - Ag: ${bankAccount.agency} / CC: ${bankAccount.account_number} (${bankAccount.account_holder})`
      : undefined;

    setIsGenerating(true);
    try {
      await generateAccountabilityPDF({
        projectName,
        bankAccountName,
        periodStart: new Date(startDate),
        periodEnd: new Date(endDate),
        inflows: inflowsData,
        outflows: outflowsData,
        totalInflows,
        totalOutflows,
        balance,
        totalAttachments
      });
      toast.success('Relatório PDF gerado com sucesso!');
    } catch (error) {
      console.error('Erro ao gerar PDF:', error);
      toast.error('Erro ao gerar o relatório PDF');
    } finally {
      setIsGenerating(false);
    }
  };

  const isLoading = loadingInflows || loadingOutflows;

  return (
    <div className="space-y-6">
      {/* Filters */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <FileText className="h-5 w-5" />
            Prestação de Contas
          </CardTitle>
          <CardDescription>
            Gere relatórios detalhados de receitas e despesas por projeto e/ou conta bancária, incluindo comprovantes anexados
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 md:grid-cols-5 gap-4">
            <div>
              <Label htmlFor="project">Projeto</Label>
              <Select value={selectedProject} onValueChange={setSelectedProject}>
                <SelectTrigger>
                  <SelectValue placeholder="Todos os projetos" />
                </SelectTrigger>
                <SelectContent>
                  {projects.map((project) => (
                    <SelectItem key={project.id} value={project.id}>
                      {project.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label htmlFor="bank_account">Conta Bancária</Label>
              <Select value={selectedBankAccount} onValueChange={setSelectedBankAccount}>
                <SelectTrigger>
                  <SelectValue placeholder="Todas as contas" />
                </SelectTrigger>
                <SelectContent>
                  {bankAccounts.map((account) => (
                    <SelectItem key={account.id} value={account.id}>
                      {account.bank_name} - {account.account_number} ({account.account_holder})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label htmlFor="start_date">Data Início</Label>
              <Input
                id="start_date"
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
              />
            </div>
            <div>
              <Label htmlFor="end_date">Data Fim</Label>
              <Input
                id="end_date"
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
              />
            </div>
            <div className="flex items-end">
              <Button 
                onClick={handleGeneratePDF} 
                disabled={!hasFilter || isLoading || isGenerating}
                className="w-full"
              >
                <Download className="mr-2 h-4 w-4" />
                {isGenerating ? 'Gerando...' : 'Exportar PDF'}
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Summary Cards */}
      {hasFilter && (
        <div className="grid gap-4 md:grid-cols-4">
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">Total Receitas</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold text-green-600">{formatCurrency(totalInflows)}</div>
              <p className="text-xs text-muted-foreground mt-1">{inflowsData.length} registros</p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">Total Despesas</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold text-red-600">{formatCurrency(totalOutflows)}</div>
              <p className="text-xs text-muted-foreground mt-1">{outflowsData.length} registros</p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">Saldo do Período</CardTitle>
            </CardHeader>
            <CardContent>
              <div className={`text-2xl font-bold ${balance >= 0 ? 'text-green-600' : 'text-red-600'}`}>
                {formatCurrency(balance)}
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">Comprovantes</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold flex items-center gap-2">
                <Paperclip className="h-5 w-5 text-muted-foreground" />
                {totalAttachments}
              </div>
              <p className="text-xs text-muted-foreground mt-1">arquivos anexados</p>
            </CardContent>
          </Card>
        </div>
      )}

      {/* Inflows Table */}
      {hasFilter && (
        <Card>
          <CardHeader>
            <CardTitle className="text-green-600">Receitas</CardTitle>
            <CardDescription>{inflowsData.length} registros no período</CardDescription>
          </CardHeader>
          <CardContent>
            {inflowsData.length === 0 ? (
              <div className="text-center py-8 text-muted-foreground">
                <AlertCircle className="h-8 w-8 mx-auto mb-2 opacity-50" />
                <p>Nenhuma receita encontrada no período selecionado</p>
              </div>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Data</TableHead>
                    <TableHead>Origem</TableHead>
                    <TableHead>Descrição</TableHead>
                    <TableHead>Categoria</TableHead>
                    <TableHead className="text-right">Valor</TableHead>
                    <TableHead className="text-center">Anexos</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {inflowsData.map((inflow) => (
                    <TableRow key={inflow.id}>
                      <TableCell>{formatDate(inflow.receipt_date)}</TableCell>
                      <TableCell>{inflow.origin}</TableCell>
                      <TableCell className="max-w-[200px] truncate">{inflow.description}</TableCell>
                      <TableCell>
                        <Badge variant="outline">{inflow.revenue_types?.name || '-'}</Badge>
                      </TableCell>
                      <TableCell className="text-right text-green-600 font-medium">
                        {formatCurrency(inflow.amount)}
                      </TableCell>
                      <TableCell className="text-center">
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => setAttachmentsModal({
                            isOpen: true,
                            movementId: inflow.id,
                            movementType: 'inflow',
                            movementDescription: inflow.description
                          })}
                          className="gap-1"
                        >
                          <Paperclip className="h-4 w-4" />
                          {inflow.attachments.length > 0 && (
                            <Badge variant="secondary" className="ml-1">
                              {inflow.attachments.length}
                            </Badge>
                          )}
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>
      )}

      {/* Outflows Table */}
      {hasFilter && (
        <Card>
          <CardHeader>
            <CardTitle className="text-red-600">Despesas</CardTitle>
            <CardDescription>{outflowsData.length} registros no período</CardDescription>
          </CardHeader>
          <CardContent>
            {outflowsData.length === 0 ? (
              <div className="text-center py-8 text-muted-foreground">
                <AlertCircle className="h-8 w-8 mx-auto mb-2 opacity-50" />
                <p>Nenhuma despesa encontrada no período selecionado</p>
              </div>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Data</TableHead>
                    <TableHead>Destino</TableHead>
                    <TableHead>Descrição</TableHead>
                    <TableHead>Categoria</TableHead>
                    <TableHead className="text-right">Valor</TableHead>
                    <TableHead className="text-center">Anexos</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {outflowsData.map((outflow) => (
                    <TableRow key={outflow.id}>
                      <TableCell>{formatDate(outflow.payment_date)}</TableCell>
                      <TableCell>{outflow.destination}</TableCell>
                      <TableCell className="max-w-[200px] truncate">{outflow.description}</TableCell>
                      <TableCell>
                        <Badge variant="outline">{outflow.expense_types?.name || '-'}</Badge>
                      </TableCell>
                      <TableCell className="text-right text-red-600 font-medium">
                        {formatCurrency(outflow.amount)}
                      </TableCell>
                      <TableCell className="text-center">
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => setAttachmentsModal({
                            isOpen: true,
                            movementId: outflow.id,
                            movementType: 'outflow',
                            movementDescription: outflow.description
                          })}
                          className="gap-1"
                        >
                          <Paperclip className="h-4 w-4" />
                          {outflow.attachments.length > 0 && (
                            <Badge variant="secondary" className="ml-1">
                              {outflow.attachments.length}
                            </Badge>
                          )}
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>
      )}

      {/* No project selected message */}
      {!hasFilter && (
        <Card>
          <CardContent className="py-12">
            <div className="text-center text-muted-foreground">
              <FileText className="h-12 w-12 mx-auto mb-4 opacity-30" />
              <p className="text-lg font-medium">Selecione um projeto ou conta bancária</p>
              <p className="text-sm mt-1">Escolha um projeto e/ou conta bancária acima para visualizar os dados da prestação de contas</p>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Attachments Modal */}
      <CashflowAttachmentsModal
        isOpen={attachmentsModal.isOpen}
        onClose={() => setAttachmentsModal({ isOpen: false, movementId: '', movementType: 'inflow', movementDescription: '' })}
        movementId={attachmentsModal.movementId}
        movementType={attachmentsModal.movementType}
        movementDescription={attachmentsModal.movementDescription}
      />
    </div>
  );
};
