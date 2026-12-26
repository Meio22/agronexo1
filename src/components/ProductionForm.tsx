
import React, { useState } from 'react';
import { format } from 'date-fns';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { MemberProduction, Member } from '@/types';
import { getCurrentDateStringBR } from '@/utils/dateUtils';
import { productKey, formatProductLabel } from '@/utils/productKey';

interface Product {
  id: string;
  name: string;
  category?: string;
  unit: string;
  description?: string;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

interface ProductionFormProps {
  production?: MemberProduction;
  members: Member[];
  products: Product[];
  onSubmit: (productionData: any) => void;
  onCancel: () => void;
  isLoading: boolean;
}

const ProductionForm = ({ production, members, products, onSubmit, onCancel, isLoading }: ProductionFormProps) => {
  const [formData, setFormData] = useState({
    member_id: production?.member_id || '',
    product_type: production?.product_type || '',
    quantity: production?.quantity || 0,
    unit: production?.unit || 'kg',
    production_date: production?.production_date || getCurrentDateStringBR(),
    quality_grade: production?.quality_grade || 'A',
    notes: production?.notes || '',
    available_until: production?.available_until || '',
    acceptance_deadline: production?.acceptance_deadline || '',
    status: production?.status || 'pending'
  });

  const [isCustomProduct, setIsCustomProduct] = useState(
    production?.product_type
      ? !products.some(
          p => productKey(p.name, p.unit) === productKey(production.product_type, production.unit)
        )
      : false
  );

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSubmit(formData);
  };

  const handleChange = (field: string, value: string | number) => {
    setFormData(prev => ({ ...prev, [field]: value }));
  };

  // O valor do seletor é o ID do produto: produtos com o mesmo nome e unidades
  // diferentes (ex.: CHEIRO VERDE kg x un) são opções distintas.
  const selectedProductId =
    products.find(
      p => productKey(p.name, p.unit) === productKey(formData.product_type, formData.unit)
    )?.id || '';

  const handleProductChange = (value: string) => {
    if (value === 'custom') {
      setIsCustomProduct(true);
      handleChange('product_type', '');
      handleChange('unit', 'kg');
    } else {
      setIsCustomProduct(false);
      const selectedProduct = products.find(p => p.id === value);
      if (selectedProduct) {
        setFormData(prev => ({
          ...prev,
          product_type: selectedProduct.name,
          unit: selectedProduct.unit,
        }));
      }
    }
  };

  return (
    <Card className="w-full max-w-2xl">
      <CardHeader>
        <CardTitle>{production ? 'Editar Produção' : 'Registrar Nova Produção'}</CardTitle>
      </CardHeader>
      <CardContent>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <Label htmlFor="member_id">Membro *</Label>
            <Select value={formData.member_id} onValueChange={(value) => handleChange('member_id', value)} required>
              <SelectTrigger>
                <SelectValue placeholder="Selecione um membro" />
              </SelectTrigger>
               <SelectContent>
                {members.filter(member => member.id && member.id.trim()).map((member) => (
                  <SelectItem key={member.id} value={member.id}>
                    {member.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div>
            <Label htmlFor="product_select">Tipo de Produto *</Label>
            <Select 
              value={isCustomProduct ? 'custom' : selectedProductId} 
              onValueChange={handleProductChange}
              required
            >
              <SelectTrigger>
                <SelectValue placeholder="Selecione um produto" />
              </SelectTrigger>
               <SelectContent>
                {products.filter(product => product.name && product.name.trim()).map((product) => (
                  <SelectItem key={product.id} value={product.id}>
                    {formatProductLabel(product.name, product.unit)}
                  </SelectItem>
                ))}
                <SelectItem value="custom">Outro produto (digitar manualmente)</SelectItem>
              </SelectContent>
            </Select>
          </div>

          {isCustomProduct && (
            <div>
              <Label htmlFor="product_type">Nome do Produto *</Label>
              <Input
                id="product_type"
                value={formData.product_type}
                onChange={(e) => handleChange('product_type', e.target.value)}
                placeholder="Digite o nome do produto"
                required
              />
            </div>
          )}

          <div className="grid grid-cols-2 gap-4">
            <div>
              <Label htmlFor="quantity">Quantidade *</Label>
              <Input
                id="quantity"
                type="number"
                step="0.01"
                value={formData.quantity}
                onChange={(e) => handleChange('quantity', parseFloat(e.target.value))}
                required
              />
            </div>

            <div>
              <Label htmlFor="unit">Unidade</Label>
              <Select 
                value={formData.unit} 
                onValueChange={(value) => handleChange('unit', value)}
                disabled={!isCustomProduct}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="kg">Quilograma (kg)</SelectItem>
                  <SelectItem value="ton">Tonelada (ton)</SelectItem>
                  <SelectItem value="l">Litro (l)</SelectItem>
                  <SelectItem value="un">Unidade (un)</SelectItem>
                  <SelectItem value="sc">Saca (sc)</SelectItem>
                  <SelectItem value="cx">Caixa (cx)</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <Label htmlFor="production_date">Data de Produção *</Label>
              <Input
                id="production_date"
                type="date"
                value={formData.production_date}
                onChange={(e) => handleChange('production_date', e.target.value)}
                required
              />
            </div>

            <div>
              <Label htmlFor="available_until">Disponível até</Label>
              <Input
                id="available_until"
                type="date"
                value={formData.available_until}
                onChange={(e) => handleChange('available_until', e.target.value)}
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <Label htmlFor="acceptance_deadline">Data Limite para Aceite</Label>
              <Input
                id="acceptance_deadline"
                type="date"
                value={formData.acceptance_deadline}
                onChange={(e) => handleChange('acceptance_deadline', e.target.value)}
              />
            </div>
            <div></div>
          </div>

          <div>
            <Label htmlFor="quality_grade">Grau de Qualidade</Label>
            <Select value={formData.quality_grade} onValueChange={(value) => handleChange('quality_grade', value)}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="A">A - Excelente</SelectItem>
                <SelectItem value="B">B - Boa</SelectItem>
                <SelectItem value="C">C - Regular</SelectItem>
                <SelectItem value="D">D - Baixa</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div>
            <Label htmlFor="notes">Observações</Label>
            <Textarea
              id="notes"
              value={formData.notes}
              onChange={(e) => handleChange('notes', e.target.value)}
              rows={3}
              placeholder="Observações adicionais sobre a produção"
            />
          </div>

          <div className="flex justify-end space-x-2 pt-4">
            <Button type="button" variant="outline" onClick={onCancel}>
              Cancelar
            </Button>
            <Button type="submit" disabled={isLoading}>
              {isLoading ? 'Salvando...' : (production ? 'Atualizar' : 'Registrar')}
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
};

export default ProductionForm;
