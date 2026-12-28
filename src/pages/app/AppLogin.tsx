import InstallPWAButton from '@/components/app/InstallPWAButton';
import { useState } from 'react';
import { useNavigate, Navigate } from 'react-router-dom';
import MobileAuthShell from '@/components/app/MobileAuthShell';
import PasswordInput from '@/components/app/PasswordInput';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { useMemberAppAuth } from '@/contexts/MemberAppAuthContext';
import { useAppOrg } from '@/contexts/AppOrgContext';
import { useAppPath } from '@/hooks/useAppPath';
import { IdCard } from 'lucide-react';
import { toast } from 'sonner';
import AppVersionBadge from '@/components/AppVersionBadge';

function formatCpf(v: string) {
  const d = v.replace(/\D/g, '').slice(0, 11);
  return d.replace(/(\d{3})(\d)/, '$1.$2').replace(/(\d{3})(\d)/, '$1.$2').replace(/(\d{3})(\d{1,2})$/, '$1-$2');
}

export default function AppLogin() {
  const { signIn, member } = useMemberAppAuth();
  const { org } = useAppOrg();
  const appPath = useAppPath();
  const navigate = useNavigate();
  const [cpf, setCpf] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);

  if (member) return <Navigate to={appPath('')} replace />;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    const { error } = await signIn(cpf.replace(/\D/g, ''), password);
    setLoading(false);
    if (error) {
      toast.error(error);
      return;
    }
    navigate(appPath(''));
  };

  const displayName = org?.app_display_name || org?.name || 'App do Cooperado';
  const welcome = org?.app_welcome_message;

  return (
    <MobileAuthShell
      orgName={displayName}
      appLabel="App do Cooperado"
      logoUrl={org?.logo_url}
      highlights={['Registre sua produção', 'Acompanhe entregas e pagamentos', 'Receba avisos da cooperativa']}
      footer={<>
        <p className="text-xs text-center text-muted-foreground">Esqueceu a senha? Fale com a sua cooperativa.</p>
        <InstallPWAButton variant="banner" />
        <div className="text-center"><AppVersionBadge /></div>
      </>}
    >
      <div className="text-center">
        <h1 className="text-2xl font-bold">Entrar</h1>
        <p className="text-sm text-muted-foreground">{welcome || 'Acesse com seu CPF e senha'}</p>
      </div>
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="space-y-1.5">
          <Label htmlFor="cpf">CPF</Label>
          <div className="relative">
            <IdCard className="absolute left-3.5 top-1/2 -translate-y-1/2 h-5 w-5 text-muted-foreground" />
            <Input id="cpf" inputMode="numeric" autoComplete="username" className="h-[3.25rem] pl-11 text-base" value={cpf} onChange={(e) => setCpf(formatCpf(e.target.value))} placeholder="000.000.000-00" required />
          </div>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="pwd">Senha</Label>
          <PasswordInput id="pwd" value={password} onChange={setPassword} />
        </div>
        <Button type="submit" size="lg" className="w-full h-[3.25rem] text-base font-bold" disabled={loading}>
          {loading ? 'Entrando...' : 'Entrar'}
        </Button>
      </form>
    </MobileAuthShell>
  );
}
