import React, { useState } from 'react';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Paperclip, Download, Trash2, Upload, X, FileText, Image, File } from 'lucide-react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useToast } from '@/hooks/use-toast';
import { uploadFile, getFileUrl, deleteFile, openStorageFile } from '@/utils/fileUpload';
import { useOrganizationId } from '@/hooks/useOrganizationId';

interface CashflowAttachment {
  id: string;
  inflow_id?: string;
  outflow_id?: string;
  file_name: string;
  file_path: string;
  file_type?: string;
  file_size?: number;
  created_at: string;
}

interface CashflowAttachmentsModalProps {
  isOpen: boolean;
  onClose: () => void;
  movementId: string;
  movementType: 'inflow' | 'outflow';
  movementDescription: string;
}

export const CashflowAttachmentsModal = ({
  isOpen,
  onClose,
  movementId,
  movementType,
  movementDescription,
}: CashflowAttachmentsModalProps) => {
  const [selectedFiles, setSelectedFiles] = useState<FileList | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const organizationId = useOrganizationId();

  const { data: attachments = [], isLoading } = useQuery({
    queryKey: ['cashflow-attachments', movementId, movementType],
    queryFn: async () => {
      const column = movementType === 'inflow' ? 'inflow_id' : 'outflow_id';
      const { data, error } = await supabase
        .from('cashflow_attachments')
        .select('*')
        .eq(column, movementId)
        .order('created_at', { ascending: false });

      if (error) throw error;
      return data as CashflowAttachment[];
    },
    enabled: isOpen && !!movementId,
  });

  const uploadMutation = useMutation({
    mutationFn: async (files: FileList) => {
      const uploadedFiles: CashflowAttachment[] = [];
      const folder = movementType === 'inflow' ? 'inflows' : 'outflows';

      for (let i = 0; i < files.length; i++) {
        const file = files[i];
        const result = await uploadFile(file, 'cashflow-attachments', folder);

        if (result.success && result.filePath) {
          const insertData = {
            ...(movementType === 'inflow'
              ? { inflow_id: movementId }
              : { outflow_id: movementId }),
            file_name: file.name,
            file_path: result.filePath,
            file_type: file.type,
            file_size: file.size,
            organization_id: organizationId,
          };

          const { data, error } = await supabase
            .from('cashflow_attachments')
            .insert([insertData])
            .select()
            .single();

          if (error) throw error;
          uploadedFiles.push(data);
        } else {
          throw new Error(`Erro ao fazer upload de ${file.name}: ${result.error}`);
        }
      }

      return uploadedFiles;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['cashflow-attachments', movementId, movementType] });
      setSelectedFiles(null);
      toast({ title: 'Anexos enviados com sucesso!' });
    },
    onError: (error) => {
      toast({
        title: 'Erro ao enviar anexos',
        description: error.message,
        variant: 'destructive',
      });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async (attachment: CashflowAttachment) => {
      // Delete file from storage
      await deleteFile('cashflow-attachments', attachment.file_path);

      // Delete record from database
      const { error } = await supabase
        .from('cashflow_attachments')
        .delete()
        .eq('id', attachment.id);

      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['cashflow-attachments', movementId, movementType] });
      toast({ title: 'Anexo removido com sucesso!' });
    },
    onError: (error) => {
      toast({
        title: 'Erro ao remover anexo',
        description: error.message,
        variant: 'destructive',
      });
    },
  });

  const handleUpload = async () => {
    if (!selectedFiles || selectedFiles.length === 0) return;
    setIsUploading(true);
    try {
      await uploadMutation.mutateAsync(selectedFiles);
    } finally {
      setIsUploading(false);
    }
  };

  const handleDownload = (attachment: CashflowAttachment) => {
    openStorageFile('cashflow-attachments', attachment.file_path).catch((e) => console.error(e));
  };

  const getFileIcon = (fileType?: string) => {
    if (!fileType) return <File className="h-4 w-4" />;
    if (fileType.startsWith('image/')) return <Image className="h-4 w-4 text-green-600" />;
    if (fileType === 'application/pdf') return <FileText className="h-4 w-4 text-red-600" />;
    return <File className="h-4 w-4 text-blue-600" />;
  };

  const formatFileSize = (bytes?: number) => {
    if (!bytes) return '';
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  };

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="max-w-lg max-h-[80vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Paperclip className="h-5 w-5" />
            Anexos
          </DialogTitle>
          <DialogDescription>
            {movementType === 'inflow' ? 'Receita' : 'Despesa'}: {movementDescription}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          {/* Upload Area */}
          <div className="border-2 border-dashed border-muted-foreground/25 rounded-lg p-4">
            <div className="flex flex-col items-center gap-2">
              <Upload className="h-8 w-8 text-muted-foreground" />
              <Label htmlFor="file-upload" className="cursor-pointer text-sm text-center">
                <span className="text-primary font-medium">Clique para selecionar</span> ou arraste arquivos
              </Label>
              <Input
                id="file-upload"
                type="file"
                multiple
                accept=".pdf,.jpg,.jpeg,.png,.doc,.docx,.xls,.xlsx"
                onChange={(e) => setSelectedFiles(e.target.files)}
                className="hidden"
              />
              <p className="text-xs text-muted-foreground">
                PDF, Imagens, Word, Excel (máx. 10MB cada)
              </p>
            </div>
          </div>

          {/* Selected Files Preview */}
          {selectedFiles && selectedFiles.length > 0 && (
            <div className="space-y-2">
              <Label>Arquivos selecionados ({selectedFiles.length})</Label>
              <div className="space-y-1 max-h-32 overflow-y-auto">
                {Array.from(selectedFiles).map((file, index) => (
                  <div key={index} className="flex items-center gap-2 text-sm p-2 bg-muted/50 rounded">
                    {getFileIcon(file.type)}
                    <span className="flex-1 truncate">{file.name}</span>
                    <span className="text-muted-foreground">{formatFileSize(file.size)}</span>
                  </div>
                ))}
              </div>
              <div className="flex gap-2">
                <Button
                  onClick={handleUpload}
                  disabled={isUploading}
                  className="flex-1"
                >
                  {isUploading ? 'Enviando...' : 'Enviar Anexos'}
                </Button>
                <Button
                  variant="outline"
                  onClick={() => setSelectedFiles(null)}
                  disabled={isUploading}
                >
                  <X className="h-4 w-4" />
                </Button>
              </div>
            </div>
          )}

          {/* Existing Attachments */}
          <div className="space-y-2">
            <Label>Anexos ({attachments.length})</Label>
            {isLoading ? (
              <p className="text-sm text-muted-foreground">Carregando anexos...</p>
            ) : attachments.length === 0 ? (
              <p className="text-sm text-muted-foreground p-4 text-center bg-muted/30 rounded">
                Nenhum anexo encontrado
              </p>
            ) : (
              <div className="space-y-1 max-h-48 overflow-y-auto">
                {attachments.map((attachment) => (
                  <div
                    key={attachment.id}
                    className="flex items-center gap-2 p-2 bg-muted/30 rounded hover:bg-muted/50 transition-colors"
                  >
                    {getFileIcon(attachment.file_type)}
                    <span className="flex-1 truncate text-sm">{attachment.file_name}</span>
                    <span className="text-xs text-muted-foreground">
                      {formatFileSize(attachment.file_size)}
                    </span>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => handleDownload(attachment)}
                      title="Baixar"
                    >
                      <Download className="h-4 w-4" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => deleteMutation.mutate(attachment)}
                      title="Remover"
                      disabled={deleteMutation.isPending}
                    >
                      <Trash2 className="h-4 w-4 text-red-500" />
                    </Button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="flex justify-end mt-4">
          <Button variant="outline" onClick={onClose}>
            Fechar
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
};
