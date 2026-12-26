import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Smartphone, Key } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';

interface Props {
  memberId: string;
  hasPassword: boolean;
  lastLoginAt?: string | null;
  passwordSetAt?: string | null;
  onChanged?: () => void;
}

export default function MemberAppAccessSection({ memberId, hasPassword, lastLoginAt, passwordSetAt, onChanged }: Props) {
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSet = async () => {
    if (password.length < 4) { toast.error('Senha deve ter no mínimo 4 caracteres'); return; }
    setLoading(true);
    try {
      const { data: sess } = await supabase.auth.getSession();
      const accessToken = sess.session?.access_token;
      const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL as string;
      const SUPABASE_ANON_KEY = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string;
      const res = await fetch(`${SUPABASE_URL}/functions/v1/member-auth?action=set-password`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          apikey: SUPABASE_ANON_KEY,
          Authorization: `Bearer ${accessToken || SUPABASE_ANON_KEY}`,
        },
        body: JSON.stringify({ member_id: memberId, password }),
      }).catch((err) => {
        console.error('[MemberAppAccess] network error', err);
        throw new Error('Falha de rede. Verifique sua conexão e tente novamente.');
      });
      console.log('[MemberAppAccess] status', res.status);
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.error || `Erro ao salvar (HTTP ${res.status})`);
      toast.success('Senha do app definida');
      setPassword('');
      onChanged?.();
    } catch (e: any) {
      toast.error(e.message || 'Erro ao salvar');
    }
    setLoading(false);
  };


  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Smartphone className="h-5 w-5" />
          <span>App do Cooperado</span>
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid grid-cols-2 gap-4 text-sm">
          <div>
            <div className="text-muted-foreground">Status</div>
            <div className="font-medium">{hasPassword ? 'Senha definida' : 'Sem acesso'}</div>
          </div>
          <div>
            <div className="text-muted-foreground">Último login</div>
            <div className="font-medium">{lastLoginAt ? new Date(lastLoginAt).toLocaleString('pt-BR') : '—'}</div>
          </div>
          {passwordSetAt && (
            <div className="col-span-2">
              <div className="text-muted-foreground">Senha definida em</div>
              <div className="font-medium">{new Date(passwordSetAt).toLocaleString('pt-BR')}</div>
            </div>
          )}
        </div>

        <div className="border-t pt-4">
          <Label className="flex items-center gap-1"><Key className="h-3.5 w-3.5" /> {hasPassword ? 'Redefinir senha' : 'Definir senha de acesso'}</Label>
          <div className="flex gap-2 mt-1">
            <Input type="text" placeholder="Nova senha" value={password} onChange={(e) => setPassword(e.target.value)} />
            <Button onClick={handleSet} disabled={loading || !password}>Salvar</Button>
          </div>
          <p className="text-xs text-muted-foreground mt-2">
            O cooperado entrará em <code>/app</code> usando o CPF e esta senha.
          </p>
        </div>
      </CardContent>
    </Card>
  );
}
