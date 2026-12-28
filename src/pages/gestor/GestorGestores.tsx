import { useCallback, useEffect, useState } from 'react';
import { Loader2, Mail, RotateCcw, ShieldCheck, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { AlertDialog, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { useSystemManagerAuth } from '@/contexts/SystemManagerAuthContext';
import { chamarGestor, conviteVencido, listarGestores, type Gestor } from '@/lib/gestores';

const quando = (d: string | null) => (d ? new Date(d).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '—');

const GestorGestores = () => {
  const { user } = useSystemManagerAuth();
  const [lista, setLista] = useState<Gestor[] | null>(null);
  const [falhou, setFalhou] = useState(false);
  const [convidando, setConvidando] = useState(false);
  const [reenviando, setReenviando] = useState<string | null>(null);
  const [remover, setRemover] = useState<Gestor | null>(null);
  const [removendo, setRemovendo] = useState(false);

  const carregar = useCallback(async () => {
    try { setLista(await listarGestores()); setFalhou(false); } catch { setFalhou(true); }
  }, []);
  useEffect(() => { carregar(); }, [carregar]);

  const reenviar = async (g: Gestor) => {
    setReenviando(g.invite_id);
    const { error } = await chamarGestor({ action: 'resend', inviteId: g.invite_id! });
    await carregar();
    setReenviando(null);
    if (error) toast.error(error); else toast.success(`Convite reenviado para ${g.email}.`);
  };

  const confirmarRemocao = async () => {
    const g = remover!;
    setRemovendo(true);
    const { error } = await chamarGestor(g.status === 'ativo' ? { action: 'remove', userId: g.user_id! } : { action: 'cancel', inviteId: g.invite_id! });
    await carregar();
    setRemovendo(false); setRemover(null);
    if (error) toast.error(error); else toast.success(g.status === 'ativo' ? `${g.name} não tem mais acesso.` : 'Convite cancelado.');
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold"><ShieldCheck className="h-6 w-6" /> Gestores</h1>
          <p className="text-sm text-muted-foreground">Pessoas que administram a plataforma e todas as cooperativas.</p>
        </div>
        <Button onClick={() => setConvidando(true)}><Mail className="mr-2 h-4 w-4" />Convidar Gestor</Button>
      </div>

      <Card><CardContent className="pt-6">
        {falhou ? (
          <div role="alert" className="space-y-3 py-8 text-center"><p>Não foi possível carregar os gestores. Confira sua internet.</p><Button variant="outline" onClick={carregar}>Tentar de novo</Button></div>
        ) : !lista ? (
          <p className="flex items-center justify-center gap-2 py-8 text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" />Carregando...</p>
        ) : (
          <Table>
            <TableHeader><TableRow>
              <TableHead>Nome</TableHead><TableHead>E-mail</TableHead><TableHead>Status</TableHead><TableHead>Convite enviado em</TableHead><TableHead className="text-right">Ações</TableHead>
            </TableRow></TableHeader>
            <TableBody>
              {lista.map((g) => {
                const ativo = g.status === 'ativo', eu = g.user_id === user?.id;
                return (
                  <TableRow key={g.user_id ?? g.invite_id}>
                    <TableCell className="font-medium">{g.name}{eu && <span className="font-normal text-muted-foreground"> (você)</span>}</TableCell>
                    <TableCell className="break-all">{g.email}</TableCell>
                    <TableCell>
                      <Badge variant={ativo ? 'ok' : 'warn'}>{ativo ? 'Ativo' : 'Convite pendente'}</Badge>
                      {conviteVencido(g) && <div className="mt-1 text-xs text-muted-foreground">O link venceu. Reenvie o convite.</div>}
                      {g.last_error && <div className="mt-1 max-w-64 text-xs text-destructive">Último envio falhou: {g.last_error}</div>}
                    </TableCell>
                    <TableCell className="whitespace-nowrap">{quando(g.sent_at)}</TableCell>
                    <TableCell>
                      <div className="flex justify-end gap-2">
                        {!ativo && (
                          <Button variant="outline" size="sm" disabled={!!reenviando} onClick={() => reenviar(g)}>
                            {reenviando === g.invite_id ? <Loader2 className="mr-1 h-4 w-4 animate-spin" /> : <RotateCcw className="mr-1 h-4 w-4" />}{reenviando === g.invite_id ? 'Enviando...' : 'Reenviar convite'}
                          </Button>
                        )}
                        {!eu && (
                          <Button variant="outline" size="sm" className="text-destructive hover:text-destructive" disabled={!!reenviando} onClick={() => setRemover(g)}>
                            <Trash2 className="mr-1 h-4 w-4" />{ativo ? 'Remover acesso' : 'Cancelar convite'}
                          </Button>
                        )}
                      </div>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        )}
      </CardContent></Card>

      {convidando && <ConvidarDialog onClose={() => setConvidando(false)} onSent={carregar} />}

      <AlertDialog open={!!remover} onOpenChange={(o) => !o && !removendo && setRemover(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{remover?.status === 'ativo' ? 'Remover acesso de gestor?' : 'Cancelar convite?'}</AlertDialogTitle>
            <AlertDialogDescription>
              {remover?.status === 'ativo'
                ? <><b>{remover.name}</b> ({remover.email}) deixa de acessar o painel do gestor na hora. Se a conta não estiver ligada a nenhuma cooperativa, ela também é excluída.</>
                : <>O link enviado para <b>{remover?.email}</b> deixa de funcionar. Você pode convidar de novo quando quiser.</>}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={removendo}>Voltar</AlertDialogCancel>
            <Button variant="destructive" disabled={removendo} onClick={confirmarRemocao}>
              {removendo && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}{remover?.status === 'ativo' ? 'Remover acesso' : 'Cancelar convite'}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
};

function ConvidarDialog({ onClose, onSent }: { onClose: () => void; onSent: () => unknown }) {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState('');
  const local = ['localhost', '127.0.0.1'].includes(window.location.hostname);

  const enviar = async (e: React.FormEvent) => {
    e.preventDefault();
    const n = name.trim(), m = email.trim().toLowerCase();
    if (n.length < 2) return setErro('Informe o nome completo.');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(m)) return setErro('Informe um e-mail válido.');
    setEnviando(true); setErro('');
    const { error } = await chamarGestor({ action: 'invite', name: n, email: m });
    setEnviando(false);
    if (error) { setErro(error); toast.error(error); return; }
    toast.success(`Convite enviado para ${m}.`);
    onSent(); onClose();
  };

  return (
    <Dialog open onOpenChange={(o) => !o && !enviando && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Convidar Gestor</DialogTitle>
          <DialogDescription>A pessoa recebe um e-mail com o link para criar a senha. Depois disso, passa a administrar toda a plataforma, como você.</DialogDescription>
        </DialogHeader>
        <form onSubmit={enviar} className="space-y-3" noValidate>
          <div><Label htmlFor="ge-nome">Nome completo *</Label><Input id="ge-nome" value={name} maxLength={120} disabled={enviando} onChange={(e) => setName(e.target.value)} /></div>
          <div><Label htmlFor="ge-email">E-mail *</Label><Input id="ge-email" type="email" value={email} maxLength={255} disabled={enviando} onChange={(e) => setEmail(e.target.value)} /></div>
          {local && <p className="rounded-lg border p-3 text-sm">Você está usando o sistema no seu computador ({window.location.host}). O link do convite só vai abrir aqui. Para convidar outra pessoa, use o endereço publicado na internet.</p>}
          {erro && <p role="alert" className="text-sm text-destructive">{erro}</p>}
          <DialogFooter className="gap-2">
            <Button type="button" variant="outline" disabled={enviando} onClick={onClose}>Cancelar</Button>
            <Button type="submit" disabled={enviando}>{enviando && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}{enviando ? 'Enviando...' : 'Enviar convite'}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export default GestorGestores;
