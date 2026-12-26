import { useEffect, useRef } from 'react';
import { toast } from 'sonner';

const CHECK_INTERVAL_MS = 5 * 60 * 1000;
declare const __BUILD_ID__: string;
const currentBuild = typeof __BUILD_ID__ !== 'undefined' ? __BUILD_ID__ : '';
const TRIED_KEY = 'app_update_tried_build';

async function clearCaches() {
  try {
    if ('caches' in window) {
      const keys = await caches.keys();
      await Promise.allSettled(keys.map((k) => caches.delete(k)));
    }
  } catch {
    /* ignore */
  }
  try {
    if ('serviceWorker' in navigator) {
      const regs = await navigator.serviceWorker.getRegistrations();
      await Promise.allSettled(regs.map((r) => r.update()));
    }
  } catch {
    /* ignore */
  }
}

function hasUnsavedInput() {
  const active = document.activeElement as HTMLElement | null;
  if (!active) return false;
  const tag = active.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || active.isContentEditable;
}

/**
 * Verifica periodicamente se há uma nova versão publicada e força a atualização
 * (limpa caches e recarrega a página).
 */
export function useAppUpdater() {
  const updating = useRef(false);

  useEffect(() => {
    if (typeof window === 'undefined') return;

    let cancelled = false;

    const applyUpdate = async () => {
      if (updating.current) return;
      updating.current = true;
      toast.info('Nova versão disponível — atualizando...');
      await clearCaches();
      const wait = hasUnsavedInput() ? 2500 : 800;
      window.setTimeout(() => window.location.reload(), wait);
    };

    const check = async () => {
      if (cancelled || updating.current || document.visibilityState === 'hidden') return;
      try {
        const res = await fetch(`/version.json?t=${Date.now()}`, { cache: 'no-store' });
        if (!res.ok) return;
        const data = (await res.json()) as { build?: string };
        const remote = data?.build;
        if (!remote || !currentBuild || remote === currentBuild) return;
        // Só tenta recarregar uma vez por versão: evita repetir o aviso sem parar.
        if (sessionStorage.getItem(TRIED_KEY) === remote) return;
        sessionStorage.setItem(TRIED_KEY, remote);
        await applyUpdate();
      } catch {
        /* rede indisponível: ignora */
      }
    };

    check();
    const interval = window.setInterval(check, CHECK_INTERVAL_MS);
    const onFocus = () => check();
    window.addEventListener('focus', onFocus);
    document.addEventListener('visibilitychange', onFocus);

    return () => {
      cancelled = true;
      window.clearInterval(interval);
      window.removeEventListener('focus', onFocus);
      document.removeEventListener('visibilitychange', onFocus);
    };
  }, []);
}
