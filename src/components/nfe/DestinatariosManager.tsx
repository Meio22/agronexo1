import React, { useEffect, useMemo, useState } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { useToast } from '@/hooks/use-toast';
import { useOrganizationId } from '@/hooks/useOrganizationId';
import { explicarErroCliente, formatarDocumento, normalizarDocumento, tipoDocumento } from '@/lib/documento';
import { supabase } from '@/integrations/supabase/client';
import { Loader2, Pencil, Plus, Search, Trash2 } from 'lucide-react';

const empty = {
  id: '',
  nome: '',
  documento_tipo: 'cnpj',
  documento: '',
  ie: '',
  telefone: '',
  email: '',
  logradouro: '',
  numero: '',
  complemento: '',
  bairro: '',
  municipio: '',
  codigo_municipio: '',
  uf: '',
  cep: '',
};

type Form = typeof empty;

export const DestinatariosManager: React.FC = () => {
  const organizationId = useOrganizationId();
  const { toast } = useToast();
  const [rows, setRows] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [search, setSearch] = useState('');
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState<Form>({ ...empty });

  const load = async () => {
    if (!organizationId) return;
    setLoading(true);
    const { data, error } = await supabase
      .from('nfe_destinatarios')
      .select('*')
      .eq('organization_id', organizationId)
      .order('nome');
    if (error) toast({ title: 'Erro ao carregar', description: error.message, variant: 'destructive' });
    setRows(data || []);
    setLoading(false);
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [organizationId]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter((r) => r.nome?.toLowerCase().includes(q) || (!!normalizarDocumento(q) && normalizarDocumento(r.documento).includes(normalizarDocumento(q))));
  }, [rows, search]);

  const openNew = () => {
    setForm({ ...empty });
    setOpen(true);
  };

  const openEdit = (r: any) => {
    setForm({ ...empty, ...r, id: r.id });
    setOpen(true);
  };

  const save = async () => {
    if (!organizationId) return;
    if (!form.nome.trim()) {
      toast({ title: 'Informe o nome', variant: 'destructive' });
      return;
    }
    const documento = normalizarDocumento(form.documento);
    const documentoTipo = tipoDocumento(documento);
    if (documento && !documentoTipo) {
      toast({ title: 'CPF ou CNPJ inválido', description: 'Confira os números.', variant: 'destructive' });
      return;
    }
    setSaving(true);
    const payload: any = { ...form, organization_id: organizationId };
    delete payload.id;
    Object.keys(payload).forEach((k) => {
      if (typeof payload[k] === 'string' && payload[k].trim() === '') payload[k] = null;
    });
    payload.nome = form.nome.trim();
    payload.documento = documento || null;
    payload.documento_tipo = documentoTipo ?? form.documento_tipo;
    const res = form.id
      ? await supabase.from('nfe_destinatarios').update(payload).eq('id', form.id)
      : await supabase.from('nfe_destinatarios').insert(payload);
    setSaving(false);
    if (res.error) {
      toast({ title: 'Erro ao salvar', description: explicarErroCliente(res.error), variant: 'destructive' });
      return;
    }
    toast({ title: 'Destinatário salvo' });
    setOpen(false);
    load();
  };

  const remove = async (id: string) => {
    const { error } = await supabase.from('nfe_destinatarios').delete().eq('id', id);
    if (error) {
      toast({ title: 'Erro ao excluir', description: error.message, variant: 'destructive' });
      return;
    }
    toast({ title: 'Destinatário excluído' });
    load();
  };

  const field = (key: keyof Form, label: string, props: any = {}) => (
    <div className="space-y-2">
      <Label>{label}</Label>
      <Input value={(form[key] as string) || ''} onChange={(e) => setForm({ ...form, [key]: e.target.value })} {...props} />
    </div>
  );

  return (
    <Card>
      <CardHeader>
        <CardTitle>Destinatários</CardTitle>
        <CardDescription>Cadastre clientes para preencher a nota fiscal por busca.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="flex flex-wrap gap-2 items-center">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="absolute left-2 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input className="pl-8" placeholder="Buscar por nome ou documento..." value={search} onChange={(e) => setSearch(e.target.value)} />
          </div>
          <Button type="button" onClick={openNew} className="gap-2">
            <Plus className="h-4 w-4" /> Novo destinatário
          </Button>
        </div>

        {loading ? (
          <div className="flex justify-center py-8 text-muted-foreground gap-2 items-center">
            <Loader2 className="h-4 w-4 animate-spin" /> Carregando...
          </div>
        ) : (
          <div className="overflow-x-auto border rounded-md">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Nome</TableHead>
                  <TableHead>Documento</TableHead>
                  <TableHead>Município/UF</TableHead>
                  <TableHead className="w-24">Ações</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filtered.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={4} className="text-center text-muted-foreground py-6">
                      Nenhum destinatário cadastrado.
                    </TableCell>
                  </TableRow>
                ) : (
                  filtered.map((r) => (
                    <TableRow key={r.id}>
                      <TableCell className="font-medium">{r.nome}</TableCell>
                      <TableCell>{r.documento ? formatarDocumento(r.documento) : '-'}</TableCell>
                      <TableCell>{[r.municipio, r.uf].filter(Boolean).join('/') || '-'}</TableCell>
                      <TableCell>
                        <div className="flex gap-1">
                          <Button type="button" variant="ghost" size="icon" onClick={() => openEdit(r)}>
                            <Pencil className="h-4 w-4" />
                          </Button>
                          <Button type="button" variant="ghost" size="icon" onClick={() => remove(r.id)}>
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>
        )}
      </CardContent>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-3xl max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{form.id ? 'Editar destinatário' : 'Novo destinatário'}</DialogTitle>
          </DialogHeader>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {field('nome', 'Nome / Razão Social')}
            <div className="space-y-2">
              <Label>Documento</Label>
              <div className="flex gap-2">
                <Select value={form.documento_tipo} onValueChange={(v) => setForm({ ...form, documento_tipo: v })}>
                  <SelectTrigger className="w-28">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="cpf">CPF</SelectItem>
                    <SelectItem value="cnpj">CNPJ</SelectItem>
                  </SelectContent>
                </Select>
                <Input value={form.documento} onChange={(e) => setForm({ ...form, documento: e.target.value })} />
              </div>
            </div>
            {field('ie', 'Inscrição Estadual')}
            {field('telefone', 'Telefone')}
            {field('email', 'E-mail', { type: 'email' })}
            {field('logradouro', 'Endereço')}
            {field('numero', 'Número')}
            {field('complemento', 'Complemento')}
            {field('bairro', 'Bairro')}
            {field('municipio', 'Município')}
            {field('codigo_municipio', 'Código IBGE do município')}
            {field('uf', 'UF', { maxLength: 2 })}
            {field('cep', 'CEP')}
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>
              Cancelar
            </Button>
            <Button type="button" onClick={save} disabled={saving} className="gap-2">
              {saving && <Loader2 className="h-4 w-4 animate-spin" />} Salvar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
  );
};
