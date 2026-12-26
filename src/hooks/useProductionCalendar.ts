import { useState, useEffect } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useToast } from '@/hooks/use-toast';
import { format, startOfYear, endOfYear } from 'date-fns';

export interface ProductionCalendarItem {
  id: string;
  member_id: string;
  member_name: string;
  product_type: string;
  quantity: number;
  unit: string;
  quality_grade: string;
  production_date: string;
  status: string;
  notes?: string;
  community_name?: string;
  member_city?: string;
  acceptance_deadline?: string;
}

export interface ProductionsByMonth {
  [month: string]: ProductionCalendarItem[];
}

export interface YearMetrics {
  totalProductions: number;
  totalProductTypes: number;
  totalQuantity: number;
  totalMembers: number;
  statusCounts: Record<string, number>;
  monthlyTotals: Record<string, number>;
}

export function useProductionCalendar(currentYear: number) {
  const [productions, setProductions] = useState<ProductionCalendarItem[]>([]);
  const [productionsByMonth, setProductionsByMonth] = useState<ProductionsByMonth>({});
  const [yearMetrics, setYearMetrics] = useState<YearMetrics>({
    totalProductions: 0,
    totalProductTypes: 0,
    totalQuantity: 0,
    totalMembers: 0,
    statusCounts: {},
    monthlyTotals: {}
  });
  const [loading, setLoading] = useState(true);
  const { toast } = useToast();

  useEffect(() => {
    fetchProductionsForYear();
  }, [currentYear]);

  const fetchProductionsForYear = async () => {
    setLoading(true);
    try {
      const yearStart = format(startOfYear(new Date(currentYear, 0, 1)), 'yyyy-MM-dd');
      const yearEnd = format(endOfYear(new Date(currentYear, 0, 1)), 'yyyy-MM-dd');

      const { data, error } = await supabase
        .from('member_production')
        .select(`
          *,
          members!inner(
            name,
            city,
            communities(name)
          )
        `)
        .gte('production_date', yearStart)
        .lte('production_date', yearEnd)
        .order('production_date', { ascending: true });

      if (error) throw error;

      const productionsWithDetails: ProductionCalendarItem[] = data?.map(item => ({
        id: item.id,
        member_id: item.member_id,
        member_name: item.members.name,
        product_type: item.product_type,
        quantity: item.quantity,
        unit: item.unit,
        quality_grade: item.quality_grade || 'A',
        production_date: item.production_date,
        status: item.status,
        notes: item.notes,
        community_name: item.members.communities?.name,
        member_city: item.members.city,
        acceptance_deadline: item.acceptance_deadline
      })) || [];

      // Agrupar produções por mês
      const groupedProductions: ProductionsByMonth = {};
      const metrics: YearMetrics = {
        totalProductions: productionsWithDetails.length,
        totalProductTypes: new Set(productionsWithDetails.map(p => p.product_type)).size,
        totalQuantity: productionsWithDetails.reduce((sum, p) => sum + p.quantity, 0),
        totalMembers: new Set(productionsWithDetails.map(p => p.member_id)).size,
        statusCounts: {},
        monthlyTotals: {}
      };

      productionsWithDetails.forEach(production => {
        const month = format(new Date(production.production_date), 'yyyy-MM');
        if (!groupedProductions[month]) {
          groupedProductions[month] = [];
        }
        groupedProductions[month].push(production);
        
        // Contar status
        metrics.statusCounts[production.status] = (metrics.statusCounts[production.status] || 0) + 1;
        
        // Contar produções por mês
        metrics.monthlyTotals[month] = (metrics.monthlyTotals[month] || 0) + 1;
      });

      setProductions(productionsWithDetails);
      setProductionsByMonth(groupedProductions);
      setYearMetrics(metrics);
    } catch (error) {
      console.error('Error fetching productions:', error);
      toast({
        title: 'Erro',
        description: 'Erro ao carregar produções do calendário',
        variant: 'destructive'
      });
    } finally {
      setLoading(false);
    }
  };

  const getProductionsForMonth = (month: string): ProductionCalendarItem[] => {
    return productionsByMonth[month] || [];
  };

  const getProductionCountForMonth = (month: string): number => {
    return productionsByMonth[month]?.length || 0;
  };

  const hasProductionsOnMonth = (month: string): boolean => {
    return (productionsByMonth[month]?.length || 0) > 0;
  };

  const getProductTypesForMonth = (month: string): string[] => {
    const productions = productionsByMonth[month] || [];
    const uniqueTypes = [...new Set(productions.map(p => p.product_type))];
    return uniqueTypes;
  };

  const getStatusCountsForMonth = (month: string): Record<string, number> => {
    const productions = productionsByMonth[month] || [];
    const statusCounts: Record<string, number> = {};
    
    productions.forEach(production => {
      statusCounts[production.status] = (statusCounts[production.status] || 0) + 1;
    });
    
    return statusCounts;
  };

  return {
    productions,
    productionsByMonth,
    yearMetrics,
    loading,
    getProductionsForMonth,
    getProductionCountForMonth,
    hasProductionsOnMonth,
    getProductTypesForMonth,
    getStatusCountsForMonth,
    refetch: fetchProductionsForYear
  };
}