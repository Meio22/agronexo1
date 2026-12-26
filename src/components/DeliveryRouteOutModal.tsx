import React, { useState, useEffect } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import { X, Plus } from 'lucide-react';
import { useDrivers } from '@/hooks/useDrivers';
import { useVehicles } from '@/hooks/useVehicles';
import { CreateDeliveryRouteOut, DeliveryRouteOut } from '@/hooks/useDeliveryRoutesOut';
import { supabase } from '@/integrations/supabase/client';

interface DeliveryRouteOutModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSubmit: (data: CreateDeliveryRouteOut) => Promise<void>;
  route?: DeliveryRouteOut | null;
}

export function DeliveryRouteOutModal({ open, onOpenChange, onSubmit, route }: DeliveryRouteOutModalProps) {
  const { drivers } = useDrivers();
  const { vehicles } = useVehicles();
  
  const [deliveryPoints, setDeliveryPoints] = useState<{id: string, name: string}[]>([]);
  const [distributionCenters, setDistributionCenters] = useState<{id: string, name: string}[]>([]);
  
  const [formData, setFormData] = useState<CreateDeliveryRouteOut>({
    route_code: '',
    route_date: '',
    driver_id: '',
    vehicle_id: '',
    origin_center_id: null,
    destination_center_id: null,
    delivery_points: [],
    status: 'planned',
    notes: ''
  });
  
  const [newDeliveryPoint, setNewDeliveryPoint] = useState('');
  const [selectedDeliveryPoint, setSelectedDeliveryPoint] = useState('');

  useEffect(() => {
    const fetchDeliveryPoints = async () => {
      const { data } = await supabase
        .from('delivery_points')
        .select('id, name')
        .eq('is_active', true);
      
      setDeliveryPoints(data || []);
    };

    const fetchDistributionCenters = async () => {
      const { data } = await supabase
        .from('distribution_centers')
        .select('id, name')
        .eq('is_active', true)
        .order('name');
      setDistributionCenters(data || []);
    };

    if (open) {
      fetchDeliveryPoints();
      fetchDistributionCenters();
    }

    if (route) {
      setFormData({
        route_code: route.route_code,
        route_date: route.route_date,
        driver_id: route.driver_id || '',
        vehicle_id: route.vehicle_id || '',
        origin_center_id: route.origin_center_id || null,
        destination_center_id: route.destination_center_id || null,
        delivery_points: route.delivery_points,
        status: route.status,
        notes: route.notes || ''
      });
    } else {
      setFormData({
        route_code: '',
        route_date: '',
        driver_id: '',
        vehicle_id: '',
        origin_center_id: null,
        destination_center_id: null,
        delivery_points: [],
        status: 'planned',
        notes: ''
      });
    }
  }, [route, open]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    
    if (!formData.route_code || !formData.route_date) {
      return;
    }

    try {
      await onSubmit({
        ...formData,
        driver_id: formData.driver_id || undefined,
        vehicle_id: formData.vehicle_id || undefined,
        origin_center_id: formData.origin_center_id || null,
        destination_center_id: formData.destination_center_id || null,
      });
      onOpenChange(false);
    } catch (error) {
      console.error('Error submitting form:', error);
    }
  };

  const addDeliveryPoint = () => {
    if (newDeliveryPoint.trim()) {
      setFormData(prev => ({
        ...prev,
        delivery_points: [...prev.delivery_points, newDeliveryPoint.trim()]
      }));
      setNewDeliveryPoint('');
    }
  };

  const addSelectedDeliveryPoint = () => {
    if (selectedDeliveryPoint) {
      const point = deliveryPoints.find(p => p.id === selectedDeliveryPoint);
      if (point && !formData.delivery_points.includes(point.name)) {
        setFormData(prev => ({
          ...prev,
          delivery_points: [...prev.delivery_points, point.name]
        }));
        setSelectedDeliveryPoint('');
      }
    }
  };

  const removeDeliveryPoint = (index: number) => {
    setFormData(prev => ({
      ...prev,
      delivery_points: prev.delivery_points.filter((_, i) => i !== index)
    }));
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>
            {route ? 'Editar Rota de Entrega' : 'Nova Rota de Entrega'}
          </DialogTitle>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="route_code">Código da Rota *</Label>
              <Input
                id="route_code"
                value={formData.route_code}
                onChange={(e) => setFormData(prev => ({ ...prev, route_code: e.target.value }))}
                placeholder="Ex: ENT-001"
                required
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="route_date">Data da Rota *</Label>
              <Input
                id="route_date"
                type="date"
                value={formData.route_date}
                onChange={(e) => setFormData(prev => ({ ...prev, route_date: e.target.value }))}
                required
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="driver_id">Motorista</Label>
              <Select 
                value={formData.driver_id} 
                onValueChange={(value) => setFormData(prev => ({ ...prev, driver_id: value }))}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Selecionar motorista" />
                </SelectTrigger>
                <SelectContent>
                  {drivers.map((driver) => (
                    <SelectItem key={driver.id} value={driver.id}>
                      {driver.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label htmlFor="vehicle_id">Veículo</Label>
              <Select 
                value={formData.vehicle_id} 
                onValueChange={(value) => setFormData(prev => ({ ...prev, vehicle_id: value }))}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Selecionar veículo" />
                </SelectTrigger>
                <SelectContent>
                  {vehicles.map((vehicle) => (
                    <SelectItem key={vehicle.id} value={vehicle.id}>
                      {vehicle.plate} - {vehicle.model}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label>Centro de Distribuição (Origem)</Label>
              <Select
                value={formData.origin_center_id ?? 'none'}
                onValueChange={(value) => setFormData(prev => ({ ...prev, origin_center_id: value === 'none' ? null : value }))}
              >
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
            <div className="space-y-2">
              <Label>Centro de Distribuição (Destino)</Label>
              <Select
                value={formData.destination_center_id ?? 'none'}
                onValueChange={(value) => setFormData(prev => ({ ...prev, destination_center_id: value === 'none' ? null : value }))}
              >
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
          </div>

          <div className="space-y-2">
            <Label htmlFor="status">Status</Label>
            <Select 
              value={formData.status} 
              onValueChange={(value: any) => setFormData(prev => ({ ...prev, status: value }))}
            >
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

          <div className="space-y-2">
            <Label>Pontos de Entrega</Label>
            
            <div className="space-y-2">
              <div className="flex gap-2">
                <Select value={selectedDeliveryPoint} onValueChange={setSelectedDeliveryPoint}>
                  <SelectTrigger className="flex-1">
                    <SelectValue placeholder="Selecionar ponto cadastrado" />
                  </SelectTrigger>
                  <SelectContent>
                    {deliveryPoints.map((point) => (
                      <SelectItem key={point.id} value={point.id}>
                        {point.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Button type="button" onClick={addSelectedDeliveryPoint} size="sm">
                  <Plus className="h-4 w-4" />
                </Button>
              </div>
              
              <div className="flex gap-2">
                <Input
                  value={newDeliveryPoint}
                  onChange={(e) => setNewDeliveryPoint(e.target.value)}
                  placeholder="Ou digite um novo ponto"
                  onKeyPress={(e) => e.key === 'Enter' && (e.preventDefault(), addDeliveryPoint())}
                />
                <Button type="button" onClick={addDeliveryPoint} size="sm">
                  <Plus className="h-4 w-4" />
                </Button>
              </div>
            </div>
            <div className="flex flex-wrap gap-2 mt-2">
              {formData.delivery_points.map((point, index) => (
                <Badge key={index} variant="secondary" className="flex items-center gap-1">
                  {point}
                  <button
                    type="button"
                    onClick={() => removeDeliveryPoint(index)}
                    className="hover:text-destructive"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </Badge>
              ))}
            </div>
          </div>

          <div className="space-y-2">
            <Label htmlFor="notes">Observações</Label>
            <Textarea
              id="notes"
              value={formData.notes}
              onChange={(e) => setFormData(prev => ({ ...prev, notes: e.target.value }))}
              placeholder="Observações sobre a rota..."
              rows={3}
            />
          </div>

          <div className="flex justify-end space-x-2 pt-4">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancelar
            </Button>
            <Button type="submit">
              {route ? 'Atualizar' : 'Criar'} Rota
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}