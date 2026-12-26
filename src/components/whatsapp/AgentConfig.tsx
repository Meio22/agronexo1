import { useState, useEffect } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Switch } from '@/components/ui/switch';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Bot, Save } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { useToast } from '@/hooks/use-toast';

interface AgentConfigProps {
  organizationId: string | null;
  agentType?: 'cooperativa' | 'comercial';
}

const DEFAULT_PROMPT = `Você é o assistente virtual da cooperativa Cooafeto.

FUNÇÕES:
1. registrar_producao - Registrar produção de beneficiários
2. orientar_caf - Orientar sobre como tirar a CAF
3. info_pnae_paa - Informações sobre PNAE e PAA

FLUXO PARA REGISTRAR PRODUÇÃO:
1. Identifique o membro pelo número do WhatsApp automaticamente
2. Se não encontrar, peça o CPF para identificação
3. Pergunte: tipo do produto, quantidade (em kg), data da produção (formato YYYY-MM-DD)
4. Opcionalmente pergunte: disponível até quando? (formato YYYY-MM-DD)
5. A data limite de aceite é calculada automaticamente (15 dias antes da produção)
6. Confirme todos os dados com o membro antes de registrar

REGRAS:
- Sempre cumprimente pelo nome quando identificar o membro
- Seja claro e use linguagem simples e acessível
- Use emojis com moderação 🌱
- Não peça informações que já tem (ex: telefone)
- Sempre confirme os dados antes de chamar a função de registro`;

const AgentConfig = ({ organizationId, agentType = 'cooperativa' }: AgentConfigProps) => {
  const { toast } = useToast();
  const [loading, setLoading] = useState(false);
  const [agentId, setAgentId] = useState<string | null>(null);
  const [name, setName] = useState('Assistente Cooafeto');
  const [systemPrompt, setSystemPrompt] = useState(DEFAULT_PROMPT);
  const [model, setModel] = useState('google/gemini-3-flash-preview');
  const [isActive, setIsActive] = useState(false);
  const [temperature, setTemperature] = useState(0.7);

  useEffect(() => {
    if (!organizationId) return;
    loadAgent();
  }, [organizationId]);

  const loadAgent = async () => {
    if (!organizationId) return;
    const { data } = await (supabase
      .from('chatbot_agents')
      .select('*')
      .eq('organization_id', organizationId) as any)
      .eq('agent_type', agentType)
      .maybeSingle();

    if (data) {
      setAgentId(data.id);
      setName(data.name || 'Assistente Cooafeto');
      setSystemPrompt(data.system_prompt);
      setModel(data.model || 'google/gemini-3-flash-preview');
      setIsActive(data.is_active || false);
      setTemperature(Number(data.temperature) || 0.7);
    }
  };

  const handleSave = async () => {
    if (!organizationId) return;
    setLoading(true);
    try {
      const payload: any = {
        organization_id: organizationId,
        name,
        system_prompt: systemPrompt,
        model,
        is_active: isActive,
        temperature,
        agent_type: agentType,
      };

      if (agentId) {
        const { error } = await supabase.from('chatbot_agents').update(payload).eq('id', agentId);
        if (error) throw error;
      } else {
        const { data, error } = await supabase.from('chatbot_agents').insert(payload).select('id').single();
        if (error) throw error;
        setAgentId(data.id);
      }

      toast({ title: 'Salvo!', description: 'Configuração do agente atualizada.' });
    } catch (e: any) {
      toast({ title: 'Erro', description: e.message, variant: 'destructive' });
    } finally {
      setLoading(false);
    }
  };

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center justify-between">
          <div>
            <CardTitle className="text-lg flex items-center gap-2">
              <Bot className="h-5 w-5" />
              Agente IA
            </CardTitle>
            <CardDescription>Configure o chatbot que responde automaticamente no WhatsApp</CardDescription>
          </div>
          <div className="flex items-center gap-2">
            <Label htmlFor="agent-active" className="text-sm">Ativo</Label>
            <Switch id="agent-active" checked={isActive} onCheckedChange={setIsActive} />
          </div>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="space-y-2">
            <Label>Nome do Agente</Label>
            <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Ex: Assistente Cooafeto" />
          </div>
          <div className="space-y-2">
            <Label>Modelo IA</Label>
            <Select value={model} onValueChange={setModel}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="google/gemini-3-flash-preview">Gemini 3 Flash (rápido)</SelectItem>
                <SelectItem value="google/gemini-2.5-flash">Gemini 2.5 Flash (equilibrado)</SelectItem>
                <SelectItem value="google/gemini-2.5-pro">Gemini 2.5 Pro (avançado)</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>

        <div className="space-y-2">
          <Label>System Prompt</Label>
          <Textarea
            value={systemPrompt}
            onChange={(e) => setSystemPrompt(e.target.value)}
            rows={12}
            className="font-mono text-sm"
            placeholder="Instruções para o agente..."
          />
          <p className="text-xs text-muted-foreground">
            O agente usará estas instruções para responder mensagens. Ferramentas de registro de produção, orientação CAF e info PNAE/PAA são ativadas automaticamente.
          </p>
        </div>

        <div className="flex justify-end">
          <Button onClick={handleSave} disabled={loading}>
            <Save className="h-4 w-4 mr-2" />
            Salvar Configuração
          </Button>
        </div>
      </CardContent>
    </Card>
  );
};

export default AgentConfig;
