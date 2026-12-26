import { useState, useCallback } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useToast } from '@/hooks/use-toast';

interface InstanceStatus {
  configured: boolean;
  status: string;
  is_connected: boolean;
  instance_name: string | null;
  profile_name: string | null;
}

export function useWhatsAppConfig(organizationId: string | null, instanceType: 'cooperativa' | 'comercial' = 'cooperativa') {
  const { toast } = useToast();
  const [loading, setLoading] = useState(false);
  const [instanceStatus, setInstanceStatus] = useState<InstanceStatus | null>(null);
  const [qrCode, setQrCode] = useState<string | null>(null);

  const invoke = async (fn: string, body: Record<string, unknown>) => {
    const { data, error } = await supabase.functions.invoke(fn, { body: { ...body, instance_type: instanceType } });
    if (error) throw error;
    return data;
  };

  const checkStatus = useCallback(async () => {
    if (!organizationId) return;
    try {
      const data = await invoke('whatsapp-instance-status', { organization_id: organizationId });
      setInstanceStatus({
        configured: data.configured,
        status: data.status,
        is_connected: data.is_connected,
        instance_name: data.instance_name || null,
        profile_name: data.profile_name || null,
      });
    } catch (e) {
      console.error('Status check error:', e);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [organizationId, instanceType]);

  const createInstance = async (instanceName: string) => {
    if (!organizationId) return;
    setLoading(true);
    try {
      const data = await invoke('whatsapp-init-instance', {
        organization_id: organizationId,
        instance_name: instanceName,
      });
      if (data.success) {
        toast({ title: 'Instância criada!', description: data.webhook_configured ? 'Webhook configurado automaticamente.' : 'Configure o webhook manualmente.' });
        await checkStatus();
      } else {
        toast({ title: 'Erro', description: data.error, variant: 'destructive' });
      }
    } catch (e) {
      toast({ title: 'Erro', description: 'Falha ao criar instância', variant: 'destructive' });
    } finally {
      setLoading(false);
    }
  };

  const getQRCode = async () => {
    if (!organizationId) return;
    setLoading(true);
    try {
      const data = await invoke('whatsapp-get-qrcode', { organization_id: organizationId });
      if (data.success) {
        if (data.already_connected) {
          toast({ title: 'Já conectado!', description: 'WhatsApp já está conectado.' });
          await checkStatus();
        } else {
          setQrCode(data.qrcode);
        }
      } else {
        toast({ title: 'Erro', description: data.error, variant: 'destructive' });
      }
    } catch (e) {
      toast({ title: 'Erro', description: 'Falha ao obter QR Code', variant: 'destructive' });
    } finally {
      setLoading(false);
    }
  };

  const logout = async () => {
    if (!organizationId) return;
    setLoading(true);
    try {
      const data = await invoke('whatsapp-logout', { organization_id: organizationId });
      if (data.success) {
        toast({ title: 'Desconectado', description: 'WhatsApp desconectado com sucesso.' });
        await checkStatus();
      } else {
        toast({ title: 'Erro', description: data.error, variant: 'destructive' });
      }
    } catch (e) {
      toast({ title: 'Erro', description: 'Falha ao desconectar', variant: 'destructive' });
    } finally {
      setLoading(false);
    }
  };

  const deleteInstance = async () => {
    if (!organizationId) return;
    setLoading(true);
    try {
      const data = await invoke('whatsapp-delete-instance', { organization_id: organizationId });
      if (data.success) {
        toast({ title: 'Excluído', description: 'Instância excluída com sucesso.' });
        setInstanceStatus(null);
        setQrCode(null);
      } else {
        toast({ title: 'Erro', description: data.error, variant: 'destructive' });
      }
    } catch (e) {
      toast({ title: 'Erro', description: 'Falha ao excluir instância', variant: 'destructive' });
    } finally {
      setLoading(false);
    }
  };

  return {
    loading,
    instanceStatus,
    qrCode,
    setQrCode,
    checkStatus,
    createInstance,
    getQRCode,
    logout,
    deleteInstance,
  };
}
