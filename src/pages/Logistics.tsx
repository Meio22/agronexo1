import React from 'react';
import { useUserProfile } from '@/hooks/useUserProfile';
import { usePageAccess } from '@/hooks/usePageAccess';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { MapPin, Truck, User, Car, Send, Package, Building2, ClipboardList } from 'lucide-react';
import DeliveryPoints from './DeliveryPoints';
import DeliveryRoutes from './DeliveryRoutes';
import Drivers from './Drivers';
import Vehicles from './Vehicles';
import DeliveryRoutesOut from './DeliveryRoutesOut';
import Stock from './Stock';
import DistributionCenters from './DistributionCenters';
import ClientRequestsTab from '@/components/logistics/ClientRequestsTab';


const Logistics = () => {
  const { profile, loading } = useUserProfile();
  const { canAccess, loading: accessLoading } = usePageAccess(profile);

  // A aba inicial depende das permissões; espera elas chegarem
  if (loading || accessLoading) return null;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold">Estoque e Logística</h1>
        <p className="text-muted-foreground">
          Gerencie estoque, pontos de entrega, rotas, motoristas e veículos
        </p>
      </div>

      <Tabs defaultValue={canAccess('/stock') ? 'stock' : 'distribution-centers'} className="w-full">
        <TabsList className="flex flex-wrap h-auto gap-1">
          {canAccess('/stock') && (<TabsTrigger value="stock" className="flex items-center gap-2">
            <Package className="h-4 w-4" />
            Estoque
          </TabsTrigger>)}
          <TabsTrigger value="distribution-centers" className="flex items-center gap-2">
            <Building2 className="h-4 w-4" />
            Centros de Distribuição
          </TabsTrigger>
          {canAccess('/delivery-points') && (<TabsTrigger value="delivery-points" className="flex items-center gap-2">
            <MapPin className="h-4 w-4" />
            Pontos de Entrega
          </TabsTrigger>)}
          {canAccess('/delivery-routes') && (<TabsTrigger value="collection-routes" className="flex items-center gap-2">
            <Truck className="h-4 w-4" />
            Rotas de Coleta
          </TabsTrigger>)}
          {canAccess('/drivers') && (<TabsTrigger value="drivers" className="flex items-center gap-2">
            <User className="h-4 w-4" />
            Motoristas
          </TabsTrigger>)}
          {canAccess('/vehicles') && (<TabsTrigger value="vehicles" className="flex items-center gap-2">
            <Car className="h-4 w-4" />
            Veículos
          </TabsTrigger>)}
          {canAccess('/delivery-routes-out') && (<TabsTrigger value="delivery-routes" className="flex items-center gap-2">
            <Send className="h-4 w-4" />
            Rotas de Entrega
          </TabsTrigger>)}
          <TabsTrigger value="client-requests" className="flex items-center gap-2">
            <ClipboardList className="h-4 w-4" />
            Pedidos de Clientes
          </TabsTrigger>
        </TabsList>


        {canAccess('/stock') && (<TabsContent value="stock">
          <Stock />
        </TabsContent>)}
        <TabsContent value="distribution-centers">
          <DistributionCenters />
        </TabsContent>
        {canAccess('/delivery-points') && (<TabsContent value="delivery-points">
          <DeliveryPoints />
        </TabsContent>)}
        {canAccess('/delivery-routes') && (<TabsContent value="collection-routes">
          <DeliveryRoutes />
        </TabsContent>)}
        {canAccess('/drivers') && (<TabsContent value="drivers">
          <Drivers />
        </TabsContent>)}
        {canAccess('/vehicles') && (<TabsContent value="vehicles">
          <Vehicles />
        </TabsContent>)}
        {canAccess('/delivery-routes-out') && (<TabsContent value="delivery-routes">
          <DeliveryRoutesOut />
        </TabsContent>)}
        <TabsContent value="client-requests">
          <ClientRequestsTab />
        </TabsContent>
      </Tabs>

    </div>
  );
};

export default Logistics;
