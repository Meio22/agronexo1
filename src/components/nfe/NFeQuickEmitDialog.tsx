import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { NFeForm } from './NFeForm';
import { Receipt } from 'lucide-react';

interface NFeQuickEmitDialogProps {
  trigger?: React.ReactNode;
  label?: string;
  initialData?: {
    destinatario?: Partial<{
      nome: string;
      documento: string;
      documentoTipo: 'cpf' | 'cnpj';
      telefone: string;
      email: string;
      logradouro: string;
      numero: string;
      complemento: string;
      bairro: string;
      municipio: string;
      uf: string;
      cep: string;
    }>;
    items?: {
      codigo_produto: string;
      descricao: string;
      ncm: string;
      cfop: string;
      unidade_comercial: string;
      quantidade_comercial: number;
      valor_unitario_comercial: number;
      valor_total: number;
    }[];
    natureza_operacao?: string;
    observacoes?: string;
    source_type?: 'venda_avulsa' | 'pedido_catalogo' | 'pedido_whatsapp' | 'contrato_pnae' | 'contrato_paa';
    source_id?: string;
  };
}

export function NFeQuickEmitDialog({ trigger, label = 'Emitir NFe', initialData }: NFeQuickEmitDialogProps) {
  const [open, setOpen] = useState(false);

  return (
    <>
      {trigger ? (
        <div onClick={() => setOpen(true)}>{trigger}</div>
      ) : (
        <Button variant="outline" size="sm" className="gap-1" onClick={() => setOpen(true)}>
          <Receipt className="h-4 w-4" />
          {label}
        </Button>
      )}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Emitir Nota Fiscal</DialogTitle>
            <DialogDescription>Preencha os dados fiscais para emissão da NFe.</DialogDescription>
          </DialogHeader>
          <NFeForm onSuccess={() => setOpen(false)} />
        </DialogContent>
      </Dialog>
    </>
  );
}
