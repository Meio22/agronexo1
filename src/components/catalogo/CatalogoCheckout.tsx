import React, { useState } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { CartItem } from './CatalogoCarrinho';
import { supabase } from '@/integrations/supabase/client';
import { CheckCircle2, Loader2, MapPin, Truck } from 'lucide-react';

interface CatalogoCheckoutProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  items: CartItem[];
  corPrimaria: string;
  modoCompra: string;
  whatsappNumero: string;
  organizationId: string;
  onOrderPlaced: () => void;
}

const CatalogoCheckout = ({ open, onOpenChange, items, corPrimaria, modoCompra, whatsappNumero, organizationId, onOrderPlaced }: CatalogoCheckoutProps) => {
  const [nome, setNome] = useState('');
  const [telefone, setTelefone] = useState('');
  const [cep, setCep] = useState('');
  const [rua, setRua] = useState('');
  const [numero, setNumero] = useState('');
  const [complemento, setComplemento] = useState('');
  const [bairro, setBairro] = useState('');
  const [cidade, setCidade] = useState('');
  const [estado, setEstado] = useState('');
  const [observacao, setObservacao] = useState('');
  const [loadingCep, setLoadingCep] = useState(false);
  const [frete, setFrete] = useState<number | null>(null);
  const [freteGratis, setFreteGratis] = useState(false);
  const [freteInfo, setFreteInfo] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [success, setSuccess] = useState(false);
  const [orderId, setOrderId] = useState('');

  const subtotal = items.reduce((sum, i) => sum + i.price_per_unit * i.quantity, 0);
  const totalFrete = freteGratis ? 0 : (frete || 0);
  const total = subtotal + totalFrete;

  const buscarCep = async (cepValue: string) => {
    const cleanCep = cepValue.replace(/\D/g, '');
    if (cleanCep.length !== 8) return;
    setLoadingCep(true);
    try {
      const res = await fetch(`https://viacep.com.br/ws/${cleanCep}/json/`);
      const data = await res.json();
      if (!data.erro) {
        setRua(data.logradouro || '');
        setBairro(data.bairro || '');
        setCidade(data.localidade || '');
        setEstado(data.uf || '');
        // Check shipping
        await verificarFrete(data.localidade || '', data.uf || '');
      }
    } catch {} finally {
      setLoadingCep(false);
    }
  };

  const verificarFrete = async (cidadeVal: string, estadoVal: string) => {
    const { data: fretes } = await supabase
      .from('tabela_frete')
      .select('*')
      .eq('organization_id', organizationId)
      .eq('ativo', true)
      .ilike('cidade', cidadeVal) as any;

    if (fretes && fretes.length > 0) {
      const f = fretes[0];
      if (f.quantidade_frete_gratis && subtotal >= f.quantidade_frete_gratis) {
        setFrete(f.valor_frete);
        setFreteGratis(true);
        setFreteInfo(`Frete grátis acima de R$ ${Number(f.quantidade_frete_gratis).toFixed(2)}!`);
      } else {
        setFrete(f.valor_frete);
        setFreteGratis(false);
        if (f.quantidade_frete_gratis) {
          setFreteInfo(`Frete grátis acima de R$ ${Number(f.quantidade_frete_gratis).toFixed(2)}`);
        } else {
          setFreteInfo(`Entrega em ${f.dias_entrega || 1} dia(s)`);
        }
      }
    } else {
      setFrete(null);
      setFreteGratis(false);
      setFreteInfo('Consulte disponibilidade de entrega');
    }
  };

  const buildWhatsAppMessage = () => {
    let msg = `🛒 *Novo Pedido*\n\n`;
    msg += `👤 *Nome:* ${nome}\n📞 *Telefone:* ${telefone}\n`;
    if (rua) msg += `📍 *Endereço:* ${rua}, ${numero} ${complemento} - ${bairro}, ${cidade}/${estado} - CEP ${cep}\n`;
    msg += `\n📋 *Itens:*\n`;
    items.forEach((item) => {
      msg += `• ${item.name} — ${item.quantity} ${item.unit} × R$ ${item.price_per_unit.toFixed(2)} = R$ ${(item.price_per_unit * item.quantity).toFixed(2)}\n`;
    });
    msg += `\n💰 *Subtotal: R$ ${subtotal.toFixed(2)}*`;
    if (frete !== null) {
      msg += `\n🚚 *Frete: ${freteGratis ? 'GRÁTIS' : `R$ ${frete.toFixed(2)}`}*`;
    }
    msg += `\n💵 *Total: R$ ${total.toFixed(2)}*`;
    if (observacao) msg += `\n\n📝 *Obs:* ${observacao}`;
    return encodeURIComponent(msg);
  };

  const handleSubmit = async () => {
    if (!nome.trim() || !telefone.trim()) return;
    setSubmitting(true);
    try {
      // Save order to database
      const newId = crypto.randomUUID();
      const { error } = await supabase
        .from('pedidos_catalogo')
        .insert({
          id: newId,
          organization_id: organizationId,
          cliente_nome: nome,
          cliente_telefone: telefone,
          endereco: { cep, rua, numero, complemento, bairro, cidade, estado },
          observacoes: observacao,
          itens: items.map(i => ({ id: i.id, name: i.name, unit: i.unit, price: i.price_per_unit, qty: i.quantity })),
          subtotal,
          valor_frete: totalFrete,
          frete_gratis: freteGratis,
          total,
          status: 'pendente',
        } as any);

      if (error) {
        console.error('Erro ao salvar pedido:', error);
        alert('Não foi possível enviar seu pedido. Tente novamente em instantes.');
        return;
      }
      setOrderId(newId.slice(0, 8));

      if ((modoCompra === 'whatsapp' || modoCompra === 'ambos') && whatsappNumero) {
        const url = `https://wa.me/${whatsappNumero}?text=${encodeURIComponent(`Pedido #${newId.slice(0, 8)}\n`)}${buildWhatsAppMessage()}`;
        window.open(url, '_blank');
      }

      setSuccess(true);
      onOrderPlaced();
    } catch {
    } finally {
      setSubmitting(false);
    }
  };

  const resetForm = () => {
    setNome(''); setTelefone(''); setCep(''); setRua(''); setNumero('');
    setComplemento(''); setBairro(''); setCidade(''); setEstado('');
    setObservacao(''); setFrete(null); setFreteGratis(false); setFreteInfo('');
    setSuccess(false); setOrderId('');
  };

  return (
    <Dialog open={open} onOpenChange={(v) => { if (!v) resetForm(); onOpenChange(v); }}>
      <DialogContent className="sm:max-w-lg max-h-[90vh] overflow-y-auto">
        {success ? (
          <div className="text-center py-8 space-y-4">
            <CheckCircle2 className="h-16 w-16 mx-auto" style={{ color: corPrimaria }} />
            <h2 className="text-2xl font-bold">Pedido Enviado!</h2>
            {orderId && <p className="text-gray-500">Código: #{orderId.toUpperCase()}</p>}
            <p className="text-gray-500">Seu pedido foi registrado com sucesso.</p>
            <Button
              className="text-white"
              style={{ backgroundColor: corPrimaria }}
              onClick={() => { resetForm(); onOpenChange(false); }}
            >
              Voltar ao Catálogo
            </Button>
          </div>
        ) : (
          <>
            <DialogHeader>
              <DialogTitle>Finalizar Pedido</DialogTitle>
            </DialogHeader>

            <div className="space-y-4">
              {/* Personal info */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <Label>Nome *</Label>
                  <Input value={nome} onChange={(e) => setNome(e.target.value)} placeholder="Seu nome" />
                </div>
                <div>
                  <Label>Telefone *</Label>
                  <Input value={telefone} onChange={(e) => setTelefone(e.target.value)} placeholder="(11) 99999-9999" />
                </div>
              </div>

              {/* Address */}
              <div className="space-y-3">
                <div className="flex items-center gap-2 text-sm font-medium text-gray-700">
                  <MapPin className="h-4 w-4" />
                  Endereço de Entrega
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <Label className="text-xs">CEP</Label>
                    <div className="relative">
                      <Input
                        value={cep}
                        onChange={(e) => {
                          setCep(e.target.value);
                          if (e.target.value.replace(/\D/g, '').length === 8) buscarCep(e.target.value);
                        }}
                        placeholder="00000-000"
                      />
                      {loadingCep && <Loader2 className="absolute right-2 top-2.5 h-4 w-4 animate-spin text-gray-400" />}
                    </div>
                  </div>
                  <div>
                    <Label className="text-xs">Número</Label>
                    <Input value={numero} onChange={(e) => setNumero(e.target.value)} placeholder="Nº" />
                  </div>
                </div>
                <div>
                  <Label className="text-xs">Rua</Label>
                  <Input value={rua} onChange={(e) => setRua(e.target.value)} placeholder="Rua" />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <Label className="text-xs">Complemento</Label>
                    <Input value={complemento} onChange={(e) => setComplemento(e.target.value)} placeholder="Apto, Bloco..." />
                  </div>
                  <div>
                    <Label className="text-xs">Bairro</Label>
                    <Input value={bairro} onChange={(e) => setBairro(e.target.value)} placeholder="Bairro" />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <Label className="text-xs">Cidade</Label>
                    <Input value={cidade} onChange={(e) => setCidade(e.target.value)} placeholder="Cidade" />
                  </div>
                  <div>
                    <Label className="text-xs">Estado</Label>
                    <Input value={estado} onChange={(e) => setEstado(e.target.value)} placeholder="UF" maxLength={2} />
                  </div>
                </div>
              </div>

              {/* Shipping info */}
              {frete !== null && (
                <div className="p-3 rounded-lg border bg-gray-50 flex items-center gap-3">
                  <Truck className="h-5 w-5 text-gray-500" />
                  <div className="flex-1">
                    <p className="text-sm font-medium">
                      Frete: {freteGratis ? (
                        <span className="text-green-600">GRÁTIS</span>
                      ) : (
                        <span style={{ color: corPrimaria }}>R$ {frete.toFixed(2)}</span>
                      )}
                    </p>
                    {freteInfo && <p className="text-xs text-gray-500">{freteInfo}</p>}
                  </div>
                </div>
              )}

              <div>
                <Label>Observações</Label>
                <Textarea value={observacao} onChange={(e) => setObservacao(e.target.value)} placeholder="Alguma observação?" rows={2} />
              </div>

              {/* Order summary */}
              <div className="p-3 rounded-lg border space-y-1" style={{ borderColor: `${corPrimaria}40` }}>
                <div className="flex justify-between text-sm text-gray-600">
                  <span>{items.length} itens</span>
                  <span>R$ {subtotal.toFixed(2)}</span>
                </div>
                {frete !== null && (
                  <div className="flex justify-between text-sm text-gray-600">
                    <span>Frete</span>
                    <span>{freteGratis ? 'Grátis' : `R$ ${totalFrete.toFixed(2)}`}</span>
                  </div>
                )}
                <div className="flex justify-between font-bold text-lg pt-1 border-t">
                  <span>Total</span>
                  <span style={{ color: corPrimaria }}>R$ {total.toFixed(2)}</span>
                </div>
              </div>

              <Button
                className="w-full text-white h-12 text-base font-semibold"
                style={{ backgroundColor: corPrimaria }}
                onClick={handleSubmit}
                disabled={!nome.trim() || !telefone.trim() || submitting}
              >
                {submitting ? (
                  <><Loader2 className="h-4 w-4 mr-2 animate-spin" /> Processando...</>
                ) : (
                  modoCompra === 'whatsapp' || modoCompra === 'ambos' ? 'Enviar via WhatsApp' : 'Confirmar Pedido'
                )}
              </Button>
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
};

export default CatalogoCheckout;
