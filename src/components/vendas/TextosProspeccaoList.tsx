import React, { useState, useEffect } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Switch } from '@/components/ui/switch';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Plus, Edit, Trash2, FileText } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { useOrganizationId } from '@/hooks/useOrganizationId';
import { useToast } from '@/hooks/use-toast';

interface TextoProspeccao {
  id: string;
  titulo: string;
  texto: string;
  categoria: string;
  ativo: boolean;
  created_at: string;
}

const DEFAULT_TEXTS = [
  {
    titulo: 'Apresentação Inicial',
    texto: 'Olá! Sou da cooperativa e gostaria de apresentar nossos produtos para {{empresa}}. Trabalhamos com produtos de qualidade direto do produtor em {{cidade}}. Podemos conversar?',
    categoria: 'apresentacao',
  },
  {
    titulo: 'Follow-up',
    texto: 'Olá {{nome}}, tudo bem? Entrei em contato anteriormente sobre nossos produtos. Tem interesse em conhecer nosso catálogo? Temos condições especiais para novos clientes!',
    categoria: 'followup',
  },
];

const TextosProspeccaoList = () => {
  const organizationId = useOrganizationId();
  const { toast } = useToast();
  const [textos, setTextos] = useState<TextoProspeccao[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [editingTexto, setEditingTexto] = useState<TextoProspeccao | null>(null);
  const [form, setForm] = useState({ titulo: '', texto: '', categoria: 'geral' });
  const [saving, setSaving] = useState(false);

  const fetchTextos = async () => {
    if (!organizationId) return;
    const { data } = await supabase
      .from('textos_prospeccao')
      .select('*')
      .eq('organization_id', organizationId)
      .order('created_at', { ascending: false });

    if (data && data.length === 0) {
      // Create defaults
      for (const t of DEFAULT_TEXTS) {
        await supabase.from('textos_prospeccao').insert({
          organization_id: organizationId,
          ...t,
        });
      }
      const { data: newData } = await supabase
        .from('textos_prospeccao')
        .select('*')
        .eq('organization_id', organizationId)
        .order('created_at', { ascending: false });
      setTextos((newData as TextoProspeccao[]) || []);
    } else {
      setTextos((data as TextoProspeccao[]) || []);
    }
    setLoading(false);
  };

  useEffect(() => { fetchTextos(); }, [organizationId]);

  const handleSave = async () => {
    if (!organizationId || !form.titulo.trim() || !form.texto.trim()) return;
    setSaving(true);
    if (editingTexto) {
      await supabase.from('textos_prospeccao').update(form).eq('id', editingTexto.id);
      toast({ title: 'Texto atualizado' });
    } else {
      await supabase.from('textos_prospeccao').insert({ ...form, organization_id: organizationId });
      toast({ title: 'Texto criado' });
    }
    setSaving(false);
    setShowForm(false);
    setEditingTexto(null);
    setForm({ titulo: '', texto: '', categoria: 'geral' });
    fetchTextos();
  };

  const toggleAtivo = async (id: string, ativo: boolean) => {
    await supabase.from('textos_prospeccao').update({ ativo: !ativo }).eq('id', id);
    fetchTextos();
  };

  const deleteTexto = async (id: string) => {
    if (!confirm('Excluir este texto?')) return;
    await supabase.from('textos_prospeccao').delete().eq('id', id);
    toast({ title: 'Texto excluído' });
    fetchTextos();
  };

  const openEdit = (t: TextoProspeccao) => {
    setEditingTexto(t);
    setForm({ titulo: t.titulo, texto: t.texto, categoria: t.categoria });
    setShowForm(true);
  };

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center justify-between">
          <div>
            <CardTitle className="text-lg flex items-center gap-2">
              <FileText className="h-5 w-5" /> Textos de Prospecção
            </CardTitle>
            <CardDescription>
              Crie templates de mensagem. Use {'{{empresa}}'}, {'{{cidade}}'}, {'{{nome}}'} como variáveis.
            </CardDescription>
          </div>
          <Button size="sm" onClick={() => { setEditingTexto(null); setForm({ titulo: '', texto: '', categoria: 'geral' }); setShowForm(true); }} className="gap-1">
            <Plus className="h-4 w-4" /> Novo Texto
          </Button>
        </div>
      </CardHeader>
      <CardContent>
        {loading ? (
          <p className="text-center text-muted-foreground py-4">Carregando...</p>
        ) : textos.length === 0 ? (
          <p className="text-center text-muted-foreground py-4">Nenhum texto cadastrado</p>
        ) : (
          <div className="space-y-3">
            {textos.map(t => (
              <div key={t.id} className="border rounded-lg p-4 space-y-2">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <h3 className="font-medium text-sm">{t.titulo}</h3>
                    <span className="text-xs text-muted-foreground bg-muted px-2 py-0.5 rounded">{t.categoria}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <Switch checked={t.ativo} onCheckedChange={() => toggleAtivo(t.id, t.ativo)} />
                    <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => openEdit(t)}>
                      <Edit className="h-4 w-4" />
                    </Button>
                    <Button variant="ghost" size="icon" className="h-8 w-8 text-destructive" onClick={() => deleteTexto(t.id)}>
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
                <p className="text-sm text-muted-foreground whitespace-pre-wrap">{t.texto}</p>
              </div>
            ))}
          </div>
        )}

        <Dialog open={showForm} onOpenChange={setShowForm}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>{editingTexto ? 'Editar Texto' : 'Novo Texto'}</DialogTitle>
            </DialogHeader>
            <div className="space-y-3">
              <div>
                <Label>Título</Label>
                <Input value={form.titulo} onChange={e => setForm(p => ({ ...p, titulo: e.target.value }))} />
              </div>
              <div>
                <Label>Categoria</Label>
                <Input value={form.categoria} onChange={e => setForm(p => ({ ...p, categoria: e.target.value }))} placeholder="Ex: apresentacao, followup" />
              </div>
              <div>
                <Label>Texto da mensagem</Label>
                <Textarea value={form.texto} onChange={e => setForm(p => ({ ...p, texto: e.target.value }))} rows={5} placeholder="Use {{empresa}}, {{cidade}}, {{nome}} como variáveis" />
              </div>
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setShowForm(false)}>Cancelar</Button>
              <Button onClick={handleSave} disabled={saving}>Salvar</Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </CardContent>
    </Card>
  );
};

export default TextosProspeccaoList;
