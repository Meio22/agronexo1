import React, { useState } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { toast } from 'sonner';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';

interface GovernmentEntityModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const GovernmentEntityModal = ({ isOpen, onClose }: GovernmentEntityModalProps) => {
  const [formData, setFormData] = useState({
    name: '',
    cnpj: '',
    entity_type: 'municipal',
    contact_person: '',
    contact_email: '',
    contact_phone: '',
    address: '',
    city: '',
    state: ''
  });

  const queryClient = useQueryClient();

  const createEntityMutation = useMutation({
    mutationFn: async (data: typeof formData) => {
      const { data: entity, error } = await supabase
        .from('government_entities')
        .insert(data)
        .select()
        .single();

      if (error) throw error;
      return entity;
    },
    onSuccess: () => {
      toast.success('Entidade governamental cadastrada com sucesso!');
      handleClose();
      queryClient.invalidateQueries({ queryKey: ['government-entities'] });
    },
    onError: (error) => {
      toast.error('Erro ao cadastrar entidade: ' + error.message);
    }
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    
    if (!formData.name || !formData.cnpj) {
      toast.error('Nome e CNPJ são obrigatórios');
      return;
    }

    createEntityMutation.mutate(formData);
  };

  const handleClose = () => {
    setFormData({
      name: '',
      cnpj: '',
      entity_type: 'municipal',
      contact_person: '',
      contact_email: '',
      contact_phone: '',
      address: '',
      city: '',
      state: ''
    });
    onClose();
  };

  const handleChange = (field: string, value: string) => {
    setFormData(prev => ({ ...prev, [field]: value }));
  };

  return (
    <Dialog open={isOpen} onOpenChange={handleClose}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>Nova Entidade Governamental</DialogTitle>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <div>
              <Label htmlFor="name">Nome da Entidade *</Label>
              <Input
                id="name"
                value={formData.name}
                onChange={(e) => handleChange('name', e.target.value)}
                placeholder="Ex: Prefeitura Municipal de..."
                required
              />
            </div>
            
            <div>
              <Label htmlFor="cnpj">CNPJ *</Label>
              <Input
                id="cnpj"
                value={formData.cnpj}
                onChange={(e) => handleChange('cnpj', e.target.value)}
                placeholder="00.000.000/0000-00"
                required
              />
            </div>
          </div>

          <div>
            <Label htmlFor="entity_type">Tipo de Entidade</Label>
            <select
              id="entity_type"
              className="w-full border rounded-md p-2"
              value={formData.entity_type}
              onChange={(e) => handleChange('entity_type', e.target.value)}
            >
              <option value="municipal">Municipal</option>
              <option value="state">Estadual</option>
              <option value="federal">Federal</option>
            </select>
          </div>

          <div className="grid grid-cols-3 gap-4">
            <div>
              <Label htmlFor="contact_person">Pessoa de Contato</Label>
              <Input
                id="contact_person"
                value={formData.contact_person}
                onChange={(e) => handleChange('contact_person', e.target.value)}
                placeholder="Nome do responsável"
              />
            </div>
            
            <div>
              <Label htmlFor="contact_email">E-mail</Label>
              <Input
                id="contact_email"
                type="email"
                value={formData.contact_email}
                onChange={(e) => handleChange('contact_email', e.target.value)}
                placeholder="contato@entidade.gov.br"
              />
            </div>
            
            <div>
              <Label htmlFor="contact_phone">Telefone</Label>
              <Input
                id="contact_phone"
                value={formData.contact_phone}
                onChange={(e) => handleChange('contact_phone', e.target.value)}
                placeholder="(00) 0000-0000"
              />
            </div>
          </div>

          <div>
            <Label htmlFor="address">Endereço</Label>
            <Textarea
              id="address"
              value={formData.address}
              onChange={(e) => handleChange('address', e.target.value)}
              placeholder="Endereço completo da entidade"
              rows={2}
            />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <Label htmlFor="city">Cidade</Label>
              <Input
                id="city"
                value={formData.city}
                onChange={(e) => handleChange('city', e.target.value)}
                placeholder="Nome da cidade"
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
          </div>

          <div className="flex gap-2 pt-4">
            <Button
              type="button"
              variant="outline"
              onClick={handleClose}
              className="flex-1"
            >
              Cancelar
            </Button>
            <Button
              type="submit"
              disabled={createEntityMutation.isPending}
              className="flex-1"
            >
              {createEntityMutation.isPending ? 'Salvando...' : 'Salvar Entidade'}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
};

export default GovernmentEntityModal;