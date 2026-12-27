import { useEffect, useState } from 'react';
import MemberAppLayout, { AppMoreLinks } from '@/components/app/MemberAppLayout';
import { useMemberAppApi } from '@/hooks/useMemberAppApi';
import { Card, CardContent } from '@/components/ui/card';
import { Sprout, FileText, CalendarRange, PiggyBank } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useAppOrg } from '@/contexts/AppOrgContext';
import { funcaoLigada } from '@/lib/appFuncoes';
import { useAppPath } from '@/hooks/useAppPath';
import PushEnableBanner from '@/components/app/PushEnableBanner';
import InstallPWAButton from '@/components/app/InstallPWAButton';


export default function AppHome() {
  const { call } = useMemberAppApi();
  const appPath = useAppPath();
  const { org } = useAppOrg();
  const ligada = (id: string) => funcaoLigada(org?.app_features, id);
  const [stats, setStats] = useState({ productions: 0, pending: 0, contracts: 0 });

  useEffect(() => {
    (async () => {
      try {
        const [p, c] = await Promise.all([call('productions'), call('contracts')]);
        const all = p.productions || [];
        setStats({
          productions: all.length,
          pending: all.filter((x: any) => x.status === 'available').length,
          contracts: (c.contracts || []).length,
        });
      } catch {}
    })();
  }, [call]);

  return (
    <MemberAppLayout>
      <div className="mb-3"><InstallPWAButton variant="banner" /></div>
      <div className="mb-4"><PushEnableBanner /></div>

      <div className="grid grid-cols-2 gap-3 mb-5">
        {ligada('producoes') && <Link to={appPath('/producoes')}><Card className="hover:shadow-md transition-shadow">
          <CardContent className="p-4">
            <Sprout className="h-6 w-6 text-primary mb-2" />
            <div className="text-2xl font-bold">{stats.productions}</div>
            <div className="text-xs text-muted-foreground">Produções totais</div>
          </CardContent>
        </Card></Link>}
        {ligada('producoes') && <Link to={appPath('/producoes')}><Card className="hover:shadow-md transition-shadow">
          <CardContent className="p-4">
            <Sprout className="h-6 w-6 text-amber-600 mb-2" />
            <div className="text-2xl font-bold">{stats.pending}</div>
            <div className="text-xs text-muted-foreground">Disponíveis</div>
          </CardContent>
        </Card></Link>}
        {ligada('contratos') && <Link to={appPath('/contratos')}><Card className="hover:shadow-md transition-shadow">
          <CardContent className="p-4">
            <FileText className="h-6 w-6 text-primary mb-2" />
            <div className="text-2xl font-bold">{stats.contracts}</div>
            <div className="text-xs text-muted-foreground">Contratos ativos</div>
          </CardContent>
        </Card></Link>}
        {ligada('planejamento') && <Link to={appPath('/planejamento')}><Card className="hover:shadow-md transition-shadow">
          <CardContent className="p-4">
            <CalendarRange className="h-6 w-6 text-primary mb-2" />
            <div className="text-sm font-semibold">Planejamento</div>
            <div className="text-xs text-muted-foreground">do ano</div>
          </CardContent>
        </Card></Link>}
        {ligada('fluxo-caixa') && <Link to={appPath('/fluxo-caixa')} className="col-span-2"><Card className="hover:shadow-md transition-shadow">
          <CardContent className="p-4">
            <PiggyBank className="h-6 w-6 text-primary mb-2" />
            <div className="text-sm font-semibold">Meu Fluxo de Caixa</div>
            <div className="text-xs text-muted-foreground">Entradas, saídas e lucro do período</div>
          </CardContent>
        </Card></Link>}

      </div>

      <div className="text-sm font-semibold mb-2 mt-4 text-muted-foreground">Mais</div>
      <AppMoreLinks />
    </MemberAppLayout>
  );
}
