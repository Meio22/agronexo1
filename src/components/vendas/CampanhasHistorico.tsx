import React, { useState, useEffect } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';
import { supabase } from '@/integrations/supabase/client';
import { useOrganizationId } from '@/hooks/useOrganizationId';
import { format } from 'date-fns';

interface Campanha {
  id: string;
  nome: string;
  mensagem: string;
  total_destinatarios: number;
  enviados: number;
  erros: number;
  status: string;
  created_at: string;
}

const CampanhasHistorico = () => {
  const [campanhas, setCampanhas] = useState<Campanha[]>([]);
  const [loading, setLoading] = useState(true);
  const organizationId = useOrganizationId();

  useEffect(() => {
    if (!organizationId) return;
    const load = async () => {
      setLoading(true);
      const { data } = await supabase
        .from('campanhas_disparo')
        .select('*')
        .eq('organization_id', organizationId)
        .order('created_at', { ascending: false });
      if (data) setCampanhas(data);
      setLoading(false);
    };
    load();
  }, [organizationId]);

  if (loading) return <div className="flex justify-center p-8"><div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary" /></div>;

  if (campanhas.length === 0) return <p className="text-center text-muted-foreground py-8">Nenhuma campanha criada</p>;

  return (
    <div className="space-y-4">
      {campanhas.map((c) => {
        const pct = c.total_destinatarios > 0 ? Math.round((c.enviados / c.total_destinatarios) * 100) : 0;
        return (
          <Card key={c.id}>
            <CardHeader className="pb-2">
              <div className="flex items-center justify-between">
                <CardTitle className="text-sm">{c.nome}</CardTitle>
                <Badge variant={c.status === 'concluida' ? 'default' : 'secondary'}>{c.status}</Badge>
              </div>
              <p className="text-xs text-muted-foreground">{format(new Date(c.created_at), 'dd/MM/yyyy HH:mm')}</p>
            </CardHeader>
            <CardContent className="space-y-2">
              <p className="text-sm text-muted-foreground line-clamp-2">{c.mensagem}</p>
              <Progress value={pct} className="h-2" />
              <div className="flex justify-between text-xs text-muted-foreground">
                <span>{c.enviados}/{c.total_destinatarios} enviados</span>
                {c.erros > 0 && <span className="text-destructive">{c.erros} erros</span>}
              </div>
            </CardContent>
          </Card>
        );
      })}
    </div>
  );
};

export default CampanhasHistorico;
