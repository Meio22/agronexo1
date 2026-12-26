import React, { useState, useEffect } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Download, Eye, FileText, X } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { useToast } from '@/hooks/use-toast';
import { getFileUrl, openStorageFile } from '@/utils/fileUpload';
import { formatDateBR } from '@/utils/dateUtils';

interface DocumentViewerProps {
  isOpen: boolean;
  onClose: () => void;
  memberId: string;
  memberName: string;
}

interface MemberDocument {
  id: string;
  document_type: string;
  document_name: string;
  file_path: string | null;
  uploaded_at: string;
}

const DocumentViewer = ({ isOpen, onClose, memberId, memberName }: DocumentViewerProps) => {
  const [documents, setDocuments] = useState<MemberDocument[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const { toast } = useToast();

  const documentTypes = [
    { value: 'cpf', label: 'CPF' },
    { value: 'rg', label: 'RG' },
    { value: 'comprovante_residencia', label: 'Comprovante de Residência' },
    { value: 'certidao_nascimento', label: 'Certidão de Nascimento' },
    { value: 'titulo_propriedade', label: 'Título de Propriedade' },
    { value: 'dap', label: 'DAP (Declaração de Aptidão ao Pronaf)' },
    { value: 'car', label: 'CAR (Cadastro Ambiental Rural)' },
    { value: 'itr', label: 'ITR (Imposto Territorial Rural)' },
    { value: 'outros', label: 'Outros' }
  ];

  useEffect(() => {
    if (isOpen && memberId) {
      fetchDocuments();
    }
  }, [isOpen, memberId]);

  const fetchDocuments = async () => {
    setIsLoading(true);
    try {
      const { data, error } = await supabase
        .from('member_documents')
        .select('*')
        .eq('member_id', memberId)
        .order('uploaded_at', { ascending: false });

      if (error) throw error;
      setDocuments(data || []);
    } catch (error) {
      console.error('Error fetching documents:', error);
      toast({
        title: 'Erro',
        description: 'Erro ao carregar documentos do membro',
        variant: 'destructive'
      });
    } finally {
      setIsLoading(false);
    }
  };

  const getDocumentTypeLabel = (type: string) => {
    return documentTypes.find(dt => dt.value === type)?.label || type;
  };

  const downloadDocument = (filePath: string, fileName: string) => {
    try {
      openStorageFile('member-documents', filePath, fileName);
      
      toast({
        title: "Download iniciado",
        description: "O download do documento foi iniciado.",
      });
    } catch (error) {
      console.error('Error downloading document:', error);
      toast({
        title: "Erro no download",
        description: "Erro ao fazer download do documento.",
        variant: "destructive",
      });
    }
  };

  const viewDocument = (filePath: string) => {
    try {
      openStorageFile('member-documents', filePath);
    } catch (error) {
      console.error('Error viewing document:', error);
      toast({
        title: "Erro",
        description: "Erro ao visualizar documento.",
        variant: "destructive",
      });
    }
  };

  const removeDocument = async (documentId: string) => {
    if (!confirm('Tem certeza que deseja excluir este documento?')) return;

    try {
      const { error } = await supabase
        .from('member_documents')
        .delete()
        .eq('id', documentId);

      if (error) throw error;

      setDocuments(prev => prev.filter(doc => doc.id !== documentId));
      
      toast({
        title: "Sucesso",
        description: "Documento excluído com sucesso.",
      });
    } catch (error) {
      console.error('Error removing document:', error);
      toast({
        title: "Erro",
        description: "Erro ao excluir documento.",
        variant: "destructive",
      });
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="max-w-4xl max-h-[80vh]">
        <DialogHeader>
          <DialogTitle className="flex items-center space-x-2">
            <FileText className="h-5 w-5" />
            <span>Documentos de {memberName}</span>
          </DialogTitle>
        </DialogHeader>

        <div className="space-y-4">
          {isLoading ? (
            <div className="text-center py-8">
              <p>Carregando documentos...</p>
            </div>
          ) : documents.length === 0 ? (
            <div className="text-center py-8">
              <FileText className="h-12 w-12 text-gray-400 mx-auto mb-4" />
              <p className="text-gray-500">Nenhum documento encontrado para este membro.</p>
            </div>
          ) : (
            <div className="overflow-y-auto max-h-96">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Tipo</TableHead>
                    <TableHead>Nome do Documento</TableHead>
                    <TableHead>Data de Upload</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Ações</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {documents.map((doc) => (
                    <TableRow key={doc.id}>
                      <TableCell>
                        <Badge variant="outline">
                          {getDocumentTypeLabel(doc.document_type)}
                        </Badge>
                      </TableCell>
                      <TableCell className="font-medium">
                        {doc.document_name}
                      </TableCell>
                      <TableCell>
                        {formatDateBR(doc.uploaded_at)}
                      </TableCell>
                      <TableCell>
                        <Badge variant={doc.file_path ? "default" : "destructive"}>
                          {doc.file_path ? "Disponível" : "Arquivo não encontrado"}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        <div className="flex space-x-2">
                          {doc.file_path && (
                            <>
                              <Button
                                variant="outline"
                                size="sm"
                                onClick={() => viewDocument(doc.file_path!)}
                                title="Visualizar documento"
                              >
                                <Eye className="h-4 w-4" />
                              </Button>
                              <Button
                                variant="outline"
                                size="sm"
                                onClick={() => downloadDocument(doc.file_path!, doc.document_name)}
                                title="Baixar documento"
                              >
                                <Download className="h-4 w-4" />
                              </Button>
                            </>
                          )}
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => removeDocument(doc.id)}
                            title="Excluir documento"
                          >
                            <X className="h-4 w-4" />
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </div>

        <div className="flex justify-end">
          <Button variant="outline" onClick={onClose}>
            Fechar
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
};

export default DocumentViewer;