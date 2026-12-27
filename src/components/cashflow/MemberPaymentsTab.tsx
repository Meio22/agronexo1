import React, { useState, useEffect } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import { Calculator, Receipt, DollarSign, Truck, Check, FileDown } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { FIRMADAS } from '@/lib/vendas';
import { useToast } from '@/hooks/use-toast';
import { useQuery } from '@tanstack/react-query';
import jsPDF from 'jspdf';
import { exportToXLSX } from '@/utils/xlsxExport';
import { formatDateBR } from '@/utils/dateUtils';
import { useOrganizationId } from '@/hooks/useOrganizationId';
import { useRegras } from '@/hooks/useRepasse';
import { calcularRepasse } from '@/lib/cota';
import { ConfirmarRepasseDialog } from '@/components/repasse/ConfirmarRepasseDialog';
import { DescontosFeitos } from '@/components/repasse/DescontosFeitos';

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
  discounts: number;
  paidValue: number;
  unitPrice: number;
}

interface ContractProductPrice {
  product_type: string;
  value_per_unit: number;
}

const MemberPaymentsTab = () => {
  const organizationId = useOrganizationId();
  const { data: regras } = useRegras(organizationId);
  const taxa = regras?.taxa ?? 0;
  const [selectedRoute, setSelectedRoute] = useState<string>('');
  const [routeProductions, setRouteProductions] = useState<RouteProduction[]>([]);
  const [calculado, setCalculado] = useState(false);
  const [contractProductPrices, setContractProductPrices] = useState<ContractProductPrice[]>([]);
  const [logisticsCostPercentages, setLogisticsCostPercentages] = useState<{ [key: string]: number }>({});
  const [confirmando, setConfirmando] = useState<RouteProduction | null>(null);
  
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
        .select('*, member_payment_discounts(description, amount, undone_at)')
        .eq('route_id', selectedRoute);
      
      if (error) throw error;
      return data || [];
    },
    enabled: !!selectedRoute,
  });

  const pagamentoDe = (productionId: string) => existingPayments.find((p) => p.production_id === productionId && p.status === 'confirmed');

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
      
      formattedData.forEach(prod => {
        initialLogistics[prod.production_id] = 10.0; // 10% padrão
      });
      
      setLogisticsCostPercentages(initialLogistics);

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
    setCalculado(false);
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

  const calculatePayments = () => {
    setCalculado(true);
    toast({
      title: 'Sucesso',
      description: 'Cálculos de pagamento realizados com preços dos contratos'
    });
  };

  const getPaymentCalculation = (productionId: string): PaymentCalculation | undefined => {
    // Já confirmado: valem os valores gravados
    const pago = pagamentoDe(productionId);
    if (pago) return { productionId, baseValue: Number(pago.base_value), logisticsCost: Number(pago.logistics_cost), cooperativeMargin: Number(pago.cooperative_margin), finalValue: Number(pago.final_value), discounts: Number(pago.discount_total), paidValue: Number(pago.paid_value), unitPrice: Number(pago.unit_price) };
    const production = routeProductions.find((p) => p.production_id === productionId);
    if (!calculado || !production) return undefined;
    // Sempre com o preço, a logística e a taxa de agora, para bater com o que o banco vai gravar.
    // A quantidade validada vale mesmo quando é zero (tudo recusado); sem validação, a original.
    const unitPrice = getUnitPriceFromContract(production.member_production.product_type);
    const { base, frete, margem, final } = calcularRepasse(Number(production.validated_quantity ?? production.member_production.quantity), Number(unitPrice), logisticsCostPercentages[productionId] ?? 0, taxa);
    return { productionId, baseValue: base, logisticsCost: frete, cooperativeMargin: margem, finalValue: final, discounts: 0, paidValue: final, unitPrice };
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
    doc.text(`Quantidade: ${production.validated_quantity ?? production.member_production.quantity} ${production.member_production.unit}`, 20, yPosition + 20);
    doc.text(`Data da Produção: ${formatDateBR(production.member_production.production_date)}`, 20, yPosition + 30);
    
    // Cálculos financeiros
    const pago = pagamentoDe(production.production_id);
    const logisticsPercentage = pago?.logistics_percentage ?? logisticsCostPercentages[production.production_id] ?? 0;
    const marginPercentage = pago?.cooperative_margin_percentage ?? taxa;
    
    doc.text(`Preço unitário (do contrato): ${formatCurrency(calculation.unitPrice)}`, 20, yPosition + 50);
    doc.text(`Valor base: ${formatCurrency(calculation.baseValue)}`, 20, yPosition + 60);
    doc.text(`Custo logístico (${logisticsPercentage}%): ${formatCurrency(calculation.logisticsCost)}`, 20, yPosition + 70);
    doc.text(`Margem cooperativa (${marginPercentage}%): ${formatCurrency(calculation.cooperativeMargin)}`, 20, yPosition + 80);
    
    // Descontos de cota e compras coletivas
    const descontos = (pago?.member_payment_discounts ?? []).filter((d) => !d.undone_at);
    descontos.forEach((d) => {
      const linhas = doc.splitTextToSize(`Desconto - ${d.description}: ${formatCurrency(Number(d.amount))}`, 170) as string[];
      if (yPosition + 90 + linhas.length * 7 > 280) { doc.addPage(); yPosition = -70; }
      doc.text(linhas, 20, yPosition + 90);
      yPosition += linhas.length * 7;
    });
    if (yPosition + 150 > 285) { doc.addPage(); yPosition = -80; }

    // Valor final destacado
    doc.setFontSize(14);
    doc.text(`VALOR A PAGAR: ${formatCurrency(calculation.paidValue)}`, 20, yPosition + 100);
    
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
        'Descontos': payment.discount_total,
        'Valor Pago': payment.paid_value,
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
          { header: 'Descontos', dataKey: 'Descontos' },
          { header: 'Valor Pago', dataKey: 'Valor Pago' },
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

  const totalPayments = routeProductions.reduce((sum, p) => sum + (getPaymentCalculation(p.production_id)?.paidValue ?? 0), 0);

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
                disabled={!regras}
                className="flex items-center gap-2"
              >
                <Calculator className="h-4 w-4" />
                Calcular Pagamentos
              </Button>
            )}
          </div>

          {calculado && routeProductions.length > 0 && (
            <div className="p-4 bg-green-50 rounded-lg border">
              <div className="flex items-center justify-between">
                <span className="font-medium text-green-800">Total de Pagamentos:</span>
                <span className="text-2xl font-bold text-green-600">
                  {formatCurrency(totalPayments)}
                </span>
              </div>
              <p className="text-sm text-green-700 mt-2">
                * Preços dos produtos da venda. Taxa da cooperativa: {taxa.toLocaleString('pt-BR')}%, definida em "Taxa e valor da cota".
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
                  <TableHead>Valor Base</TableHead>
                  <TableHead>Custo Logística</TableHead>
                  <TableHead>Taxa Coop.</TableHead>
                  <TableHead>Valor Final</TableHead>
                  <TableHead>Descontos</TableHead>
                  <TableHead>A Pagar</TableHead>
                  <TableHead>Dados Bancários</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Ações</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {routeProductions.map((production) => {
                  const calculation = getPaymentCalculation(production.production_id);
                  const member = production.member_production.member;
                  const isConfirmed = !!pagamentoDe(production.production_id);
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
                            {production.validated_quantity != null ? 
                              `${production.validated_quantity} ${production.member_production.unit}` :
                              `${production.member_production.quantity} ${production.member_production.unit}`
                            }
                          </span>
                          <span className="text-xs text-muted-foreground">
                            {production.validated_quantity != null ? 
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
                          value={pagamentoDe(production.production_id)?.logistics_percentage ?? logisticsCostPercentages[production.production_id] ?? 0}
                          onChange={(e) => handleLogisticsCostChange(production.production_id, parseFloat(e.target.value) || 0)}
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
                        {isConfirmed && calculation?.discounts ? formatCurrency(calculation.discounts) : '-'}
                      </TableCell>
                      <TableCell className="font-bold">
                        {calculation ? formatCurrency(calculation.paidValue) : '-'}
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
                            <Button
                              variant="default"
                              size="sm"
                              disabled={!calculation || calculation.finalValue <= 0}
                              onClick={() => setConfirmando(production)}
                              className="flex items-center gap-1"
                            >
                              <Check className="h-3 w-3" />
                              Confirmar
                            </Button>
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

      <DescontosFeitos />

      {confirmando && (
        <ConfirmarRepasseDialog
          rota={selectedRoute}
          producao={confirmando.production_id}
          membro={confirmando.member_production.member}
          produto={confirmando.member_production.product_type}
          preco={getPaymentCalculation(confirmando.production_id)?.unitPrice ?? 0}
          logistica={logisticsCostPercentages[confirmando.production_id] ?? 0}
          taxa={taxa}
          valor={getPaymentCalculation(confirmando.production_id)?.finalValue ?? 0}
          onClose={() => setConfirmando(null)}
        />
      )}
    </div>
  );
};

export default MemberPaymentsTab;
