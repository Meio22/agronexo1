
import React, { useState, useEffect } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Calendar } from '@/components/ui/calendar';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { CalendarIcon } from 'lucide-react';
import { ptBR } from 'date-fns/locale';
import { supabase } from '@/integrations/supabase/client';
import { useToast } from '@/hooks/use-toast';
import { formatDateBR, formatDateForInput } from '@/utils/dateUtils';
import { useOrganizationId } from '@/hooks/useOrganizationId';

interface Driver {
  id: string;
  name: string;
}

interface Vehicle {
  id: string;
  plate: string;
  model: string;
}

interface RouteFormModalProps {
  isOpen: boolean;
  onClose: () => void;
  route?: any;
  onSuccess: () => void;
}

const RouteFormModal = ({ isOpen, onClose, route, onSuccess }: RouteFormModalProps) => {
  const [formData, setFormData] = useState({
    route_name: '',
    route_date: new Date(),
    driver_id: '',
    vehicle_id: '',
    origin_center_id: 'none',
    destination_center_id: 'none',
    status: 'planned',
    notes: ''
  });
  const [drivers, setDrivers] = useState<Driver[]>([]);
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [distributionCenters, setDistributionCenters] = useState<{ id: string; name: string }[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [dateOpen, setDateOpen] = useState(false);
  const { toast } = useToast();
  const organizationId = useOrganizationId();

  useEffect(() => {
    if (isOpen) {
      fetchDriversAndVehicles();
      if (route) {
        setFormData({
          route_name: route.route_name || '',
          route_date: route.route_date ? new Date(route.route_date) : new Date(),
          driver_id: route.driver_id || 'none',
          vehicle_id: route.vehicle_id || 'none',
          origin_center_id: route.origin_center_id || 'none',
          destination_center_id: route.destination_center_id || 'none',
          status: route.status || 'planned',
          notes: route.notes || ''
        });
      } else {
        setFormData({
          route_name: '',
          route_date: new Date(),
          driver_id: 'none',
          vehicle_id: 'none',
          origin_center_id: 'none',
          destination_center_id: 'none',
          status: 'planned',
          notes: ''
        });
      }
    }
  }, [isOpen, route]);

  const fetchDriversAndVehicles = async () => {
    try {
      const [driversResult, vehiclesResult, centersResult] = await Promise.all([
        supabase.from('drivers').select('id, name').eq('is_active', true),
        supabase.from('vehicles').select('id, plate, model').eq('is_active', true),
        supabase.from('distribution_centers').select('id, name').eq('is_active', true).order('name')
      ]);

      if (driversResult.error) throw driversResult.error;
      if (vehiclesResult.error) throw vehiclesResult.error;

      setDrivers(driversResult.data || []);
      setVehicles(vehiclesResult.data || []);
      setDistributionCenters(centersResult.data || []);
    } catch (error) {
      console.error('Error fetching drivers and vehicles:', error);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!organizationId && !route) {
      toast({
        title: 'Erro',
        description: 'Nenhuma organização ativa selecionada',
        variant: 'destructive'
      });
      return;
    }

    setIsLoading(true);

    try {
      const dataToSubmit = {
        ...formData,
        route_date: formatDateForInput(formData.route_date),
        driver_id: formData.driver_id === 'none' ? null : formData.driver_id,
        vehicle_id: formData.vehicle_id === 'none' ? null : formData.vehicle_id,
        origin_center_id: formData.origin_center_id === 'none' ? null : formData.origin_center_id,
        destination_center_id: formData.destination_center_id === 'none' ? null : formData.destination_center_id
      };

      if (route) {
        const { error } = await supabase
          .from('delivery_routes')
          .update(dataToSubmit)
          .eq('id', route.id);
        
        if (error) throw error;
        
        toast({
          title: 'Sucesso',
          description: 'Rota atualizada com sucesso'
        });
      } else {
        const { error } = await supabase
          .from('delivery_routes')
          .insert([{ ...dataToSubmit, organization_id: organizationId }]);
        
        if (error) throw error;
        
        toast({
          title: 'Sucesso',
          description: 'Rota criada com sucesso'
        });
      }

      onSuccess();
      onClose();
    } catch (error) {
      console.error('Error saving route:', error);
      toast({
        title: 'Erro',
        description: 'Erro ao salvar rota',
        variant: 'destructive'
      });
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>{route ? 'Editar Rota' : 'Nova Rota'}</DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <Label htmlFor="route_name">Nome da Rota</Label>
            <Input
              id="route_name"
              value={formData.route_name}
              onChange={(e) => setFormData(prev => ({ ...prev, route_name: e.target.value }))}
              required
            />
          </div>

          <div>
            <Label>Data da Rota</Label>
            <Popover open={dateOpen} onOpenChange={setDateOpen}>
              <PopoverTrigger asChild>
                <Button variant="outline" className="w-full justify-start text-left font-normal">
                  <CalendarIcon className="mr-2 h-4 w-4" />
                  {formatDateBR(formData.route_date)}
                </Button>
              </PopoverTrigger>
              <PopoverContent className="w-auto p-0">
                <Calendar
                  mode="single"
                  selected={formData.route_date}
                  onSelect={(date) => {
                    if (date) {
                      setFormData(prev => ({ ...prev, route_date: date }));
                      setDateOpen(false);
                    }
                  }}
                  locale={ptBR}
                />
              </PopoverContent>
            </Popover>
          </div>

          <div>
            <Label>Motorista</Label>
            <Select value={formData.driver_id} onValueChange={(value) => setFormData(prev => ({ ...prev, driver_id: value }))}>
              <SelectTrigger>
                <SelectValue placeholder="Selecionar motorista" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="none">Nenhum</SelectItem>
                {drivers.map((driver) => (
                  <SelectItem key={driver.id} value={driver.id}>
                    {driver.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div>
            <Label>Veículo</Label>
            <Select value={formData.vehicle_id} onValueChange={(value) => setFormData(prev => ({ ...prev, vehicle_id: value }))}>
              <SelectTrigger>
                <SelectValue placeholder="Selecionar veículo" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="none">Nenhum</SelectItem>
                {vehicles.map((vehicle) => (
                  <SelectItem key={vehicle.id} value={vehicle.id}>
                    {vehicle.plate} - {vehicle.model}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div>
            <Label>Centro de Distribuição (Origem)</Label>
            <Select value={formData.origin_center_id} onValueChange={(value) => setFormData(prev => ({ ...prev, origin_center_id: value }))}>
              <SelectTrigger>
                <SelectValue placeholder="Selecionar origem" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="none">Nenhum</SelectItem>
                {distributionCenters.map((c) => (
                  <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div>
            <Label>Centro de Distribuição (Destino)</Label>
            <Select value={formData.destination_center_id} onValueChange={(value) => setFormData(prev => ({ ...prev, destination_center_id: value }))}>
              <SelectTrigger>
                <SelectValue placeholder="Selecionar destino" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="none">Nenhum</SelectItem>
                {distributionCenters.map((c) => (
                  <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div>
            <Label>Status</Label>
            <Select value={formData.status} onValueChange={(value) => setFormData(prev => ({ ...prev, status: value }))}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="planned">Planejada</SelectItem>
                <SelectItem value="in_progress">Em Andamento</SelectItem>
                <SelectItem value="completed">Concluída</SelectItem>
                <SelectItem value="cancelled">Cancelada</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div>
            <Label htmlFor="notes">Observações</Label>
            <Textarea
              id="notes"
              value={formData.notes}
              onChange={(e) => setFormData(prev => ({ ...prev, notes: e.target.value }))}
              rows={3}
            />
          </div>

          <div className="flex justify-end space-x-2">
            <Button type="button" variant="outline" onClick={onClose}>
              Cancelar
            </Button>
            <Button type="submit" disabled={isLoading}>
              {isLoading ? 'Salvando...' : route ? 'Atualizar' : 'Criar'}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
};

export default RouteFormModal;
