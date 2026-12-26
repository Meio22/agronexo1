import { useEffect, useState } from 'react';
// Layout is provided by ProtectedRoute
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';
import { Plus, Trash2, Download, Trophy, ShoppingCart } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { useOrganizationId } from '@/hooks/useOrganizationId';
import { useAuth } from '@/contexts/AuthContext';
import { toast } from 'sonner';
import { exportToXLSX } from '@/utils/xlsxExport';

type Campaign = any;
type Adhesion = any;
type Quote = any;

const UNIT_OPTIONS = ['Kg', 'Ton', 'Sacos', 'm³', 'Litros', 'Unidades', 'Horas'];

const STATUS_LABELS: Record<string, string> = {
  rascunho: 'Rascunho',
  aberta: 'Aberta',
  encerrada: 'Encerrada',
  cotando: 'Cotando',
  fechada: 'Fechada',
  cancelada: 'Cancelada',
};

const STATUS_COLORS: Record<string, string> = {
  rascunho: 'bg-muted text-muted-foreground',
  aberta: 'bg-emerald-100 text-emerald-700',
  encerrada: 'bg-amber-100 text-amber-700',
  cotando: 'bg-blue-100 text-blue-700',
  fechada: 'bg-primary/10 text-primary',
  cancelada: 'bg-destructive/10 text-destructive',
};

function emptyCampaign() {
  return {
    name: '',
    description: '',
    photo_url: '',
    unit: 'Unidades',
    estimated_price: '',
    min_quantity: '',
    max_quantity: '',
    min_total_quantity: '',
    starts_at: new Date().toISOString().slice(0, 10),
    ends_at: '',
    status: 'rascunho',
  };
}

export default function PurchaseCampaigns() {
  const orgId = useOrganizationId();
  const { user } = useAuth();
  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [loading, setLoading] = useState(true);
  const [formOpen, setFormOpen] = useState(false);
  const [form, setForm] = useState<any>(emptyCampaign());
  const [editingId, setEditingId] = useState<string | null>(null);
  const [selected, setSelected] = useState<Campaign | null>(null);
  const [adhesions, setAdhesions] = useState<Adhesion[]>([]);
  const [quotes, setQuotes] = useState<Quote[]>([]);
  const [quoteForm, setQuoteForm] = useState({
    supplier_name: '', supplier_contact: '', unit_price: '', delivery_days: '', payment_terms: '', notes: '',
  });

  const load = async () => {
    if (!orgId) return;
    setLoading(true);
    const { data, error } = await (supabase as any)
      .from('purchase_campaigns')
      .select('*')
      .eq('organization_id', orgId)
      .order('created_at', { ascending: false });
    if (error) toast.error(error.message);
    setCampaigns(data || []);
    setLoading(false);
  };

  useEffect(() => { load(); }, [orgId]);

  const openCreate = () => { setForm(emptyCampaign()); setEditingId(null); setFormOpen(true); };

  const openEdit = (c: Campaign) => {
    setForm({
      name: c.name, description: c.description || '', photo_url: c.photo_url || '',
      unit: c.unit, estimated_price: c.estimated_price ?? '', min_quantity: c.min_quantity ?? '',
      max_quantity: c.max_quantity ?? '', min_total_quantity: c.min_total_quantity ?? '',
      starts_at: c.starts_at, ends_at: c.ends_at, status: c.status,
    });
    setEditingId(c.id);
    setFormOpen(true);
  };

  const save = async () => {
    if (!orgId) return;
    if (!form.name || !form.starts_at || !form.ends_at) {
      toast.error('Preencha nome e datas');
      return;
    }
    const payload: any = {
      organization_id: orgId,
      name: form.name,
      description: form.description || null,
      photo_url: form.photo_url || null,
      unit: form.unit || 'Unidades',
      estimated_price: form.estimated_price === '' ? null : Number(form.estimated_price),
      min_quantity: form.min_quantity === '' ? null : Number(form.min_quantity),
      max_quantity: form.max_quantity === '' ? null : Number(form.max_quantity),
      min_total_quantity: form.min_total_quantity === '' ? null : Number(form.min_total_quantity),
      starts_at: form.starts_at,
      ends_at: form.ends_at,
      status: form.status,
    };
    if (!editingId) payload.created_by = user?.id ?? null;

    const res = editingId
      ? await (supabase as any).from('purchase_campaigns').update(payload).eq('id', editingId)
      : await (supabase as any).from('purchase_campaigns').insert(payload);

    if (res.error) { toast.error(res.error.message); return; }
    toast.success(editingId ? 'Campanha atualizada' : 'Campanha criada');
    setFormOpen(false);
    load();
  };

  const remove = async (id: string) => {
    if (!confirm('Excluir esta campanha?')) return;
    const { error } = await (supabase as any).from('purchase_campaigns').delete().eq('id', id);
    if (error) { toast.error(error.message); return; }
    toast.success('Campanha excluída');
    load();
  };

  const openDetail = async (c: Campaign) => {
    setSelected(c);
    const [adh, qts] = await Promise.all([
      (supabase as any).from('purchase_campaign_adhesions')
        .select('id, quantity, notes, created_at, members(id, name, cpf, whatsapp, registration_number)')
        .eq('campaign_id', c.id)
        .order('created_at', { ascending: true }),
      (supabase as any).from('purchase_campaign_quotes')
        .select('*')
        .eq('campaign_id', c.id)
        .order('unit_price', { ascending: true }),
    ]);
    setAdhesions(adh.data || []);
    setQuotes(qts.data || []);
  };

  const refreshDetail = async () => { if (selected) openDetail(selected); };

  const changeStatus = async (status: string) => {
    if (!selected) return;
    const { error } = await (supabase as any).from('purchase_campaigns')
      .update({ status }).eq('id', selected.id);
    if (error) { toast.error(error.message); return; }
    toast.success('Status atualizado');
    setSelected({ ...selected, status });
    load();
  };

  const addQuote = async () => {
    if (!selected || !orgId) return;
    if (!quoteForm.supplier_name || !quoteForm.unit_price) {
      toast.error('Informe fornecedor e preço');
      return;
    }
    const { error } = await (supabase as any).from('purchase_campaign_quotes').insert({
      campaign_id: selected.id,
      organization_id: orgId,
      supplier_name: quoteForm.supplier_name,
      supplier_contact: quoteForm.supplier_contact || null,
      unit_price: Number(quoteForm.unit_price),
      delivery_days: quoteForm.delivery_days ? Number(quoteForm.delivery_days) : null,
      payment_terms: quoteForm.payment_terms || null,
      notes: quoteForm.notes || null,
    });
    if (error) { toast.error(error.message); return; }
    setQuoteForm({ supplier_name: '', supplier_contact: '', unit_price: '', delivery_days: '', payment_terms: '', notes: '' });
    toast.success('Cotação adicionada');
    refreshDetail();
  };

  const removeQuote = async (id: string) => {
    if (!confirm('Excluir cotação?')) return;
    const { error } = await (supabase as any).from('purchase_campaign_quotes').delete().eq('id', id);
    if (error) { toast.error(error.message); return; }
    refreshDetail();
  };

  const markWinner = async (q: Quote) => {
    if (!selected) return;
    if (!confirm(`Marcar ${q.supplier_name} como vencedora e fechar a campanha?`)) return;
    // Unset previous winners
    await (supabase as any).from('purchase_campaign_quotes')
      .update({ is_winner: false }).eq('campaign_id', selected.id);
    await (supabase as any).from('purchase_campaign_quotes')
      .update({ is_winner: true }).eq('id', q.id);
    await (supabase as any).from('purchase_campaigns')
      .update({ status: 'fechada', final_price: q.unit_price, winning_quote_id: q.id })
      .eq('id', selected.id);
    toast.success('Campanha fechada com fornecedor vencedor');
    setSelected({ ...selected, status: 'fechada', final_price: q.unit_price, winning_quote_id: q.id });
    refreshDetail();
    load();
  };

  const exportConsolidation = () => {
    if (!selected) return;
    const rows = adhesions.map((a) => ({
      member: a.members?.name || '-',
      registration: a.members?.registration_number || '-',
      cpf: a.members?.cpf || '-',
      whatsapp: a.members?.whatsapp || '-',
      quantity: Number(a.quantity || 0),
      notes: a.notes || '',
    }));
    exportToXLSX({
      title: `Consolidação — ${selected.name}`,
      filename: `consolidacao-${selected.name.replace(/\s+/g, '-').toLowerCase()}`,
      columns: [
        { header: 'Cooperado', dataKey: 'member', width: 30 },
        { header: 'Matrícula', dataKey: 'registration', width: 12 },
        { header: 'CPF', dataKey: 'cpf', width: 16 },
        { header: 'WhatsApp', dataKey: 'whatsapp', width: 16 },
        { header: `Quantidade (${selected.unit})`, dataKey: 'quantity', width: 18, type: 'number' },
        { header: 'Observações', dataKey: 'notes', width: 30 },
      ],
      data: rows,
    });
  };

  const totalVolume = adhesions.reduce((sum, a) => sum + Number(a.quantity || 0), 0);
  const targetMin = selected?.min_total_quantity ? Number(selected.min_total_quantity) : 0;
  const minPct = targetMin > 0 ? Math.min(100, (totalVolume / targetMin) * 100) : 0;
  const totalEstimated = selected?.estimated_price && targetMin
    ? Number(selected.estimated_price) * targetMin
    : 0;

  return (
    <>
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold flex items-center gap-2">
              <ShoppingCart className="h-6 w-6" /> Compras Coletivas
            </h1>
            <p className="text-sm text-muted-foreground">Crie campanhas e consolide a demanda dos cooperados</p>
          </div>
          <Button onClick={openCreate}><Plus className="h-4 w-4 mr-2" /> Nova campanha</Button>
        </div>

        <Card>
          <CardContent className="p-0">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Campanha</TableHead>
                  <TableHead>Período</TableHead>
                  <TableHead>Quantidades</TableHead>
                  <TableHead>Preço por unidade</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Ações</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {loading && (
                  <TableRow><TableCell colSpan={6} className="text-center text-muted-foreground py-8">Carregando…</TableCell></TableRow>
                )}
                {!loading && campaigns.length === 0 && (
                  <TableRow><TableCell colSpan={6} className="text-center text-muted-foreground py-8">Nenhuma campanha criada</TableCell></TableRow>
                )}
                {campaigns.map((c) => (
                  <TableRow key={c.id} className="cursor-pointer" onClick={() => openDetail(c)}>
                    <TableCell>
                      <div className="font-medium">{c.name}</div>
                      <div className="text-xs text-muted-foreground line-clamp-1">{c.description}</div>
                    </TableCell>
                    <TableCell className="text-sm">
                      {new Date(c.starts_at).toLocaleDateString('pt-BR')} → {new Date(c.ends_at).toLocaleDateString('pt-BR')}
                    </TableCell>
                    <TableCell className="text-xs">
                      <div>Por cooperado: {c.min_quantity ? `mín ${c.min_quantity}` : '—'} · {c.max_quantity ? `máx ${c.max_quantity}` : '—'} {c.unit}</div>
                      <div className="text-muted-foreground">Meta total: {c.min_total_quantity ? `${c.min_total_quantity} ${c.unit}` : '—'}</div>
                    </TableCell>
                    <TableCell>{c.estimated_price ? `R$ ${Number(c.estimated_price).toFixed(2)} / ${c.unit}` : '-'}</TableCell>
                    <TableCell>
                      <Badge className={STATUS_COLORS[c.status]}>{STATUS_LABELS[c.status]}</Badge>
                    </TableCell>
                    <TableCell className="text-right" onClick={(e) => e.stopPropagation()}>
                      <Button size="sm" variant="ghost" onClick={() => openEdit(c)}>Editar</Button>
                      <Button size="sm" variant="ghost" onClick={() => remove(c.id)}><Trash2 className="h-4 w-4" /></Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      </div>

      {/* Create / Edit Dialog */}
      <Dialog open={formOpen} onOpenChange={setFormOpen}>
        <DialogContent className="max-w-3xl w-[95vw] max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{editingId ? 'Editar campanha' : 'Nova campanha'}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-3">
              <h4 className="text-sm font-semibold text-muted-foreground uppercase tracking-wide">Informações da campanha</h4>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="col-span-2">
                  <Label>Nome *</Label>
                  <Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
                </div>
                <div className="col-span-2">
                  <Label>Descrição</Label>
                  <Textarea value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
                </div>
                <div className="col-span-2">
                  <Label>URL da foto</Label>
                  <Input value={form.photo_url} onChange={(e) => setForm({ ...form, photo_url: e.target.value })} placeholder="https://..." />
                </div>
                <div>
                  <Label>Unidade</Label>
                  <Select value={form.unit} onValueChange={(v) => setForm({ ...form, unit: v })}>
                    <SelectTrigger><SelectValue placeholder="Selecione" /></SelectTrigger>
                    <SelectContent>
                      {UNIT_OPTIONS.map((u) => <SelectItem key={u} value={u}>{u}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
                <div>
                  <Label>Status</Label>
                  <Select value={form.status} onValueChange={(v) => setForm({ ...form, status: v })}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {Object.entries(STATUS_LABELS).map(([k, v]) => <SelectItem key={k} value={k}>{v}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
                <p className="col-span-2 text-xs text-muted-foreground -mt-1">Cooperados só veem campanhas com status "Aberta" para aderir.</p>
              </div>
            </div>

            <div className="space-y-3 border-t pt-4">
              <h4 className="text-sm font-semibold text-muted-foreground uppercase tracking-wide">Quantidades</h4>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <Label>Mínima por cooperado</Label>
                  <Input type="number" step="0.001" value={form.min_quantity} onChange={(e) => setForm({ ...form, min_quantity: e.target.value })} />
                </div>
                <div>
                  <Label>Máxima por cooperado</Label>
                  <Input type="number" step="0.001" value={form.max_quantity} onChange={(e) => setForm({ ...form, max_quantity: e.target.value })} />
                </div>
                <div className="col-span-2">
                  <Label>Mínima total da compra</Label>
                  <Input type="number" step="0.001" value={form.min_total_quantity} onChange={(e) => setForm({ ...form, min_total_quantity: e.target.value })} placeholder="Meta para a compra acontecer" />
                </div>
              </div>
            </div>

            <div className="space-y-3 border-t pt-4">
              <h4 className="text-sm font-semibold text-muted-foreground uppercase tracking-wide">Preços</h4>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <Label>Preço por unidade (R$)</Label>
                  <Input type="number" step="0.01" value={form.estimated_price} onChange={(e) => setForm({ ...form, estimated_price: e.target.value })} />
                </div>
                <div>
                  <Label>Preço total estimado mínimo</Label>
                  <Input
                    readOnly
                    value={
                      form.estimated_price && form.min_total_quantity
                        ? `R$ ${(Number(form.estimated_price) * Number(form.min_total_quantity)).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
                        : '—'
                    }
                    className="bg-muted"
                  />
                </div>
              </div>
            </div>

            <div className="space-y-3 border-t pt-4">
              <h4 className="text-sm font-semibold text-muted-foreground uppercase tracking-wide">Período</h4>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <Label>Início *</Label>
                  <Input type="date" value={form.starts_at} onChange={(e) => setForm({ ...form, starts_at: e.target.value })} />
                </div>
                <div>
                  <Label>Encerramento *</Label>
                  <Input type="date" value={form.ends_at} onChange={(e) => setForm({ ...form, ends_at: e.target.value })} />
                </div>
              </div>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setFormOpen(false)}>Cancelar</Button>
            <Button onClick={save}>{editingId ? 'Salvar' : 'Criar'}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Detail dialog */}
      <Dialog open={!!selected} onOpenChange={(o) => !o && setSelected(null)}>
        <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto">
          {selected && (
            <>
              <DialogHeader>
                <DialogTitle className="flex items-center gap-2">
                  {selected.name}
                  <Badge className={STATUS_COLORS[selected.status]}>{STATUS_LABELS[selected.status]}</Badge>
                </DialogTitle>
              </DialogHeader>

              <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-4">
                <Card><CardContent className="p-4">
                  <div className="text-xs text-muted-foreground">Cooperados aderidos</div>
                  <div className="text-2xl font-bold">{adhesions.length}</div>
                </CardContent></Card>
                <Card><CardContent className="p-4">
                  <div className="text-xs text-muted-foreground">Volume consolidado</div>
                  <div className="text-2xl font-bold">{totalVolume} <span className="text-base font-normal">{selected.unit}</span></div>
                </CardContent></Card>
                <Card><CardContent className="p-4">
                  <div className="text-xs text-muted-foreground">Meta mínima total</div>
                  <div className="text-2xl font-bold">{targetMin || '—'} <span className="text-base font-normal">{targetMin ? selected.unit : ''}</span></div>
                  {targetMin > 0 && <Progress value={minPct} className="mt-2" />}
                </CardContent></Card>
                <Card><CardContent className="p-4">
                  <div className="text-xs text-muted-foreground">Preço total estimado</div>
                  <div className="text-2xl font-bold">
                    {totalEstimated ? `R$ ${totalEstimated.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` : '—'}
                  </div>
                  {selected.estimated_price && (
                    <div className="text-xs text-muted-foreground mt-1">R$ {Number(selected.estimated_price).toFixed(2)}/{selected.unit}</div>
                  )}
                </CardContent></Card>
              </div>

              <div className="flex gap-2 mb-4 flex-wrap">
                {selected.status === 'rascunho' && <Button size="sm" onClick={() => changeStatus('aberta')}>Abrir campanha</Button>}
                {selected.status === 'aberta' && <Button size="sm" onClick={() => changeStatus('encerrada')}>Encerrar adesões</Button>}
                {(selected.status === 'encerrada' || selected.status === 'aberta') && <Button size="sm" variant="outline" onClick={() => changeStatus('cotando')}>Marcar como cotando</Button>}
                {selected.status !== 'cancelada' && selected.status !== 'fechada' && (
                  <Button size="sm" variant="outline" onClick={() => changeStatus('cancelada')}>Cancelar campanha</Button>
                )}
                <Button size="sm" variant="outline" onClick={exportConsolidation}>
                  <Download className="h-4 w-4 mr-1" /> Exportar consolidação
                </Button>
              </div>

              <Tabs defaultValue="adesoes">
                <TabsList>
                  <TabsTrigger value="adesoes">Adesões ({adhesions.length})</TabsTrigger>
                  <TabsTrigger value="cotacoes">Cotações ({quotes.length})</TabsTrigger>
                </TabsList>

                <TabsContent value="adesoes">
                  <Table>
                    <TableHeader><TableRow>
                      <TableHead>Cooperado</TableHead>
                      <TableHead>Matrícula</TableHead>
                      <TableHead>WhatsApp</TableHead>
                      <TableHead>Quantidade</TableHead>
                      <TableHead>Observações</TableHead>
                    </TableRow></TableHeader>
                    <TableBody>
                      {adhesions.length === 0 && <TableRow><TableCell colSpan={5} className="text-center text-muted-foreground py-4">Nenhuma adesão ainda</TableCell></TableRow>}
                      {adhesions.map((a) => (
                        <TableRow key={a.id}>
                          <TableCell>{a.members?.name}</TableCell>
                          <TableCell>{a.members?.registration_number || '-'}</TableCell>
                          <TableCell>{a.members?.whatsapp || '-'}</TableCell>
                          <TableCell>{a.quantity} {selected.unit}</TableCell>
                          <TableCell className="text-sm text-muted-foreground">{a.notes || '-'}</TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </TabsContent>

                <TabsContent value="cotacoes" className="space-y-4">
                  <Card>
                    <CardHeader><CardTitle className="text-sm">Nova cotação</CardTitle></CardHeader>
                    <CardContent className="grid grid-cols-2 gap-2">
                      <Input placeholder="Fornecedor *" value={quoteForm.supplier_name} onChange={(e) => setQuoteForm({ ...quoteForm, supplier_name: e.target.value })} />
                      <Input placeholder="Contato" value={quoteForm.supplier_contact} onChange={(e) => setQuoteForm({ ...quoteForm, supplier_contact: e.target.value })} />
                      <Input type="number" step="0.01" placeholder="Preço unitário *" value={quoteForm.unit_price} onChange={(e) => setQuoteForm({ ...quoteForm, unit_price: e.target.value })} />
                      <Input type="number" placeholder="Prazo (dias)" value={quoteForm.delivery_days} onChange={(e) => setQuoteForm({ ...quoteForm, delivery_days: e.target.value })} />
                      <Input className="col-span-2" placeholder="Condições de pagamento" value={quoteForm.payment_terms} onChange={(e) => setQuoteForm({ ...quoteForm, payment_terms: e.target.value })} />
                      <Textarea className="col-span-2" placeholder="Observações" value={quoteForm.notes} onChange={(e) => setQuoteForm({ ...quoteForm, notes: e.target.value })} />
                      <Button className="col-span-2" onClick={addQuote}><Plus className="h-4 w-4 mr-2" /> Adicionar cotação</Button>
                    </CardContent>
                  </Card>

                  <Table>
                    <TableHeader><TableRow>
                      <TableHead>Fornecedor</TableHead>
                      <TableHead>Preço</TableHead>
                      <TableHead>Prazo</TableHead>
                      <TableHead>Pagamento</TableHead>
                      <TableHead className="text-right">Ações</TableHead>
                    </TableRow></TableHeader>
                    <TableBody>
                      {quotes.length === 0 && <TableRow><TableCell colSpan={5} className="text-center text-muted-foreground py-4">Nenhuma cotação registrada</TableCell></TableRow>}
                      {quotes.map((q) => (
                        <TableRow key={q.id} className={q.is_winner ? 'bg-primary/5' : ''}>
                          <TableCell>
                            <div className="font-medium flex items-center gap-2">
                              {q.supplier_name}
                              {q.is_winner && <Trophy className="h-4 w-4 text-amber-500" />}
                            </div>
                            <div className="text-xs text-muted-foreground">{q.supplier_contact}</div>
                          </TableCell>
                          <TableCell>R$ {Number(q.unit_price).toFixed(2)}</TableCell>
                          <TableCell>{q.delivery_days ? `${q.delivery_days} dias` : '-'}</TableCell>
                          <TableCell className="text-sm">{q.payment_terms || '-'}</TableCell>
                          <TableCell className="text-right">
                            {!q.is_winner && selected.status !== 'fechada' && (
                              <Button size="sm" variant="outline" onClick={() => markWinner(q)}>
                                <Trophy className="h-4 w-4 mr-1" /> Vencedora
                              </Button>
                            )}
                            <Button size="sm" variant="ghost" onClick={() => removeQuote(q.id)}><Trash2 className="h-4 w-4" /></Button>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </TabsContent>
              </Tabs>
            </>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
