import { useEffect } from 'react';
import { buildAppManifest, type AppKind, type ManifestOrg } from '@/lib/appManifest';

function setHead(selector: string, create: () => HTMLElement, attr: string, value: string) {
  let el = document.querySelector<HTMLElement>(selector);
  const prev = el?.getAttribute(attr) ?? null;
  if (!el) { el = create(); document.head.appendChild(el); }
  el.setAttribute(attr, value);
  return () => { if (el && prev !== null) el.setAttribute(attr, prev); };
}

/** The manifest link itself is chosen in index.html (real URL, needed by Android); this sets Apple/theme tags per profile so Cliente, Cooperado and Gestor install as separate apps. */
export function useDynamicManifest(org: ManifestOrg | null, kind: AppKind = 'cooperado') {
  useEffect(() => {
    if (kind !== 'gestor' && !org) return;
    const manifest = buildAppManifest(kind, org, window.location.origin);
    const link = (rel: string) => () => { const l = document.createElement('link'); l.rel = rel; return l; };
    const meta = (name: string) => () => { const m = document.createElement('meta'); m.setAttribute('name', name); return m; };
    const restores = [
      setHead('link[rel="apple-touch-icon"]', link('apple-touch-icon'), 'href', org?.logo_url || '/icons/icon-192.png'),
      setHead('meta[name="apple-mobile-web-app-title"]', meta('apple-mobile-web-app-title'), 'content', manifest.short_name),
      setHead('meta[name="apple-mobile-web-app-capable"]', meta('apple-mobile-web-app-capable'), 'content', 'yes'),
      setHead('meta[name="theme-color"]', meta('theme-color'), 'content', manifest.theme_color),
    ];
    return () => { restores.forEach((r) => r()); };
  }, [kind, org?.slug, org?.logo_url, org?.app_display_name, org?.name]);
}
