import MemberAppLayout from '@/components/app/MemberAppLayout';
import { useMemberNotifications, type MemberNotification } from '@/hooks/useMemberNotifications';
import { useNavigate } from 'react-router-dom';
import { useAppPath } from '@/hooks/useAppPath';
import { formatDistanceToNow, format } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { useMemo } from 'react';
import { Button } from '@/components/ui/button';
import { Bell } from 'lucide-react';

export default function AppNotificacoes() {
  const { items, loading, unreadCount, markRead, markAllRead } = useMemberNotifications();
  const navigate = useNavigate();
  const appPath = useAppPath();

  const grouped = useMemo(() => {
    const m = new Map<string, MemberNotification[]>();
    for (const n of items) {
      const k = format(new Date(n.created_at), 'dd/MM/yyyy');
      if (!m.has(k)) m.set(k, []);
      m.get(k)!.push(n);
    }
    return Array.from(m.entries());
  }, [items]);

  const open = async (n: MemberNotification) => {
    if (!n.read_at) await markRead(n.id);
    if (n.link) {
      const path = n.link.replace(/^\/app\/?/, '/');
      navigate(appPath(path));
    }
  };

  return (
    <MemberAppLayout title="Notificações">
      {unreadCount > 0 && (
        <div className="mb-3 flex justify-end">
          <Button size="sm" variant="outline" onClick={() => markAllRead()}>Marcar todas como lidas</Button>
        </div>
      )}
      {loading ? (
        <div className="text-center text-muted-foreground py-8 text-sm">Carregando...</div>
      ) : items.length === 0 ? (
        <div className="text-center text-muted-foreground py-12">
          <Bell className="h-10 w-10 mx-auto mb-2 opacity-30" />
          <div className="text-sm">Nenhuma notificação ainda.</div>
        </div>
      ) : (
        <div className="space-y-5">
          {grouped.map(([day, list]) => (
            <div key={day}>
              <div className="text-xs font-medium text-muted-foreground mb-2">{day}</div>
              <ul className="space-y-2">
                {list.map((n) => (
                  <li key={n.id}>
                    <button
                      onClick={() => open(n)}
                      className={`w-full text-left p-3 rounded-xl border transition-colors ${!n.read_at ? 'bg-primary/5 border-primary/30' : 'bg-card hover:bg-accent'}`}
                    >
                      <div className="flex items-start gap-2">
                        {!n.read_at && <span className="mt-1.5 h-2 w-2 rounded-full bg-primary flex-shrink-0" />}
                        <div className="min-w-0 flex-1">
                          <div className="font-medium text-sm">{n.title}</div>
                          <div className="text-xs text-muted-foreground mt-0.5 whitespace-pre-line">{n.body}</div>
                          <div className="text-[10px] text-muted-foreground mt-1">
                            {formatDistanceToNow(new Date(n.created_at), { addSuffix: true, locale: ptBR })}
                          </div>
                        </div>
                      </div>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      )}
    </MemberAppLayout>
  );
}
