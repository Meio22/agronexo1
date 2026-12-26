import { pnaeDb } from '@/lib/pnaeDb';
import React, { useEffect, useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { supabase } from '@/integrations/supabase/client';
import { toast } from '@/hooks/use-toast';
import { Save } from 'lucide-react';

const PnaeConfiguracoes = () => {
  const [configs, setConfigs] = useState<Record<string, { id: string; valor: string; descricao: string | null }>>({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    fetchConfigs();
  }, []);

  const fetchConfigs = async () => {
    const { data } = await pnaeDb.from('pnae_configuracoes').select('*');
    if (data) {
      const map: Record<string, { id: string; valor: string; descricao: string | null }> = {};
      data.forEach(c => { map[c.chave] = { id: c.id, valor: c.valor, descricao: c.descricao }; });
      setConfigs(map);
    }
    setLoading(false);
  };

  const updateConfig = (chave: string, valor: string) => {
    setConfigs(prev => ({
      ...prev,
      [chave]: { ...prev[chave], valor },
    }));
  };

  const handleSave = async () => {
    setSaving(true);
    for (const [chave, config] of Object.entries(configs)) {
      await pnaeDb.from('pnae_configuracoes').update({ valor: config.valor }).eq('id', config.id);
    }
    toast({ title: 'Configurações salvas!' });
    setSaving(false);
  };

  if (loading) return <p className="text-muted-foreground p-6">Carregando...</p>;

  return (
    <div className="space-y-6 max-w-2xl">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Configurações PNAE</h1>
        <p className="text-muted-foreground">Defina prazos e parâmetros do processo de homologação</p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Prazos</CardTitle>
          <CardDescription>Configure os prazos padrão do processo de homologação</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-2">
            <Label>Prazo de Homologação (dias)</Label>
            <Input
              type="number"
              min={1}
              value={configs['prazo_homologacao_dias']?.valor || '30'}
              onChange={e => updateConfig('prazo_homologacao_dias', e.target.value)}
            />
            <p className="text-xs text-muted-foreground">
              {configs['prazo_homologacao_dias']?.descricao}
            </p>
          </div>

          <div className="space-y-2">
            <Label>Prazo para Resposta a Pendências (dias)</Label>
            <Input
              type="number"
              min={1}
              value={configs['prazo_pendencia_dias']?.valor || '15'}
              onChange={e => updateConfig('prazo_pendencia_dias', e.target.value)}
            />
            <p className="text-xs text-muted-foreground">
              {configs['prazo_pendencia_dias']?.descricao}
            </p>
          </div>

          <Button onClick={handleSave} disabled={saving}>
            <Save className="h-4 w-4 mr-1" />
            Salvar Configurações
          </Button>
        </CardContent>
      </Card>
    </div>
  );
};

export default PnaeConfiguracoes;
