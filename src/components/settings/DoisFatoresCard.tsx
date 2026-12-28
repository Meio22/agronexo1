import { useState } from 'react';
import { ShieldCheck } from 'lucide-react';
import { toast } from 'sonner';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { useAuth } from '@/contexts/AuthContext';
import { supabase } from '@/integrations/supabase/client';

export const DoisFatoresCard = ({ ligado, onChange }: { ligado: boolean; onChange: () => Promise<void> }) => {
  const { situacao, reverificar2fa } = useAuth();
  const [salvando, setSalvando] = useState(false);
  const obrigatorio = !!situacao?.obrigatorio;

  const mudar = async (ativo: boolean) => {
    setSalvando(true);
    const { error } = await supabase.rpc('definir_2fa' as any, { _ativo: ativo } as any);
    if (error) toast.error('Não foi possível salvar. Tente de novo.');
    else {
      toast.success(ativo ? 'Código por e-mail ligado.' : 'Código por e-mail desligado.');
      await onChange();
      // Ao ligar, já pede o código nesta sessão
      await reverificar2fa();
    }
    setSalvando(false);
  };

  return (
    <Card>
      <CardHeader><CardTitle className="flex items-center space-x-2"><ShieldCheck className="h-5 w-5" /><span>Verificação em duas etapas</span></CardTitle></CardHeader>
      <CardContent className="flex items-center justify-between gap-4">
        <div>
          <Label htmlFor="dois-fatores">Pedir um código por e-mail ao entrar</Label>
          <p className="mt-1 text-sm text-muted-foreground">
            {obrigatorio ? 'Obrigatório para o seu perfil.' : 'Depois da senha, você digita um código de 6 números enviado ao seu e-mail. Ao ligar, o código já é pedido agora.'}
          </p>
        </div>
        <Switch id="dois-fatores" checked={ligado || obrigatorio} disabled={obrigatorio || salvando} onCheckedChange={mudar} />
      </CardContent>
    </Card>
  );
};
