import { Fragment, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { StatusPill } from '@/components/ui/StatusPill';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { ChevronDown, ChevronRight } from 'lucide-react';
import { repasse, useCotas, useRegras, type Cota } from '@/hooks/useRepasse';
import { useOrganizationId } from '@/hooks/useOrganizationId';
import { brl } from '@/lib/compras';
import { todaySaoPaulo } from '@/lib/contractInForce';
import { resumoCota, somar } from '@/lib/cota';
import { DefinirCotaDialog, ReceberCotaDialog } from './CotaDialogs';
import { FaixaCota, LegendaCota } from './FaixaCota';
import { Kpi } from './Kpi';
import { ParcelasCota } from './ParcelasCota';
import { useAcao } from './useAcao';

const semAcento = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
type Aberto = { tipo: 'receber' | 'mudar'; cota: Cota } | { tipo: 'criar'; membros: { id: string; name: string }[] } | null;

export function CotasPanel() {
  const org = useOrganizationId(), hoje = todaySaoPaulo();
  const { data, error, isLoading } = useCotas(org);
  const { data: regras } = useRegras(org);
  const { executar, erro, ocupado } = useAcao();
  const [ano, setAno] = useState(Number(hoje.slice(0, 4)));
  const [busca, setBusca] = useState('');
  const [dialogo, setDialogo] = useState<Aberto>(null);
  const [expandida, setExpandida] = useState<string | null>(null);

  if (error) return <p role="alert" className="rounded-md bg-red-100 p-3 text-sm text-red-800">Não foi possível carregar as cotas: {(error as Error).message}</p>;
  if (isLoading || !data || !org) return <p className="text-sm text-muted-foreground">Carregando cotas…</p>;

  const linhas = data.cotas.map((cota) => ({ cota, r: resumoCota(cota.cooperative_quota_payments, hoje) }))
    .sort((a, b) => b.r.atrasado - a.r.atrasado || (a.cota.members?.name ?? '').localeCompare(b.cota.members?.name ?? '', 'pt-BR'));
  const casa = (n?: string | null) => semAcento(n ?? '').includes(semAcento(busca.trim()));
  const atrasados = linhas.filter((l) => l.r.atrasado > 0).length;
  const anos = [...new Set([Number(hoje.slice(0, 4)), ...data.cotas.flatMap((c) => c.cooperative_quota_payments.map((p) => Number(p.due_date.slice(0, 4))))])].sort();
  const semCota = data.semCota.filter((m) => casa(m.name));

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Kpi titulo="Pago pelos cooperados" valor={brl(somar(linhas, (l) => l.r.pago))} detalhe={`de ${brl(somar(linhas, (l) => l.r.total))} em cotas`} />
        <Kpi titulo="Descontado nos repasses" valor={brl(somar(linhas, (l) => l.r.descontado))} detalhe="retido do valor das entregas" />
        <Kpi titulo="A receber" valor={brl(somar(linhas, (l) => l.r.aberto))} detalhe="parcelas em aberto" />
        <Kpi titulo="Em atraso" valor={brl(somar(linhas, (l) => l.r.atrasado))} detalhe={`${atrasados} ${atrasados === 1 ? 'cooperado' : 'cooperados'} com parcela atrasada`} />
      </div>
      <Card>
        <CardHeader><CardTitle className="text-lg">Cota por cooperado</CardTitle><CardDescription>Cada quadrado é um mês. Clique no nome para ver as parcelas.</CardDescription></CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-wrap items-center gap-3">
            <Input className="w-full sm:w-64" placeholder="Buscar cooperado" aria-label="Buscar cooperado" value={busca} onChange={(e) => setBusca(e.target.value)} />
            <select aria-label="Ano" className="h-10 rounded-md border border-input bg-background px-3 text-sm" value={ano} onChange={(e) => setAno(Number(e.target.value))}>{anos.map((a) => <option key={a}>{a}</option>)}</select>
            <LegendaCota />
          </div>
          {erro && <p role="alert" className="rounded-md bg-red-100 p-3 text-sm text-red-800">{erro}</p>}
          {!linhas.length ? <p className="text-sm text-muted-foreground">Nenhum cooperado tem cota definida ainda.</p> : (
            <Table className="[&_td]:px-2 [&_th]:px-2">
              <TableHeader><TableRow><TableHead>Cooperado</TableHead><TableHead>Janeiro a dezembro de {ano}</TableHead><TableHead className="text-right">Cota</TableHead><TableHead className="text-right">Quitado</TableHead><TableHead className="text-right">Em aberto</TableHead><TableHead>Situação</TableHead><TableHead /></TableRow></TableHeader>
              <TableBody>
                {linhas.filter((l) => casa(l.cota.members?.name)).map(({ cota, r }) => {
                  const nome = cota.members?.name ?? 'Cooperado', aberta = expandida === cota.id;
                  const proxima = cota.cooperative_quota_payments.find((p) => p.status === 'pending');
                  return (
                    <Fragment key={cota.id}>
                      <TableRow>
                        <TableCell><button type="button" aria-expanded={aberta} className="flex items-center gap-1 text-left font-semibold hover:underline" onClick={() => setExpandida(aberta ? null : cota.id)}>{aberta ? <ChevronDown className="h-4 w-4 shrink-0" /> : <ChevronRight className="h-4 w-4 shrink-0" />}{nome}</button>
                          {cota.members?.registration_number && <div className="pl-5 text-xs text-muted-foreground">Matrícula {cota.members.registration_number}</div>}</TableCell>
                        <TableCell><FaixaCota parcelas={cota.cooperative_quota_payments} ano={ano} hoje={hoje} /></TableCell>
                        <TableCell className="whitespace-nowrap text-right">{brl(r.total)}</TableCell>
                        <TableCell className="whitespace-nowrap text-right">{brl(somar([r.pago, r.descontado], (n) => n))}{r.descontado > 0 && <div className="text-xs text-muted-foreground">{brl(r.descontado)} em desconto</div>}</TableCell>
                        <TableCell className="whitespace-nowrap text-right font-semibold">{r.aberto ? brl(r.aberto) : '–'}</TableCell>
                        <TableCell><StatusPill tone={r.atrasado ? 'bad' : r.aberto ? 'neutral' : 'ok'}>{r.atrasado ? `${brl(r.atrasado)} em atraso` : r.aberto ? 'Em dia' : 'Quitada'}</StatusPill></TableCell>
                        <TableCell><div className="flex justify-end gap-2">
                          {r.aberto > 0 && <Button size="sm" variant={r.atrasado ? 'default' : 'outline'} aria-label={`Registrar pagamento de ${nome}`} onClick={() => setDialogo({ tipo: 'receber', cota })}>Registrar pagamento</Button>}
                          {proxima && <Button size="sm" variant="outline" disabled={ocupado} title="Marca a parcela mais antiga em aberto" aria-label={`Descontar no repasse de ${nome}`} onClick={() => void executar(() => repasse.marcarParcela(proxima.id, 'descontar'), `Parcela ${proxima.installment_number} será descontada no próximo repasse`)}>Descontar no repasse</Button>}
                        </div></TableCell>
                      </TableRow>
                      {aberta && <TableRow className="hover:bg-transparent"><TableCell colSpan={7} className="bg-muted/30"><div className="space-y-2 p-2"><ParcelasCota cota={cota} hoje={hoje} /><Button size="sm" variant="outline" onClick={() => setDialogo({ tipo: 'mudar', cota })}>Mudar valor ou parcelas</Button></div></TableCell></TableRow>}
                    </Fragment>
                  );
                })}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
      {data.semCota.length > 0 && (
        <Card>
          <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3 space-y-0">
            <div><CardTitle className="text-lg">Sem cota definida</CardTitle><CardDescription>{data.semCota.length} {data.semCota.length === 1 ? 'cooperado ativo' : 'cooperados ativos'}</CardDescription></div>
            {data.semCota.length > 1 && <Button onClick={() => setDialogo({ tipo: 'criar', membros: data.semCota })}>Definir para todos</Button>}
          </CardHeader>
          <CardContent><ul className="max-h-72 divide-y overflow-y-auto">
            {semCota.map((m) => <li key={m.id} className="flex items-center justify-between gap-3 py-2 text-sm"><span>{m.name}</span><Button size="sm" variant="outline" aria-label={`Definir cota de ${m.name}`} onClick={() => setDialogo({ tipo: 'criar', membros: [m] })}>Definir cota</Button></li>)}
          </ul></CardContent>
        </Card>
      )}
      {dialogo?.tipo === 'receber' && <ReceberCotaDialog cota={dialogo.cota} onClose={() => setDialogo(null)} />}
      {dialogo?.tipo === 'mudar' && <DefinirCotaDialog org={org} cota={dialogo.cota} membros={[{ id: dialogo.cota.member_id, name: dialogo.cota.members?.name ?? '' }]} onClose={() => setDialogo(null)} />}
      {dialogo?.tipo === 'criar' && <DefinirCotaDialog org={org} membros={dialogo.membros} regras={regras} onClose={() => setDialogo(null)} />}
    </div>
  );
}
