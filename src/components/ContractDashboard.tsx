import React from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Progress } from '@/components/ui/progress';
import { Badge } from '@/components/ui/badge';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Calendar, DollarSign, Package, TrendingUp, Clock } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { differenceInDays, parseISO } from 'date-fns';
import { formatDateBR } from '@/utils/dateUtils';

interface ContractDashboardProps {
  contractId: string;
  contractName: string;
}

const ContractDashboard = ({ contractId, contractName }: ContractDashboardProps) => {
  // Buscar dados do contrato
  const { data: contract, isLoading: loadingContract } = useQuery({
    queryKey: ['contract-details', contractId],
    enabled: !!contractId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('contracts')
        .select('*')
        .eq('id', contractId)
        .single();

      if (error) throw error;
      return data;
    }
  });

  // Buscar produtos do contrato
  const { data: contractProducts = [], isLoading: loadingProducts } = useQuery({
    queryKey: ['contract-dashboard', contractId],
    enabled: !!contractId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('contract_products')
        .select('*')
        .eq('contract_id', contractId)
        .order('product_type');

      if (error) throw error;
      return data || [];
    }
  });

  if (loadingContract || loadingProducts) {
    return (
      <div className="space-y-4">
        <div className="animate-pulse">
          <div className="h-8 bg-muted rounded w-1/3 mb-4"></div>
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            {[...Array(4)].map((_, i) => (
              <div key={i} className="h-32 bg-muted rounded"></div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  // Calcular métricas
  const totalContractValue = contractProducts.reduce((sum, cp) => sum + (cp.total_value || 0), 0);
  const usedValue = contractProducts.reduce((sum, cp) => sum + ((cp.used_quantity || 0) * cp.value_per_unit), 0);
  const availableValue = totalContractValue - usedValue;

  // Calcular período do contrato
  const startDate = contract?.start_date ? parseISO(contract.start_date) : null;
  const endDate = contract?.end_date ? parseISO(contract.end_date) : null;
  const today = new Date();

  let daysTotal = 0;
  let daysElapsed = 0;
  let daysRemaining = 0;
  let progressPercentage = 0;

  if (startDate && endDate) {
    daysTotal = differenceInDays(endDate, startDate);
    daysElapsed = Math.max(0, differenceInDays(today, startDate));
    daysRemaining = Math.max(0, differenceInDays(endDate, today));
    progressPercentage = daysTotal > 0 ? Math.min(100, (daysElapsed / daysTotal) * 100) : 0;
  }

  const getContractStatus = () => {
    if (!startDate || !endDate) return { label: 'Sem datas', color: 'bg-muted' };
    if (today < startDate) return { label: 'Não iniciado', color: 'bg-yellow-500' };
    if (today > endDate) return { label: 'Encerrado', color: 'bg-red-500' };
    if (daysRemaining <= 30) return { label: 'Finalizando', color: 'bg-orange-500' };
    return { label: 'Em andamento', color: 'bg-green-500' };
  };

  const status = getContractStatus();

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold">Dashboard do Contrato</h2>
          <p className="text-muted-foreground">{contractName}</p>
        </div>
        <Badge className={`${status.color} text-white`}>
          {status.label}
        </Badge>
      </div>

      {/* Cards de Resumo */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Período */}
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Período</CardTitle>
            <Calendar className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            {startDate && endDate ? (
              <>
                <div className="text-sm mb-2">
                  {formatDateBR(startDate)} - {formatDateBR(endDate)}
                </div>
                <Progress value={progressPercentage} className="h-2" />
                <p className="text-xs text-muted-foreground mt-1">
                  {daysRemaining > 0 ? `${daysRemaining} dias restantes` : 'Contrato encerrado'}
                </p>
              </>
            ) : (
              <p className="text-sm text-muted-foreground">Datas não definidas</p>
            )}
          </CardContent>
        </Card>

        {/* Valor Total */}
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Valor Total</CardTitle>
            <DollarSign className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              {new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(totalContractValue)}
            </div>
            <p className="text-xs text-muted-foreground">
              Valor total do contrato
            </p>
          </CardContent>
        </Card>

        {/* Valor Utilizado */}
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Valor Utilizado</CardTitle>
            <TrendingUp className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-orange-600">
              {new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(usedValue)}
            </div>
            <Progress 
              value={totalContractValue > 0 ? (usedValue / totalContractValue) * 100 : 0} 
              className="h-2 mt-2" 
            />
            <p className="text-xs text-muted-foreground mt-1">
              {totalContractValue > 0 ? `${((usedValue / totalContractValue) * 100).toFixed(1)}% do total` : '0%'}
            </p>
          </CardContent>
        </Card>

        {/* Saldo Disponível */}
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Saldo Disponível</CardTitle>
            <Package className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-green-600">
              {new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(availableValue)}
            </div>
            <p className="text-xs text-muted-foreground">
              Disponível para utilização
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Tabela de Produtos */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Package className="h-5 w-5" />
            Produtos do Contrato
          </CardTitle>
        </CardHeader>
        <CardContent>
          {contractProducts.length === 0 ? (
            <p className="text-muted-foreground text-center py-4">
              Nenhum produto cadastrado no contrato
            </p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Produto</TableHead>
                  <TableHead className="text-right">Qtd. Contratada</TableHead>
                  <TableHead className="text-right">Qtd. Utilizada</TableHead>
                  <TableHead className="text-right">Saldo</TableHead>
                  <TableHead className="text-right">Valor Unit.</TableHead>
                  <TableHead className="text-right">Valor Total</TableHead>
                  <TableHead className="text-center">Status</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {contractProducts.map((product) => {
                  const balance = product.quantity - (product.used_quantity || 0);
                  const usagePercent = product.quantity > 0 ? ((product.used_quantity || 0) / product.quantity) * 100 : 0;
                  
                  return (
                    <TableRow key={product.id}>
                      <TableCell className="font-medium">{product.product_type}</TableCell>
                      <TableCell className="text-right">
                        {product.quantity} {product.unit}
                      </TableCell>
                      <TableCell className="text-right">
                        {product.used_quantity || 0} {product.unit}
                      </TableCell>
                      <TableCell className="text-right font-medium">
                        <span className={balance <= 0 ? 'text-red-600' : balance < product.quantity * 0.2 ? 'text-orange-600' : 'text-green-600'}>
                          {balance} {product.unit}
                        </span>
                      </TableCell>
                      <TableCell className="text-right">
                        {new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(product.value_per_unit)}
                      </TableCell>
                      <TableCell className="text-right">
                        {new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(product.total_value || 0)}
                      </TableCell>
                      <TableCell className="text-center">
                        <div className="flex flex-col items-center gap-1">
                          <Progress value={usagePercent} className="w-16 h-2" />
                          <span className="text-xs text-muted-foreground">
                            {usagePercent.toFixed(0)}%
                          </span>
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  );
};

export default ContractDashboard;
