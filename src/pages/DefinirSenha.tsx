import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Loader2 } from 'lucide-react';
import { BrandLogo } from '@/components/BrandLogo';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useAuth } from '@/contexts/AuthContext';
import { supabase } from '@/integrations/supabase/client';

interface Invite { gestor: boolean; organization_name?: string; name: string; email: string; status: string }

/** Primeiro acesso do usuário master ou do gestor: chega pelo link do convite, cria a senha e entra. */
const DefinirSenha = () => {
  const { user, loading: authLoading } = useAuth();
  // Link vencido ou já usado volta com o erro no endereço
  const [linkError] = useState(() => /[#&?]error(_code)?=/.test(window.location.hash + window.location.search));
  const [invite, setInvite] = useState<Invite | null | undefined>(undefined);
  const [loadFailed, setLoadFailed] = useState(false);
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const load = async () => {
    setLoadFailed(false);
    const [master, gestor] = await Promise.all([supabase.rpc('my_master_invite' as any), supabase.rpc('my_gestor_invite' as any)]);
    if (master.error || gestor.error) return setLoadFailed(true);
    const l: Invite[] = [...((gestor.data as any[]) || []).map((i) => ({ ...i, gestor: true })), ...((master.data as any[]) || []).map((i) => ({ ...i, gestor: false }))];
    setInvite(l.find((i) => i.status === 'enviado') ?? l[0] ?? null);
  };
  useEffect(() => { if (user && !linkError) load(); }, [user?.id, linkError]); // eslint-disable-line react-hooks/exhaustive-deps

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (password.length < 8) return setError('A senha precisa ter pelo menos 8 caracteres.');
    if (password !== confirm) return setError('As senhas não são iguais.');
    setSaving(true); setError('');
    // O vínculo com a cooperativa (ou o papel de gestor) é gravado no banco junto com a senha
    const { error } = await supabase.auth.updateUser({ password, data: { must_change_password: false } });
    if (error) {
      setSaving(false);
      const code = (error as any).code;
      setError(code === 'weak_password' ? 'Senha fraca. Misture letras, números e símbolos.'
        : code === 'same_password' ? 'Escolha uma senha diferente da atual.'
        : 'Não foi possível salvar a senha. Tente de novo; se continuar, peça um novo convite.');
      return;
    }
    // Recarrega para abrir já com o acesso novo
    window.location.replace(invite?.gestor ? '/gestor' : '/');
  };

  let body: JSX.Element;
  if (linkError || (!authLoading && !user)) body = (
    <Message title="Este link não vale mais" text="Ele pode ter vencido ou já ter sido usado. Peça ao gestor do sistema para reenviar o convite. Se você já criou sua senha, é só entrar." />
  );
  else if (loadFailed) body = (
    <div className="space-y-4 text-center"><p>Não foi possível carregar seu convite. Confira sua internet.</p><Button onClick={load}>Tentar de novo</Button></div>
  );
  else if (authLoading || invite === undefined) body = <p className="flex items-center justify-center gap-2 text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" />Conferindo seu convite...</p>;
  else if (!invite) body = <Message title="Nenhum convite encontrado" text="Esta conta não tem convite em aberto. Peça ao gestor do sistema para enviar um novo." />;
  else if (invite.status !== 'enviado') body = <Message title="Seu acesso já está pronto" text={invite.gestor ? 'Você já criou sua senha de gestor.' : `Você já criou a senha da ${invite.organization_name}.`} to={invite.gestor ? '/gestor/login' : '/auth'} />;
  else body = (
    <form onSubmit={submit} className="space-y-4" noValidate>
      <div>
        <h1 className="text-2xl font-bold">Crie sua senha</h1>
        <p className="mt-1 text-sm text-muted-foreground">Olá, {invite.name}. {invite.gestor ? <>Você vai ser <b className="text-foreground">Gestor do Sistema</b> no Agronexo.</> : <>Você vai administrar <b className="text-foreground">{invite.organization_name}</b>.</>}</p>
      </div>
      <div><Label htmlFor="email">E-mail de acesso</Label><Input id="email" type="email" autoComplete="username" value={invite.email} readOnly disabled /></div>
      <div><Label htmlFor="password">Nova senha (mínimo 8 caracteres)</Label><Input id="password" type="password" autoComplete="new-password" maxLength={72} value={password} disabled={saving} onChange={(e) => setPassword(e.target.value)} /></div>
      <div><Label htmlFor="confirm">Repita a senha</Label><Input id="confirm" type="password" autoComplete="new-password" maxLength={72} value={confirm} disabled={saving} onChange={(e) => setConfirm(e.target.value)} /></div>
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      <Button type="submit" className="w-full" disabled={saving}>{saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}{saving ? 'Salvando...' : 'Criar senha e entrar'}</Button>
    </form>
  );

  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-6 bg-background px-4 py-10">
      <BrandLogo className="w-52" />
      <Card className="w-full max-w-md"><CardContent className="pt-6">{body}</CardContent></Card>
    </div>
  );
};

const Message = ({ title, text, to = '/auth' }: { title: string; text: string; to?: string }) => (
  <div className="space-y-4 text-center">
    <h1 className="text-xl font-bold">{title}</h1>
    <p className="text-sm text-muted-foreground">{text}</p>
    <Button asChild variant="outline"><Link to={to}>Ir para o login</Link></Button>
  </div>
);

export default DefinirSenha;
