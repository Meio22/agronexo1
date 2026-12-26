
import React from 'react';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';

interface LandInfoStepProps {
  formData: any;
  updateFormData: (data: any) => void;
}

const LandInfoStep = ({ formData, updateFormData }: LandInfoStepProps) => {
  const handleChange = (field: string, value: string) => {
    updateFormData({ [field]: value });
  };

  return (
    <div className="space-y-4">
      <h3 className="text-lg font-semibold mb-4">Informações Fundiárias</h3>
      
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="md:col-span-2">
          <Label htmlFor="property_name">Nome da Propriedade</Label>
          <Input
            id="property_name"
            value={formData.property_name || ''}
            onChange={(e) => handleChange('property_name', e.target.value)}
            placeholder="Ex: Sítio São José, Fazenda Boa Vista..."
          />
        </div>

        <div>
          <Label htmlFor="total_area">Área Total</Label>
          <Input
            id="total_area"
            type="number"
            step="0.01"
            value={formData.total_area || ''}
            onChange={(e) => handleChange('total_area', e.target.value)}
            placeholder="Ex: 50.0"
          />
        </div>

        <div>
          <Label htmlFor="cultivated_area">Área Cultivada</Label>
          <Input
            id="cultivated_area"
            type="number"
            step="0.01"
            value={formData.cultivated_area || ''}
            onChange={(e) => handleChange('cultivated_area', e.target.value)}
            placeholder="Ex: 10.5"
          />
        </div>

        <div>
          <Label htmlFor="productive_area">Área Produtiva</Label>
          <Input
            id="productive_area"
            type="number"
            step="0.01"
            value={formData.productive_area}
            onChange={(e) => handleChange('productive_area', e.target.value)}
            placeholder="Ex: 10.5"
          />
        </div>

        <div>
          <Label htmlFor="area_unit">Unidade de Área</Label>
          <Select value={formData.area_unit} onValueChange={(value) => handleChange('area_unit', value)}>
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="hectares">Hectares</SelectItem>
              <SelectItem value="metros_quadrados">Metros Quadrados</SelectItem>
              <SelectItem value="alqueires">Alqueires</SelectItem>
              <SelectItem value="acres">Acres</SelectItem>
            </SelectContent>
          </Select>
        </div>

        <div className="md:col-span-2">
          <Label htmlFor="economic_activity">Atividade Econômica da Terra</Label>
          <Input
            id="economic_activity"
            value={formData.economic_activity || ''}
            onChange={(e) => handleChange('economic_activity', e.target.value)}
            placeholder="Ex: Agricultura, Pecuária, Extrativismo..."
          />
        </div>

        <div>
          <Label htmlFor="land_owner_caf_cpf">CAF ou CPF do Dono da Terra</Label>
          <Input
            id="land_owner_caf_cpf"
            value={formData.land_owner_caf_cpf || ''}
            onChange={(e) => handleChange('land_owner_caf_cpf', e.target.value)}
            placeholder="Número do CAF ou CPF"
          />
        </div>

        <div>
          <Label htmlFor="possession_type">Tipo de Posse</Label>
          <Select value={formData.possession_type} onValueChange={(value) => handleChange('possession_type', value)}>
            <SelectTrigger>
              <SelectValue placeholder="Selecione..." />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="proprietario">Proprietário</SelectItem>
              <SelectItem value="arrendatario">Arrendatário</SelectItem>
              <SelectItem value="parceiro">Parceiro</SelectItem>
              <SelectItem value="ocupante">Ocupante</SelectItem>
              <SelectItem value="comodatario">Comodatário</SelectItem>
              <SelectItem value="assentado">Assentado</SelectItem>
            </SelectContent>
          </Select>
        </div>

        <div className="md:col-span-2">
          <Label htmlFor="property_location">Localização da Propriedade</Label>
          <Textarea
            id="property_location"
            value={formData.property_location}
            onChange={(e) => handleChange('property_location', e.target.value)}
            rows={2}
            placeholder="Descreva a localização da propriedade"
          />
        </div>

        <div>
          <Label htmlFor="property_registration_number">Número de Registro</Label>
          <Input
            id="property_registration_number"
            value={formData.property_registration_number}
            onChange={(e) => handleChange('property_registration_number', e.target.value)}
            placeholder="Número de registro da propriedade"
          />
        </div>

        <div className="md:col-span-2">
          <Label htmlFor="land_regularization_certificate">Certificado de Regularização Fundiária</Label>
          <Textarea
            id="land_regularization_certificate"
            value={formData.land_regularization_certificate}
            onChange={(e) => handleChange('land_regularization_certificate', e.target.value)}
            rows={2}
            placeholder="Informações sobre certificação"
          />
        </div>

        <div className="md:col-span-2">
          <Label htmlFor="geographical_coordinates">Coordenadas Geográficas</Label>
          <Input
            id="geographical_coordinates"
            value={formData.geographical_coordinates}
            onChange={(e) => handleChange('geographical_coordinates', e.target.value)}
            placeholder="Ex: -23.5505, -46.6333"
          />
        </div>

        <div className="md:col-span-2">
          <Label htmlFor="property_sketch">Croqui da Propriedade</Label>
          <Textarea
            id="property_sketch"
            value={formData.property_sketch}
            onChange={(e) => handleChange('property_sketch', e.target.value)}
            rows={3}
            placeholder="Descrição do croqui ou observações sobre a propriedade"
          />
        </div>
      </div>
    </div>
  );
};

export default LandInfoStep;
