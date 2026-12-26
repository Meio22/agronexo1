
import React from 'react';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';

interface AddressStepProps {
  formData: any;
  updateFormData: (data: any) => void;
}

const AddressStep = ({ formData, updateFormData }: AddressStepProps) => {
  const handleChange = (field: string, value: string) => {
    updateFormData({ [field]: value });
  };

  return (
    <div className="space-y-4">
      <h3 className="text-lg font-semibold mb-4">Endereço</h3>
      
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="md:col-span-2">
          <Label htmlFor="street">Logradouro</Label>
          <Input
            id="street"
            value={formData.street}
            onChange={(e) => handleChange('street', e.target.value)}
            placeholder="Rua, Avenida, etc."
          />
        </div>

        <div>
          <Label htmlFor="number">Número</Label>
          <Input
            id="number"
            value={formData.number}
            onChange={(e) => handleChange('number', e.target.value)}
          />
        </div>

        <div>
          <Label htmlFor="neighborhood">Bairro</Label>
          <Input
            id="neighborhood"
            value={formData.neighborhood}
            onChange={(e) => handleChange('neighborhood', e.target.value)}
          />
        </div>

        <div>
          <Label htmlFor="city">Cidade</Label>
          <Input
            id="city"
            value={formData.city}
            onChange={(e) => handleChange('city', e.target.value)}
          />
        </div>

        <div>
          <Label htmlFor="state">Estado</Label>
          <Input
            id="state"
            value={formData.state}
            onChange={(e) => handleChange('state', e.target.value)}
            placeholder="UF"
            maxLength={2}
          />
        </div>

        <div>
          <Label htmlFor="zip_code">CEP</Label>
          <Input
            id="zip_code"
            value={formData.zip_code}
            onChange={(e) => handleChange('zip_code', e.target.value)}
            placeholder="00000-000"
          />
        </div>

        <div>
          <Label htmlFor="location_area">Localização da Área</Label>
          <Input
            id="location_area"
            value={formData.location_area || ''}
            onChange={(e) => handleChange('location_area', e.target.value)}
            placeholder="Ex: Zona Rural, Lote 5, Gleba A..."
          />
        </div>

        <div className="md:col-span-2">
          <Label htmlFor="address">Endereço Completo (Opcional)</Label>
          <Textarea
            id="address"
            value={formData.address}
            onChange={(e) => handleChange('address', e.target.value)}
            rows={3}
            placeholder="Endereço completo para referência"
          />
        </div>
      </div>
    </div>
  );
};

export default AddressStep;
