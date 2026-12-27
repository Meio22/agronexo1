import React, { useState, useEffect } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import { TrendingUp, TrendingDown, Package, AlertTriangle, CheckCircle, Filter } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { FIRMADAS } from '@/lib/vendas';

interface ProductMetric {
  product: string;
  supply: number;
  demand: number;
  balance: number;
  status: 'surplus' | 'deficit' | 'balanced';
}

const ProductMetricsCards = () => {
  const [metrics, setMetrics] = useState<ProductMetric[]>([]);
  const [filteredMetrics, setFilteredMetrics] = useState<ProductMetric[]>([]);
  const [selectedProduct, setSelectedProduct] = useState<string>('all');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchMetrics();
  }, []);

  useEffect(() => {
    if (selectedProduct === 'all') {
      setFilteredMetrics(metrics);
    } else {
      setFilteredMetrics(metrics.filter(m => m.product === selectedProduct));
    }
  }, [selectedProduct, metrics]);

  const fetchMetrics = async () => {
    try {
      setLoading(true);

      // Buscar dados de oferta (member_production) - apenas pendentes não em rota
      const { data: supplyData, error: supplyError } = await supabase
        .from('member_production')
        .select('product_type, quantity')
        .eq('status', 'pending');

      if (supplyError) throw supplyError;

      // Buscar dados de demanda (contract_products) - usando quantidade restante
      const { data: demandData, error: demandError } = await supabase
        .from('contract_products')
        .select('product_type, quantity, used_quantity, contracts!inner(etapa)')
        .in('contracts.etapa', FIRMADAS);

      if (demandError) throw demandError;

      // Consolidar dados por produto
      const productMap = new Map<string, { supply: number; demand: number }>();

      // Processar oferta
      supplyData?.forEach(item => {
        if (!productMap.has(item.product_type)) {
          productMap.set(item.product_type, { supply: 0, demand: 0 });
        }
        const current = productMap.get(item.product_type)!;
        current.supply += Number(item.quantity);
      });

      // Processar demanda - usar quantidade restante
      demandData?.forEach(item => {
        if (!productMap.has(item.product_type)) {
          productMap.set(item.product_type, { supply: 0, demand: 0 });
        }
        const current = productMap.get(item.product_type)!;
        const remainingQuantity = Number(item.quantity) - Number(item.used_quantity || 0);
        current.demand += remainingQuantity;
      });

      // Converter para array e calcular métricas
      const result: ProductMetric[] = Array.from(productMap.entries()).map(([product, data]) => {
        const balance = data.supply - data.demand;
        let status: 'surplus' | 'deficit' | 'balanced' = 'balanced';
        
        if (balance > 0) status = 'surplus';
        else if (balance < 0) status = 'deficit';

        return {
          product,
          supply: data.supply,
          demand: data.demand,
          balance,
          status
        };
      }).filter(item => (item.supply > 0 || item.demand > 0) && item.product && item.product.trim());

      result.sort((a, b) => a.product.localeCompare(b.product));
      setMetrics(result);
    } catch (error) {
      console.error('Error fetching metrics:', error);
    } finally {
      setLoading(false);
    }
  };

  const getTopMetrics = () => {
    if (filteredMetrics.length === 0) return {
      highestProduction: null,
      highestDemand: null,
      highestSupply: null,
      highestDeficit: null,
      highestSurplus: null
    };

    return {
      highestProduction: [...filteredMetrics].sort((a, b) => b.supply - a.supply)[0],
      highestDemand: [...filteredMetrics].sort((a, b) => b.demand - a.demand)[0],
      highestSupply: [...filteredMetrics].sort((a, b) => b.supply - a.supply)[0],
      highestDeficit: [...filteredMetrics].filter(m => m.balance < 0).sort((a, b) => a.balance - b.balance)[0],
      highestSurplus: [...filteredMetrics].filter(m => m.balance > 0).sort((a, b) => b.balance - a.balance)[0]
    };
  };

  const topMetrics = getTopMetrics();

  const MetricCard = ({ 
    title, 
    icon: Icon, 
    metric, 
    valueType, 
    colorClass 
  }: { 
    title: string; 
    icon: any; 
    metric: ProductMetric | null; 
    valueType: 'supply' | 'demand' | 'balance'; 
    colorClass: string;
  }) => (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
        <CardTitle className="text-sm font-medium">{title}</CardTitle>
        <Icon className={`h-4 w-4 ${colorClass}`} />
      </CardHeader>
      <CardContent>
        {metric ? (
          <div className="space-y-2">
            <div className="text-lg font-bold">{metric.product}</div>
            <div className="text-2xl font-bold">
              {valueType === 'supply' && `${metric.supply.toLocaleString('pt-BR')} kg`}
              {valueType === 'demand' && `${metric.demand.toLocaleString('pt-BR')} kg`}
              {valueType === 'balance' && `${Math.abs(metric.balance).toLocaleString('pt-BR')} kg`}
            </div>
            <Badge variant={
              metric.status === 'surplus' ? 'default' : 
              metric.status === 'deficit' ? 'destructive' : 
              'secondary'
            }>
              {metric.status === 'surplus' ? 'Excedente' : 
               metric.status === 'deficit' ? 'Déficit' : 
               'Equilibrado'}
            </Badge>
          </div>
        ) : (
          <div className="text-sm text-muted-foreground">
            Nenhum dado disponível
          </div>
        )}
      </CardContent>
    </Card>
  );

  if (loading) {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center space-x-2">
            <Package className="h-5 w-5" />
            <span>Métricas de Produtos</span>
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex justify-center p-8">
            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <CardTitle className="flex items-center space-x-2">
              <Package className="h-5 w-5" />
              <span>Métricas de Produtos</span>
            </CardTitle>
            <div className="flex items-center space-x-2">
              <Filter className="h-4 w-4 text-muted-foreground" />
              <Select value={selectedProduct} onValueChange={setSelectedProduct}>
                <SelectTrigger className="w-48">
                  <SelectValue placeholder="Filtrar por produto" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Todos os produtos</SelectItem>
                   {metrics.filter(metric => metric.product && metric.product.trim()).map((metric) => (
                     <SelectItem key={metric.product} value={metric.product}>
                       {metric.product}
                     </SelectItem>
                   ))}
                </SelectContent>
              </Select>
            </div>
          </div>
        </CardHeader>
      </Card>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">

        <MetricCard
          title="Maior Demanda"
          icon={TrendingUp}
          metric={topMetrics.highestDemand}
          valueType="demand"
          colorClass="text-orange-500"
        />

        <MetricCard
          title="Maior Oferta"
          icon={CheckCircle}
          metric={topMetrics.highestSupply}
          valueType="supply"
          colorClass="text-green-500"
        />

        <MetricCard
          title="Maior Déficit"
          icon={AlertTriangle}
          metric={topMetrics.highestDeficit}
          valueType="balance"
          colorClass="text-destructive"
        />

        <MetricCard
          title="Maior Excedente"
          icon={TrendingDown}
          metric={topMetrics.highestSurplus}
          valueType="balance"
          colorClass="text-blue-500"
        />
      </div>
    </div>
  );
};

export default ProductMetricsCards;