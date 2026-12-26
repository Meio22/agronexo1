// Web Push registration helper (native VAPID, no Firebase)
const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL as string;
const SUPABASE_ANON_KEY = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string;

function urlBase64ToBuffer(base64String: string): ArrayBuffer {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const raw = atob(base64);
  const buf = new ArrayBuffer(raw.length);
  const view = new Uint8Array(buf);
  for (let i = 0; i < raw.length; i++) view[i] = raw.charCodeAt(i);
  return buf;
}

export function pushSupported(): boolean {
  return typeof window !== 'undefined' && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
}

export function pushPermission(): NotificationPermission | 'unsupported' {
  if (!pushSupported()) return 'unsupported';
  return Notification.permission;
}

async function api(path: string, token: string, opts: { method?: string; body?: any } = {}) {
  const url = new URL(`${SUPABASE_URL}/functions/v1/member-app-api`);
  url.searchParams.set('path', path);
  const res = await fetch(url.toString(), {
    method: opts.method || 'GET',
    headers: {
      'Content-Type': 'application/json',
      apikey: SUPABASE_ANON_KEY,
      Authorization: `Bearer ${SUPABASE_ANON_KEY}`,
      'x-member-token': token,
    },
    body: opts.body ? JSON.stringify(opts.body) : undefined,
  });
  if (!res.ok) throw new Error(`API ${path}: ${res.status}`);
  return res.json();
}

export async function registerPush(memberToken: string): Promise<{ ok: boolean; reason?: string }> {
  if (!pushSupported()) return { ok: false, reason: 'unsupported' };
  if (Notification.permission === 'denied') return { ok: false, reason: 'denied' };

  let permission: NotificationPermission = Notification.permission;
  if (permission === 'default') permission = await Notification.requestPermission();
  if (permission !== 'granted') return { ok: false, reason: 'not-granted' };

  // Get VAPID public key from server
  const { vapid_public_key } = await api('push/vapid', memberToken);
  if (!vapid_public_key) return { ok: false, reason: 'no-vapid' };

  // Register the SW dedicated to push (scope = /)
  const reg = await navigator.serviceWorker.register('/sw-push.js', { scope: '/' });
  await navigator.serviceWorker.ready;

  let sub = await reg.pushManager.getSubscription();
  if (!sub) {
    sub = await reg.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToBuffer(vapid_public_key),
    });
  }

  await api('push/register', memberToken, {
    method: 'POST',
    body: { subscription: sub.toJSON(), user_agent: navigator.userAgent },
  });

  return { ok: true };
}

export async function unregisterPush(memberToken: string): Promise<void> {
  if (!pushSupported()) return;
  try {
    const reg = await navigator.serviceWorker.getRegistration('/sw-push.js');
    const sub = await reg?.pushManager.getSubscription();
    if (sub) {
      await api('push/unregister', memberToken, { method: 'POST', body: { endpoint: sub.endpoint } });
      await sub.unsubscribe();
    }
    await reg?.unregister();
  } catch (e) {
    console.warn('unregisterPush:', e);
  }
}
