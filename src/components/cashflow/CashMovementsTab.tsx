import React, { useState, useEffect } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Badge } from '@/components/ui/badge';
import { Plus, Edit, Trash2, TrendingUp, TrendingDown, Filter, Paperclip, Download, X } from 'lucide-react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useToast } from '@/hooks/use-toast';
import { formatDateBR, formatDateForInput } from '@/utils/dateUtils';
import { uploadFile, getFileUrl, deleteFile, openStorageFile } from '@/utils/fileUpload';
import { CashflowAttachmentsModal } from './CashflowAttachmentsModal';
import { useOrganizationId } from '@/hooks/useOrganizationId';
import { MemberCombobox } from './MemberCombobox';
import { MonthMultiSelect } from './MonthMultiSelect';
import { matchesPeriod, monthsBounds } from '@/utils/cashflowFilters';

interface CashMovement {
  id: string;
  type: 'inflow' | 'outflow';
  date: string;
  amount: number;
  description: string;
  origin_destination: string;
  payment_method: string;
  project_id?: string;
  bank_account_id?: string;
  member_id?: string;
  category_name?: string;
}

export interface MovementFilters {
  type: string;
  project: string;
  accountHolder: string;
  startDate: string;
  endDate: string;
  year: string;
  months: string[];
}

interface CashMovementsTabProps {
  filters: MovementFilters;
  onFilterChange: (key: keyof MovementFilters, value: string | string[]) => void;
  onClearFilters?: () => void;
}

export const CashMovementsTab = ({ filters, onFilterChange, onClearFilters }: CashMovementsTabProps) => {
  const [isInflowDialogOpen, setIsInflowDialogOpen] = useState(false);
  const [isOutflowDialogOpen, setIsOutflowDialogOpen] = useState(false);
  const [editingInflow, setEditingInflow] = useState<any>(null);
  const [editingOutflow, setEditingOutflow] = useState<any>(null);
  const filterType = filters.type;
  const filterProject = filters.project;
  const filterAccountHolder = filters.accountHolder;
  const filterStartDate = filters.startDate;
  const filterEndDate = filters.endDate;
  const filterYear = filters.year;
  const filterMonths = filters.months;
  const setFilterType = (v: string) => onFilterChange('type', v);
  const setFilterProject = (v: string) => onFilterChange('project', v);
  const setFilterAccountHolder = (v: string) => onFilterChange('accountHolder', v);
  const setFilterStartDate = (v: string) => onFilterChange('startDate', v);
  const setFilterEndDate = (v: string) => onFilterChange('endDate', v);
  const setFilterYear = (v: string) => onFilterChange('year', v);
  const setFilterMonths = (v: string[]) => onFilterChange('months', v);

  const [inflowFile, setInflowFile] = useState<File | null>(null);
  const [outflowFile, setOutflowFile] = useState<File | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [attachmentsModal, setAttachmentsModal] = useState<{ isOpen: boolean; movementId: string; movementType: 'inflow' | 'outflow'; description: string } | null>(null);
  const [inflowOrgRefId, setInflowOrgRefId] = useState('');
  const [outflowOrgRefId, setOutflowOrgRefId] = useState('');
  const [inflowMemberId, setInflowMemberId] = useState('');
  const [outflowMemberId, setOutflowMemberId] = useState('');
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const organizationId = useOrganizationId();

  // Limites de consulta ao banco: intervalo informado ou intervalo que cobre os meses selecionados
  const yearOptions = React.useMemo(() => {
    const current = new Date().getFullYear();
    return Array.from({ length: 6 }, (_, i) => String(current - i));
  }, []);

  const bounds = monthsBounds(filterYear, filterMonths);
  const queryStart = filterStartDate || bounds?.start || '';
  const queryEnd = filterEndDate || bounds?.end || '';

  const { data: inflows = [], isError: inflowsError } = useQuery({
    queryKey: ['cash-inflows-movements', organizationId, queryStart, queryEnd],
    queryFn: async () => {
      if (!organizationId) return [];
      let query = supabase
        .from('cash_inflows')
        .select(`
          *,
          revenue_types(name),
          projects(name),
          bank_accounts(bank_name, account_holder)
        `)
        .eq('organization_id', organizationId);
      if (queryStart) query = query.gte('receipt_date', queryStart);
      if (queryEnd) query = query.lte('receipt_date', queryEnd);
      const { data, error } = await query.order('receipt_date', { ascending: false });
      if (error) throw error;
      return data || [];
    },
    enabled: !!organizationId,
  });

  const { data: outflows = [], isError: outflowsError } = useQuery({
    queryKey: ['cash-outflows-movements', organizationId, queryStart, queryEnd],
    queryFn: async () => {
      if (!organizationId) return [];
      let query = supabase
        .from('cash_outflows')
        .select(`
          *,
          expense_types(name),
          projects(name),
          bank_accounts(bank_name, account_holder)
        `)
        .eq('organization_id', organizationId);
      if (queryStart) query = query.gte('payment_date', queryStart);
      if (queryEnd) query = query.lte('payment_date', queryEnd);
      const { data, error } = await query.order('payment_date', { ascending: false });
      if (error) throw error;
      return data || [];
    },
    enabled: !!organizationId,
  });

  const { data: projects = [] } = useQuery({
    queryKey: ['projects', organizationId],
    queryFn: async () => {
      if (!organizationId) return [];
      const { data, error } = await supabase.from('projects').select('id, name').eq('organization_id', organizationId).order('name');
      if (error) throw error;
      return data || [];
    },
    enabled: !!organizationId,
  });

  const { data: bankAccounts = [] } = useQuery({
    queryKey: ['bank-accounts', organizationId],
    queryFn: async () => {
      if (!organizationId) return [];
      const { data, error } = await supabase.from('bank_accounts').select('id, bank_name, account_number, account_holder, projects(name)').eq('organization_id', organizationId);
      if (error) throw error;
      return data || [];
    },
    enabled: !!organizationId,
  });

  // Get unique account holders for filter
  const accountHolders = React.useMemo(() => {
    const holders = new Set<string>();
    bankAccounts.forEach((account: any) => {
      if (account.account_holder) {
        holders.add(account.account_holder);
      }
    });
    return Array.from(holders).sort();
  }, [bankAccounts]);

  const { data: members = [] } = useQuery({
    queryKey: ['members', organizationId],
    queryFn: async () => {
      if (!organizationId) return [];
      const { data, error } = await supabase.from('members').select('id, name').eq('organization_id', organizationId);
      if (error) throw error;
      return data || [];
    },
    enabled: !!organizationId,
  });

  const { data: revenueTypes = [] } = useQuery({
    queryKey: ['revenue-types', organizationId],
    queryFn: async () => {
      if (!organizationId) return [];
      const { data, error } = await supabase.from('revenue_types').select('id, name').eq('is_active', true).eq('organization_id', organizationId).order('name');
      if (error) throw error;
      return data || [];
    },
    enabled: !!organizationId,
  });

  const { data: expenseTypes = [] } = useQuery({
    queryKey: ['expense-types', organizationId],
    queryFn: async () => {
      if (!organizationId) return [];
      const { data, error } = await supabase.from('expense_types').select('id, name').eq('is_active', true).eq('organization_id', organizationId).order('name');
      if (error) throw error;
      return data || [];
    },
    enabled: !!organizationId,
  });

  const { data: memberOrganizations = [] } = useQuery({
    queryKey: ['member-organizations', organizationId],
    queryFn: async () => {
      if (!organizationId) return [];
      const { data, error } = await supabase.from('member_organizations').select('id, name').eq('organization_id', organizationId).order('name');
      if (error) throw error;
      return data || [];
    },
    enabled: !!organizationId,
  });

  // Combine and format movements
  const movements: CashMovement[] = React.useMemo(() => {
    const inflowMovements = inflows.map((item: any) => ({
      id: item.id,
      type: 'inflow' as const,
      date: item.receipt_date,
      amount: item.amount,
      description: item.description,
      origin_destination: item.origin,
      payment_method: item.payment_method,
      project_id: item.project_id,
      bank_account_id: item.bank_account_id,
      category_name: item.revenue_types?.name,
      project_name: item.projects?.name,
      bank_name: item.bank_accounts?.bank_name,
      account_holder: item.bank_accounts?.account_holder,
      file_path: item.receipt_file_path,
    }));

    const outflowMovements = outflows.map((item: any) => ({
      id: item.id,
      type: 'outflow' as const,
      date: item.payment_date,
      amount: item.amount,
      description: item.description,
      origin_destination: item.destination,
      payment_method: item.payment_method,
      project_id: item.project_id,
      bank_account_id: item.bank_account_id,
      category_name: item.expense_types?.name,
      project_name: item.projects?.name,
      bank_name: item.bank_accounts?.bank_name,
      account_holder: item.bank_accounts?.account_holder,
      beneficiary: item.beneficiary,
      file_path: item.payment_file_path,
    }));

    let combined = [...inflowMovements, ...outflowMovements];

    // Apply filters
    if (filterType !== 'all') {
      combined = combined.filter(m => m.type === filterType);
    }
    if (filterProject !== 'all') {
      combined = combined.filter(m => m.project_id === filterProject);
    }
    if (filterAccountHolder !== 'all') {
      combined = combined.filter(m => m.account_holder === filterAccountHolder);
    }
    combined = combined.filter(m => matchesPeriod(m.date, {
      startDate: filterStartDate,
      endDate: filterEndDate,
      year: filterYear,
      months: filterMonths,
    }));

    return combined.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
  }, [inflows, outflows, filterType, filterProject, filterAccountHolder, filterStartDate, filterEndDate, filterYear, filterMonths]);

  // Mutations for inflows
  const createInflowMutation = useMutation({
    mutationFn: async (data: any) => {
      const { error } = await supabase.from('cash_inflows').insert([data]);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['cash-inflows-movements'] });
      queryClient.invalidateQueries({ queryKey: ['cash-inflows'] });
      setIsInflowDialogOpen(false);
      toast({ title: 'Receita registrada com sucesso!' });
    },
    onError: (error) => {
      toast({ title: 'Erro ao registrar receita', description: error.message, variant: 'destructive' });
    },
  });

  const updateInflowMutation = useMutation({
    mutationFn: async ({ id, ...data }: any) => {
      const { error } = await supabase.from('cash_inflows').update(data).eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['cash-inflows-movements'] });
      queryClient.invalidateQueries({ queryKey: ['cash-inflows'] });
      setIsInflowDialogOpen(false);
      setEditingInflow(null);
      toast({ title: 'Receita atualizada com sucesso!' });
    },
    onError: (error) => {
      toast({ title: 'Erro ao atualizar receita', description: error.message, variant: 'destructive' });
    },
  });

  const deleteInflowMutation = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('cash_inflows').delete().eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['cash-inflows-movements'] });
      queryClient.invalidateQueries({ queryKey: ['cash-inflows'] });
      toast({ title: 'Receita excluída com sucesso!' });
    },
  });

  // Mutations for outflows
  const createOutflowMutation = useMutation({
    mutationFn: async (data: any) => {
      const { error } = await supabase.from('cash_outflows').insert([data]);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['cash-outflows-movements'] });
      queryClient.invalidateQueries({ queryKey: ['cash-outflows'] });
      setIsOutflowDialogOpen(false);
      toast({ title: 'Despesa registrada com sucesso!' });
    },
    onError: (error) => {
      toast({ title: 'Erro ao registrar despesa', description: error.message, variant: 'destructive' });
    },
  });

  const updateOutflowMutation = useMutation({
    mutationFn: async ({ id, ...data }: any) => {
      const { error } = await supabase.from('cash_outflows').update(data).eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['cash-outflows-movements'] });
      queryClient.invalidateQueries({ queryKey: ['cash-outflows'] });
      setIsOutflowDialogOpen(false);
      setEditingOutflow(null);
      toast({ title: 'Despesa atualizada com sucesso!' });
    },
    onError: (error) => {
      toast({ title: 'Erro ao atualizar despesa', description: error.message, variant: 'destructive' });
    },
  });

  const deleteOutflowMutation = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('cash_outflows').delete().eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['cash-outflows-movements'] });
      queryClient.invalidateQueries({ queryKey: ['cash-outflows'] });
      toast({ title: 'Despesa excluída com sucesso!' });
    },
  });

  const handleInflowSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setIsUploading(true);
    
    try {
      const formData = new FormData(e.currentTarget);
      let receipt_file_path = editingInflow?.receipt_file_path || null;
      const uploadedFile = inflowFile;
      
      // Upload file if provided
      if (uploadedFile) {
        const result = await uploadFile(uploadedFile, 'cashflow-attachments', 'inflows');
        if (result.success && result.filePath) {
          receipt_file_path = result.filePath;
        } else {
          toast({ title: 'Erro ao fazer upload do arquivo', description: result.error, variant: 'destructive' });
          setIsUploading(false);
          return;
        }
      }
      
      const data = {
        receipt_date: formData.get('receipt_date') as string,
        amount: parseFloat(formData.get('amount') as string),
        origin: formData.get('origin') as string,
        description: formData.get('description') as string,
        payment_method: formData.get('payment_method') as string,
        project_id: formData.get('project_id') as string || null,
        bank_account_id: formData.get('bank_account_id') as string || null,
        member_id: inflowMemberId || null,
        revenue_type_id: formData.get('revenue_type_id') as string || null,
        organization_ref_id: inflowOrgRefId || null,
        receipt_file_path,
        organization_id: organizationId,
      };

      // Check if revenue type is "Cota do Membro"
      const selectedRevenueType = revenueTypes.find((t: any) => t.id === data.revenue_type_id);
      const isCotaDoMembro = selectedRevenueType?.name?.toLowerCase().includes('cota');


      if (editingInflow) {
        await new Promise<void>((resolve, reject) => {
          updateInflowMutation.mutate({ id: editingInflow.id, ...data }, {
            onSuccess: () => {
              // Also create attachment record if file uploaded
              if (uploadedFile && receipt_file_path) {
                supabase.from('cashflow_attachments').insert([{
                  inflow_id: editingInflow.id,
                  file_name: uploadedFile.name,
                  file_path: receipt_file_path,
                  file_type: uploadedFile.type,
                  file_size: uploadedFile.size,
                  organization_id: organizationId,
                }]).then(() => resolve());
              } else {
                resolve();
              }
            },
            onError: (err) => reject(err),
          });
        });
      } else {
        // Insert inflow
        const { data: insertedInflow, error: inflowError } = await supabase
          .from('cash_inflows')
          .insert([data])
          .select('id')
          .single();
        
        if (inflowError) throw inflowError;

        // Create attachment record if file was uploaded
        if (uploadedFile && receipt_file_path && insertedInflow) {
          await supabase.from('cashflow_attachments').insert([{
            inflow_id: insertedInflow.id,
            file_name: uploadedFile.name,
            file_path: receipt_file_path,
            file_type: uploadedFile.type,
            file_size: uploadedFile.size,
            organization_id: organizationId,
          }]);
        }

        // If "Cota do Membro", register in cooperative_participation + cooperative_quota_payments
        if (isCotaDoMembro && data.member_id && insertedInflow) {
          const { data: existingParticipation } = await supabase
            .from('cooperative_participation')
            .select('id')
            .eq('member_id', data.member_id)
            .maybeSingle();

          let participationId = existingParticipation?.id;

          if (!participationId) {
            const { data: newParticipation, error: partError } = await supabase
              .from('cooperative_participation')
              .insert([{
                member_id: data.member_id,
                organization_id: organizationId,
                quota_value: data.amount,
              }])
              .select('id')
              .single();
            if (partError) console.error('Error creating participation:', partError);
            participationId = newParticipation?.id;
          }

          if (participationId) {
            const { data: existingPayments } = await supabase
              .from('cooperative_quota_payments')
              .select('installment_number')
              .eq('cooperative_participation_id', participationId)
              .order('installment_number', { ascending: false })
              .limit(1);

            const nextInstallment = (existingPayments?.[0]?.installment_number || 0) + 1;

            await supabase.from('cooperative_quota_payments').insert([{
              cooperative_participation_id: participationId,
              installment_number: nextInstallment,
              amount: data.amount,
              due_date: data.receipt_date,
              payment_date: data.receipt_date,
              payment_method: data.payment_method,
              status: 'paid',
              cash_inflow_id: insertedInflow.id,
              organization_id: organizationId,
            }]);
          }
        }

        queryClient.invalidateQueries({ queryKey: ['cash-inflows-movements'] });
        queryClient.invalidateQueries({ queryKey: ['cash-inflows'] });
        setIsInflowDialogOpen(false);
        setInflowMemberId('');
        setInflowOrgRefId('');
        toast({ title: 'Receita registrada com sucesso!' });
      }
    } catch (error: any) {
      console.error('Error submitting inflow:', error);
      toast({ title: 'Erro ao registrar receita', description: error.message, variant: 'destructive' });
    } finally {
      setInflowFile(null);
      setIsUploading(false);
    }
  };

  const handleOutflowSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setIsUploading(true);
    
    try {
      const formData = new FormData(e.currentTarget);
      let payment_file_path = editingOutflow?.payment_file_path || null;
      const uploadedFile = outflowFile;
      
      // Upload file if provided
      if (uploadedFile) {
        const result = await uploadFile(uploadedFile, 'cashflow-attachments', 'outflows');
        if (result.success && result.filePath) {
          payment_file_path = result.filePath;
        } else {
          toast({ title: 'Erro ao fazer upload do arquivo', description: result.error, variant: 'destructive' });
          setIsUploading(false);
          return;
        }
      }
      
      const data = {
        payment_date: formData.get('payment_date') as string,
        amount: parseFloat(formData.get('amount') as string),
        destination: formData.get('destination') as string,
        beneficiary: formData.get('beneficiary') as string,
        description: formData.get('description') as string,
        payment_method: formData.get('payment_method') as string,
        project_id: formData.get('project_id') as string || null,
        bank_account_id: formData.get('bank_account_id') as string || null,
        member_id: outflowMemberId || null,
        expense_type_id: formData.get('expense_type_id') as string || null,
        organization_ref_id: outflowOrgRefId || null,
        payment_file_path,
        organization_id: organizationId,
      };

      if (editingOutflow) {
        await new Promise<void>((resolve, reject) => {
          updateOutflowMutation.mutate({ id: editingOutflow.id, ...data }, {
            onSuccess: async () => {
              if (uploadedFile && payment_file_path) {
                await supabase.from('cashflow_attachments').insert([{
                  outflow_id: editingOutflow.id,
                  file_name: uploadedFile.name,
                  file_path: payment_file_path,
                  file_type: uploadedFile.type,
                  file_size: uploadedFile.size,
                  organization_id: organizationId,
                }]);
              }
              resolve();
            },
            onError: (err) => reject(err),
          });
        });
      } else {
        // Insert outflow and get ID back
        const { data: insertedOutflow, error: outflowError } = await supabase
          .from('cash_outflows')
          .insert([data])
          .select('id')
          .single();

        if (outflowError) throw outflowError;

        // Create attachment record if file was uploaded
        if (uploadedFile && payment_file_path && insertedOutflow) {
          await supabase.from('cashflow_attachments').insert([{
            outflow_id: insertedOutflow.id,
            file_name: uploadedFile.name,
            file_path: payment_file_path,
            file_type: uploadedFile.type,
            file_size: uploadedFile.size,
            organization_id: organizationId,
          }]);
        }

        queryClient.invalidateQueries({ queryKey: ['cash-outflows-movements'] });
        queryClient.invalidateQueries({ queryKey: ['cash-outflows'] });
        setIsOutflowDialogOpen(false);
        setOutflowMemberId('');
        setOutflowOrgRefId('');
        toast({ title: 'Despesa registrada com sucesso!' });
      }
    } catch (error: any) {
      console.error('Error submitting outflow:', error);
      toast({ title: 'Erro ao registrar despesa', description: error.message, variant: 'destructive' });
    } finally {
      setOutflowFile(null);
      setIsUploading(false);
    }
  };

  const handleEdit = (movement: any) => {
    if (movement.type === 'inflow') {
      const original = inflows.find((i: any) => i.id === movement.id);
      setEditingInflow(original);
      setInflowOrgRefId(original?.organization_ref_id || '');
      setInflowMemberId(original?.member_id || '');
      setIsInflowDialogOpen(true);
    } else {
      const original = outflows.find((o: any) => o.id === movement.id);
      setEditingOutflow(original);
      setOutflowOrgRefId(original?.organization_ref_id || '');
      setOutflowMemberId(original?.member_id || '');
      setIsOutflowDialogOpen(true);
    }
  };

  const handleDelete = async (movement: any) => {
    if (movement.type === 'inflow') {
      const original = inflows.find((i: any) => i.id === movement.id);
      if (original?.receipt_file_path) {
        await deleteFile('cashflow-attachments', original.receipt_file_path);
      }
      deleteInflowMutation.mutate(movement.id);
    } else {
      const original = outflows.find((o: any) => o.id === movement.id);
      if (original?.payment_file_path) {
        await deleteFile('cashflow-attachments', original.payment_file_path);
      }
      deleteOutflowMutation.mutate(movement.id);
    }
  };

  const handleDownloadAttachment = (filePath: string, type: 'inflow' | 'outflow') => {
    openStorageFile('cashflow-attachments', filePath).catch((e) => console.error(e));
  };

  const handleRemoveAttachment = async (movement: any) => {
    if (movement.type === 'inflow') {
      const original = inflows.find((i: any) => i.id === movement.id);
      if (original?.receipt_file_path) {
        await deleteFile('cashflow-attachments', original.receipt_file_path);
        updateInflowMutation.mutate({ id: movement.id, receipt_file_path: null });
      }
    } else {
      const original = outflows.find((o: any) => o.id === movement.id);
      if (original?.payment_file_path) {
        await deleteFile('cashflow-attachments', original.payment_file_path);
        updateOutflowMutation.mutate({ id: movement.id, payment_file_path: null });
      }
    }
  };

  const formatCurrency = (value: number) => {
    return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(value);
  };

  return (
    <div className="space-y-4">


      {/* Filters and Actions */}
      <Card>
        <CardHeader>
          <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
            <div>
              <CardTitle>Movimentações Financeiras</CardTitle>
              <CardDescription>Receitas e despesas consolidadas em uma única visão</CardDescription>
            </div>
            <div className="flex gap-2">
              <Dialog open={isInflowDialogOpen} onOpenChange={setIsInflowDialogOpen}>
                <DialogTrigger asChild>
                  <Button variant="outline" className="bg-green-50 text-green-700 hover:bg-green-100 border-green-200">
                    <Plus className="mr-2 h-4 w-4" />
                    Nova Receita
                  </Button>
                </DialogTrigger>
                <DialogContent className="max-w-md max-h-[90vh] overflow-y-auto">
                  <DialogHeader>
                    <DialogTitle>{editingInflow ? 'Editar Receita' : 'Nova Receita'}</DialogTitle>
                    <DialogDescription>Registre uma nova entrada de dinheiro</DialogDescription>
                  </DialogHeader>
                  <form onSubmit={handleInflowSubmit} className="space-y-4">
                    <div>
                      <Label htmlFor="receipt_date">Data do Recebimento</Label>
                      <Input id="receipt_date" name="receipt_date" type="date" defaultValue={editingInflow?.receipt_date ? formatDateForInput(editingInflow.receipt_date) : ''} required />
                    </div>
                    <div>
                      <Label htmlFor="amount">Valor (R$)</Label>
                      <Input id="amount" name="amount" type="number" step="0.01" defaultValue={editingInflow?.amount} required />
                    </div>
                    <div>
                      <Label htmlFor="project_id">Projeto</Label>
                      <Select name="project_id" defaultValue={editingInflow?.project_id}>
                        <SelectTrigger><SelectValue placeholder="Selecione o projeto" /></SelectTrigger>
                        <SelectContent>
                          {projects.map((p) => <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>)}
                        </SelectContent>
                      </Select>
                    </div>
                    <div>
                      <Label htmlFor="revenue_type_id">Tipo de Receita</Label>
                      <Select name="revenue_type_id" defaultValue={editingInflow?.revenue_type_id}>
                        <SelectTrigger><SelectValue placeholder="Selecione o tipo" /></SelectTrigger>
                        <SelectContent>
                          {revenueTypes.map((t) => <SelectItem key={t.id} value={t.id}>{t.name}</SelectItem>)}
                        </SelectContent>
                      </Select>
                    </div>
                    <div>
                      <Label htmlFor="origin">Origem</Label>
                      <Input id="origin" name="origin" defaultValue={editingInflow?.origin} placeholder="Ex: Venda de produtos" required />
                    </div>
                    <div>
                      <Label htmlFor="payment_method">Forma de Pagamento</Label>
                      <Select name="payment_method" defaultValue={editingInflow?.payment_method}>
                        <SelectTrigger><SelectValue placeholder="Selecione" /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="dinheiro">Dinheiro</SelectItem>
                          <SelectItem value="pix">PIX</SelectItem>
                          <SelectItem value="transferencia">Transferência</SelectItem>
                          <SelectItem value="boleto">Boleto</SelectItem>
                          <SelectItem value="cartao">Cartão</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    <div>
                      <Label htmlFor="bank_account_id">Conta Bancária</Label>
                      <Select name="bank_account_id" defaultValue={editingInflow?.bank_account_id}>
                        <SelectTrigger><SelectValue placeholder="Selecione a conta" /></SelectTrigger>
                        <SelectContent>
                          {bankAccounts.map((a: any) => <SelectItem key={a.id} value={a.id}>{a.bank_name} - {a.account_number}{a.account_holder ? ` | Titular: ${a.account_holder}` : ''}{a.projects?.name ? ` | Projeto: ${a.projects.name}` : ''}</SelectItem>)}
                        </SelectContent>
                      </Select>
                    </div>
                    <div>
                      <Label htmlFor="organization_ref_id">Organização</Label>
                      <Select value={inflowOrgRefId} onValueChange={setInflowOrgRefId}>
                        <SelectTrigger><SelectValue placeholder="Selecione a organização" /></SelectTrigger>
                        <SelectContent>
                          {memberOrganizations.map((o: any) => <SelectItem key={o.id} value={o.id}>{o.name}</SelectItem>)}
                        </SelectContent>
                      </Select>
                    </div>
                    <div>
                      <Label htmlFor="member_id">Membro (opcional)</Label>
                      <MemberCombobox members={members} value={inflowMemberId} onValueChange={setInflowMemberId} />
                    </div>
                    <div>
                      <Label htmlFor="description">Descrição</Label>
                      <Input id="description" name="description" defaultValue={editingInflow?.description} required />
                    </div>
                    <div>
                      <Label htmlFor="attachment">Anexo (NF, Recibo, Comprovante)</Label>
                      <div className="flex items-center gap-2">
                        <Input
                          id="attachment"
                          type="file"
                          accept=".pdf,.jpg,.jpeg,.png,.doc,.docx"
                          onChange={(e) => setInflowFile(e.target.files?.[0] || null)}
                          className="flex-1"
                        />
                        {editingInflow?.receipt_file_path && !inflowFile && (
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => handleDownloadAttachment(editingInflow.receipt_file_path, 'inflow')}
                          >
                            <Download className="h-4 w-4" />
                          </Button>
                        )}
                      </div>
                      {inflowFile && (
                        <p className="text-sm text-muted-foreground mt-1">
                          Arquivo selecionado: {inflowFile.name}
                        </p>
                      )}
                      {editingInflow?.receipt_file_path && !inflowFile && (
                        <p className="text-sm text-muted-foreground mt-1">
                          Anexo existente (clique no botão para visualizar)
                        </p>
                      )}
                    </div>
                    <div className="flex justify-end space-x-2">
                      <Button type="button" variant="outline" onClick={() => { setIsInflowDialogOpen(false); setEditingInflow(null); setInflowFile(null); setInflowOrgRefId(''); setInflowMemberId(''); }}>Cancelar</Button>
                      <Button type="submit" disabled={isUploading}>
                        {isUploading ? 'Enviando...' : (editingInflow ? 'Atualizar' : 'Registrar')}
                      </Button>
                    </div>
                  </form>
                </DialogContent>
              </Dialog>

              <Dialog open={isOutflowDialogOpen} onOpenChange={setIsOutflowDialogOpen}>
                <DialogTrigger asChild>
                  <Button variant="outline" className="bg-red-50 text-red-700 hover:bg-red-100 border-red-200">
                    <Plus className="mr-2 h-4 w-4" />
                    Nova Despesa
                  </Button>
                </DialogTrigger>
                <DialogContent className="max-w-md max-h-[90vh] overflow-y-auto">
                  <DialogHeader>
                    <DialogTitle>{editingOutflow ? 'Editar Despesa' : 'Nova Despesa'}</DialogTitle>
                    <DialogDescription>Registre uma nova saída de dinheiro</DialogDescription>
                  </DialogHeader>
                  <form onSubmit={handleOutflowSubmit} className="space-y-4">
                    <div>
                      <Label htmlFor="payment_date">Data do Pagamento</Label>
                      <Input id="payment_date" name="payment_date" type="date" defaultValue={editingOutflow?.payment_date ? formatDateForInput(editingOutflow.payment_date) : ''} required />
                    </div>
                    <div>
                      <Label htmlFor="amount">Valor (R$)</Label>
                      <Input id="amount" name="amount" type="number" step="0.01" defaultValue={editingOutflow?.amount} required />
                    </div>
                    <div>
                      <Label htmlFor="project_id">Projeto</Label>
                      <Select name="project_id" defaultValue={editingOutflow?.project_id}>
                        <SelectTrigger><SelectValue placeholder="Selecione o projeto" /></SelectTrigger>
                        <SelectContent>
                          {projects.map((p) => <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>)}
                        </SelectContent>
                      </Select>
                    </div>
                    <div>
                      <Label htmlFor="expense_type_id">Tipo de Despesa</Label>
                      <Select name="expense_type_id" defaultValue={editingOutflow?.expense_type_id}>
                        <SelectTrigger><SelectValue placeholder="Selecione o tipo" /></SelectTrigger>
                        <SelectContent>
                          {expenseTypes.map((t) => <SelectItem key={t.id} value={t.id}>{t.name}</SelectItem>)}
                        </SelectContent>
                      </Select>
                    </div>
                    <div>
                      <Label htmlFor="destination">Destino</Label>
                      <Input id="destination" name="destination" defaultValue={editingOutflow?.destination} placeholder="Ex: Fornecedor" required />
                    </div>
                    <div>
                      <Label htmlFor="beneficiary">Beneficiário</Label>
                      <Input id="beneficiary" name="beneficiary" defaultValue={editingOutflow?.beneficiary} required />
                    </div>
                    <div>
                      <Label htmlFor="payment_method">Forma de Pagamento</Label>
                      <Select name="payment_method" defaultValue={editingOutflow?.payment_method}>
                        <SelectTrigger><SelectValue placeholder="Selecione" /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="dinheiro">Dinheiro</SelectItem>
                          <SelectItem value="pix">PIX</SelectItem>
                          <SelectItem value="transferencia">Transferência</SelectItem>
                          <SelectItem value="boleto">Boleto</SelectItem>
                          <SelectItem value="cartao">Cartão</SelectItem>
                          <SelectItem value="cheque">Cheque</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    <div>
                      <Label htmlFor="bank_account_id">Conta Bancária</Label>
                      <Select name="bank_account_id" defaultValue={editingOutflow?.bank_account_id}>
                        <SelectTrigger><SelectValue placeholder="Selecione a conta" /></SelectTrigger>
                        <SelectContent>
                          {bankAccounts.map((a: any) => <SelectItem key={a.id} value={a.id}>{a.bank_name} - {a.account_number}{a.account_holder ? ` | Titular: ${a.account_holder}` : ''}{a.projects?.name ? ` | Projeto: ${a.projects.name}` : ''}</SelectItem>)}
                        </SelectContent>
                      </Select>
                    </div>
                    <div>
                      <Label htmlFor="outflow_organization_ref_id">Organização</Label>
                      <Select value={outflowOrgRefId} onValueChange={setOutflowOrgRefId}>
                        <SelectTrigger><SelectValue placeholder="Selecione a organização" /></SelectTrigger>
                        <SelectContent>
                          {memberOrganizations.map((o: any) => <SelectItem key={o.id} value={o.id}>{o.name}</SelectItem>)}
                        </SelectContent>
                      </Select>
                    </div>
                    <div>
                      <Label htmlFor="member_id">Membro (opcional)</Label>
                      <MemberCombobox members={members} value={outflowMemberId} onValueChange={setOutflowMemberId} />
                    </div>
                    <div>
                      <Label htmlFor="description">Descrição</Label>
                      <Input id="description" name="description" defaultValue={editingOutflow?.description} required />
                    </div>
                    <div>
                      <Label htmlFor="attachment_out">Anexo (NF, Recibo, Comprovante)</Label>
                      <div className="flex items-center gap-2">
                        <Input
                          id="attachment_out"
                          type="file"
                          accept=".pdf,.jpg,.jpeg,.png,.doc,.docx"
                          onChange={(e) => setOutflowFile(e.target.files?.[0] || null)}
                          className="flex-1"
                        />
                        {editingOutflow?.payment_file_path && !outflowFile && (
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => handleDownloadAttachment(editingOutflow.payment_file_path, 'outflow')}
                          >
                            <Download className="h-4 w-4" />
                          </Button>
                        )}
                      </div>
                      {outflowFile && (
                        <p className="text-sm text-muted-foreground mt-1">
                          Arquivo selecionado: {outflowFile.name}
                        </p>
                      )}
                      {editingOutflow?.payment_file_path && !outflowFile && (
                        <p className="text-sm text-muted-foreground mt-1">
                          Anexo existente (clique no botão para visualizar)
                        </p>
                      )}
                    </div>
                    <div className="flex justify-end space-x-2">
                      <Button type="button" variant="outline" onClick={() => { setIsOutflowDialogOpen(false); setEditingOutflow(null); setOutflowFile(null); setOutflowOrgRefId(''); setOutflowMemberId(''); }}>Cancelar</Button>
                      <Button type="submit" disabled={isUploading}>
                        {isUploading ? 'Enviando...' : (editingOutflow ? 'Atualizar' : 'Registrar')}
                      </Button>
                    </div>
                  </form>
                </DialogContent>
              </Dialog>
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          {/* Filters */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div>
              <Label>Tipo</Label>
              <Select value={filterType} onValueChange={setFilterType}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Todos</SelectItem>
                  <SelectItem value="inflow">Receitas</SelectItem>
                  <SelectItem value="outflow">Despesas</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>Projeto</Label>
              <Select value={filterProject} onValueChange={setFilterProject}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Todos</SelectItem>
                  {projects.map((p) => <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>Titular da Conta</Label>
              <Select value={filterAccountHolder} onValueChange={setFilterAccountHolder}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Todos</SelectItem>
                  {accountHolders.map((holder) => (
                    <SelectItem key={holder} value={holder}>{holder}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>Data Inicial</Label>
              <Input type="date" value={filterStartDate} onChange={(e) => setFilterStartDate(e.target.value)} />
            </div>
            <div>
              <Label>Data Final</Label>
              <Input type="date" value={filterEndDate} onChange={(e) => setFilterEndDate(e.target.value)} />
            </div>
            <div>
              <Label>Ano</Label>
              <Select value={filterYear} onValueChange={setFilterYear}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {yearOptions.map((y) => <SelectItem key={y} value={y}>{y}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>Meses</Label>
              <MonthMultiSelect months={filterMonths} onChange={setFilterMonths} />
            </div>
            <div className="flex items-end">
              <Button variant="outline" className="w-full" onClick={() => onClearFilters?.()}>
                <X className="mr-2 h-4 w-4" /> Limpar filtros
              </Button>
            </div>
          </div>


          {/* Table */}
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Tipo</TableHead>
                <TableHead>Data</TableHead>
                <TableHead>Projeto</TableHead>
                <TableHead>Origem/Destino</TableHead>
                <TableHead>Categoria</TableHead>
                <TableHead>Descrição</TableHead>
                <TableHead>Valor</TableHead>
                <TableHead>Anexo</TableHead>
                <TableHead>Ações</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {movements.map((movement: any) => (
                <TableRow key={`${movement.type}-${movement.id}`}>
                  <TableCell>
                    <Badge variant={movement.type === 'inflow' ? 'default' : 'destructive'} className={movement.type === 'inflow' ? 'bg-green-100 text-green-800' : ''}>
                      {movement.type === 'inflow' ? 'Receita' : 'Despesa'}
                    </Badge>
                  </TableCell>
                  <TableCell>{formatDateBR(movement.date)}</TableCell>
                  <TableCell>{movement.project_name || '-'}</TableCell>
                  <TableCell>{movement.origin_destination}</TableCell>
                  <TableCell>{movement.category_name || '-'}</TableCell>
                  <TableCell className="max-w-[200px] truncate">{movement.description}</TableCell>
                  <TableCell className={movement.type === 'inflow' ? 'text-green-600 font-medium' : 'text-red-600 font-medium'}>
                    {movement.type === 'inflow' ? '+' : '-'} {formatCurrency(movement.amount)}
                  </TableCell>
                  <TableCell>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => setAttachmentsModal({
                        isOpen: true,
                        movementId: movement.id,
                        movementType: movement.type,
                        description: movement.description,
                      })}
                      title="Gerenciar anexos"
                    >
                      <Paperclip className="h-4 w-4 text-blue-600" />
                    </Button>
                  </TableCell>
                  <TableCell>
                    <div className="flex space-x-2">
                      <Button variant="outline" size="sm" onClick={() => handleEdit(movement)}>
                        <Edit className="h-4 w-4" />
                      </Button>
                      <Button variant="outline" size="sm" onClick={() => handleDelete(movement)}>
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      {/* Attachments Modal */}
      {attachmentsModal && (
        <CashflowAttachmentsModal
          isOpen={attachmentsModal.isOpen}
          onClose={() => setAttachmentsModal(null)}
          movementId={attachmentsModal.movementId}
          movementType={attachmentsModal.movementType}
          movementDescription={attachmentsModal.description}
        />
      )}
    </div>
  );
};
