import { useEffect, useState } from 'react';
import { Loader2, Mail, RotateCcw } from 'lucide-react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { INVITE_LABEL, InviteState, MasterInvite, inviteState, sendMasterInvite } from '@/lib/masterInvite';

const VARIANT: Record<InviteState, 'default' | 'secondary' | 'warn' | 'outline'> = { ativo: 'default', enviado: 'secondary', expirado: 'warn', pendente: 'outline' };

interface Props { org: { id: string; name: string; is_active: boolean | null }; invite?: MasterInvite; hasOwner: boolean; onSent: () => unknown }

/** Status do usuário master da cooperativa, com o botão de convidar ou reenviar. */
export function MasterInviteCell({ org, invite, hasOwner, onSent }: Props) {
  const [open, setOpen] = useState(false);
  const state = inviteState(hasOwner, invite);
  const resend = state === 'enviado' || state === 'expirado';
  return (
    <div className="space-y-1.5">
      <Badge variant={VARIANT[state]}>{INVITE_LABEL[state]}</Badge>
      {state !== 'ativo' && (
        <>
          {invite && invite.status !== 'aceito' && <div className="text-xs text-muted-foreground break-all">{invite.email}</div>}
          {invite?.last_error && <div className="max-w-64 text-xs text-destructive">Último envio falhou: {invite.last_error}</div>}
          <Button variant="outline" size="sm" disabled={!org.is_active} title={org.is_active ? undefined : 'Ative a cooperativa para convidar'} onClick={() => setOpen(true)}>
            {resend ? <RotateCcw className="mr-1 h-4 w-4" /> : <Mail className="mr-1 h-4 w-4" />}{resend ? 'Reenviar convite' : 'Convidar usuário master'}
          </Button>
          <MasterInviteDialog open={open} onOpenChange={setOpen} org={org} invite={invite} resend={resend} onSent={onSent} />
        </>
      )}
    </div>
  );
}

function MasterInviteDialog({ open, onOpenChange, org, invite, resend, onSent }: { open: boolean; onOpenChange: (o: boolean) => void; org: Props['org']; invite?: MasterInvite; resend: boolean; onSent: () => unknown }) {
  const [form, setForm] = useState({ name: '', email: '' });
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const isLocal = ['localhost', '127.0.0.1'].includes(window.location.hostname);

  useEffect(() => {
    if (!open) return;
    const prev = invite && invite.status !== 'aceito' ? invite : null;
    setForm({ name: prev?.name || '', email: prev?.email || '' });
    setError('');
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const name = form.name.trim(), email = form.email.trim().toLowerCase();
    if (name.length < 2) return setError('Informe o nome completo.');
    if (!/^\S+@\S+\.\S+$/.test(email)) return setError('Informe um e-mail válido.');
    setSending(true); setError('');
    const r = await sendMasterInvite({ organizationId: org.id, name, email });
    setSending(false);
    onSent();
    if (r.error) { setError(r.error); toast.error(r.error); return; }
    toast.success(`Convite enviado para ${email}.`);
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={(o) => !sending && onOpenChange(o)}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{resend ? 'Reenviar convite' : 'Convidar usuário master'}</DialogTitle>
          <DialogDescription>
            {resend ? 'Um novo link será enviado e o anterior deixa de valer. Você pode corrigir o e-mail, se precisar.' : 'A pessoa recebe um e-mail com o link para criar a senha e passa a administrar a cooperativa.'}
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-3" noValidate>
          <div><Label htmlFor="inv-org">Cooperativa</Label><Input id="inv-org" value={org.name} readOnly disabled /></div>
          <div><Label htmlFor="inv-name">Nome completo *</Label><Input id="inv-name" value={form.name} maxLength={120} disabled={sending} onChange={(e) => setForm({ ...form, name: e.target.value })} /></div>
          <div><Label htmlFor="inv-email">E-mail *</Label><Input id="inv-email" type="email" value={form.email} maxLength={255} disabled={sending} onChange={(e) => setForm({ ...form, email: e.target.value })} /></div>
          {isLocal && <p className="rounded-lg border p-3 text-sm">Você está usando o sistema no seu computador ({window.location.host}). O link do convite só vai abrir aqui, não no computador de quem recebe.</p>}
          {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
          <DialogFooter className="gap-2">
            <Button type="button" variant="outline" disabled={sending} onClick={() => onOpenChange(false)}>Cancelar</Button>
            <Button type="submit" disabled={sending}>{sending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}{sending ? 'Enviando...' : resend ? 'Reenviar convite' : 'Enviar convite'}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
