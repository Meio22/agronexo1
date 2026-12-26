import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Download, Share, Plus, X, Smartphone } from 'lucide-react';
import { useAppOrgOptional } from '@/contexts/AppOrgContext';

type BeforeInstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
};

function detectIOS() {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  const iOS = /iPad|iPhone|iPod/.test(ua) && !(window as any).MSStream;
  const iPadOS = navigator.platform === 'MacIntel' && (navigator as any).maxTouchPoints > 1;
  return iOS || iPadOS;
}

function detectStandalone() {
  if (typeof window === 'undefined') return false;
  return (
    window.matchMedia?.('(display-mode: standalone)').matches ||
    (window.navigator as any).standalone === true
  );
}

const DISMISS_KEY = 'pwa_install_dismissed_at';

export function useInstallPWA() {
  const [deferred, setDeferred] = useState<BeforeInstallPromptEvent | null>(null);
  const [isStandalone, setIsStandalone] = useState(detectStandalone());
  const isIOS = detectIOS();

  useEffect(() => {
    const onPrompt = (e: Event) => {
      e.preventDefault();
      setDeferred(e as BeforeInstallPromptEvent);
    };
    const onInstalled = () => {
      setDeferred(null);
      setIsStandalone(true);
    };
    window.addEventListener('beforeinstallprompt', onPrompt);
    window.addEventListener('appinstalled', onInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', onPrompt);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, []);

  const canInstall = !isStandalone && (deferred !== null || isIOS);
  return { canInstall, isStandalone, isIOS, deferred, setDeferred };
}

interface Props {
  variant?: 'button' | 'banner' | 'icon';
  className?: string;
  appName?: string;
}

export default function InstallPWAButton({ variant = 'button', className, appName }: Props) {
  const { canInstall, isIOS, deferred, setDeferred } = useInstallPWA();
  const org = useAppOrgOptional()?.org ?? null;
  const [showIOSHelp, setShowIOSHelp] = useState(false);
  const [dismissed, setDismissed] = useState<boolean>(() => {
    if (variant !== 'banner') return false;
    try {
      const v = localStorage.getItem(DISMISS_KEY);
      if (!v) return false;
      const days = (Date.now() - Number(v)) / (1000 * 60 * 60 * 24);
      return days < 7;
    } catch { return false; }
  });

  if (!canInstall) return null;
  if (variant === 'banner' && dismissed) return null;

  const handleInstall = async () => {
    if (deferred) {
      await deferred.prompt();
      await deferred.userChoice.catch(() => null);
      setDeferred(null);
    } else if (isIOS) {
      setShowIOSHelp(true);
    }
  };

  const displayName = appName || org?.app_display_name || org?.name || 'app';

  const helpDialog = (
    <Dialog open={showIOSHelp} onOpenChange={setShowIOSHelp}>
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Smartphone className="h-5 w-5 text-primary" />
            Instalar no iPhone / iPad
          </DialogTitle>
          <DialogDescription>
            Adicione o {displayName} à tela inicial em 3 passos:
          </DialogDescription>
        </DialogHeader>
        <ol className="space-y-3 text-sm">
          <li className="flex gap-3">
            <span className="flex-shrink-0 h-6 w-6 rounded-full bg-primary text-primary-foreground text-xs font-bold flex items-center justify-center">1</span>
            <span>Abra este app no <strong>Safari</strong> (não funciona em outros navegadores).</span>
          </li>
          <li className="flex gap-3">
            <span className="flex-shrink-0 h-6 w-6 rounded-full bg-primary text-primary-foreground text-xs font-bold flex items-center justify-center">2</span>
            <span className="flex items-center gap-1 flex-wrap">Toque no botão <Share className="inline h-4 w-4" /> <strong>Compartilhar</strong> na barra inferior.</span>
          </li>
          <li className="flex gap-3">
            <span className="flex-shrink-0 h-6 w-6 rounded-full bg-primary text-primary-foreground text-xs font-bold flex items-center justify-center">3</span>
            <span className="flex items-center gap-1 flex-wrap">Escolha <Plus className="inline h-4 w-4" /> <strong>Adicionar à Tela de Início</strong> e confirme.</span>
          </li>
        </ol>
        <p className="text-xs text-muted-foreground mt-2">
          Pronto! O ícone do {displayName} ficará na sua tela como um aplicativo.
        </p>
      </DialogContent>
    </Dialog>
  );

  if (variant === 'icon') {
    return (
      <>
        <Button
          variant="ghost"
          size="icon"
          onClick={handleInstall}
          title="Instalar app"
          className="text-primary-foreground hover:bg-primary-foreground/10"
        >
          <Download className="h-5 w-5" />
        </Button>
        {helpDialog}
      </>
    );
  }

  if (variant === 'banner') {
    return (
      <>
        <div className={`relative flex items-center gap-3 p-3 rounded-xl border bg-primary/5 border-primary/20 ${className || ''}`}>
          <div className="h-10 w-10 rounded-lg bg-primary/10 flex items-center justify-center flex-shrink-0">
            <Download className="h-5 w-5 text-primary" />
          </div>
          <div className="flex-1 min-w-0">
            <div className="font-semibold text-sm">Instalar app no celular</div>
            <div className="text-xs text-muted-foreground">Acesse mais rápido pela tela inicial</div>
          </div>
          <Button size="sm" onClick={handleInstall}>Instalar</Button>
          <button
            onClick={() => {
              try { localStorage.setItem(DISMISS_KEY, String(Date.now())); } catch { /* noop */ }
              setDismissed(true);
            }}
            className="absolute top-1 right-1 p-1 text-muted-foreground hover:text-foreground"
            aria-label="Dispensar"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
        {helpDialog}
      </>
    );
  }

  return (
    <>
      <Button onClick={handleInstall} className={`w-full ${className || ''}`} variant="outline">
        <Download className="h-4 w-4 mr-2" />
        Instalar app
      </Button>
      {helpDialog}
    </>
  );
}
