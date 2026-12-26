import { useOrganizationId } from '@/hooks/useOrganizationId';
import AgentConfig from '@/components/whatsapp/AgentConfig';

const AgenteComercialTab = () => {
  const organizationId = useOrganizationId();

  return (
    <div className="space-y-6">
      <AgentConfig organizationId={organizationId} agentType="comercial" />
    </div>
  );
};

export default AgenteComercialTab;
