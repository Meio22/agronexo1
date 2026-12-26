import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { MessageSquare, Bot, Zap } from 'lucide-react';
import { useOrganization } from '@/contexts/OrganizationContext';
import InstanceConfig from '@/components/whatsapp/InstanceConfig';
import AgentConfig from '@/components/whatsapp/AgentConfig';
import AgenteComercialTab from '@/components/vendas/AgenteComercialTab';

const AutomacaoPanel = () => {
  const { currentOrganization } = useOrganization();
  const orgId = currentOrganization?.id ?? null;

  return (
    <div className="space-y-6">
      <p className="text-muted-foreground">Gerencie suas instâncias WhatsApp e configure automações com IA</p>

      <Tabs defaultValue="instance" className="space-y-4">
        <TabsList>
          <TabsTrigger value="instance" className="flex items-center gap-2">
            <MessageSquare className="h-4 w-4" />
            Instâncias
          </TabsTrigger>
          <TabsTrigger value="assistant" className="flex items-center gap-2">
            <Bot className="h-4 w-4" />
            Assistente IA
          </TabsTrigger>
          <TabsTrigger value="commercial" className="flex items-center gap-2">
            <Zap className="h-4 w-4" />
            Agente Comercial
          </TabsTrigger>
        </TabsList>

        <TabsContent value="instance" className="space-y-6">
          <InstanceConfig organizationId={orgId} instanceType="cooperativa" />
          <InstanceConfig organizationId={orgId} instanceType="comercial" />
        </TabsContent>

        <TabsContent value="assistant">
          <AgentConfig organizationId={orgId} />
        </TabsContent>

        <TabsContent value="commercial">
          <AgenteComercialTab />
        </TabsContent>
      </Tabs>
    </div>
  );
};

export default AutomacaoPanel;
