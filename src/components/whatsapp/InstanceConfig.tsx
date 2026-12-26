import { useState, useEffect } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Wifi, WifiOff, Plus, QrCode, LogOut, Trash2, RefreshCw, Copy, CheckCircle2, Globe } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { useWhatsAppConfig } from '@/hooks/useWhatsAppConfig';
import QRCodeDialog from './QRCodeDialog';

interface InstanceConfigProps {
  organizationId: string | null;
  instanceType?: 'cooperativa' | 'comercial';
}

const InstanceConfig = ({ organizationId, instanceType = 'cooperativa' }: InstanceConfigProps) => {
  const [instanceName, setInstanceName] = useState('');
  const [showQR, setShowQR] = useState(false);
  const [copied, setCopied] = useState(false);
  const { toast } = useToast();

  const webhookUrl = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/whatsapp-webhook-receiver`;
  const webhookEvents = ['messages', 'messages_update', 'connection'];

  const copyWebhookUrl = async () => {
    await navigator.clipboard.writeText(webhookUrl);
    setCopied(true);
    toast({ title: 'URL copiada!' });
    setTimeout(() => setCopied(false), 2000);
  };
  const {
    loading, instanceStatus, qrCode, setQrCode,
    checkStatus, createInstance, getQRCode, logout, deleteInstance,
  } = useWhatsAppConfig(organizationId, instanceType);

  useEffect(() => {
    checkStatus();
  }, [checkStatus]);

  useEffect(() => {
    if (!showQR) return;
    const interval = setInterval(async () => {
      await checkStatus();
    }, 5000);
    return () => clearInterval(interval);
  }, [showQR, checkStatus]);

  useEffect(() => {
    if (instanceStatus?.is_connected && showQR) {
      setShowQR(false);
      setQrCode(null);
    }
  }, [instanceStatus?.is_connected, showQR, setQrCode]);

  const handleCreate = async () => {
    if (!instanceName.trim()) return;
    await createInstance(instanceName.trim());
    setInstanceName('');
  };

  const handleConnect = async () => {
    setShowQR(true);
    await getQRCode();
  };

  const statusBadge = () => {
    if (!instanceStatus?.configured) return null;
    if (instanceStatus.is_connected) {
      return <Badge className="bg-green-500/10 text-green-600 border-green-200"><Wifi className="h-3 w-3 mr-1" /> Conectado</Badge>;
    }
    return <Badge variant="secondary" className="bg-red-500/10 text-red-600 border-red-200"><WifiOff className="h-3 w-3 mr-1" /> Desconectado</Badge>;
  };

  const label = instanceType === 'comercial' ? 'Instância Comercial' : 'Instância WhatsApp';

  return (
    <>
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <div>
              <CardTitle className="text-lg">{label}</CardTitle>
              <CardDescription>Gerencie a conexão da sua instância UAZAPI</CardDescription>
            </div>
            {statusBadge()}
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          {!instanceStatus?.configured ? (
            <div className="space-y-3">
              <Label>Nome da Instância</Label>
              <div className="flex gap-2">
                <Input
                  placeholder={instanceType === 'comercial' ? 'Ex: comercial-coop' : 'Ex: cooafeto-whatsapp'}
                  value={instanceName}
                  onChange={(e) => setInstanceName(e.target.value)}
                />
                <Button onClick={handleCreate} disabled={loading || !instanceName.trim()}>
                  <Plus className="h-4 w-4 mr-2" />
                  Criar
                </Button>
              </div>
              <p className="text-xs text-muted-foreground">
                O nome será normalizado (minúsculas, sem espaços)
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="flex items-center justify-between p-3 rounded-lg border bg-muted/50">
                <div>
                  <p className="font-medium">{instanceStatus.instance_name}</p>
                  {instanceStatus.profile_name && (
                    <p className="text-sm text-muted-foreground">{instanceStatus.profile_name}</p>
                  )}
                </div>
                <Button variant="ghost" size="sm" onClick={checkStatus} disabled={loading}>
                  <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
                </Button>
              </div>

              <div className="flex gap-2 flex-wrap">
                {!instanceStatus.is_connected && (
                  <Button onClick={handleConnect} disabled={loading}>
                    <QrCode className="h-4 w-4 mr-2" />
                    Conectar via QR Code
                  </Button>
                )}
                {instanceStatus.is_connected && (
                  <Button variant="outline" onClick={logout} disabled={loading}>
                    <LogOut className="h-4 w-4 mr-2" />
                    Desconectar
                  </Button>
                )}
                <Button variant="destructive" onClick={deleteInstance} disabled={loading}>
                  <Trash2 className="h-4 w-4 mr-2" />
                  Excluir Instância
                </Button>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {instanceStatus?.configured && (
        <Card>
          <CardHeader>
            <div className="flex items-center gap-2">
              <Globe className="h-5 w-5 text-muted-foreground" />
              <div>
                <CardTitle className="text-lg">Webhook do Sistema</CardTitle>
                <CardDescription>Configurado automaticamente na criação da instância</CardDescription>
              </div>
              <Badge className="ml-auto bg-green-500/10 text-green-600 border-green-200">
                <CheckCircle2 className="h-3 w-3 mr-1" /> Ativo
              </Badge>
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <Label className="text-xs text-muted-foreground">URL do Webhook</Label>
              <div className="flex gap-2">
                <Input value={webhookUrl} readOnly className="font-mono text-xs bg-muted" />
                <Button variant="outline" size="icon" onClick={copyWebhookUrl}>
                  {copied ? <CheckCircle2 className="h-4 w-4 text-green-600" /> : <Copy className="h-4 w-4" />}
                </Button>
              </div>
            </div>

            <div className="flex flex-wrap gap-4">
              <div className="space-y-1">
                <Label className="text-xs text-muted-foreground">Eventos</Label>
                <div className="flex gap-1 flex-wrap">
                  {webhookEvents.map(evt => (
                    <Badge key={evt} variant="secondary" className="text-xs">{evt}</Badge>
                  ))}
                </div>
              </div>
              <div className="space-y-1">
                <Label className="text-xs text-muted-foreground">Filtro</Label>
                <Badge variant="outline" className="text-xs font-mono">excludeMessages: ["wasSentByApi"]</Badge>
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      <QRCodeDialog
        open={showQR}
        onOpenChange={setShowQR}
        qrCode={qrCode}
        onRefresh={getQRCode}
        loading={loading}
      />
    </>
  );
};

export default InstanceConfig;
