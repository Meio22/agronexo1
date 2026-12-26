import React, { useState, useEffect } from 'react';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Switch } from '@/components/ui/switch';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Send, Bot, BotOff } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { useOrganizationId } from '@/hooks/useOrganizationId';
import { useToast } from '@/hooks/use-toast';

interface ConversaDetalhesProps {
  conversaId: string;
  contato: { nome: string | null; telefone: string };
  botEnabled: boolean;
  onBotEnabledChange: (enabled: boolean) => void;
}

interface Mensagem {
  id: string;
  content: string;
  direction: string;
  created_at: string;
}

const ConversaDetalhes = ({ conversaId, contato, botEnabled, onBotEnabledChange }: ConversaDetalhesProps) => {
  const [mensagens, setMensagens] = useState<Mensagem[]>([]);
  const [novaMsg, setNovaMsg] = useState('');
  const [sending, setSending] = useState(false);
  const [togglingBot, setTogglingBot] = useState(false);
  const organizationId = useOrganizationId();
  const { toast } = useToast();

  const handleToggleBot = async (next: boolean) => {
    setTogglingBot(true);
    const { data, error } = await supabase
      .from('conversas_whatsapp')
      .update({ bot_enabled: next })
      .eq('id', conversaId)
      .select('id, bot_enabled');
    setTogglingBot(false);
    if (error || !data || data.length === 0) {
      toast({ title: 'Erro', description: 'Não foi possível alterar a automação.', variant: 'destructive' });
      return;
    }
    onBotEnabledChange(next);
    toast({
      title: next ? 'Automação ativada' : 'Automação desativada',
      description: next
        ? 'A IA voltará a responder esta conversa.'
        : 'A IA não responderá mais esta conversa automaticamente.',
    });
  };

  useEffect(() => {
    if (!organizationId) return;
    // Load messages from whatsapp_messages matching this phone
    const loadMessages = async () => {
      const { data } = await supabase
        .from('whatsapp_messages')
        .select('id, content, direction, created_at')
        .eq('organization_id', organizationId)
        .eq('phone', contato.telefone)
        .order('created_at', { ascending: true })
        .limit(100);
      if (data) setMensagens(data);
    };
    loadMessages();
  }, [conversaId, organizationId, contato.telefone]);

  const handleSend = async () => {
    if (!novaMsg.trim() || !organizationId) return;
    setSending(true);
    try {
      const { error } = await supabase.functions.invoke('whatsapp-send-text', {
        body: {
          organization_id: organizationId,
          phone: contato.telefone,
          message: novaMsg,
          instance_type: 'comercial',
        },
      });
      if (error) throw error;
      setMensagens((prev) => [
        ...prev,
        { id: crypto.randomUUID(), content: novaMsg, direction: 'outgoing', created_at: new Date().toISOString() },
      ]);
      setNovaMsg('');
    } catch {
      toast({ title: 'Erro', description: 'Falha ao enviar mensagem', variant: 'destructive' });
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="flex flex-col h-full">
      <div className="border-b p-3 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2 font-medium min-w-0">
          <span className="truncate">{contato.nome || contato.telefone}</span>
          {!botEnabled && (
            <Badge variant="secondary" className="gap-1">
              <BotOff className="h-3 w-3" /> IA desativada
            </Badge>
          )}
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {botEnabled ? <Bot className="h-4 w-4 text-primary" /> : <BotOff className="h-4 w-4 text-muted-foreground" />}
          <Label htmlFor="bot-toggle" className="text-xs text-muted-foreground cursor-pointer">
            Automação IA
          </Label>
          <Switch
            id="bot-toggle"
            checked={botEnabled}
            disabled={togglingBot}
            onCheckedChange={handleToggleBot}
          />
        </div>
      </div>
      <ScrollArea className="flex-1 p-4">
        <div className="space-y-3">
          {mensagens.map((m) => (
            <div
              key={m.id}
              className={`flex ${m.direction === 'outgoing' ? 'justify-end' : 'justify-start'}`}
            >
              <div
                className={`max-w-[70%] rounded-lg px-3 py-2 text-sm ${
                  m.direction === 'outgoing'
                    ? 'bg-primary text-primary-foreground'
                    : 'bg-muted'
                }`}
              >
                {m.content}
              </div>
            </div>
          ))}
          {mensagens.length === 0 && (
            <p className="text-center text-muted-foreground text-sm">Nenhuma mensagem</p>
          )}
        </div>
      </ScrollArea>
      <div className="border-t p-3 flex gap-2">
        <Input
          placeholder="Digite uma mensagem..."
          value={novaMsg}
          onChange={(e) => setNovaMsg(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && handleSend()}
        />
        <Button onClick={handleSend} disabled={sending || !novaMsg.trim()} size="icon">
          <Send className="h-4 w-4" />
        </Button>
      </div>
    </div>
  );
};

export default ConversaDetalhes;
