import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { KpiCard } from '@/components/ui/KpiCard';
import { Label } from '@/components/ui/label';
import { StatusPill } from '@/components/ui/StatusPill';
import { Switch } from '@/components/ui/switch';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { useOrganization } from '@/contexts/OrganizationContext';
import { useAutomacoes } from '@/hooks/useAutomacoes';
import { useToast } from '@/hooks/use-toast';
import { AUTOMACOES, proxima, situacaoExecucao, type PainelAutomacao } from '@/lib/automacoes';
import { cooperados } from '@/lib/avisos';

const pessoas = (n: number, equipe?: boolean) => (equipe ? `${n} ${n === 1 ? 'e-mail' : 'e-mails'}` : cooperados(n));

function Cartao({ a, p, pode, email, whatsapp, api }: { a: (typeof AUTOMACOES)[number]; p: PainelAutomacao; pode: boolean; email?: boolean; whatsapp?: boolean; api: ReturnType<typeof useAutomacoes> }) {
  const { toast } = useToast();
  const [ver, setVer] = useState(false);
  const [emails, setEmails] = useState(p.emails.join(', '));
  const [erro, setErro] = useState('');
  const lista = emails.split(/[\s,;]+/).filter(Boolean), semEmail = !!a.equipe && email === false;
  const alcanca = a.equipe ? p.emails.length : whatsapp ? p.total : p.app;
  const salvar = (m: Partial<PainelAutomacao>, titulo: string) => {
    setErro('');
    api.configurar.mutate({ ...p, emails: a.equipe ? lista : [], ...m }, { onSuccess: () => toast({ title: titulo }), onError: (e) => setErro((e as Error).message) });
  };
  const enviar = () => {
    if (!confirm(`Enviar "${p.titulo}" agora para ${pessoas(alcanca, a.equipe)}? Depois de enviado, não dá para cancelar.`)) return;
    setErro('');
    api.executar.mutate(p.key, {
      onSuccess: (r) => toast({ title: 'Enviado', description: `${pessoas(r.people, a.equipe)}${r.whatsapp ? `, ${r.whatsapp} na fila do WhatsApp` : ''}` }),
      onError: (e) => setErro((e as Error).message),
    });
  };
  const ocupado = api.configurar.isPending || api.executar.isPending;
  return (
    <li className="flex flex-col gap-3 rounded-lg border bg-card p-4 text-sm">
      <div className="flex items-start justify-between gap-3">
        <h3 className="text-base font-semibold">{a.nome}</h3>
        <Switch aria-label={a.nome} checked={p.enabled} disabled={!pode || ocupado || (semEmail && !p.enabled)} onCheckedChange={(v) => salvar({ enabled: v }, v ? 'Automação ligada' : 'Automação desligada')} />
      </div>
      <dl className="space-y-2">
        <div><dt className="text-xs text-muted-foreground">Quando</dt><dd>{a.quando}</dd></div>
        <div><dt className="text-xs text-muted-foreground">{a.equipe ? 'Para a equipe, por e-mail' : `Para, ${whatsapp ? 'pelo app e WhatsApp' : 'pelo app'}`}</dt>
          <dd>{!p.titulo || (!a.equipe && !p.total) ? a.vazio : a.equipe ? p.emails.join(', ') || 'Nenhum e-mail informado' : whatsapp || p.app === p.total ? cooperados(p.total) : `${cooperados(p.total)}, ${p.app} com acesso ao app`}</dd></div>
        <div><dt className="text-xs text-muted-foreground">Próxima verificação</dt><dd>{p.enabled ? proxima(p.key) : 'Desligada'}</dd></div>
      </dl>
      {a.equipe && pode && (
        <form noValidate className="space-y-2" onSubmit={(e) => { e.preventDefault(); salvar({}, 'E-mails salvos'); }}>
          <Label htmlFor={`em-${p.key}`}>E-mails da equipe</Label>
          <div className="flex gap-2"><Input id={`em-${p.key}`} value={emails} placeholder="nome@cooperativa.org, outro@..." onChange={(e) => setEmails(e.target.value)} /><Button type="submit" variant="outline" disabled={ocupado || lista.join() === p.emails.join()}>Salvar</Button></div>
        </form>
      )}
      {p.key === 'radar' && (
        <div className="space-y-2"><Label htmlFor="fit">Encaixe mínimo</Label>
          <select id="fit" className="h-10 w-full rounded-md border border-input bg-background px-3" disabled={!pode || ocupado} value={p.min_fit} onChange={(e) => salvar({ min_fit: Number(e.target.value) }, 'Encaixe mínimo salvo')}>{[50, 70, 90].map((n) => <option key={n} value={n}>{n}%</option>)}</select></div>
      )}
      {semEmail && <p className="rounded-md bg-muted p-3">O envio de e-mail ainda não foi configurado. Até lá, use Ver mensagem para consultar o conteúdo aqui.</p>}
      {ver && <p className="whitespace-pre-line rounded-md bg-muted p-3"><b className="block">{p.titulo}</b>{p.texto}</p>}
      {erro && <p role="alert" className="rounded-md bg-red-100 p-3 text-red-800">{erro}</p>}
      <div className="mt-auto flex flex-wrap gap-2">
        <Button variant="outline" size="sm" disabled={!p.titulo} aria-expanded={ver} aria-label={`${ver ? 'Esconder' : 'Ver'} mensagem: ${a.nome}`} onClick={() => setVer(!ver)}>{ver ? 'Esconder mensagem' : 'Ver mensagem'}</Button>
        {pode && <Button variant="outline" size="sm" disabled={ocupado || !p.titulo || !alcanca || semEmail} aria-label={`Enviar agora: ${a.nome}`} onClick={enviar}>Enviar agora</Button>}
      </div>
    </li>
  );
}

export default function Automacoes() {
  const { currentOrganization, organizationRole } = useOrganization();
  const api = useAutomacoes(currentOrganization?.id);
  const pode = ['owner', 'admin', 'manager'].includes(organizationRole ?? '');
  const painel = api.painel.data ?? [], runs = api.execucoes.data ?? [], mes = Date.now() - 30 * 864e5;
  const recentes = runs.filter((r) => Date.parse(r.created_at) > mes), falhas = recentes.filter((r) => situacaoExecucao(r).tone === 'bad').length;
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Automações</h1>
        <p className="text-muted-foreground">Mensagens que saem sozinhas, com base nos dados do sistema. Você liga só as que quiser.</p>
      </div>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
        <KpiCard label="Ligadas" value={`${painel.filter((p) => p.enabled).length} de ${AUTOMACOES.length}`} />
        <KpiCard label="Envios em 30 dias" value={recentes.length} />
        <KpiCard label="Falhas em 30 dias" value={falhas} detail={falhas ? 'veja o histórico' : 'nenhuma'} />
      </div>
      {!pode && <p className="text-sm text-muted-foreground">Só gerentes e administradores ligam, desligam e enviam.</p>}
      {api.painel.isError ? <p role="alert" className="text-destructive">Não foi possível carregar as automações. <Button variant="link" className="h-auto p-0" onClick={() => void api.painel.refetch()}>Tentar de novo</Button></p>
        : api.painel.isPending ? <p className="text-muted-foreground">Carregando automações...</p> : (
          <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {AUTOMACOES.map((a) => { const p = painel.find((x) => x.key === a.id); return p && <Cartao key={`${a.id}-${p.emails.join()}`} a={a} p={p} pode={pode} email={api.situacao.data?.email} whatsapp={api.situacao.data?.whatsapp} api={api} />; })}
          </ul>
        )}
      <Card>
        <CardHeader><CardTitle>Histórico</CardTitle><CardDescription>Últimos 100 envios. Quem leu cada aviso aparece em Notificações, Avisos enviados.</CardDescription></CardHeader>
        <CardContent>
          {api.execucoes.isError ? <p role="alert" className="text-sm text-destructive">Não foi possível carregar o histórico.</p> : !runs.length ? <p className="text-sm text-muted-foreground">Nenhum envio ainda.</p> : (
            <Table>
              <TableHeader><TableRow><TableHead>Quando</TableHead><TableHead>Automação</TableHead><TableHead>Para</TableHead><TableHead>Resultado</TableHead></TableRow></TableHeader>
              <TableBody>
                {runs.map((r) => {
                  const s = situacaoExecucao(r), a = AUTOMACOES.find((x) => x.id === r.key);
                  return (
                    <TableRow key={r.id}>
                      <TableCell className="whitespace-nowrap tabular">{new Date(r.created_at).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })}</TableCell>
                      <TableCell>{a?.nome ?? r.key}<span className="block text-xs text-muted-foreground">{r.slot.startsWith('manual') ? 'Enviada por alguém da equipe' : 'Automática'}</span></TableCell>
                      <TableCell>{r.people > 0 ? pessoas(r.people, a?.equipe) : '–'}</TableCell>
                      <TableCell><StatusPill tone={s.tone}>{s.texto}</StatusPill></TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
