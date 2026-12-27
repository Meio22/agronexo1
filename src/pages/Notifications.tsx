import { useState } from 'react';
import { Link } from 'react-router-dom';
import { AvisoForm } from '@/components/avisos/AvisoForm';
import { AvisosEnviados } from '@/components/avisos/AvisosEnviados';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { KpiCard } from '@/components/ui/KpiCard';
import { StatusPill } from '@/components/ui/StatusPill';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useAlertas, useAvisosEnviados, useDestinatarios } from '@/hooks/useAvisos';
import { useOrganizationId } from '@/hooks/useOrganizationId';
import { usePageAccess } from '@/hooks/usePageAccess';
import { useUserProfile } from '@/hooks/useUserProfile';
import { urgentes } from '@/lib/alertas';
import { taxaLeitura, type RascunhoAviso } from '@/lib/avisos';

export default function Notifications() {
  const org = useOrganizationId();
  const { profile } = useUserProfile();
  const { canAccess } = usePageAccess(profile);
  const { alertas, isError, isSuccess, refetch } = useAlertas(org, canAccess);
  const { data: avisos, isError: semAvisos, refetch: relerAvisos } = useAvisosEnviados(org);
  const { data: semApp } = useDestinatarios(org, { tipo: 'no_app', valor: '' });
  const [aba, setAba] = useState('alertas');
  // A chave recomeça o formulário quando chega um aviso já escrito
  const [rascunho, setRascunho] = useState<{ chave: number; dados: Partial<RascunhoAviso> }>({ chave: 0, dados: {} });
  const [enviarAgora, setEnviarAgora] = useState<string | null>(null);
  const escrever = (dados: Partial<RascunhoAviso>) => { setRascunho((r) => ({ chave: r.chave + 1, dados })); setAba('novo'); };

  const desde = Date.now() - 30 * 86400000, recentes = (avisos ?? []).filter((a) => Date.parse(a.criado) >= desde), taxa = taxaLeitura(recentes), graves = urgentes(alertas);
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div><h1 className="text-3xl font-bold tracking-tight">Notificações e avisos</h1><p className="text-muted-foreground">O que precisa de atenção na cooperativa e os avisos enviados aos cooperados.</p></div>
        <Button onClick={() => escrever({})}>Novo aviso</Button>
      </div>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <KpiCard label="Alertas abertos" value={isSuccess ? alertas.length : '–'} detail={graves === 1 ? '1 urgente' : `${graves} urgentes`} />
        <KpiCard label="Avisos em 30 dias" value={avisos ? recentes.length : '–'} detail="enviados aos cooperados" />
        <KpiCard label="Leitura em 30 dias" value={taxa === null ? '–' : `${taxa}%`} detail="de quem recebeu pelo app" />
        <KpiCard label="Sem o app" value={semApp?.length ?? '–'} detail="só recebem por WhatsApp" />
      </div>
      {org && (
        <Tabs value={aba} onValueChange={setAba}>
          <TabsList><TabsTrigger value="alertas">Alertas{alertas.length > 0 && ` (${alertas.length})`}</TabsTrigger><TabsTrigger value="enviados">Avisos enviados</TabsTrigger><TabsTrigger value="novo">Novo aviso</TabsTrigger></TabsList>
          <TabsContent value="alertas">
            <Card>
              <CardHeader><CardTitle>Alertas</CardTitle><CardDescription>Calculados agora a partir de documentos, cooperados, vendas, compras, cotas e radar. Somem sozinhos quando o assunto é resolvido.</CardDescription></CardHeader>
              <CardContent>
                {isError ? <div className="flex flex-wrap items-center gap-3 text-sm"><p>Não foi possível carregar os alertas.</p><Button size="sm" variant="outline" onClick={() => void refetch()}>Tentar de novo</Button></div>
                  : !isSuccess ? <p className="text-sm text-muted-foreground">Carregando...</p>
                  : alertas.length === 0 ? <p className="py-8 text-center text-sm text-muted-foreground">Nenhum alerta agora.</p> : (
                    <ul className="divide-y">
                      {alertas.map((a) => (
                        <li key={a.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 py-3">
                          <div className="sm:w-32"><StatusPill tone={a.tone}>{a.etiqueta}</StatusPill></div>
                          <div className="min-w-[14rem] flex-1"><p className="font-medium">{a.titulo}</p><p className="text-sm text-muted-foreground">{a.detalhe}</p></div>
                          <div className="flex gap-2">
                            {a.avisar && <Button size="sm" variant="outline" onClick={() => escrever(a.avisar!)}>Avisar<span className="sr-only">: {a.titulo}</span></Button>}
                            {a.ir && <Button asChild size="sm" variant={a.tone === 'bad' ? 'default' : 'outline'}><Link to={a.ir.para}>{a.ir.texto}<span className="sr-only">: {a.titulo}</span></Link></Button>}
                          </div>
                        </li>
                      ))}
                    </ul>
                  )}
              </CardContent>
            </Card>
          </TabsContent>
          <TabsContent value="enviados">
            {semAvisos ? <div className="flex flex-wrap items-center gap-3 text-sm"><p>Não foi possível carregar os avisos.</p><Button size="sm" variant="outline" onClick={() => void relerAvisos()}>Tentar de novo</Button></div>
              : !avisos ? <p className="text-sm text-muted-foreground">Carregando...</p> : <AvisosEnviados org={org} avisos={avisos} enviarAgora={enviarAgora} />}
          </TabsContent>
          <TabsContent value="novo"><AvisoForm key={rascunho.chave} org={org} inicial={rascunho.dados} aoEnviar={(id, whatsapp) => { setEnviarAgora(whatsapp ? id : null); setRascunho((r) => ({ chave: r.chave + 1, dados: {} })); setAba('enviados'); }} /></TabsContent>
        </Tabs>
      )}
    </div>
  );
}
