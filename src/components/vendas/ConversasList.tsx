import React from 'react';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Badge } from '@/components/ui/badge';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { BotOff } from 'lucide-react';
import { formatDistanceToNow } from 'date-fns';
import { ptBR } from 'date-fns/locale';

interface Conversa {
  id: string;
  contato_telefone: string;
  contato_nome: string | null;
  contato_foto_url: string | null;
  ultima_mensagem: string | null;
  ultima_mensagem_at: string | null;
  nao_lidas: number;
  status: string;
  bot_enabled?: boolean;
}

interface ConversasListProps {
  conversas: Conversa[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  loading: boolean;
}

const ConversasList = ({ conversas, selectedId, onSelect, loading }: ConversasListProps) => {
  if (loading) {
    return (
      <div className="flex items-center justify-center h-full">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary" />
      </div>
    );
  }

  if (conversas.length === 0) {
    return (
      <div className="flex items-center justify-center h-full text-muted-foreground text-sm">
        Nenhuma conversa ainda
      </div>
    );
  }

  return (
    <ScrollArea className="h-full">
      <div className="space-y-1 p-2">
        {conversas.map((c) => (
          <button
            key={c.id}
            onClick={() => onSelect(c.id)}
            className={`w-full flex items-center gap-3 p-3 rounded-lg text-left transition-colors hover:bg-accent ${
              selectedId === c.id ? 'bg-accent' : ''
            }`}
          >
            <Avatar className="h-10 w-10">
              <AvatarImage src={c.contato_foto_url || undefined} />
              <AvatarFallback>{(c.contato_nome || c.contato_telefone).slice(0, 2).toUpperCase()}</AvatarFallback>
            </Avatar>
            <div className="flex-1 min-w-0">
              <div className="flex items-center justify-between gap-2">
                <span className="font-medium text-sm truncate flex items-center gap-1">
                  {c.contato_nome || c.contato_telefone}
                  {c.bot_enabled === false && (
                    <BotOff className="h-3.5 w-3.5 text-muted-foreground shrink-0" aria-label="IA desativada" />
                  )}
                </span>
                {c.ultima_mensagem_at && (
                  <span className="text-xs text-muted-foreground shrink-0">

                    {formatDistanceToNow(new Date(c.ultima_mensagem_at), { addSuffix: true, locale: ptBR })}
                  </span>
                )}
              </div>
              <div className="flex items-center justify-between">
                <span className="text-xs text-muted-foreground truncate">{c.ultima_mensagem || 'Sem mensagens'}</span>
                {c.nao_lidas > 0 && (
                  <Badge variant="default" className="ml-2 h-5 min-w-[20px] flex items-center justify-center text-xs">
                    {c.nao_lidas}
                  </Badge>
                )}
              </div>
            </div>
          </button>
        ))}
      </div>
    </ScrollArea>
  );
};

export default ConversasList;
