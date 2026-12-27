import React, { useState, useEffect } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Calculator, Receipt, DollarSign, Truck, Check, Upload, FileDown, Calendar } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { FIRMADAS } from '@/lib/vendas';
import { useToast } from '@/hooks/use-toast';
import { useQuery } from '@tanstack/react-query';
import jsPDF from 'jspdf';
import { exportToXLSX } from '@/utils/xlsxExport';
import { formatDateBR, formatCurrencyBR, getCurrentDateStringBR } from '@/utils/dateUtils';
import { useOrganizationId } from '@/hooks/useOrganizationId';

interface RouteProduction {
  id: string;
  route_id: string;
  production_id: string;
  delivery_order: number;
  validated_quantity?: number;
  original_quantity?: number;
  validation_status?: 'pending' | 'validated' | 'discrepancy';
  validated_at?: string;
  validated_by?: string;
  validation_notes?: string;
  member_production: {
    id: string;
    product_type: string;
    quantity: number;
    unit: string;
    production_date: string;
    member: {
      id: string;
      name: string;
      bank_name?: string;
      bank_code?: string;
      branch?: string;
      account_number?: string;
      account_type?: string;
      account_holder_name?: string;
      pix_key?: string;
      pix_key_type?: string;
      community_id?: string;
      city?: string;
      communities?: {
        name: string;
      };
    };
  };
}

interface DeliveryRoute {
  id: string;
  route_name: string;
  route_date: string;
  status: string;
}

interface PaymentCalculation {
  productionId: string;
  baseValue: number;
  logisticsCost: number;
  cooperativeMargin: number;
  finalValue: number;
  unitPrice: number;
}

interface ContractProductPrice {
  product_type: string;
  value_per_unit: number;
}

const MemberPaymentsTab = () => {
  const organizationId = useOrganizationId();
  const [selectedRoute, setSelectedRoute] = useState<string>('');
  const [routeProductions, setRouteProductions] = useState<RouteProduction[]>([]);
  const [paymentCalculations, setPaymentCalculations] = useState<PaymentCalculation[]>([]);
  const [contractProductPrices, setContractProductPrices] = useState<ContractProductPrice[]>([]);
  const [logisticsCostPercentages, setLogisticsCostPercentages] = useState<{ [key: string]: number }>({});
  const [cooperativeMarginPercentages, setCooperativeMarginPercentages] = useState<{ [key: string]: number }>({});
  const [isCalculating, setIsCalculating] = useState(false);
  const [confirmingPayment, setConfirmingPayment] = useState<string | null>(null);
  const [paymentProof, setPaymentProof] = useState<File | null>(null);
  const [confirmedPayments, setConfirmedPayments] = useState<Set<string>>(new Set());
  
  // Estados para relatórios
  const [startDate, setStartDate] = useState<string>('');
  const [endDate, setEndDate] = useState<string>('');
  const [isGeneratingReport, setIsGeneratingReport] = useState(false);
  
  const { toast } = useToast();

  // Buscar rotas disponíveis
  const { data: routes = [] } = useQuery({
    queryKey: ['delivery-routes'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('delivery_routes')
        .select('*')
        .eq('status', 'completed')
        .order('route_date', { ascending: false });
      
      if (error) throw error;
      return data || [];
    },
  });

  // Buscar pagamentos já confirmados com valores completos
  const { data: existingPayments = [] } = useQuery({
    queryKey: ['member-payments', selectedRoute],
    queryFn: async () => {
      if (!selectedRoute) return [];
      
      const { data, error } = await supabase
        .from('member_payments')
        .select('*')
        .eq('route_id', selectedRoute);
      
      if (error) throw error;
      return data || [];
    },
    enabled: !!selectedRoute,
  });

  // Atualizar lista de pagamentos confirmados
  useEffect(() => {
    const confirmedIds = new Set(
      existingPayments
        .filter(payment => payment.status === 'confirmed')
        .map(payment => payment.production_id)
    );
    setConfirmedPayments(confirmedIds);
  }, [existingPayments]);

  // Buscar preços dos produtos do contrato
  const fetchContractProductPrices = async () => {
    try {
      const { data, error } = await supabase
        .from('contract_products')
        .select('product_type, value_per_unit, contracts!inner(etapa)')
        .in('contracts.etapa', FIRMADAS)
        .gt('value_per_unit', 0);
      
      if (error) throw error;
      setContractProductPrices(data || []);
    } catch (error) {
      console.error('Error fetching contract product prices:', error);
      toast({
        title: 'Erro',
        description: 'Erro ao carregar preços dos produtos do contrato',
        variant: 'destructive'
      });
    }
  };

  // Buscar produções da rota selecionada
  const fetchRouteProductions = async (routeId: string) => {
    try {
      const { data, error } = await supabase
        .from('route_productions')
        .select(`
          *,
          member_production!inner(
            *,
            members!inner(
              *,
              communities(name)
            )
          )
        `)
        .eq('route_id', routeId);

      if (error) throw error;

      const formattedData = data?.map(item => ({
        ...item,
        validation_status: (item.validation_status as 'pending' | 'validated' | 'discrepancy') || 'pending',
        member_production: {
          ...item.member_production,
          member: {
            ...item.member_production.members,
            communities: item.member_production.members.communities
          }
        }
      })) || [];

      setRouteProductions(formattedData);
      
      // Inicializar percentuais padrão
      const initialLogistics: { [key: string]: number } = {};
      const initialMargins: { [key: string]: number } = {};
      
      formattedData.forEach(prod => {
        initialLogistics[prod.production_id] = 10.0; // 10% padrão
        initialMargins[prod.production_id] = 5.0; // 5% padrão
      });
      
      setLogisticsCostPercentages(initialLogistics);
      setCooperativeMarginPercentages(initialMargins);

    } catch (error) {
      console.error('Error fetching route productions:', error);
      toast({
        title: 'Erro',
        description: 'Erro ao carregar produções da rota',
        variant: 'destructive'
      });
    }
  };

  useEffect(() => {
    if (selectedRoute) {
      fetchRouteProductions(selectedRoute);
    }
  }, [selectedRoute]);

  useEffect(() => {
    fetchContractProductPrices();
  }, []);

  // Função para obter preço unitário do produto do contrato
  const getUnitPriceFromContract = (productType: string): number => {
    const contractProduct = contractProductPrices.find(cp => 
      cp.product_type?.toLowerCase() === productType?.toLowerCase()
    );
    return contractProduct ? contractProduct.value_per_unit : 0;
  };

  const handleLogisticsCostChange = (productionId: string, percentage: number) => {
    setLogisticsCostPercentages(prev => ({
      ...prev,
      [productionId]: percentage
    }));
  };

  const handleCooperativeMarginChange = (productionId: string, percentage: number) => {
    setCooperativeMarginPercentages(prev => ({
      ...prev,
      [productionId]: percentage
    }));
  };

  const calculatePayments = () => {
    setIsCalculating(true);
    
    const calculations: PaymentCalculation[] = routeProductions.map(production => {
      // Se o pagamento já foi confirmado, usar os valores reais do banco de dados
      if (confirmedPayments.has(production.production_id)) {
        const confirmedPayment = existingPayments.find(p => p.production_id === production.production_id && p.status === 'confirmed');
        if (confirmedPayment) {
          return {
            productionId: production.production_id,
            baseValue: confirmedPayment.base_value,
            logisticsCost: confirmedPayment.logistics_cost,
            cooperativeMargin: confirmedPayment.cooperative_margin,
            finalValue: confirmedPayment.final_value,
            unitPrice: confirmedPayment.unit_price
          };
        }
      }
      
      // Buscar preço unitário do produto do contrato
      const unitPrice = getUnitPriceFromContract(production.member_production.product_type);
      const logisticsPercentage = logisticsCostPercentages[production.production_id] || 0;
      const marginPercentage = cooperativeMarginPercentages[production.production_id] || 0;
      
      // Usar a quantidade validada se disponível, senão usar a quantidade original
      const quantity = production.validated_quantity || production.member_production.quantity;
      const baseValue = quantity * unitPrice;
      const logisticsCost = baseValue * (logisticsPercentage / 100);
      const cooperativeMargin = baseValue * (marginPercentage / 100);
      const finalValue = baseValue - logisticsCost - cooperativeMargin;

      return {
        productionId: production.production_id,
        baseValue,
        logisticsCost,
        cooperativeMargin,
        finalValue,
        unitPrice
      };
    });

    setPaymentCalculations(calculations);
    setIsCalculating(false);
    
    toast({
      title: 'Sucesso',
      description: 'Cálculos de pagamento realizados com preços dos contratos'
    });
  };

  const confirmPayment = async (production: RouteProduction) => {
    const calculation = getPaymentCalculation(production.production_id);
    if (!calculation) {
      toast({
        title: 'Erro',
        description: 'Calcule os pagamentos primeiro',
        variant: 'destructive'
      });
      return;
    }

    try {
      let paymentProofPath = null;
      
      // Upload do comprovante se fornecido
      if (paymentProof) {
        const fileExt = paymentProof.name.split('.').pop();
        const fileName = `${production.production_id}_${Date.now()}.${fileExt}`;
        
        const { error: uploadError } = await supabase.storage
          .from('payment-proofs')
          .upload(fileName, paymentProof);
        
        if (uploadError) {
          throw uploadError;
        }
        
        paymentProofPath = fileName;
      }

      // Salvar pagamento confirmado
      const { error: insertError } = await supabase
        .from('member_payments')
        .insert({
          route_id: selectedRoute,
          production_id: production.production_id,
          member_id: production.member_production.member.id,
          predicted_payment_date: getCurrentDateStringBR(),
          confirmed_payment_date: getCurrentDateStringBR(),
          base_value: calculation.baseValue,
          logistics_cost: calculation.logisticsCost,
          cooperative_margin: calculation.cooperativeMargin,
          final_value: calculation.finalValue,
          unit_price: calculation.unitPrice,
          logistics_percentage: logisticsCostPercentages[production.production_id] || 0,
          cooperative_margin_percentage: cooperativeMarginPercentages[production.production_id] || 0,
          payment_proof_file_path: paymentProofPath,
          status: 'confirmed',
          organization_id: organizationId
        });

      if (insertError) {
        throw insertError;
      }

      // Registrar como despesa no cash outflows
      const { error: outflowError } = await supabase
        .from('cash_outflows')
        .insert({
          payment_date: getCurrentDateStringBR(),
          amount: calculation.finalValue,
          destination: 'pagamento_membro',
          beneficiary: production.member_production.member.name,
          payment_method: 'transfer',
          description: `Pagamento ao membro ${production.member_production.member.name} - ${production.member_production.product_type} (${production.member_production.quantity} ${production.member_production.unit})`,
          member_id: production.member_production.member.id,
          payment_file_path: paymentProofPath,
          organization_id: organizationId
        });

      if (outflowError) {
        throw outflowError;
      }

      // Atualizar estado local
      setConfirmedPayments(prev => new Set([...prev, production.production_id]));
      setConfirmingPayment(null);
      setPaymentProof(null);
      
      toast({
        title: 'Pagamento Confirmado',
        description: `Pagamento para ${production.member_production.member.name} foi confirmado e registrado como despesa`,
      });

    } catch (error) {
      console.error('Error confirming payment:', error);
      toast({
        title: 'Erro',
        description: 'Erro ao confirmar pagamento',
        variant: 'destructive'
      });
    }
  };

  const getPaymentCalculation = (productionId: string) => {
    return paymentCalculations.find(calc => calc.productionId === productionId);
  };

  const generatePaymentStatementPDF = async (production: RouteProduction) => {
    const calculation = getPaymentCalculation(production.production_id);
    if (!calculation) {
      toast({
        title: 'Erro',
        description: 'Calcule os pagamentos primeiro',
        variant: 'destructive'
      });
      return;
    }

    const member = production.member_production.member;
    const doc = new jsPDF();
    
    // Configuração do PDF
    doc.setFontSize(20);
    doc.text('ORDEM DE PAGAMENTO', 105, 20, { align: 'center' });
    
    doc.setFontSize(12);
    const currentDate = formatDateBR(new Date());
    doc.text(`Data: ${currentDate}`, 20, 40);
    
    // Dados do membro
    doc.text('DADOS DO BENEFICIÁRIO:', 20, 60);
    doc.text(`Nome: ${member.name}`, 20, 70);
    
    // Informações de comunidade e cidade
    if (member.communities?.name) {
      doc.text(`Comunidade: ${member.communities.name}`, 20, 80);
    }
    if (member.city) {
      doc.text(`Cidade: ${member.city}`, 20, 90);
    }
    
    // Dados bancários
    let yPosition = 100;
    if (member.bank_name) {
      doc.text(`Banco: ${member.bank_name}`, 20, yPosition);
      yPosition += 10;
      if (member.branch && member.account_number) {
        doc.text(`Agência: ${member.branch} | Conta: ${member.account_number}`, 20, yPosition);
        yPosition += 10;
      }
      if (member.account_holder_name) {
        doc.text(`Titular: ${member.account_holder_name}`, 20, yPosition);
        yPosition += 10;
      }
    }
    
    if (member.pix_key) {
      doc.text(`PIX: ${member.pix_key} (${member.pix_key_type || 'Não especificado'})`, 20, yPosition);
      yPosition += 10;
    }
    
    // Detalhes da produção com quantidade atualizada
    yPosition += 10;
    doc.text('DETALHES DO PAGAMENTO:', 20, yPosition);
    doc.text(`Produto: ${production.member_production.product_type}`, 20, yPosition + 10);
    doc.text(`Quantidade: ${production.member_production.quantity} ${production.member_production.unit}`, 20, yPosition + 20);
    doc.text(`Data da Produção: ${formatDateBR(production.member_production.production_date)}`, 20, yPosition + 30);
    
    // Cálculos financeiros
    const logisticsPercentage = logisticsCostPercentages[production.production_id] || 0;
    const marginPercentage = cooperativeMarginPercentages[production.production_id] || 0;
    
    doc.text(`Preço unitário (do contrato): ${formatCurrency(calculation.unitPrice)}`, 20, yPosition + 50);
    doc.text(`Valor base: ${formatCurrency(calculation.baseValue)}`, 20, yPosition + 60);
    doc.text(`Custo logístico (${logisticsPercentage}%): ${formatCurrency(calculation.logisticsCost)}`, 20, yPosition + 70);
    doc.text(`Margem cooperativa (${marginPercentage}%): ${formatCurrency(calculation.cooperativeMargin)}`, 20, yPosition + 80);
    
    // Valor final destacado
    doc.setFontSize(14);
    doc.text(`VALOR A PAGAR: ${formatCurrency(calculation.finalValue)}`, 20, yPosition + 100);
    
    // Assinaturas
    doc.setFontSize(10);
    doc.text('_______________________', 40, yPosition + 140);
    doc.text('Responsável Financeiro', 50, yPosition + 150);
    
    doc.text('_______________________', 140, yPosition + 140);
    doc.text('Beneficiário', 160, yPosition + 150);
    
    // Salvar o PDF
    const fileName = `ordem_pagamento_${member.name.replace(/\s+/g, '_')}_${currentDate.replace(/\//g, '-')}.pdf`;
    doc.save(fileName);
    
    toast({
      title: 'PDF Gerado',
      description: `Ordem de pagamento para ${member.name} foi gerada com sucesso`
    });
  };

  const formatCurrency = (value: number) => {
    return new Intl.NumberFormat('pt-BR', {
      style: 'currency',
      currency: 'BRL'
    }).format(value);
  };

  const generatePaymentsExcelReport = async () => {
    if (!startDate || !endDate) {
      toast({
        title: 'Erro',
        description: 'Selecione as datas de início e fim para o relatório',
        variant: 'destructive'
      });
      return;
    }

    setIsGeneratingReport(true);

    try {
      // Buscar todos os pagamentos no período especificado
      const { data: payments, error } = await supabase
        .from('member_payments')
        .select(`
          *,
          members(name, city, communities(name)),
          delivery_routes(route_name, route_date),
          member_production(product_type, quantity, unit)
        `)
        .gte('confirmed_payment_date', startDate)
        .lte('confirmed_payment_date', endDate)
        .order('confirmed_payment_date', { ascending: false });

      if (error) throw error;

      // Preparar dados para Excel - filtrando registros com dados completos
      const excelData = (payments || [])
        .filter(payment => payment.members && payment.delivery_routes && payment.member_production)
        .map(payment => ({
        'Data Pagamento': payment.confirmed_payment_date ? formatDateBR(payment.confirmed_payment_date) : 'Pendente',
        'Rota': payment.delivery_routes?.route_name || 'N/A',
        'Data Rota': payment.delivery_routes?.route_date ? formatDateBR(payment.delivery_routes.route_date) : 'N/A',
        'Membro': payment.members?.name || 'N/A',
        'Cidade': payment.members?.city || 'N/A',
        'Comunidade': payment.members?.communities?.name || 'N/A',
        'Produto': payment.member_production?.product_type || 'N/A',
        'Quantidade': payment.member_production ? `${payment.member_production.quantity} ${payment.member_production.unit}` : 'N/A',
        'Preço Unitário': payment.unit_price,
        'Valor Base': payment.base_value,
        'Custo Logística': payment.logistics_cost,
        'Margem Cooperativa': payment.cooperative_margin,
        'Valor Final': payment.final_value,
        'Status': payment.status === 'confirmed' ? 'Confirmado' : 'Pendente'
      }));

      // Gerar Excel
      if (excelData.length === 0) {
        toast({
          title: 'Aviso',
          description: 'Nenhum pagamento encontrado no período selecionado',
          variant: 'destructive'
        });
        return;
      }

      // Usar a função exportToXLSX
      exportToXLSX({
        title: 'Relatório de Pagamentos por Período',
        filename: `relatorio_pagamentos_${startDate}_a_${endDate}`,
        columns: [
          { header: 'Data Pagamento', dataKey: 'Data Pagamento' },
          { header: 'Rota', dataKey: 'Rota' },
          { header: 'Data Rota', dataKey: 'Data Rota' },
          { header: 'Membro', dataKey: 'Membro' },
          { header: 'Cidade', dataKey: 'Cidade' },
          { header: 'Comunidade', dataKey: 'Comunidade' },
          { header: 'Produto', dataKey: 'Produto' },
          { header: 'Quantidade', dataKey: 'Quantidade' },
          { header: 'Preço Unitário', dataKey: 'Preço Unitário' },
          { header: 'Valor Base', dataKey: 'Valor Base' },
          { header: 'Custo Logística', dataKey: 'Custo Logística' },
          { header: 'Margem Cooperativa', dataKey: 'Margem Cooperativa' },
          { header: 'Valor Final', dataKey: 'Valor Final' },
          { header: 'Status', dataKey: 'Status' }
        ],
        data: excelData
      });

      toast({
        title: 'Relatório Gerado',
        description: `Relatório Excel com ${excelData.length} pagamentos foi gerado com sucesso`
      });

    } catch (error) {
      console.error('Error generating report:', error);
      toast({
        title: 'Erro',
        description: 'Erro ao gerar relatório',
        variant: 'destructive'
      });
    } finally {
      setIsGeneratingReport(false);
    }
  };

  const totalPayments = paymentCalculations.reduce((sum, calc) => sum + calc.finalValue, 0);

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <DollarSign className="h-5 w-5" />
            Pagamentos de Membros - Produções Entregues
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex gap-4 items-end">
            <div className="flex-1">
              <Label htmlFor="route">Selecionar Rota</Label>
              <Select value={selectedRoute} onValueChange={setSelectedRoute}>
                <SelectTrigger>
                  <SelectValue placeholder="Escolha uma rota concluída" />
                </SelectTrigger>
                <SelectContent>
                  {routes.map((route) => (
                    <SelectItem key={route.id} value={route.id}>
                      {route.route_name} - {formatDateBR(route.route_date)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            
            {selectedRoute && routeProductions.length > 0 && (
              <Button 
                onClick={calculatePayments} 
                disabled={isCalculating}
                className="flex items-center gap-2"
              >
                <Calculator className="h-4 w-4" />
                {isCalculating ? 'Calculando...' : 'Calcular Pagamentos'}
              </Button>
            )}
          </div>

          {paymentCalculations.length > 0 && (
            <div className="p-4 bg-green-50 rounded-lg border">
              <div className="flex items-center justify-between">
                <span className="font-medium text-green-800">Total de Pagamentos:</span>
                <span className="text-2xl font-bold text-green-600">
                  {formatCurrency(totalPayments)}
                </span>
              </div>
              <p className="text-sm text-green-700 mt-2">
                * Preços extraídos automaticamente dos produtos do contrato
              </p>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Seção de Relatórios */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <FileDown className="h-5 w-5" />
            Relatórios de Pagamentos por Período
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-end">
            <div>
              <Label htmlFor="start-date">Data Início</Label>
              <Input
                id="start-date"
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="mt-1"
              />
            </div>
            
            <div>
              <Label htmlFor="end-date">Data Fim</Label>
              <Input
                id="end-date"
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="mt-1"
              />
            </div>
            
            <Button 
              onClick={generatePaymentsExcelReport}
              disabled={isGeneratingReport || !startDate || !endDate}
              className="flex items-center gap-2"
            >
              <FileDown className="h-4 w-4" />
              {isGeneratingReport ? 'Gerando...' : 'Gerar Relatório Excel'}
            </Button>
          </div>
          
          <div className="text-sm text-muted-foreground">
            <p>• O relatório incluirá todos os pagamentos (confirmados e pendentes) realizados no período selecionado</p>
            <p>• Serão exibidas informações completas: membro, rota, produto, valores e status do pagamento</p>
            <p>• O arquivo será baixado no formato XLSX (Excel)</p>
          </div>
        </CardContent>
      </Card>

      {selectedRoute && routeProductions.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Truck className="h-5 w-5" />
              Produções da Rota Selecionada
            </CardTitle>
          </CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Membro</TableHead>
                  <TableHead>Produto</TableHead>
                  <TableHead>Quantidade</TableHead>
                  <TableHead>Preço/Un. (Contrato)</TableHead>
                  <TableHead>Custo Log. (%)</TableHead>
                  <TableHead>Margem Coop. (%)</TableHead>
                  <TableHead>Valor Base</TableHead>
                  <TableHead>Custo Logística</TableHead>
                  <TableHead>Margem Coop.</TableHead>
                  <TableHead>Valor Final</TableHead>
                  <TableHead>Dados Bancários</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Ações</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {routeProductions.map((production) => {
                  const calculation = getPaymentCalculation(production.production_id);
                  const member = production.member_production.member;
                  const isConfirmed = confirmedPayments.has(production.production_id);
                  const contractPrice = getUnitPriceFromContract(production.member_production.product_type);
                  
                  return (
                    <TableRow key={production.id}>
                      <TableCell className="font-medium">
                        {member.name}
                      </TableCell>
                      <TableCell>
                        {production.member_production.product_type}
                      </TableCell>
                      <TableCell>
                        <div className="flex flex-col">
                          <span className="font-medium">
                            {production.validated_quantity ? 
                              `${production.validated_quantity} ${production.member_production.unit}` :
                              `${production.member_production.quantity} ${production.member_production.unit}`
                            }
                          </span>
                          <span className="text-xs text-muted-foreground">
                            {production.validated_quantity ? 
                              `(Validada: ${production.validated_quantity}, Original: ${production.original_quantity || production.member_production.quantity})` :
                              '(Pendente validação)'
                            }
                          </span>
                          {production.validation_status === 'discrepancy' && (
                            <Badge variant="destructive" className="text-xs mt-1">
                              Discrepância
                            </Badge>
                          )}
                        </div>
                      </TableCell>
                      <TableCell>
                        <div className="flex flex-col">
                          <span className="font-medium text-blue-600">
                            {formatCurrency(contractPrice)}
                          </span>
                          {contractPrice === 0 && (
                            <span className="text-xs text-red-500">
                              Não encontrado no contrato
                            </span>
                          )}
                        </div>
                      </TableCell>
                      <TableCell>
                        <Input
                          type="number"
                          step="0.1"
                          min="0"
                          max="100"
                          value={logisticsCostPercentages[production.production_id] || 0}
                          onChange={(e) => handleLogisticsCostChange(production.production_id, parseFloat(e.target.value) || 0)}
                          className="w-16"
                          disabled={isConfirmed}
                        />
                      </TableCell>
                      <TableCell>
                        <Input
                          type="number"
                          step="0.1"
                          min="0"
                          max="100"
                          value={cooperativeMarginPercentages[production.production_id] || 0}
                          onChange={(e) => handleCooperativeMarginChange(production.production_id, parseFloat(e.target.value) || 0)}
                          className="w-16"
                          disabled={isConfirmed}
                        />
                      </TableCell>
                      <TableCell>
                        {calculation ? formatCurrency(calculation.baseValue) : '-'}
                      </TableCell>
                      <TableCell>
                        {calculation ? formatCurrency(calculation.logisticsCost) : '-'}
                      </TableCell>
                      <TableCell>
                        {calculation ? formatCurrency(calculation.cooperativeMargin) : '-'}
                      </TableCell>
                      <TableCell className="font-bold">
                        {calculation ? formatCurrency(calculation.finalValue) : '-'}
                      </TableCell>
                      <TableCell>
                        <div className="space-y-1 text-sm">
                          {member.bank_name && (
                            <div><strong>Banco:</strong> {member.bank_name}</div>
                          )}
                          {member.branch && member.account_number && (
                            <div><strong>Ag/Conta:</strong> {member.branch} / {member.account_number}</div>
                          )}
                          {member.pix_key && (
                            <div><strong>PIX:</strong> {member.pix_key}</div>
                          )}
                          {!member.bank_name && !member.pix_key && (
                            <Badge variant="destructive">Sem dados bancários</Badge>
                          )}
                        </div>
                      </TableCell>
                      <TableCell>
                        {isConfirmed ? (
                          <Badge variant="default" className="bg-green-100 text-green-800">
                            <Check className="h-3 w-3 mr-1" />
                            Confirmado
                          </Badge>
                        ) : (
                          <Badge variant="outline">Pendente</Badge>
                        )}
                      </TableCell>
                      <TableCell>
                        <div className="flex gap-2">
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => generatePaymentStatementPDF(production)}
                            disabled={!calculation}
                            className="flex items-center gap-1"
                          >
                            <Receipt className="h-3 w-3" />
                            PDF
                          </Button>
                          
                          {!isConfirmed && (
                            <Dialog>
                              <DialogTrigger asChild>
                                <Button
                                  variant="default"
                                  size="sm"
                                  disabled={!calculation || contractPrice === 0}
                                  className="flex items-center gap-1"
                                >
                                  <Check className="h-3 w-3" />
                                  Confirmar
                                </Button>
                              </DialogTrigger>
                              <DialogContent>
                                <DialogHeader>
                                  <DialogTitle>Confirmar Pagamento</DialogTitle>
                                </DialogHeader>
                                <div className="space-y-4">
                                  <div>
                                    <p><strong>Membro:</strong> {member.name}</p>
                                    <p><strong>Produto:</strong> {production.member_production.product_type}</p>
                                    <p><strong>Preço Unitário (Contrato):</strong> {formatCurrency(contractPrice)}</p>
                                    <p><strong>Valor Final:</strong> {calculation && formatCurrency(calculation.finalValue)}</p>
                                  </div>
                                  
                                  <div>
                                    <Label htmlFor="payment-proof">Comprovante de Pagamento (opcional)</Label>
                                    <Input
                                      id="payment-proof"
                                      type="file"
                                      accept=".pdf,.jpg,.jpeg,.png"
                                      onChange={(e) => setPaymentProof(e.target.files?.[0] || null)}
                                      className="mt-1"
                                    />
                                  </div>
                                  
                                  <div className="flex gap-2">
                                    <Button
                                      onClick={() => confirmPayment(production)}
                                      className="flex-1"
                                    >
                                      <Check className="h-4 w-4 mr-2" />
                                      Confirmar Pagamento
                                    </Button>
                                  </div>
                                </div>
                              </DialogContent>
                            </Dialog>
                          )}
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      )}

      {selectedRoute && routeProductions.length === 0 && (
        <Card>
          <CardContent className="py-8 text-center text-muted-foreground">
            Nenhuma produção encontrada para esta rota.
          </CardContent>
        </Card>
      )}
    </div>
  );
};

export default MemberPaymentsTab;
