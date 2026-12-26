import React from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Progress } from '@/components/ui/progress';
import { DollarSign, FileText, TrendingUp, Package } from 'lucide-react';
import { Contract } from '@/types/index';

interface ContractsDashboardProps {
  contracts: Contract[];
  contractProducts: {
    contract_id: string;
    quantity: number;
    used_quantity: number;
    total_value: number | null;
    value_per_unit: number;
  }[];
}

const ContractsDashboard = ({ contracts, contractProducts }: ContractsDashboardProps) => {
  const activeContracts = contracts.filter(c => c.is_active);
  const inactiveContracts = contracts.filter(c => !c.is_active);

  const totalContractValue = contracts.reduce((sum, c) => sum + (c.total_value || 0), 0);
  const activeContractValue = activeContracts.reduce((sum, c) => sum + (c.total_value || 0), 0);

  // Agrupa produtos por contrato
  const productsByContract = new Map<string, { used: number; total: number; totalValue: number; usedValue: number }>();
  contractProducts.forEach((cp) => {
    const cur = productsByContract.get(cp.contract_id) || { used: 0, total: 0, totalValue: 0, usedValue: 0 };
    cur.used += cp.used_quantity || 0;
    cur.total += cp.quantity || 0;
    cur.totalValue += cp.total_value || (cp.quantity * cp.value_per_unit) || 0;
    cur.usedValue += (cp.used_quantity || 0) * cp.value_per_unit;
    productsByContract.set(cp.contract_id, cur);
  });

  // Valor utilizado: contratos entregues contam 100% do valor
  let usedProductValue = 0;
  let totalProductValue = 0;
  let totalQuantity = 0;
  let deliveredQuantity = 0;
  contracts.forEach((c) => {
    const p = productsByContract.get(c.id);
    const isDelivered = !!(c as any).delivered_at;
    if (p && p.total > 0) {
      totalProductValue += p.totalValue;
      usedProductValue += isDelivered ? p.totalValue : p.usedValue;
      totalQuantity += p.total;
      deliveredQuantity += isDelivered ? p.total : p.used;
    } else if (isDelivered) {
      // contrato entregue sem produtos vinculados: usa valor total do contrato
      const cv = c.total_value || 0;
      totalProductValue += cv;
      usedProductValue += cv;
      totalQuantity += 1;
      deliveredQuantity += 1;
    }
  });
  const usagePercent = totalProductValue > 0 ? (usedProductValue / totalProductValue) * 100 : 0;
  const deliveryPercent = totalQuantity > 0 ? (deliveredQuantity / totalQuantity) * 100 : 0;




  // Por tipo
  const typeMap = new Map<string, { count: number; value: number; active: number }>();
  contracts.forEach(c => {
    const current = typeMap.get(c.type) || { count: 0, value: 0, active: 0 };
    current.count++;
    current.value += c.total_value || 0;
    if (c.is_active) current.active++;
    typeMap.set(c.type, current);
  });

  const formatCurrency = (value: number) =>
    new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(value);

  return (
    <div className="space-y-4">
      {/* Summary Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Total de Contratos</CardTitle>
            <FileText className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{contracts.length}</div>
            <p className="text-xs text-muted-foreground">
              {activeContracts.length} ativos · {inactiveContracts.length} inativos
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Valor Total</CardTitle>
            <DollarSign className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{formatCurrency(totalContractValue)}</div>
            <p className="text-xs text-muted-foreground">
              Ativos: {formatCurrency(activeContractValue)}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Valor Utilizado</CardTitle>
            <TrendingUp className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-orange-600">{formatCurrency(usedProductValue)}</div>
            <Progress value={usagePercent} className="h-2 mt-2" />
            <p className="text-xs text-muted-foreground mt-1">
              {usagePercent.toFixed(1)}% do total de produtos
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Saldo Disponível</CardTitle>
            <Package className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-green-600">
              {formatCurrency(Math.max(0, totalProductValue - usedProductValue))}
            </div>
            <p className="text-xs text-muted-foreground">
              Disponível para utilização
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Entrega Geral */}
      {totalQuantity > 0 && (
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium flex items-center justify-between">
              <span>Entrega Geral dos Contratos</span>
              <span className="text-base font-bold text-primary">{deliveryPercent.toFixed(1)}%</span>
            </CardTitle>
          </CardHeader>
          <CardContent>
            <Progress value={deliveryPercent} className="h-3" />
            <p className="text-xs text-muted-foreground mt-2">
              {deliveredQuantity.toLocaleString('pt-BR')} de {totalQuantity.toLocaleString('pt-BR')} unidades entregues
            </p>
          </CardContent>
        </Card>
      )}


      {/* By Type */}
      {typeMap.size > 0 && (
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-3">
          {Array.from(typeMap.entries()).map(([type, data]) => (
            <Card key={type} className="p-3">
              <div className="text-sm font-semibold">{type}</div>
              <div className="text-lg font-bold">{data.count}</div>
              <div className="text-xs text-muted-foreground">
                {data.active} ativos · {formatCurrency(data.value)}
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
};

export default ContractsDashboard;
