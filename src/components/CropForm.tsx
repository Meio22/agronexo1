
import React, { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Crop, Member } from '@/types';

interface CropFormProps {
  crop?: Crop;
  members: Member[];
  onSubmit: (cropData: any) => void;
  onCancel: () => void;
  isLoading: boolean;
}

const CropForm = ({ crop, members, onSubmit, onCancel, isLoading }: CropFormProps) => {
  const [formData, setFormData] = useState({
    member_id: crop?.member_id || '',
    species_name: crop?.species_name || '',
    product_type: crop?.product_type || '',
    available_quantity: crop?.available_quantity || 0,
    quantity_unit: crop?.quantity_unit || 'kg',
    harvest_forecast_date: crop?.harvest_forecast_date || '',
    planting_date: crop?.planting_date || '',
    cultivation_area: crop?.cultivation_area || 0,
    area_unit: crop?.area_unit || 'hectares',
    notes: crop?.notes || '',
    status: crop?.status || 'planted'
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSubmit(formData);
  };

  const handleChange = (field: string, value: string | number) => {
    setFormData(prev => ({ ...prev, [field]: value }));
  };

  const speciesOptions = [
    'Milho',
    'Feijão',
    'Mandioca',
    'Café',
    'Arroz',
    'Soja',
    'Abóbora',
    'Batata Doce',
    'Cana-de-açúcar',
    'Banana',
    'Outros'
  ];

  const statusOptions = [
    { value: 'planted', label: 'Plantado' },
    { value: 'growing', label: 'Em Crescimento' },
    { value: 'ready_harvest', label: 'Pronto para Colheita' },
    { value: 'harvested', label: 'Colhido' },
    { value: 'commercialized', label: 'Comercializado' }
  ];

  return (
    <Card className="w-full max-w-3xl">
      <CardHeader>
        <CardTitle>{crop ? 'Editar Cultura' : 'Cadastrar Nova Cultura'}</CardTitle>
      </CardHeader>
      <CardContent>
        <form onSubmit={handleSubmit} className="space-y-6">
          <div>
            <Label htmlFor="member_id">Membro *</Label>
            <Select value={formData.member_id} onValueChange={(value) => handleChange('member_id', value)} required>
              <SelectTrigger>
                <SelectValue placeholder="Selecione um membro" />
              </SelectTrigger>
              <SelectContent>
                {members.map((member) => (
                  <SelectItem key={member.id} value={member.id}>
                    {member.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <Label htmlFor="species_name">Espécie/Nome da Cultura *</Label>
              <Select value={formData.species_name} onValueChange={(value) => handleChange('species_name', value)} required>
                <SelectTrigger>
                  <SelectValue placeholder="Selecione a espécie" />
                </SelectTrigger>
                <SelectContent>
                  {speciesOptions.map((species) => (
                    <SelectItem key={species} value={species}>
                      {species}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div>
              <Label htmlFor="product_type">Tipo/Variedade do Produto</Label>
              <Input
                id="product_type"
                value={formData.product_type}
                onChange={(e) => handleChange('product_type', e.target.value)}
                placeholder="Ex: Milho híbrido, Feijão carioca"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <Label htmlFor="available_quantity">Quantidade Disponível para Comercialização</Label>
              <Input
                id="available_quantity"
                type="number"
                step="0.01"
                value={formData.available_quantity}
                onChange={(e) => handleChange('available_quantity', parseFloat(e.target.value) || 0)}
                placeholder="0"
              />
            </div>

            <div>
              <Label htmlFor="quantity_unit">Unidade</Label>
              <Select value={formData.quantity_unit} onValueChange={(value) => handleChange('quantity_unit', value)}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="kg">Quilograma (kg)</SelectItem>
                  <SelectItem value="ton">Tonelada (ton)</SelectItem>
                  <SelectItem value="saca">Saca</SelectItem>
                  <SelectItem value="fardo">Fardo</SelectItem>
                  <SelectItem value="caixa">Caixa</SelectItem>
                  <SelectItem value="un">Unidade</SelectItem>
                  <SelectItem value="l">Litro</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div>
              <Label htmlFor="status">Status da Cultura</Label>
              <Select value={formData.status} onValueChange={(value) => handleChange('status', value)}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {statusOptions.map((status) => (
                    <SelectItem key={status.value} value={status.value}>
                      {status.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <Label htmlFor="planting_date">Data de Plantio</Label>
              <Input
                id="planting_date"
                type="date"
                value={formData.planting_date}
                onChange={(e) => handleChange('planting_date', e.target.value)}
              />
            </div>

            <div>
              <Label htmlFor="harvest_forecast_date">Previsão de Colheita *</Label>
              <Input
                id="harvest_forecast_date"
                type="date"
                value={formData.harvest_forecast_date}
                onChange={(e) => handleChange('harvest_forecast_date', e.target.value)}
                required
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <Label htmlFor="cultivation_area">Área de Cultivo</Label>
              <Input
                id="cultivation_area"
                type="number"
                step="0.01"
                value={formData.cultivation_area}
                onChange={(e) => handleChange('cultivation_area', parseFloat(e.target.value) || 0)}
                placeholder="0"
              />
            </div>

            <div>
              <Label htmlFor="area_unit">Unidade de Área</Label>
              <Select value={formData.area_unit} onValueChange={(value) => handleChange('area_unit', value)}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="hectares">Hectares (ha)</SelectItem>
                  <SelectItem value="m2">Metro Quadrado (m²)</SelectItem>
                  <SelectItem value="alqueire">Alqueire</SelectItem>
                  <SelectItem value="tarefas">Tarefas</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          <div>
            <Label htmlFor="notes">Observações</Label>
            <Textarea
              id="notes"
              value={formData.notes}
              onChange={(e) => handleChange('notes', e.target.value)}
              rows={3}
              placeholder="Observações sobre a cultura, técnicas utilizadas, etc."
            />
          </div>

          <div className="bg-blue-50 p-4 rounded-lg">
            <h4 className="font-medium text-blue-900 mb-2">Informações Importantes</h4>
            <ul className="text-sm text-blue-800 space-y-1">
              <li>• A previsão de colheita é essencial para planejamento logístico</li>
              <li>• Quantidade disponível refere-se ao que pode ser comercializado</li>
              <li>• Mantenha as informações atualizadas conforme o desenvolvimento da cultura</li>
            </ul>
          </div>

          <div className="flex justify-end space-x-2 pt-4">
            <Button type="button" variant="outline" onClick={onCancel}>
              Cancelar
            </Button>
            <Button type="submit" disabled={isLoading}>
              {isLoading ? 'Salvando...' : (crop ? 'Atualizar' : 'Cadastrar')}
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
};

export default CropForm;
