import { invokePnae } from '@/lib/pnaeDb';
import React, { useEffect, useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { supabase } from '@/integrations/supabase/client';
import { toast } from '@/hooks/use-toast';
import { Eye, FileText, Loader2 } from 'lucide-react';
import { format, parseISO } from 'date-fns';

interface CoopEditaisTabProps {
  cooperativaId: string;
}

const CoopEditaisTab: React.FC<CoopEditaisTabProps> = ({ cooperativaId }) => {
  const [editais, setEditais] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedEdital, setSelectedEdital] = useState<any>(null);
  const [itens, setItens] = useState<any[]>([]);
  const [loadingItens, setLoadingItens] = useState(false);

  useEffect(() => {
    fetchEditais();
  }, [cooperativaId]);

  const fetchEditais = async () => {
    setLoading(true);
    const { data, error } = await invokePnae('pnae-editais', {
      body: { action: 'list-by-cooperativa', cooperativa_id: cooperativaId },
    });
    if (error) {
      toast({ title: 'Erro ao buscar editais', variant: 'destructive' });
    } else {
      setEditais(data?.editais || []);
    }
    setLoading(false);
  };

  const openDetail = async (edital: any) => {
    setSelectedEdital(edital);
    setLoadingItens(true);
    const { data } = await invokePnae('pnae-editais', {
      body: { action: 'detail', user_id: 'system', edital_id: edital.id },
    });
    setItens(data?.itens || []);
    setLoadingItens(false);
  };

  const statusBadge = (status: string) => {
    if (status === 'aberto') return <Badge className="bg-green-600">Aberto</Badge>;
    if (status === 'encerrado') return <Badge variant="secondary">Encerrado</Badge>;
    return <Badge variant="outline">{status}</Badge>;
  };

  if (loading) return <div className="flex items-center gap-2 p-6 text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" /> Carregando editais...</div>;

  if (editais.length === 0) {
    return (
      <Card>
        <CardContent className="py-8 text-center text-muted-foreground">
          <FileText className="h-12 w-12 mx-auto mb-3 opacity-40" />
          <p>Nenhum edital disponível das prefeituras vinculadas.</p>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader>
          <CardTitle className="text-lg">Editais das Prefeituras Vinculadas</CardTitle>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Título</TableHead>
                <TableHead>Nº Edital</TableHead>
                <TableHead>Prefeitura</TableHead>
                <TableHead>Abertura</TableHead>
                <TableHead>Fechamento</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Ações</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {editais.map((e) => (
                <TableRow key={e.id}>
                  <TableCell className="font-medium">{e.titulo}</TableCell>
                  <TableCell>{e.numero_edital || '-'}</TableCell>
                  <TableCell>{e.prefeitura_nome || '-'}</TableCell>
                  <TableCell>{e.data_abertura ? format(parseISO(e.data_abertura), 'dd/MM/yyyy') : '-'}</TableCell>
                  <TableCell>{e.data_fechamento ? format(parseISO(e.data_fechamento), 'dd/MM/yyyy') : '-'}</TableCell>
                  <TableCell>{statusBadge(e.status)}</TableCell>
                  <TableCell>
                    <Button variant="ghost" size="sm" onClick={() => openDetail(e)}>
                      <Eye className="h-4 w-4" />
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <Dialog open={!!selectedEdital} onOpenChange={() => setSelectedEdital(null)}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>{selectedEdital?.titulo}</DialogTitle>
          </DialogHeader>
          {selectedEdital?.descricao && <p className="text-sm text-muted-foreground">{selectedEdital.descricao}</p>}
          {loadingItens ? (
            <div className="flex items-center gap-2 py-4"><Loader2 className="h-4 w-4 animate-spin" /> Carregando itens...</div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Produto</TableHead>
                  <TableHead>Quantidade</TableHead>
                  <TableHead>Unidade</TableHead>
                  <TableHead>Preço Teto</TableHead>
                  <TableHead>Especificação</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {itens.map((item) => (
                  <TableRow key={item.id}>
                    <TableCell className="font-medium">{item.nome_produto}</TableCell>
                    <TableCell>{item.quantidade}</TableCell>
                    <TableCell>{item.unidade}</TableCell>
                    <TableCell>R$ {Number(item.preco_teto || 0).toFixed(2)}</TableCell>
                    <TableCell>{item.especificacao || '-'}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default CoopEditaisTab;
