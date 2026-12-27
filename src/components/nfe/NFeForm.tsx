import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardHeader, CardTitle, CardDescription, CardFooter } from '@/components/ui/card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useToast } from '@/hooks/use-toast';
import { useNFeConfig } from '@/hooks/useNFeConfig';
import { useNFeDocuments } from '@/hooks/useNFeDocuments';
import { useOrganizationId } from '@/hooks/useOrganizationId';
import { explicarErroCliente, normalizarDocumento, tipoDocumento } from '@/lib/documento';
import { supabase } from '@/integrations/supabase/client';
import { formatCurrency } from '@/lib/utils';
import { suggestNcm } from '@/utils/ncmSuggestions';
import { DestinatarioSearch } from '@/components/nfe/DestinatarioSearch';
import { Trash2, Plus, Send, Calculator, Loader2, UserPlus, AlertTriangle, Save } from 'lucide-react';

type TipoDocumento = 'nfe' | 'nfce' | 'nfse';

interface NFeItemForm {
  codigo: string;
  descricao: string;
  ncm: string;
  cfop: string;
  unidade: string;
  quantidade: number;
  valor_unitario: number;
  valor_total: number;
  cst: string;
  csosn: string;
  cst_ibscbs: string;
  cclasstrib: string;
}

const defaultItem: NFeItemForm = {
  codigo: '',
  descricao: '',
  ncm: '',
  cfop: '5102',
  unidade: 'kg',
  quantidade: 1,
  valor_unitario: 0,
  valor_total: 0,
  cst: '00',
  csosn: '102',
  cst_ibscbs: '',
  cclasstrib: '',
};

interface NFeFormProps {
  onSuccess?: () => void;
  /** Nota rejeitada/rascunho carregada para edição e reemissão. */
  reissueDocument?: any | null;
  onDiscardReissue?: () => void;
}

export function NFeForm({ onSuccess, reissueDocument, onDiscardReissue }: NFeFormProps) {
  const { config } = useNFeConfig();
  const { emitNFe, markReissued } = useNFeDocuments();
  const { toast } = useToast();
  const [submitting, setSubmitting] = useState(false);
  const [savingDraft, setSavingDraft] = useState(false);
  const [draftId, setDraftId] = useState<string | null>(
    reissueDocument?.status === 'rascunho' ? reissueDocument.id : null,
  );

  const [tipo, setTipo] = useState<TipoDocumento>('nfe');
  const usaCsosn = ['1', '4'].includes(String((config as any)?.crt ?? '1'));

  const [destinatario, setDestinatario] = useState({
    nome: '',
    documento: '',
    documentoTipo: 'cpf' as 'cpf' | 'cnpj',
    ie: '',
    telefone: '',
    email: '',
    logradouro: '',
    numero: '',
    complemento: '',
    bairro: '',
    municipio: '',
    codigoMunicipio: '',
    uf: '',
    cep: '',
  });

  const [items, setItems] = useState<NFeItemForm[]>([{ ...defaultItem }]);
  const organizationId = useOrganizationId();
  const [destRefresh, setDestRefresh] = useState(0);
  const [savingDest, setSavingDest] = useState(false);

  const saveDestinatario = async () => {
    if (!organizationId) return;
    if (!destinatario.nome.trim()) {
      toast({ title: 'Informe o nome do destinatário', variant: 'destructive' });
      return;
    }
    const doc = normalizarDocumento(destinatario.documento) || null;
    const docTipo = tipoDocumento(doc);
    if (doc && !docTipo) {
      toast({ title: 'CPF ou CNPJ inválido', description: 'Confira os números antes de salvar o destinatário.', variant: 'destructive' });
      return;
    }
    setSavingDest(true);
    const payload: any = {
      organization_id: organizationId,
      nome: destinatario.nome.trim(),
      documento_tipo: docTipo ?? destinatario.documentoTipo,
      documento: doc,
      ie: destinatario.ie || null,
      telefone: destinatario.telefone || null,
      email: destinatario.email || null,
      logradouro: destinatario.logradouro || null,
      numero: destinatario.numero || null,
      complemento: destinatario.complemento || null,
      bairro: destinatario.bairro || null,
      municipio: destinatario.municipio || null,
      codigo_municipio: destinatario.codigoMunicipio || null,
      uf: destinatario.uf || null,
      cep: destinatario.cep || null,
    };
    let error: any = null;
    if (doc) {
      const { data: existing } = await supabase
        .from('nfe_destinatarios')
        .select('id')
        .eq('organization_id', organizationId)
        .eq('documento', doc)
        .maybeSingle();
      if (existing?.id) {
        ({ error } = await supabase.from('nfe_destinatarios').update(payload).eq('id', existing.id));
      } else {
        ({ error } = await supabase.from('nfe_destinatarios').insert(payload));
      }
    } else {
      ({ error } = await supabase.from('nfe_destinatarios').insert(payload));
    }
    setSavingDest(false);
    if (error) {
      toast({ title: 'Erro ao salvar destinatário', description: explicarErroCliente(error), variant: 'destructive' });
      return;
    }
    setDestRefresh((v) => v + 1);
    toast({ title: 'Destinatário salvo para busca futura' });
  };

  const [products, setProducts] = useState<any[]>([]);
  const [loadingProducts, setLoadingProducts] = useState(false);

  useEffect(() => {
    if (!organizationId) return;
    (async () => {
      setLoadingProducts(true);
      const { data } = await supabase
        .from('products')
        .select('*')
        .eq('organization_id', organizationId)
        .eq('is_active', true)
        .order('name');
      setProducts(data || []);
      setLoadingProducts(false);
    })();
  }, [organizationId]);

  const applyProduct = (index: number, productId: string) => {
    const p: any = products.find((x) => x.id === productId);
    if (!p) return;
    setItems((prev) => {
      const next = [...prev];
      const current = next[index];
      const valorUnitario = Number(p.price_per_unit) || current.valor_unitario || 0;
      const fallbackCodigo = String(p.id).replace(/-/g, '').slice(0, 8).toUpperCase();
      const suggested = suggestNcm(p.name);
      next[index] = {
        ...current,
        codigo: p.codigo || fallbackCodigo,
        descricao: p.name || current.descricao,
        ncm: p.ncm || suggested?.ncm || current.ncm,
        cfop: p.cfop_padrao || current.cfop || (config as any)?.cfop_padrao || '',
        unidade: p.unit || current.unidade,
        valor_unitario: valorUnitario,
        valor_total: Number(current.quantidade || 0) * valorUnitario,
        cst: p.cst_padrao || current.cst,
        csosn: p.csosn_padrao || current.csosn,
        cst_ibscbs: p.cst_ibscbs || current.cst_ibscbs || (config as any)?.cst_ibscbs_padrao || '000',
        cclasstrib: p.cclasstrib || current.cclasstrib || (config as any)?.cclasstrib_padrao || '000001',
      };
      return next;
    });
  };
  const [naturezaOperacao, setNaturezaOperacao] = useState('Venda de mercadoria');
  const [observacoes, setObservacoes] = useState('');
  const [tipoPagamento, setTipoPagamento] = useState('01');

  const [servico, setServico] = useState({
    descricao: '',
    codigo: '',
    codigo_municipal: '',
    aliquota_iss: '',
    iss_retido: 'nao',
    valor_total: 0,
    competencia: new Date().toISOString().slice(0, 7),
  });

  // Preenche o formulário com os dados de uma nota rejeitada/rascunho para reemissão.
  useEffect(() => {
    if (!reissueDocument) return;
    const doc = reissueDocument;
    const dest = (doc.destinatario as any) || {};
    const end = dest.endereco || {};
    const docDigits = normalizarDocumento(dest.cnpj || dest.cpf);
    setTipo(((doc.tipo_documento_fiscal as TipoDocumento) || 'nfe'));
    setNaturezaOperacao(doc.natureza_operacao || 'Venda de mercadoria');
    setObservacoes(doc.observacoes_fiscais || '');
    setDestinatario({
      nome: dest.nome || '',
      documento: docDigits,
      documentoTipo: dest.cnpj ? 'cnpj' : 'cpf',
      ie: dest.ie || '',
      telefone: dest.telefone || '',
      email: dest.email || '',
      logradouro: end.logradouro || '',
      numero: end.numero || '',
      complemento: end.complemento || '',
      bairro: end.bairro || '',
      municipio: end.cidade || end.municipio || '',
      codigoMunicipio: end.codigo_municipio ? String(end.codigo_municipio) : '',
      uf: end.uf || '',
      cep: end.cep || '',
    });

    const docItems: any[] = doc.nfe_document_items || [];
    if (doc.tipo_documento_fiscal === 'nfse') {
      const servicoItem = docItems[0];
      setServico((prev) => ({
        ...prev,
        descricao: servicoItem?.descricao || doc.natureza_operacao || '',
        codigo: servicoItem?.codigo || '',
        aliquota_iss: servicoItem?.impostos?.aliquota_iss ? String(servicoItem.impostos.aliquota_iss) : '',
        valor_total: Number(doc.total_value) || 0,
      }));
    } else if (docItems.length > 0) {
      setItems(
        docItems.map((it) => {
          const imp = (it.impostos as any) || {};
          return {
            codigo: it.codigo || '',
            descricao: it.descricao || '',
            ncm: it.ncm || '',
            cfop: it.cfop || '5102',
            unidade: it.unidade || 'kg',
            quantidade: Number(it.quantidade) || 1,
            valor_unitario: Number(it.valor_unitario) || 0,
            valor_total: Number(it.valor_total) || 0,
            cst: imp.cst || '00',
            csosn: imp.csosn || '102',
            cst_ibscbs: imp.cst_ibscbs || '',
            cclasstrib: imp.cclasstrib || '',
          };
        }),
      );
    }
  }, [reissueDocument]);



  const calcularTotal = () =>
    tipo === 'nfse'
      ? Number(servico.valor_total || 0)
      : items.reduce((sum, item) => sum + Number(item.valor_total || 0), 0);

  const updateItem = (index: number, field: keyof NFeItemForm, value: any) => {
    const newItems = [...items];
    newItems[index] = { ...newItems[index], [field]: value };
    if (field === 'quantidade' || field === 'valor_unitario') {
      newItems[index].valor_total =
        Number(newItems[index].quantidade) * Number(newItems[index].valor_unitario);
    }
    setItems(newItems);
  };

  const removeItem = (index: number) => {
    if (items.length === 1) return;
    setItems(items.filter((_, i) => i !== index));
  };

  const addItem = () => setItems([...items, { ...defaultItem }]);

  const handleSaveDraft = async () => {
    if (!organizationId) return;
    setSavingDraft(true);
    try {
      const documentoDigits = normalizarDocumento(destinatario.documento);
      const destJson: any = {
        nome: destinatario.nome,
        ...(documentoDigits ? (destinatario.documentoTipo === 'cpf' ? { cpf: documentoDigits } : { cnpj: documentoDigits }) : {}),
        ie: destinatario.ie || undefined,
        email: destinatario.email || undefined,
        telefone: destinatario.telefone || undefined,
        endereco: {
          logradouro: destinatario.logradouro || undefined,
          numero: destinatario.numero || undefined,
          complemento: destinatario.complemento || undefined,
          bairro: destinatario.bairro || undefined,
          cidade: destinatario.municipio || undefined,
          codigo_municipio: destinatario.codigoMunicipio || undefined,
          uf: destinatario.uf || undefined,
          cep: destinatario.cep || undefined,
        },
      };
      const docPayload: any = {
        organization_id: organizationId,
        status: 'rascunho',
        tipo_documento_fiscal: tipo,
        modelo: tipo === 'nfce' ? 65 : 55,
        natureza_operacao: naturezaOperacao || 'Venda de produtos',
        destinatario: destJson,
        total_value: calcularTotal(),
        observacoes_fiscais: observacoes || null,
        provider: 'notaas',
      };
      let id = draftId;
      if (id) {
        const { error } = await supabase.from('nfe_documents').update(docPayload).eq('id', id);
        if (error) throw error;
        await supabase.from('nfe_document_items').delete().eq('nfe_document_id', id);
      } else {
        const { data, error } = await supabase.from('nfe_documents').insert(docPayload).select('id').single();
        if (error) throw error;
        id = data.id;
        setDraftId(id);
      }
      const rows =
        tipo === 'nfse'
          ? [{
              nfe_document_id: id,
              codigo: servico.codigo || 'SERV',
              descricao: servico.descricao || 'Serviço',
              quantidade: 1,
              valor_unitario: Number(servico.valor_total) || 0,
              valor_total: Number(servico.valor_total) || 0,
              impostos: { aliquota_iss: servico.aliquota_iss || null },
            }]
          : items.map((it) => ({
              nfe_document_id: id,
              codigo: it.codigo || '-',
              descricao: it.descricao || '-',
              ncm: it.ncm || '99999999',
              cfop: it.cfop || '5102',
              unidade: it.unidade || 'UN',
              quantidade: Number(it.quantidade) || 0,
              valor_unitario: Number(it.valor_unitario) || 0,
              valor_total: Number(it.valor_total) || 0,
              impostos: { cst: it.cst, csosn: it.csosn, cst_ibscbs: it.cst_ibscbs, cclasstrib: it.cclasstrib },
            }));
      const { error: itemsError } = await supabase.from('nfe_document_items').insert(rows as any);
      if (itemsError) throw itemsError;
      toast({ title: 'Rascunho salvo', description: 'Você pode continuar depois pela lista de notas.' });
    } catch (err: any) {
      toast({ title: 'Erro ao salvar rascunho', description: err?.message, variant: 'destructive' });
    } finally {
      setSavingDraft(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!config) {
      toast({ title: 'Configure os dados fiscais primeiro', description: 'Preencha a aba Configuração.', variant: 'destructive' });
      return;
    }
    if (!destinatario.nome || !destinatario.documento) {
      toast({ title: 'Dados do destinatário incompletos', variant: 'destructive' });
      return;
    }

    if (tipo === 'nfse') {
      if (!servico.descricao || Number(servico.valor_total) <= 0) {
        toast({ title: 'Informe descrição e valor do serviço', variant: 'destructive' });
        return;
      }
    } else {
      for (const item of items) {
        if (!item.descricao || item.valor_total <= 0) {
          toast({ title: 'Item inválido', description: 'Preencha descrição e valores.', variant: 'destructive' });
          return;
        }
      }
    }

    const documentoDigits = normalizarDocumento(destinatario.documento);
    const total = calcularTotal();

    const isSequenceValidation = tipo === 'nfe' && Boolean((config as any)?.sequencia_nfe_bloqueada);
    if (isSequenceValidation) {
      const expectedNumber = (config as any)?.sequencia_nfe_proximo_numero_confirmado || (config as any)?.proximo_numero_nfe;
      const expectedSerie = (config as any)?.sequencia_nfe_serie_confirmada || (config as any)?.serie || '1';
      const confirmed = window.confirm(
        `Confirma que o projeto fiscal de produção da Notaas foi ajustado para a NF-e ${expectedNumber}, série ${expectedSerie}? Esta nota será enviada como a única tentativa de validação.`,
      );
      if (!confirmed) return;
    }

    const payload: any = {
      tipo,
      validar_sequencia_bloqueada: isSequenceValidation,
      natureza_operacao: naturezaOperacao,
      destinatario: {
        nome: destinatario.nome,
        ...(destinatario.documentoTipo === 'cpf' ? { cpf: documentoDigits } : { cnpj: documentoDigits }),
        ...(destinatario.ie ? { ie: destinatario.ie.replace(/\D/g, '') } : {}),
        ...(destinatario.email ? { email: destinatario.email } : {}),
        ...(destinatario.telefone ? { telefone: destinatario.telefone } : {}),
        endereco: {
          logradouro: destinatario.logradouro || undefined,
          numero: destinatario.numero || undefined,
          complemento: destinatario.complemento || undefined,
          bairro: destinatario.bairro || undefined,
          cidade: destinatario.municipio || undefined,
          codigo_municipio: destinatario.codigoMunicipio || undefined,
          uf: destinatario.uf || undefined,
          cep: destinatario.cep || undefined,
        },
      },
      informacoes_complementares: observacoes.replace(/\s+/g, ' ').trim() || undefined,
    };

    if (tipo === 'nfse') {
      payload.servico = {
        descricao: servico.descricao,
        codigo: servico.codigo || undefined,
        codigo_municipal: servico.codigo_municipal || undefined,
        aliquota_iss: servico.aliquota_iss ? Number(servico.aliquota_iss) : undefined,
        iss_retido: servico.iss_retido === 'sim',
        valor_total: Number(servico.valor_total),
        competencia: servico.competencia,
      };
    } else {
      payload.items = items.map((item) => ({
        codigo: item.codigo || undefined,
        descricao: item.descricao,
        ncm: item.ncm ? item.ncm.replace(/\D/g, '') : undefined,
        cfop: item.cfop || undefined,
        unidade: item.unidade,
        quantidade: Number(item.quantidade),
        valor_unitario: Number(item.valor_unitario),
        valor_total: Number(item.valor_total),
        ...(usaCsosn ? { csosn: item.csosn } : { cst: item.cst }),
        cst_ibscbs: item.cst_ibscbs || (config as any)?.cst_ibscbs_padrao || '000',
        cclasstrib: item.cclasstrib || (config as any)?.cclasstrib_padrao || '000001',
      }));
      payload.pagamentos = [{ tipo: tipoPagamento, valor: total }];
      if (tipo === 'nfce') payload.consumidor_final = 1;
    }

    setSubmitting(true);
    const result = await emitNFe(payload);
    setSubmitting(false);
    if (result.error) {
      const semPermissao = /Permiss[aã]o insuficiente|Organiza[cç][aã]o n[aã]o encontrada para o usu[aá]rio/i.test(String(result.error));
      toast({
        title: semPermissao ? 'Sem permissão para emitir notas' : 'Erro ao emitir nota',
        description: semPermissao
          ? 'Seu usuário não tem permissão para emitir notas. Peça ao administrador da cooperativa.'
          : result.error,
        variant: 'destructive',
      });
    } else {
      const novoId = (result.data as any)?.document?.id;
      const rascunhoId = draftId || (reissueDocument?.status === 'rascunho' ? reissueDocument.id : null);
      if (rascunhoId) {
        // Rascunho emitido: remove o rascunho para não duplicar na lista.
        await supabase.from('nfe_document_items').delete().eq('nfe_document_id', rascunhoId);
        await supabase.from('nfe_documents').delete().eq('id', rascunhoId).eq('status', 'rascunho');
      } else if (reissueDocument?.id && novoId) {
        await markReissued(reissueDocument.id, novoId);
      }
      toast({
        title: isSequenceValidation ? 'Validação enviada' : reissueDocument ? 'Nota reemitida' : 'Nota enviada',
        description: isSequenceValidation
          ? 'A nota foi enviada uma única vez. O desbloqueio ocorrerá somente após a Notaas/SEFAZ comprovar a sequência esperada.'
          : 'Acompanhe o status na lista de notas.',
      });
      onSuccess?.();
    }
  };

  const labelTipo = tipo === 'nfe' ? 'NF-e' : tipo === 'nfce' ? 'NFC-e' : 'NFS-e';

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      {reissueDocument && (
        <Card className="border-destructive/50 bg-destructive/5">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <AlertTriangle className="h-4 w-4 text-destructive" />
              Reemissão de nota {reissueDocument.status === 'rascunho'
                ? 'em rascunho'
                : reissueDocument.status === 'cancelada'
                  ? 'cancelada'
                  : 'rejeitada'}
            </CardTitle>
            <CardDescription>
              {reissueDocument.status === 'cancelada' && reissueDocument.cancellation_reason
                ? `Motivo do cancelamento: ${reissueDocument.cancellation_reason}`
                : reissueDocument.xmotivo
                  ? `Motivo da rejeição: ${reissueDocument.xmotivo}`
                  : 'Corrija os dados abaixo e envie novamente.'}
              {' '}A nota original permanece no histórico; será gerada uma nova nota fiscal.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Button type="button" variant="outline" size="sm" onClick={onDiscardReissue}>
              Descartar edição
            </Button>
          </CardContent>
        </Card>
      )}
      <Card>
        <CardHeader>
          <CardTitle>Tipo de documento fiscal</CardTitle>
          <CardDescription>Escolha o modelo a ser emitido pela Notaas.</CardDescription>
        </CardHeader>
        <CardContent className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="space-y-2">
            <Label>Documento</Label>
            <Select value={tipo} onValueChange={(v: TipoDocumento) => setTipo(v)}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="nfe">NF-e (modelo 55)</SelectItem>
                <SelectItem value="nfce">NFC-e (modelo 65)</SelectItem>
                <SelectItem value="nfse">NFS-e (serviço)</SelectItem>
              </SelectContent>
            </Select>
          </div>
          {tipo !== 'nfse' && (
            <div className="space-y-2">
              <Label>Forma de pagamento</Label>
              <Select value={tipoPagamento} onValueChange={setTipoPagamento}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="01">01 - Dinheiro</SelectItem>
                  <SelectItem value="03">03 - Cartão de crédito</SelectItem>
                  <SelectItem value="04">04 - Cartão de débito</SelectItem>
                  <SelectItem value="15">15 - Boleto bancário</SelectItem>
                  <SelectItem value="17">17 - PIX</SelectItem>
                  <SelectItem value="90">90 - Sem pagamento</SelectItem>
                  <SelectItem value="99">99 - Outros</SelectItem>
                </SelectContent>
              </Select>
            </div>
          )}
        </CardContent>
      </Card>

      <Tabs defaultValue="destinatario" className="space-y-4">
        <TabsList>
          <TabsTrigger value="destinatario">{tipo === 'nfse' ? 'Tomador' : 'Destinatário'}</TabsTrigger>
          <TabsTrigger value="itens">{tipo === 'nfse' ? 'Serviço' : 'Produtos'}</TabsTrigger>
          {tipo !== 'nfse' && <TabsTrigger value="impostos">Impostos</TabsTrigger>}
          <TabsTrigger value="observacoes">Observações</TabsTrigger>
        </TabsList>

        <TabsContent value="destinatario">
          <Card>
            <CardHeader>
              <CardTitle>{tipo === 'nfse' ? 'Tomador do serviço' : 'Destinatário'}</CardTitle>
              <CardDescription>Dados do cliente que receberá a nota.</CardDescription>
              <div className="flex flex-wrap gap-2 pt-2">
                <DestinatarioSearch
                  refreshKey={destRefresh}
                  onSelect={(d) =>
                    setDestinatario({
                      nome: d.nome || '',
                      documento: d.documento || '',
                      documentoTipo: (d.documento_tipo === 'cpf' ? 'cpf' : 'cnpj') as 'cpf' | 'cnpj',
                      ie: d.ie || '',
                      telefone: d.telefone || '',
                      email: d.email || '',
                      logradouro: d.logradouro || '',
                      numero: d.numero || '',
                      complemento: d.complemento || '',
                      bairro: d.bairro || '',
                      municipio: d.municipio || '',
                      codigoMunicipio: d.codigo_municipio || '',
                      uf: d.uf || '',
                      cep: d.cep || '',
                    })
                  }
                />
                <Button type="button" variant="secondary" onClick={saveDestinatario} disabled={savingDest} className="gap-2">
                  {savingDest ? <Loader2 className="h-4 w-4 animate-spin" /> : <UserPlus className="h-4 w-4" />}
                  Salvar destinatário
                </Button>
              </div>
            </CardHeader>
            <CardContent className="grid grid-cols-1 md:grid-cols-2 gap-4">

              <div className="space-y-2">
                <Label>Nome / Razão Social</Label>
                <Input value={destinatario.nome} onChange={(e) => setDestinatario({ ...destinatario, nome: e.target.value })} required />
              </div>
              <div className="space-y-2">
                <Label>Documento</Label>
                <div className="flex gap-2">
                  <Select value={destinatario.documentoTipo} onValueChange={(v: any) => setDestinatario({ ...destinatario, documentoTipo: v })}>
                    <SelectTrigger className="w-28">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="cpf">CPF</SelectItem>
                      <SelectItem value="cnpj">CNPJ</SelectItem>
                    </SelectContent>
                  </Select>
                  <Input
                    value={destinatario.documento}
                    onChange={(e) => setDestinatario({ ...destinatario, documento: e.target.value })}
                    required
                    placeholder={destinatario.documentoTipo === 'cpf' ? '000.000.000-00' : '00.000.000/0000-00'}
                  />
                </div>
              </div>
              <div className="space-y-2">
                <Label>Inscrição Estadual</Label>
                <Input value={destinatario.ie} onChange={(e) => setDestinatario({ ...destinatario, ie: e.target.value })} />
              </div>
              <div className="space-y-2">
                <Label>Telefone</Label>
                <Input value={destinatario.telefone} onChange={(e) => setDestinatario({ ...destinatario, telefone: e.target.value })} />
              </div>
              <div className="space-y-2 md:col-span-2">
                <Label>E-mail</Label>
                <Input type="email" value={destinatario.email} onChange={(e) => setDestinatario({ ...destinatario, email: e.target.value })} />
              </div>
              <div className="space-y-2">
                <Label>Endereço</Label>
                <Input value={destinatario.logradouro} onChange={(e) => setDestinatario({ ...destinatario, logradouro: e.target.value })} />
              </div>
              <div className="space-y-2">
                <Label>Número</Label>
                <Input value={destinatario.numero} onChange={(e) => setDestinatario({ ...destinatario, numero: e.target.value })} />
              </div>
              <div className="space-y-2">
                <Label>Complemento</Label>
                <Input value={destinatario.complemento} onChange={(e) => setDestinatario({ ...destinatario, complemento: e.target.value })} />
              </div>
              <div className="space-y-2">
                <Label>Bairro</Label>
                <Input value={destinatario.bairro} onChange={(e) => setDestinatario({ ...destinatario, bairro: e.target.value })} />
              </div>
              <div className="space-y-2">
                <Label>Município</Label>
                <Input value={destinatario.municipio} onChange={(e) => setDestinatario({ ...destinatario, municipio: e.target.value })} />
              </div>
              <div className="space-y-2">
                <Label>Código IBGE do município</Label>
                <Input
                  value={destinatario.codigoMunicipio}
                  onChange={(e) => setDestinatario({ ...destinatario, codigoMunicipio: e.target.value })}
                  placeholder="Ex: 3550308"
                />
              </div>
              <div className="space-y-2">
                <Label>UF</Label>
                <Input value={destinatario.uf} onChange={(e) => setDestinatario({ ...destinatario, uf: e.target.value.toUpperCase() })} maxLength={2} />
              </div>
              <div className="space-y-2">
                <Label>CEP</Label>
                <Input value={destinatario.cep} onChange={(e) => setDestinatario({ ...destinatario, cep: e.target.value })} />
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="itens">
          {tipo === 'nfse' ? (
            <Card>
              <CardHeader>
                <CardTitle>Serviço prestado</CardTitle>
                <CardDescription>Descrição e valores para a NFS-e.</CardDescription>
              </CardHeader>
              <CardContent className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-2 md:col-span-2">
                  <Label>Descrição do serviço</Label>
                  <textarea
                    className="w-full min-h-[100px] rounded-md border border-input bg-background px-3 py-2 text-sm"
                    value={servico.descricao}
                    onChange={(e) => setServico({ ...servico, descricao: e.target.value })}
                  />
                </div>
                <div className="space-y-2">
                  <Label>Código do serviço (LC 116)</Label>
                  <Input value={servico.codigo} onChange={(e) => setServico({ ...servico, codigo: e.target.value })} placeholder={(config as any)?.nfse_codigo_servico || ''} />
                </div>
                <div className="space-y-2">
                  <Label>Código municipal</Label>
                  <Input value={servico.codigo_municipal} onChange={(e) => setServico({ ...servico, codigo_municipal: e.target.value })} placeholder={(config as any)?.nfse_codigo_municipal || ''} />
                </div>
                <div className="space-y-2">
                  <Label>Valor total (R$)</Label>
                  <Input type="number" step="0.01" value={servico.valor_total} onChange={(e) => setServico({ ...servico, valor_total: Number(e.target.value) })} />
                </div>
                <div className="space-y-2">
                  <Label>Alíquota ISS (%)</Label>
                  <Input type="number" step="0.01" value={servico.aliquota_iss} onChange={(e) => setServico({ ...servico, aliquota_iss: e.target.value })} placeholder={String((config as any)?.nfse_aliquota_iss ?? '')} />
                </div>
                <div className="space-y-2">
                  <Label>ISS retido</Label>
                  <Select value={servico.iss_retido} onValueChange={(v) => setServico({ ...servico, iss_retido: v })}>
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="nao">Não</SelectItem>
                      <SelectItem value="sim">Sim</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label>Competência</Label>
                  <Input type="month" value={servico.competencia} onChange={(e) => setServico({ ...servico, competencia: e.target.value })} />
                </div>
              </CardContent>
            </Card>
          ) : (
            <div className="space-y-4">
              {items.map((item, index) => (
                <Card key={index}>
                  <CardHeader className="flex flex-row items-center justify-between">
                    <CardTitle className="text-base">Produto {index + 1}</CardTitle>
                    <Button type="button" variant="ghost" size="icon" onClick={() => removeItem(index)} disabled={items.length === 1}>
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </CardHeader>
                  <CardContent className="grid grid-cols-1 md:grid-cols-4 gap-4">
                    <div className="space-y-2 md:col-span-4">
                      <Label>Produto cadastrado</Label>
                      <Select value="" onValueChange={(v) => applyProduct(index, v)}>
                        <SelectTrigger>
                          <SelectValue placeholder={loadingProducts ? 'Carregando produtos...' : 'Selecionar produto para preencher automaticamente'} />
                        </SelectTrigger>
                        <SelectContent>
                          {products.map((p) => (
                            <SelectItem key={p.id} value={p.id}>
                              {p.name}
                              {p.codigo ? ` (${p.codigo})` : ''}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>

                    <div className="space-y-2">
                      <Label>Código</Label>
                      <Input value={item.codigo} onChange={(e) => updateItem(index, 'codigo', e.target.value)} />
                    </div>
                    <div className="space-y-2 md:col-span-3">
                      <Label>Descrição</Label>
                      <Input value={item.descricao} onChange={(e) => updateItem(index, 'descricao', e.target.value)} required />
                    </div>
                    <div className="space-y-2">
                      <Label>NCM</Label>
                      <Input value={item.ncm} onChange={(e) => updateItem(index, 'ncm', e.target.value.replace(/\D/g, ''))} maxLength={8} />
                      {!item.ncm && (
                        <p className="text-xs text-destructive">
                          NCM obrigatório. Preencha em Dados Fiscais para o preenchimento automático.
                        </p>
                      )}
                    </div>
                    <div className="space-y-2">
                      <Label>CFOP</Label>
                      <Input value={item.cfop} onChange={(e) => updateItem(index, 'cfop', e.target.value)} maxLength={4} />
                    </div>
                    <div className="space-y-2">
                      <Label>Unidade</Label>
                      <Input value={item.unidade} onChange={(e) => updateItem(index, 'unidade', e.target.value)} required />
                    </div>
                    <div className="space-y-2">
                      <Label>Qtd</Label>
                      <Input type="number" step="0.001" value={item.quantidade} onChange={(e) => updateItem(index, 'quantidade', e.target.value)} required />
                    </div>
                    <div className="space-y-2">
                      <Label>Valor Unitário</Label>
                      <Input type="number" step="0.01" value={item.valor_unitario} onChange={(e) => updateItem(index, 'valor_unitario', e.target.value)} required />
                    </div>
                    <div className="space-y-2">
                      <Label>Valor Total</Label>
                      <Input type="number" step="0.01" value={item.valor_total} readOnly />
                    </div>
                  </CardContent>
                </Card>
              ))}
              <Button type="button" variant="outline" onClick={addItem} className="gap-2">
                <Plus className="h-4 w-4" /> Adicionar Produto
              </Button>
            </div>
          )}
        </TabsContent>

        {tipo !== 'nfse' && (
          <TabsContent value="impostos">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Calculator className="h-5 w-5" />
                  Tributação
                </CardTitle>
                <CardDescription>
                  {usaCsosn
                    ? 'Regime Simples Nacional: informe o CSOSN aplicado a todos os itens.'
                    : 'Regime normal: informe o CST de ICMS aplicado a todos os itens.'}
                </CardDescription>
              </CardHeader>
              <CardContent className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {usaCsosn ? (
                  <div className="space-y-2">
                    <Label>CSOSN</Label>
                    <Select value={items[0]?.csosn || '102'} onValueChange={(v) => setItems(items.map((it) => ({ ...it, csosn: v })))}>
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="101">101 - Com crédito de ICMS</SelectItem>
                        <SelectItem value="102">102 - Sem crédito de ICMS</SelectItem>
                        <SelectItem value="103">103 - Isenção para faixa de receita</SelectItem>
                        <SelectItem value="300">300 - Imune</SelectItem>
                        <SelectItem value="400">400 - Não tributada</SelectItem>
                        <SelectItem value="500">500 - ICMS cobrado por ST</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                ) : (
                  <div className="space-y-2">
                    <Label>CST ICMS</Label>
                    <Select value={items[0]?.cst || '00'} onValueChange={(v) => setItems(items.map((it) => ({ ...it, cst: v })))}>
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="00">00 - Tributada integralmente</SelectItem>
                        <SelectItem value="20">20 - Redução de base de cálculo</SelectItem>
                        <SelectItem value="40">40 - Isenta</SelectItem>
                        <SelectItem value="41">41 - Não tributada</SelectItem>
                        <SelectItem value="60">60 - ICMS cobrado por ST</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                )}
                <div className="space-y-2">
                  <Label>CFOP padrão dos itens</Label>
                  <Input value={items[0]?.cfop || ''} onChange={(e) => setItems(items.map((it) => ({ ...it, cfop: e.target.value })))} maxLength={4} />
                </div>
                <div className="md:col-span-3 pt-2">
                  <h3 className="text-sm font-semibold">IBS / CBS (Reforma Tributária)</h3>
                  <p className="text-xs text-muted-foreground">
                    Obrigatório na NF-e desde 2026. Se ficar vazio, será usado o padrão da aba Configuração.
                  </p>
                </div>
                <div className="space-y-2">
                  <Label>CST IBS/CBS</Label>
                  <Input
                    value={items[0]?.cst_ibscbs || ''}
                    placeholder={(config as any)?.cst_ibscbs_padrao || '000'}
                    maxLength={3}
                    onChange={(e) => setItems(items.map((it) => ({ ...it, cst_ibscbs: e.target.value.replace(/\D/g, '') })))}
                  />
                </div>
                <div className="space-y-2">
                  <Label>cClassTrib</Label>
                  <Input
                    value={items[0]?.cclasstrib || ''}
                    placeholder={(config as any)?.cclasstrib_padrao || '000001'}
                    maxLength={6}
                    onChange={(e) => setItems(items.map((it) => ({ ...it, cclasstrib: e.target.value.replace(/\D/g, '') })))}
                  />
                </div>
              </CardContent>

            </Card>
          </TabsContent>
        )}

        <TabsContent value="observacoes">
          <Card>
            <CardHeader>
              <CardTitle>Observações Fiscais</CardTitle>
              <CardDescription>Informações complementares que aparecerão na nota.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {tipo !== 'nfse' && (
                <div className="space-y-2">
                  <Label>Natureza da Operação</Label>
                  <Input value={naturezaOperacao} onChange={(e) => setNaturezaOperacao(e.target.value)} />
                </div>
              )}
              <div className="space-y-2">
                <Label>Informações Complementares</Label>
                <textarea
                  className="w-full min-h-[120px] rounded-md border border-input bg-background px-3 py-2 text-sm"
                  value={observacoes}
                  onChange={(e) => setObservacoes(e.target.value)}
                  placeholder="Ex: Documento emitido por meio de sistemas da empresa..."
                />
              </div>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      {tipo === 'nfe' && (config as any)?.sequencia_nfe_bloqueada && (
        <div className="rounded-md border border-destructive/40 bg-destructive/10 p-4 text-sm">
          <div className="flex items-start gap-3">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-destructive" />
            <div className="space-y-2">
              <p className="font-semibold text-destructive">Validação da sequência necessária</p>
              <p className="text-foreground">
                Esperado: NF-e {(config as any)?.sequencia_nfe_proximo_numero_confirmado || (config as any)?.proximo_numero_nfe}, série {(config as any)?.sequencia_nfe_serie_confirmada || (config as any)?.serie || '1'}.
                {' '}Último observado: NF-e {(config as any)?.sequencia_nfe_numero_observado || '—'}, série {(config as any)?.sequencia_nfe_serie_observada || '—'}.
              </p>
              <p className="text-muted-foreground">Ao confirmar, esta nota será a única tentativa enviada para comprovar a alteração feita na Notaas.</p>
            </div>
          </div>
        </div>
      )}

      <CardFooter className="flex justify-between items-center px-0 pt-4">
        <div className="text-lg font-semibold">
          Total: <span className="text-primary">{formatCurrency(calcularTotal())}</span>
        </div>
        <div className="flex gap-2">
        <Button type="button" variant="outline" onClick={handleSaveDraft} disabled={savingDraft || submitting} className="gap-2">
          <Save className="h-4 w-4" />
          {savingDraft ? 'Salvando...' : 'Salvar rascunho'}
        </Button>
        <Button type="submit" disabled={submitting || savingDraft} className="gap-2">
          <Send className="h-4 w-4" />
          {submitting
            ? ((config as any)?.sequencia_nfe_bloqueada && tipo === 'nfe' ? 'Validando...' : 'Emitindo...')
            : ((config as any)?.sequencia_nfe_bloqueada && tipo === 'nfe' ? 'Validar sequência e emitir esta nota' : `Emitir ${labelTipo}`)}
        </Button>
        </div>
      </CardFooter>
    </form>
  );
}
