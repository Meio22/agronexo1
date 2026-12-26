import React from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { useForm } from 'react-hook-form';
import { useDrivers, Driver } from '@/hooks/useDrivers';
import { toast } from 'sonner';

interface DriverFormModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  driver?: Driver;
}

interface DriverFormData {
  name: string;
  license_number?: string;
  phone?: string;
  email?: string;
  is_active: boolean;
}

export function DriverFormModal({ open, onOpenChange, driver }: DriverFormModalProps) {
  const { addDriver, updateDriver } = useDrivers();
  const { register, handleSubmit, reset, setValue, watch } = useForm<DriverFormData>({
    defaultValues: {
      name: driver?.name || '',
      license_number: driver?.license_number || '',
      phone: driver?.phone || '',
      email: driver?.email || '',
      is_active: driver?.is_active ?? true
    }
  });

  const isActive = watch('is_active');

  React.useEffect(() => {
    if (driver) {
      setValue('name', driver.name);
      setValue('license_number', driver.license_number || '');
      setValue('phone', driver.phone || '');
      setValue('email', driver.email || '');
      setValue('is_active', driver.is_active);
    } else {
      reset({
        name: '',
        license_number: '',
        phone: '',
        email: '',
        is_active: true
      });
    }
  }, [driver, setValue, reset]);

  const onSubmit = async (data: DriverFormData) => {
    let result;
    
    if (driver) {
      result = await updateDriver(driver.id, data);
    } else {
      result = await addDriver(data);
    }
    
    if (result.success) {
      toast.success(driver ? 'Motorista atualizado com sucesso!' : 'Motorista cadastrado com sucesso!');
      reset();
      onOpenChange(false);
    } else {
      toast.error(driver ? 'Erro ao atualizar motorista' : 'Erro ao cadastrar motorista');
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[500px]">
        <DialogHeader>
          <DialogTitle>{driver ? 'Editar Motorista' : 'Novo Motorista'}</DialogTitle>
        </DialogHeader>
        
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="name">Nome Completo *</Label>
            <Input {...register('name', { required: true })} placeholder="Nome do motorista" />
          </div>

          <div className="space-y-2">
            <Label htmlFor="license_number">Número da CNH</Label>
            <Input {...register('license_number')} placeholder="00000000000" />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="phone">Telefone</Label>
              <Input {...register('phone')} placeholder="(00) 00000-0000" />
            </div>

            <div className="space-y-2">
              <Label htmlFor="email">Email</Label>
              <Input 
                type="email" 
                {...register('email')} 
                placeholder="motorista@email.com" 
              />
            </div>
          </div>

          <div className="flex items-center space-x-2">
            <Switch 
              checked={isActive}
              onCheckedChange={(checked) => setValue('is_active', checked)}
            />
            <Label>Motorista ativo</Label>
          </div>

          <div className="flex justify-end space-x-2 pt-4">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancelar
            </Button>
            <Button type="submit">
              {driver ? 'Salvar Alterações' : 'Cadastrar Motorista'}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}