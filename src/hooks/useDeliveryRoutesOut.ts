import { useState, useEffect } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';
import { useOrganizationId } from '@/hooks/useOrganizationId';
import { fetchPendingRouteDeliveries } from '@/utils/contractDeliveryLinks';

export interface DeliveryRouteOut {
  id: string;
  route_code: string;
  route_date: string;
  driver_id?: string;
  vehicle_id?: string;
  origin_center_id?: string | null;
  destination_center_id?: string | null;
  delivery_points: string[];
  status: 'planned' | 'in_progress' | 'completed' | 'cancelled';
  notes?: string;
  created_at: string;
  updated_at: string;
  drivers?: {
    id: string;
    name: string;
  };
  vehicles?: {
    id: string;
    plate: string;
    model: string;
  };
  delivery_route_items?: {
    id: string;
    stock_item_id: string;
    quantity: number;
    delivery_point: string;
  }[];
}

export interface CreateDeliveryRouteOut {
  route_code: string;
  route_date: string;
  driver_id?: string;
  vehicle_id?: string;
  origin_center_id?: string | null;
  destination_center_id?: string | null;
  delivery_points: string[];
  status?: 'planned' | 'in_progress' | 'completed' | 'cancelled';
  notes?: string;
}

export function useDeliveryRoutesOut() {
  const organizationId = useOrganizationId();
  const [routes, setRoutes] = useState<DeliveryRouteOut[]>([]);
  const [loading, setLoading] = useState(true);

  const fetchRoutes = async () => {
    try {
      const { data, error } = await supabase
        .from('delivery_routes_out')
        .select('*')
        .order('created_at', { ascending: false });

      if (error) throw error;

      // Buscar itens da rota separadamente
      const routesWithItems = await Promise.all((data || []).map(async (route) => {
        const { data: items } = await supabase
          .from('delivery_route_items')
          .select(`
            id,
            stock_item_id,
            quantity,
            delivery_point
          `)
          .eq('delivery_route_id', route.id);

        return {
          ...route,
          delivery_route_items: items || []
        };
      }));

      // Buscar dados dos motoristas e veículos separadamente
      const routesWithDetails = await Promise.all(routesWithItems.map(async (route) => {
        let drivers = undefined;
        let vehicles = undefined;

        if (route.driver_id) {
          const { data: driverData } = await supabase
            .from('drivers')
            .select('id, name')
            .eq('id', route.driver_id)
            .single();
          drivers = driverData;
        }

        if (route.vehicle_id) {
          const { data: vehicleData } = await supabase
            .from('vehicles')
            .select('id, plate, model')
            .eq('id', route.vehicle_id)
            .single();
          vehicles = vehicleData;
        }

        return {
          ...route,
          status: route.status as 'planned' | 'in_progress' | 'completed' | 'cancelled',
          drivers,
          vehicles
        } as DeliveryRouteOut;
      }));
      
      setRoutes(routesWithDetails);
    } catch (error) {
      console.error('Error fetching delivery routes:', error);
      toast.error('Erro ao buscar rotas de entrega');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchRoutes();
  }, []);

  const addRoute = async (routeData: CreateDeliveryRouteOut) => {
    try {
      const { data, error } = await supabase
        .from('delivery_routes_out')
        .insert([{ ...routeData, organization_id: organizationId }])
        .select()
        .single();

      if (error) throw error;

      toast.success('Rota de entrega criada com sucesso!');
      fetchRoutes();
    } catch (error) {
      console.error('Error adding delivery route:', error);
      toast.error('Erro ao criar rota de entrega');
      throw error;
    }
  };

  const updateRoute = async (id: string, updates: Partial<DeliveryRouteOut>) => {
    try {
      const { drivers, vehicles, delivery_route_items, ...routeUpdates } = updates;
      const { error } = await supabase
        .from('delivery_routes_out')
        .update(routeUpdates)
        .eq('id', id);

      if (error) throw error;

      toast.success('Rota atualizada com sucesso!');

      // Ao concluir a rota, alerta se houver itens entregues sem vínculo a contrato
      if (updates.status === 'completed') {
        try {
          const route = routes.find((r) => r.id === id);
          const orgId = organizationId || (route as any)?.organization_id;
          if (orgId) {
            const pending = await fetchPendingRouteDeliveries(orgId);
            const missing = pending.filter((p) => p.routeId === id).length;
            if (missing > 0) {
              toast.warning(
                `${missing} item(ns) desta rota não estão vinculados a contratos. Use Produção > Reconciliação para vincular.`,
              );
            }
          }
        } catch (e) {
          console.error('Erro ao checar vínculos de contrato da rota:', e);
        }
      }


      fetchRoutes();

    } catch (error) {
      console.error('Error updating delivery route:', error);
      toast.error('Erro ao atualizar rota');
    }
  };

  const deleteRoute = async (id: string) => {
    try {
      const { error } = await supabase
        .from('delivery_routes_out')
        .delete()
        .eq('id', id);

      if (error) throw error;

      toast.success('Rota excluída com sucesso!');
      fetchRoutes();
    } catch (error) {
      console.error('Error deleting delivery route:', error);
      toast.error('Erro ao excluir rota');
    }
  };

  const addItemToRoute = async (routeId: string, stockItemId: string, quantity: number, deliveryPoint: string) => {
    try {
      const { error } = await supabase
        .from('delivery_route_items')
        .insert([{
          delivery_route_id: routeId,
          stock_item_id: stockItemId,
          quantity,
          delivery_point: deliveryPoint,
          organization_id: organizationId
        }]);

      if (error) throw error;

      // Atualizar quantidade reservada no estoque
      const { data: stockItem } = await supabase
        .from('stock_items')
        .select('reserved_quantity, quantity')
        .eq('id', stockItemId)
        .single();

      const newReservedQuantity = (stockItem?.reserved_quantity || 0) + quantity;
      const totalQuantity = stockItem?.quantity || 0;

      const { error: stockError } = await supabase
        .from('stock_items')
        .update({ 
          reserved_quantity: newReservedQuantity,
          // Só marca como 'reserved' quando totalmente reservado; parciais continuam 'available'
          status: newReservedQuantity >= totalQuantity ? 'reserved' : 'available'
        })
        .eq('id', stockItemId);

      if (stockError) throw stockError;

      toast.success('Item adicionado à rota!');
      fetchRoutes();
    } catch (error) {
      console.error('Error adding item to route:', error);
      toast.error('Erro ao adicionar item à rota');
    }
  };

  const removeItemFromRoute = async (itemId: string, stockItemId: string, quantity: number) => {
    try {
      const { error } = await supabase
        .from('delivery_route_items')
        .delete()
        .eq('id', itemId);

      if (error) throw error;

      // Atualizar quantidade reservada no estoque
      const { data: stockItem } = await supabase
        .from('stock_items')
        .select('reserved_quantity')
        .eq('id', stockItemId)
        .single();

      const newReservedQuantity = Math.max(0, (stockItem?.reserved_quantity || 0) - quantity);
      
      const { error: stockError } = await supabase
        .from('stock_items')
        .update({ 
          reserved_quantity: newReservedQuantity,
          status: newReservedQuantity <= 0 ? 'available' : 'reserved'
        })
        .eq('id', stockItemId);

      if (stockError) throw stockError;

      toast.success('Item removido da rota!');
      fetchRoutes();
    } catch (error) {
      console.error('Error removing item from route:', error);
      toast.error('Erro ao remover item da rota');
    }
  };

  return {
    routes,
    loading,
    addRoute,
    updateRoute,
    deleteRoute,
    addItemToRoute,
    removeItemFromRoute,
    refetch: fetchRoutes
  };
}