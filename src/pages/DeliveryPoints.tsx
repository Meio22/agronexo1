import React, { useState, useEffect } from 'react';
import { Plus, Edit, Trash2, MapPin } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { supabase } from '@/integrations/supabase/client';
import { DeliveryPoint, Contract } from '@/types';
import { useToast } from '@/hooks/use-toast';
import { useOrganizationQuery } from '@/hooks/useOrganizationId';
import ExportButtons from '@/components/ExportButtons';

const DeliveryPoints = () => {
  const { organizationId, loading: orgLoading } = useOrganizationQuery();
  const [deliveryPoints, setDeliveryPoints] = useState<DeliveryPoint[]>([]);
  const [contracts, setContracts] = useState<Contract[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [editingPoint, setEditingPoint] = useState<DeliveryPoint | null>(null);
  const [formData, setFormData] = useState({
    contract_id: '',
    name: '',
    address: '',
    city: '',
    state: '',
    zip_code: '',
    contact_person: '',
    contact_phone: '',
    contact_email: '',
    delivery_instructions: '',
    is_active: true
  });
  const { toast } = useToast();

  const exportColumns = [
    { header: 'Nome', dataKey: 'name', width: 30 },
    { header: 'Contrato', dataKey: 'contract_name', width: 25 },
    { header: 'Tipo de Contrato', dataKey: 'contract_type', width: 20 },
    { header: 'Endereço', dataKey: 'address', width: 40 },
    { header: 'Cidade', dataKey: 'city', width: 20 },
    { header: 'Estado', dataKey: 'state', width: 15 },
    { header: 'CEP', dataKey: 'zip_code', width: 20 },
    { header: 'Pessoa de Contato', dataKey: 'contact_person', width: 25 },
    { header: 'Telefone', dataKey: 'contact_phone', width: 20 },
    { header: 'E-mail', dataKey: 'contact_email', width: 30 },
    { header: 'Status', dataKey: 'status', width: 15 }
  ];

  const prepareExportData = () => {
    return deliveryPoints.map((point: any) => ({
      name: point.name,
      contract_name: point.contracts?.name || '-',
      contract_type: point.contracts?.type || '-',
      address: point.address,
      city: point.city || '-',
      state: point.state || '-',
      zip_code: point.zip_code || '-',
      contact_person: point.contact_person || '-',
      contact_phone: point.contact_phone || '-',
      contact_email: point.contact_email || '-',
      status: point.is_active ? 'Ativo' : 'Inativo'
    }));
  };

  useEffect(() => {
    if (organizationId) {
      fetchDeliveryPoints();
      fetchContracts();
    }
  }, [organizationId]);

  const fetchDeliveryPoints = async () => {
    if (!organizationId) return;
    try {
      const { data, error } = await supabase
        .from('delivery_points')
        .select(`
          *,
          contracts(name, type)
        `)
        .eq('organization_id', organizationId)
        .order('created_at', { ascending: false });

      if (error) throw error;
      setDeliveryPoints(data || []);
    } catch (error) {
      console.error('Erro ao carregar pontos de entrega:', error);
      toast({
        title: "Erro",
        description: "Não foi possível carregar os pontos de entrega",
        variant: "destructive"
      });
    } finally {
      setIsLoading(false);
    }
  };

  const fetchContracts = async () => {
    if (!organizationId) return;
    try {
      const { data, error } = await supabase
        .from('contracts')
        .select('*')
        .eq('organization_id', organizationId)
        .eq('is_active', true)
        .order('name');

      if (error) throw error;
      setContracts(data || []);
    } catch (error) {
      console.error('Erro ao carregar contratos:', error);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    
    try {
      if (editingPoint) {
        const { error } = await supabase
          .from('delivery_points')
          .update(formData)
          .eq('id', editingPoint.id);

        if (error) throw error;
        
        toast({
          title: "Sucesso",
          description: "Ponto de entrega atualizado com sucesso!"
        });
      } else {
        const { error } = await supabase
          .from('delivery_points')
          .insert([{ ...formData, organization_id: organizationId }]);

        if (error) throw error;
        
        toast({
          title: "Sucesso",
          description: "Ponto de entrega cadastrado com sucesso!"
        });
      }

      setShowModal(false);
      setEditingPoint(null);
      resetForm();
      fetchDeliveryPoints();
    } catch (error) {
      console.error('Erro ao salvar ponto de entrega:', error);
      toast({
        title: "Erro",
        description: "Não foi possível salvar o ponto de entrega",
        variant: "destructive"
      });
    }
  };

  const handleEdit = (point: DeliveryPoint) => {
    setEditingPoint(point);
    setFormData({
      contract_id: point.contract_id,
      name: point.name,
      address: point.address,
      city: point.city || '',
      state: point.state || '',
      zip_code: point.zip_code || '',
      contact_person: point.contact_person || '',
      contact_phone: point.contact_phone || '',
      contact_email: point.contact_email || '',
      delivery_instructions: point.delivery_instructions || '',
      is_active: point.is_active
    });
    setShowModal(true);
  };

  const handleDelete = async (id: string) => {
    if (!confirm('Tem certeza que deseja excluir este ponto de entrega?')) return;

    try {
      const { error } = await supabase
        .from('delivery_points')
        .delete()
        .eq('id', id);

      if (error) throw error;
      
      toast({
        title: "Sucesso",
        description: "Ponto de entrega excluído com sucesso!"
      });
      
      fetchDeliveryPoints();
    } catch (error) {
      console.error('Erro ao excluir ponto de entrega:', error);
      toast({
        title: "Erro",
        description: "Não foi possível excluir o ponto de entrega",
        variant: "destructive"
      });
    }
  };

  const resetForm = () => {
    setFormData({
      contract_id: '',
      name: '',
      address: '',
      city: '',
      state: '',
      zip_code: '',
      contact_person: '',
      contact_phone: '',
      contact_email: '',
      delivery_instructions: '',
      is_active: true
    });
  };

  const handleChange = (field: string, value: string | boolean) => {
    setFormData(prev => ({ ...prev, [field]: value }));
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="text-center">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary mx-auto mb-4"></div>
          <p>Carregando pontos de entrega...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold text-gray-900">Pontos de Entrega</h1>
          <p className="text-gray-600">Gerencie os locais de entrega dos contratos</p>
        </div>
          <div className="flex space-x-2">
            <ExportButtons
              data={prepareExportData()}
              exportOptions={{
                title: 'Relatório de Pontos de Entrega',
                filename: 'pontos-entrega',
                columns: exportColumns
              }}
            />
            <Dialog open={showModal} onOpenChange={(open) => {
              setShowModal(open);
              if (!open) {
                setEditingPoint(null);
                resetForm();
              }
            }}>
              <DialogTrigger asChild>
                <Button className="flex items-center space-x-2">
                  <Plus className="h-4 w-4" />
                  <span>Novo Ponto de Entrega</span>
                </Button>
              </DialogTrigger>
              <DialogContent className="max-w-2xl">
                <DialogHeader>
                  <DialogTitle>
                    {editingPoint ? 'Editar Ponto de Entrega' : 'Novo Ponto de Entrega'}
                  </DialogTitle>
                </DialogHeader>
                <form onSubmit={handleSubmit} className="space-y-4">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="md:col-span-2">
                      <Label htmlFor="contract_id">Contrato</Label>
                      <Select value={formData.contract_id} onValueChange={(value) => handleChange('contract_id', value)}>
                        <SelectTrigger>
                          <SelectValue placeholder="Selecione um contrato" />
                        </SelectTrigger>
                        <SelectContent>
                          {contracts.map((contract) => (
                            <SelectItem key={contract.id} value={contract.id}>
                              {contract.name} ({contract.type})
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>

                    <div>
                      <Label htmlFor="name">Nome do Ponto</Label>
                      <Input
                        id="name"
                        value={formData.name}
                        onChange={(e) => handleChange('name', e.target.value)}
                        placeholder="Ex: CEASA Central"
                        required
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

                    <div className="md:col-span-2">
                      <Label htmlFor="address">Endereço</Label>
                      <Input
                        id="address"
                        value={formData.address}
                        onChange={(e) => handleChange('address', e.target.value)}
                        placeholder="Rua, número, complemento"
                        required
                      />
                    </div>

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
                      <Label htmlFor="contact_phone">Telefone</Label>
                      <Input
                        id="contact_phone"
                        value={formData.contact_phone}
                        onChange={(e) => handleChange('contact_phone', e.target.value)}
                        placeholder="(00) 00000-0000"
                      />
                    </div>

                    <div className="md:col-span-2">
                      <Label htmlFor="contact_email">E-mail</Label>
                      <Input
                        id="contact_email"
                        type="email"
                        value={formData.contact_email}
                        onChange={(e) => handleChange('contact_email', e.target.value)}
                        placeholder="contato@exemplo.com"
                      />
                    </div>

                    <div className="md:col-span-2">
                      <Label htmlFor="delivery_instructions">Instruções de Entrega</Label>
                      <Textarea
                        id="delivery_instructions"
                        value={formData.delivery_instructions}
                        onChange={(e) => handleChange('delivery_instructions', e.target.value)}
                        placeholder="Instruções especiais para entrega..."
                        rows={3}
                      />
                    </div>
                  </div>

                  <div className="flex justify-end space-x-2 pt-4">
                    <Button type="button" variant="outline" onClick={() => setShowModal(false)}>
                      Cancelar
                    </Button>
                    <Button type="submit">
                      {editingPoint ? 'Atualizar' : 'Cadastrar'}
                    </Button>
                  </div>
                </form>
              </DialogContent>
            </Dialog>
          </div>
        </div>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center space-x-2">
              <MapPin className="h-5 w-5" />
              <span>Pontos de Entrega Cadastrados</span>
            </CardTitle>
          </CardHeader>
          <CardContent>
            {deliveryPoints.length > 0 ? (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Nome</TableHead>
                    <TableHead>Contrato</TableHead>
                    <TableHead>Endereço</TableHead>
                    <TableHead>Contato</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Ações</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {deliveryPoints.map((point: any) => (
                    <TableRow key={point.id}>
                      <TableCell className="font-medium">{point.name}</TableCell>
                      <TableCell>
                        <div>
                          <p className="font-medium">{point.contracts?.name}</p>
                          <p className="text-xs text-gray-500">{point.contracts?.type}</p>
                        </div>
                      </TableCell>
                      <TableCell>
                        <div>
                          <p>{point.address}</p>
                          {point.city && point.state && (
                            <p className="text-xs text-gray-500">
                              {point.city} - {point.state}
                            </p>
                          )}
                        </div>
                      </TableCell>
                      <TableCell>
                        {point.contact_person && (
                          <div>
                            <p>{point.contact_person}</p>
                            {point.contact_phone && (
                              <p className="text-xs text-gray-500">{point.contact_phone}</p>
                            )}
                          </div>
                        )}
                      </TableCell>
                      <TableCell>
                        <Badge variant={point.is_active ? "default" : "secondary"}>
                          {point.is_active ? "Ativo" : "Inativo"}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        <div className="flex items-center space-x-2">
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => handleEdit(point)}
                          >
                            <Edit className="h-4 w-4" />
                          </Button>
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => handleDelete(point.id)}
                            className="text-red-600"
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            ) : (
              <div className="text-center py-8 text-gray-500">
                Nenhum ponto de entrega cadastrado ainda.
              </div>
            )}
          </CardContent>
        </Card>
      </div>
  );
};

export default DeliveryPoints;
