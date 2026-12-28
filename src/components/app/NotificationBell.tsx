import { useEffect, useState } from 'react';
import { Bell } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from '@/components/ui/sheet';
import { ScrollArea } from '@/components/ui/scroll-area';
import { useMemberNotifications, type MemberNotification } from '@/hooks/useMemberNotifications';
import { useNavigate } from 'react-router-dom';
import { useAppPath } from '@/hooks/useAppPath';
import { formatDistanceToNow } from 'date-fns';
import { ptBR } from 'date-fns/locale';

export default function NotificationBell() {
  const { items, unreadCount, markRead, markAllRead } = useMemberNotifications();
  const [open, setOpen] = useState(false);
  const navigate = useNavigate();
  const appPath = useAppPath();

  const onClick = async (n: MemberNotification) => {
    if (!n.read_at) await markRead(n.id);
    setOpen(false);
    if (n.link) {
      // links from triggers come like '/app/...': adapt to slug-prefixed route
      const path = n.link.replace(/^\/app\/?/, '/');
      navigate(appPath(path));
    }
  };

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>
        <Button variant="ghost" size="icon" className="relative text-primary-foreground hover:bg-primary-foreground/10 flex-shrink-0">
          <Bell className="h-5 w-5" />
          {unreadCount > 0 && (
            <span className="absolute -top-0.5 -right-0.5 bg-red-500 text-white text-[10px] font-bold rounded-full min-w-[1.125rem] h-[1.125rem] flex items-center justify-center px-1">
              {unreadCount > 9 ? '9+' : unreadCount}
            </span>
          )}
        </Button>
      </SheetTrigger>
      <SheetContent side="right" className="w-full sm:max-w-md p-0 flex flex-col">
        <SheetHeader className="p-4 border-b">
          <div className="flex items-center justify-between">
            <SheetTitle>Notificações</SheetTitle>
            {unreadCount > 0 && (
              <Button variant="ghost" size="sm" onClick={() => markAllRead()}>Marcar todas lidas</Button>
            )}
          </div>
        </SheetHeader>
        <ScrollArea className="flex-1">
          {items.length === 0 ? (
            <div className="text-center text-muted-foreground p-8 text-sm">Nenhuma notificação ainda.</div>
          ) : (
            <ul className="divide-y">
              {items.map((n) => (
                <li key={n.id}>
                  <button
                    onClick={() => onClick(n)}
                    className={`w-full text-left p-4 hover:bg-accent transition-colors ${!n.read_at ? 'bg-primary/5' : ''}`}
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
          )}
        </ScrollArea>
      </SheetContent>
    </Sheet>
  );
}
