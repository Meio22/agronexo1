import React, { useMemo, useState, useEffect } from 'react';
import ClientPageBand from '@/components/client/ClientPageBand';
import { cn } from '@/lib/utils';
import { useNavigate, useParams, useLocation } from 'react-router-dom';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Checkbox } from '@/components/ui/checkbox';
import { Skeleton } from '@/components/ui/skeleton';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';
import { useQueryClient } from '@tanstack/react-query';
import { useClientPortal } from '@/contexts/ClientPortalContext';
import { useClientContractData, formatCurrency } from '@/hooks/useClientContract';

export default function ClientNewRequest() {
  const { orgSlug } = useParams<{ orgSlug: string }>();
  const navigate = useNavigate();
  const location = useLocation();
  const queryClient = useQueryClient();
  const { contract, userId } = useClientPortal();
  const { data, isLoading } = useClientContractData();

  const [selected, setSelected] = useState<Record<string, string>>({});
  const [date, setDate] = useState('');
  const [pointId, setPointId] = useState<string>('');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    const suggested = location.state?.suggestedOrder;
    if (!Array.isArray(suggested) || !data) return;
    const values: Record<string, string> = {};
    for (const r of suggested) {
      const p = data.items.find(i => i.id === r.product_id);
      if (p && Number.isFinite(r.quantity) && r.quantity > 0) values[p.id] = String(Math.min(r.quantity, p.pending));
    }
    setSelected(values);
  }, [location.key, data]);

  const availableItems = useMemo(() => (data?.items || []).filter((i) => i.pending > 0), [data]);

  const total = useMemo(
    () =>
      availableItems.reduce((sum, i) => {
        const q = parseFloat(selected[i.id] || '0');
        return sum + (isNaN(q) ? 0 : q) * i.value_per_unit;
      }, 0),
    [selected, availableItems],
  );

  const toggle = (id: string, checked: boolean) =>
    setSelected((prev) => {
      const next = { ...prev };
      if (checked) next[id] = '';
      else delete next[id];
      return next;
    });

  const handleSubmit = async () => {
    const entries = Object.entries(selected)
      .map(([id, qty]) => {
        const item = availableItems.find((i) => i.id === id);
        return { item, qty: parseFloat(qty) };
      })
      .filter((e): e is { item: (typeof availableItems)[number]; qty: number } => !!e.item && !isNaN(e.qty) && e.qty > 0);

    if (!date) return toast.error('Informe a data desejada para a entrega.');
    if (entries.length === 0) return toast.error('Selecione ao menos um produto e informe a quantidade.');
    const excess = entries.find((e) => e.qty > e.item.pending);
    if (excess) return toast.error(`Quantidade de ${excess.item.product_type} excede o saldo disponível do contrato.`);

    if (!contract?.organization_id || !userId) return toast.error('Entre novamente para enviar o pedido.');
    setSaving(true);
    try {
      const { data: request, error } = await supabase
        .from('client_delivery_requests')
        .insert({
          organization_id: contract.organization_id,
          contract_id: contract.id,
          requested_by: userId,
          requested_date: date,
          delivery_point_id: pointId || null,
          notes: notes.trim() || null,
          status: 'requested',
        })
        .select('id')
        .single();
      if (error) throw error;

      const { error: itemsError } = await supabase.from('client_delivery_request_items').insert(
        entries.map((e) => ({
          request_id: request.id,
          contract_product_id: e.item.id,
          product_type: e.item.product_type,
          quantity: e.qty,
          unit: e.item.unit,
          value_per_unit: e.item.value_per_unit,
        })),
      );
      if (itemsError) throw itemsError;

      await queryClient.invalidateQueries({ queryKey: ['client-contract-data'] });
      toast.success('Pedido enviado! A cooperativa irá analisar sua solicitação.');
      navigate(`/${orgSlug}/cliente/pedidos`);
    } catch (err: any) {
      toast.error(err?.message || 'Não foi possível enviar o pedido.');
    } finally {
      setSaving(false);
    }
  };

  if (isLoading || !data) return <Skeleton className="h-96 w-full" />;

  const chosen = availableItems.filter((i) => i.id in selected && parseFloat(selected[i.id] || '0') > 0);
  const Step = ({ n, title, done, children }: { n: number; title: string; done?: boolean; children: React.ReactNode }) => (
    <Card>
      <CardHeader className="flex-row items-center gap-3 space-y-0 pb-3">
        <span className={cn('flex h-7 w-7 items-center justify-center rounded-full text-sm font-bold', done ? 'bg-success text-white' : 'bg-band text-band-foreground')}>{n}</span>
        <CardTitle className="text-base">{title}</CardTitle>
      </CardHeader>
      <CardContent>{children}</CardContent>
    </Card>
  );

  return (
    <div className="space-y-5">
      <ClientPageBand title="Solicitar entrega" subtitle="Escolha a data, os produtos e confira o total antes de enviar." />

      <Step n={1} title="Quando e onde entregar" done={!!date}>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="date">Data desejada</Label>
            <Input id="date" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label>Ponto de entrega</Label>
            <Select value={pointId} onValueChange={setPointId}>
              <SelectTrigger><SelectValue placeholder="Selecione (opcional)" /></SelectTrigger>
              <SelectContent>
                {(data.deliveryPoints as any[]).map((p) => (
                  <SelectItem key={p.id} value={p.id}>{p.name}{p.city ? ` — ${p.city}` : ''}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>
      </Step>

      <Step n={2} title="Produtos e quantidades" done={chosen.length > 0}>
        <div className="space-y-2">
          {availableItems.length === 0 && <p className="text-sm text-muted-foreground">Não há saldo pendente para solicitar neste contrato.</p>}
          {availableItems.map((i) => {
            const checked = i.id in selected;
            const over = checked && parseFloat(selected[i.id] || '0') > i.pending;
            return (
              <div key={i.id} className={cn('flex flex-wrap items-center gap-3 rounded-lg border p-3 transition-colors', checked && 'border-primary bg-info-soft/40')}>
                <Checkbox checked={checked} onCheckedChange={(c) => toggle(i.id, !!c)} id={`item-${i.id}`} />
                <label htmlFor={`item-${i.id}`} className="flex-1 min-w-[160px] cursor-pointer">
                  <span className="font-bold text-sm">{i.product_type}</span>
                  <span className="block text-xs text-muted-foreground">
                    Disponível: <b className="text-primary">{i.pending.toLocaleString('pt-BR')} {i.unit}</b> · {formatCurrency(i.value_per_unit)}/{i.unit}
                  </span>
                </label>
                {checked && (
                  <div className="flex items-center gap-2">
                    <Input type="number" min="0" step="0.01" max={i.pending} className={cn('w-28', over && 'border-destructive')} placeholder="Qtd"
                      value={selected[i.id]} onChange={(e) => setSelected((p) => ({ ...p, [i.id]: e.target.value }))} />
                    <span className="text-sm text-muted-foreground">{i.unit}</span>
                  </div>
                )}
                {over && <p className="w-full text-xs text-destructive">Acima do disponível no contrato.</p>}
              </div>
            );
          })}
        </div>
      </Step>

      <Step n={3} title="Revisar e enviar">
        <div className="space-y-4">
          {chosen.length > 0 ? (
            <div className="divide-y rounded-lg border">
              {chosen.map((i) => {
                const qn = parseFloat(selected[i.id]);
                return (
                  <div key={i.id} className="flex justify-between px-3 py-2 text-sm">
                    <span className="font-bold">{i.product_type}</span>
                    <span className="text-muted-foreground">{qn.toLocaleString('pt-BR')} {i.unit} · {formatCurrency(qn * i.value_per_unit)}</span>
                  </div>
                );
              })}
            </div>
          ) : <p className="text-sm text-muted-foreground">Selecione produtos no passo 2.</p>}
          <div className="space-y-1.5">
            <Label htmlFor="notes">Observações</Label>
            <Textarea id="notes" value={notes} onChange={(e) => setNotes(e.target.value)} rows={3} placeholder="Horário, acesso, contato no local..." />
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3 border-t pt-4">
            <p className="text-sm text-muted-foreground">Valor estimado <span className="ml-1 text-xl font-bold text-foreground">{formatCurrency(total)}</span></p>
            <Button size="lg" onClick={handleSubmit} disabled={saving || availableItems.length === 0}>
              {saving ? 'Enviando...' : 'Enviar pedido'}
            </Button>
          </div>
        </div>
      </Step>
    </div>
  );
}
