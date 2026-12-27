import React, { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { KpiCard } from '@/components/ui/KpiCard';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { ImportClientesDialog } from '@/components/import/ImportClientesDialog';
import { ClienteFormDialog } from './ClienteFormDialog';
import { useToast } from '@/hooks/use-toast';
import { useOrganizationId } from '@/hooks/useOrganizationId';
import { supabase } from '@/integrations/supabase/client';
import { Download, Loader2, Pencil, Plus, Search, Trash2, Upload, UserPlus } from 'lucide-react';
import { chaveTelefone, normalizarTelefone, unificarClientes, type ClienteUnificado, type OrigemCliente, type PedidoCliente } from '@/lib/clientes';
import { TIPOS_CLIENTE, linhasParaExportar, type Cliente } from '@/lib/clienteImport';
import { formatarDocumento, normalizarDocumento } from '@/lib/documento';
import { downloadSheet } from '@/lib/spreadsheet';
import { fetchAll } from '@/lib/fetchAll';
import { normalizeProductName as norm } from '@/utils/productKey';

const ORIGEM_LABEL: Record<OrigemCliente, string> = { cadastro: 'Cadastro', catalogo: 'Catálogo', whatsapp: 'WhatsApp' };
const brl = (v: number) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const data = (s: string | null) => (s ? new Date(s).toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' }) : '—');
const junta = (...p: (string | null | undefined | false)[]) => p.filter(Boolean).join(' · ');
const banco = (c: Cliente) => junta(c.banco, c.agencia && `ag. ${c.agencia}`, c.conta && `conta ${c.conta}`);
const endereco = (c: Cliente) => junta([c.logradouro, c.numero].filter(Boolean).join(', '), c.complemento, c.bairro, [c.municipio, c.uf].filter(Boolean).join('/'), c.cep && `CEP ${c.cep}`);

type Pendencia = 'documento' | 'contato' | 'banco';
const FALTA: Record<Pendencia, (c: Cliente) => boolean> = {
  documento: (c) => !c.documento,
  contato: (c) => !c.telefone && !c.email,
  banco: (c) => !c.banco || !c.conta,
};
const Vazio = () => <span className="whitespace-nowrap text-muted-foreground">a preencher</span>;

const ClientesTab: React.FC<{ buscaInicial?: string }> = ({ buscaInicial = '' }) => {
  const organizationId = useOrganizationId();
  const { toast } = useToast();
  const qc = useQueryClient();
  const [search, setSearch] = useState(buscaInicial);
  const [origem, setOrigem] = useState<'todas' | OrigemCliente>('todas');
  const [tipo, setTipo] = useState('todos');
  const [pendencia, setPendencia] = useState<Pendencia | null>(null);
  const [detalhe, setDetalhe] = useState<ClienteUnificado | null>(null);
  const [form, setForm] = useState<{ de: ClienteUnificado | null } | null>(null);
  const [importar, setImportar] = useState(false);

  const query = useQuery({
    queryKey: ['vendas-clientes', organizationId],
    enabled: !!organizationId,
    queryFn: async () => {
      type Pedido = Omit<PedidoCliente, 'origem'>;
      const pedidosDe = (tabela: 'pedidos_catalogo' | 'pedidos_whatsapp') => fetchAll<Pedido>((a, b) => supabase.from(tabela)
        .select('id, cliente_nome, cliente_telefone, total, status, created_at').eq('organization_id', organizationId!).order('id').range(a, b));
      const [clientes, catalogo, whatsapp] = await Promise.all([
        fetchAll<Cliente>((a, b) => supabase.from('nfe_destinatarios').select('*').eq('organization_id', organizationId!).order('nome').order('id').range(a, b)),
        pedidosDe('pedidos_catalogo'),
        pedidosDe('pedidos_whatsapp'),
      ]);
      const pedidos: PedidoCliente[] = [
        ...catalogo.map((p) => ({ ...p, origem: 'catalogo' as const })),
        ...whatsapp.map((p) => ({ ...p, origem: 'whatsapp' as const })),
      ];
      return { clientes, pedidos, unificados: unificarClientes(clientes, pedidos) };
    },
  });
  const { clientes = [], pedidos = [], unificados = [] } = query.data ?? {};
  const cadastro = (c: ClienteUnificado) => c.cadastro as Cliente | null;

  const filtrados = useMemo(() => {
    const q = norm(search), tel = normalizarTelefone(search), doc = normalizarDocumento(search);
    // Letras só contam como documento quando há número junto (CNPJ com letras)
    const buscaDoc = doc.length >= 3 && /\d/.test(doc);
    return unificados.filter((c) => {
      const r = c.cadastro as Cliente | null;
      if (origem !== 'todas' && !c.origens.includes(origem)) return false;
      if (tipo !== 'todos' && (r?.tipo ?? '') !== (tipo === 'sem' ? '' : tipo)) return false;
      if (pendencia && !(r && FALTA[pendencia](r))) return false;
      if (!q) return true;
      return norm([c.nome, r?.responsavel, r?.municipio, r?.email].join(' ')).includes(q)
        || (tel.length >= 3 && (normalizarTelefone(c.telefone).includes(tel) || chaveTelefone(c.telefone).includes(chaveTelefone(search))))
        || (buscaDoc && normalizarDocumento(c.documento).includes(doc));
    });
  }, [unificados, search, origem, tipo, pendencia]);

  const atualizar = () => qc.invalidateQueries({ queryKey: ['vendas-clientes'] });

  const excluir = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('nfe_destinatarios').delete().eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => { toast({ title: 'Cadastro excluído' }); setDetalhe(null); atualizar(); },
    onError: (e: Error) => toast({ title: 'Erro ao excluir', description: e.message, variant: 'destructive' }),
  });

  const exportar = () => {
    downloadSheet(`clientes-${new Date().toLocaleDateString('sv-SE')}.xlsx`, linhasParaExportar(clientes));
    const fora = unificados.length - clientes.length;
    toast({ title: `Planilha com ${clientes.length} ${clientes.length === 1 ? 'cliente' : 'clientes'}`, description: fora > 0 ? `${fora} que só compraram pelo catálogo ou WhatsApp não têm cadastro e ficaram de fora.` : undefined });
  };

  const kpi = (p: Pendencia, label: string, detail: string) => (
    <KpiCard label={label} value={clientes.filter(FALTA[p]).length} detail={detail} active={pendencia === p} onClick={() => setPendencia(pendencia === p ? null : p)} />
  );
  const semCadastro = unificados.filter((c) => !c.cadastro).length;
  const ficha = detalhe && cadastro(detalhe);

  return (
    <Card>
      <CardHeader>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1.5">
            <CardTitle>Clientes</CardTitle>
            <CardDescription>Quem compra da cooperativa: cadastro, NF-e, catálogo e WhatsApp.</CardDescription>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" disabled={!query.data || !clientes.length} onClick={exportar}><Download className="mr-2 h-4 w-4" />Exportar</Button>
            <Button variant="outline" disabled={!query.data} onClick={() => setImportar(true)}><Upload className="mr-2 h-4 w-4" />Importar</Button>
            <Button disabled={!query.data} onClick={() => setForm({ de: null })}><Plus className="mr-2 h-4 w-4" />Novo cliente</Button>
          </div>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        {query.data && (
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <KpiCard label="Clientes" value={unificados.length} detail={semCadastro ? `${semCadastro} ainda sem cadastro` : 'todos com cadastro'} active={!pendencia} onClick={() => setPendencia(null)} />
            {kpi('documento', 'Sem CPF ou CNPJ', 'necessário para emitir NF-e')}
            {kpi('contato', 'Sem contato', 'sem telefone nem e-mail')}
            {kpi('banco', 'Sem dados bancários', 'banco e conta')}
          </div>
        )}
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative min-w-[220px] flex-1">
            <Search className="absolute left-2 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input className="pl-8" aria-label="Buscar cliente" placeholder="Nome, documento, telefone, responsável ou município" value={search} onChange={(e) => setSearch(e.target.value)} />
          </div>
          <Select value={tipo} onValueChange={setTipo}>
            <SelectTrigger className="w-[200px]" aria-label="Filtrar por tipo"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="todos">Todos os tipos</SelectItem>
              {TIPOS_CLIENTE.map((t) => <SelectItem key={t} value={t}>{t}</SelectItem>)}
              <SelectItem value="sem">Tipo não informado</SelectItem>
            </SelectContent>
          </Select>
          <Select value={origem} onValueChange={(v) => setOrigem(v as typeof origem)}>
            <SelectTrigger className="w-[170px]" aria-label="Filtrar por origem"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="todas">Todas as origens</SelectItem>
              {(Object.keys(ORIGEM_LABEL) as OrigemCliente[]).map((o) => <SelectItem key={o} value={o}>{ORIGEM_LABEL[o]}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>

        {query.isError ? (
          <p className="py-8 text-center text-destructive">Não foi possível carregar os clientes.</p>
        ) : !query.data ? (
          <div className="flex items-center justify-center gap-2 py-8 text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" /> Carregando...</div>
        ) : filtrados.length === 0 ? (
          <p className="py-8 text-center text-muted-foreground">{unificados.length ? 'Nenhum cliente com estes filtros.' : 'Nenhum cliente ainda. Cadastre o primeiro ou importe uma planilha.'}</p>
        ) : (
          <>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Cliente</TableHead>
                  <TableHead>Tipo</TableHead>
                  <TableHead>Responsável</TableHead>
                  <TableHead>Contato</TableHead>
                  <TableHead>Dados bancários</TableHead>
                  <TableHead>Origem</TableHead>
                  <TableHead className="text-right">Pedidos</TableHead>
                  <TableHead className="text-right">Total comprado</TableHead>
                  <TableHead>Última compra</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filtrados.map((c) => {
                  const r = cadastro(c);
                  return (
                    <TableRow key={c.key} className="cursor-pointer" onClick={() => setDetalhe(c)}>
                      <TableCell>
                        <button type="button" className="text-left font-medium hover:underline focus-visible:underline">{c.nome}</button>
                        <div className="text-xs text-muted-foreground">
                          {c.documento ? formatarDocumento(c.documento) : r ? 'CPF ou CNPJ a preencher' : 'Sem cadastro'}
                          {r?.municipio && ` · ${r.municipio}${r.uf ? `/${r.uf}` : ''}`}
                        </div>
                      </TableCell>
                      <TableCell>{r?.tipo || <Vazio />}</TableCell>
                      <TableCell>{r?.responsavel || <Vazio />}</TableCell>
                      <TableCell className="text-xs">{c.telefone || r?.email ? <><div>{c.telefone}</div><div>{r?.email}</div></> : <Vazio />}</TableCell>
                      <TableCell className="text-xs">{(r && banco(r)) || <Vazio />}</TableCell>
                      <TableCell>
                        <div className="flex flex-wrap gap-1">
                          {c.origens.map((o) => <Badge key={o} variant={o === 'cadastro' ? 'brand' : 'neutral'}>{ORIGEM_LABEL[o]}</Badge>)}
                        </div>
                      </TableCell>
                      <TableCell className="text-right tabular">{c.totalPedidos}</TableCell>
                      <TableCell className="text-right tabular">{brl(c.totalComprado)}</TableCell>
                      <TableCell>{data(c.ultimaCompra)}</TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
            <p className="text-xs text-muted-foreground">Mostrando {filtrados.length} de {unificados.length}. Clique em um cliente para ver ou editar.</p>
          </>
        )}
      </CardContent>

      <Dialog open={!!detalhe && !form} onOpenChange={(o) => !o && setDetalhe(null)}>
        <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto">
          {detalhe && (
            <>
              <DialogHeader><DialogTitle>{detalhe.nome}</DialogTitle></DialogHeader>
              <dl className="grid grid-cols-1 gap-3 text-sm sm:grid-cols-2">
                {([
                  ['CPF ou CNPJ', detalhe.documento && formatarDocumento(detalhe.documento)],
                  ['Inscrição estadual', ficha?.ie],
                  ['Tipo', ficha?.tipo],
                  ['Responsável', ficha?.responsavel],
                  ['Telefone', detalhe.telefone],
                  ['E-mail', ficha?.email],
                  ['Endereço', ficha && endereco(ficha)],
                  ['Dados bancários', ficha && banco(ficha)],
                  ['Total comprado', brl(detalhe.totalComprado)],
                  ['Observações', ficha?.observacoes],
                ] as const).map(([k, v]) => <div key={k}><dt className="text-muted-foreground">{k}</dt><dd className="break-words">{v || '—'}</dd></div>)}
              </dl>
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
                {ficha ? (
                  <>
                    <Button variant="outline" className="gap-2" disabled={excluir.isPending}
                      onClick={() => { if (confirm('Excluir o cadastro deste cliente? Ele também sai da busca da NF-e.')) excluir.mutate(ficha.id); }}>
                      <Trash2 className="h-4 w-4" /> Excluir cadastro
                    </Button>
                    <Button className="gap-2" onClick={() => setForm({ de: detalhe })}><Pencil className="h-4 w-4" /> Editar</Button>
                  </>
                ) : (
                  <Button className="gap-2" onClick={() => setForm({ de: detalhe })}><UserPlus className="h-4 w-4" /> Cadastrar</Button>
                )}
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>

      {organizationId && (
        <>
          <ClienteFormDialog
            open={!!form}
            onOpenChange={(o) => !o && setForm(null)}
            organizationId={organizationId}
            cliente={form?.de ? cadastro(form.de) : null}
            inicial={form?.de ? { nome: form.de.nome === 'Sem nome' ? '' : form.de.nome, telefone: form.de.telefone ?? '' } : undefined}
            clientes={clientes}
            pedidos={pedidos}
            onSaved={(nome) => { toast({ title: `Cliente ${nome} salvo` }); setForm(null); setDetalhe(null); atualizar(); }}
          />
          <ImportClientesDialog open={importar} onOpenChange={setImportar} organizationId={organizationId} clientes={clientes} pedidos={pedidos} onSaved={atualizar} />
        </>
      )}
    </Card>
  );
};

export default ClientesTab;
