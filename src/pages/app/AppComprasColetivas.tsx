import { useEffect, useState } from 'react';
import MemberAppLayout from '@/components/app/MemberAppLayout';
import { useMemberAppApi } from '@/hooks/useMemberAppApi';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { ShoppingCart, Calendar, AlertCircle, CheckCircle2 } from 'lucide-react';
import { toast } from 'sonner';
import { brl, diasAte, PAGAMENTOS, prazoTexto, qtd } from '@/lib/compras';
import { todaySaoPaulo } from '@/lib/contractInForce';
import { dataBR } from '@/lib/vendas';

const STATUS_LABELS: Record<string, string> = {
  aberta: 'Aberta para adesão',
  encerrada: 'Adesões encerradas',
  cotando: 'Em cotação',
  fechada: 'Fornecedor definido',
  cancelada: 'Cancelada',
};

const STATUS_COLORS: Record<string, string> = {
  aberta: 'bg-emerald-100 text-emerald-700',
  encerrada: 'bg-amber-100 text-amber-700',
  cotando: 'bg-blue-100 text-blue-700',
  fechada: 'bg-primary/10 text-primary',
  cancelada: 'bg-destructive/10 text-destructive',
};

export default function AppComprasColetivas() {
  const { call } = useMemberAppApi();
  const [campaigns, setCampaigns] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState<any | null>(null);
  const [quantity, setQuantity] = useState('');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  const load = async () => {
    setLoading(true);
    try {
      const data = await call('campaigns');
      setCampaigns(data.campaigns || []);
    } catch (e: any) { toast.error(e.message); }
    setLoading(false);
  };

  useEffect(() => { load(); }, []);

  const openCampaign = (c: any) => {
    setSelected(c);
    setQuantity(c.my_adhesion?.quantity?.toString() || '');
    setNotes(c.my_adhesion?.notes || '');
  };

  const adhere = async () => {
    if (!selected) return;
    const q = Number(quantity);
    if (!q || q <= 0) { toast.error('Informe uma quantidade válida'); return; }
    if (selected.min_quantity && q < Number(selected.min_quantity)) {
      toast.error(`Quantidade mínima por cooperado: ${selected.min_quantity} ${selected.unit}`); return;
    }
    if (selected.max_quantity && q > Number(selected.max_quantity)) {
      toast.error(`Quantidade máxima por cooperado: ${selected.max_quantity} ${selected.unit}`); return;
    }
    setSaving(true);
    try {
      await call('adhesion', { method: 'POST', body: { campaign_id: selected.id, quantity: q, notes } });
      toast.success('Adesão confirmada!');
      setSelected(null);
      load();
    } catch (e: any) { toast.error(e.message); }
    setSaving(false);
  };

  const cancelAdhesion = async () => {
    if (!selected) return;
    if (!confirm('Cancelar sua adesão a esta campanha?')) return;
    setSaving(true);
    try {
      await call('adhesion', { method: 'DELETE', body: { campaign_id: selected.id } });
      toast.success('Adesão cancelada');
      setSelected(null);
      load();
    } catch (e: any) { toast.error(e.message); }
    setSaving(false);
  };

  const hoje = todaySaoPaulo();
  const noPrazo = (c: any) => c.status === 'aberta' && diasAte(c.ends_at, hoje) >= 0;
  const ativas = campaigns.filter(noPrazo);
  const minhas = campaigns.filter((c) => c.my_adhesion && !noPrazo(c));

  const rotulo = (c: any) => (c.status === 'aberta' && !noPrazo(c) ? 'Prazo encerrado' : STATUS_LABELS[c.status]);
  const pagamento = (a: any) => (a.payment_status === 'pago' ? 'Pago' : PAGAMENTOS.find((p) => p.id === a.payment_status)?.nome ?? '');

  return (
    <MemberAppLayout title="Compras Coletivas">
      {loading && <p className="text-sm text-muted-foreground">Carregando…</p>}

      {!loading && (
        <>
          {/* Vitrine */}
          {ativas.length === 0 ? (
            <Card><CardContent className="p-6 text-center text-muted-foreground">
              <ShoppingCart className="h-10 w-10 mx-auto mb-2 opacity-40" />
              <p className="text-sm">Nenhuma campanha aberta no momento</p>
            </CardContent></Card>
          ) : (
            <div className="space-y-3">
              {ativas.map((c) => {
                const goal = c.min_total_quantity ? Number(c.min_total_quantity) : 0;
                const pct = goal ? Math.min(100, (c.total_volume / goal) * 100) : 0;
                return (
                  <Card key={c.id} className="hover:shadow-md transition-shadow cursor-pointer" onClick={() => openCampaign(c)}>
                    <CardContent className="p-4 space-y-2">
                      {c.photo_url && (
                        <img src={c.photo_url} alt={c.name} className="w-full h-32 object-cover rounded-md" />
                      )}
                      <div className="flex items-start justify-between gap-2">
                        <div className="font-semibold">{c.name}</div>
                        {c.my_adhesion && (
                          <Badge className="bg-primary/10 text-primary flex items-center gap-1">
                            <CheckCircle2 className="h-3 w-3" /> Aderido
                          </Badge>
                        )}
                      </div>
                      {c.description && <p className="text-xs text-muted-foreground line-clamp-2">{c.description}</p>}
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-muted-foreground flex items-center gap-1">
                          <Calendar className="h-3 w-3" /> {prazoTexto(c.ends_at, hoje)}
                        </span>
                        {c.estimated_price && (
                          <span className="font-medium">Referência: {brl(Number(c.estimated_price))}/{c.unit}</span>
                        )}
                      </div>
                      <div className="bg-muted/50 rounded-md p-2 space-y-1.5">
                        {goal > 0 && (
                          <div>
                            <div className="flex justify-between text-xs text-muted-foreground mb-1">
                              <span>Meta total da compra</span>
                              <span>{c.total_volume} / {goal} {c.unit}</span>
                            </div>
                            <Progress value={pct} />
                          </div>
                        )}
                        {(c.min_quantity || c.max_quantity) && (
                          <div className="text-[11px] text-muted-foreground">
                            Por cooperado: {c.min_quantity ? `mín ${c.min_quantity}` : 'sem mínimo'} · {c.max_quantity ? `máx ${c.max_quantity}` : 'sem máximo'} {c.unit}
                          </div>
                        )}
                      </div>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          )}

          {/* Minhas adesões fora do aberto */}
          {minhas.length > 0 && (
            <>
              <div className="text-sm font-semibold mt-6 mb-2 text-muted-foreground">Minhas adesões anteriores</div>
              <div className="space-y-2">
                {minhas.map((c) => (
                  <Card key={c.id} className="cursor-pointer" onClick={() => openCampaign(c)}>
                    <CardContent className="p-3 flex items-center justify-between">
                      <div>
                        <div className="font-medium text-sm">{c.name}</div>
                        <div className="text-xs text-muted-foreground">
                          Sua quantidade: {qtd(Number(c.my_adhesion.quantity), c.unit)}
                          {c.my_adhesion.amount_due != null && ` · Sua parte: ${brl(Number(c.my_adhesion.amount_due))} · ${pagamento(c.my_adhesion)}`}
                        </div>
                      </div>
                      <Badge className={STATUS_COLORS[c.status]}>{rotulo(c)}</Badge>
                    </CardContent>
                  </Card>
                ))}
              </div>
            </>
          )}
        </>
      )}

      {/* Adhesion dialog */}
      <Dialog open={!!selected} onOpenChange={(o) => !o && setSelected(null)}>
        <DialogContent className="max-w-md">
          {selected && (
            <>
              <DialogHeader>
                <DialogTitle>{selected.name}</DialogTitle>
              </DialogHeader>
              {selected.photo_url && <img src={selected.photo_url} alt={selected.name} className="w-full h-40 object-cover rounded-md" />}
              {selected.description && <p className="text-sm text-muted-foreground">{selected.description}</p>}
              <div className="grid grid-cols-2 gap-3 text-sm">
                <div>
                  <div className="text-xs text-muted-foreground">Preço de referência</div>
                  <div className="font-medium">{selected.estimated_price ? `${brl(Number(selected.estimated_price))}/${selected.unit}` : '—'}</div>
                </div>
                <div>
                  <div className="text-xs text-muted-foreground">Encerra em</div>
                  <div className="font-medium">{dataBR(selected.ends_at)}</div>
                </div>
              </div>

              {(selected.min_quantity || selected.max_quantity || selected.min_total_quantity) && (
                <div className="bg-muted/50 rounded-md p-3 space-y-2 text-xs">
                  <div className="font-semibold text-foreground text-sm">Quantidades</div>
                  {(selected.min_quantity || selected.max_quantity) && (
                    <div className="text-muted-foreground">
                      Por cooperado: <span className="text-foreground">{selected.min_quantity ? `mín ${selected.min_quantity}` : 'sem mínimo'} · {selected.max_quantity ? `máx ${selected.max_quantity}` : 'sem máximo'} {selected.unit}</span>
                    </div>
                  )}
                  {selected.min_total_quantity && (
                    <div>
                      <div className="flex justify-between text-muted-foreground mb-1">
                        <span>Meta total da compra</span>
                        <span className="text-foreground">{selected.total_volume || 0} / {selected.min_total_quantity} {selected.unit}</span>
                      </div>
                      <Progress value={Math.min(100, ((selected.total_volume || 0) / Number(selected.min_total_quantity)) * 100)} />
                    </div>
                  )}
                </div>
              )}

              {noPrazo(selected) ? (
                <>
                  <div>
                    <label className="text-sm font-medium">Quantidade desejada ({selected.unit})</label>
                    <Input type="number" step="0.001" value={quantity} onChange={(e) => setQuantity(e.target.value)} />
                    {(selected.min_quantity || selected.max_quantity) && (
                      <p className="text-xs text-muted-foreground mt-1">
                        Permitido por cooperado: {selected.min_quantity ? `mín ${selected.min_quantity}` : 'sem mínimo'} · {selected.max_quantity ? `máx ${selected.max_quantity}` : 'sem máximo'} {selected.unit}
                      </p>
                    )}
                  </div>
                  <div>
                    <label className="text-sm font-medium">Observações</label>
                    <Textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={2} />
                  </div>
                  <div className="flex items-start gap-2 bg-amber-50 text-amber-900 text-xs p-3 rounded-md">
                    <AlertCircle className="h-4 w-4 flex-shrink-0 mt-0.5" />
                    <p>Sua adesão é um <strong>compromisso firme</strong>. Após o fechamento da campanha, a cooperativa irá negociar com fornecedores e você assume a aquisição na quantidade informada.</p>
                  </div>
                  <DialogFooter className="gap-2">
                    {selected.my_adhesion && (
                      <Button variant="destructive" onClick={cancelAdhesion} disabled={saving}>Cancelar adesão</Button>
                    )}
                    <Button onClick={adhere} disabled={saving}>
                      {selected.my_adhesion ? 'Atualizar' : 'Confirmar adesão'}
                    </Button>
                  </DialogFooter>
                </>
              ) : (
                <div className="space-y-2">
                  <Badge className={STATUS_COLORS[selected.status]}>{rotulo(selected)}</Badge>
                  {selected.my_adhesion && (
                    <div className="text-sm">Sua quantidade aderida: <strong>{qtd(Number(selected.my_adhesion.quantity), selected.unit)}</strong></div>
                  )}
                  {selected.my_adhesion?.amount_due != null && (
                    <dl className="grid grid-cols-2 gap-1 rounded-md bg-muted/50 p-3 text-sm [&_dd]:text-right [&_dd]:font-medium">
                      {selected.supplier && <><dt>Fornecedor</dt><dd>{selected.supplier.supplier_name}</dd></>}
                      <dt>Preço por {selected.unit}</dt><dd>{brl(Number(selected.final_price))}</dd>
                      {Number(selected.final_freight) > 0 && <><dt>Frete, dividido por todos</dt><dd>{brl(Number(selected.final_freight))}</dd></>}
                      {selected.supplier?.delivery_days != null && <><dt>Entrega</dt><dd>em até {selected.supplier.delivery_days} dias</dd></>}
                      <dt className="font-semibold">Sua parte</dt><dd>{brl(Number(selected.my_adhesion.amount_due))}</dd>
                      <dt>Pagamento</dt><dd>{pagamento(selected.my_adhesion)}{selected.my_adhesion.paid_at && ` em ${dataBR(selected.my_adhesion.paid_at)}`}</dd>
                    </dl>
                  )}
                </div>
              )}
            </>
          )}
        </DialogContent>
      </Dialog>
    </MemberAppLayout>
  );
}
