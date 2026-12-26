import { openStorageFile } from '@/utils/fileUpload';

import React, { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Upload, File, X, Download } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { uploadContractFile, downloadContractFile, deleteContractFile } from '@/utils/contractFileUpload';

interface ContractFileUploadProps {
  contractId: string;
  currentFilePath?: string;
  onFileUploaded: (filePath: string) => void;
  onFileDeleted: () => void;
}

export const ContractFileUpload: React.FC<ContractFileUploadProps> = ({
  contractId,
  currentFilePath,
  onFileUploaded,
  onFileDeleted,
}) => {
  const [uploading, setUploading] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const { toast } = useToast();

  const handleFileUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    // Validar tipo de arquivo (PDF, DOC, DOCX)
    const allowedTypes = ['application/pdf', 'application/msword', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'];
    if (!allowedTypes.includes(file.type)) {
      toast({
        title: 'Tipo de arquivo não permitido',
        description: 'Por favor, selecione um arquivo PDF, DOC ou DOCX.',
        variant: 'destructive',
      });
      return;
    }

    // Validar tamanho do arquivo (máximo 10MB)
    if (file.size > 10 * 1024 * 1024) {
      toast({
        title: 'Arquivo muito grande',
        description: 'O arquivo deve ter no máximo 10MB.',
        variant: 'destructive',
      });
      return;
    }

    setUploading(true);
    try {
      const filePath = await uploadContractFile(file, contractId);
      onFileUploaded(filePath);
      toast({
        title: 'Arquivo enviado com sucesso!',
        description: 'O documento do contrato foi anexado.',
      });
    } catch (error) {
      toast({
        title: 'Erro no upload',
        description: error instanceof Error ? error.message : 'Erro desconhecido',
        variant: 'destructive',
      });
    } finally {
      setUploading(false);
      // Limpar o input
      event.target.value = '';
    }
  };

  const handleDownload = async () => {
    if (!currentFilePath) return;

    setDownloading(true);
    try {
      await openStorageFile('contracts', currentFilePath);
    } catch (error) {
      toast({
        title: 'Erro no download',
        description: error instanceof Error ? error.message : 'Erro desconhecido',
        variant: 'destructive',
      });
    } finally {
      setDownloading(false);
    }
  };

  const handleDelete = async () => {
    if (!currentFilePath) return;

    try {
      await deleteContractFile(currentFilePath);
      onFileDeleted();
      toast({
        title: 'Arquivo removido',
        description: 'O documento do contrato foi removido.',
      });
    } catch (error) {
      toast({
        title: 'Erro ao remover arquivo',
        description: error instanceof Error ? error.message : 'Erro desconhecido',
        variant: 'destructive',
      });
    }
  };

  return (
    <div className="space-y-4">
      <Label>Documento do Contrato</Label>
      
      {currentFilePath ? (
        <div className="flex items-center gap-2 p-3 border rounded-lg bg-muted/50">
          <File className="h-4 w-4" />
          <span className="flex-1 text-sm">Documento anexado</span>
          <Button
            variant="outline"
            size="sm"
            onClick={handleDownload}
            disabled={downloading}
          >
            <Download className="h-4 w-4 mr-1" />
            {downloading ? 'Baixando...' : 'Baixar'}
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={handleDelete}
          >
            <X className="h-4 w-4" />
          </Button>
        </div>
      ) : (
        <div className="flex items-center gap-2">
          <Input
            type="file"
            accept=".pdf,.doc,.docx"
            onChange={handleFileUpload}
            disabled={uploading}
            className="file:mr-2 file:py-1 file:px-2 file:rounded file:border-0 file:text-sm file:bg-muted file:text-muted-foreground"
          />
          {uploading && (
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              <Upload className="h-4 w-4 animate-pulse" />
              Enviando...
            </div>
          )}
        </div>
      )}
      
      <p className="text-xs text-muted-foreground">
        Formatos aceitos: PDF, DOC, DOCX. Tamanho máximo: 10MB.
      </p>
    </div>
  );
};
