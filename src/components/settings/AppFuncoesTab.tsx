import { useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Bell, Home, User } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Switch } from '@/components/ui/switch';
import { useOrganization } from '@/contexts/OrganizationContext';
import { useToast } from '@/hooks/use-toast';
import { supabase } from '@/integrations/supabase/client';
import { FUNCOES_APP, funcaoLigada } from '@/lib/appFuncoes';

export default function AppFuncoesTab() {
  const { currentOrganization: o, isOrgAdmin } = useOrganization();
  const { toast } = useToast(), qc = useQueryClient(), pode = isOrgAdmin();
  const [f, setF] = useState<Record<string, boolean>>({});
  const [salvando, setSalvando] = useState(false);
  const { data, isError, isPending } = useQuery({
    queryKey: ['app-funcoes', o?.id], enabled: !!o,
    queryFn: async () => {
      const { data, error } = await supabase.from('organizations').select('app_features').eq('id', o!.id).single();
      if (error) throw error;
      return (data.app_features ?? {}) as Record<string, boolean>;
    },
  });
  useEffect(() => { if (data) setF(data); }, [data]);
  if (!o) return null;
  if (isError) return <p role="alert" className="text-destructive">Não foi possível carregar as funções do app. Atualize a página.</p>;
  const mudou = !!data && FUNCOES_APP.some((x) => funcaoLigada(f, x.id) !== funcaoLigada(data, x.id));
  const ligadas = FUNCOES_APP.filter((x) => funcaoLigada(f, x.id));
  const salvar = async () => {
    setSalvando(true);
    const { data: ok, error } = await supabase.from('organizations').update({ app_features: f }).eq('id', o.id).select('id');
    setSalvando(false);
    if (error || !ok.length) { toast({ title: 'Não foi possível salvar', description: 'Tente de novo.', variant: 'destructive' }); return; }
    qc.setQueryData(['app-funcoes', o.id], f);
    toast({ title: 'Funções do app salvas', description: 'Cada cooperado vê a mudança ao abrir o app de novo.' });
  };
  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
      <Card>
        <CardHeader><CardTitle>Funções do app</CardTitle><CardDescription>Escolha o que os cooperados veem. Esconder uma função não apaga nada: ao ligar de novo, os dados continuam lá.</CardDescription></CardHeader>
        <CardContent className="space-y-4">
          <ul className="divide-y">
            {FUNCOES_APP.map((x) => (
              <li key={x.id} className="flex items-center justify-between gap-3 py-3"><label htmlFor={`f-${x.id}`}>{x.nome}</label><Switch id={`f-${x.id}`} checked={funcaoLigada(f, x.id)} disabled={!pode || isPending} onCheckedChange={(v) => setF({ ...f, [x.id]: v })} /></li>
            ))}
          </ul>
          {pode ? <Button disabled={!mudou || salvando} onClick={() => void salvar()}>{salvando ? 'Salvando...' : 'Salvar funções'}</Button> : <p className="text-sm text-muted-foreground">Só administradores mudam as funções do app.</p>}
        </CardContent>
      </Card>
      <section aria-label="Prévia do app" className="mx-auto w-full max-w-[320px] self-start overflow-hidden rounded-3xl border-4 border-foreground/80 bg-background">
        <div className="flex items-center justify-between bg-primary px-4 py-3 text-primary-foreground"><b className="truncate text-sm">{o.name}</b><Bell className="h-4 w-4" /></div>
        <ul className="grid min-h-[260px] grid-cols-2 content-start gap-2 p-3">{ligadas.map((x) => <li key={x.id} className="rounded-lg border bg-card p-3 text-xs font-medium">{x.nome}</li>)}</ul>
        <div className="flex justify-around border-t py-2 text-[11px] text-muted-foreground">
          <span className="flex flex-col items-center gap-1"><Home className="h-4 w-4" />Início</span>
          {ligadas.filter((x) => ['producoes', 'contratos', 'planejamento'].includes(x.id)).map((x) => <span key={x.id} className="self-end">{x.nome}</span>)}
          <span className="flex flex-col items-center gap-1"><User className="h-4 w-4" />Perfil</span>
        </div>
      </section>
    </div>
  );
}
