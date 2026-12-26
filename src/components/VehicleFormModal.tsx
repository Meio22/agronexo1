import React from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { useForm } from 'react-hook-form';
import { useVehicles, Vehicle } from '@/hooks/useVehicles';
import { toast } from 'sonner';

interface VehicleFormModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  vehicle?: Vehicle;
}

interface VehicleFormData {
  plate: string;
  model: string;
  brand?: string;
  year?: number;
  capacity_kg?: number;
  is_active: boolean;
}

export function VehicleFormModal({ open, onOpenChange, vehicle }: VehicleFormModalProps) {
  const { addVehicle, updateVehicle } = useVehicles();
  const { register, handleSubmit, reset, setValue, watch } = useForm<VehicleFormData>({
    defaultValues: {
      plate: vehicle?.plate || '',
      model: vehicle?.model || '',
      brand: vehicle?.brand || '',
      year: vehicle?.year || undefined,
      capacity_kg: vehicle?.capacity_kg || undefined,
      is_active: vehicle?.is_active ?? true
    }
  });

  const isActive = watch('is_active');

  React.useEffect(() => {
    if (vehicle) {
      setValue('plate', vehicle.plate);
      setValue('model', vehicle.model);
      setValue('brand', vehicle.brand || '');
      setValue('year', vehicle.year || undefined);
      setValue('capacity_kg', vehicle.capacity_kg || undefined);
      setValue('is_active', vehicle.is_active);
    } else {
      reset({
        plate: '',
        model: '',
        brand: '',
        year: undefined,
        capacity_kg: undefined,
        is_active: true
      });
    }
  }, [vehicle, setValue, reset]);

  const onSubmit = async (data: VehicleFormData) => {
    let result;
    
    if (vehicle) {
      result = await updateVehicle(vehicle.id, data);
    } else {
      result = await addVehicle(data);
    }
    
    if (result.success) {
      toast.success(vehicle ? 'Veículo atualizado com sucesso!' : 'Veículo cadastrado com sucesso!');
      reset();
      onOpenChange(false);
    } else {
      toast.error(vehicle ? 'Erro ao atualizar veículo' : 'Erro ao cadastrar veículo');
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[500px]">
        <DialogHeader>
          <DialogTitle>{vehicle ? 'Editar Veículo' : 'Novo Veículo'}</DialogTitle>
        </DialogHeader>
        
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="plate">Placa *</Label>
              <Input 
                {...register('plate', { required: true })} 
                placeholder="ABC-1234" 
                style={{ textTransform: 'uppercase' }}
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="model">Modelo *</Label>
              <Input {...register('model', { required: true })} placeholder="Modelo do veículo" />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="brand">Marca</Label>
              <Input {...register('brand')} placeholder="Marca do veículo" />
            </div>

            <div className="space-y-2">
              <Label htmlFor="year">Ano</Label>
              <Input 
                type="number" 
                {...register('year', { valueAsNumber: true })} 
                placeholder="2020" 
                min="1900"
                max="2030"
              />
            </div>
          </div>

          <div className="space-y-2">
            <Label htmlFor="capacity_kg">Capacidade de Carga (kg)</Label>
            <Input 
              type="number" 
              step="0.01"
              {...register('capacity_kg', { valueAsNumber: true })} 
              placeholder="1000.00" 
            />
          </div>

          <div className="flex items-center space-x-2">
            <Switch 
              checked={isActive}
              onCheckedChange={(checked) => setValue('is_active', checked)}
            />
            <Label>Veículo ativo</Label>
          </div>

          <div className="flex justify-end space-x-2 pt-4">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancelar
            </Button>
            <Button type="submit">
              {vehicle ? 'Salvar Alterações' : 'Cadastrar Veículo'}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}