import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Progress } from '@/components/ui/progress';
import { StatusPill } from '@/components/ui/StatusPill';
import { Plus, ShoppingCart } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { useOrganizationId } from '@/hooks/useOrganizationId';
import { useToast } from '@/hooks/use-toast';
import { compras, useCompras, useGravarCompra, type CompraLista } from '@/hooks/useCompras';
import { CompraDetalhe } from '@/components/purchases/CompraDetalhe';
import { CompraFormDialog } from '@/components/purchases/CompraFormDialog';
import { brl, economia, ETAPAS_COMPRA, etapaDe, prazoTexto, qtd, situacaoCompra, volumeDe, type EtapaCompra } from '@/lib/compras';
import { dataBR } from '@/lib/vendas';
import { todaySaoPaulo } from '@/lib/contractInForce';
import { cn } from '@/lib/utils';

export default function PurchaseCampaigns() {
  const orgId = useOrganizationId();
  const { user } = useAuth();
  const { toast } = useToast();
  const { data: lista, isError, refetch } = useCompras(orgId);
  const gravar = useGravarCompra();
  const [params, setParams] = useSearchParams();
  const [filtro, setFiltro] = useState<EtapaCompra | null>(null);
  const [form, setForm] = useState<{ compra: CompraLista | null } | null>(null);

  const todas = lista ?? [], aberta = todas.find((c) => c.id === params.get('compra'));
  const abrir = (id: string | null) => { setParams(id ? { compra: id } : {}); window.scrollTo(0, 0); };
  const eco = (c: CompraLista) => (etapaDe(c.status) === 'definida' ? economia(c.estimated_price, volumeDe(c.purchase_campaign_adhesions), Number(c.final_total)) : null);
  const resumo = (e: EtapaCompra, cs: CompraLista[]) => {
    if (e === 'adesao') { const n = cs.reduce((s, c) => s + c.purchase_campaign_adhesions.length, 0); return `${n} ${n === 1 ? 'adesão' : 'adesões'} até agora`; }
    return e === 'orcamento' ? 'aguardando orçamentos ou escolha' : `economia de ${brl(cs.reduce((s, c) => s + (eco(c) ?? 0), 0))}`;
  };
  const excluir = async (c: CompraLista) => {
    if (!confirm(`Excluir a compra "${c.name}", com as adesões e os orçamentos? Não dá para desfazer.`)) return;
    try { await gravar.mutateAsync(() => compras.excluir(c.id)); toast({ title: 'Compra excluída' }); abrir(null); } catch (e) { toast({ title: 'Não foi possível excluir', description: (e as Error).message, variant: 'destructive' }); }
  };
  const visiveis = todas.filter((c) => !filtro || etapaDe(c.status) === filtro);

  return (
    <>
      {aberta ? (
        <CompraDetalhe key={aberta.id} compra={aberta} onBack={() => abrir(null)} onEdit={() => setForm({ compra: aberta })} onDelete={() => void excluir(aberta)} />
      ) : (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h1 className="flex items-center gap-2 text-2xl font-bold"><ShoppingCart className="h-6 w-6" /> Compras coletivas</h1>
              <p className="text-sm text-muted-foreground">Junte a demanda de insumos dos cooperados para comprar em volume e pagar menos.</p>
            </div>
            <Button disabled={!orgId} onClick={() => setForm({ compra: null })}><Plus className="mr-2 h-4 w-4" /> Nova compra coletiva</Button>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            {ETAPAS_COMPRA.map((e) => {
              const cs = todas.filter((c) => etapaDe(c.status) === e.id), on = filtro === e.id;
              return (
                <button key={e.id} type="button" aria-pressed={on} onClick={() => setFiltro(on ? null : e.id)} className={cn('rounded-lg border bg-card p-4 text-left transition-colors hover:border-primary', on && 'border-primary ring-1 ring-primary')}>
                  <span className="text-sm text-muted-foreground">{e.nome}</span><span className="block text-2xl font-bold">{cs.length}</span><span className="text-xs text-muted-foreground">{resumo(e.id, cs)}</span>
                </button>
              );
            })}
          </div>

          {isError ? <p role="alert" className="text-sm text-destructive">Não foi possível carregar as compras. <Button variant="link" className="h-auto p-0" onClick={() => void refetch()}>Tentar de novo</Button></p>
            : !lista ? <p className="text-sm text-muted-foreground">Carregando...</p>
            : !visiveis.length ? <p className="py-8 text-center text-sm text-muted-foreground">{filtro ? 'Nenhuma compra nesta etapa.' : 'Nenhuma compra coletiva ainda. Clique em Nova compra coletiva para começar.'}</p>
            : (
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
                {visiveis.map((c) => {
                  const v = volumeDe(c.purchase_campaign_adhesions), meta = Number(c.min_total_quantity) || 0, sit = situacaoCompra(c.status), e = eco(c);
                  return (
                    <Card key={c.id} className="relative transition-shadow focus-within:ring-2 focus-within:ring-ring hover:shadow-md">
                      <CardContent className="space-y-3 p-4">
                        <div className="flex items-start justify-between gap-2">
                          <h2 className="font-semibold"><button type="button" className="text-left outline-none after:absolute after:inset-0" onClick={() => abrir(c.id)}>{c.name}</button></h2>
                          <StatusPill tone={sit.tone}>{sit.texto}</StatusPill>
                        </div>
                        {c.description && <p className="line-clamp-2 text-sm text-muted-foreground">{c.description}</p>}
                        <div className="space-y-1 text-sm">
                          <div className="flex justify-between"><span className="text-muted-foreground">Volume somado</span><b>{qtd(v, meta ? undefined : c.unit)}{meta > 0 && ` de ${qtd(meta, c.unit)}`}</b></div>
                          {meta > 0 && <Progress className="h-2" value={Math.min(100, (v / meta) * 100)} aria-label="Volume em relação à meta" />}
                        </div>
                        <dl className="grid grid-cols-2 gap-x-2 gap-y-1 text-sm [&_dd]:text-right [&_dt]:text-muted-foreground">
                          <dt>Cooperados</dt><dd>{c.purchase_campaign_adhesions.length}</dd>
                          <dt>Prazo</dt><dd title={dataBR(c.ends_at)}>{c.status === 'aberta' ? prazoTexto(c.ends_at, todaySaoPaulo()) : dataBR(c.ends_at)}</dd>
                          {e !== null ? <><dt>Economia</dt><dd>{brl(e)}</dd></> : <><dt>Orçamentos</dt><dd>{c.purchase_campaign_quotes.length}</dd></>}
                        </dl>
                      </CardContent>
                    </Card>
                  );
                })}
              </div>
            )}
        </div>
      )}
      {form && orgId && <CompraFormDialog compra={form.compra} temAdesao={!!form.compra?.purchase_campaign_adhesions.length} org={orgId} usuario={user?.id ?? null} onClose={() => setForm(null)} onCreated={abrir} />}
    </>
  );
}
