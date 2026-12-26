import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { RefreshCw } from 'lucide-react';

interface QRCodeDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  qrCode: string | null;
  onRefresh: () => void;
  loading: boolean;
}

const QRCodeDialog = ({ open, onOpenChange, qrCode, onRefresh, loading }: QRCodeDialogProps) => {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Conectar WhatsApp</DialogTitle>
        </DialogHeader>
        <div className="flex flex-col items-center gap-4 py-4">
          <p className="text-sm text-muted-foreground text-center">
            Escaneie o QR Code abaixo com seu WhatsApp para conectar
          </p>
          {qrCode ? (
            <div className="border rounded-lg p-4 bg-white">
              <img src={qrCode} alt="QR Code WhatsApp" className="w-64 h-64" />
            </div>
          ) : (
            <div className="w-64 h-64 border rounded-lg flex items-center justify-center bg-muted">
              <p className="text-sm text-muted-foreground">Carregando QR Code...</p>
            </div>
          )}
          <Button variant="outline" onClick={onRefresh} disabled={loading}>
            <RefreshCw className={`h-4 w-4 mr-2 ${loading ? 'animate-spin' : ''}`} />
            Atualizar QR Code
          </Button>
          <p className="text-xs text-muted-foreground text-center">
            O QR Code expira em alguns segundos. Clique em atualizar se necessário.
          </p>
        </div>
      </DialogContent>
    </Dialog>
  );
};

export default QRCodeDialog;
