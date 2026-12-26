import React, { useState, useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Upload, X, FileText, Loader2, Download, Clock, Send, CheckCircle2 } from 'lucide-react';
import { uploadFile, deleteFile, getFileUrl, openStorageFile } from '@/utils/fileUpload';
import { useToast } from '@/hooks/use-toast';
import { supabase } from '@/integrations/supabase/client';

interface DocumentsStepProps {
  formData: any;
  updateFormData: (data: any) => void;
}

type DocStatus = 'pendente' | 'enviado' | 'aprovado';

const documentTypes = [
  { value: 'cpf', label: 'CPF' },
  { value: 'rg', label: 'RG' },
  { value: 'comprovante_residencia', label: 'Comprovante de Residência' },
  { value: 'certidao_nascimento', label: 'Certidão de Nascimento' },
  { value: 'titulo_propriedade', label: 'Título de Propriedade' },
  { value: 'dap', label: 'DAP (Declaração de Aptidão ao Pronaf)' },
  { value: 'car', label: 'CAR (Cadastro Ambiental Rural)' },
  { value: 'itr', label: 'ITR (Imposto Territorial Rural)' },
  { value: 'outros', label: 'Outros' },
];

const statusConfig: Record<DocStatus, { label: string; icon: any; className: string }> = {
  pendente: { label: 'Pendente', icon: Clock, className: 'bg-yellow-100 text-yellow-800 border-yellow-300' },
  enviado: { label: 'Enviado', icon: Send, className: 'bg-blue-100 text-blue-800 border-blue-300' },
  aprovado: { label: 'Aprovado', icon: CheckCircle2, className: 'bg-green-100 text-green-800 border-green-300' },
};

const StatusBadge = ({ status }: { status: DocStatus }) => {
  const cfg = statusConfig[status] || statusConfig.pendente;
  const Icon = cfg.icon;
  return (
    <Badge variant="outline" className={`gap-1 ${cfg.className}`}>
      <Icon className="h-3 w-3" />
      {cfg.label}
    </Badge>
  );
};

const DocumentsStep = ({ formData, updateFormData }: DocumentsStepProps) => {
  const [newDocument, setNewDocument] = useState({
    type: '',
    name: '',
    status: 'pendente' as DocStatus,
    file: null as File | null,
  });
  const [isUploading, setIsUploading] = useState(false);
  const [existingDocuments, setExistingDocuments] = useState<any[]>([]);
  const [activeTab, setActiveTab] = useState<'todos' | DocStatus>('todos');
  const { toast } = useToast();

  useEffect(() => {
    const loadExistingDocuments = async () => {
      if (formData.id) {
        try {
          const { data, error } = await supabase
            .from('member_documents')
            .select('*')
            .eq('member_id', formData.id)
            .order('uploaded_at', { ascending: false });

          if (error) throw error;
          setExistingDocuments(data || []);
        } catch (error) {
          console.error('Error loading existing documents:', error);
        }
      }
    };

    loadExistingDocuments();
  }, [formData.id]);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      setNewDocument(prev => ({ ...prev, file, name: prev.name || file.name }));
    }
  };

  const addDocument = async () => {
    if (!newDocument.type) {
      toast({ title: 'Selecione o tipo do documento', variant: 'destructive' });
      return;
    }

    setIsUploading(true);
    try {
      let filePath: string | null = null;

      if (newDocument.file) {
        const uploadResult = await uploadFile(newDocument.file, 'member-documents', 'documents');
        if (!uploadResult.success || !uploadResult.filePath) {
          toast({
            title: 'Erro no upload',
            description: uploadResult.error || 'Falha ao enviar o documento.',
            variant: 'destructive',
          });
          return;
        }
        filePath = uploadResult.filePath;
      }

      const documents = [
        ...(formData.documents || []),
        {
          id: `temp_${Date.now()}`,
          type: newDocument.type,
          name: newDocument.name || documentTypes.find(t => t.value === newDocument.type)?.label || 'Documento',
          status: newDocument.status,
          file: newDocument.file,
          filePath,
        },
      ];

      updateFormData({ documents });
      setNewDocument({ type: '', name: '', status: 'pendente', file: null });

      toast({
        title: 'Documento adicionado',
        description: filePath ? 'Arquivo enviado com sucesso.' : 'Registro criado como pendente.',
      });
    } catch (error) {
      console.error('Upload error:', error);
      toast({ title: 'Erro no upload', description: 'Erro inesperado.', variant: 'destructive' });
    } finally {
      setIsUploading(false);
    }
  };

  const removeNewDocument = async (id: string) => {
    const documents = formData.documents || [];
    const docToRemove = documents.find((doc: any) => doc.id === id);
    if (docToRemove?.filePath) {
      await deleteFile('member-documents', docToRemove.filePath);
    }
    updateFormData({ documents: documents.filter((doc: any) => doc.id !== id) });
  };

  const updateNewDocumentStatus = (id: string, status: DocStatus) => {
    const documents = (formData.documents || []).map((doc: any) =>
      doc.id === id ? { ...doc, status } : doc,
    );
    updateFormData({ documents });
  };

  const updateExistingStatus = async (docId: string, status: DocStatus) => {
    try {
      const { error } = await supabase
        .from('member_documents')
        .update({ status })
        .eq('id', docId);
      if (error) throw error;
      setExistingDocuments(prev => prev.map(d => (d.id === docId ? { ...d, status } : d)));
      toast({ title: 'Status atualizado' });
    } catch (error: any) {
      console.error(error);
      toast({ title: 'Erro ao atualizar status', description: error.message, variant: 'destructive' });
    }
  };

  const removeExistingDocument = async (documentId: string) => {
    try {
      const { error } = await supabase.from('member_documents').delete().eq('id', documentId);
      if (error) throw error;
      setExistingDocuments(prev => prev.filter(doc => doc.id !== documentId));
      toast({ title: 'Documento removido' });
    } catch (error) {
      console.error('Error removing document:', error);
      toast({ title: 'Erro', description: 'Erro ao remover documento.', variant: 'destructive' });
    }
  };

  const downloadDocument = (filePath: string, fileName: string) => {
    try {
      openStorageFile('member-documents', filePath, fileName);
    } catch (error) {
      console.error('Error downloading document:', error);
      toast({ title: 'Erro no download', variant: 'destructive' });
    }
  };

  // Merge existing + new for visualization
  const allDocs: Array<{
    key: string;
    isNew: boolean;
    id: string;
    type: string;
    name: string;
    status: DocStatus;
    filePath?: string | null;
    uploaded_at?: string;
  }> = [
    ...existingDocuments.map(d => ({
      key: `db_${d.id}`,
      isNew: false,
      id: d.id,
      type: d.document_type,
      name: d.document_name,
      status: (d.status || 'pendente') as DocStatus,
      filePath: d.file_path,
      uploaded_at: d.uploaded_at,
    })),
    ...((formData.documents || []) as any[]).map(d => ({
      key: `new_${d.id}`,
      isNew: true,
      id: d.id,
      type: d.type,
      name: d.name,
      status: (d.status || 'pendente') as DocStatus,
      filePath: d.filePath,
    })),
  ];

  const counts = {
    todos: allDocs.length,
    pendente: allDocs.filter(d => d.status === 'pendente').length,
    enviado: allDocs.filter(d => d.status === 'enviado').length,
    aprovado: allDocs.filter(d => d.status === 'aprovado').length,
  };

  const visibleDocs = activeTab === 'todos' ? allDocs : allDocs.filter(d => d.status === activeTab);

  return (
    <div className="space-y-4">
      <h3 className="text-lg font-semibold mb-4">Documentos</h3>

      {/* Add new document */}
      <div className="border-2 border-dashed border-gray-300 rounded-lg p-6">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-4">
          <div>
            <Label>Tipo de Documento</Label>
            <Select value={newDocument.type} onValueChange={value => setNewDocument(prev => ({ ...prev, type: value }))}>
              <SelectTrigger>
                <SelectValue placeholder="Selecione" />
              </SelectTrigger>
              <SelectContent>
                {documentTypes.map(type => (
                  <SelectItem key={type.value} value={type.value}>
                    {type.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div>
            <Label>Nome do Documento</Label>
            <Input
              value={newDocument.name}
              onChange={e => setNewDocument(prev => ({ ...prev, name: e.target.value }))}
              placeholder="Nome ou descrição"
            />
          </div>

          <div>
            <Label>Status</Label>
            <Select
              value={newDocument.status}
              onValueChange={value => setNewDocument(prev => ({ ...prev, status: value as DocStatus }))}
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="pendente">Pendente</SelectItem>
                <SelectItem value="enviado">Enviado</SelectItem>
                <SelectItem value="aprovado">Aprovado</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div>
            <Label>Arquivo (opcional)</Label>
            <Input
              id="document_file"
              type="file"
              onChange={handleFileChange}
              accept=".pdf,.jpg,.jpeg,.png"
              className="hidden"
            />
            <Button
              type="button"
              variant="outline"
              onClick={() => document.getElementById('document_file')?.click()}
              className="w-full flex items-center space-x-2"
            >
              <Upload className="h-4 w-4" />
              <span className="truncate">{newDocument.file ? newDocument.file.name : 'Selecionar Arquivo'}</span>
            </Button>
          </div>
        </div>

        <Button
          type="button"
          onClick={addDocument}
          disabled={!newDocument.type || isUploading}
          className="w-full flex items-center space-x-2"
        >
          {isUploading && <Loader2 className="h-4 w-4 animate-spin" />}
          <span>{isUploading ? 'Enviando...' : 'Adicionar Documento'}</span>
        </Button>
        <p className="text-xs text-muted-foreground mt-2">
          Você pode registrar um documento sem arquivo (status "Pendente") para rastrear o que ainda falta anexar.
        </p>
      </div>

      {/* Classified visualization */}
      {allDocs.length > 0 && (
        <div className="border rounded-lg p-4">
          <Tabs value={activeTab} onValueChange={v => setActiveTab(v as any)}>
            <TabsList className="grid grid-cols-4 w-full">
              <TabsTrigger value="todos">Todos ({counts.todos})</TabsTrigger>
              <TabsTrigger value="pendente">Pendentes ({counts.pendente})</TabsTrigger>
              <TabsTrigger value="enviado">Enviados ({counts.enviado})</TabsTrigger>
              <TabsTrigger value="aprovado">Aprovados ({counts.aprovado})</TabsTrigger>
            </TabsList>

            <TabsContent value={activeTab} className="mt-4 space-y-2">
              {visibleDocs.length === 0 && (
                <p className="text-sm text-muted-foreground text-center py-6">Nenhum documento neste status.</p>
              )}
              {visibleDocs.map(doc => (
                <div key={doc.key} className="flex items-center justify-between p-3 border rounded-lg gap-3">
                  <div className="flex items-center space-x-3 min-w-0 flex-1">
                    <FileText className="h-5 w-5 text-muted-foreground shrink-0" />
                    <div className="min-w-0">
                      <p className="font-medium truncate">{doc.name}</p>
                      <p className="text-sm text-muted-foreground">
                        {documentTypes.find(t => t.value === doc.type)?.label || doc.type}
                        {doc.uploaded_at && ` · ${new Date(doc.uploaded_at).toLocaleDateString('pt-BR')}`}
                        {doc.isNew && ' · novo'}
                        {!doc.filePath && ' · sem arquivo'}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <StatusBadge status={doc.status} />
                    <Select
                      value={doc.status}
                      onValueChange={value =>
                        doc.isNew
                          ? updateNewDocumentStatus(doc.id, value as DocStatus)
                          : updateExistingStatus(doc.id, value as DocStatus)
                      }
                    >
                      <SelectTrigger className="w-32 h-8">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="pendente">Pendente</SelectItem>
                        <SelectItem value="enviado">Enviado</SelectItem>
                        <SelectItem value="aprovado">Aprovado</SelectItem>
                      </SelectContent>
                    </Select>

                    {doc.filePath && (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => downloadDocument(doc.filePath!, doc.name)}
                        title="Fazer download"
                      >
                        <Download className="h-4 w-4" />
                      </Button>
                    )}
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => (doc.isNew ? removeNewDocument(doc.id) : removeExistingDocument(doc.id))}
                      title="Remover"
                    >
                      <X className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
              ))}
            </TabsContent>
          </Tabs>
        </div>
      )}

      <div className="bg-blue-50 p-4 rounded-lg">
        <h4 className="font-medium text-blue-900 mb-2">Informações sobre Documentos</h4>
        <ul className="text-sm text-blue-800 space-y-1">
          <li>• Formatos aceitos: PDF, JPG, JPEG, PNG</li>
          <li>• <b>Pendente</b>: documento ainda não foi anexado / aguardando entrega</li>
          <li>• <b>Enviado</b>: documento anexado, aguardando análise</li>
          <li>• <b>Aprovado</b>: documento validado pela cooperativa</li>
          <li>• Você pode alterar o status diretamente na lista acima</li>
        </ul>
      </div>
    </div>
  );
};

export default DocumentsStep;
