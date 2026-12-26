import React, { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { MessageSquare, Send, Loader2 } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { useOrganizationId } from '@/hooks/useOrganizationId';
import { useToast } from '@/hooks/use-toast';
import { useEffect } from 'react';

interface SendLeadMessageButtonProps {
  lead: {
    id: string;
    nome: string;
    whatsapp?: string | null;
    telefone?: string | null;
    empresa_contato?: string | null;
    cidade?: string | null;
  };
  defaultMessage?: string | null;
  label?: string;
}

const SendLeadMessageButton = ({ lead, defaultMessage, label }: SendLeadMessageButtonProps) => {
  const organizationId = useOrganizationId();
  const { toast } = useToast();
  const [open, setOpen] = useState(false);
  const [textos, setTextos] = useState<any[]>([]);
  const [selectedTexto, setSelectedTexto] = useState<string>('custom');
  const [message, setMessage] = useState('');
  const [sending, setSending] = useState(false);

  useEffect(() => {
    if (!open || !organizationId) return;
    if (defaultMessage) setMessage(defaultMessage);
    supabase
      .from('textos_prospeccao')
      .select('*')
      .eq('organization_id', organizationId)
      .eq('ativo', true)
      .then(({ data }) => {
        if (data) setTextos(data);
      });
  }, [open, organizationId]);

  const applyTemplate = (textoId: string) => {
    setSelectedTexto(textoId);
    if (textoId === 'custom') { setMessage(''); return; }
    const t = textos.find(x => x.id === textoId);
    if (!t) return;
    let msg = t.texto;
    msg = msg.replace(/\{\{empresa\}\}/g, lead.empresa_contato || lead.nome);
    msg = msg.replace(/\{\{nome\}\}/g, lead.nome);
    msg = msg.replace(/\{\{cidade\}\}/g, lead.cidade || '');
    setMessage(msg);
  };

  const handleSend = async () => {
    const phone = lead.whatsapp || lead.telefone;
    if (!phone || !message.trim() || !organizationId) return;
    setSending(true);
    try {
      const { data, error } = await supabase.functions.invoke('whatsapp-send-text', {
        body: {
          organization_id: organizationId,
          number: phone,
          text: message,
          instance_type: 'comercial',
        },
      });
      if (error) throw error;
      if (data?.success) {
        // Log the sent message
        await supabase.from('lead_mensagens_enviadas').insert({
          organization_id: organizationId,
          lead_id: lead.id,
          texto_id: selectedTexto !== 'custom' ? selectedTexto : null,
          mensagem_texto: message,
        });
        // Update lead status if it's 'novo'
        await supabase.from('crm_leads').update({ status: 'contato' }).eq('id', lead.id).eq('status', 'novo');
        await supabase.from('lead_interacoes').insert({ organization_id: organizationId, lead_id: lead.id, tipo: 'whatsapp', descricao: message.slice(0, 500) });
        toast({ title: 'Mensagem enviada!' });
        setOpen(false);
      } else {
        toast({ title: 'Erro', description: data?.error || 'Falha no envio', variant: 'destructive' });
      }
    } catch (err: any) {
      toast({ title: 'Erro', description: err.message, variant: 'destructive' });
    }
    setSending(false);
  };

  return (
    <>
      {label ? (
        <Button variant="outline" size="sm" className="h-7 gap-1 text-xs" onClick={() => setOpen(true)}>
          <MessageSquare className="h-3 w-3" />{label}
        </Button>
      ) : (
        <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => setOpen(true)} title="Enviar mensagem">
          <MessageSquare className="h-4 w-4" />
        </Button>
      )}

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Enviar Mensagem para {lead.nome}</DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <div>
              <Label>Telefone</Label>
              <p className="text-sm text-muted-foreground">{lead.whatsapp || lead.telefone}</p>
            </div>
            {textos.length > 0 && (
              <div>
                <Label>Template</Label>
                <Select value={selectedTexto} onValueChange={applyTemplate}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="custom">Mensagem personalizada</SelectItem>
                    {textos.map(t => (
                      <SelectItem key={t.id} value={t.id}>{t.titulo}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}
            <div>
              <Label>Mensagem</Label>
              <Textarea value={message} onChange={e => setMessage(e.target.value)} rows={5} placeholder="Digite a mensagem..." />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>Cancelar</Button>
            <Button onClick={handleSend} disabled={sending || !message.trim()} className="gap-1">
              {sending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
              Enviar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
};

export default SendLeadMessageButton;
