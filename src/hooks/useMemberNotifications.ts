import { useCallback, useEffect, useState } from 'react';
import { useMemberAppApi } from './useMemberAppApi';

export interface MemberNotification {
  id: string;
  title: string;
  body: string;
  type: string;
  link: string | null;
  data: any;
  read_at: string | null;
  created_at: string;
}

export function useMemberNotifications() {
  const { call } = useMemberAppApi();
  const [items, setItems] = useState<MemberNotification[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    try {
      const res = await call<{ notifications: MemberNotification[] }>('notifications');
      setItems(res.notifications || []);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  }, [call]);

  useEffect(() => {
    load();
    const id = setInterval(load, 60000);
    const onFocus = () => load();
    window.addEventListener('focus', onFocus);
    return () => { clearInterval(id); window.removeEventListener('focus', onFocus); };
  }, [load]);

  const markRead = useCallback(async (id: string) => {
    await call('notifications/read', { method: 'POST', body: { id } });
    setItems((prev) => prev.map((n) => (n.id === id ? { ...n, read_at: new Date().toISOString() } : n)));
  }, [call]);

  const markAllRead = useCallback(async () => {
    await call('notifications/read', { method: 'POST', body: { all: true } });
    setItems((prev) => prev.map((n) => ({ ...n, read_at: n.read_at || new Date().toISOString() })));
  }, [call]);

  const unreadCount = items.filter((n) => !n.read_at).length;

  return { items, loading, unreadCount, reload: load, markRead, markAllRead };
}
