import React, { useState, useEffect } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { Plus, DollarSign, Edit, Trash2, Settings, ChevronDown, ChevronRight } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { useToast } from '@/hooks/use-toast';
import { formatDateForDisplay, formatDateForInput } from '@/utils/dateUtils';
import { uploadFile, UploadResult } from '@/utils/fileUpload';
import { useOrganizationId } from '@/hooks/useOrganizationId';

interface CooperativeQuotaPayment {
  id: string;
  cooperative_participation_id: string;
  installment_number: number;
  amount: number;
  due_date: string;
  payment_date?: string;
  payment_method?: string;
  payment_proof_file_path?: string;
  status: string;
  notes?: string;
}

interface QuotaMemberSummary {
  participation_id: string;
  member_id: string;
  member_name: string;
  quota_value: number;
  total_paid: number;
  pending: number;
  payment_start_date: string | null;
  total_installments: number | null;
  payments: CooperativeQuotaPayment[];
}

interface CooperativeQuotaPaymentsProps {
  participationId?: string;
  quotaValue?: number;
  onPaymentsUpdate?: () => void;
  showGlobalDashboard?: boolean;
}

const CooperativeQuotaPayments = ({ 
  participationId, 
  quotaValue = 0, 
  onPaymentsUpdate,
  showGlobalDashboard = false,
}: CooperativeQuotaPaymentsProps) => {
  const [payments, setPayments] = useState<CooperativeQuotaPayment[]>([]);
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [selectedPayment, setSelectedPayment] = useState<CooperativeQuotaPayment | null>(null);
  const [loading, setLoading] = useState(false);
  const [globalQuotaValue, setGlobalQuotaValue] = useState<number>(0);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [newGlobalQuota, setNewGlobalQuota] = useState<number>(0);
  const [memberSummaries, setMemberSummaries] = useState<QuotaMemberSummary[]>([]);
  const [expandedMembers, setExpandedMembers] = useState<Set<string>>(new Set());
  const [loadingGlobal, setLoadingGlobal] = useState(false);
  const [globalError, setGlobalError] = useState<string | null>(null);
  const { toast } = useToast();
  const organizationId = useOrganizationId();

  const [formData, setFormData] = useState({
    installment_number: 1,
    amount: 0,
    due_date: '',
    payment_date: '',
    payment_method: '',
    status: 'pending',
    notes: ''
  });

  const [paymentFile, setPaymentFile] = useState<File | null>(null);

  useEffect(() => {
    if (participationId) {
      fetchPayments();
    }
  }, [participationId]);

  useEffect(() => {
    if (showGlobalDashboard && organizationId) {
      fetchGlobalData();
    }
  }, [showGlobalDashboard, organizationId]);

  const fetchGlobalData = async () => {
    if (!organizationId) return;
    setLoadingGlobal(true);
    setGlobalError(null);
    try {
      const { data: orgData, error: orgErr } = await supabase
        .from('organizations')
        .select('global_quota_value')
        .eq('id', organizationId)
        .maybeSingle();
      if (orgErr) throw orgErr;

      setGlobalQuotaValue(orgData?.global_quota_value || 0);
      setNewGlobalQuota(orgData?.global_quota_value || 0);

      const { data: participations, error: partErr } = await supabase
        .from('cooperative_participation')
        .select('id, member_id, quota_value, payment_start_date, total_installments')
        .eq('organization_id', organizationId);
      if (partErr) throw partErr;

      if (!participations || participations.length === 0) {
        setMemberSummaries([]);
        return;
      }

      const memberIds = Array.from(new Set(participations.map(p => p.member_id).filter(Boolean)));
      const participationIds = participations.map(p => p.id);

      const [membersRes, paymentsRes] = await Promise.all([
        memberIds.length
          ? supabase.from('members').select('id, name').in('id', memberIds)
          : Promise.resolve({ data: [], error: null } as any),
        supabase
          .from('cooperative_quota_payments')
          .select('*')
          .in('cooperative_participation_id', participationIds)
          .order('installment_number'),
      ]);

      if (membersRes.error) throw membersRes.error;
      if (paymentsRes.error) throw paymentsRes.error;

      const nameById = new Map<string, string>((membersRes.data || []).map((m: any) => [m.id, m.name]));
      const paymentsByPart = new Map<string, CooperativeQuotaPayment[]>();
      (paymentsRes.data || []).forEach((pay: any) => {
        const arr = paymentsByPart.get(pay.cooperative_participation_id) || [];
        arr.push(pay);
        paymentsByPart.set(pay.cooperative_participation_id, arr);
      });

      const summaries: QuotaMemberSummary[] = participations.map((p: any) => {
        const partPayments = paymentsByPart.get(p.id) || [];
        const totalPaid = partPayments
          .filter(pay => pay.status === 'paid')
          .reduce((sum, pay) => sum + Number(pay.amount || 0), 0);
        return {
          participation_id: p.id,
          member_id: p.member_id,
          member_name: nameById.get(p.member_id) || 'N/A',
          quota_value: Number(p.quota_value || 0),
          total_paid: totalPaid,
          pending: Number(p.quota_value || 0) - totalPaid,
          payment_start_date: p.payment_start_date || null,
          total_installments: p.total_installments || null,
          payments: partPayments,
        };
      });

      setMemberSummaries(summaries);
    } catch (error: any) {
      console.error('[CotaParte] Erro ao carregar dados globais:', error?.code, error?.message, error);
      setGlobalError(error?.message || 'Erro ao carregar dados');
    } finally {
      setLoadingGlobal(false);
    }
  };

  const handleSaveGlobalQuota = async () => {
    if (!organizationId) return;
    try {
      const { error } = await supabase
        .from('organizations')
        .update({ global_quota_value: newGlobalQuota })
        .eq('id', organizationId);

      if (error) throw error;

      setGlobalQuotaValue(newGlobalQuota);
      setIsSettingsOpen(false);
      toast({ title: "Sucesso", description: "Valor global da cota atualizado" });
    } catch (error) {
      console.error('Error saving global quota:', error);
      toast({ title: "Erro", description: "Erro ao salvar valor global", variant: "destructive" });
    }
  };

  const fetchPayments = async () => {
    if (!participationId) return;
    try {
      const { data, error } = await supabase
        .from('cooperative_quota_payments')
        .select('*')
        .eq('cooperative_participation_id', participationId)
        .order('installment_number');

      if (error) throw error;
      setPayments(data || []);
    } catch (error) {
      console.error('Error fetching payments:', error);
      toast({ title: "Erro", description: "Erro ao carregar pagamentos", variant: "destructive" });
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      setPaymentFile(e.target.files[0]);
    }
  };

  const uploadPaymentProof = async (): Promise<UploadResult | null> => {
    if (!paymentFile) return null;
    try {
      const result = await uploadFile(paymentFile, 'payment-proofs', 'cooperative-payments');
      if (!result.success) throw new Error(result.error || 'Erro no upload');
      return result;
    } catch (error) {
      console.error('Error uploading file:', error);
      toast({ title: "Erro", description: "Erro ao fazer upload do comprovante", variant: "destructive" });
      return null;
    }
  };

  const resetForm = () => {
    setFormData({
      installment_number: payments.length + 1,
      amount: 0,
      due_date: '',
      payment_date: '',
      payment_method: '',
      status: 'pending',
      notes: ''
    });
    setPaymentFile(null);
    setSelectedPayment(null);
  };

  const handleSubmit = async () => {
    try {
      setLoading(true);
      let paymentProofPath = selectedPayment?.payment_proof_file_path;
      if (paymentFile) {
        const uploadResult = await uploadPaymentProof();
        paymentProofPath = uploadResult?.filePath || paymentProofPath;
      }

      const paymentData = {
        ...formData,
        cooperative_participation_id: participationId,
        payment_proof_file_path: paymentProofPath
      };

      if (selectedPayment) {
        const { error } = await supabase
          .from('cooperative_quota_payments')
          .update(paymentData)
          .eq('id', selectedPayment.id);
        if (error) throw error;
        toast({ title: "Sucesso", description: "Pagamento atualizado com sucesso" });
      } else {
        const { error } = await supabase
          .from('cooperative_quota_payments')
          .insert([paymentData]);
        if (error) throw error;
        toast({ title: "Sucesso", description: "Pagamento adicionado com sucesso" });
      }

      fetchPayments();
      onPaymentsUpdate?.();
      setIsAddModalOpen(false);
      setIsEditModalOpen(false);
      resetForm();
    } catch (error) {
      console.error('Error saving payment:', error);
      toast({ title: "Erro", description: "Erro ao salvar pagamento", variant: "destructive" });
    } finally {
      setLoading(false);
    }
  };

  const handleEdit = (payment: CooperativeQuotaPayment) => {
    setSelectedPayment(payment);
    setFormData({
      installment_number: payment.installment_number,
      amount: payment.amount,
      due_date: formatDateForInput(payment.due_date),
      payment_date: payment.payment_date ? formatDateForInput(payment.payment_date) : '',
      payment_method: payment.payment_method || '',
      status: payment.status,
      notes: payment.notes || ''
    });
    setIsEditModalOpen(true);
  };

  const handleDelete = async (id: string) => {
    if (!confirm('Tem certeza que deseja excluir este pagamento?')) return;
    try {
      const { error } = await supabase
        .from('cooperative_quota_payments')
        .delete()
        .eq('id', id);
      if (error) throw error;
      toast({ title: "Sucesso", description: "Pagamento excluído com sucesso" });
      fetchPayments();
      onPaymentsUpdate?.();
    } catch (error) {
      console.error('Error deleting payment:', error);
      toast({ title: "Erro", description: "Erro ao excluir pagamento", variant: "destructive" });
    }
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'paid': return <Badge variant="default">Pago</Badge>;
      case 'pending': return <Badge variant="secondary">Pendente</Badge>;
      case 'overdue': return <Badge variant="destructive">Em Atraso</Badge>;
      default: return <Badge variant="outline">{status}</Badge>;
    }
  };

  const totalPaid = payments.filter(p => p.status === 'paid').reduce((sum, p) => sum + p.amount, 0);
  const totalPending = payments.filter(p => p.status !== 'paid').reduce((sum, p) => sum + p.amount, 0);

  const globalTotalPaid = memberSummaries.reduce((sum, m) => sum + m.total_paid, 0);
  const globalTotalPending = globalQuotaValue - globalTotalPaid;

  const formatCurrency = (value: number) =>
    `R$ ${value.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}`;

  const renderPaymentForm = (isEdit: boolean) => (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-4">
        <div>
          <Label>Parcela</Label>
          <Input type="number" value={formData.installment_number} onChange={(e) => setFormData({...formData, installment_number: parseInt(e.target.value)})} />
        </div>
        <div>
          <Label>Valor (R$)</Label>
          <Input type="number" step="0.01" value={formData.amount} onChange={(e) => setFormData({...formData, amount: parseFloat(e.target.value)})} />
        </div>
      </div>
      <div className="grid grid-cols-2 gap-4">
        <div>
          <Label>Data de Vencimento</Label>
          <Input type="date" value={formData.due_date} onChange={(e) => setFormData({...formData, due_date: e.target.value})} />
        </div>
        <div>
          <Label>Data de Pagamento</Label>
          <Input type="date" value={formData.payment_date} onChange={(e) => setFormData({...formData, payment_date: e.target.value})} />
        </div>
      </div>
      <div className="grid grid-cols-2 gap-4">
        <div>
          <Label>Método de Pagamento</Label>
          <Select value={formData.payment_method} onValueChange={(value) => setFormData({...formData, payment_method: value})}>
            <SelectTrigger><SelectValue placeholder="Selecione" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="pix">PIX</SelectItem>
              <SelectItem value="transferencia">Transferência</SelectItem>
              <SelectItem value="dinheiro">Dinheiro</SelectItem>
              <SelectItem value="cheque">Cheque</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div>
          <Label>Status</Label>
          <Select value={formData.status} onValueChange={(value) => setFormData({...formData, status: value})}>
            <SelectTrigger><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="pending">Pendente</SelectItem>
              <SelectItem value="paid">Pago</SelectItem>
              <SelectItem value="overdue">Em Atraso</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>
      <div>
        <Label>Comprovante de Pagamento</Label>
        <Input type="file" accept="image/*,.pdf" onChange={handleFileChange} />
        {isEdit && selectedPayment?.payment_proof_file_path && (
          <p className="text-sm text-muted-foreground mt-1">Arquivo atual anexado</p>
        )}
      </div>
      <div>
        <Label>Observações</Label>
        <Textarea value={formData.notes} onChange={(e) => setFormData({...formData, notes: e.target.value})} rows={3} />
      </div>
      <div className="flex justify-end space-x-2">
        <Button variant="outline" onClick={() => isEdit ? setIsEditModalOpen(false) : setIsAddModalOpen(false)}>Cancelar</Button>
        <Button onClick={handleSubmit} disabled={loading}>{loading ? 'Salvando...' : 'Salvar'}</Button>
      </div>
    </div>
  );

  // Global Dashboard View
  if (showGlobalDashboard) {
    if (globalError) {
      return (
        <Card>
          <CardHeader>
            <CardTitle className="text-destructive">Erro ao carregar Cota Parte</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <p className="text-sm text-muted-foreground">{globalError}</p>
            <Button variant="outline" onClick={fetchGlobalData}>Tentar novamente</Button>
          </CardContent>
        </Card>
      );
    }
    return (
      <div className="space-y-6">
        {loadingGlobal && (
          <div className="text-sm text-muted-foreground">Carregando dados de cota parte...</div>
        )}
        {/* Global Summary Cards */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Cota Parte Global</CardTitle>
              <Dialog open={isSettingsOpen} onOpenChange={setIsSettingsOpen}>
                <DialogTrigger asChild>
                  <Button variant="ghost" size="sm"><Settings className="h-4 w-4" /></Button>
                </DialogTrigger>
                <DialogContent className="max-w-sm">
                  <DialogHeader>
                    <DialogTitle>Configurar Cota Parte Global</DialogTitle>
                  </DialogHeader>
                  <div className="space-y-4">
                    <div>
                      <Label>Valor Global da Cota Parte (R$)</Label>
                      <Input type="number" step="0.01" value={newGlobalQuota} onChange={(e) => setNewGlobalQuota(parseFloat(e.target.value) || 0)} />
                    </div>
                    <div className="flex justify-end space-x-2">
                      <Button variant="outline" onClick={() => setIsSettingsOpen(false)}>Cancelar</Button>
                      <Button onClick={handleSaveGlobalQuota}>Salvar</Button>
                    </div>
                  </div>
                </DialogContent>
              </Dialog>
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{formatCurrency(globalQuotaValue)}</div>
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Total Realizado</CardTitle>
              <DollarSign className="h-4 w-4 text-green-600" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold text-green-600">{formatCurrency(globalTotalPaid)}</div>
              {globalQuotaValue > 0 && (
                <p className="text-xs text-muted-foreground mt-1">
                  {((globalTotalPaid / globalQuotaValue) * 100).toFixed(1)}% do global
                </p>
              )}
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Total Pendente</CardTitle>
              <DollarSign className="h-4 w-4 text-orange-600" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold text-orange-600">{formatCurrency(Math.max(0, globalTotalPending))}</div>
            </CardContent>
          </Card>
        </div>

        {/* Members Quota Table */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center space-x-2">
              <DollarSign className="h-5 w-5" />
              <span>Acompanhamento de Cotas por Membro</span>
            </CardTitle>
          </CardHeader>
          <CardContent>
            {memberSummaries.length > 0 ? (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="w-8"></TableHead>
                    <TableHead>Membro</TableHead>
                    <TableHead>Início Cobrança</TableHead>
                    <TableHead>Parcelas</TableHead>
                    <TableHead>Valor da Cota</TableHead>
                    <TableHead>Total Pago</TableHead>
                    <TableHead>Saldo Devedor</TableHead>
                    <TableHead>Status</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {memberSummaries.map((summary) => {
                    const isExpanded = expandedMembers.has(summary.participation_id);
                    const paidCount = summary.payments.filter(p => p.status === 'paid').length;
                    const toggle = () => {
                      setExpandedMembers(prev => {
                        const next = new Set(prev);
                        next.has(summary.participation_id)
                          ? next.delete(summary.participation_id)
                          : next.add(summary.participation_id);
                        return next;
                      });
                    };
                    return (
                      <React.Fragment key={summary.participation_id}>
                        <TableRow className="cursor-pointer hover:bg-muted/40" onClick={toggle}>
                          <TableCell>
                            {isExpanded ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
                          </TableCell>
                          <TableCell className="font-medium">{summary.member_name}</TableCell>
                          <TableCell>{summary.payment_start_date ? formatDateForDisplay(summary.payment_start_date) : '-'}</TableCell>
                          <TableCell>
                            {paidCount}/{summary.total_installments ?? (summary.payments.length || '-')}
                          </TableCell>
                          <TableCell>{formatCurrency(summary.quota_value)}</TableCell>
                          <TableCell className="text-green-600">{formatCurrency(summary.total_paid)}</TableCell>
                          <TableCell className={summary.pending > 0 ? 'text-orange-600' : 'text-green-600'}>
                            {formatCurrency(Math.max(0, summary.pending))}
                          </TableCell>
                          <TableCell>
                            {summary.pending <= 0 ? (
                              <Badge variant="default">Quitado</Badge>
                            ) : summary.total_paid > 0 ? (
                              <Badge variant="secondary">Parcial</Badge>
                            ) : (
                              <Badge variant="destructive">Pendente</Badge>
                            )}
                          </TableCell>
                        </TableRow>
                        {isExpanded && (
                          <TableRow>
                            <TableCell colSpan={8} className="bg-muted/20 p-4">
                              {summary.payments.length > 0 ? (
                                <Table>
                                  <TableHeader>
                                    <TableRow>
                                      <TableHead>Parcela</TableHead>
                                      <TableHead>Vencimento</TableHead>
                                      <TableHead>Pagamento</TableHead>
                                      <TableHead>Valor</TableHead>
                                      <TableHead>Método</TableHead>
                                      <TableHead>Status</TableHead>
                                    </TableRow>
                                  </TableHeader>
                                  <TableBody>
                                    {summary.payments.map(pay => (
                                      <TableRow key={pay.id}>
                                        <TableCell>{pay.installment_number}ª</TableCell>
                                        <TableCell>{formatDateForDisplay(pay.due_date)}</TableCell>
                                        <TableCell>{pay.payment_date ? formatDateForDisplay(pay.payment_date) : '-'}</TableCell>
                                        <TableCell>{formatCurrency(Number(pay.amount || 0))}</TableCell>
                                        <TableCell>{pay.payment_method || '-'}</TableCell>
                                        <TableCell>{getStatusBadge(pay.status)}</TableCell>
                                      </TableRow>
                                    ))}
                                  </TableBody>
                                </Table>
                              ) : (
                                <div className="text-sm text-muted-foreground text-center py-2">
                                  Nenhum pagamento registrado para este membro.
                                </div>
                              )}
                            </TableCell>
                          </TableRow>
                        )}
                      </React.Fragment>
                    );
                  })}
                </TableBody>
              </Table>
            ) : (
              <div className="text-center py-8 text-muted-foreground">
                Nenhuma participação registrada
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    );
  }

  // Individual Participation View
  return (
    <Card>
      <CardHeader>
        <div className="flex justify-between items-center">
          <CardTitle className="flex items-center space-x-2">
            <DollarSign className="h-5 w-5" />
            <span>Pagamentos da Cota</span>
          </CardTitle>
          <Dialog open={isAddModalOpen} onOpenChange={setIsAddModalOpen}>
            <DialogTrigger asChild>
              <Button onClick={resetForm}>
                <Plus className="h-4 w-4 mr-2" />
                Adicionar Pagamento
              </Button>
            </DialogTrigger>
            <DialogContent className="max-w-md">
              <DialogHeader>
                <DialogTitle>Adicionar Pagamento</DialogTitle>
              </DialogHeader>
              {renderPaymentForm(false)}
            </DialogContent>
          </Dialog>
        </div>
      </CardHeader>
      <CardContent>
        <div className="grid grid-cols-3 gap-4 mb-6">
          <div className="text-center">
            <div className="text-2xl font-bold text-green-600">{formatCurrency(totalPaid)}</div>
            <div className="text-sm text-muted-foreground">Total Pago</div>
          </div>
          <div className="text-center">
            <div className="text-2xl font-bold text-orange-600">{formatCurrency(totalPending)}</div>
            <div className="text-sm text-muted-foreground">Total Pendente</div>
          </div>
          <div className="text-center">
            <div className="text-2xl font-bold">{formatCurrency(quotaValue)}</div>
            <div className="text-sm text-muted-foreground">Valor Total da Cota</div>
          </div>
        </div>

        {payments.length > 0 ? (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Parcela</TableHead>
                <TableHead>Valor</TableHead>
                <TableHead>Vencimento</TableHead>
                <TableHead>Pagamento</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Ações</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {payments.map((payment) => (
                <TableRow key={payment.id}>
                  <TableCell>{payment.installment_number}ª</TableCell>
                  <TableCell>{formatCurrency(payment.amount)}</TableCell>
                  <TableCell>{formatDateForDisplay(payment.due_date)}</TableCell>
                  <TableCell>{payment.payment_date ? formatDateForDisplay(payment.payment_date) : '-'}</TableCell>
                  <TableCell>{getStatusBadge(payment.status)}</TableCell>
                  <TableCell>
                    <div className="flex space-x-2">
                      <Button variant="outline" size="sm" onClick={() => handleEdit(payment)}>
                        <Edit className="h-4 w-4" />
                      </Button>
                      <Button variant="outline" size="sm" onClick={() => handleDelete(payment.id)}>
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        ) : (
          <div className="text-center py-8 text-muted-foreground">
            Nenhum pagamento registrado
          </div>
        )}

        <Dialog open={isEditModalOpen} onOpenChange={setIsEditModalOpen}>
          <DialogContent className="max-w-md">
            <DialogHeader>
              <DialogTitle>Editar Pagamento</DialogTitle>
            </DialogHeader>
            {renderPaymentForm(true)}
          </DialogContent>
        </Dialog>
      </CardContent>
    </Card>
  );
};

export default CooperativeQuotaPayments;
