import { useState } from 'react';
import { FileSignature, Loader2, MoreHorizontal, Pencil, Plus, RefreshCw, Search, Trash2, XCircle, Eye } from 'lucide-react';
import { toast } from 'sonner';
import { ContratoDetalhes } from '@/components/gestor/contratos/ContratoDetalhes';
import { ContratoDialog } from '@/components/gestor/contratos/ContratoDialog';
import { BADGE_CONTRATO, dia } from '@/components/gestor/contratos/rotulos';
import { SeloSandbox } from '@/components/gestor/contratos/SeloSandbox';
import { Confirmacao, ConfirmarDialog } from '@/components/gestor/financeiro/ConfirmarDialog';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { Input } from '@/components/ui/input';
import { LoadError } from '@/components/ui/LoadError';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { TablePagination } from '@/components/ui/TablePagination';
import { useCoops } from '@/hooks/useCobrancas';
import { Contrato, gerirContrato, sincronizarContrato, useAtualizarContratos, useContratos, useStatusAutentique } from '@/hooks/useContratos';
import { emAberto, statusNaTela, TIPOS_CONTRATO } from '@/lib/contratoAssinatura';
import { normalizeProductName } from '@/utils/productKey';

const GestorContratos = () => {
  const contratos = useContratos(), coops = useCoops(), { data: status } = useStatusAutentique();
  const atualizar = useAtualizarContratos();
  const [f, setF] = useState({ status: 'all', org: 'all', busca: '' });
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [form, setForm] = useState<{ rascunho: Contrato | null } | null>(null);
  const [aberto, setAberto] = useState<string | null>(null);
  const [sincronizando, setSincronizando] = useState<string | null>(null);
  const [pedido, setPedido] = useState<Confirmacao | null>(null);

  const todos = contratos.data ?? [], orgs = coops.data ?? [];
  const nome = (id: string) => orgs.find((c) => c.id === id)?.name || '-';
  const filtrar = (p: Partial<typeof f>) => { setF({ ...f, ...p }); setPage(1); };
  const busca = normalizeProductName(f.busca);
  const lista = todos.filter((c) => (f.status === 'all' || statusNaTela(c) === f.status) && (f.org === 'all' || c.organization_id === f.org)
    && (!busca || normalizeProductName([c.titulo, nome(c.organization_id), ...c.signatarios.flatMap((s) => [s.nome, s.email ?? ''])].join(' ')).includes(busca)));
  const totalPages = Math.max(1, Math.ceil(lista.length / pageSize)), pag = Math.min(page, totalPages);

  const sincronizar = async (c: Contrato) => {
    setSincronizando(c.id);
    try {
      const r = await sincronizarContrato(c.id);
      if (r.aviso) toast.warning(r.aviso, { duration: 10000 }); else toast.success(`Situação do contrato: ${BADGE_CONTRATO[r.status][1]}.`);
    } catch (e: any) { toast.error(e.message, { duration: 10000 }); } finally { setSincronizando(null); atualizar(); }
  };
  const cancelar = (c: Contrato) => setPedido({
    titulo: 'Cancelar este contrato?', botao: 'Cancelar contrato', texto: `Ninguém mais poderá assinar "${c.titulo}". O documento será excluído na Autentique. Esta ação não pode ser desfeita.`,
    executar: async () => { try { await gerirContrato({ acao: 'cancelar', contrato_id: c.id }); toast.success('Contrato cancelado.'); } finally { atualizar(); } },
  });
  const descartar = (c: Contrato) => setPedido({
    titulo: 'Descartar este rascunho?', botao: 'Descartar', texto: `O rascunho "${c.titulo}" e o PDF dele serão apagados.`,
    executar: async () => { try { await gerirContrato({ acao: 'descartar', contrato_id: c.id }); toast.success('Rascunho descartado.'); } finally { atualizar(); } },
  });
  const detalhe = todos.find((c) => c.id === aberto);
  const falhou = (contratos.isError && !contratos.data) || (coops.isError && !coops.data), pronto = contratos.data && coops.data;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="flex flex-wrap items-center gap-2 text-2xl font-bold"><FileSignature className="h-6 w-6" /> Contratos {status?.sandbox && <SeloSandbox />}</h1>
          <p className="text-sm text-muted-foreground">Envio de contratos para assinatura eletrônica pela Autentique.</p>
        </div>
        <Button disabled={!pronto} onClick={() => setForm({ rascunho: null })}><Plus className="mr-2 h-4 w-4" />Enviar Contrato</Button>
      </div>
      {status && (status.erro || !status.webhook) && (
        <div role="alert" className="rounded-lg border bg-card p-4 text-sm"><b>Falta configurar nos secrets do Supabase:</b>
          <ul className="mt-1 list-disc pl-5">{status.erro && <li>{status.erro} Até lá, só é possível salvar rascunhos.</li>}{!status.webhook && <li>AUTENTIQUE_WEBHOOK_SECRET. Sem ele, use "Atualizar status" para ver quem assinou.</li>}</ul></div>
      )}
      {falhou && <LoadError what="os contratos" onRetry={() => Promise.all([contratos.refetch(), coops.refetch()])} />}
      {!falhou && !pronto && <p className="flex items-center justify-center gap-2 py-8 text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" />Carregando...</p>}
      {pronto && (todos.length === 0 ? (
        <Card><CardContent className="flex flex-col items-center gap-3 py-12 text-center">
          <FileSignature className="h-10 w-10 text-muted-foreground" /><p className="font-medium">Nenhum contrato ainda</p>
          <p className="max-w-md text-sm text-muted-foreground">Envie um PDF, informe quem assina e acompanhe tudo por aqui.</p>
          <Button onClick={() => setForm({ rascunho: null })}><Plus className="mr-2 h-4 w-4" />Enviar o primeiro contrato</Button>
        </CardContent></Card>
      ) : (
        <Card><CardContent className="space-y-4 pt-6">
          <div className="flex flex-wrap items-end gap-3">
            <div className="relative min-w-52 flex-1"><Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" /><Input className="pl-9" aria-label="Buscar contratos" placeholder="Buscar por título, cooperativa ou signatário" value={f.busca} onChange={(e) => filtrar({ busca: e.target.value })} /></div>
            <Select value={f.status} onValueChange={(v) => filtrar({ status: v })}><SelectTrigger className="w-52" aria-label="Filtrar status"><SelectValue /></SelectTrigger>
              <SelectContent><SelectItem value="all">Todos os status</SelectItem>{Object.entries(BADGE_CONTRATO).map(([k, v]) => <SelectItem key={k} value={k}>{v[1]}</SelectItem>)}</SelectContent></Select>
            <Select value={f.org} onValueChange={(v) => filtrar({ org: v })}><SelectTrigger className="w-64" aria-label="Filtrar cooperativa"><SelectValue /></SelectTrigger>
              <SelectContent><SelectItem value="all">Todas as cooperativas</SelectItem>{orgs.map((c) => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}</SelectContent></Select>
          </div>
          <Table>
            <TableHeader><TableRow><TableHead>Contrato</TableHead><TableHead>Cooperativa</TableHead><TableHead>Status</TableHead><TableHead>Assinaturas</TableHead><TableHead>Enviado em</TableHead><TableHead>Prazo</TableHead><TableHead className="text-right">Ações</TableHead></TableRow></TableHeader>
            <TableBody>
              {lista.slice((pag - 1) * pageSize, pag * pageSize).map((c) => {
                const st = statusNaTela(c), rascunho = c.status === 'rascunho', abrir = () => rascunho ? setForm({ rascunho: c }) : setAberto(c.id);
                return (
                  <TableRow key={c.id}>
                    <TableCell className="max-w-80"><button type="button" className="text-left font-medium underline-offset-4 hover:underline" onClick={abrir}>{c.titulo}</button>
                      <div className="text-xs text-muted-foreground">{TIPOS_CONTRATO[c.tipo]}</div>
                      {c.ultimo_erro && <div className="text-xs text-destructive">{c.ultimo_erro}</div>}</TableCell>
                    <TableCell>{nome(c.organization_id)}</TableCell>
                    <TableCell><div className="flex flex-col items-start gap-1"><Badge variant={BADGE_CONTRATO[st][0]}>{BADGE_CONTRATO[st][1]}</Badge>{c.is_sandbox && <SeloSandbox />}</div></TableCell>
                    <TableCell className="whitespace-nowrap tabular-nums">{c.signatarios.filter((s) => s.status === 'assinado').length} de {c.signatarios.length}</TableCell>
                    <TableCell>{dia(c.sent_at)}</TableCell>
                    <TableCell>{c.prazo_em ? dia(c.prazo_em) : 'Sem prazo'}</TableCell>
                    <TableCell className="text-right">
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild><Button variant="ghost" size="icon" disabled={sincronizando === c.id} aria-label={`Ações do contrato ${c.titulo}`}>{sincronizando === c.id ? <Loader2 className="h-4 w-4 animate-spin" /> : <MoreHorizontal className="h-4 w-4" />}</Button></DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          {rascunho ? <>
                            <DropdownMenuItem onClick={abrir}><Pencil className="mr-2 h-4 w-4" />Continuar</DropdownMenuItem><DropdownMenuSeparator />
                            <DropdownMenuItem className="text-destructive focus:text-destructive" onClick={() => descartar(c)}><Trash2 className="mr-2 h-4 w-4" />Descartar</DropdownMenuItem>
                          </> : <>
                            <DropdownMenuItem onClick={abrir}><Eye className="mr-2 h-4 w-4" />Ver detalhes</DropdownMenuItem>
                            <DropdownMenuItem onClick={() => sincronizar(c)}><RefreshCw className="mr-2 h-4 w-4" />Atualizar status</DropdownMenuItem>
                            {emAberto(st) && <><DropdownMenuSeparator /><DropdownMenuItem className="text-destructive focus:text-destructive" onClick={() => cancelar(c)}><XCircle className="mr-2 h-4 w-4" />Cancelar contrato</DropdownMenuItem></>}
                          </>}
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </TableCell>
                  </TableRow>
                );
              })}
              {lista.length === 0 && <TableRow><TableCell colSpan={7} className="py-8 text-center text-muted-foreground">Nenhum contrato com esses filtros</TableCell></TableRow>}
            </TableBody>
          </Table>
          <TablePagination page={pag} setPage={setPage} pageSize={pageSize} setPageSize={(s) => { setPageSize(s); setPage(1); }} total={lista.length} totalPages={totalPages} />
        </CardContent></Card>
      ))}
      {form && <ContratoDialog coops={orgs} contratos={todos} rascunho={form.rascunho} status={status} onClose={() => { setForm(null); atualizar(); }} />}
      {detalhe && <ContratoDetalhes contrato={detalhe} cooperativa={nome(detalhe.organization_id)} sincronizando={sincronizando === detalhe.id} onSincronizar={() => sincronizar(detalhe)} onCancelar={() => cancelar(detalhe)} onClose={() => setAberto(null)} />}
      <ConfirmarDialog pedido={pedido} onClose={() => setPedido(null)} />
    </div>
  );
};

export default GestorContratos;
