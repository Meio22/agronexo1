import InstallPWAButton from '@/components/app/InstallPWAButton';
import React, { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Button } from '@/components/ui/button';
import { situacao2fa } from '@/lib/doisFatores';
import { supabase } from '@/integrations/supabase/client';
import { useAppOrg } from '@/contexts/AppOrgContext';
import { toast } from 'sonner';
import AppVersionBadge from '@/components/AppVersionBadge';
import MobileAuthShell from '@/components/app/MobileAuthShell';
import PasswordInput from '@/components/app/PasswordInput';
import { Mail } from 'lucide-react';

export default function ClientLogin() {
  const { orgSlug } = useParams<{ orgSlug: string }>();
  const { org } = useAppOrg();
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);

  // Já conectado como cliente: vai direto para o painel
  useEffect(() => {
    (async () => {
      const { data: auth } = await supabase.auth.getUser();
      if (!auth?.user) return;
      const { data: link } = await supabase
        .from('external_users').select('contract_id')
        .eq('user_id', auth.user.id).eq('is_active', true).maybeSingle();
      if (link) navigate(`/${orgSlug}/cliente`, { replace: true });
    })();
  }, [orgSlug]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      const { data, error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
      if (error) throw error;
      // Falta o código por e-mail: a tela de verificação assume daqui
      if (!(await situacao2fa()).liberado) return;

      const { data: link } = await supabase
        .from('external_users')
        .select('contract_id')
        .eq('user_id', data.user.id)
        .eq('is_active', true)
        .maybeSingle();

      if (!link) {
        await supabase.auth.signOut();
        toast.error('Esta conta não possui acesso de cliente a nenhum contrato ativo.');
        return;
      }

      navigate(`/${orgSlug}/cliente`, { replace: true });
    } catch (err: any) {
      toast.error(err?.message === 'Invalid login credentials' ? 'E-mail ou senha inválidos.' : 'Não foi possível entrar.');
    } finally {
      setLoading(false);
    }
  };

  const orgName = org?.app_display_name || org?.name || 'Portal do Cliente';

  return (
    <MobileAuthShell
      orgName={orgName}
      appLabel="App do Cliente"
      logoUrl={org?.logo_url}
      highlights={['Acompanhe o saldo do seu contrato', 'Solicite entregas em poucos passos', 'Veja a situação de cada pedido']}
      footer={<>
        <p className="text-xs text-center text-muted-foreground">Sem acesso ou esqueceu a senha? Fale com a sua cooperativa.</p>
        <InstallPWAButton variant="banner" />
        <div className="text-center"><AppVersionBadge /></div>
      </>}
    >
      <div className="text-center">
        <h1 className="text-2xl font-bold">Entrar</h1>
        <p className="text-sm text-muted-foreground">Use o e-mail e a senha recebidos da cooperativa</p>
      </div>
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="space-y-1.5">
          <Label htmlFor="email">E-mail</Label>
          <div className="relative">
            <Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 h-5 w-5 text-muted-foreground" />
            <Input id="email" type="email" inputMode="email" className="h-[3.25rem] pl-11 text-base" value={email} onChange={(e) => setEmail(e.target.value)} required autoComplete="email" placeholder="seu@email.com" />
          </div>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="password">Senha</Label>
          <PasswordInput id="password" value={password} onChange={setPassword} />
        </div>
        <Button type="submit" size="lg" className="w-full h-[3.25rem] text-base font-bold" disabled={loading}>
          {loading ? 'Entrando...' : 'Entrar'}
        </Button>
      </form>
    </MobileAuthShell>
  );
}
