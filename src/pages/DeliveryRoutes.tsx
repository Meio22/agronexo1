import React, { useState, useEffect } from 'react';
import { Plus, Edit2, Trash2, MapPin, Truck, Package, FileText, Route, CheckCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { useToast } from '@/hooks/use-toast';
import { supabase } from '@/integrations/supabase/client';
import { useOrganizationQuery } from '@/hooks/useOrganizationId';
import RouteFormModal from '@/components/RouteFormModal';
import RouteProductionsModal from '@/components/RouteProductionsModal';
import DeliveryRouteFilters from '@/components/DeliveryRouteFilters';
import RouteMapOptimizer from '@/components/RouteMapOptimizer';
import { generateRoutePDF } from '@/utils/routePrint';
import { formatDateBR } from '@/utils/dateUtils';

interface DeliveryRoute {
  id: string;
  route_name: string;
  route_date: string;
  driver_id: string | null;
  vehicle_id: string | null;
  driver_name: string | null;
  vehicle_plate: string | null;
  status: 'planned' | 'in_progress' | 'completed' | 'cancelled';
  notes: string | null;
  created_at: string;
  updated_at: string;
}

interface Driver {
  id: string;
  name: string;
}

const DeliveryRoutes = () => {
  const { organizationId, loading: orgLoading } = useOrganizationQuery();
  const [routes, setRoutes] = useState<DeliveryRoute[]>([]);
  const [filteredRoutes, setFilteredRoutes] = useState<DeliveryRoute[]>([]);
  const [drivers, setDrivers] = useState<Driver[]>([]);
  const [loading, setLoading] = useState(true);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingRoute, setEditingRoute] = useState<DeliveryRoute | null>(null);
  const [isProductionsModalOpen, setIsProductionsModalOpen] = useState(false);
  const [selectedRoute, setSelectedRoute] = useState<DeliveryRoute | null>(null);
  const [isMapOptimizerOpen, setIsMapOptimizerOpen] = useState(false);
  const [mapRoute, setMapRoute] = useState<DeliveryRoute | null>(null);
  
  // Filter states
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedStatus, setSelectedStatus] = useState('all');
  const [selectedDriver, setSelectedDriver] = useState('all');
  const [dateFilter, setDateFilter] = useState('all');
  
  const { toast } = useToast();

  const fetchRoutes = async () => {
    if (!organizationId) return;
    try {
      const { data, error } = await supabase
        .from('delivery_routes')
        .select(`
          *,
          drivers!left(name),
          vehicles!left(plate)
        `)
        .eq('organization_id', organizationId)
        .order('created_at', { ascending: false });

      if (error) throw error;

      const formattedRoutes = data?.map(route => ({
        id: route.id,
        route_name: route.route_name,
        route_date: route.route_date,
        driver_id: route.driver_id,
        vehicle_id: route.vehicle_id,
        driver_name: route.drivers?.name || null,
        vehicle_plate: route.vehicles?.plate || null,
        status: route.status as 'planned' | 'in_progress' | 'completed' | 'cancelled',
        notes: route.notes,
        created_at: route.created_at,
        updated_at: route.updated_at,
      })) || [];

      setRoutes(formattedRoutes);
    } catch (error) {
      console.error('Error fetching routes:', error);
      toast({
        title: "Erro",
        description: "Erro ao carregar rotas de coleta.",
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  };

  const fetchDrivers = async () => {
    if (!organizationId) return;
    try {
      const { data, error } = await supabase
        .from('drivers')
        .select('id, name')
        .eq('organization_id', organizationId)
        .order('name');

      if (error) throw error;
      setDrivers(data || []);
    } catch (error) {
      console.error('Error fetching drivers:', error);
    }
  };

  // Filter function
  const applyFilters = () => {
    let filtered = routes;

    // Ocultar rotas canceladas por padrão
    if (selectedStatus === 'all') {
      filtered = filtered.filter(route => route.status !== 'cancelled');
    }

    // Search term filter
    if (searchTerm.trim()) {
      filtered = filtered.filter(route =>
        route.route_name?.toLowerCase().includes(searchTerm.toLowerCase()) ||
        route.driver_name?.toLowerCase().includes(searchTerm.toLowerCase()) ||
        route.vehicle_plate?.toLowerCase().includes(searchTerm.toLowerCase())
      );
    }

    // Status filter
    if (selectedStatus !== 'all') {
      filtered = filtered.filter(route => route.status === selectedStatus);
    }

    // Driver filter
    if (selectedDriver !== 'all') {
      filtered = filtered.filter(route => route.driver_id === selectedDriver);
    }

    // Date filter
    if (dateFilter !== 'all') {
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      
      filtered = filtered.filter(route => {
        const routeDate = new Date(route.route_date);
        routeDate.setHours(0, 0, 0, 0);
        
        switch (dateFilter) {
          case 'today':
            return routeDate.getTime() === today.getTime();
          case 'week':
            const weekFromNow = new Date(today.getTime() + 7 * 24 * 60 * 60 * 1000);
            return routeDate >= today && routeDate <= weekFromNow;
          case 'month':
            const monthFromNow = new Date(today.getTime() + 30 * 24 * 60 * 60 * 1000);
            return routeDate >= today && routeDate <= monthFromNow;
          case 'past':
            return routeDate < today;
          default:
            return true;
        }
      });
    }

    setFilteredRoutes(filtered);
  };

  useEffect(() => {
    if (organizationId) {
      fetchRoutes();
      fetchDrivers();
    }
  }, [organizationId]);

  useEffect(() => {
    applyFilters();
  }, [routes, searchTerm, selectedStatus, selectedDriver, dateFilter]);

  const handleEdit = (route: DeliveryRoute) => {
    setEditingRoute(route);
    setIsModalOpen(true);
  };

  const handleDelete = async (id: string) => {
    if (!confirm('Tem certeza que deseja excluir esta rota? Todas as produções vinculadas serão desvinculadas.')) return;

    try {
      // Desvincular produções vinculadas à rota
      await supabase
        .from('route_productions')
        .delete()
        .eq('route_id', id);

      const { error } = await supabase
        .from('delivery_routes')
        .delete()
        .eq('id', id);

      if (error) throw error;

      toast({
        title: "Sucesso",
        description: "Rota excluída com sucesso.",
      });

      fetchRoutes();
    } catch (error: any) {
      console.error('Error deleting route:', error);
      toast({
        title: "Erro",
        description: error?.message || "Erro ao excluir rota.",
        variant: "destructive",
      });
    }
  };

  const handleModalClose = () => {
    setIsModalOpen(false);
    setEditingRoute(null);
  };

  const handleRouteSaved = () => {
    fetchRoutes();
    handleModalClose();
  };

  const handleManageProductions = (route: DeliveryRoute) => {
    setSelectedRoute(route);
    setIsProductionsModalOpen(true);
  };

  const handleProductionsModalClose = () => {
    setIsProductionsModalOpen(false);
    setSelectedRoute(null);
  };

  const handleOpenMapOptimizer = (route: DeliveryRoute) => {
    setMapRoute(route);
    setIsMapOptimizerOpen(true);
  };

  const handleFinalizeRoute = async (route: DeliveryRoute) => {
    if (!confirm('Finalizar esta rota? Todas as produções pendentes serão validadas e entrarão em estoque automaticamente.')) return;

    try {
      // Buscar route_productions pendentes desta rota
      const { data: routeProductions, error: fetchError } = await supabase
        .from('route_productions')
        .select('id, original_quantity')
        .eq('route_id', route.id)
        .eq('validation_status', 'pending');

      if (fetchError) throw fetchError;

      // Validar todas as produções pendentes
      if (routeProductions && routeProductions.length > 0) {
        for (const rp of routeProductions) {
          const { error: updateError } = await supabase
            .from('route_productions')
            .update({
              validation_status: 'validated',
              validated_quantity: rp.original_quantity
            })
            .eq('id', rp.id);

          if (updateError) throw updateError;
        }
      }

      // Atualizar status da rota para completed
      const { error: routeError } = await supabase
        .from('delivery_routes')
        .update({ status: 'completed' })
        .eq('id', route.id);

      if (routeError) throw routeError;

      toast({
        title: "Sucesso",
        description: `Rota finalizada. ${routeProductions?.length || 0} produção(ões) validada(s) e enviada(s) ao estoque.`,
      });

      fetchRoutes();
    } catch (error) {
      console.error('Error finalizing route:', error);
      toast({
        title: "Erro",
        description: "Erro ao finalizar rota.",
        variant: "destructive",
      });
    }
  };

  const handleGeneratePDF = async (route: DeliveryRoute) => {
    try {
      // Buscar dados completos da rota incluindo produções e membros
      const { data: routeData, error } = await supabase
        .from('delivery_routes')
        .select(`
          *,
          drivers(name, phone, license_number),
          vehicles(plate, model, brand),
          route_productions(
            *,
            member_production!inner(
              *,
              members!inner(
                *,
                communities(name)
              )
            )
          )
        `)
        .eq('id', route.id)
        .single();

      if (error) throw error;

      if (!routeData) {
        toast({
          title: "Erro",
          description: "Rota não encontrada.",
          variant: "destructive",
        });
        return;
      }

      // Formatar dados para o PDF
      const formattedRoute = {
        ...routeData,
        route_productions: routeData.route_productions?.map((rp: any) => ({
          ...rp,
          member_production: {
            ...rp.member_production,
            member: {
              ...rp.member_production.members,
              communities: rp.member_production.members.communities
            }
          }
        })) || []
      };

      generateRoutePDF(formattedRoute);

      toast({
        title: "Sucesso",
        description: "PDF da rota gerado com sucesso.",
      });
    } catch (error) {
      console.error('Error generating PDF:', error);
      toast({
        title: "Erro",
        description: "Erro ao gerar PDF da rota.",
        variant: "destructive",
      });
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary"></div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-3xl font-bold text-gray-900">Rotas de Coleta</h1>
          <p className="text-gray-600">Gerencie as rotas de coleta</p>
        </div>
        <Button onClick={() => setIsModalOpen(true)}>
          <Plus className="h-4 w-4 mr-2" />
          Nova Rota
        </Button>
      </div>

      <DeliveryRouteFilters
        searchTerm={searchTerm}
        onSearchChange={setSearchTerm}
        selectedStatus={selectedStatus}
        onStatusChange={setSelectedStatus}
        selectedDriver={selectedDriver}
        onDriverChange={setSelectedDriver}
        dateFilter={dateFilter}
        onDateFilterChange={setDateFilter}
        drivers={drivers}
        routesCount={filteredRoutes.length}
      />

      <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
        {filteredRoutes.map((route) => (
          <Card key={route.id} className="hover:shadow-md transition-shadow">
            <CardHeader className="pb-3">
              <div className="flex justify-between items-start">
                <div>
                  <CardTitle className="text-lg">{route.route_name}</CardTitle>
                  <Badge 
                    variant={route.status === 'planned' ? 'default' : 'secondary'}
                    className="mt-2"
                  >
                    {route.status === 'planned' ? 'Planejada' : 
                     route.status === 'in_progress' ? 'Em Andamento' :
                     route.status === 'completed' ? 'Concluída' : 'Cancelada'}
                  </Badge>
                </div>
                <div className="flex space-x-1">
                  {(route.status === 'planned' || route.status === 'in_progress') && (
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={() => handleFinalizeRoute(route)}
                      title="Finalizar Rota e Enviar ao Estoque"
                      className="text-green-600 hover:text-green-700"
                    >
                      <CheckCircle className="h-4 w-4" />
                    </Button>
                  )}
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={() => handleOpenMapOptimizer(route)}
                    title="Otimizar Rota no Mapa"
                  >
                    <Route className="h-4 w-4" />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={() => handleGeneratePDF(route)}
                    title="Gerar PDF da Rota"
                  >
                    <FileText className="h-4 w-4" />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={() => handleManageProductions(route)}
                    title="Gerenciar Produções"
                  >
                    <Package className="h-4 w-4" />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={() => handleEdit(route)}
                  >
                    <Edit2 className="h-4 w-4" />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={() => handleDelete(route.id)}
                    title="Excluir Rota"
                    className="text-destructive hover:text-destructive hover:bg-destructive/10"
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              </div>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="text-sm text-gray-600">
                <span>Data: {formatDateBR(route.route_date)}</span>
              </div>

              {route.driver_name && (
                <div className="flex items-center text-sm text-gray-600">
                  <Truck className="h-4 w-4 mr-2" />
                  <span>Motorista: {route.driver_name}</span>
                </div>
              )}

              {route.vehicle_plate && (
                <div className="text-sm text-gray-600">
                  <span>Veículo: {route.vehicle_plate}</span>
                </div>
              )}

              {route.notes && (
                <p className="text-sm text-gray-600">{route.notes}</p>
              )}
            </CardContent>
          </Card>
        ))}
      </div>

      {filteredRoutes.length === 0 && routes.length > 0 && (
        <div className="text-center py-12">
          <MapPin className="h-12 w-12 text-gray-400 mx-auto mb-4" />
          <h3 className="text-lg font-medium text-gray-900 mb-2">
            Nenhuma rota encontrada
          </h3>
          <p className="text-gray-600 mb-4">
            Ajuste os filtros para encontrar as rotas desejadas.
          </p>
        </div>
      )}

      {routes.length === 0 && (
        <div className="text-center py-12">
          <MapPin className="h-12 w-12 text-gray-400 mx-auto mb-4" />
          <h3 className="text-lg font-medium text-gray-900 mb-2">
            Nenhuma rota encontrada
          </h3>
          <p className="text-gray-600 mb-4">
            Comece criando sua primeira rota de coleta.
          </p>
          <Button onClick={() => setIsModalOpen(true)}>
            <Plus className="h-4 w-4 mr-2" />
            Criar Primeira Rota
          </Button>
        </div>
      )}

      <RouteFormModal
        isOpen={isModalOpen}
        onClose={handleModalClose}
        onSuccess={handleRouteSaved}
        route={editingRoute}
      />

      {selectedRoute && (
        <RouteProductionsModal
          isOpen={isProductionsModalOpen}
          onClose={handleProductionsModalClose}
          routeId={selectedRoute.id}
          routeName={selectedRoute.route_name}
        />
      )}

      {mapRoute && (
        <RouteMapOptimizer
          isOpen={isMapOptimizerOpen}
          onClose={() => { setIsMapOptimizerOpen(false); setMapRoute(null); }}
          routeId={mapRoute.id}
          routeName={mapRoute.route_name}
        />
      )}
    </div>
  );
};

export default DeliveryRoutes;
