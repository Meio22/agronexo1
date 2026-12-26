import { invokePnae } from '@/lib/pnaeDb';
import React, { useEffect, useState, useRef } from 'react';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Checkbox } from '@/components/ui/checkbox';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { supabase } from '@/integrations/supabase/client';
import { uploadFile, deleteFile, getFileUrl, openStorageFile } from '@/utils/fileUpload';
import { toast } from '@/hooks/use-toast';
import { FileText, Loader2, Plus, Send, Save, ArrowLeft, ArrowRight, Upload, Trash2, CheckCircle, Eye } from 'lucide-react';
import { format, parseISO } from 'date-fns';

interface CoopPropostasTabProps {
  cooperativaId: string;
}

interface EditalItem {
  id: string;
  nome_produto: string;
  quantidade: number;
  unidade: string;
  preco_teto: number;
  especificacao: string | null;
}

interface Production {
  id: string;
  member_id: string;
  member_name: string;
  product_type: string;
  quantity: number;
  unit: string;
  production_date: string;
}

interface SelectedProduction {
  id: string;
  quantidade: number;
}

interface PropostaItemForm {
  edital_item_id: string;
  nome_produto: string;
  unidade: string;
  quantidade_edital: number;
  preco_teto: number;
  preco_ofertado: string;
  cronograma_entrega: string;
  selected_productions: SelectedProduction[];
  searchFilter: string;
}

interface PropostaDoc {
  id: string;
  nome_arquivo: string;
  file_path: string;
  tipo_documento: string;
  created_at: string;
}

type WizardStep = 'elaboracao' | 'revisao' | 'documentos' | 'assinatura';

const STEP_LABELS: Record<WizardStep, string> = {
  elaboracao: '1. Elaboração',
  revisao: '2. Revisão',
  documentos: '3. Documentos',
  assinatura: '4. Assinatura',
};

const STEPS: WizardStep[] = ['elaboracao', 'revisao', 'documentos', 'assinatura'];

const DOC_TYPES = [
  'DAP Jurídica',
  'Certidão Negativa de Débitos',
  'Projeto de Venda',
  'Declaração de Produção',
  'Outro',
];

const CoopPropostasTab: React.FC<CoopPropostasTabProps> = ({ cooperativaId }) => {
  const [propostas, setPropostas] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [editais, setEditais] = useState<any[]>([]);
  const [selectedEditalId, setSelectedEditalId] = useState('');
  const [propostaItens, setPropostaItens] = useState<PropostaItemForm[]>([]);
  const [observacoes, setObservacoes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [loadingItens, setLoadingItens] = useState(false);
  const [allProductions, setAllProductions] = useState<Production[]>([]);

  // Wizard state
  const [currentStep, setCurrentStep] = useState<WizardStep>('elaboracao');
  const [savedPropostaId, setSavedPropostaId] = useState<string | null>(null);

  // Docs state
  const [docs, setDocs] = useState<PropostaDoc[]>([]);
  const [uploadingDoc, setUploadingDoc] = useState(false);
  const [selectedDocType, setSelectedDocType] = useState('Outro');
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Signature state
  const [assinadoPor, setAssinadoPor] = useState('');
  const [declaracaoAceita, setDeclaracaoAceita] = useState(false);

  // Detail view
  const [detailProposta, setDetailProposta] = useState<any | null>(null);
  const [detailDocs, setDetailDocs] = useState<PropostaDoc[]>([]);

  useEffect(() => {
    fetchPropostas();
    fetchEditais();
  }, [cooperativaId]);

  const fetchPropostas = async () => {
    setLoading(true);
    const { data, error } = await invokePnae('pnae-propostas', {
      body: { action: 'list-by-cooperativa', cooperativa_id: cooperativaId },
    });
    if (error) {
      toast({ title: 'Erro ao buscar propostas', variant: 'destructive' });
    } else {
      setPropostas(data?.propostas || []);
    }
    setLoading(false);
  };

  const fetchEditais = async () => {
    const { data } = await invokePnae('pnae-editais', {
      body: { action: 'list-by-cooperativa', cooperativa_id: cooperativaId },
    });
    setEditais((data?.editais || []).filter((e: any) => e.status === 'aberto'));
  };

  const fetchProductions = async () => {
    const { data } = await invokePnae('pnae-propostas', {
      body: { action: 'available-productions', cooperativa_id: cooperativaId },
    });
    setAllProductions(data?.productions || []);
  };

  const fetchDocs = async (propostaId: string) => {
    const { data } = await invokePnae('pnae-propostas', {
      body: { action: 'list-documentos', proposta_id: propostaId },
    });
    setDocs(data?.documentos || []);
  };

  const handleEditalSelect = async (editalId: string) => {
    setSelectedEditalId(editalId);
    setLoadingItens(true);

    const [editalRes] = await Promise.all([
      invokePnae('pnae-editais', {
        body: { action: 'detail', user_id: 'system', edital_id: editalId },
      }),
      allProductions.length === 0 ? fetchProductions() : Promise.resolve(),
    ]);

    const itens: EditalItem[] = editalRes.data?.itens || [];

    const prods = allProductions.length > 0 ? allProductions : (await invokePnae('pnae-propostas', {
      body: { action: 'available-productions', cooperativa_id: cooperativaId },
    })).data?.productions || [];

    if (allProductions.length === 0) setAllProductions(prods);

    setPropostaItens(itens.map(i => ({
      edital_item_id: i.id,
      nome_produto: i.nome_produto,
      unidade: i.unidade,
      quantidade_edital: Number(i.quantidade),
      preco_teto: Number(i.preco_teto),
      preco_ofertado: String(i.preco_teto),
      cronograma_entrega: '',
      selected_productions: [],
      searchFilter: '',
    })));
    setLoadingItens(false);
  };

  const toggleProduction = (itemIdx: number, prodId: string) => {
    setPropostaItens(prev => prev.map((item, i) => {
      if (i !== itemIdx) return item;
      const isSelected = item.selected_productions.some(sp => sp.id === prodId);
      if (isSelected) {
        return { ...item, selected_productions: item.selected_productions.filter(sp => sp.id !== prodId) };
      }
      const prod = allProductions.find(p => p.id === prodId);
      const currentQty = item.selected_productions.reduce((sum, sp) => sum + sp.quantidade, 0);
      const remaining = item.quantidade_edital - currentQty;
      const defaultQty = Math.min(Number(prod?.quantity || 0), Math.max(remaining, 0));
      return { ...item, selected_productions: [...item.selected_productions, { id: prodId, quantidade: defaultQty }] };
    }));
  };

  const updateProductionQuantity = (itemIdx: number, prodId: string, qty: number) => {
    setPropostaItens(prev => prev.map((item, i) => {
      if (i !== itemIdx) return item;
      const prod = allProductions.find(p => p.id === prodId);
      const maxProd = Number(prod?.quantity || 0);
      const clampedQty = Math.max(0, Math.min(qty, maxProd));
      return {
        ...item,
        selected_productions: item.selected_productions.map(sp =>
          sp.id === prodId ? { ...sp, quantidade: clampedQty } : sp
        ),
      };
    }));
  };

  const getSelectedQuantity = (item: PropostaItemForm) => {
    return item.selected_productions.reduce((sum, sp) => sum + sp.quantidade, 0);
  };

  const totalGeral = propostaItens.reduce((sum, item) => {
    const qty = getSelectedQuantity(item);
    return sum + qty * Number(item.preco_ofertado);
  }, 0);

  // ── Save draft (step 1) ──
  const handleSaveDraft = async () => {
    if (!selectedEditalId) return;
    const validItems = propostaItens.filter(item => getSelectedQuantity(item) > 0);
    if (validItems.length === 0) {
      toast({ title: 'Selecione produções para pelo menos um item', variant: 'destructive' });
      return;
    }
    for (const item of validItems) {
      const qty = getSelectedQuantity(item);
      if (qty > item.quantidade_edital) {
        toast({ title: `Quantidade de "${item.nome_produto}" (${qty}) excede o edital (${item.quantidade_edital})`, variant: 'destructive' });
        return;
      }
      if (Number(item.preco_ofertado) > item.preco_teto) {
        toast({ title: `Preço de "${item.nome_produto}" excede o teto`, variant: 'destructive' });
        return;
      }
    }

    setSubmitting(true);
    const { data, error } = await invokePnae('pnae-propostas', {
      body: {
        action: 'create',
        cooperativa_id: cooperativaId,
        edital_id: selectedEditalId,
        observacoes,
        rascunho: true,
        itens: validItems.map(i => ({
          edital_item_id: i.edital_item_id,
          quantidade_ofertada: getSelectedQuantity(i),
          preco_ofertado: Number(i.preco_ofertado),
          production_ids: i.selected_productions.map(sp => sp.id),
          cronograma_entrega: i.cronograma_entrega || null,
        })),
      },
    });

    if (error || data?.error) {
      toast({ title: data?.error || 'Erro ao salvar rascunho', variant: 'destructive' });
    } else {
      toast({ title: 'Rascunho salvo!' });
      setSavedPropostaId(data.proposta.id);
      setCurrentStep('revisao');
    }
    setSubmitting(false);
  };

  // ── Upload document ──
  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !savedPropostaId) return;

    setUploadingDoc(true);
    const result = await uploadFile(file, 'pnae-documents', `propostas/${savedPropostaId}`);
    if (!result.success) {
      toast({ title: 'Erro no upload', description: result.error, variant: 'destructive' });
      setUploadingDoc(false);
      return;
    }

    await invokePnae('pnae-propostas', {
      body: {
        action: 'add-documento',
        proposta_id: savedPropostaId,
        nome_arquivo: file.name,
        file_path: result.filePath,
        tipo_documento: selectedDocType,
      },
    });

    await fetchDocs(savedPropostaId);
    setUploadingDoc(false);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleDeleteDoc = async (docId: string) => {
    if (!savedPropostaId) return;
    await invokePnae('pnae-propostas', {
      body: { action: 'delete-documento', documento_id: docId },
    });
    await fetchDocs(savedPropostaId);
    toast({ title: 'Documento removido' });
  };

  // ── Sign and Send ──
  const handleSignAndSend = async () => {
    if (!savedPropostaId || !assinadoPor || !declaracaoAceita) return;

    setSubmitting(true);

    // Sign
    const { data: signRes } = await invokePnae('pnae-propostas', {
      body: { action: 'sign', proposta_id: savedPropostaId, assinado_por: assinadoPor },
    });
    if (signRes?.error) {
      toast({ title: signRes.error, variant: 'destructive' });
      setSubmitting(false);
      return;
    }

    // Send
    const { data: sendRes } = await invokePnae('pnae-propostas', {
      body: { action: 'send', proposta_id: savedPropostaId },
    });
    if (sendRes?.error) {
      toast({ title: sendRes.error, variant: 'destructive' });
      setSubmitting(false);
      return;
    }

    toast({ title: 'Proposta assinada e enviada com sucesso!' });
    resetForm();
    fetchPropostas();
    setSubmitting(false);
  };

  const resetForm = () => {
    setShowForm(false);
    setCurrentStep('elaboracao');
    setSelectedEditalId('');
    setPropostaItens([]);
    setObservacoes('');
    setAllProductions([]);
    setSavedPropostaId(null);
    setDocs([]);
    setAssinadoPor('');
    setDeclaracaoAceita(false);
    setDetailProposta(null);
  };

  // ── Continue draft ──
  const handleContinueDraft = async (proposta: any) => {
    setSavedPropostaId(proposta.id);
    await fetchDocs(proposta.id);
    // Determine which step to open
    if (proposta.assinado_por) {
      setCurrentStep('assinatura');
    } else {
      setCurrentStep('documentos');
    }
    setShowForm(true);
  };

  // ── View detail ──
  const handleViewDetail = async (proposta: any) => {
    setDetailProposta(proposta);
    const { data } = await invokePnae('pnae-propostas', {
      body: { action: 'list-documentos', proposta_id: proposta.id },
    });
    setDetailDocs(data?.documentos || []);
  };

  const statusBadge = (status: string) => {
    const map: Record<string, { label: string; variant: 'default' | 'secondary' | 'destructive' | 'outline' }> = {
      rascunho: { label: 'Rascunho', variant: 'secondary' },
      enviada: { label: 'Enviada', variant: 'outline' },
      em_analise: { label: 'Em Análise', variant: 'outline' },
      aceita: { label: 'Aceita', variant: 'default' },
      rejeitada: { label: 'Rejeitada', variant: 'destructive' },
    };
    const s = map[status] || { label: status, variant: 'outline' as const };
    return <Badge variant={s.variant}>{s.label}</Badge>;
  };

  if (loading) return <div className="flex items-center gap-2 p-6 text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" /> Carregando propostas...</div>;

  return (
    <div className="space-y-4">
      <div className="flex justify-between items-center">
        <h3 className="text-lg font-semibold">Propostas</h3>
        {editais.length > 0 && (
          <Button onClick={() => { resetForm(); setShowForm(true); }} size="sm">
            <Plus className="h-4 w-4 mr-1" /> Nova Proposta
          </Button>
        )}
      </div>

      {propostas.length === 0 ? (
        <Card>
          <CardContent className="py-8 text-center text-muted-foreground">
            <FileText className="h-12 w-12 mx-auto mb-3 opacity-40" />
            <p>Nenhuma proposta enviada ainda.</p>
            <p className="text-sm">Acesse a aba Editais para ver chamadas públicas disponíveis.</p>
          </CardContent>
        </Card>
      ) : (
        <Card>
          <CardContent className="pt-4">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Edital</TableHead>
                  <TableHead>Data</TableHead>
                  <TableHead>Valor Total</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Ações</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {propostas.map((p) => (
                  <TableRow key={p.id}>
                    <TableCell className="font-medium">
                      {(p.pnae_editais as any)?.titulo || '-'}
                      {(p.pnae_editais as any)?.numero_edital && (
                        <span className="text-xs text-muted-foreground ml-1">({(p.pnae_editais as any).numero_edital})</span>
                      )}
                    </TableCell>
                    <TableCell>{p.created_at ? format(parseISO(p.created_at), 'dd/MM/yyyy') : '-'}</TableCell>
                    <TableCell>R$ {Number(p.valor_total || 0).toFixed(2)}</TableCell>
                    <TableCell>{statusBadge(p.status)}</TableCell>
                    <TableCell className="text-right space-x-1">
                      {p.status === 'rascunho' ? (
                        <Button variant="outline" size="sm" onClick={() => handleContinueDraft(p)}>
                          Continuar
                        </Button>
                      ) : (
                        <Button variant="ghost" size="sm" onClick={() => handleViewDetail(p)}>
                          <Eye className="h-4 w-4 mr-1" /> Ver
                        </Button>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      )}

      {/* ═══ WIZARD MODAL ═══ */}
      <Dialog open={showForm} onOpenChange={(open) => { if (!open) resetForm(); }}>
        <DialogContent className="max-w-4xl max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Projeto de Venda — Nova Proposta</DialogTitle>
          </DialogHeader>

          {/* Step indicator */}
          <div className="flex gap-1 mb-2">
            {STEPS.map((step, i) => (
              <div
                key={step}
                className={`flex-1 text-center text-xs py-1.5 rounded ${
                  step === currentStep
                    ? 'bg-primary text-primary-foreground font-semibold'
                    : STEPS.indexOf(currentStep) > i
                    ? 'bg-primary/20 text-primary'
                    : 'bg-muted text-muted-foreground'
                }`}
              >
                {STEP_LABELS[step]}
              </div>
            ))}
          </div>

          {/* ── STEP 1: ELABORAÇÃO ── */}
          {currentStep === 'elaboracao' && (
            <div className="space-y-4">
              <div>
                <label className="text-sm font-medium">Selecione o Edital</label>
                <Select value={selectedEditalId} onValueChange={handleEditalSelect}>
                  <SelectTrigger>
                    <SelectValue placeholder="Escolha um edital aberto..." />
                  </SelectTrigger>
                  <SelectContent>
                    {editais.map(e => (
                      <SelectItem key={e.id} value={e.id}>
                        {e.titulo} {e.numero_edital ? `(${e.numero_edital})` : ''} - {e.prefeitura_nome || ''}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              {loadingItens && <div className="flex items-center gap-2 py-4"><Loader2 className="h-4 w-4 animate-spin" /> Carregando itens...</div>}

              {propostaItens.length > 0 && (
                <div className="space-y-4">
                  <h4 className="text-sm font-semibold">Seção III — Relação de Produtos</h4>
                  {propostaItens.map((item, idx) => (
                    <Card key={item.edital_item_id} className="p-4 space-y-3">
                      <div className="flex items-center justify-between">
                        <div>
                          <span className="font-medium">{item.nome_produto}</span>
                          <span className="text-xs text-muted-foreground ml-2">({item.unidade}) — Qtd. Edital: {item.quantidade_edital} — Teto: R$ {item.preco_teto.toFixed(2)}</span>
                        </div>
                        <div className="text-sm font-semibold">
                          Subtotal: R$ {(getSelectedQuantity(item) * Number(item.preco_ofertado)).toFixed(2)}
                        </div>
                      </div>

                      {(() => {
                        const otherSelectedIds = propostaItens
                          .filter((_, i2) => i2 !== idx)
                          .flatMap(it => it.selected_productions.map(sp => sp.id));
                        const searchTerm = item.searchFilter.toLowerCase();
                        const filtered = allProductions.filter(p => {
                          if (searchTerm) {
                            return (p.member_name || '').toLowerCase().includes(searchTerm) ||
                              (p.product_type || '').toLowerCase().includes(searchTerm);
                          }
                          return true;
                        });
                        const isChecked = (prodId: string) => item.selected_productions.some(sp => sp.id === prodId);
                        return (
                          <div className="border rounded-md p-3 space-y-2">
                            <p className="text-xs font-medium text-muted-foreground">Produções Disponíveis</p>
                            <Input
                              placeholder="Buscar por produtor ou produto..."
                              value={item.searchFilter}
                              onChange={e => setPropostaItens(prev => prev.map((it, i) => i === idx ? { ...it, searchFilter: e.target.value } : it))}
                              className="h-8 text-xs"
                            />
                            {filtered.length > 0 ? (
                              <div className="max-h-64 overflow-y-auto space-y-1">
                                {filtered.map(prod => {
                                  const usedElsewhere = otherSelectedIds.includes(prod.id);
                                  const selected = isChecked(prod.id);
                                  const sp = item.selected_productions.find(s => s.id === prod.id);
                                  return (
                                    <div key={prod.id} className={`flex items-center gap-3 text-sm p-2 rounded border ${selected ? 'border-primary bg-primary/5' : 'border-transparent'} ${usedElsewhere ? 'opacity-40 cursor-not-allowed' : ''}`}>
                                      <Checkbox
                                        checked={selected}
                                        onCheckedChange={() => !usedElsewhere && toggleProduction(idx, prod.id)}
                                        disabled={usedElsewhere}
                                      />
                                      <div className="flex-1 min-w-0">
                                        <span className="font-medium">{prod.member_name}</span>
                                        <span className="text-muted-foreground"> — {prod.product_type} — Disp: {Number(prod.quantity)} {prod.unit}</span>
                                        <span className="text-muted-foreground text-xs ml-1">({format(parseISO(prod.production_date), 'dd/MM/yyyy')})</span>
                                        {usedElsewhere && <span className="text-xs text-destructive ml-1">(já vinculada)</span>}
                                      </div>
                                      {selected && (
                                        <div className="flex items-center gap-1 shrink-0">
                                          <label className="text-xs text-muted-foreground">Qtd:</label>
                                          <Input
                                            type="number"
                                            min={0}
                                            max={Number(prod.quantity)}
                                            value={sp?.quantidade ?? 0}
                                            onChange={e => updateProductionQuantity(idx, prod.id, Number(e.target.value))}
                                            className="h-7 w-20 text-xs"
                                          />
                                          <span className="text-xs text-muted-foreground">/ {Number(prod.quantity)}</span>
                                        </div>
                                      )}
                                    </div>
                                  );
                                })}
                              </div>
                            ) : (
                              <p className="text-xs text-muted-foreground italic">Nenhuma produção encontrada</p>
                            )}
                          </div>
                        );
                      })()}

                      <div className="grid grid-cols-3 gap-3">
                        <div>
                          <label className="text-xs font-medium">Qtd. Ofertada (máx: {item.quantidade_edital})</label>
                          <Input value={getSelectedQuantity(item)} disabled className={`bg-muted ${getSelectedQuantity(item) > item.quantidade_edital ? 'border-destructive text-destructive' : ''}`} />
                        </div>
                        <div>
                          <label className="text-xs font-medium">Preço Ofertado (R$)</label>
                          <Input
                            type="number"
                            min="0"
                            step="0.01"
                            max={item.preco_teto}
                            value={item.preco_ofertado}
                            onChange={e => setPropostaItens(prev => prev.map((it, i) => i === idx ? { ...it, preco_ofertado: e.target.value } : it))}
                            className={Number(item.preco_ofertado) > item.preco_teto ? 'border-destructive' : ''}
                          />
                        </div>
                        <div>
                          <label className="text-xs font-medium">Cronograma de Entrega</label>
                          <Input
                            value={item.cronograma_entrega}
                            onChange={e => setPropostaItens(prev => prev.map((it, i) => i === idx ? { ...it, cronograma_entrega: e.target.value } : it))}
                            placeholder="Ex: Semanal, às terças"
                          />
                        </div>
                      </div>
                    </Card>
                  ))}

                  <div className="text-right text-lg font-bold">
                    Total Geral: R$ {totalGeral.toFixed(2)}
                  </div>
                </div>
              )}

              <div>
                <label className="text-sm font-medium">Observações (opcional)</label>
                <Input
                  value={observacoes}
                  onChange={e => setObservacoes(e.target.value)}
                  placeholder="Informações adicionais sobre a proposta..."
                />
              </div>

              <DialogFooter className="gap-2">
                <Button variant="outline" onClick={resetForm}>Cancelar</Button>
                <Button onClick={handleSaveDraft} disabled={submitting || !selectedEditalId}>
                  {submitting ? <Loader2 className="h-4 w-4 animate-spin mr-1" /> : <Save className="h-4 w-4 mr-1" />}
                  Salvar e Avançar
                </Button>
              </DialogFooter>
            </div>
          )}

          {/* ── STEP 2: REVISÃO ── */}
          {currentStep === 'revisao' && (
            <div className="space-y-4">
              <h4 className="text-sm font-semibold">Revisão da Proposta</h4>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Produto</TableHead>
                    <TableHead>Qtd. Ofertada</TableHead>
                    <TableHead>Preço Unit.</TableHead>
                    <TableHead>Subtotal</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {propostaItens.filter(i => getSelectedQuantity(i) > 0).map(item => {
                    const qty = getSelectedQuantity(item);
                    return (
                      <TableRow key={item.edital_item_id}>
                        <TableCell className="font-medium">{item.nome_produto}</TableCell>
                        <TableCell>{qty} {item.unidade}</TableCell>
                        <TableCell>R$ {Number(item.preco_ofertado).toFixed(2)}</TableCell>
                        <TableCell className="font-semibold">R$ {(qty * Number(item.preco_ofertado)).toFixed(2)}</TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
              <div className="text-right text-lg font-bold">Total: R$ {totalGeral.toFixed(2)}</div>
              {observacoes && <p className="text-sm text-muted-foreground">Obs: {observacoes}</p>}

              <DialogFooter className="gap-2">
                <Button variant="outline" onClick={() => setCurrentStep('elaboracao')}>
                  <ArrowLeft className="h-4 w-4 mr-1" /> Voltar
                </Button>
                <Button onClick={() => { if (savedPropostaId) fetchDocs(savedPropostaId); setCurrentStep('documentos'); }}>
                  Avançar para Documentos <ArrowRight className="h-4 w-4 ml-1" />
                </Button>
              </DialogFooter>
            </div>
          )}

          {/* ── STEP 3: DOCUMENTOS ── */}
          {currentStep === 'documentos' && (
            <div className="space-y-4">
              <h4 className="text-sm font-semibold">Documentos Anexos</h4>
              <p className="text-xs text-muted-foreground">Anexe documentos obrigatórios como DAP Jurídica, certidões e outros.</p>

              <div className="flex gap-2 items-end">
                <div className="flex-1">
                  <label className="text-xs font-medium">Tipo de Documento</label>
                  <Select value={selectedDocType} onValueChange={setSelectedDocType}>
                    <SelectTrigger className="h-9">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {DOC_TYPES.map(t => <SelectItem key={t} value={t}>{t}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
                <div>
                  <input ref={fileInputRef} type="file" className="hidden" onChange={handleFileUpload} />
                  <Button variant="outline" size="sm" onClick={() => fileInputRef.current?.click()} disabled={uploadingDoc}>
                    {uploadingDoc ? <Loader2 className="h-4 w-4 animate-spin mr-1" /> : <Upload className="h-4 w-4 mr-1" />}
                    Upload
                  </Button>
                </div>
              </div>

              {docs.length > 0 ? (
                <div className="border rounded-md divide-y">
                  {docs.map(doc => (
                    <div key={doc.id} className="flex items-center justify-between p-3 text-sm">
                      <div>
                        <p className="font-medium">{doc.nome_arquivo}</p>
                        <p className="text-xs text-muted-foreground">{doc.tipo_documento} — {format(parseISO(doc.created_at), 'dd/MM/yyyy HH:mm')}</p>
                      </div>
                      <Button variant="ghost" size="sm" onClick={() => handleDeleteDoc(doc.id)}>
                        <Trash2 className="h-4 w-4 text-destructive" />
                      </Button>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-sm text-muted-foreground italic">Nenhum documento anexado.</p>
              )}

              <DialogFooter className="gap-2">
                <Button variant="outline" onClick={() => setCurrentStep('revisao')}>
                  <ArrowLeft className="h-4 w-4 mr-1" /> Voltar
                </Button>
                <Button onClick={() => setCurrentStep('assinatura')}>
                  Avançar para Assinatura <ArrowRight className="h-4 w-4 ml-1" />
                </Button>
              </DialogFooter>
            </div>
          )}

          {/* ── STEP 4: ASSINATURA ── */}
          {currentStep === 'assinatura' && (
            <div className="space-y-4">
              <h4 className="text-sm font-semibold">Assinatura e Envio</h4>

              <div>
                <label className="text-sm font-medium">Nome completo do representante legal</label>
                <Input
                  value={assinadoPor}
                  onChange={e => setAssinadoPor(e.target.value)}
                  placeholder="Nome completo"
                />
              </div>

              <label className="flex items-start gap-3 p-3 border rounded-md cursor-pointer hover:bg-muted/50">
                <Checkbox
                  checked={declaracaoAceita}
                  onCheckedChange={(checked) => setDeclaracaoAceita(!!checked)}
                  className="mt-0.5"
                />
                <span className="text-sm">
                  Declaro, sob as penas da lei, que as informações prestadas nesta proposta são verdadeiras e que os gêneros alimentícios a serem entregues estão de acordo com as especificações técnicas exigidas no edital, cumprindo as normas sanitárias e de qualidade aplicáveis.
                </span>
              </label>

              <DialogFooter className="gap-2">
                <Button variant="outline" onClick={() => setCurrentStep('documentos')}>
                  <ArrowLeft className="h-4 w-4 mr-1" /> Voltar
                </Button>
                <Button
                  onClick={handleSignAndSend}
                  disabled={submitting || !assinadoPor.trim() || !declaracaoAceita}
                >
                  {submitting ? <Loader2 className="h-4 w-4 animate-spin mr-1" /> : <CheckCircle className="h-4 w-4 mr-1" />}
                  Assinar e Enviar Proposta
                </Button>
              </DialogFooter>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* ═══ DETAIL MODAL ═══ */}
      <Dialog open={!!detailProposta} onOpenChange={(open) => { if (!open) setDetailProposta(null); }}>
        <DialogContent className="max-w-3xl max-h-[80vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Detalhes da Proposta</DialogTitle>
          </DialogHeader>
          {detailProposta && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-3 text-sm">
                <div><span className="text-muted-foreground">Edital:</span> {(detailProposta.pnae_editais as any)?.titulo || '-'}</div>
                <div><span className="text-muted-foreground">Status:</span> {statusBadge(detailProposta.status)}</div>
                <div><span className="text-muted-foreground">Data:</span> {detailProposta.created_at ? format(parseISO(detailProposta.created_at), 'dd/MM/yyyy') : '-'}</div>
                <div><span className="text-muted-foreground">Valor:</span> R$ {Number(detailProposta.valor_total || 0).toFixed(2)}</div>
                {detailProposta.assinado_por && (
                  <>
                    <div><span className="text-muted-foreground">Assinado por:</span> {detailProposta.assinado_por}</div>
                    <div><span className="text-muted-foreground">Assinado em:</span> {detailProposta.assinado_em ? format(parseISO(detailProposta.assinado_em), 'dd/MM/yyyy HH:mm') : '-'}</div>
                  </>
                )}
              </div>

              {detailProposta.itens?.length > 0 && (
                <div>
                  <h4 className="text-sm font-semibold mb-2">Itens</h4>
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Produto</TableHead>
                        <TableHead>Qtd</TableHead>
                        <TableHead>Preço</TableHead>
                        <TableHead>Subtotal</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {detailProposta.itens.map((i: any) => (
                        <TableRow key={i.id}>
                          <TableCell>{i.pnae_edital_itens?.nome_produto || '-'}</TableCell>
                          <TableCell>{Number(i.quantidade_ofertada)} {i.pnae_edital_itens?.unidade || ''}</TableCell>
                          <TableCell>R$ {Number(i.preco_ofertado).toFixed(2)}</TableCell>
                          <TableCell className="font-semibold">R$ {(Number(i.quantidade_ofertada) * Number(i.preco_ofertado)).toFixed(2)}</TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              )}

              {detailDocs.length > 0 && (
                <div>
                  <h4 className="text-sm font-semibold mb-2">Documentos Anexados</h4>
                  <div className="border rounded-md divide-y">
                    {detailDocs.map(doc => (
                      <div key={doc.id} className="flex items-center justify-between p-3 text-sm">
                        <div>
                          <p className="font-medium">{doc.nome_arquivo}</p>
                          <p className="text-xs text-muted-foreground">{doc.tipo_documento}</p>
                        </div>
                        <button type="button" onClick={() => openStorageFile('pnae-documents', doc.file_path)}
                          className="text-xs text-primary hover:underline">
                          Visualizar
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default CoopPropostasTab;
