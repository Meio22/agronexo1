import { useEffect, useState } from 'react';
import { Bell, BellOff, Smartphone } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useMemberAppAuth } from '@/contexts/MemberAppAuthContext';
import { pushPermission, pushSupported, registerPush } from '@/lib/pushNotifications';
import { toast } from 'sonner';

export default function PushEnableBanner() {
  const { token } = useMemberAppAuth();
  const [status, setStatus] = useState<NotificationPermission | 'unsupported'>(pushPermission());
  const [loading, setLoading] = useState(false);

  useEffect(() => { setStatus(pushPermission()); }, []);

  const isIOS = /iP(ad|hone|od)/.test(navigator.userAgent);
  const isStandalone =
    (window.matchMedia?.('(display-mode: standalone)').matches) ||
    // @ts-ignore
    (window.navigator as any).standalone === true;

  if (!pushSupported()) {
    if (isIOS && !isStandalone) {
      return (
        <div className="bg-blue-50 border border-blue-200 rounded-xl p-3 flex items-start gap-3 text-sm">
          <Smartphone className="h-5 w-5 text-blue-600 flex-shrink-0 mt-0.5" />
          <div>
            <div className="font-medium text-blue-900">Ative as notificações no iPhone</div>
            <div className="text-blue-800 text-xs mt-0.5">Toque em Compartilhar → "Adicionar à Tela de Início". Depois abra o app pelo ícone para receber alertas.</div>
          </div>
        </div>
      );
    }
    return null;
  }

  if (status === 'granted' || status === 'denied') return null;

  const enable = async () => {
    if (!token) return;
    setLoading(true);
    const r = await registerPush(token);
    setLoading(false);
    setStatus(pushPermission());
    if (r.ok) toast.success('Notificações ativadas!');
    else if (r.reason === 'denied' || r.reason === 'not-granted') toast.error('Permissão negada pelo navegador.');
    else toast.error('Não foi possível ativar agora.');
  };

  return (
    <div className="bg-primary/5 border border-primary/20 rounded-xl p-3 flex items-center gap-3">
      <Bell className="h-5 w-5 text-primary flex-shrink-0" />
      <div className="flex-1 min-w-0">
        <div className="font-medium text-sm">Receba avisos da cooperativa</div>
        <div className="text-xs text-muted-foreground">Compras coletivas, novos contratos, documentos e mais.</div>
      </div>
      <Button size="sm" onClick={enable} disabled={loading}>{loading ? '...' : 'Ativar'}</Button>
    </div>
  );
}
