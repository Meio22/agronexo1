import React, { useState, useEffect } from 'react';
import { Card } from '@/components/ui/card';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { ShoppingCart, Headphones } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { useOrganizationId } from '@/hooks/useOrganizationId';
import ConversasList from './ConversasList';
import ConversaDetalhes from './ConversaDetalhes';

interface Conversa {
  id: string;
  contato_telefone: string;
  contato_nome: string | null;
  contato_foto_url: string | null;
  ultima_mensagem: string | null;
  ultima_mensagem_at: string | null;
  nao_lidas: number;
  status: string;
  instance_type: string;
  bot_enabled: boolean;
}

const InboxWhatsApp = () => {
  const [conversas, setConversas] = useState<Conversa[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<string>('comercial');
  const organizationId = useOrganizationId();

  useEffect(() => {
    if (!organizationId) return;
    const load = async () => {
      setLoading(true);
      setSelectedId(null);
      const { data } = await supabase
        .from('conversas_whatsapp')
        .select('*')
        .eq('organization_id', organizationId)
        .eq('instance_type', activeTab)
        .order('ultima_mensagem_at', { ascending: false });
      if (data) setConversas(data as Conversa[]);
      setLoading(false);
    };
    load();
  }, [organizationId, activeTab]);

  const selected = conversas.find((c) => c.id === selectedId);

  return (
    <div className="space-y-4">
      <Tabs value={activeTab} onValueChange={setActiveTab}>
        <TabsList>
          <TabsTrigger value="comercial" className="gap-2">
            <ShoppingCart className="h-4 w-4" />
            Vendas
          </TabsTrigger>
          <TabsTrigger value="cooperativa" className="gap-2">
            <Headphones className="h-4 w-4" />
            Atendimento
          </TabsTrigger>
        </TabsList>
      </Tabs>

      <Card className="h-[600px] flex overflow-hidden">
        <div className="w-80 border-r flex flex-col">
          <div className="p-3 border-b font-medium text-sm">
            {activeTab === 'comercial' ? 'Conversas de Vendas' : 'Conversas de Atendimento'}
          </div>
          <div className="flex-1">
            <ConversasList
              conversas={conversas}
              selectedId={selectedId}
              onSelect={setSelectedId}
              loading={loading}
            />
          </div>
        </div>
        <div className="flex-1">
          {selected ? (
            <ConversaDetalhes
              conversaId={selected.id}
              contato={{ nome: selected.contato_nome, telefone: selected.contato_telefone }}
              botEnabled={selected.bot_enabled !== false}
              onBotEnabledChange={(enabled) =>
                setConversas((prev) =>
                  prev.map((c) => (c.id === selected.id ? { ...c, bot_enabled: enabled } : c))
                )
              }
            />
          ) : (
            <div className="flex items-center justify-center h-full text-muted-foreground">
              Selecione uma conversa
            </div>
          )}
        </div>
      </Card>
    </div>
  );
};

export default InboxWhatsApp;
