import React, { useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Send, Plus, Search, MapPin, Edit, Trash2, Package, Route } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { Label } from '@/components/ui/label';
import { useDeliveryRoutesOut } from '@/hooks/useDeliveryRoutesOut';
import { DeliveryRouteOutModal } from '@/components/DeliveryRouteOutModal';
import { RouteStockItemsModal } from '@/components/RouteStockItemsModal';
import DeliveryRouteMapOptimizer from '@/components/DeliveryRouteMapOptimizer';
import { formatDateBR } from '@/utils/dateUtils';

const DeliveryRoutesOut = () => {
  const { 
    routes, 
    loading, 
    addRoute, 
    updateRoute, 
    deleteRoute, 
    addItemToRoute, 
    removeItemFromRoute 
  } = useDeliveryRoutesOut();
  
  const [showModal, setShowModal] = useState(false);
  const [showItemsModal, setShowItemsModal] = useState(false);
  const [showMapOptimizer, setShowMapOptimizer] = useState(false);
  const [selectedRoute, setSelectedRoute] = useState(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [showCompleted, setShowCompleted] = useState(false);

  const visibleRoutes = showCompleted
    ? routes
    : routes.filter(r => r.status !== 'completed' && r.status !== 'cancelled');
  const filteredRoutes = visibleRoutes.filter(route =>
    route.route_code?.toLowerCase().includes(searchTerm.toLowerCase()) ||
    route.drivers?.name?.toLowerCase().includes(searchTerm.toLowerCase())
  );

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'planned':
        return <Badge variant="outline">Planejada</Badge>;
      case 'in_progress':
        return <Badge variant="default">Em Andamento</Badge>;
      case 'completed':
        return <Badge variant="secondary">Concluída</Badge>;
      case 'cancelled':
        return <Badge variant="destructive">Cancelada</Badge>;
      default:
        return <Badge variant="outline">{status}</Badge>;
    }
  };

  const handleEdit = (route) => {
    setSelectedRoute(route);
    setShowModal(true);
  };

  const handleManageItems = (route) => {
    setSelectedRoute(route);
    setShowItemsModal(true);
  };

  const totalRoutes = routes.length;
  const activeRoutes = routes.filter(r => r.status === 'in_progress').length;
  const completedRoutes = routes.filter(r => r.status === 'completed').length;
  const uniqueDeliveryPoints = new Set(routes.flatMap(r => r.delivery_points)).size;

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-3xl font-bold">Rotas de Entrega</h1>
          <p className="text-muted-foreground">
            Gerencie rotas para entrega de produtos aos pontos de destino
          </p>
        </div>
        <Button onClick={() => { setSelectedRoute(null); setShowModal(true); }}>
          <Plus className="h-4 w-4 mr-2" />
          Nova Rota de Entrega
        </Button>
      </div>

      <div className="flex gap-4">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-muted-foreground h-4 w-4" />
          <Input 
            placeholder="Buscar rotas de entrega..." 
            className="pl-10" 
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
          />
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-4">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Total de Rotas</CardTitle>
            <Send className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{totalRoutes}</div>
            <p className="text-xs text-muted-foreground">rotas cadastradas</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Ativas</CardTitle>
            <Send className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{activeRoutes}</div>
            <p className="text-xs text-muted-foreground">em andamento</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Concluídas</CardTitle>
            <Send className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{completedRoutes}</div>
            <p className="text-xs text-muted-foreground">finalizadas</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Pontos Atendidos</CardTitle>
            <MapPin className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{uniqueDeliveryPoints}</div>
            <p className="text-xs text-muted-foreground">pontos de entrega</p>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between gap-4 flex-wrap">
          <CardTitle>Rotas de Entrega</CardTitle>
          <div className="flex items-center gap-2">
            <Switch
              id="show-completed-out"
              checked={showCompleted}
              onCheckedChange={setShowCompleted}
            />
            <Label htmlFor="show-completed-out" className="text-sm cursor-pointer">
              Mostrar concluídas/canceladas
            </Label>
          </div>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Código</TableHead>
                <TableHead>Data</TableHead>
                <TableHead>Motorista</TableHead>
                <TableHead>Veículo</TableHead>
                <TableHead>Pontos</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Ações</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                <TableRow>
                  <TableCell colSpan={7} className="text-center text-muted-foreground py-8">
                    Carregando...
                  </TableCell>
                </TableRow>
              ) : filteredRoutes.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={7} className="text-center text-muted-foreground py-8">
                    {searchTerm ? 'Nenhuma rota encontrada' : 'Nenhuma rota de entrega cadastrada'}
                  </TableCell>
                </TableRow>
              ) : (
                filteredRoutes.map((route) => (
                  <TableRow key={route.id}>
                    <TableCell className="font-medium">{route.route_code}</TableCell>
                    <TableCell>
                      {formatDateBR(route.route_date)}
                    </TableCell>
                    <TableCell>{route.drivers?.name || 'Não atribuído'}</TableCell>
                    <TableCell>
                      {route.vehicles ? `${route.vehicles.plate} - ${route.vehicles.model}` : 'Não atribuído'}
                    </TableCell>
                    <TableCell>
                      <div className="flex flex-wrap gap-1">
                        {route.delivery_points.slice(0, 2).map((point, index) => (
                          <Badge key={index} variant="outline" className="text-xs">
                            {point}
                          </Badge>
                        ))}
                        {route.delivery_points.length > 2 && (
                          <Badge variant="outline" className="text-xs">
                            +{route.delivery_points.length - 2}
                          </Badge>
                        )}
                      </div>
                    </TableCell>
                    <TableCell>{getStatusBadge(route.status)}</TableCell>
                    <TableCell>
                      <div className="flex space-x-2">
                        <Button
                          variant="outline"
                          size="sm"
                          title="Otimizar Rota"
                          onClick={() => { setSelectedRoute(route); setShowMapOptimizer(true); }}
                        >
                          <Route className="h-4 w-4" />
                        </Button>
                        <Button 
                          variant="outline" 
                          size="sm"
                          onClick={() => handleManageItems(route)}
                        >
                          <Package className="h-4 w-4" />
                        </Button>
                        <Button 
                          variant="outline" 
                          size="sm"
                          onClick={() => handleEdit(route)}
                        >
                          <Edit className="h-4 w-4" />
                        </Button>
                        <Button 
                          variant="outline" 
                          size="sm"
                          onClick={() => deleteRoute(route.id)}
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
      
      <DeliveryRouteOutModal 
        open={showModal}
        onOpenChange={setShowModal}
        onSubmit={selectedRoute ? 
          (data) => updateRoute(selectedRoute.id, data) : 
          addRoute
        }
        route={selectedRoute}
      />
      
      <RouteStockItemsModal
        open={showItemsModal}
        onOpenChange={setShowItemsModal}
        route={selectedRoute}
        onAddItem={addItemToRoute}
        onRemoveItem={removeItemFromRoute}
      />

      {selectedRoute && (
        <DeliveryRouteMapOptimizer
          isOpen={showMapOptimizer}
          onClose={() => setShowMapOptimizer(false)}
          routeId={selectedRoute.id}
          routeCode={selectedRoute.route_code}
        />
      )}
    </div>
  );
};

export default DeliveryRoutesOut;