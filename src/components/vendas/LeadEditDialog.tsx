import React, { useState } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { supabase } from '@/integrations/supabase/client';
import { useToast } from '@/hooks/use-toast';

interface LeadEditDialogProps {
  lead: any;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSaved: () => void;
}

const LeadEditDialog = ({ lead, open, onOpenChange, onSaved }: LeadEditDialogProps) => {
  const { toast } = useToast();
  const [form, setForm] = useState({
    nome: lead.nome || '',
    telefone: lead.telefone || '',
    whatsapp: lead.whatsapp || '',
    email: lead.email || '',
    cnpj: lead.cnpj || '',
    empresa_contato: lead.empresa_contato || '',
    cidade: lead.cidade || '',
    estado: lead.estado || '',
    cep: lead.cep || '',
    status: lead.status || 'novo',
    prioridade: lead.prioridade || 'media',
    origem: lead.origem || '',
    observacoes: lead.observacoes || '',
    notas: lead.notas || '',
  });
  const [saving, setSaving] = useState(false);

  const handleSave = async () => {
    setSaving(true);
    const { error } = await supabase.from('crm_leads').update(form).eq('id', lead.id);
    if (error) {
      toast({ title: 'Erro', description: 'Falha ao salvar', variant: 'destructive' });
    } else {
      toast({ title: 'Lead atualizado' });
      onOpenChange(false);
      onSaved();
    }
    setSaving(false);
  };

  const update = (field: string, value: string) => setForm(prev => ({ ...prev, [field]: value }));

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Editar Lead</DialogTitle>
        </DialogHeader>
        <div className="grid gap-3">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label>Nome</Label>
              <Input value={form.nome} onChange={e => update('nome', e.target.value)} />
            </div>
            <div>
              <Label>Empresa</Label>
              <Input value={form.empresa_contato} onChange={e => update('empresa_contato', e.target.value)} />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label>Telefone</Label>
              <Input value={form.telefone} onChange={e => update('telefone', e.target.value)} />
            </div>
            <div>
              <Label>WhatsApp</Label>
              <Input value={form.whatsapp} onChange={e => update('whatsapp', e.target.value)} />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label>E-mail</Label>
              <Input value={form.email} onChange={e => update('email', e.target.value)} />
            </div>
            <div>
              <Label>CNPJ</Label>
              <Input value={form.cnpj} onChange={e => update('cnpj', e.target.value)} />
            </div>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div>
              <Label>Cidade</Label>
              <Input value={form.cidade} onChange={e => update('cidade', e.target.value)} />
            </div>
            <div>
              <Label>UF</Label>
              <Input value={form.estado} onChange={e => update('estado', e.target.value)} maxLength={2} />
            </div>
            <div>
              <Label>CEP</Label>
              <Input value={form.cep} onChange={e => update('cep', e.target.value)} />
            </div>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div>
              <Label>Status</Label>
              <Select value={form.status} onValueChange={v => update('status', v)}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="novo">Novo</SelectItem>
                  <SelectItem value="contato">Contato</SelectItem>
                  <SelectItem value="proposta">Proposta</SelectItem>
                  <SelectItem value="negociacao">Negociação</SelectItem>
                  <SelectItem value="convertido">Convertido</SelectItem>
                  <SelectItem value="perdido">Perdido</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>Prioridade</Label>
              <Select value={form.prioridade} onValueChange={v => update('prioridade', v)}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="baixa">Baixa</SelectItem>
                  <SelectItem value="media">Média</SelectItem>
                  <SelectItem value="alta">Alta</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>Origem</Label>
              <Input value={form.origem} onChange={e => update('origem', e.target.value)} />
            </div>
          </div>
          <div>
            <Label>Observações</Label>
            <Textarea value={form.observacoes} onChange={e => update('observacoes', e.target.value)} rows={2} />
          </div>
          <div>
            <Label>Notas</Label>
            <Textarea value={form.notas} onChange={e => update('notas', e.target.value)} rows={2} />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Cancelar</Button>
          <Button onClick={handleSave} disabled={saving}>Salvar</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

export default LeadEditDialog;
