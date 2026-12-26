
import React, { useState, useEffect } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { supabase } from '@/integrations/supabase/client';
import { DeliveryPoint, Driver, Vehicle } from '@/types';

interface DeliveryModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSubmit: (deliveryData: any) => void;
  contract: any;
  isLoading: boolean;
}

interface DeliveryPointWithContract extends DeliveryPoint {
  contracts?: {
    name: string;
    type: string;
  };
}

const DeliveryModal = ({ isOpen, onClose, onSubmit, contract, isLoading }: DeliveryModalProps) => {
  const [deliveryPoints, setDeliveryPoints] = useState<DeliveryPointWithContract[]>([]);
  const [drivers, setDrivers] = useState<Driver[]>([]);
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [selectedDeliveryPoint, setSelectedDeliveryPoint] = useState<string>('');
  const [formData, setFormData] = useState({
    delivery_location: '',
    expected_delivery_date: '',
    actual_delivery_date: '',
    delivery_status: 'in_transit',
    driver_id: '',
    vehicle_id: ''
  });

  useEffect(() => {
    if (isOpen && contract) {
      fetchDeliveryPoints();
      fetchDrivers();
      fetchVehicles();
      // Reset form when modal opens
      setFormData({
        delivery_location: '',
        expected_delivery_date: '',
        actual_delivery_date: '',
        delivery_status: 'in_transit',
        driver_id: '',
        vehicle_id: ''
      });
      setSelectedDeliveryPoint('');
    }
  }, [isOpen, contract]);

  const fetchDeliveryPoints = async () => {
    try {
      // First try to find delivery points directly associated with the contract
      let { data: contractDeliveryPoints, error: contractError } = await supabase
        .from('delivery_points')
        .select(`
          *,
          contracts!inner(name, type)
        `)
        .eq('contract_id', contract.id)
        .eq('is_active', true)
        .order('name');

      if (contractError) {
        console.error('Error fetching contract delivery points:', contractError);
        // If there's an error or no specific points, fallback to getting all active delivery points
        const { data: allPoints, error: allError } = await supabase
          .from('delivery_points')
          .select(`
            *,
            contracts(name, type)
          `)
          .eq('is_active', true)
          .order('name');

        if (allError) throw allError;
        setDeliveryPoints(allPoints || []);
      } else {
        setDeliveryPoints(contractDeliveryPoints || []);
      }
    } catch (error) {
      console.error('Erro ao carregar pontos de entrega:', error);
      setDeliveryPoints([]);
    }
  };

  const fetchDrivers = async () => {
    try {
      const { data, error } = await supabase
        .from('drivers')
        .select('*')
        .eq('is_active', true)
        .order('name');

      if (error) throw error;
      setDrivers(data || []);
    } catch (error) {
      console.error('Erro ao carregar motoristas:', error);
    }
  };

  const fetchVehicles = async () => {
    try {
      const { data, error } = await supabase
        .from('vehicles')
        .select('*')
        .eq('is_active', true)
        .order('model');

      if (error) throw error;
      setVehicles(data || []);
    } catch (error) {
      console.error('Erro ao carregar veículos:', error);
    }
  };

  const handleDeliveryPointSelect = (pointId: string) => {
    setSelectedDeliveryPoint(pointId);
    const selectedPoint = deliveryPoints.find(point => point.id === pointId);
    if (selectedPoint) {
      const locationText = `${selectedPoint.name} - ${selectedPoint.address}`;
      setFormData(prev => ({ 
        ...prev, 
        delivery_location: locationText 
      }));
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSubmit({
      ...formData,
      contract_id: contract.id,
      delivery_point_id: selectedDeliveryPoint || null
    });
  };

  const handleChange = (field: string, value: string) => {
    setFormData(prev => ({ ...prev, [field]: value }));
  };

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>Gerenciar Entrega</DialogTitle>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="bg-gray-50 p-4 rounded-lg">
            <h4 className="font-medium mb-2">Informações do Contrato</h4>
            <p><strong>Contrato:</strong> {contract?.contract_number}</p>
            <p><strong>Valor:</strong> R$ {contract?.contract_value?.toFixed(2)}</p>
            <p><strong>Coleta Prevista:</strong> {new Date(contract?.expected_pickup_date).toLocaleDateString('pt-BR')}</p>
          </div>

          <div>
            <Label htmlFor="delivery_point">Ponto de Entrega Cadastrado</Label>
            <Select value={selectedDeliveryPoint} onValueChange={handleDeliveryPointSelect}>
              <SelectTrigger>
                <SelectValue placeholder="Selecione um ponto de entrega" />
              </SelectTrigger>
              <SelectContent>
                {deliveryPoints.map((point) => (
                  <SelectItem key={point.id} value={point.id}>
                    {point.name} - {point.address}
                    {point.city && `, ${point.city}`}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {deliveryPoints.length === 0 && (
              <p className="text-xs text-gray-500 mt-1">
                Nenhum ponto de entrega encontrado para este contrato
              </p>
            )}
          </div>

          <div>
            <Label htmlFor="delivery_location">Local de Entrega</Label>
            <Input
              id="delivery_location"
              value={formData.delivery_location}
              onChange={(e) => handleChange('delivery_location', e.target.value)}
              placeholder="Ex: Central de Abastecimento - CEASA"
              required
            />
            <p className="text-xs text-gray-500 mt-1">
              {selectedDeliveryPoint ? 'Preenchido automaticamente do ponto selecionado (pode ser editado)' : 'Digite o local de entrega'}
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <Label htmlFor="driver_id">Motorista</Label>
              <Select value={formData.driver_id} onValueChange={(value) => handleChange('driver_id', value)} required>
                <SelectTrigger>
                  <SelectValue placeholder="Selecione um motorista" />
                </SelectTrigger>
                <SelectContent>
                  {drivers.map((driver) => (
                    <SelectItem key={driver.id} value={driver.id}>
                      {driver.name}
                      {driver.license_number && ` - CNH: ${driver.license_number}`}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div>
              <Label htmlFor="vehicle_id">Veículo</Label>
              <Select value={formData.vehicle_id} onValueChange={(value) => handleChange('vehicle_id', value)} required>
                <SelectTrigger>
                  <SelectValue placeholder="Selecione um veículo" />
                </SelectTrigger>
                <SelectContent>
                  {vehicles.map((vehicle) => (
                    <SelectItem key={vehicle.id} value={vehicle.id}>
                      {vehicle.model} - {vehicle.plate}
                      {vehicle.capacity_kg && ` (${vehicle.capacity_kg}kg)`}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <Label htmlFor="expected_delivery_date">Data Prevista de Entrega</Label>
              <Input
                id="expected_delivery_date"
                type="date"
                value={formData.expected_delivery_date}
                onChange={(e) => handleChange('expected_delivery_date', e.target.value)}
                required
              />
            </div>

            <div>
              <Label htmlFor="actual_delivery_date">Data Real de Entrega</Label>
              <Input
                id="actual_delivery_date"
                type="date"
                value={formData.actual_delivery_date}
                onChange={(e) => handleChange('actual_delivery_date', e.target.value)}
              />
            </div>
          </div>

          <div>
            <Label htmlFor="delivery_status">Status da Entrega</Label>
            <Select value={formData.delivery_status} onValueChange={(value) => handleChange('delivery_status', value)}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="in_transit">Em Trânsito</SelectItem>
                <SelectItem value="delivered">Entregue</SelectItem>
                <SelectItem value="delayed">Atrasada</SelectItem>
                <SelectItem value="cancelled">Cancelada</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="flex justify-end space-x-2 pt-4">
            <Button type="button" variant="outline" onClick={onClose}>
              Cancelar
            </Button>
            <Button type="submit" disabled={isLoading}>
              {isLoading ? 'Salvando...' : 'Salvar'}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
};

export default DeliveryModal;
