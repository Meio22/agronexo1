import React, { useState, useEffect } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Check, X, ShoppingCart, Receipt } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { useOrganizationId } from '@/hooks/useOrganizationId';
import { useToast } from '@/hooks/use-toast';
import { useNavigate } from 'react-router-dom';


interface Pedido {
  id: string;
  cliente_nome: string | null;
  cliente_telefone: string;
  endereco: string | null;
  itens: any;
  total: number;
  status: string;
  observacoes: string | null;
  created_at: string;
}

const statusColors: Record<string, string> = {
  pendente: 'bg-yellow-100 text-yellow-800',
  aprovado: 'bg-green-100 text-green-800',
  rejeitado: 'bg-red-100 text-red-800',
  entregue: 'bg-blue-100 text-blue-800',
};

const PedidosWhatsAppList = () => {
  const [pedidos, setPedidos] = useState<Pedido[]>([]);
  const [loading, setLoading] = useState(true);
  const organizationId = useOrganizationId();
  const { toast } = useToast();
  const navigate = useNavigate();


  const loadPedidos = async () => {
    if (!organizationId) return;
    setLoading(true);
    const { data } = await supabase
      .from('pedidos_whatsapp')
      .select('*')
      .eq('organization_id', organizationId)
      .order('created_at', { ascending: false });
    if (data) setPedidos(data);
    setLoading(false);
  };

  useEffect(() => {
    loadPedidos();
  }, [organizationId]);

  const updateStatus = async (id: string, status: string) => {
    const { error } = await supabase
      .from('pedidos_whatsapp')
      .update({ status })
      .eq('id', id);
    if (error) {
      toast({ title: 'Erro', description: 'Falha ao atualizar pedido', variant: 'destructive' });
    } else {
      toast({ title: 'Sucesso', description: `Pedido ${status}` });
      loadPedidos();
    }
  };

  if (loading) {
    return <div className="flex justify-center p-8"><div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary" /></div>;
  }

  if (pedidos.length === 0) {
    return (
      <Card>
        <CardContent className="flex flex-col items-center justify-center py-12 text-muted-foreground">
          <ShoppingCart className="h-12 w-12 mb-4" />
          <p>Nenhum pedido recebido ainda</p>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
      {pedidos.map((p) => (
        <Card key={p.id}>
          <CardHeader className="pb-3">
            <div className="flex items-center justify-between">
              <CardTitle className="text-sm font-medium">{p.cliente_nome || p.cliente_telefone}</CardTitle>
              <Badge className={statusColors[p.status] || ''}>{p.status}</Badge>
            </div>
            <p className="text-xs text-muted-foreground">{p.cliente_telefone}</p>
          </CardHeader>
          <CardContent className="space-y-3">
            {Array.isArray(p.itens) && p.itens.length > 0 && (
              <div className="text-sm space-y-1">
                {p.itens.map((item: any, i: number) => (
                  <div key={i} className="flex justify-between">
                    <span>{item.nome || item.name} x{item.quantidade || item.qty || 1}</span>
                    <span>R$ {(item.preco || item.price || 0).toFixed(2)}</span>
                  </div>
                ))}
              </div>
            )}
            <div className="flex justify-between font-medium text-sm border-t pt-2">
              <span>Total</span>
              <span>R$ {Number(p.total).toFixed(2)}</span>
            </div>
            {p.endereco && <p className="text-xs text-muted-foreground">📍 {p.endereco}</p>}
            {p.observacoes && <p className="text-xs text-muted-foreground">📝 {p.observacoes}</p>}
            {p.status === 'pendente' && (
              <div className="flex gap-2 pt-2">
                <Button size="sm" className="flex-1 gap-1" onClick={() => updateStatus(p.id, 'aprovado')}>
                  <Check className="h-3 w-3" /> Aprovar
                </Button>
                <Button size="sm" variant="destructive" className="flex-1 gap-1" onClick={() => updateStatus(p.id, 'rejeitado')}>
                  <X className="h-3 w-3" /> Rejeitar
                </Button>
              </div>
            )}
            {p.status === 'aprovado' && (
              <Button
                size="sm"
                variant="outline"
                className="w-full gap-1"
                onClick={() => navigate('/nfe?tab=emit')}
              >
                <Receipt className="h-3 w-3" /> Emitir NFe
              </Button>
            )}

          </CardContent>
        </Card>
      ))}
    </div>
  );
};

export default PedidosWhatsAppList;
