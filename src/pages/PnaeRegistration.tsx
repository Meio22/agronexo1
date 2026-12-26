import { pnaeDb } from '@/lib/pnaeDb';
import React, { useEffect, useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { supabase } from '@/integrations/supabase/client';
import { useOrganization } from '@/contexts/OrganizationContext';
import { toast } from '@/hooks/use-toast';
import { Upload, CheckCircle, Clock, XCircle, FileText, Trash2, AlertTriangle, MessageSquare, Send } from 'lucide-react';
import { format, differenceInDays, parseISO } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import CoopEditaisTab from '@/components/pnae/CoopEditaisTab';
import CoopPropostasTab from '@/components/pnae/CoopPropostasTab';
import CoopContratosTab from '@/components/pnae/CoopContratosTab';
import CoopTomadaPrecoTab from '@/components/pnae/CoopTomadaPrecoTab';

const DOC_TYPES = [
  { value: 'dap_caf', label: 'DAP/CAF Jurídica' },
  { value: 'certidao_negativa_federal', label: 'Certidão Negativa Federal' },
  { value: 'certidao_negativa_estadual', label: 'Certidão Negativa Estadual' },
  { value: 'certidao_negativa_municipal', label: 'Certidão Negativa Municipal' },
  { value: 'estatuto', label: 'Estatuto Social' },
  { value: 'ata_eleicao', label: 'Ata de Eleição' },
  { value: 'outros', label: 'Outros' },
];

const STATUS_STEPS = [
  { key: 'dados', label: 'Dados' },
  { key: 'documentos', label: 'Documentos' },
  { key: 'pendente', label: 'Enviado' },
  { key: 'em_analise', label: 'Em Análise' },
  { key: 'homologada', label: 'Homologada' },
];

const getStepIndex = (status: string | undefined) => {
  if (!status) return 0;
  if (status === 'pendente') return 2;
  if (status === 'em_analise') return 3;
  if (status === 'pendencia') return 3;
  if (status === 'homologada') return 4;
  if (status === 'rejeitada') return 2;
  return 0;
};

interface Mensagem {
  id: string;
  autor_tipo: string;
  autor_nome: string;
  mensagem: string;
  tipo: string;
  created_at: string;
}

const PnaeRegistration = () => {
  const { currentOrganization } = useOrganization();
  const [cooperativa, setCooperativa] = useState<any>(null);
  const [documentos, setDocumentos] = useState<any[]>([]);
  const [mensagens, setMensagens] = useState<Mensagem[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [resposta, setResposta] = useState('');
  const [sendingReply, setSendingReply] = useState(false);
  const [alertCount, setAlertCount] = useState(0);

  const [form, setForm] = useState({
    cnpj: '', nome: '', endereco: '', cidade: '', estado: '', telefone: '', email: '', responsavel: '',
  });

  useEffect(() => {
    if (currentOrganization) fetchCooperativa();
  }, [currentOrganization]);

  const fetchCooperativa = async () => {
    if (!currentOrganization) return;
    const { data } = await pnaeDb
      .from('pnae_cooperativas')
      .select('*')
      .eq('organization_id', currentOrganization.id)
      .maybeSingle();

    if (data) {
      setCooperativa(data);
      setForm({
        cnpj: data.cnpj || '', nome: data.nome || '', endereco: data.endereco || '',
        cidade: data.cidade || '', estado: data.estado || '', telefone: data.telefone || '',
        email: data.email || '', responsavel: data.responsavel || '',
      });
      const [docsRes, msgsRes, alertsRes] = await Promise.all([
        pnaeDb.from('pnae_documentos').select('*').eq('cooperativa_id', data.id),
        pnaeDb.from('pnae_homologacao_mensagens').select('*').eq('cooperativa_id', data.id).order('created_at', { ascending: true }),
        pnaeDb.from('pnae_hub_alertas').select('id').eq('cooperativa_id', data.id).eq('lido', false),
      ]);
      setDocumentos(docsRes.data || []);
      setMensagens(msgsRes.data || []);
      setAlertCount((alertsRes.data || []).length);
    } else {
      // Pre-fill from organization data
      setForm(prev => ({
        ...prev,
        nome: currentOrganization.name || '',
        cnpj: currentOrganization.cnpj || '',
        email: currentOrganization.email || '',
        telefone: currentOrganization.phone || '',
        endereco: currentOrganization.address || '',
        cidade: currentOrganization.city || '',
        estado: currentOrganization.state || '',
      }));
    }
    setLoading(false);
  };

  const isEditable = !cooperativa || ['pendente', 'rejeitada', 'pendencia'].includes(cooperativa.status_homologacao);

  const handleSave = async () => {
    if (!currentOrganization || !form.cnpj || !form.nome) {
      toast({ title: 'Preencha CNPJ e nome', variant: 'destructive' });
      return;
    }
    setSaving(true);
    if (cooperativa) {
      const { error } = await pnaeDb.from('pnae_cooperativas').update(form).eq('id', cooperativa.id);
      if (error) toast({ title: 'Erro', description: error.message, variant: 'destructive' });
      else toast({ title: 'Dados atualizados!' });
    } else {
      const { data, error } = await pnaeDb.from('pnae_cooperativas').insert({
        ...form, organization_id: currentOrganization.id, status_homologacao: 'pendente',
      } as any).select().single();
      if (error) toast({ title: 'Erro', description: error.message, variant: 'destructive' });
      else { setCooperativa(data); toast({ title: 'Cadastro enviado para homologação!' }); }
    }
    setSaving(false);
  };

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>, tipo: string) => {
    if (!cooperativa || !e.target.files?.[0]) return;
    setUploading(true);
    const file = e.target.files[0];
    const path = `${cooperativa.id}/${tipo}_${Date.now()}_${file.name}`;
    const { error: uploadError } = await supabase.storage.from('pnae-documents').upload(path, file);
    if (uploadError) { toast({ title: 'Erro no upload', description: uploadError.message, variant: 'destructive' }); setUploading(false); return; }
    const { error } = await pnaeDb.from('pnae_documentos').insert({ cooperativa_id: cooperativa.id, tipo, nome_arquivo: file.name, file_path: path, status: 'pendente' });
    if (error) toast({ title: 'Erro', description: error.message, variant: 'destructive' });
    else { toast({ title: 'Documento enviado!' }); fetchCooperativa(); }
    setUploading(false);
    e.target.value = '';
  };

  const deleteDoc = async (doc: any) => {
    await supabase.storage.from('pnae-documents').remove([doc.file_path]);
    await pnaeDb.from('pnae_documentos').delete().eq('id', doc.id);
    toast({ title: 'Documento removido' });
    fetchCooperativa();
  };

  const handleSendReply = async () => {
    if (!cooperativa || !resposta.trim()) return;
    setSendingReply(true);
    const { error } = await pnaeDb.from('pnae_homologacao_mensagens').insert({
      cooperativa_id: cooperativa.id,
      autor_tipo: 'cooperativa',
      autor_nome: currentOrganization?.name || 'Cooperativa',
      mensagem: resposta.trim(),
      tipo: 'resposta',
    });
    if (error) { toast({ title: 'Erro ao enviar resposta', variant: 'destructive' }); }
    else {
      if (cooperativa.status_homologacao === 'pendencia') {
        await pnaeDb.from('pnae_cooperativas').update({ status_homologacao: 'em_analise', data_limite_pendencia: null }).eq('id', cooperativa.id);
      }
      setResposta('');
      toast({ title: 'Resposta enviada!' });
      fetchCooperativa();
    }
    setSendingReply(false);
  };

  const statusIcon = (status: string) => {
    if (status === 'homologada') return <CheckCircle className="h-5 w-5 text-primary" />;
    if (status === 'rejeitada') return <XCircle className="h-5 w-5 text-destructive" />;
    if (status === 'pendencia') return <AlertTriangle className="h-5 w-5 text-yellow-500" />;
    return <Clock className="h-5 w-5 text-muted-foreground" />;
  };

  const pendenciaDaysLeft = cooperativa?.data_limite_pendencia
    ? differenceInDays(parseISO(cooperativa.data_limite_pendencia), new Date())
    : null;

  const solicitacoes = mensagens.filter(m => m.tipo === 'solicitacao');

  if (loading) return <p className="text-muted-foreground p-6">Carregando...</p>;

  const currentStep = getStepIndex(cooperativa?.status_homologacao);

  return (
    <div className="space-y-6">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Cadastro Hub PNAE</h1>
          <p className="text-muted-foreground">Gerencie seu cadastro, editais, propostas e contratos do PNAE</p>
        </div>

        {cooperativa ? (
          <Tabs defaultValue="cadastro" className="w-full">
            <TabsList>
              <TabsTrigger value="cadastro">Cadastro</TabsTrigger>
              <TabsTrigger value="editais">Editais</TabsTrigger>
              <TabsTrigger value="tomada_preco" className="relative">
                Tomada de Preço
                {alertCount > 0 && (
                  <span className="absolute -top-1 -right-1 bg-destructive text-destructive-foreground text-[10px] font-bold rounded-full h-4 w-4 flex items-center justify-center">
                    {alertCount}
                  </span>
                )}
              </TabsTrigger>
              <TabsTrigger value="propostas">Propostas</TabsTrigger>
              <TabsTrigger value="contratos">Contratos</TabsTrigger>
            </TabsList>

            <TabsContent value="cadastro">
              <CadastroContent
                cooperativa={cooperativa}
                currentStep={currentStep}
                isEditable={isEditable}
                form={form}
                setForm={setForm}
                saving={saving}
                handleSave={handleSave}
                uploading={uploading}
                handleUpload={handleUpload}
                deleteDoc={deleteDoc}
                documentos={documentos}
                mensagens={mensagens}
                solicitacoes={solicitacoes}
                pendenciaDaysLeft={pendenciaDaysLeft}
                statusIcon={statusIcon}
                resposta={resposta}
                setResposta={setResposta}
                sendingReply={sendingReply}
                handleSendReply={handleSendReply}
                currentOrganization={currentOrganization}
              />
            </TabsContent>

            <TabsContent value="editais">
              <CoopEditaisTab cooperativaId={cooperativa.id} />
            </TabsContent>

            <TabsContent value="tomada_preco">
              <CoopTomadaPrecoTab cooperativaId={cooperativa.id} />
            </TabsContent>

            <TabsContent value="propostas">
              <CoopPropostasTab cooperativaId={cooperativa.id} />
            </TabsContent>

            <TabsContent value="contratos">
              <CoopContratosTab cooperativaId={cooperativa.id} />
            </TabsContent>
          </Tabs>
        ) : (
          <CadastroContent
            cooperativa={cooperativa}
            currentStep={currentStep}
            isEditable={isEditable}
            form={form}
            setForm={setForm}
            saving={saving}
            handleSave={handleSave}
            uploading={uploading}
            handleUpload={handleUpload}
            deleteDoc={deleteDoc}
            documentos={documentos}
            mensagens={mensagens}
            solicitacoes={[]}
            pendenciaDaysLeft={null}
            statusIcon={statusIcon}
            resposta=""
            setResposta={() => {}}
            sendingReply={false}
            handleSendReply={() => {}}
            currentOrganization={currentOrganization}
          />
        )}
    </div>
  );
};

// Extracted cadastro content as a sub-component
const CadastroContent: React.FC<{
  cooperativa: any;
  currentStep: number;
  isEditable: boolean;
  form: any;
  setForm: (f: any) => void;
  saving: boolean;
  handleSave: () => void;
  uploading: boolean;
  handleUpload: (e: React.ChangeEvent<HTMLInputElement>, tipo: string) => void;
  deleteDoc: (doc: any) => void;
  documentos: any[];
  mensagens: any[];
  solicitacoes: any[];
  pendenciaDaysLeft: number | null;
  statusIcon: (status: string) => React.ReactNode;
  resposta: string;
  setResposta: (v: string) => void;
  sendingReply: boolean;
  handleSendReply: () => void;
  currentOrganization: any;
}> = ({
  cooperativa, currentStep, isEditable, form, setForm, saving, handleSave,
  uploading, handleUpload, deleteDoc, documentos, mensagens, solicitacoes,
  pendenciaDaysLeft, statusIcon, resposta, setResposta, sendingReply,
  handleSendReply, currentOrganization,
}) => (
  <div className="space-y-6 max-w-3xl">

        {/* Stepper */}
        <div className="flex items-center gap-1">
          {STATUS_STEPS.map((step, i) => (
            <React.Fragment key={step.key}>
              <div className="flex flex-col items-center gap-1">
                <div className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold border-2 ${
                  i < currentStep ? 'bg-primary text-primary-foreground border-primary' :
                  i === currentStep ? 'border-primary text-primary bg-primary/10' :
                  'border-muted text-muted-foreground'
                }`}>
                  {i < currentStep ? '✓' : i + 1}
                </div>
                <span className={`text-[10px] ${i <= currentStep ? 'text-foreground font-medium' : 'text-muted-foreground'}`}>
                  {step.label}
                </span>
              </div>
              {i < STATUS_STEPS.length - 1 && (
                <div className={`flex-1 h-0.5 mt-[-16px] ${i < currentStep ? 'bg-primary' : 'bg-muted'}`} />
              )}
            </React.Fragment>
          ))}
        </div>

        {/* Status Card */}
        {cooperativa && (
          <Card className={cooperativa.status_homologacao === 'pendencia' ? 'border-yellow-500/50' : ''}>
            <CardContent className="flex items-center gap-3 py-4">
              {statusIcon(cooperativa.status_homologacao)}
              <div className="flex-1">
                <p className="font-medium">
                  Status: <Badge variant={
                    cooperativa.status_homologacao === 'homologada' ? 'default' :
                    cooperativa.status_homologacao === 'rejeitada' ? 'destructive' :
                    cooperativa.status_homologacao === 'pendencia' ? 'outline' : 'secondary'
                  }>
                    {cooperativa.status_homologacao === 'homologada' ? 'Homologada' :
                     cooperativa.status_homologacao === 'rejeitada' ? 'Rejeitada' :
                     cooperativa.status_homologacao === 'em_analise' ? 'Em Análise' :
                     cooperativa.status_homologacao === 'pendencia' ? 'Pendência' : 'Pendente'}
                  </Badge>
                </p>
                {cooperativa.status_homologacao === 'pendencia' && pendenciaDaysLeft !== null && (
                  <p className={`text-sm mt-1 ${pendenciaDaysLeft <= 3 ? 'text-destructive font-medium' : 'text-muted-foreground'}`}>
                    ⏰ {pendenciaDaysLeft > 0 ? `${pendenciaDaysLeft} dias restantes para responder` : 'Prazo vencido!'}
                  </p>
                )}
                {cooperativa.observacao_rejeicao && (
                  <p className="text-sm text-destructive mt-1">{cooperativa.observacao_rejeicao}</p>
                )}
              </div>
            </CardContent>
          </Card>
        )}

        {/* Solicitações da Prefeitura */}
        {cooperativa && solicitacoes.length > 0 && (
          <Card className="border-yellow-500/50">
            <CardHeader>
              <CardTitle className="text-base flex items-center gap-2">
                <AlertTriangle className="h-4 w-4 text-yellow-500" />
                Solicitações da Prefeitura
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {solicitacoes.map(msg => (
                <div key={msg.id} className="bg-muted/50 rounded-md p-3 text-sm">
                  <p>{msg.mensagem}</p>
                  <p className="text-xs text-muted-foreground mt-1">
                    {format(parseISO(msg.created_at), "dd/MM/yyyy 'às' HH:mm", { locale: ptBR })}
                  </p>
                </div>
              ))}
              {cooperativa.status_homologacao === 'pendencia' && (
                <div className="flex gap-2">
                  <Textarea
                    placeholder="Escreva sua resposta..."
                    value={resposta}
                    onChange={e => setResposta(e.target.value)}
                    rows={2}
                    className="flex-1"
                  />
                  <Button onClick={handleSendReply} disabled={sendingReply || !resposta.trim()} size="sm" className="self-end">
                    <Send className="h-4 w-4" />
                  </Button>
                </div>
              )}
            </CardContent>
          </Card>
        )}

        {/* Timeline de mensagens */}
        {cooperativa && mensagens.length > 0 && (
          <Card>
            <CardHeader>
              <CardTitle className="text-base flex items-center gap-2">
                <MessageSquare className="h-4 w-4" />
                Histórico de Interações
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="space-y-3">
                {mensagens.map(msg => (
                  <div key={msg.id} className={`flex ${msg.autor_tipo === 'cooperativa' ? 'justify-end' : 'justify-start'}`}>
                    <div className={`max-w-[80%] rounded-lg p-3 text-sm ${
                      msg.autor_tipo === 'cooperativa' ? 'bg-primary/10 text-foreground' : 'bg-muted text-foreground'
                    }`}>
                      <p className="text-xs font-medium text-muted-foreground mb-1">{msg.autor_nome}</p>
                      <p>{msg.mensagem}</p>
                      <p className="text-[10px] text-muted-foreground mt-1">
                        {format(parseISO(msg.created_at), "dd/MM 'às' HH:mm", { locale: ptBR })}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        )}

        {/* Dados Cadastrais */}
        <Card>
          <CardHeader>
            <CardTitle>Dados Cadastrais</CardTitle>
            <CardDescription>
              {isEditable ? 'Informações da cooperativa/associação' : 'Dados em análise — edição bloqueada'}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <div><Label>CNPJ *</Label><Input value={form.cnpj} onChange={e => setForm({ ...form, cnpj: e.target.value })} placeholder="00.000.000/0000-00" disabled={!isEditable} /></div>
              <div><Label>Nome *</Label><Input value={form.nome} onChange={e => setForm({ ...form, nome: e.target.value })} placeholder="Nome da cooperativa" disabled={!isEditable} /></div>
              <div><Label>Responsável</Label><Input value={form.responsavel} onChange={e => setForm({ ...form, responsavel: e.target.value })} disabled={!isEditable} /></div>
              <div><Label>E-mail</Label><Input value={form.email} onChange={e => setForm({ ...form, email: e.target.value })} disabled={!isEditable} /></div>
              <div><Label>Telefone</Label><Input value={form.telefone} onChange={e => setForm({ ...form, telefone: e.target.value })} disabled={!isEditable} /></div>
              <div><Label>Endereço</Label><Input value={form.endereco} onChange={e => setForm({ ...form, endereco: e.target.value })} disabled={!isEditable} /></div>
              <div><Label>Cidade</Label><Input value={form.cidade} onChange={e => setForm({ ...form, cidade: e.target.value })} disabled={!isEditable} /></div>
              <div><Label>Estado</Label><Input value={form.estado} onChange={e => setForm({ ...form, estado: e.target.value })} placeholder="UF" maxLength={2} disabled={!isEditable} /></div>
            </div>
            {isEditable && (
              <Button onClick={handleSave} disabled={saving}>
                {cooperativa ? 'Atualizar Cadastro' : 'Enviar para Homologação'}
              </Button>
            )}
          </CardContent>
        </Card>

        {/* Documentos */}
        {cooperativa && (
          <Card>
            <CardHeader>
              <CardTitle>Documentos</CardTitle>
              <CardDescription>Envie os documentos obrigatórios para homologação</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {DOC_TYPES.map(dt => {
                const uploaded = documentos.filter(d => d.tipo === dt.value);
                const solicitado = documentos.some(d => d.tipo === dt.value && d.solicitado_por && !d.file_path);
                return (
                  <div key={dt.value} className={`border rounded-md p-3 ${solicitado ? 'border-yellow-500/50 bg-yellow-500/5' : ''}`}>
                    <div className="flex items-center justify-between mb-2">
                      <div className="flex items-center gap-2">
                        <FileText className="h-4 w-4 text-muted-foreground" />
                        <span className="text-sm font-medium">{dt.label}</span>
                        {solicitado && <Badge variant="outline" className="text-[10px] text-yellow-600">Solicitado</Badge>}
                      </div>
                      {isEditable && (
                        <label className="cursor-pointer">
                          <input type="file" className="hidden" accept=".pdf,.jpg,.jpeg,.png" onChange={e => handleUpload(e, dt.value)} disabled={uploading} />
                          <Button variant="outline" size="sm" asChild>
                            <span><Upload className="h-4 w-4 mr-1" /> Upload</span>
                          </Button>
                        </label>
                      )}
                    </div>
                    {uploaded.filter(d => d.file_path).map(doc => (
                      <div key={doc.id} className="flex items-center justify-between bg-muted/50 rounded px-3 py-1 text-sm mt-1">
                        <span>{doc.nome_arquivo}</span>
                        {isEditable && (
                          <Button variant="ghost" size="sm" onClick={() => deleteDoc(doc)}>
                            <Trash2 className="h-3 w-3 text-destructive" />
                          </Button>
                        )}
                      </div>
                    ))}
                  </div>
                );
              })}
            </CardContent>
          </Card>
        )}
    </div>
);

export default PnaeRegistration;
