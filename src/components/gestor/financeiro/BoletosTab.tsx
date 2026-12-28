import { useState } from 'react';
import { BookOpen, Copy, FileText, Loader2, Mail, MoreHorizontal, Pencil, Plus, ReceiptText, RefreshCw, Search, XCircle } from 'lucide-react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { Input } from '@/components/ui/input';
import { KpiCard } from '@/components/ui/KpiCard';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { TablePagination } from '@/components/ui/TablePagination';
import { Ambiente, Assinatura, Boleto, ConfigFiscal, Coop, Nota, Plano, baixarCarne, cobranca, useAtualizarCobrancas } from '@/hooks/useCobrancas';
import { dataBR, reais } from '@/lib/cobranca';
import { FiltroBoletos, diferenca, filtrarBoletos, resumoCobrancas } from '@/lib/resumoCobrancas';
import { BoletoDialog, EditarBoletoDialog } from './BoletoDialog';
import { Confirmacao, ConfirmarDialog } from './ConfirmarDialog';
import { NotaDialog, semNota } from './NotaDialog';
import { BADGE_NOTA } from './NotasTab';

const BADGE = { PENDING: ['warn', 'A vencer'], RECEIVED: ['ok', 'Pago'], CONFIRMED: ['ok', 'Pago'], OVERDUE: ['bad', 'Vencido'], REFUNDED: ['neutral', 'Estornado'], CANCELLED: ['neutral', 'Cancelado'] } as const;
const semFiltro: FiltroBoletos = { coop: 'all', status: 'all', de: '', ate: '', busca: '' };
const quando = (d: string) => new Date(d).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
const qtd = (n: number) => `${n} ${n === 1 ? 'boleto' : 'boletos'}`;

const comSinal = (v: number) => (v > 0 ? `+${reais(v)} de juros e multa` : `-${reais(-v)} de desconto`);

export function BoletosTab({ coops, planos, assinaturas, boletos: todos, notas, config, ambiente }: { coops: Coop[]; planos: Plano[]; assinaturas: Assinatura[]; boletos: Boleto[]; notas: Nota[]; config: ConfigFiscal | null; ambiente?: Ambiente }) {
  const atualizar = useAtualizarCobrancas();
  const [f, setF] = useState(semFiltro);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [novo, setNovo] = useState(false);
  const [faturando, setFaturando] = useState<Boleto | null>(null);
  const [editando, setEditando] = useState<Boleto | null>(null);
  const [ocupado, setOcupado] = useState<{ id: string; texto: string } | null>(null);
  const [pedido, setPedido] = useState<Confirmacao | null>(null);

  const nome = (id: string) => coops.find((c) => c.id === id)?.name || '-';
  const filtrar = (p: Partial<FiltroBoletos>) => { setF({ ...f, ...p }); setPage(1); };
  // Emissões que o Asaas nunca recebeu ficam só no banco, para um aviso atrasado ainda achar a linha
  const boletos = todos.filter((b) => b.asaas_payment_id || b.status !== 'CANCELLED');
  const outroAmbiente = (b: Boleto) => !!ambiente && !!b.ambiente && b.ambiente !== ambiente;
  const r = resumoCobrancas(boletos.filter((b) => !outroAmbiente(b)));
  const lista = filtrarBoletos(boletos, f, nome);
  const notaDe = new Map(notas.filter((n) => n.status !== 'CANCELED').map((n) => [n.cobranca_id, n]));
  const faturaveis = new Set(semNota(boletos, notas, ambiente).map((b) => b.id));
  const totalPages = Math.max(1, Math.ceil(lista.length / pageSize));
  const pag = Math.min(page, totalPages);

  /** Mostra o andamento na linha e o erro num aviso. */
  const fazer = async (b: Boleto, texto: string, f: () => Promise<unknown>) => {
    setOcupado({ id: b.id, texto });
    try { await f(); } catch (e: any) { toast.error(e.message); } finally { setOcupado(null); atualizar(); }
  };
  const copiar = async (b: Boleto) => {
    let linha = b.identification_field;
    if (!linha) await fazer(b, 'Buscando a linha...', async () => { linha = (await cobranca({ acao: 'get_identification_field', boleto_id: b.id })).identification_field; });
    if (!linha) return;
    try { await navigator.clipboard.writeText(linha); toast.success('Linha digitável copiada'); } catch { toast.error('O navegador não deixou copiar.'); }
  };
  const reenviar = (b: Boleto) => fazer(b, 'Enviando...', async () => { await cobranca({ acao: 'send_boleto_email', boleto_id: b.id }); toast.success(`Boleto enviado para ${b.email_destino}.`); });
  const conferir = (b: Boleto) => fazer(b, 'Conferindo...', async () => {
    const r = await cobranca({ acao: 'check_boleto', boleto_id: b.id });
    if (r.encontrado) toast.success('O Asaas confirmou a emissão. Se quiser, envie o boleto por e-mail.'); else toast.info('O Asaas não recebeu este boleto. Ele saiu da lista: emita de novo.', { duration: 12000 });
  });
  const cancelar = (b: Boleto) => setPedido({
    titulo: 'Cancelar cobrança?', botao: 'Cancelar cobrança',
    texto: `O boleto de ${reais(b.valor)} de ${nome(b.cooperativa_id)}, com vencimento em ${dataBR(b.data_vencimento)}, deixa de valer no banco. Esta ação não pode ser desfeita.`,
    executar: async () => { await cobranca({ acao: 'cancel_boleto', boleto_id: b.id }); toast.success('Cobrança cancelada.'); atualizar(); },
  });
  const cancelarCarne = (b: Boleto) => setPedido({
    titulo: 'Cancelar o carnê?', botao: 'Cancelar parcelas em aberto',
    texto: `Todas as parcelas em aberto deste carnê de ${nome(b.cooperativa_id)} deixam de valer no banco. As já pagas não mudam. Esta ação não pode ser desfeita.`,
    executar: async () => {
      const r = await cobranca({ acao: 'cancel_boleto', boleto_id: b.id, todas: true });
      toast.success(`${qtd(r.canceladas)} do carnê ${r.canceladas === 1 ? 'cancelado' : 'cancelados'}.`);
      if (r.restam) toast.warning(`${qtd(r.restam)} ainda em aberto no Asaas. Tente de novo em instantes.`, { duration: 12000 });
      atualizar();
    },
  });

  return (
    <div className="space-y-4">
      <div className="flex justify-end"><Button onClick={() => setNovo(true)}><Plus className="mr-2 h-4 w-4" />Emitir Boleto</Button></div>
      <div className="grid gap-3 sm:grid-cols-3">
        <KpiCard label="Total recebido (mês)" value={reais(r.recebido.total)} detail={r.recebido.diferenca ? `${qtd(r.recebido.qtd)} · ${comSinal(r.recebido.diferenca)}` : qtd(r.recebido.qtd)} />
        <KpiCard label="A receber" value={reais(r.aReceber.total)} detail={qtd(r.aReceber.qtd)} />
        <KpiCard label="Em atraso" value={reais(r.atraso.total)} detail={qtd(r.atraso.qtd)} />
      </div>
      <Card><CardContent className="space-y-4 pt-6">
        <div className="flex flex-wrap items-end gap-3">
          <div className="relative min-w-52 flex-1"><Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" /><Input className="pl-9" aria-label="Buscar boletos" placeholder="Buscar por cooperativa, descrição ou e-mail" value={f.busca} onChange={(e) => filtrar({ busca: e.target.value })} /></div>
          <Select value={f.coop} onValueChange={(coop) => filtrar({ coop })}><SelectTrigger className="w-52" aria-label="Filtrar cooperativa"><SelectValue /></SelectTrigger>
            <SelectContent><SelectItem value="all">Todas as cooperativas</SelectItem>{coops.map((c) => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}</SelectContent></Select>
          <Select value={f.status} onValueChange={(status) => filtrar({ status })}><SelectTrigger className="w-40" aria-label="Filtrar status"><SelectValue /></SelectTrigger>
            <SelectContent><SelectItem value="all">Todos os status</SelectItem><SelectItem value="PENDING">A vencer</SelectItem><SelectItem value="PAGO">Pago</SelectItem><SelectItem value="OVERDUE">Vencido</SelectItem><SelectItem value="REFUNDED">Estornado</SelectItem><SelectItem value="CANCELLED">Cancelado</SelectItem></SelectContent></Select>
          <div><Label htmlFor="f-de" className="text-xs">Vence de</Label><Input id="f-de" type="date" className="w-40" value={f.de} onChange={(e) => filtrar({ de: e.target.value })} /></div>
          <div><Label htmlFor="f-ate" className="text-xs">até</Label><Input id="f-ate" type="date" className="w-40" value={f.ate} onChange={(e) => filtrar({ ate: e.target.value })} /></div>
        </div>
        <Table>
          <TableHeader><TableRow><TableHead>Cooperativa</TableHead><TableHead>Descrição / Parcela</TableHead><TableHead>Vencimento</TableHead><TableHead>Valor</TableHead><TableHead>Status</TableHead><TableHead>Nota fiscal</TableHead><TableHead>Envio de e-mail</TableHead><TableHead className="text-right">Ações</TableHead></TableRow></TableHeader>
          <TableBody>
            {lista.slice((pag - 1) * pageSize, pag * pageSize).map((b) => {
              const aberto = b.status === 'PENDING' || b.status === 'OVERDUE';
              const pdf = b.bank_slip_url || b.invoice_url;
              const outro = outroAmbiente(b), confirmado = !!b.asaas_payment_id, dif = diferenca(b), uso = ocupado?.id === b.id;
              const pode = aberto && !outro, nf = notaDe.get(b.id);
              return (
                <TableRow key={b.id}>
                  <TableCell className="font-medium">{nome(b.cooperativa_id)}</TableCell>
                  <TableCell>{b.descricao || '-'}{b.total_parcelas && <div className="text-xs text-muted-foreground">Parcela {b.parcela_atual} de {b.total_parcelas}</div>}{outro && <div className="text-xs text-muted-foreground">Ambiente de {b.ambiente === 'sandbox' ? 'teste' : 'produção'}</div>}</TableCell>
                  <TableCell>{dataBR(b.data_vencimento)}</TableCell>
                  <TableCell className="whitespace-nowrap tabular-nums">{reais(b.valor)}{dif !== 0 && <div className="text-xs text-muted-foreground">Original {reais(b.original_value!)}<br />{comSinal(dif)}</div>}</TableCell>
                  <TableCell>{confirmado ? <Badge variant={BADGE[b.status][0]}>{BADGE[b.status][1]}</Badge> : <Badge variant="warn">Não confirmado</Badge>}{b.pago_em && <div className="text-xs text-muted-foreground">em {quando(b.pago_em).slice(0, 5)}</div>}</TableCell>
                  <TableCell>{nf ? <><Badge variant={BADGE_NOTA[nf.status][0]}>{BADGE_NOTA[nf.status][1]}</Badge>{nf.numero_nf && <div className="text-xs text-muted-foreground">nº {nf.numero_nf}</div>}</> : <span className="text-sm text-muted-foreground">Sem nota</span>}</TableCell>
                  <TableCell className="max-w-56 text-sm">
                    {uso ? <span className="flex items-center gap-1 text-muted-foreground"><Loader2 className="h-3 w-3 animate-spin" />{ocupado!.texto}</span>
                      : b.email_enviado_em ? <>Enviado em {quando(b.email_enviado_em)}</> : <span className="text-muted-foreground">Não enviado</span>}
                    {b.email_erro && !uso && <div className="text-xs text-destructive">{b.email_erro}</div>}
                    <div className="break-all text-xs text-muted-foreground">{b.email_destino}</div>
                  </TableCell>
                  <TableCell className="text-right">
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild><Button variant="ghost" size="icon" disabled={uso} aria-label={`Ações do boleto ${b.descricao || ''}${b.parcela_atual ? ` parcela ${b.parcela_atual}` : ''}`}><MoreHorizontal className="h-4 w-4" /></Button></DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        {!confirmado ? <DropdownMenuItem disabled={outro} onClick={() => conferir(b)}><RefreshCw className="mr-2 h-4 w-4" />Conferir emissão</DropdownMenuItem> : (
                          <>
                            <DropdownMenuItem disabled={!pdf} onClick={() => window.open(pdf!, '_blank', 'noopener,noreferrer')}><FileText className="mr-2 h-4 w-4" />Abrir boleto PDF</DropdownMenuItem>
                            {b.asaas_installment_id && <DropdownMenuItem disabled={outro} onClick={() => fazer(b, 'Baixando o carnê...', () => baixarCarne(b))}><BookOpen className="mr-2 h-4 w-4" />Baixar carnê PDF</DropdownMenuItem>}
                            <DropdownMenuItem disabled={!pode} onClick={() => copiar(b)}><Copy className="mr-2 h-4 w-4" />Copiar linha digitável</DropdownMenuItem>
                            <DropdownMenuItem disabled={!pode} onClick={() => setEditando(b)}><Pencil className="mr-2 h-4 w-4" />Editar valor/vencimento</DropdownMenuItem>
                            <DropdownMenuItem disabled={!pode} onClick={() => reenviar(b)}><Mail className="mr-2 h-4 w-4" />Reenviar e-mail</DropdownMenuItem>
                            <DropdownMenuItem disabled={!faturaveis.has(b.id)} onClick={() => setFaturando(b)}><ReceiptText className="mr-2 h-4 w-4" />Emitir Nota Fiscal</DropdownMenuItem>
                            <DropdownMenuSeparator />
                            <DropdownMenuItem disabled={!aberto} className="text-destructive focus:text-destructive" onClick={() => cancelar(b)}><XCircle className="mr-2 h-4 w-4" />Cancelar cobrança</DropdownMenuItem>
                            {b.asaas_installment_id && <DropdownMenuItem className="text-destructive focus:text-destructive" onClick={() => cancelarCarne(b)}><XCircle className="mr-2 h-4 w-4" />Cancelar carnê inteiro</DropdownMenuItem>}
                          </>
                        )}
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </TableCell>
                </TableRow>
              );
            })}
            {lista.length === 0 && <TableRow><TableCell colSpan={8} className="py-8 text-center text-muted-foreground">{boletos.length ? 'Nenhum boleto com esses filtros' : 'Nenhum boleto emitido'}</TableCell></TableRow>}
          </TableBody>
        </Table>
        <TablePagination page={pag} setPage={setPage} pageSize={pageSize} setPageSize={(s) => { setPageSize(s); setPage(1); }} total={lista.length} totalPages={totalPages} />
      </CardContent></Card>
      {novo && <BoletoDialog assinatura={null} onClose={() => setNovo(false)} coops={coops} planos={planos} assinaturas={assinaturas} />}
      {faturando && <NotaDialog {...{ coops, planos, assinaturas, boletos, notas, config, ambiente }} boleto={faturando} onClose={() => setFaturando(null)} />}
      {editando && <EditarBoletoDialog boleto={editando} cooperativa={nome(editando.cooperativa_id)} onClose={() => setEditando(null)} />}
      <ConfirmarDialog pedido={pedido} onClose={() => setPedido(null)} />
    </div>
  );
}
