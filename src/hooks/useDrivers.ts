import { useState, useEffect } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useOrganizationId } from '@/hooks/useOrganizationId';

export interface Driver {
  id: string;
  name: string;
  license_number?: string;
  phone?: string;
  email?: string;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export function useDrivers() {
  const organizationId = useOrganizationId();
  const [drivers, setDrivers] = useState<Driver[]>([]);
  const [loading, setLoading] = useState(true);

  const fetchDrivers = async () => {
    if (!organizationId) {
      setLoading(false);
      return;
    }
    
    try {
      const { data, error } = await supabase
        .from('drivers')
        .select('*')
        .eq('organization_id', organizationId)
        .order('name');

      if (error) throw error;
      setDrivers(data || []);
    } catch (error) {
      console.error('Error fetching drivers:', error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchDrivers();
  }, [organizationId]);

  const addDriver = async (driver: Omit<Driver, 'id' | 'created_at' | 'updated_at'>) => {
    try {
      const { data, error } = await supabase
        .from('drivers')
        .insert(driver)
        .select()
        .single();

      if (error) throw error;
      await fetchDrivers();
      return { success: true, data };
    } catch (error) {
      console.error('Error adding driver:', error);
      return { success: false, error };
    }
  };

  const updateDriver = async (id: string, updates: Partial<Driver>) => {
    try {
      const { error } = await supabase
        .from('drivers')
        .update(updates)
        .eq('id', id);

      if (error) throw error;
      await fetchDrivers();
      return { success: true };
    } catch (error) {
      console.error('Error updating driver:', error);
      return { success: false, error };
    }
  };

  const deleteDriver = async (id: string) => {
    try {
      const { error } = await supabase
        .from('drivers')
        .delete()
        .eq('id', id);

      if (error) throw error;
      await fetchDrivers();
      return { success: true };
    } catch (error) {
      console.error('Error deleting driver:', error);
      return { success: false, error };
    }
  };

  const getDriverMetrics = () => {
    const totalDrivers = drivers.length;
    const activeDrivers = drivers.filter(driver => driver.is_active).length;
    // Em rota seria baseado em rotas ativas - por enquanto 0
    const driversInRoute = 0;

    return {
      totalDrivers,
      activeDrivers,
      driversInRoute
    };
  };

  return {
    drivers,
    loading,
    addDriver,
    updateDriver,
    deleteDriver,
    getDriverMetrics,
    refetch: fetchDrivers
  };
}