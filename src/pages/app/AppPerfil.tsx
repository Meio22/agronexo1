import { useState } from 'react';
import MemberAppLayout, { AppMoreLinks } from '@/components/app/MemberAppLayout';
import { useMemberAppAuth } from '@/contexts/MemberAppAuthContext';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { toast } from 'sonner';
import { LogOut } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useAppPath } from '@/hooks/useAppPath';
import InstallPWAButton from '@/components/app/InstallPWAButton';


const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL as string;
const SUPABASE_ANON_KEY = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string;

export default function AppPerfil() {
  const { member, token, signOut } = useMemberAppAuth();
  const appPath = useAppPath();
  const navigate = useNavigate();
  const [oldPwd, setOldPwd] = useState('');
  const [newPwd, setNewPwd] = useState('');
  const [confirmPwd, setConfirmPwd] = useState('');
  const [loading, setLoading] = useState(false);

  const change = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPwd !== confirmPwd) { toast.error('Senhas não coincidem'); return; }
    if (newPwd.length < 4) { toast.error('Senha muito curta'); return; }
    setLoading(true);
    try {
      const res = await fetch(`${SUPABASE_URL}/functions/v1/member-auth?action=change-password`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', apikey: SUPABASE_ANON_KEY, Authorization: `Bearer ${SUPABASE_ANON_KEY}` },
        body: JSON.stringify({ token, old_password: oldPwd, new_password: newPwd }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || 'Erro');
      toast.success('Senha alterada');
      setOldPwd(''); setNewPwd(''); setConfirmPwd('');
    } catch (e: any) { toast.error(e.message); }
    setLoading(false);
  };

  return (
    <MemberAppLayout title="Perfil">
      <Card className="mb-4">
        <CardContent className="p-4">
          <div className="text-sm"><span className="text-muted-foreground">Nome:</span> <span className="font-medium">{member?.name}</span></div>
          <div className="text-sm mt-1"><span className="text-muted-foreground">CPF:</span> <span className="font-medium">{member?.cpf}</span></div>
        </CardContent>
      </Card>

      <div className="text-sm font-semibold mb-2 text-muted-foreground">Acessos rápidos</div>
      <div className="mb-4"><AppMoreLinks /></div>

      <Card>
        <CardHeader><CardTitle className="text-base">Trocar senha</CardTitle></CardHeader>
        <CardContent>
          <form onSubmit={change} className="space-y-3">
            <div>
              <Label>Senha atual</Label>
              <Input type="password" value={oldPwd} onChange={(e) => setOldPwd(e.target.value)} required />
            </div>
            <div>
              <Label>Nova senha</Label>
              <Input type="password" value={newPwd} onChange={(e) => setNewPwd(e.target.value)} required />
            </div>
            <div>
              <Label>Confirmar nova senha</Label>
              <Input type="password" value={confirmPwd} onChange={(e) => setConfirmPwd(e.target.value)} required />
            </div>
            <Button type="submit" className="w-full" disabled={loading}>{loading ? 'Salvando...' : 'Atualizar senha'}</Button>
          </form>
        </CardContent>
      </Card>

      <div className="mt-4">
        <InstallPWAButton variant="button" />
      </div>

      <Button variant="outline" className="w-full mt-3" onClick={() => { signOut(); navigate(appPath('/login')); }}>
        <LogOut className="h-4 w-4 mr-2" />Sair
      </Button>

    </MemberAppLayout>
  );
}
