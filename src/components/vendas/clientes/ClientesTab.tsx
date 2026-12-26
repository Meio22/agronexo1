import React, { useMemo, useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Textarea } from '@/components/ui/textarea';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { useToast } from '@/hooks/use-toast';
import { useOrganizationId } from '@/hooks/useOrganizationId';
import { supabase } from '@/integrations/supabase/client';
import type { TablesInsert } from '@/integrations/supabase/types';
import { Loader2, Pencil, Plus, Search, Trash2, UserPlus } from 'lucide-react';
import { unificarClientes, ClienteUnificado, PedidoCliente, OrigemCliente } from '@/lib/clientes';

const empty = {
  id: '', nome: '', documento_tipo: 'cpf', documento: '', ie: '', telefone: '', email: '',
  logradouro: '', numero: '', complemento: '', bairro: '', municipio: '', uf: '', cep: '', observacoes: '',
};
type Form = typeof empty;

const ORIGEM_LABEL: Record<OrigemCliente, string> = { cadastro: 'Cadastro', catalogo: 'Catálogo', whatsapp: 'WhatsApp' };
const brl = (v: number) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const data = (s: string | null) => (s ? new Date(s).toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' }) : '—');

const ClientesTab: React.FC = () => {
  const organizationId = useOrganizationId();
  const { toast } = useToast();
  const qc = useQueryClient();
  const [search, setSearch] = useState('');
  const [origem, setOrigem] = useState<'todas' | OrigemCliente>('todas');
  const [formOpen, setFormOpen] = useState(false);
  const [form, setForm] = useState<Form>({ ...empty });
  const [detalhe, setDetalhe] = useState<ClienteUnificado | null>(null);

  const query = useQuery({
    queryKey: ['vendas-clientes', organizationId],
    enabled: !!organizationId,
    queryFn: async () => {
      const [cad, cat, wpp] = await Promise.all([
        supabase.from('nfe_destinatarios').select('*').eq('organization_id', organizationId!).order('nome'),
        supabase.from('pedidos_catalogo').select('id, cliente_nome, cliente_telefone, total, status, created_at').eq('organization_id', organizationId!),
        supabase.from('pedidos_whatsapp').select('id, cliente_nome, cliente_telefone, total, status, created_at').eq('organization_id', organizationId!),
      ]);
      const err = cad.error || cat.error || wpp.error;
      if (err) throw err;
      const pedidos: PedidoCliente[] = [
        ...(cat.data || []).map((p) => ({ ...p, origem: 'catalogo' as const })),
        ...(wpp.data || []).map((p) => ({ ...p, origem: 'whatsapp' as const })),
      ];
      return unificarClientes(cad.data || [], pedidos);
    },
  });

  const filtrados = useMemo(() => {
    const q = search.trim().toLowerCase();
    const qd = q.replace(/\D/g, '');
    return (query.data || []).filter((c) => {
      if (origem !== 'todas' && !c.origens.includes(origem)) return false;
      if (!q) return true;
      return c.nome.toLowerCase().includes(q)
        || (qd && ((c.telefone || '').replace(/\D/g, '').includes(qd) || (c.documento || '').replace(/\D/g, '').includes(qd)));
    });
  }, [query.data, search, origem]);

  const salvar = useMutation({
    mutationFn: async (f: Form) => {
      const payload: Record<string, string | null> = { ...f };
      delete payload.id;
      Object.keys(payload).forEach((k) => {
        if (typeof payload[k] === 'string' && (payload[k] as string).trim() === '') payload[k] = null;
      });
      const row = { ...payload, nome: f.nome.trim(), documento_tipo: f.documento_tipo, organization_id: organizationId! } as TablesInsert<'nfe_destinatarios'>;
      const res = f.id
        ? await supabase.from('nfe_destinatarios').update(row).eq('id', f.id)
        : await supabase.from('nfe_destinatarios').insert(row);
      if (res.error) throw res.error;
    },
    onSuccess: () => {
      toast({ title: 'Cliente salvo' });
      setFormOpen(false);
      setDetalhe(null);
      qc.invalidateQueries({ queryKey: ['vendas-clientes'] });
    },
    onError: (e: Error) => toast({ title: 'Erro ao salvar', description: e.message, variant: 'destructive' }),
  });

  const excluir = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('nfe_destinatarios').delete().eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => {
      toast({ title: 'Cadastro excluído' });
      setDetalhe(null);
      qc.invalidateQueries({ queryKey: ['vendas-clientes'] });
    },
    onError: (e: Error) => toast({ title: 'Erro ao excluir', description: e.message, variant: 'destructive' }),
  });

  const abrirForm = (c?: ClienteUnificado) => {
    if (c?.cadastro) {
      const r = c.cadastro as Record<string, unknown>;
      const f = { ...empty };
      (Object.keys(empty) as (keyof Form)[]).forEach((k) => { f[k] = (r[k] as string) ?? ''; });
      setForm(f);
    } else if (c) {
      setForm({ ...empty, nome: c.nome === 'Sem nome' ? '' : c.nome, telefone: c.telefone || '' });
    } else {
      setForm({ ...empty });
    }
    setFormOpen(true);
  };

  const field = (key: keyof Form, label: string, className = '') => (
    <div className={`space-y-2 ${className}`}>
      <Label htmlFor={`cli-${key}`}>{label}</Label>
      <Input id={`cli-${key}`} value={form[key]} onChange={(e) => setForm({ ...form, [key]: e.target.value })} />
    </div>
  );

  return (
    <Card>
      <CardHeader>
        <CardTitle>Clientes</CardTitle>
        <CardDescription>Clientes cadastrados e quem já comprou pelo catálogo ou WhatsApp.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="flex flex-wrap gap-2 items-center">
          <div className="relative flex-1 min-w-[220px]">
            <Search className="absolute left-2 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input className="pl-8" placeholder="Buscar por nome, telefone ou documento..." value={search} onChange={(e) => setSearch(e.target.value)} />
          </div>
          <Select value={origem} onValueChange={(v) => setOrigem(v as typeof origem)}>
            <SelectTrigger className="w-[170px]" aria-label="Filtrar por origem"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="todas">Todas as origens</SelectItem>
              <SelectItem value="cadastro">Cadastro</SelectItem>
              <SelectItem value="catalogo">Catálogo</SelectItem>
              <SelectItem value="whatsapp">WhatsApp</SelectItem>
            </SelectContent>
          </Select>
          <Button type="button" onClick={() => abrirForm()} className="gap-2"><Plus className="h-4 w-4" /> Novo cliente</Button>
        </div>

        {query.isLoading ? (
          <div className="flex justify-center py-8 text-muted-foreground gap-2 items-center"><Loader2 className="h-4 w-4 animate-spin" /> Carregando...</div>
        ) : query.isError ? (
          <p className="text-center py-8 text-destructive">Não foi possível carregar os clientes.</p>
        ) : filtrados.length === 0 ? (
          <p className="text-center py-8 text-muted-foreground">Nenhum cliente encontrado.</p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Nome</TableHead>
                <TableHead>Telefone</TableHead>
                <TableHead>Origem</TableHead>
                <TableHead className="text-right">Pedidos</TableHead>
                <TableHead className="text-right">Total comprado</TableHead>
                <TableHead>Última compra</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filtrados.map((c) => (
                <TableRow key={c.key} className="cursor-pointer" onClick={() => setDetalhe(c)}>
                  <TableCell className="font-medium">{c.nome}</TableCell>
                  <TableCell>{c.telefone || '—'}</TableCell>
                  <TableCell>
                    <div className="flex flex-wrap gap-1">
                      {c.origens.map((o) => <Badge key={o} variant={o === 'cadastro' ? 'brand' : 'neutral'}>{ORIGEM_LABEL[o]}</Badge>)}
                    </div>
                  </TableCell>
                  <TableCell className="text-right tabular">{c.totalPedidos}</TableCell>
                  <TableCell className="text-right tabular">{brl(c.totalComprado)}</TableCell>
                  <TableCell>{data(c.ultimaCompra)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </CardContent>

      <Dialog open={!!detalhe} onOpenChange={(o) => !o && setDetalhe(null)}>
        <DialogContent className="max-w-2xl">
          {detalhe && (
            <>
              <DialogHeader><DialogTitle>{detalhe.nome}</DialogTitle></DialogHeader>
              <div className="grid grid-cols-2 gap-3 text-sm">
                <div><span className="text-muted-foreground">Telefone: </span>{detalhe.telefone || '—'}</div>
                <div><span className="text-muted-foreground">Documento: </span>{detalhe.documento || '—'}</div>
                <div><span className="text-muted-foreground">E-mail: </span>{(detalhe.cadastro?.email as string) || '—'}</div>
                <div><span className="text-muted-foreground">Total comprado: </span>{brl(detalhe.totalComprado)}</div>
              </div>
              <div className="space-y-2">
                <h3 className="font-semibold">Histórico de pedidos</h3>
                {detalhe.pedidos.length === 0 ? (
                  <p className="text-sm text-muted-foreground">Nenhum pedido ainda.</p>
                ) : (
                  <div className="max-h-72 overflow-auto">
                    <Table>
                      <TableHeader><TableRow><TableHead>Data</TableHead><TableHead>Origem</TableHead><TableHead>Status</TableHead><TableHead className="text-right">Valor</TableHead></TableRow></TableHeader>
                      <TableBody>
                        {detalhe.pedidos.map((p) => (
                          <TableRow key={`${p.origem}-${p.id}`}>
                            <TableCell>{data(p.created_at)}</TableCell>
                            <TableCell>{ORIGEM_LABEL[p.origem]}</TableCell>
                            <TableCell>{p.status || '—'}</TableCell>
                            <TableCell className="text-right tabular">{brl(Number(p.total) || 0)}</TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>
                )}
              </div>
              <DialogFooter className="gap-2">
                {detalhe.cadastro ? (
                  <>
                    <Button variant="outline" className="gap-2" disabled={excluir.isPending}
                      onClick={() => { if (confirm('Excluir o cadastro deste cliente?')) excluir.mutate(detalhe.cadastro!.id); }}>
                      <Trash2 className="h-4 w-4" /> Excluir cadastro
                    </Button>
                    <Button className="gap-2" onClick={() => abrirForm(detalhe)}><Pencil className="h-4 w-4" /> Editar</Button>
                  </>
                ) : (
                  <Button className="gap-2" onClick={() => abrirForm(detalhe)}><UserPlus className="h-4 w-4" /> Cadastrar</Button>
                )}
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>

      <Dialog open={formOpen} onOpenChange={setFormOpen}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader><DialogTitle>{form.id ? 'Editar cliente' : 'Novo cliente'}</DialogTitle></DialogHeader>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {field('nome', 'Nome *', 'md:col-span-2')}
            <div className="space-y-2">
              <Label>Tipo de documento</Label>
              <Select value={form.documento_tipo} onValueChange={(v) => setForm({ ...form, documento_tipo: v })}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent><SelectItem value="cpf">CPF</SelectItem><SelectItem value="cnpj">CNPJ</SelectItem></SelectContent>
              </Select>
            </div>
            {field('documento', form.documento_tipo === 'cnpj' ? 'CNPJ' : 'CPF')}
            {field('telefone', 'Telefone')}
            {field('email', 'E-mail')}
            {field('cep', 'CEP')}
            {field('logradouro', 'Logradouro')}
            {field('numero', 'Número')}
            {field('complemento', 'Complemento')}
            {field('bairro', 'Bairro')}
            {field('municipio', 'Município')}
            {field('uf', 'UF')}
            {field('ie', 'Inscrição estadual')}
            <div className="space-y-2 md:col-span-2">
              <Label htmlFor="cli-obs">Observações</Label>
              <Textarea id="cli-obs" value={form.observacoes} onChange={(e) => setForm({ ...form, observacoes: e.target.value })} />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setFormOpen(false)}>Cancelar</Button>
            <Button disabled={salvar.isPending} onClick={() => {
              if (!form.nome.trim()) { toast({ title: 'Informe o nome', variant: 'destructive' }); return; }
              salvar.mutate(form);
            }}>
              {salvar.isPending && <Loader2 className="h-4 w-4 animate-spin mr-2" />} Salvar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
  );
};

export default ClientesTab;
