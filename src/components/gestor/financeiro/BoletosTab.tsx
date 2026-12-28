import { useState } from 'react';
import { Copy, FileText, Loader2, Mail, MoreHorizontal, Plus, Search, XCircle } from 'lucide-react';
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
import { Assinatura, Boleto, Coop, cobranca, useAtualizarCobrancas } from '@/hooks/useCobrancas';
import { dataBR, reais } from '@/lib/cobranca';
import { FiltroBoletos, filtrarBoletos, resumoCobrancas } from '@/lib/resumoCobrancas';
import { BoletoDialog } from './BoletoDialog';
import { Confirmacao, ConfirmarDialog } from './ConfirmarDialog';

const BADGE = { PENDING: ['warn', 'A vencer'], RECEIVED: ['ok', 'Pago'], CONFIRMED: ['ok', 'Pago'], OVERDUE: ['bad', 'Vencido'], REFUNDED: ['neutral', 'Estornado'], CANCELLED: ['neutral', 'Cancelado'] } as const;
const semFiltro: FiltroBoletos = { coop: 'all', status: 'all', de: '', ate: '', busca: '' };
const quando = (d: string) => new Date(d).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
const qtd = (n: number) => `${n} ${n === 1 ? 'boleto' : 'boletos'}`;

export function BoletosTab({ coops, assinaturas, boletos }: { coops: Coop[]; assinaturas: Assinatura[]; boletos: Boleto[] }) {
  const atualizar = useAtualizarCobrancas();
  const [f, setF] = useState(semFiltro);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [novo, setNovo] = useState(false);
  const [enviando, setEnviando] = useState<string | null>(null);
  const [pedido, setPedido] = useState<Confirmacao | null>(null);

  const nome = (id: string) => coops.find((c) => c.id === id)?.name || '-';
  const filtrar = (p: Partial<FiltroBoletos>) => { setF({ ...f, ...p }); setPage(1); };
  const r = resumoCobrancas(boletos);
  const lista = filtrarBoletos(boletos, f, nome);
  const totalPages = Math.max(1, Math.ceil(lista.length / pageSize));
  const pag = Math.min(page, totalPages);

  const copiar = async (b: Boleto) => {
    try { await navigator.clipboard.writeText(b.linha_digitavel!); toast.success('Linha digitável copiada'); } catch { toast.error('O navegador não deixou copiar.'); }
  };
  const reenviar = async (b: Boleto) => {
    setEnviando(b.id);
    try { await cobranca({ acao: 'reenviar', boleto_id: b.id }); toast.success(`Boleto enviado para ${b.email_destino}.`); } catch (e: any) { toast.error(e.message); } finally { setEnviando(null); atualizar(); }
  };
  const cancelar = (b: Boleto) => setPedido({
    titulo: 'Cancelar cobrança?', botao: 'Cancelar cobrança',
    texto: `O boleto de ${reais(b.valor)} de ${nome(b.cooperativa_id)}, com vencimento em ${dataBR(b.data_vencimento)}, deixa de valer no banco. Esta ação não pode ser desfeita.`,
    executar: async () => { await cobranca({ acao: 'cancelar_boleto', boleto_id: b.id }); toast.success('Cobrança cancelada.'); atualizar(); },
  });

  return (
    <div className="space-y-4">
      <div className="flex justify-end"><Button onClick={() => setNovo(true)}><Plus className="mr-2 h-4 w-4" />Emitir Boleto Avulso</Button></div>
      <div className="grid gap-3 sm:grid-cols-3">
        <KpiCard label="Total recebido (mês)" value={reais(r.recebido.total)} detail={qtd(r.recebido.qtd)} />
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
          <TableHeader><TableRow><TableHead>Cooperativa</TableHead><TableHead>Descrição</TableHead><TableHead>Vencimento</TableHead><TableHead>Valor</TableHead><TableHead>Status</TableHead><TableHead>Envio de e-mail</TableHead><TableHead className="text-right">Ações</TableHead></TableRow></TableHeader>
          <TableBody>
            {lista.slice((pag - 1) * pageSize, pag * pageSize).map((b) => {
              const aberto = b.status === 'PENDING' || b.status === 'OVERDUE';
              const pdf = b.boleto_url || b.invoice_url;
              return (
                <TableRow key={b.id}>
                  <TableCell className="font-medium">{nome(b.cooperativa_id)}</TableCell>
                  <TableCell>{b.descricao || '-'}</TableCell>
                  <TableCell>{dataBR(b.data_vencimento)}</TableCell>
                  <TableCell className="whitespace-nowrap tabular-nums">{reais(b.valor)}</TableCell>
                  <TableCell><Badge variant={BADGE[b.status][0]}>{BADGE[b.status][1]}</Badge>{b.pago_em && <div className="text-xs text-muted-foreground">em {quando(b.pago_em).slice(0, 5)}</div>}</TableCell>
                  <TableCell className="max-w-56 text-sm">
                    {enviando === b.id ? <span className="flex items-center gap-1 text-muted-foreground"><Loader2 className="h-3 w-3 animate-spin" />Enviando...</span>
                      : b.email_enviado_em ? <>Enviado em {quando(b.email_enviado_em)}</> : <span className="text-muted-foreground">Não enviado</span>}
                    {b.email_erro && enviando !== b.id && <div className="text-xs text-destructive">{b.email_erro}</div>}
                    <div className="break-all text-xs text-muted-foreground">{b.email_destino}</div>
                  </TableCell>
                  <TableCell className="text-right">
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild><Button variant="ghost" size="icon" disabled={enviando === b.id} aria-label={`Ações do boleto ${b.descricao || ''}`}><MoreHorizontal className="h-4 w-4" /></Button></DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        <DropdownMenuItem disabled={!pdf} onClick={() => window.open(pdf!, '_blank', 'noopener,noreferrer')}><FileText className="mr-2 h-4 w-4" />Abrir boleto PDF</DropdownMenuItem>
                        <DropdownMenuItem disabled={!b.linha_digitavel || !aberto} onClick={() => copiar(b)}><Copy className="mr-2 h-4 w-4" />Copiar linha digitável</DropdownMenuItem>
                        <DropdownMenuItem disabled={!aberto} onClick={() => reenviar(b)}><Mail className="mr-2 h-4 w-4" />Reenviar por e-mail</DropdownMenuItem>
                        <DropdownMenuSeparator />
                        <DropdownMenuItem disabled={!aberto} className="text-destructive focus:text-destructive" onClick={() => cancelar(b)}><XCircle className="mr-2 h-4 w-4" />Cancelar cobrança</DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </TableCell>
                </TableRow>
              );
            })}
            {lista.length === 0 && <TableRow><TableCell colSpan={7} className="py-8 text-center text-muted-foreground">{boletos.length ? 'Nenhum boleto com esses filtros' : 'Nenhum boleto emitido'}</TableCell></TableRow>}
          </TableBody>
        </Table>
        <TablePagination page={pag} setPage={setPage} pageSize={pageSize} setPageSize={(s) => { setPageSize(s); setPage(1); }} total={lista.length} totalPages={totalPages} />
      </CardContent></Card>
      {novo && <BoletoDialog assinatura={null} onClose={() => setNovo(false)} coops={coops} assinaturas={assinaturas} />}
      <ConfirmarDialog pedido={pedido} onClose={() => setPedido(null)} />
    </div>
  );
}
