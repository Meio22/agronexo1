export type AppKind = 'cliente' | 'cooperado' | 'gestor';

export interface ManifestOrg {
  slug: string;
  name: string;
  logo_url?: string | null;
  app_display_name?: string | null;
}

const FALLBACK_ICONS = [
  { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
  { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
];

/** Each profile gets its own id/start_url/scope so it installs as a separate app. */
export function buildAppManifest(kind: AppKind, org: ManifestOrg | null, origin = '') {
  const orgName = org?.app_display_name || org?.name || 'Agronexo';
  let name: string, path: string, description: string;
  if (kind === 'cliente' && org) {
    name = `Cliente ${orgName}`; path = `/${org.slug}/cliente`; description = `App do Cliente — ${orgName}`;
  } else if (kind === 'cooperado' && org) {
    name = orgName; path = `/${org.slug}/app`; description = `App do Cooperado — ${orgName}`;
  } else {
    name = 'Agronexo Gestão'; path = '/'; description = 'Agronexo — gestão da cooperativa';
  }
  const icons = org?.logo_url
    ? [192, 512].map((s) => ({ src: org.logo_url!, sizes: `${s}x${s}`, type: 'image/png', purpose: 'any' }))
    : FALLBACK_ICONS;
  const scope = path === '/' ? '/' : `${path}/`;
  return {
    id: `${origin}${path}`,
    name,
    short_name: name.length > 12 ? name.slice(0, 12) : name,
    description,
    start_url: `${origin}${path}`,
    scope: `${origin}${scope}`,
    display: 'standalone',
    orientation: 'portrait',
    background_color: '#F2F0EC',
    theme_color: '#134F57',
    icons: icons.map((i) => ({ ...i, src: i.src.startsWith('/') ? `${origin}${i.src}` : i.src })),
  };
}

/** Which installable app a URL belongs to: /<slug>/cliente… → cliente, /<slug>/app… → cooperado, else gestor. Mirrored inline in index.html. */
export function appKindFromPath(pathname: string): { kind: AppKind; slug: string | null } {
  const m = pathname.match(/^\/([^/]+)\/(cliente|app)(\/|$)/);
  if (!m) return { kind: 'gestor', slug: null };
  return { kind: m[2] === 'cliente' ? 'cliente' : 'cooperado', slug: m[1] };
}
