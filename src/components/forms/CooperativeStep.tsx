
import React, { useState } from 'react';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Button } from '@/components/ui/button';
import { Upload, Loader2, X } from 'lucide-react';
import { uploadFile, deleteFile, getFileUrl } from '@/utils/fileUpload';
import { useToast } from '@/hooks/use-toast';

interface CooperativeStepProps {
  formData: any;
  updateFormData: (data: any) => void;
}

const CooperativeStep = ({ formData, updateFormData }: CooperativeStepProps) => {
  const [isUploading, setIsUploading] = useState(false);
  const { toast } = useToast();

  const handleChange = (field: string, value: string) => {
    updateFormData({ [field]: value });
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      setIsUploading(true);
      console.log('Starting payment proof upload:', file.name);
      
      try {
        // Remove o arquivo anterior se existir
        if (formData.payment_proof_file_path) {
          console.log('Removing previous file:', formData.payment_proof_file_path);
          await deleteFile('payment-proofs', formData.payment_proof_file_path);
        }

        const uploadResult = await uploadFile(
          file,
          'payment-proofs',
          'payment-proofs'
        );

        if (uploadResult.success && uploadResult.filePath) {
          updateFormData({ 
            payment_proof: file,
            payment_proof_file_path: uploadResult.filePath
          });
          
          toast({
            title: "Comprovante enviado",
            description: "O comprovante de pagamento foi enviado com sucesso.",
          });

          console.log('Payment proof uploaded successfully:', uploadResult.filePath);
        } else {
          console.error('Upload failed:', uploadResult.error);
          toast({
            title: "Erro no upload",
            description: uploadResult.error || "Falha ao enviar o comprovante.",
            variant: "destructive",
          });
        }
      } catch (error) {
        console.error('Upload error:', error);
        toast({
          title: "Erro no upload",
          description: "Erro inesperado ao enviar o comprovante.",
          variant: "destructive",
        });
      } finally {
        setIsUploading(false);
      }
    }
  };

  const removeFile = async () => {
    if (formData.payment_proof_file_path) {
      console.log('Removing payment proof:', formData.payment_proof_file_path);
      const deleted = await deleteFile('payment-proofs', formData.payment_proof_file_path);
      if (!deleted) {
        toast({
          title: "Aviso",
          description: "Erro ao remover arquivo do servidor.",
          variant: "destructive",
        });
      }
    }
    
    updateFormData({ 
      payment_proof: null,
      payment_proof_file_path: null
    });
  };

  return (
    <div className="space-y-4">
      <h3 className="text-lg font-semibold mb-4">Participação na Cooperativa</h3>
      
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div>
          <Label htmlFor="quota_value">Valor da Cota (R$)</Label>
          <Input
            id="quota_value"
            type="number"
            step="0.01"
            value={formData.quota_value}
            onChange={(e) => handleChange('quota_value', e.target.value)}
            placeholder="0,00"
          />
        </div>

        <div>
          <Label htmlFor="total_installments">Nº de Parcelas Acordadas</Label>
          <Input
            id="total_installments"
            type="number"
            min="1"
            value={formData.total_installments || 1}
            onChange={(e) => handleChange('total_installments', e.target.value)}
            placeholder="1"
          />
        </div>

        <div>
          <Label htmlFor="payment_start_date">Data Início de Pagamento</Label>
          <Input
            id="payment_start_date"
            type="date"
            value={formData.payment_start_date}
            onChange={(e) => handleChange('payment_start_date', e.target.value)}
          />
        </div>
      </div>

      {Number(formData.quota_value) > 0 && Number(formData.total_installments || 1) > 1 && (
        <div className="p-3 rounded-lg bg-muted border">
          <p className="text-sm text-muted-foreground">
            Valor de cada parcela: <span className="font-semibold text-foreground">
              {new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(
                Number(formData.quota_value) / Number(formData.total_installments || 1)
              )}
            </span>
            {' '}({formData.total_installments}x)
          </p>
        </div>
      )}

      <div>
        <Label htmlFor="payment_proof">Comprovante de Pagamento</Label>
        <div className="mt-2 space-y-2">
          {!formData.payment_proof && (
            <>
              <Input
                id="payment_proof"
                type="file"
                onChange={handleFileChange}
                accept=".pdf,.jpg,.jpeg,.png"
                className="hidden"
                disabled={isUploading}
              />
              <Button
                type="button"
                variant="outline"
                onClick={() => document.getElementById('payment_proof')?.click()}
                disabled={isUploading}
                className="w-full flex items-center space-x-2"
              >
                {isUploading ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Upload className="h-4 w-4" />
                )}
                <span>
                  {isUploading ? 'Enviando...' : 'Selecionar Comprovante'}
                </span>
              </Button>
            </>
          )}
          
          {formData.payment_proof && (
            <div className="flex items-center justify-between p-3 border rounded-lg bg-green-50">
              <div className="flex items-center space-x-2">
                <Upload className="h-4 w-4 text-green-600" />
                <span className="text-sm font-medium text-green-800">
                  {formData.payment_proof.name}
                </span>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={removeFile}
              >
                <X className="h-4 w-4" />
              </Button>
            </div>
          )}
        </div>
      </div>

      <div className="bg-blue-50 p-4 rounded-lg">
        <h4 className="font-medium text-blue-900 mb-2">Informações Importantes</h4>
        <ul className="text-sm text-blue-800 space-y-1">
          <li>• O valor da cota será utilizado para cálculos de participação nos resultados</li>
          <li>• O comprovante de pagamento é importante para controle financeiro</li>
          <li>• Formatos aceitos para o comprovante: PDF, JPG, JPEG, PNG</li>
          <li>• Estas informações podem ser atualizadas posteriormente</li>
        </ul>
      </div>
    </div>
  );
};

export default CooperativeStep;
