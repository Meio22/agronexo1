import { pnaeDb } from '@/lib/pnaeDb';
import React, { useEffect, useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { supabase } from '@/integrations/supabase/client';
import { toast } from '@/hooks/use-toast';
import { Eye, FileText, Loader2, Send, DollarSign } from 'lucide-react';
import { format, parseISO } from 'date-fns';

interface CoopTomadaPrecoTabProps {
  cooperativaId: string;
}

const CoopTomadaPrecoTab: React.FC<CoopTomadaPrecoTabProps> = ({ cooperativaId }) => {
  const [tomadas, setTomadas] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedTomada, setSelectedTomada] = useState<any>(null);
  const [itens, setItens] = useState<any[]>([]);
  const [loadingItens, setLoadingItens] = useState(false);
  const [respostas, setRespostas] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);
  const [existingRespostas, setExistingRespostas] = useState<any[]>([]);

  useEffect(() => {
    fetchTomadas();
  }, [cooperativaId]);

  const fetchTomadas = async () => {
    setLoading(true);
    // Get prefeituras linked to this cooperative
    const { data: links } = await pnaeDb
      .from('pnae_cooperativa_prefeitura')
      .select('prefeitura_id')
      .eq('cooperativa_id', cooperativaId);

    if (!links || links.length === 0) {
      setTomadas([]);
      setLoading(false);
      return;
    }

    const prefIds = links.map(l => l.prefeitura_id);
    const { data, error } = await pnaeDb
      .from('pnae_tomada_precos')
      .select('*')
      .in('prefeitura_id', prefIds)
      .order('created_at', { ascending: false });

    if (error) {
      toast({ title: 'Erro ao buscar tomadas de preço', variant: 'destructive' });
    } else {
      setTomadas(data || []);
    }
    setLoading(false);
  };

  const openDetail = async (tomada: any) => {
    setSelectedTomada(tomada);
    setLoadingItens(true);
    setRespostas({});

    const [itensRes, respostasRes] = await Promise.all([
      pnaeDb.from('pnae_tomada_preco_itens').select('*').eq('tomada_preco_id', tomada.id),
      pnaeDb.from('pnae_tomada_preco_respostas').select('*').eq('tomada_preco_id', tomada.id).eq('cooperativa_id', cooperativaId),
    ]);

    setItens(itensRes.data || []);
    setExistingRespostas(respostasRes.data || []);

    // Pre-fill existing responses
    const prefilled: Record<string, string> = {};
    (respostasRes.data || []).forEach((r: any) => {
      prefilled[r.item_id] = String(r.preco_ofertado || '');
    });
    setRespostas(prefilled);
    setLoadingItens(false);
  };

  const handleSubmitCotacao = async () => {
    if (!selectedTomada) return;
    setSubmitting(true);

    const entries = Object.entries(respostas).filter(([, v]) => v && Number(v) > 0);
    if (entries.length === 0) {
      toast({ title: 'Informe pelo menos um preço', variant: 'destructive' });
      setSubmitting(false);
      return;
    }

    // Delete existing responses for this cooperative/tomada
    await pnaeDb
      .from('pnae_tomada_preco_respostas')
      .delete()
      .eq('tomada_preco_id', selectedTomada.id)
      .eq('cooperativa_id', cooperativaId);

    const rows = entries.map(([itemId, preco]) => ({
      tomada_preco_id: selectedTomada.id,
      cooperativa_id: cooperativaId,
      item_id: itemId,
      preco_ofertado: Number(preco),
    }));

    const { error } = await pnaeDb.from('pnae_tomada_preco_respostas').insert(rows);

    if (error) {
      toast({ title: 'Erro ao enviar cotação', description: error.message, variant: 'destructive' });
    } else {
      toast({ title: 'Cotação enviada com sucesso!' });
      // Mark related alerts as read
      await pnaeDb
        .from('pnae_hub_alertas')
        .update({ lido: true })
        .eq('cooperativa_id', cooperativaId)
        .eq('referencia_id', selectedTomada.id)
        .eq('tipo', 'tomada_preco');
      setSelectedTomada(null);
    }
    setSubmitting(false);
  };

  const statusBadge = (status: string) => {
    if (status === 'aberta') return <Badge className="bg-green-600">Aberta</Badge>;
    if (status === 'encerrada') return <Badge variant="secondary">Encerrada</Badge>;
    return <Badge variant="outline">{status}</Badge>;
  };

  const hasExistingResponse = (tomadaId: string) => {
    return existingRespostas.length > 0 && selectedTomada?.id === tomadaId;
  };

  if (loading) return <div className="flex items-center gap-2 p-6 text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" /> Carregando tomadas de preço...</div>;

  if (tomadas.length === 0) {
    return (
      <Card>
        <CardContent className="py-8 text-center text-muted-foreground">
          <DollarSign className="h-12 w-12 mx-auto mb-3 opacity-40" />
          <p>Nenhuma tomada de preço disponível das prefeituras vinculadas.</p>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader>
          <CardTitle className="text-lg">Tomadas de Preço das Prefeituras Vinculadas</CardTitle>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Título</TableHead>
                <TableHead>Data Limite</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Itens</TableHead>
                <TableHead>Ações</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {tomadas.map((t) => (
                <TableRow key={t.id}>
                  <TableCell className="font-medium">{t.titulo || 'Sem título'}</TableCell>
                  <TableCell>{t.data_limite ? format(parseISO(t.data_limite), 'dd/MM/yyyy') : '-'}</TableCell>
                  <TableCell>{statusBadge(t.status || 'aberta')}</TableCell>
                  <TableCell>{t.total_itens || '-'}</TableCell>
                  <TableCell>
                    <Button variant="ghost" size="sm" onClick={() => openDetail(t)}>
                      <Eye className="h-4 w-4 mr-1" /> Ver / Cotar
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <Dialog open={!!selectedTomada} onOpenChange={() => setSelectedTomada(null)}>
        <DialogContent className="max-w-3xl max-h-[80vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{selectedTomada?.titulo || 'Tomada de Preço'}</DialogTitle>
          </DialogHeader>
          {selectedTomada?.descricao && <p className="text-sm text-muted-foreground">{selectedTomada.descricao}</p>}
          
          {loadingItens ? (
            <div className="flex items-center gap-2 py-4"><Loader2 className="h-4 w-4 animate-spin" /> Carregando itens...</div>
          ) : (
            <div className="space-y-4">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Produto</TableHead>
                    <TableHead>Quantidade</TableHead>
                    <TableHead>Unidade</TableHead>
                    <TableHead>Especificação</TableHead>
                    <TableHead>Seu Preço (R$)</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {itens.map((item) => (
                    <TableRow key={item.id}>
                      <TableCell className="font-medium">{item.nome_produto}</TableCell>
                      <TableCell>{item.quantidade}</TableCell>
                      <TableCell>{item.unidade}</TableCell>
                      <TableCell>{item.especificacao || '-'}</TableCell>
                      <TableCell>
                        <Input
                          type="number"
                          step="0.01"
                          min="0"
                          placeholder="0,00"
                          className="w-28"
                          value={respostas[item.id] || ''}
                          onChange={e => setRespostas(prev => ({ ...prev, [item.id]: e.target.value }))}
                          disabled={selectedTomada?.status === 'encerrada'}
                        />
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>

              {existingRespostas.length > 0 && (
                <p className="text-sm text-muted-foreground">✅ Você já enviou uma cotação para esta tomada. Ao enviar novamente, a anterior será substituída.</p>
              )}

              {selectedTomada?.status !== 'encerrada' && (
                <div className="flex justify-end">
                  <Button onClick={handleSubmitCotacao} disabled={submitting}>
                    <Send className="h-4 w-4 mr-2" />
                    {submitting ? 'Enviando...' : 'Enviar Cotação'}
                  </Button>
                </div>
              )}
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default CoopTomadaPrecoTab;
