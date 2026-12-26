import React, { useState, useEffect } from 'react';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { Checkbox } from '@/components/ui/checkbox';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Send } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { useOrganizationId } from '@/hooks/useOrganizationId';
import { useToast } from '@/hooks/use-toast';
import CampanhasHistorico from './CampanhasHistorico';

interface Destinatario {
  id: string;
  name: string;
  phone: string | null;
}

const DisparadorTab = () => {
  const [nome, setNome] = useState('');
  const [mensagem, setMensagem] = useState('');
  const [intervalo, setIntervalo] = useState(30);
  const [tipoDestinatario, setTipoDestinatario] = useState<'membros' | 'leads'>('membros');
  const [destinatarios, setDestinatarios] = useState<Destinatario[]>([]);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [creating, setCreating] = useState(false);
  const organizationId = useOrganizationId();
  const { toast } = useToast();

  useEffect(() => {
    if (!organizationId) return;
    setSelectedIds([]);

    if (tipoDestinatario === 'membros') {
      supabase
        .from('members')
        .select('id, name, phone')
        .eq('organization_id', organizationId)
        .then(({ data }) => {
          if (data) setDestinatarios(data.filter((m) => m.phone));
        });
    } else {
      supabase
        .from('crm_leads')
        .select('id, nome, whatsapp, telefone')
        .eq('organization_id', organizationId)
        .then(({ data }) => {
          if (data) {
            setDestinatarios(
              data
                .filter((l: any) => l.whatsapp || l.telefone)
                .map((l: any) => ({ id: l.id, name: l.nome, phone: l.whatsapp || l.telefone }))
            );
          }
        });
    }
  }, [organizationId, tipoDestinatario]);

  const toggleMember = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((m) => m !== id) : [...prev, id]
    );
  };

  const selectAll = () => {
    if (selectedIds.length === destinatarios.length) {
      setSelectedIds([]);
    } else {
      setSelectedIds(destinatarios.map((m) => m.id));
    }
  };

  const handleCreate = async () => {
    if (!organizationId || !nome.trim() || !mensagem.trim() || selectedIds.length === 0) {
      toast({ title: 'Atenção', description: 'Preencha todos os campos e selecione destinatários', variant: 'destructive' });
      return;
    }
    setCreating(true);
    try {
      const { data: campanha, error } = await supabase
        .from('campanhas_disparo')
        .insert({
          organization_id: organizationId,
          nome,
          mensagem,
          tipo_destinatario: tipoDestinatario,
          total_destinatarios: selectedIds.length,
          intervalo_segundos: intervalo,
          status: 'pendente',
        })
        .select()
        .single();

      if (error) throw error;

      const msgs = selectedIds.map((mid) => {
        const dest = destinatarios.find((m) => m.id === mid)!;
        return {
          campanha_id: campanha.id,
          organization_id: organizationId,
          destinatario_nome: dest.name,
          destinatario_telefone: dest.phone!,
          mensagem,
          status: 'pendente',
        };
      });

      await supabase.from('disparo_mensagens').insert(msgs);

      toast({ title: 'Campanha criada!', description: `${selectedIds.length} mensagens enfileiradas` });
      setNome('');
      setMensagem('');
      setSelectedIds([]);
    } catch {
      toast({ title: 'Erro', description: 'Falha ao criar campanha', variant: 'destructive' });
    } finally {
      setCreating(false);
    }
  };

  return (
    <Tabs defaultValue="nova" className="space-y-4">
      <TabsList>
        <TabsTrigger value="nova">Nova Campanha</TabsTrigger>
        <TabsTrigger value="historico">Histórico</TabsTrigger>
      </TabsList>

      <TabsContent value="nova">
        <div className="grid gap-4 md:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle className="text-lg">Configurar Campanha</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div>
                <Label>Nome da Campanha</Label>
                <Input value={nome} onChange={(e) => setNome(e.target.value)} placeholder="Ex: Aviso de reunião" />
              </div>
              <div>
                <Label>Mensagem</Label>
                <Textarea value={mensagem} onChange={(e) => setMensagem(e.target.value)} placeholder="Digite a mensagem..." rows={5} />
              </div>
              <div>
                <Label>Intervalo entre envios (segundos)</Label>
                <Input type="number" value={intervalo} onChange={(e) => setIntervalo(Number(e.target.value))} min={5} />
              </div>
              <Button onClick={handleCreate} disabled={creating} className="w-full gap-2">
                <Send className="h-4 w-4" />
                Criar Campanha ({selectedIds.length} destinatários)
              </Button>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <div className="flex items-center justify-between">
                <CardTitle className="text-lg">Destinatários</CardTitle>
                <div className="flex items-center gap-2">
                  <Select value={tipoDestinatario} onValueChange={(v) => setTipoDestinatario(v as 'membros' | 'leads')}>
                    <SelectTrigger className="w-[130px] h-8">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="membros">Membros</SelectItem>
                      <SelectItem value="leads">Leads</SelectItem>
                    </SelectContent>
                  </Select>
                  <Button variant="ghost" size="sm" onClick={selectAll}>
                    {selectedIds.length === destinatarios.length ? 'Desmarcar' : 'Todos'}
                  </Button>
                </div>
              </div>
            </CardHeader>
            <CardContent>
              <div className="space-y-2 max-h-[400px] overflow-y-auto">
                {destinatarios.map((m) => (
                  <label key={m.id} className="flex items-center gap-3 p-2 rounded-lg hover:bg-accent cursor-pointer">
                    <Checkbox
                      checked={selectedIds.includes(m.id)}
                      onCheckedChange={() => toggleMember(m.id)}
                    />
                    <div>
                      <p className="text-sm font-medium">{m.name}</p>
                      <p className="text-xs text-muted-foreground">{m.phone}</p>
                    </div>
                  </label>
                ))}
                {destinatarios.length === 0 && (
                  <p className="text-sm text-muted-foreground text-center py-4">
                    {tipoDestinatario === 'membros' ? 'Nenhum membro com telefone cadastrado' : 'Nenhum lead com telefone cadastrado'}
                  </p>
                )}
              </div>
            </CardContent>
          </Card>
        </div>
      </TabsContent>

      <TabsContent value="historico">
        <CampanhasHistorico />
      </TabsContent>
    </Tabs>
  );
};

export default DisparadorTab;
