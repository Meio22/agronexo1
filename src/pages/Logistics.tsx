import React from 'react';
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
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold">Estoque e Logística</h1>
        <p className="text-muted-foreground">
          Gerencie estoque, pontos de entrega, rotas, motoristas e veículos
        </p>
      </div>

      <Tabs defaultValue="stock" className="w-full">
        <TabsList className="flex flex-wrap h-auto gap-1">
          <TabsTrigger value="stock" className="flex items-center gap-2">
            <Package className="h-4 w-4" />
            Estoque
          </TabsTrigger>
          <TabsTrigger value="distribution-centers" className="flex items-center gap-2">
            <Building2 className="h-4 w-4" />
            Centros de Distribuição
          </TabsTrigger>
          <TabsTrigger value="delivery-points" className="flex items-center gap-2">
            <MapPin className="h-4 w-4" />
            Pontos de Entrega
          </TabsTrigger>
          <TabsTrigger value="collection-routes" className="flex items-center gap-2">
            <Truck className="h-4 w-4" />
            Rotas de Coleta
          </TabsTrigger>
          <TabsTrigger value="drivers" className="flex items-center gap-2">
            <User className="h-4 w-4" />
            Motoristas
          </TabsTrigger>
          <TabsTrigger value="vehicles" className="flex items-center gap-2">
            <Car className="h-4 w-4" />
            Veículos
          </TabsTrigger>
          <TabsTrigger value="delivery-routes" className="flex items-center gap-2">
            <Send className="h-4 w-4" />
            Rotas de Entrega
          </TabsTrigger>
          <TabsTrigger value="client-requests" className="flex items-center gap-2">
            <ClipboardList className="h-4 w-4" />
            Pedidos de Clientes
          </TabsTrigger>
        </TabsList>


        <TabsContent value="stock">
          <Stock />
        </TabsContent>
        <TabsContent value="distribution-centers">
          <DistributionCenters />
        </TabsContent>
        <TabsContent value="delivery-points">
          <DeliveryPoints />
        </TabsContent>
        <TabsContent value="collection-routes">
          <DeliveryRoutes />
        </TabsContent>
        <TabsContent value="drivers">
          <Drivers />
        </TabsContent>
        <TabsContent value="vehicles">
          <Vehicles />
        </TabsContent>
        <TabsContent value="delivery-routes">
          <DeliveryRoutesOut />
        </TabsContent>
        <TabsContent value="client-requests">
          <ClientRequestsTab />
        </TabsContent>
      </Tabs>

    </div>
  );
};

export default Logistics;
