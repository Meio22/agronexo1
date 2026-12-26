
import React, { useState, useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Plus, Search, Edit, Trash2 } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';
import CropForm from '@/components/CropForm';
import { Crop, Member } from '@/types';
import ExportButtons from '@/components/ExportButtons';

interface CropWithMember extends Crop {
  member_name: string;
}

const Crops = () => {
  const [crops, setCrops] = useState<CropWithMember[]>([]);
  const [members, setMembers] = useState<Member[]>([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [showForm, setShowForm] = useState(false);
  const [editingCrop, setEditingCrop] = useState<Crop | undefined>();
  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const fetchCrops = async () => {
    try {
      setIsLoading(true);
      const { data: cropsData, error: cropsError } = await supabase
        .from('crops')
        .select(`
          *,
          members!inner(name)
        `)
        .order('created_at', { ascending: false });

      if (cropsError) throw cropsError;

      const cropsWithMemberNames = cropsData?.map(crop => ({
        ...crop,
        member_name: crop.members?.name || 'Membro não encontrado'
      })) || [];

      setCrops(cropsWithMemberNames);
    } catch (error) {
      console.error('Erro ao buscar culturas:', error);
      toast.error('Erro ao carregar culturas');
    } finally {
      setIsLoading(false);
    }
  };

  const fetchMembers = async () => {
    try {
      const { data, error } = await supabase
        .from('members')
        .select('*')
        .eq('status', 'active')
        .order('name');

      if (error) throw error;
      setMembers(data || []);
    } catch (error) {
      console.error('Erro ao buscar membros:', error);
      toast.error('Erro ao carregar membros');
    }
  };

  useEffect(() => {
    fetchCrops();
    fetchMembers();
  }, []);

  const handleSubmit = async (cropData: any) => {
    try {
      setIsSubmitting(true);
      
      if (editingCrop) {
        const { error } = await supabase
          .from('crops')
          .update({
            ...cropData,
            updated_at: new Date().toISOString()
          })
          .eq('id', editingCrop.id);

        if (error) throw error;
        toast.success('Cultura atualizada com sucesso!');
      } else {
        const { error } = await supabase
          .from('crops')
          .insert([cropData]);

        if (error) throw error;
        toast.success('Cultura cadastrada com sucesso!');
      }

      setShowForm(false);
      setEditingCrop(undefined);
      fetchCrops();
    } catch (error) {
      console.error('Erro ao salvar cultura:', error);
      toast.error('Erro ao salvar cultura');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleEdit = (crop: CropWithMember) => {
    setEditingCrop(crop);
    setShowForm(true);
  };

  const handleDelete = async (id: string) => {
    if (!confirm('Tem certeza que deseja excluir esta cultura?')) return;

    try {
      const { error } = await supabase
        .from('crops')
        .delete()
        .eq('id', id);

      if (error) throw error;
      toast.success('Cultura excluída com sucesso!');
      fetchCrops();
    } catch (error) {
      console.error('Erro ao excluir cultura:', error);
      toast.error('Erro ao excluir cultura');
    }
  };

  const filteredCrops = crops.filter(crop =>
    crop.species_name?.toLowerCase().includes(searchTerm.toLowerCase()) ||
    crop.member_name?.toLowerCase().includes(searchTerm.toLowerCase()) ||
    crop.product_type?.toLowerCase().includes(searchTerm.toLowerCase())
  );

  const getStatusBadge = (status: string) => {
    const statusMap = {
      planted: { label: 'Plantado', variant: 'secondary' as const },
      growing: { label: 'Em Crescimento', variant: 'default' as const },
      ready_harvest: { label: 'Pronto para Colheita', variant: 'outline' as const },
      harvested: { label: 'Colhido', variant: 'destructive' as const },
      commercialized: { label: 'Comercializado', variant: 'default' as const }
    };

    const statusInfo = statusMap[status as keyof typeof statusMap] || { label: status, variant: 'secondary' as const };
    return <Badge variant={statusInfo.variant}>{statusInfo.label}</Badge>;
  };

  if (showForm) {
    return (
      <div className="container mx-auto p-6">
        <div className="flex justify-center">
          <CropForm
            crop={editingCrop}
            members={members}
            onSubmit={handleSubmit}
            onCancel={() => {
              setShowForm(false);
              setEditingCrop(undefined);
            }}
            isLoading={isSubmitting}
          />
        </div>
      </div>
    );
  }

  return (
    <div className="container mx-auto p-6">
      <div className="flex justify-between items-center mb-6">
        <h1 className="text-3xl font-bold">Gestão de Culturas</h1>
        <div className="flex gap-2">
          <ExportButtons
            data={crops}
            exportOptions={{
              title: 'Relatório de Culturas',
              filename: 'culturas',
              columns: [
                { header: 'Espécie', dataKey: 'species_name' },
                { header: 'Membro', dataKey: 'member_name' },
                { header: 'Tipo/Variedade', dataKey: 'product_type' },
                { header: 'Status', dataKey: 'status' },
                { header: 'Quantidade Disponível', dataKey: 'available_quantity' },
                { header: 'Unidade', dataKey: 'quantity_unit' },
                { header: 'Área de Cultivo', dataKey: 'cultivation_area' },
                { header: 'Unidade de Área', dataKey: 'area_unit' },
                { header: 'Data de Plantio', dataKey: 'planting_date' },
                { header: 'Previsão de Colheita', dataKey: 'harvest_forecast_date' }
              ]
            }}
          />
          <Button onClick={() => setShowForm(true)} className="flex items-center gap-2">
            <Plus className="h-4 w-4" />
            Nova Cultura
          </Button>
        </div>
      </div>

      <div className="mb-6">
        <div className="relative">
          <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400 h-4 w-4" />
          <Input
            placeholder="Buscar por espécie, membro ou tipo de produto..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="pl-10"
          />
        </div>
      </div>

      {isLoading ? (
        <div className="text-center py-8">
          <p>Carregando culturas...</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {filteredCrops.map((crop) => (
            <Card key={crop.id} className="hover:shadow-lg transition-shadow">
              <CardHeader className="pb-3">
                <div className="flex justify-between items-start">
                  <CardTitle className="text-lg">{crop.species_name}</CardTitle>
                  <div className="flex gap-2">
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => handleEdit(crop)}
                    >
                      <Edit className="h-4 w-4" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => handleDelete(crop.id)}
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  {getStatusBadge(crop.status)}
                </div>
              </CardHeader>
              <CardContent>
                <div className="space-y-3">
                  <div>
                    <p className="text-sm font-medium text-gray-600">Membro</p>
                    <p className="text-sm">{crop.member_name}</p>
                  </div>
                  
                  {crop.product_type && (
                    <div>
                      <p className="text-sm font-medium text-gray-600">Tipo/Variedade</p>
                      <p className="text-sm">{crop.product_type}</p>
                    </div>
                  )}

                  {crop.available_quantity && crop.available_quantity > 0 && (
                    <div>
                      <p className="text-sm font-medium text-gray-600">Quantidade Disponível</p>
                      <p className="text-sm">{crop.available_quantity} {crop.quantity_unit}</p>
                    </div>
                  )}

                  {crop.cultivation_area && crop.cultivation_area > 0 && (
                    <div>
                      <p className="text-sm font-medium text-gray-600">Área de Cultivo</p>
                      <p className="text-sm">{crop.cultivation_area} {crop.area_unit}</p>
                    </div>
                  )}

                  {crop.harvest_forecast_date && (
                    <div>
                      <p className="text-sm font-medium text-gray-600">Previsão de Colheita</p>
                      <p className="text-sm">{new Date(crop.harvest_forecast_date).toLocaleDateString('pt-BR')}</p>
                    </div>
                  )}

                  {crop.planting_date && (
                    <div>
                      <p className="text-sm font-medium text-gray-600">Data de Plantio</p>
                      <p className="text-sm">{new Date(crop.planting_date).toLocaleDateString('pt-BR')}</p>
                    </div>
                  )}

                  {crop.notes && (
                    <div>
                      <p className="text-sm font-medium text-gray-600">Observações</p>
                      <p className="text-sm text-gray-700">{crop.notes}</p>
                    </div>
                  )}
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {!isLoading && filteredCrops.length === 0 && (
        <div className="text-center py-12">
          <p className="text-gray-500 mb-4">
            {searchTerm 
              ? 'Nenhuma cultura encontrada com os filtros aplicados.'
              : 'Nenhuma cultura cadastrada ainda.'
            }
          </p>
          {!searchTerm && (
            <Button onClick={() => setShowForm(true)} className="flex items-center gap-2">
              <Plus className="h-4 w-4" />
              Cadastrar primeira cultura
            </Button>
          )}
        </div>
      )}
    </div>
  );
};

export default Crops;
