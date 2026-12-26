import { useState, useEffect } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useOrganizationId } from '@/hooks/useOrganizationId';

export interface StockItem {
  id: string;
  route_production_id: string | null;
  product_type: string;
  quantity: number;
  unit: string;
  collection_date: string;
  member_name: string;
  quality_grade: string;
  value_per_unit?: number;
  total_value?: number;
  sale_price?: number;
  status: string;
  reserved_quantity: number;
  created_at: string;
  updated_at: string;
}

export function useStock() {
  const organizationId = useOrganizationId();
  const [stockItems, setStockItems] = useState<StockItem[]>([]);
  const [loading, setLoading] = useState(true);

  const fetchStockItems = async () => {
    if (!organizationId) {
      setLoading(false);
      return;
    }
    
    try {
      const { data, error } = await supabase
        .from('stock_items')
        .select('*')
        .eq('organization_id', organizationId)
        .order('collection_date', { ascending: false });

      if (error) throw error;
      
      // Buscar preços dos contratos para itens que não têm sale_price
      const itemsWithoutPrice = data?.filter(item => !item.sale_price && item.route_production_id) || [];
      
      if (itemsWithoutPrice.length > 0) {
        const routeProductionIds = itemsWithoutPrice.map(item => item.route_production_id).filter(Boolean);
        
        const { data: contractData, error: contractError } = await supabase
          .from('route_productions')
          .select(`
            id,
            member_production!inner (
              id,
              product_type,
              production_contract_links (
                id,
                contract_products!inner (
                  id,
                  value_per_unit,
                  product_type
                )
              )
            )
          `)
          .in('id', routeProductionIds);

        if (!contractError && contractData) {
          // Criar mapa de preços por route_production_id
          const priceMap = new Map();
          contractData.forEach(rp => {
            const contractLink = rp.member_production?.production_contract_links?.[0];
            if (contractLink?.contract_products) {
              priceMap.set(rp.id, contractLink.contract_products.value_per_unit);
            }
          });
          
          // Atualizar dados com preços dos contratos
          const processedData = data?.map(item => {
            const contractPrice = priceMap.get(item.route_production_id);
            const finalSalePrice = item.sale_price || contractPrice || item.value_per_unit || 0;
            
            return {
              ...item,
              sale_price: finalSalePrice,
              total_value: finalSalePrice * item.quantity
            };
          }) || [];
          
          setStockItems(processedData);
        } else {
          setStockItems(data || []);
        }
      } else {
        setStockItems(data || []);
      }
    } catch (error) {
      console.error('Error fetching stock items:', error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchStockItems();
  }, [organizationId]);

  const addStockItem = async (item: Omit<StockItem, 'id' | 'created_at' | 'updated_at'>) => {
    try {
      const { data, error } = await supabase
        .from('stock_items')
        .insert({ ...item, organization_id: organizationId })
        .select()
        .single();

      if (error) throw error;
      await fetchStockItems();
      return { success: true, data };
    } catch (error) {
      console.error('Error adding stock item:', error);
      return { success: false, error };
    }
  };

  const updateStockItem = async (id: string, updates: Partial<StockItem>) => {
    try {
      const { error } = await supabase
        .from('stock_items')
        .update(updates)
        .eq('id', id);

      if (error) throw error;
      await fetchStockItems();
      return { success: true };
    } catch (error) {
      console.error('Error updating stock item:', error);
      return { success: false, error };
    }
  };

  const deleteStockItem = async (id: string) => {
    try {
      const { error } = await supabase
        .from('stock_items')
        .delete()
        .eq('id', id);

      if (error) throw error;
      await fetchStockItems();
      return { success: true };
    } catch (error) {
      console.error('Error deleting stock item:', error);
      return { success: false, error };
    }
  };

  const getStockMetrics = () => {
    const totalItems = stockItems.length;
    const availableItems = stockItems.filter(item => item.status === 'available').length;
    const reservedItems = stockItems.filter(item => item.reserved_quantity > 0).length;
    const totalValue = stockItems.reduce((sum, item) => {
      const salePrice = item.sale_price || item.value_per_unit || 0;
      return sum + (salePrice * item.quantity);
    }, 0);

    return {
      totalItems,
      availableItems,
      reservedItems,
      totalValue
    };
  };

  return {
    stockItems,
    loading,
    addStockItem,
    updateStockItem,
    deleteStockItem,
    getStockMetrics,
    refetch: fetchStockItems
  };
}