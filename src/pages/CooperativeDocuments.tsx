import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { useOrganization } from '@/contexts/OrganizationContext';
import { useOrganizationId } from '@/hooks/useOrganizationId';
import { BUCKET_DOCUMENTOS, documentos, useDocumentos, useGravarDocumento } from '@/hooks/useDocumentos';
import { DocumentoDialog, type PedidoDocumento } from '@/components/documents/DocumentoDialog';
import { HabilitacaoTab } from '@/components/documents/HabilitacaoTab';
import { HistoricoDialog } from '@/components/documents/HistoricoDialog';
import { todaySaoPaulo } from '@/lib/contractInForce';
import { DIAS_AVISO, TIPOS_DOCUMENTO, nomeTipo, resumoHabilitacao, situacaoDocumento, type CodigoDocumento, type Documento } from '@/lib/documentos';
import { dataBR } from '@/lib/vendas';
import { openStorageFile } from '@/utils/fileUpload';
import { normalizeProductName } from '@/utils/productKey';
import { toast } from 'sonner';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { KpiCard } from '@/components/ui/KpiCard';
import { Label } from '@/components/ui/label';
import { StatusPill } from '@/components/ui/StatusPill';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Select, SelectContent, SelectGroup, SelectItem, SelectLabel, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog';
import { Building2, Pencil, Plus, Trash2 } from 'lucide-react';

const CooperativeDocuments = () => {
  const orgId = useOrganizationId();
  const { currentOrganization, isOrgManager, isOrgAdmin, refetch } = useOrganization();

  const [orgEditOpen, setOrgEditOpen] = useState(false);
  const [orgForm, setOrgForm] = useState({
    name: '', cnpj: '', email: '', phone: '', address: '', city: '', state: '',
  });
  const [orgSaving, setOrgSaving] = useState(false);

  const openOrgEdit = () => {
    if (!currentOrganization) return;
    setOrgForm({
      name: currentOrganization.name ?? '',
      cnpj: currentOrganization.cnpj ?? '',
      email: currentOrganization.email ?? '',
      phone: currentOrganization.phone ?? '',
      address: currentOrganization.address ?? '',
      city: currentOrganization.city ?? '',
      state: currentOrganization.state ?? '',
    });
    setOrgEditOpen(true);
  };

  const saveOrg = async () => {
    if (!currentOrganization) return;
    if (!orgForm.name.trim()) {
      toast.error('Informe a razão social.');
      return;
    }
    setOrgSaving(true);
    try {
      const { error } = await supabase
        .from('organizations')
        .update({
          name: orgForm.name.trim(),
          cnpj: orgForm.cnpj.trim() || null,
          email: orgForm.email.trim() || null,
          phone: orgForm.phone.trim() || null,
          address: orgForm.address.trim() || null,
          city: orgForm.city.trim() || null,
          state: orgForm.state.trim() || null,
        })
        .eq('id', currentOrganization.id);
      if (error) throw error;
      toast.success('Dados cadastrais atualizados.');
      setOrgEditOpen(false);
      await refetch();
    } catch (e: any) {
      toast.error('Erro ao atualizar: ' + (e?.message ?? 'desconhecido'));
    } finally {
      setOrgSaving(false);
    }
  };


  const hoje = todaySaoPaulo();
  const { user } = useAuth();
  const { data, isError, refetch: reler } = useDocumentos(orgId);
  const docs = useMemo(() => data?.docs ?? [], [data]), itens = data?.itens ?? [];
  const gravar = useGravarDocumento();
  const [params, setParams] = useSearchParams();
  const [tipo, setTipo] = useState('all');
  const [status, setStatus] = useState<CodigoDocumento | null>(null);
  const [busca, setBusca] = useState('');
  const [pedido, setPedido] = useState<PedidoDocumento | null>(null);
  const [historico, setHistorico] = useState<Documento | null>(null);
  const [excluindo, setExcluindo] = useState<Documento | null>(null);

  const canManage = isOrgManager();
  const canDelete = isOrgAdmin();
  const aba = params.get('aba') === 'habilitacao' ? 'habilitacao' : 'documentos';

  // Chegou de um alerta: abre a renovação do documento
  const renovar = params.get('renovar');
  useEffect(() => {
    if (!renovar || !data) return;
    const doc = data.docs.find((d) => d.id === renovar);
    if (doc && canManage) setPedido({ modo: 'renovar', doc });
    setParams({}, { replace: true });
  }, [renovar, data, canManage, setParams]);

  const q = normalizeProductName(busca);
  const visiveis = docs.filter((d) => (tipo === 'all' || d.document_type === tipo) && (!status || situacaoDocumento(d.expiry_date, hoje).codigo === status)
    && (!q || normalizeProductName([d.name, d.document_number, d.issuer, nomeTipo(d.document_type, d.custom_type_label)].join(' ')).includes(q)));
  const conta = (c: CodigoDocumento) => docs.filter((d) => situacaoDocumento(d.expiry_date, hoje).codigo === c).length;
  const hab = resumoHabilitacao(itens, docs, hoje);
  const filtrar = (c: CodigoDocumento) => ({ active: status === c, onClick: () => { setStatus(status === c ? null : c); setParams({}, { replace: true }); } });

  const abrir = async (caminho: string) => {
    try { await openStorageFile(BUCKET_DOCUMENTOS, caminho); } catch { toast.error('Não foi possível abrir o arquivo.'); }
  };
  const excluir = async () => {
    try { await gravar.mutateAsync(() => documentos.excluir(excluindo!)); toast.success('Documento excluído.'); } catch (e) { toast.error((e as Error).message); }
    setExcluindo(null);
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Documentos da Cooperativa</h1>
          <p className="text-muted-foreground">
            Estatuto, atas, certidões e licenças em um só lugar, com aviso antes de vencer.
          </p>
        </div>
        {canManage && (
          <Button onClick={() => setPedido({ modo: 'novo' })}>
            <Plus className="h-4 w-4 mr-2" /> Enviar documento
          </Button>
        )}
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <KpiCard label="Documentos" value={docs.length} detail="guardados aqui" active={!status && aba === 'documentos'} onClick={() => { setStatus(null); setParams({}, { replace: true }); }} />
        <KpiCard label="Vencidos" value={conta('vencido')} detail={conta('vencido') ? 'renove antes da próxima chamada' : 'nenhum vencido'} {...filtrar('vencido')} />
        <KpiCard label={`Vencem em ${DIAS_AVISO} dias`} value={conta('vencendo')} detail="aparecem nos alertas" {...filtrar('vencendo')} />
        <KpiCard label="Habilitação PNAE e PAA" value={`${hab.prontos} de ${hab.total}`} detail="itens prontos hoje" active={aba === 'habilitacao'} onClick={() => setParams({ aba: 'habilitacao' }, { replace: true })} />
      </div>

      {isError ? (
        <Card><CardContent className="flex flex-wrap items-center gap-3 p-6"><p>Não foi possível carregar os documentos.</p><Button variant="outline" onClick={() => void reler()}>Tentar de novo</Button></CardContent></Card>
      ) : !data ? <p className="py-10 text-center text-muted-foreground">Carregando...</p> : (
        <Tabs value={aba} onValueChange={(v) => setParams(v === 'habilitacao' ? { aba: v } : {}, { replace: true })}>
          <TabsList><TabsTrigger value="documentos">Documentos</TabsTrigger><TabsTrigger value="habilitacao">Habilitação PNAE e PAA</TabsTrigger></TabsList>
          <TabsContent value="habilitacao"><HabilitacaoTab org={orgId!} docs={docs} itens={itens} hoje={hoje} podeEditar={canManage} pedir={setPedido} /></TabsContent>
          <TabsContent value="documentos">
            <Card>
              <CardHeader className="flex-row flex-wrap items-center gap-3 space-y-0">
                <Input aria-label="Buscar documento" className="min-w-[14rem] flex-1" placeholder="Buscar por nome, número ou órgão" value={busca} onChange={(e) => setBusca(e.target.value)} />
                <Select value={tipo} onValueChange={setTipo}>
                  <SelectTrigger aria-label="Tipo de documento" className="w-full sm:w-64"><SelectValue /></SelectTrigger>
                  <SelectContent><SelectItem value="all">Todos os tipos</SelectItem>{TIPOS_DOCUMENTO.map((g) => <SelectGroup key={g.grupo}><SelectLabel>{g.grupo}</SelectLabel>{g.tipos.map(([id, n]) => <SelectItem key={id} value={id}>{n}</SelectItem>)}</SelectGroup>)}</SelectContent>
                </Select>
              </CardHeader>
              <CardContent>
                <Table>
                  <TableHeader><TableRow><TableHead>Documento</TableHead><TableHead>Emissão</TableHead><TableHead>Validade</TableHead><TableHead>Versão</TableHead><TableHead className="text-right">Ações</TableHead></TableRow></TableHeader>
                  <TableBody>
                    {visiveis.length === 0 && <TableRow><TableCell colSpan={5} className="py-10 text-center text-muted-foreground">{docs.length ? 'Nenhum documento com estes filtros.' : 'Nenhum documento enviado ainda.'}</TableCell></TableRow>}
                    {visiveis.map((d) => {
                      const s = situacaoDocumento(d.expiry_date, hoje), t = nomeTipo(d.document_type, d.custom_type_label);
                      return (
                        <TableRow key={d.id}>
                          <TableCell className="min-w-[14rem]"><div className="font-medium">{d.name}</div><div className="text-xs text-muted-foreground">{[t !== d.name && t, d.document_number && `Nº ${d.document_number}`, d.issuer].filter(Boolean).join(', ')}</div></TableCell>
                          <TableCell className="whitespace-nowrap">{dataBR(d.issue_date) || '–'}</TableCell>
                          <TableCell><StatusPill tone={s.tone}>{s.texto}</StatusPill></TableCell>
                          <TableCell>{d.version > 1 ? <Button size="sm" variant="link" className="h-auto p-0" onClick={() => setHistorico(d)}>{d.version}<span className="sr-only">: ver versões de {d.name}</span></Button> : d.version}</TableCell>
                          <TableCell>
                            <div className="flex justify-end gap-1">
                              {d.file_path ? <Button size="sm" variant="outline" onClick={() => void abrir(d.file_path!)}>Abrir<span className="sr-only"> {d.name}</span></Button> : <span className="self-center text-xs text-muted-foreground">Sem arquivo</span>}
                              {canManage && d.expiry_date && <Button size="sm" variant={s.tone === 'bad' || s.tone === 'warn' ? 'default' : 'outline'} onClick={() => setPedido({ modo: 'renovar', doc: d })}>Renovar<span className="sr-only"> {d.name}</span></Button>}
                              {canManage && !d.expiry_date && <Button size="sm" variant="outline" onClick={() => setPedido({ modo: 'renovar', doc: d })}>Nova versão<span className="sr-only"> de {d.name}</span></Button>}
                              {canManage && <Button size="sm" variant="ghost" aria-label={`Corrigir ${d.name}`} onClick={() => setPedido({ modo: 'corrigir', doc: d })}><Pencil className="h-4 w-4" /></Button>}
                              {canDelete && <Button size="sm" variant="ghost" aria-label={`Excluir ${d.name}`} onClick={() => setExcluindo(d)}><Trash2 className="h-4 w-4 text-destructive" /></Button>}
                            </div>
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      )}

      {/* Dados cadastrais */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between gap-2">
          <CardTitle className="flex items-center gap-2">
            <Building2 className="h-5 w-5" /> Dados Cadastrais
          </CardTitle>
          {canManage && currentOrganization && (
            <Button size="sm" variant="outline" onClick={openOrgEdit}>
              <Pencil className="h-4 w-4 mr-1" /> Editar
            </Button>
          )}
        </CardHeader>
        <CardContent>
          {currentOrganization ? (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 text-sm">
              <div><span className="text-muted-foreground">Razão Social:</span><div className="font-medium">{currentOrganization.name}</div></div>
              <div><span className="text-muted-foreground">CNPJ:</span><div className="font-medium">{currentOrganization.cnpj ?? '—'}</div></div>
              <div><span className="text-muted-foreground">E-mail:</span><div className="font-medium">{currentOrganization.email ?? '—'}</div></div>
              <div><span className="text-muted-foreground">Telefone:</span><div className="font-medium">{currentOrganization.phone ?? '—'}</div></div>
              <div><span className="text-muted-foreground">Endereço:</span><div className="font-medium">{currentOrganization.address ?? '—'}</div></div>
              <div><span className="text-muted-foreground">Cidade/UF:</span><div className="font-medium">{[currentOrganization.city, currentOrganization.state].filter(Boolean).join(' / ') || '—'}</div></div>
            </div>
          ) : (
            <p className="text-muted-foreground">Nenhuma organização selecionada.</p>
          )}
        </CardContent>
      </Card>

      {pedido && orgId && <DocumentoDialog pedido={pedido} org={orgId} usuario={user?.id ?? null} onClose={() => setPedido(null)} />}
      {historico && <HistoricoDialog doc={historico} abrir={(c) => void abrir(c)} onClose={() => setHistorico(null)} />}
      <AlertDialog open={!!excluindo} onOpenChange={(o) => !o && setExcluindo(null)}>
        <AlertDialogContent>
          <AlertDialogHeader><AlertDialogTitle>Excluir {excluindo?.name}?</AlertDialogTitle><AlertDialogDescription>O documento, todas as versões e os arquivos serão apagados. Não dá para desfazer.</AlertDialogDescription></AlertDialogHeader>
          <AlertDialogFooter><AlertDialogCancel>Cancelar</AlertDialogCancel><AlertDialogAction onClick={() => void excluir()}>Excluir</AlertDialogAction></AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Edit dados cadastrais */}
      <Dialog open={orgEditOpen} onOpenChange={setOrgEditOpen}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>Editar Dados Cadastrais</DialogTitle>
          </DialogHeader>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div className="md:col-span-2">
              <Label>Razão Social *</Label>
              <Input value={orgForm.name} onChange={e => setOrgForm({ ...orgForm, name: e.target.value })} maxLength={200} />
            </div>
            <div>
              <Label>CNPJ</Label>
              <Input value={orgForm.cnpj} onChange={e => setOrgForm({ ...orgForm, cnpj: e.target.value })} maxLength={20} />
            </div>
            <div>
              <Label>Telefone</Label>
              <Input value={orgForm.phone} onChange={e => setOrgForm({ ...orgForm, phone: e.target.value })} maxLength={30} />
            </div>
            <div className="md:col-span-2">
              <Label>E-mail</Label>
              <Input type="email" value={orgForm.email} onChange={e => setOrgForm({ ...orgForm, email: e.target.value })} maxLength={150} />
            </div>
            <div className="md:col-span-2">
              <Label>Endereço</Label>
              <Input value={orgForm.address} onChange={e => setOrgForm({ ...orgForm, address: e.target.value })} maxLength={250} />
            </div>
            <div>
              <Label>Cidade</Label>
              <Input value={orgForm.city} onChange={e => setOrgForm({ ...orgForm, city: e.target.value })} maxLength={100} />
            </div>
            <div>
              <Label>UF</Label>
              <Input value={orgForm.state} onChange={e => setOrgForm({ ...orgForm, state: e.target.value.toUpperCase() })} maxLength={2} />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOrgEditOpen(false)} disabled={orgSaving}>Cancelar</Button>
            <Button onClick={saveOrg} disabled={orgSaving}>{orgSaving ? 'Salvando...' : 'Salvar'}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default CooperativeDocuments;
