import { useEffect, useState } from 'react';

import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import { useOrganization } from '@/contexts/OrganizationContext';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';
import { Bell, Send, History, Users } from 'lucide-react';
import { format } from 'date-fns';
import { ptBR } from 'date-fns/locale';

interface Community { id: string; name: string }
interface Member { id: string; name: string }
interface CampaignRow {
  id: string; title: string; body: string; link: string | null;
  audience: string; audience_filter: any; sent_count: number; created_at: string;
}

export default function Notifications() {
  const { currentOrganization } = useOrganization();
  const orgId = currentOrganization?.id;

  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [link, setLink] = useState('');
  const [audience, setAudience] = useState<'all' | 'community' | 'members'>('all');
  const [communityId, setCommunityId] = useState<string>('');
  const [memberIds, setMemberIds] = useState<string[]>([]);
  const [communities, setCommunities] = useState<Community[]>([]);
  const [members, setMembers] = useState<Member[]>([]);
  const [history, setHistory] = useState<CampaignRow[]>([]);
  const [sending, setSending] = useState(false);

  useEffect(() => {
    if (!orgId) return;
    (async () => {
      const { data: c } = await supabase.from('communities').select('id, name').eq('organization_id', orgId).order('name');
      setCommunities(c || []);
      const { data: m } = await supabase.from('members').select('id, name').eq('organization_id', orgId).eq('status', 'active').order('name').limit(1000);
      setMembers(m || []);
      loadHistory();
    })();
  }, [orgId]);

  const loadHistory = async () => {
    if (!orgId) return;
    // Use direct URL since invoke doesn't pass query params
    const url = new URL(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/notifications-admin`);
    url.searchParams.set('path', 'history');
    url.searchParams.set('organization_id', orgId);
    const { data: sess } = await supabase.auth.getSession();
    const res = await fetch(url.toString(), {
      headers: { Authorization: `Bearer ${sess.session?.access_token}`, apikey: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY },
    });
    const json = await res.json().catch(() => ({}));
    setHistory(json.campaigns || []);
  };

  const send = async () => {
    if (!orgId || !title.trim() || !body.trim()) {
      toast.error('Preencha título e mensagem'); return;
    }
    setSending(true);
    try {
      const url = new URL(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/notifications-admin`);
      url.searchParams.set('path', 'send');
      const { data: sess } = await supabase.auth.getSession();
      const res = await fetch(url.toString(), {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${sess.session?.access_token}`,
          apikey: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY,
        },
        body: JSON.stringify({
          organization_id: orgId,
          title, body, link: link || null,
          audience,
          audience_filter:
            audience === 'community' ? { community_id: communityId } :
            audience === 'members' ? { member_ids: memberIds } : {},
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Erro ao enviar');
      toast.success(`Enviado para ${json.push?.recipients || 0} cooperado(s).`);
      setTitle(''); setBody(''); setLink(''); setMemberIds([]); setCommunityId('');
      loadHistory();
    } catch (e: any) {
      toast.error(e.message || 'Erro ao enviar');
    } finally {
      setSending(false);
    }
  };

  const toggleMember = (id: string) => {
    setMemberIds((prev) => prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]);
  };

  return (
      <div className="container mx-auto p-6 max-w-5xl">
        <div className="flex items-center gap-3 mb-6">
          <Bell className="h-7 w-7 text-primary" />
          <div>
            <h1 className="text-2xl font-bold">Notificações</h1>
            <p className="text-sm text-muted-foreground">Envie avisos diretamente ao app dos cooperados.</p>
          </div>
        </div>

        <Tabs defaultValue="send">
          <TabsList>
            <TabsTrigger value="send"><Send className="h-4 w-4 mr-2" />Enviar</TabsTrigger>
            <TabsTrigger value="history"><History className="h-4 w-4 mr-2" />Histórico</TabsTrigger>
          </TabsList>

          <TabsContent value="send">
            <Card>
              <CardHeader><CardTitle>Novo envio</CardTitle></CardHeader>
              <CardContent className="space-y-4">
                <div>
                  <Label>Título</Label>
                  <Input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={80} placeholder="Ex.: Assembleia este sábado" />
                </div>
                <div>
                  <Label>Mensagem</Label>
                  <Textarea value={body} onChange={(e) => setBody(e.target.value)} maxLength={300} rows={3} placeholder="Detalhes do aviso..." />
                </div>
                <div>
                  <Label>Link opcional (ex.: /app/documentos)</Label>
                  <Input value={link} onChange={(e) => setLink(e.target.value)} placeholder="/app/..." />
                </div>
                <div>
                  <Label>Para quem</Label>
                  <Select value={audience} onValueChange={(v: any) => setAudience(v)}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">Todos os cooperados ativos</SelectItem>
                      <SelectItem value="community">Comunidade específica</SelectItem>
                      <SelectItem value="members">Cooperados selecionados</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                {audience === 'community' && (
                  <div>
                    <Label>Comunidade</Label>
                    <Select value={communityId} onValueChange={setCommunityId}>
                      <SelectTrigger><SelectValue placeholder="Escolha uma comunidade" /></SelectTrigger>
                      <SelectContent>
                        {communities.map((c) => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}
                      </SelectContent>
                    </Select>
                  </div>
                )}

                {audience === 'members' && (
                  <div>
                    <Label className="flex items-center gap-2"><Users className="h-4 w-4" /> Cooperados ({memberIds.length} selecionados)</Label>
                    <div className="border rounded-lg max-h-72 overflow-y-auto p-2 mt-1 space-y-1">
                      {members.map((m) => (
                        <label key={m.id} className="flex items-center gap-2 p-2 hover:bg-accent rounded cursor-pointer text-sm">
                          <input type="checkbox" checked={memberIds.includes(m.id)} onChange={() => toggleMember(m.id)} />
                          <span>{m.name}</span>
                        </label>
                      ))}
                    </div>
                  </div>
                )}

                <Button onClick={send} disabled={sending} className="w-full sm:w-auto">
                  <Send className="h-4 w-4 mr-2" />{sending ? 'Enviando...' : 'Enviar notificação'}
                </Button>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="history">
            <Card>
              <CardHeader><CardTitle>Envios anteriores</CardTitle></CardHeader>
              <CardContent>
                {history.length === 0 ? (
                  <div className="text-sm text-muted-foreground text-center py-8">Nenhum envio ainda.</div>
                ) : (
                  <div className="space-y-2">
                    {history.map((h) => (
                      <div key={h.id} className="border rounded-lg p-3">
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <div className="font-medium text-sm">{h.title}</div>
                            <div className="text-xs text-muted-foreground mt-0.5 line-clamp-2">{h.body}</div>
                          </div>
                          <Badge variant="secondary">{h.sent_count} dest.</Badge>
                        </div>
                        <div className="text-[10px] text-muted-foreground mt-2 flex items-center gap-2">
                          <span>{format(new Date(h.created_at), "dd/MM/yyyy 'às' HH:mm", { locale: ptBR })}</span>
                          <span>·</span>
                          <span>{h.audience === 'all' ? 'Todos' : h.audience === 'community' ? 'Comunidade' : 'Selecionados'}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      </div>
  );
}
