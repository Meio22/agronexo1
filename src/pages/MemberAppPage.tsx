import React from 'react';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Smartphone, BarChart3, LayoutGrid, Settings as SettingsIcon } from 'lucide-react';
import MemberAppMonitoring from '@/pages/MemberAppMonitoring';
import AppFuncoesTab from '@/components/settings/AppFuncoesTab';
import AppCooperadoSettingsTab from '@/components/settings/AppCooperadoSettingsTab';

const MemberAppPage = () => {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold flex items-center gap-2">
          <Smartphone className="h-6 w-6" /> App do Cooperado
        </h1>
        <p className="text-sm text-muted-foreground">
          Acompanhe a adoção do aplicativo e personalize a experiência dos cooperados.
        </p>
      </div>

      <Tabs defaultValue="monitoramento" className="w-full space-y-4">
        <TabsList>
          <TabsTrigger value="monitoramento" className="flex items-center gap-1.5">
            <BarChart3 className="h-4 w-4" /> Monitoramento
          </TabsTrigger>
          <TabsTrigger value="configuracoes" className="flex items-center gap-1.5">
            <SettingsIcon className="h-4 w-4" /> Configurações do App
          </TabsTrigger>
          <TabsTrigger value="funcoes" className="flex items-center gap-1.5">
            <LayoutGrid className="h-4 w-4" /> Funções
          </TabsTrigger>
        </TabsList>

        <TabsContent value="funcoes">
          <AppFuncoesTab />
        </TabsContent>

        <TabsContent value="monitoramento">
          <MemberAppMonitoring />
        </TabsContent>

        <TabsContent value="configuracoes">
          <AppCooperadoSettingsTab />
        </TabsContent>
      </Tabs>
    </div>
  );
};

export default MemberAppPage;
