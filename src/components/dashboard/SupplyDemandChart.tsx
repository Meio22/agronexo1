import React, { useState, useEffect } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer } from 'recharts';
import { TrendingUp } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { FIRMADAS } from '@/lib/vendas';

interface ChartData {
  product: string;
  oferta: number;
  demanda: number;
}

const SupplyDemandChart = () => {
  const [chartData, setChartData] = useState<ChartData[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchChartData();
  }, []);

  const fetchChartData = async () => {
    try {
      setLoading(true);

      // Buscar dados de oferta (member_production) - apenas pendentes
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
      const productMap = new Map<string, { oferta: number; demanda: number }>();

      // Processar oferta
      supplyData?.forEach(item => {
        if (!productMap.has(item.product_type)) {
          productMap.set(item.product_type, { oferta: 0, demanda: 0 });
        }
        const current = productMap.get(item.product_type)!;
        current.oferta += Number(item.quantity);
      });

      // Processar demanda - usar quantidade restante
      demandData?.forEach(item => {
        if (!productMap.has(item.product_type)) {
          productMap.set(item.product_type, { oferta: 0, demanda: 0 });
        }
        const current = productMap.get(item.product_type)!;
        // Calcular quantidade restante: quantidade total - quantidade usada
        const remainingQuantity = Number(item.quantity) - Number(item.used_quantity || 0);
        current.demanda += remainingQuantity;
      });

      // Converter para array - incluir produtos que têm oferta OU demanda
      const result: ChartData[] = Array.from(productMap.entries()).map(([product, data]) => ({
        product,
        oferta: data.oferta,
        demanda: data.demanda
      })).filter(item => item.oferta > 0 || item.demanda > 0); // Só mostrar produtos que têm oferta OU demanda

      result.sort((a, b) => a.product.localeCompare(b.product));
      setChartData(result);
    } catch (error) {
      console.error('Error fetching chart data:', error);
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center space-x-2">
            <TrendingUp className="h-5 w-5" />
            <span>Gráfico Oferta vs Demanda</span>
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
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center space-x-2">
          <TrendingUp className="h-5 w-5" />
          <span>Gráfico Oferta vs Demanda</span>
        </CardTitle>
      </CardHeader>
      <CardContent>
        {chartData.length > 0 ? (
          <div className="h-80">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={chartData}
                margin={{
                  top: 20,
                  right: 30,
                  left: 20,
                  bottom: 5,
                }}
              >
                <CartesianGrid strokeDasharray="3 3" className="opacity-30" />
                <XAxis 
                  dataKey="product" 
                  fontSize={12}
                  angle={-45}
                  textAnchor="end"
                  height={80}
                  interval={0}
                />
                <YAxis fontSize={12} />
                <Tooltip 
                  formatter={(value, name) => [
                    `${Number(value).toLocaleString('pt-BR')} kg`,
                    name === 'oferta' ? 'Oferta' : 'Demanda'
                  ]}
                  labelFormatter={(label) => `Produto: ${label}`}
                />
                <Legend 
                  formatter={(value) => value === 'oferta' ? 'Oferta' : 'Demanda'}
                />
                <Bar 
                  dataKey="oferta" 
                  fill="hsl(var(--primary))" 
                  name="oferta"
                  radius={[4, 4, 0, 0]}
                />
                <Bar 
                  dataKey="demanda" 
                  fill="hsl(var(--destructive))" 
                  name="demanda"
                  radius={[4, 4, 0, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        ) : (
          <div className="text-center py-8 text-muted-foreground">
            Nenhum dado disponível para o gráfico
          </div>
        )}
      </CardContent>
    </Card>
  );
};

export default SupplyDemandChart;