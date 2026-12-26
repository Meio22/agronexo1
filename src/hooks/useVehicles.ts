import { useState, useEffect } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useOrganizationId } from '@/hooks/useOrganizationId';

export interface Vehicle {
  id: string;
  plate: string;
  model: string;
  brand?: string;
  year?: number;
  capacity_kg?: number;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export function useVehicles() {
  const organizationId = useOrganizationId();
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [loading, setLoading] = useState(true);

  const fetchVehicles = async () => {
    if (!organizationId) {
      setLoading(false);
      return;
    }
    
    try {
      const { data, error } = await supabase
        .from('vehicles')
        .select('*')
        .eq('organization_id', organizationId)
        .order('plate');

      if (error) throw error;
      setVehicles(data || []);
    } catch (error) {
      console.error('Error fetching vehicles:', error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchVehicles();
  }, [organizationId]);

  const addVehicle = async (vehicle: Omit<Vehicle, 'id' | 'created_at' | 'updated_at'>) => {
    try {
      const { data, error } = await supabase
        .from('vehicles')
        .insert(vehicle)
        .select()
        .single();

      if (error) throw error;
      await fetchVehicles();
      return { success: true, data };
    } catch (error) {
      console.error('Error adding vehicle:', error);
      return { success: false, error };
    }
  };

  const updateVehicle = async (id: string, updates: Partial<Vehicle>) => {
    try {
      const { error } = await supabase
        .from('vehicles')
        .update(updates)
        .eq('id', id);

      if (error) throw error;
      await fetchVehicles();
      return { success: true };
    } catch (error) {
      console.error('Error updating vehicle:', error);
      return { success: false, error };
    }
  };

  const deleteVehicle = async (id: string) => {
    try {
      const { error } = await supabase
        .from('vehicles')
        .delete()
        .eq('id', id);

      if (error) throw error;
      await fetchVehicles();
      return { success: true };
    } catch (error) {
      console.error('Error deleting vehicle:', error);
      return { success: false, error };
    }
  };

  const getVehicleMetrics = () => {
    const totalVehicles = vehicles.length;
    const availableVehicles = vehicles.filter(vehicle => vehicle.is_active).length;
    // Em uso seria baseado em rotas ativas - por enquanto 0
    const vehiclesInUse = 0;
    // Manutenção seria um status específico - por enquanto 0
    const vehiclesInMaintenance = 0;

    return {
      totalVehicles,
      availableVehicles,
      vehiclesInUse,
      vehiclesInMaintenance
    };
  };

  return {
    vehicles,
    loading,
    addVehicle,
    updateVehicle,
    deleteVehicle,
    getVehicleMetrics,
    refetch: fetchVehicles
  };
}