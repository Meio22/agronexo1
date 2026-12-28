import { useState } from 'react';
import { AlertTriangle, FileCode, FileText, Loader2, Mail, MoreHorizontal, Pencil, Plus, RefreshCw, Search, Send, Settings2, XCircle } from 'lucide-react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { Input } from '@/components/ui/input';
import { KpiCard } from '@/components/ui/KpiCard';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { TablePagination } from '@/components/ui/TablePagination';
import { Ambiente, Assinatura, Boleto, ConfigFiscal, Coop, Nota, Plano, notaFiscal, useAtualizarCobrancas } from '@/hooks/useCobrancas';
import { dataBR, reais } from '@/lib/cobranca';
import { StatusNota, notaPronta, podeCancelarNota } from '@/lib/notaFiscal';
import { FiltroNotas, filtrarNotas, resumoNotas, visiveis } from '@/lib/resumoNotas';
import { ConfigFiscalDialog } from './ConfigFiscalDialog';
import { Confirmacao, ConfirmarDialog } from './ConfirmarDialog';
import { NotaDialog } from './NotaDialog';

export const BADGE_NOTA: Record<StatusNota, ['ok' | 'warn' | 'bad' | 'neutral', string]> = {
  SCHEDULED: ['warn', 'Agendada'], SYNCHRONIZED: ['warn', 'Na prefeitura'], AUTHORIZED: ['ok', 'Emitida'], PROCESSING_CANCELLATION: ['warn', 'Cancelando'],
  CANCELED: ['neutral', 'Cancelada'], CANCELLATION_DENIED: ['bad', 'Cancelamento negado'], ERROR: ['bad', 'Erro'],
};
const semFiltro: FiltroNotas = { status: 'all', de: '', ate: '', busca: '' };
const quando = (d: string) => new Date(d).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
const qtd = (n: number) => `${n} ${n === 1 ? 'nota' : 'notas'}`;
const abrir = (url: string) => window.open(url, '_blank', 'noopener,noreferrer');

export function NotasTab({ coops, planos, assinaturas, boletos, notas: todas, config, ambiente }: { coops: Coop[]; planos: Plano[]; assinaturas: Assinatura[]; boletos: Boleto[]; notas: Nota[]; config: ConfigFiscal | null; ambiente?: Ambiente }) {
  const atualizar = useAtualizarCobrancas();
  const [f, setF] = useState(semFiltro);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [nova, setNova] = useState<{ corrigir: Nota | null } | null>(null);
  const [configurando, setConfigurando] = useState(false);
  const [motivo, setMotivo] = useState<Nota | null>(null);
  const [ocupado, setOcupado] = useState<{ id: string; texto: string } | null>(null);
  const [pedido, setPedido] = useState<Confirmacao | null>(null);

  const nome = (id: string) => coops.find((c) => c.id === id)?.name || '-';
  const filtrar = (p: Partial<FiltroNotas>) => { setF({ ...f, ...p }); setPage(1); };
  const outroAmbiente = (n: Nota) => !!ambiente && n.ambiente !== ambiente;
  const notas = visiveis(todas);
  const r = resumoNotas(notas.filter((n) => !outroAmbiente(n)));
  const lista = filtrarNotas(notas, f, nome);
  const totalPages = Math.max(1, Math.ceil(lista.length / pageSize));
  const pag = Math.min(page, totalPages);

  const fazer = async (n: Nota, texto: string, g: () => Promise<unknown>) => {
    setOcupado({ id: n.id, texto });
    try { await g(); } catch (e: any) { toast.error(e.message, { duration: 10000 }); } finally { setOcupado(null); atualizar(); }
  };
  const situacao = (s: StatusNota) => toast[s === 'ERROR' ? 'error' : 'success'](`Situação da nota: ${BADGE_NOTA[s][1]}.`);
  const emitirAgora = (n: Nota) => fazer(n, 'Pedindo a emissão...', async () => situacao((await notaFiscal({ action: 'authorize_invoice', nota_id: n.id })).status));
  const sincronizar = (n: Nota) => fazer(n, 'Sincronizando...', async () => {
    const x = await notaFiscal({ action: 'sync_invoice', nota_id: n.id });
    if (x.encontrada) situacao(x.status); else toast.info('O Asaas não recebeu esta nota. Ela saiu da lista: emita de novo.', { duration: 12000 });
  });
  const enviar = (n: Nota) => fazer(n, 'Enviando...', async () => { const x = await notaFiscal({ action: 'send_invoice_email', nota_id: n.id }); toast.success(`Nota enviada para ${x.email}.`); });
  const cancelar = (n: Nota) => setPedido({
    titulo: n.asaas_invoice_id ? 'Cancelar nota fiscal?' : 'Descartar esta nota?', botao: n.asaas_invoice_id ? 'Cancelar nota fiscal' : 'Descartar',
    texto: !n.asaas_invoice_id ? `A nota de ${reais(n.valor)} de ${nome(n.cooperativa_id)} não chegou ao Asaas. Ela sai da lista.`
      : `${n.numero_nf ? `A nota nº ${n.numero_nf}` : 'A nota'} de ${reais(n.valor)} de ${nome(n.cooperativa_id)} será cancelada. ${n.status === 'AUTHORIZED' ? 'A prefeitura pode aceitar ou negar o pedido. ' : ''}O boleto não muda. Esta ação não pode ser desfeita.`,
    executar: async () => { const x = await notaFiscal({ action: 'cancel_invoice', nota_id: n.id }); toast.success(x.status === 'CANCELED' ? 'Nota cancelada.' : 'Cancelamento pedido. A prefeitura vai responder.'); atualizar(); },
  });

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap justify-end gap-2">
        <Button variant="outline" onClick={() => setConfigurando(true)}><Settings2 className="mr-2 h-4 w-4" />Configurações Fiscais</Button>
        <Button onClick={() => setNova({ corrigir: null })}><Plus className="mr-2 h-4 w-4" />Emitir Nota Fiscal</Button>
      </div>
      {!config && <div role="status" className="rounded-lg border bg-card p-4 text-sm"><b>Antes da primeira nota,</b> abra Configurações Fiscais e escolha o serviço municipal e os impostos.</div>}
      <div className="grid gap-3 sm:grid-cols-3">
        <KpiCard label="Total emitido no mês" value={reais(r.emitido.total)} detail={qtd(r.emitido.qtd)} />
        <KpiCard label="Agendadas ou em processamento" value={r.andamento.qtd} detail={reais(r.andamento.total)} onClick={() => filtrar({ status: f.status === 'ANDAMENTO' ? 'all' : 'ANDAMENTO' })} active={f.status === 'ANDAMENTO'} />
        <KpiCard label="Com erro" value={r.erro.qtd} detail={reais(r.erro.total)} onClick={() => filtrar({ status: f.status === 'ERROR' ? 'all' : 'ERROR' })} active={f.status === 'ERROR'} />
      </div>
      <Card><CardContent className="space-y-4 pt-6">
        <div className="flex flex-wrap items-end gap-3">
          <div className="relative min-w-52 flex-1"><Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" /><Input className="pl-9" aria-label="Buscar notas" placeholder="Buscar por cooperativa ou número da nota" value={f.busca} onChange={(e) => filtrar({ busca: e.target.value })} /></div>
          <Select value={f.status} onValueChange={(status) => filtrar({ status })}><SelectTrigger className="w-56" aria-label="Filtrar status"><SelectValue /></SelectTrigger>
            <SelectContent><SelectItem value="all">Todos os status</SelectItem><SelectItem value="ANDAMENTO">Agendada ou na prefeitura</SelectItem>{Object.entries(BADGE_NOTA).map(([k, v]) => <SelectItem key={k} value={k}>{v[1]}</SelectItem>)}</SelectContent></Select>
          <div><Label htmlFor="n-de" className="text-xs">Emissão de</Label><Input id="n-de" type="date" className="w-40" value={f.de} onChange={(e) => filtrar({ de: e.target.value })} /></div>
          <div><Label htmlFor="n-ate" className="text-xs">até</Label><Input id="n-ate" type="date" className="w-40" value={f.ate} onChange={(e) => filtrar({ ate: e.target.value })} /></div>
        </div>
        <Table>
          <TableHeader><TableRow><TableHead>Cooperativa</TableHead><TableHead>Nº NF</TableHead><TableHead>Descrição / Cobrança</TableHead><TableHead>Emissão</TableHead><TableHead>Valor</TableHead><TableHead>Status</TableHead><TableHead>E-mail enviado</TableHead><TableHead className="text-right">Ações</TableHead></TableRow></TableHeader>
          <TableBody>
            {lista.slice((pag - 1) * pageSize, pag * pageSize).map((n) => {
              const outro = outroAmbiente(n), uso = ocupado?.id === n.id, noAsaas = !!n.asaas_invoice_id, aguardando = !noAsaas && n.status === 'SCHEDULED';
              const b = boletos.find((x) => x.id === n.cobranca_id);
              return (
                <TableRow key={n.id}>
                  <TableCell className="font-medium">{nome(n.cooperativa_id)}</TableCell>
                  <TableCell className="tabular-nums">{n.numero_nf || '-'}{n.rps_numero && !n.numero_nf && <div className="text-xs text-muted-foreground">RPS {n.rps_numero}</div>}</TableCell>
                  <TableCell className="max-w-72"><div className="line-clamp-2" title={n.descricao_servico}>{n.descricao_servico}</div><div className="text-xs text-muted-foreground">{b ? `Boleto com vencimento em ${dataBR(b.data_vencimento)}` : 'Nota avulsa'}{n.origem === 'automatica' && ' · automática'}{outro && ` · ambiente de ${n.ambiente === 'sandbox' ? 'teste' : 'produção'}`}</div></TableCell>
                  <TableCell>{dataBR(n.data_emissao)}</TableCell>
                  <TableCell className="whitespace-nowrap tabular-nums">{reais(n.valor)}</TableCell>
                  <TableCell><div className="flex items-center gap-1 whitespace-nowrap">{aguardando ? <Badge variant="warn">Não confirmada</Badge> : <Badge variant={BADGE_NOTA[n.status][0]}>{BADGE_NOTA[n.status][1]}</Badge>}
                    {(n.status === 'ERROR' || n.status === 'CANCELLATION_DENIED') && <Button variant="ghost" size="icon" className="h-8 w-8 text-destructive" title={n.status_description || 'Ver motivo'} aria-label="Ver motivo do erro" onClick={() => setMotivo(n)}><AlertTriangle className="h-4 w-4" /></Button>}</div></TableCell>
                  <TableCell className="max-w-56 text-sm">
                    {uso ? <span className="flex items-center gap-1 text-muted-foreground"><Loader2 className="h-3 w-3 animate-spin" />{ocupado!.texto}</span>
                      : n.email_enviado_em ? <>Enviado em {quando(n.email_enviado_em)}</> : <span className="text-muted-foreground">Não enviado</span>}
                    {n.email_erro && !uso && <div className="text-xs text-destructive">{n.email_erro}</div>}
                    <div className="break-all text-xs text-muted-foreground">{n.email_destino}</div>
                  </TableCell>
                  <TableCell className="text-right">
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild><Button variant="ghost" size="icon" disabled={uso} aria-label={`Ações da nota ${n.numero_nf || ''} de ${nome(n.cooperativa_id)}`}><MoreHorizontal className="h-4 w-4" /></Button></DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        <DropdownMenuItem disabled={!n.pdf_url} onClick={() => abrir(n.pdf_url!)}><FileText className="mr-2 h-4 w-4" />Baixar PDF</DropdownMenuItem>
                        <DropdownMenuItem disabled={!n.xml_url} onClick={() => abrir(n.xml_url!)}><FileCode className="mr-2 h-4 w-4" />Baixar XML</DropdownMenuItem>
                        {n.status === 'SCHEDULED' && noAsaas && <DropdownMenuItem disabled={outro} onClick={() => emitirAgora(n)}><Send className="mr-2 h-4 w-4" />Emitir Agora</DropdownMenuItem>}
                        {n.status === 'ERROR' && <DropdownMenuItem disabled={outro} onClick={() => setNova({ corrigir: n })}><Pencil className="mr-2 h-4 w-4" />Corrigir e Emitir</DropdownMenuItem>}
                        {(noAsaas || aguardando) && <DropdownMenuItem disabled={outro} onClick={() => sincronizar(n)}><RefreshCw className="mr-2 h-4 w-4" />Sincronizar Status</DropdownMenuItem>}
                        {n.status === 'AUTHORIZED' && <DropdownMenuItem disabled={!notaPronta(n)} onClick={() => enviar(n)}><Mail className="mr-2 h-4 w-4" />{n.email_enviado_em ? 'Reenviar por E-mail' : 'Enviar por E-mail'}</DropdownMenuItem>}
                        {podeCancelarNota(n.status) && !aguardando && <><DropdownMenuSeparator /><DropdownMenuItem disabled={outro && noAsaas} className="text-destructive focus:text-destructive" onClick={() => cancelar(n)}><XCircle className="mr-2 h-4 w-4" />{noAsaas ? 'Cancelar Nota Fiscal' : 'Descartar'}</DropdownMenuItem></>}
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </TableCell>
                </TableRow>
              );
            })}
            {lista.length === 0 && <TableRow><TableCell colSpan={8} className="py-8 text-center text-muted-foreground">{notas.length ? 'Nenhuma nota com esses filtros' : 'Nenhuma nota fiscal emitida'}</TableCell></TableRow>}
          </TableBody>
        </Table>
        <TablePagination page={pag} setPage={setPage} pageSize={pageSize} setPageSize={(s) => { setPageSize(s); setPage(1); }} total={lista.length} totalPages={totalPages} />
      </CardContent></Card>
      {nova && <NotaDialog {...{ coops, planos, assinaturas, boletos, notas: todas, config, ambiente }} corrigir={nova.corrigir} onClose={() => setNova(null)} />}
      {configurando && <ConfigFiscalDialog config={config} ambiente={ambiente} onClose={() => setConfigurando(false)} />}
      <ConfirmarDialog pedido={pedido} onClose={() => setPedido(null)} />
      <Dialog open={!!motivo} onOpenChange={(o) => !o && setMotivo(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader><DialogTitle>{motivo?.status === 'ERROR' ? 'Por que a nota não saiu' : 'Cancelamento negado'}</DialogTitle><DialogDescription className="whitespace-pre-wrap text-foreground">{motivo?.status_description || 'O Asaas não informou o motivo. Use "Sincronizar Status" ou veja a nota no painel do Asaas.'}</DialogDescription></DialogHeader>
          <DialogFooter className="gap-2"><Button variant="outline" onClick={() => setMotivo(null)}>Fechar</Button>{motivo?.status === 'ERROR' && !outroAmbiente(motivo) && <Button onClick={() => { setNova({ corrigir: motivo }); setMotivo(null); }}>Corrigir e emitir</Button>}</DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
