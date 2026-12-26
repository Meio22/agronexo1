import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog';
import { NFeStatusBadge } from './NFeStatusBadge';
import { useNFeDocuments, type NFeStatus } from '@/hooks/useNFeDocuments';
import { useToast } from '@/hooks/use-toast';
import { formatCurrency } from '@/lib/utils';
import { formatDateBR } from '@/utils/dateUtils';
import { Badge } from '@/components/ui/badge';
import { Ban, FileCode, FileText, PenLine, RefreshCw, RotateCcw } from 'lucide-react';


const statusOptions: { value: NFeStatus | 'all'; label: string }[] = [
  { value: 'all', label: 'Todos' },
  { value: 'rascunho', label: 'Rascunho' },
  { value: 'enviada', label: 'Enviada' },
  { value: 'processando', label: 'Processando' },
  { value: 'autorizada', label: 'Autorizada' },
  { value: 'rejeitada', label: 'Rejeitada' },
  { value: 'cancelada', label: 'Cancelada' },
  { value: 'denegada', label: 'Denegada' },
];

const tipoLabels: Record<string, string> = { nfe: 'NF-e', nfce: 'NFC-e', nfse: 'NFS-e' };

interface NFeListProps {
  onEmitClick?: () => void;
  onReissueClick?: (documentId: string) => void;
}

export function NFeList({ onEmitClick, onReissueClick }: NFeListProps) {
  const { documents, loading, refetch, cancelNFe, syncStatus, sendCorrecao, openDocumento } = useNFeDocuments();
  const { toast } = useToast();
  const [filters, setFilters] = useState({ status: 'all' as NFeStatus | 'all', tipo: 'all', search: '' });
  const [syncing, setSyncing] = useState(false);
  const [mostrarOcultas, setMostrarOcultas] = useState(false);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [cancelDialog, setCancelDialog] = useState<{ open: boolean; id: string | null; justificativa: string }>({
    open: false,
    id: null,
    justificativa: '',
  });
  const [correcaoDialog, setCorrecaoDialog] = useState<{ open: boolean; id: string | null; texto: string }>({
    open: false,
    id: null,
    texto: '',
  });

  const filtered = documents.filter((doc) => {
    const matchesStatus =
      filters.status === 'all'
        ? mostrarOcultas || !['rejeitada', 'cancelada'].includes(doc.status)
        : doc.status === filters.status;
    const tipo = (doc as any).tipo_documento_fiscal || 'nfe';
    const matchesTipo = filters.tipo === 'all' || tipo === filters.tipo;
    const search = filters.search.toLowerCase();
    const destName = (doc.destinatario as any)?.nome?.toLowerCase() || '';
    const matchesSearch =
      !search ||
      destName.includes(search) ||
      String(doc.numero).includes(search) ||
      (doc.chave_acesso || '').includes(search);
    return matchesStatus && matchesTipo && matchesSearch;
  });

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const currentPage = Math.min(page, totalPages);
  const paginated = filtered.slice((currentPage - 1) * pageSize, currentPage * pageSize);

  const handleSync = async () => {
    setSyncing(true);
    const result = await syncStatus();
    setSyncing(false);
    if (result.error) {
      toast({ title: 'Erro ao sincronizar', description: result.error, variant: 'destructive' });
    } else {
      const synced = Array.isArray((result.data as any)?.documents)
        ? (result.data as any).documents
        : [(result.data as any)?.document].filter(Boolean);
      const duplicated = synced.find((doc: any) => String(doc?.cstat) === '539');
      const conflictNumber = duplicated?.provider_response?.sequence_recovery?.numero_conflitante;
      toast({
        title: duplicated ? 'Duplicidade identificada' : 'Status atualizado',
        description: duplicated
          ? `A Notaas reutilizou a NF-e nº ${conflictNumber || duplicated.numero}. A emissão permanece bloqueada até o alinhamento no provedor.`
          : 'Consulta realizada na Notaas.',
        variant: duplicated ? 'destructive' : 'default',
      });
    }
  };

  const handleDocumentSync = async (id: string) => {
    const result = await syncStatus(id);
    if (result.error) {
      toast({ title: 'Erro ao atualizar status', description: result.error, variant: 'destructive' });
      return;
    }
    const doc = (result.data as any)?.document;
    const conflictNumber = doc?.provider_response?.sequence_recovery?.numero_conflitante;
    toast({
      title: String(doc?.cstat) === '539' ? 'Duplicidade identificada' : 'Status atualizado',
      description: String(doc?.cstat) === '539'
        ? `A Notaas reutilizou a NF-e nº ${conflictNumber || doc.numero}. A emissão permanece bloqueada até o alinhamento no provedor.`
        : 'Consulta realizada na Notaas.',
      variant: String(doc?.cstat) === '539' ? 'destructive' : 'default',
    });
  };

  const handleOpen = async (id: string, formato: 'pdf' | 'xml') => {
    const result = await openDocumento(id, formato);
    if (result.error) {
      toast({ title: `Erro ao abrir ${formato.toUpperCase()}`, description: result.error, variant: 'destructive' });
    }
  };

  const handleCancel = async () => {
    if (!cancelDialog.id || !cancelDialog.justificativa) return;
    if (cancelDialog.justificativa.length < 15) {
      toast({ title: 'Justificativa muito curta', description: 'Mínimo 15 caracteres.', variant: 'destructive' });
      return;
    }
    const result = await cancelNFe(cancelDialog.id, cancelDialog.justificativa);
    setCancelDialog({ open: false, id: null, justificativa: '' });
    if (result.error) {
      toast({ title: 'Erro ao cancelar', description: result.error, variant: 'destructive' });
    } else {
      toast({ title: 'Cancelamento solicitado', description: 'Acompanhe o status da nota.' });
    }
  };

  const handleCorrecao = async () => {
    if (!correcaoDialog.id) return;
    if (correcaoDialog.texto.length < 15) {
      toast({ title: 'Correção muito curta', description: 'Mínimo 15 caracteres.', variant: 'destructive' });
      return;
    }
    const result = await sendCorrecao(correcaoDialog.id, correcaoDialog.texto);
    setCorrecaoDialog({ open: false, id: null, texto: '' });
    if (result.error) {
      toast({ title: 'Erro na carta de correção', description: result.error, variant: 'destructive' });
    } else {
      toast({ title: 'Carta de correção enviada' });
    }
  };

  return (
    <Card>
      <CardHeader>
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <CardTitle>Notas Fiscais Emitidas</CardTitle>
            <CardDescription>Histórico e acompanhamento de NF-e, NFC-e e NFS-e.</CardDescription>
          </div>
          <div className="flex gap-2">
            <Button variant="outline" size="icon" title="Recarregar" onClick={() => refetch()}>
              <RefreshCw className="h-4 w-4" />
            </Button>
            <Button variant="outline" onClick={handleSync} disabled={syncing}>
              {syncing ? 'Sincronizando...' : 'Sincronizar pendentes'}
            </Button>
            <Button onClick={onEmitClick}>Emitir Nova</Button>
          </div>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          <div className="space-y-2">
            <Label>Status</Label>
            <Select value={filters.status} onValueChange={(v) => setFilters({ ...filters, status: v as NFeStatus | 'all' })}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {statusOptions.map((opt) => (
                  <SelectItem key={opt.value} value={opt.value}>
                    {opt.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <Label>Tipo</Label>
            <Select value={filters.tipo} onValueChange={(v) => setFilters({ ...filters, tipo: v })}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Todos</SelectItem>
                <SelectItem value="nfe">NF-e</SelectItem>
                <SelectItem value="nfce">NFC-e</SelectItem>
                <SelectItem value="nfse">NFS-e</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2 md:col-span-2">
            <Label>Buscar</Label>
            <Input
              placeholder="Destinatário, número, chave de acesso..."
              value={filters.search}
              onChange={(e) => setFilters({ ...filters, search: e.target.value })}
            />
          </div>
        </div>
        <label className="flex items-center gap-2 text-sm text-muted-foreground">
          <input
            type="checkbox"
            checked={mostrarOcultas}
            onChange={(e) => { setMostrarOcultas(e.target.checked); setPage(1); }}
          />
          Mostrar rejeitadas e canceladas
        </label>

        <div className="border rounded-lg overflow-hidden">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Nº / Série</TableHead>
                <TableHead>Tipo</TableHead>
                <TableHead>Destinatário</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Valor</TableHead>
                <TableHead>Emissão</TableHead>
                <TableHead className="text-right">Ações</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                <TableRow>
                  <TableCell colSpan={7} className="text-center py-8">
                    Carregando...
                  </TableCell>
                </TableRow>
              ) : filtered.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={7} className="text-center py-8 text-muted-foreground">
                    Nenhuma nota encontrada.
                  </TableCell>
                </TableRow>
              ) : (
                paginated.map((doc) => {
                  const tipo = (doc as any).tipo_documento_fiscal || 'nfe';
                  return (
                    <TableRow key={doc.id}>
                      <TableCell>
                        {doc.numero ? (
                          <span className="font-mono">
                            {doc.serie}-{doc.numero}
                          </span>
                        ) : (
                          <span className="text-muted-foreground">Aguardando autorização</span>
                        )}
                      </TableCell>
                      <TableCell>
                        <Badge variant="secondary">{tipoLabels[tipo] || tipo}</Badge>
                      </TableCell>
                      <TableCell>{(doc.destinatario as any)?.nome || '-'}</TableCell>
                      <TableCell>
                        <NFeStatusBadge status={doc.status} />
                        {doc.status === 'rejeitada' && (doc as any).xmotivo && (
                          <p className="text-xs text-muted-foreground mt-1 max-w-[220px]">{(doc as any).xmotivo}</p>
                        )}
                        {(doc as any).provider_response?.reissued_as && (
                          <Badge variant="outline" className="mt-1">Reemitida</Badge>
                        )}
                      </TableCell>
                      <TableCell>{formatCurrency(doc.total_value)}</TableCell>
                      <TableCell>{formatDateBR(doc.data_emissao)}</TableCell>

                      <TableCell className="text-right">
                        <div className="flex justify-end gap-1">
                          <Button variant="ghost" size="icon" title="Baixar PDF" onClick={() => handleOpen(doc.id, 'pdf')}>
                            <FileText className="h-4 w-4" />
                          </Button>
                          <Button variant="ghost" size="icon" title="Baixar XML" onClick={() => handleOpen(doc.id, 'xml')}>
                            <FileCode className="h-4 w-4" />
                          </Button>
                          <Button variant="ghost" size="icon" title="Atualizar status" onClick={() => handleDocumentSync(doc.id)}>
                            <RefreshCw className="h-4 w-4" />
                          </Button>
                          {['rejeitada', 'denegada', 'rascunho', 'cancelada'].includes(doc.status) && onReissueClick && (
                            <Button
                              variant="ghost"
                              size="icon"
                              title="Editar e emitir novamente"
                              onClick={() => onReissueClick(doc.id)}
                            >
                              <RotateCcw className="h-4 w-4" />
                            </Button>
                          )}
                          {doc.status === 'autorizada' && tipo !== 'nfse' && (
                            <Button
                              variant="ghost"
                              size="icon"
                              title="Carta de correção"
                              onClick={() => setCorrecaoDialog({ open: true, id: doc.id, texto: '' })}
                            >
                              <PenLine className="h-4 w-4" />
                            </Button>
                          )}
                          {doc.status === 'autorizada' && (
                            <Button
                              variant="ghost"
                              size="icon"
                              title="Cancelar nota"
                              onClick={() => setCancelDialog({ open: true, id: doc.id, justificativa: '' })}
                            >
                              <Ban className="h-4 w-4" />
                            </Button>
                          )}
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })
              )}
            </TableBody>
          </Table>
        </div>
        {filtered.length > 0 && (
          <div className="flex flex-col sm:flex-row items-center justify-between gap-2 mt-4 text-sm">
            <div className="flex items-center gap-2 text-muted-foreground">
              <span>Mostrando {(currentPage - 1) * pageSize + 1}–{Math.min(currentPage * pageSize, filtered.length)} de {filtered.length}</span>
              <Select value={String(pageSize)} onValueChange={(v) => { setPageSize(Number(v)); setPage(1); }}>
                <SelectTrigger className="h-8 w-[90px]"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {[10, 20, 50, 100].map((n) => (
                    <SelectItem key={n} value={String(n)}>{n}/pág</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="flex items-center gap-2">
              <Button variant="outline" size="sm" disabled={currentPage <= 1} onClick={() => setPage(currentPage - 1)}>Anterior</Button>
              <span>Página {currentPage} de {totalPages}</span>
              <Button variant="outline" size="sm" disabled={currentPage >= totalPages} onClick={() => setPage(currentPage + 1)}>Próxima</Button>
            </div>
          </div>
        )}
      </CardContent>

      <Dialog open={cancelDialog.open} onOpenChange={(open) => setCancelDialog({ ...cancelDialog, open })}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Cancelar nota fiscal</DialogTitle>
            <DialogDescription>Informe o motivo do cancelamento (mínimo 15 caracteres).</DialogDescription>
          </DialogHeader>
          <textarea
            className="w-full min-h-[100px] rounded-md border border-input bg-background px-3 py-2 text-sm"
            value={cancelDialog.justificativa}
            onChange={(e) => setCancelDialog({ ...cancelDialog, justificativa: e.target.value })}
            placeholder="Ex: Cancelamento por erro no valor da nota fiscal..."
          />
          <DialogFooter>
            <Button variant="outline" onClick={() => setCancelDialog({ open: false, id: null, justificativa: '' })}>
              Voltar
            </Button>
            <Button variant="destructive" onClick={handleCancel}>
              Confirmar Cancelamento
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={correcaoDialog.open} onOpenChange={(open) => setCorrecaoDialog({ ...correcaoDialog, open })}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Carta de correção (CC-e)</DialogTitle>
            <DialogDescription>Descreva a correção (mínimo 15 caracteres). Não é possível corrigir valores ou destinatário.</DialogDescription>
          </DialogHeader>
          <textarea
            className="w-full min-h-[100px] rounded-md border border-input bg-background px-3 py-2 text-sm"
            value={correcaoDialog.texto}
            onChange={(e) => setCorrecaoDialog({ ...correcaoDialog, texto: e.target.value })}
            placeholder="Ex: Correção da natureza da operação informada..."
          />
          <DialogFooter>
            <Button variant="outline" onClick={() => setCorrecaoDialog({ open: false, id: null, texto: '' })}>
              Voltar
            </Button>
            <Button onClick={handleCorrecao}>Enviar correção</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
  );
}
