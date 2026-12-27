import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { StatusPill } from '@/components/ui/StatusPill';
import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { useToast } from '@/hooks/use-toast';
import { useSaldo, useSalvarAlocacao } from '@/hooks/useAlocacao';
import { acimaDoLimite, alocacaoParaGravar, alocadoNoMes, chaveDe, coberturaItem, disponivel, erroDaAlocacao, impedimento, LIMITE_PNAE, saldoLivre, sugerir, valorDe, type ItemVenda, type Rascunho } from '@/lib/alocacao';
import { cafStatus } from '@/lib/memberList';
import { canalDe, nomeMes, texto, type ItemBanco, type Venda } from '@/lib/vendas';
import { todaySaoPaulo } from '@/lib/contractInForce';
import { cn } from '@/lib/utils';

const num = (n: number) => n.toLocaleString('pt-BR', { maximumFractionDigits: 2 });
const brl = (n: number) => n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const pct = (n: number) => `${n >= 0.9999 ? 100 : Math.floor(n * 100)}%`;

/** O que está gravado, no formato do rascunho. */
const gravadoDe = (itens: ItemBanco[]): Rascunho => Object.fromEntries(itens.map((i) => [i.id, Object.fromEntries((i.contract_product_members ?? []).map((m) =>
  [m.member_id, Object.fromEntries(m.contract_product_member_months.map((x) => [x.mes, texto(Number(x.quantity))]))]))]));

export function AlocacaoProdutores({ venda, itens: banco }: { venda: Venda; itens: ItemBanco[] }) {
  const { toast } = useToast();
  const itens = useMemo<ItemVenda[]>(() => banco.map((i) => ({ id: i.id, product_type: i.product_type, unit: i.unit, preco: Number(i.value_per_unit) || 0,
    meses: Object.fromEntries(i.contract_product_months.map((m) => [m.mes, Number(m.quantity)])) })), [banco]);
  const gravado = useMemo(() => gravadoDe(banco), [banco]);
  const [r, setR] = useState<Rascunho>(gravado);
  // Salvou, ou outra pessoa mudou a venda: volta a mostrar o que está gravado, sem trocar de item
  const [base, setBase] = useState(gravado);
  if (base !== gravado) { setBase(gravado); setR(gravado); }
  const [aba, setAba] = useState(0);
  const [erro, setErro] = useState('');
  const anos = [...new Set(itens.flatMap((i) => Object.keys(i.meses).map((m) => Number(m.slice(0, 4)))))].sort();
  const { data, isError, refetch } = useSaldo(venda.organization_id, anos);
  const salvar = useSalvarAlocacao(venda.id);

  const hoje = todaySaoPaulo(), canal = canalDe(venda), edita = !!venda.is_active && !venda.delivered_at;
  const produtores = useMemo(() => new Map((data?.produtores ?? []).map((p) => [p.id, p])), [data]);
  const livre = useMemo(() => saldoLivre(data?.plano ?? [], (data?.alocados ?? []).filter((a) => a.venda_id !== venda.id)), [data, venda.id]);

  const item = itens[Math.min(aba, itens.length - 1)];
  if (!item) return null;
  const meses = Object.keys(item.meses).sort();
  const comMeses = itens.filter((i) => Object.keys(i.meses).length);
  const media = comMeses.length ? comMeses.reduce((s, i) => s + coberturaItem(r, i), 0) / comMeses.length : 0;
  const mudou = JSON.stringify(r) !== JSON.stringify(gravado);
  const produz = new Set((data?.plano ?? []).filter((p) => chaveDe(p) === chaveDe(item)).map((p) => p.member_id));
  // Aparece quem tem previsão do produto nos meses do item ou já está na venda
  const lista = (data?.produtores ?? []).filter((p) => gravado[item.id]?.[p.id] || r[item.id]?.[p.id] || (produz.has(p.id) && p.status === 'active' && meses.some((m) => disponivel(livre, {}, itens, item, p.id, m) > 0)));
  const avisos = acimaDoLimite(r, itens, { id: venda.id, cliente_id: venda.cliente_id, canal }, data?.alocados ?? [], produtores);
  const passou = new Map(avisos.flatMap((a) => a.produtores.map((id) => [id, a] as const)));

  const mudar = (membro: string, mes: string, v: string) => { setErro(''); setR((x) => ({ ...x, [item.id]: { ...x[item.id], [membro]: { ...x[item.id]?.[membro], [mes]: v } } })); };
  const sugestao = (alvos: ItemVenda[]) => {
    setErro('');
    setR((x) => alvos.reduce((acc, i) => sugerir(acc, itens, i, [...produtores.values()].filter((p) => !impedimento(p, canal, hoje)).map((p) => p.id), livre), x));
  };
  const gravar = async () => {
    const e = erroDaAlocacao(r, gravado, itens, livre, produtores, canal, hoje);
    if (e) { setErro(e); return; }
    setErro('');
    try { await salvar.mutateAsync(alocacaoParaGravar(r, itens)); toast({ title: 'Produtores salvos' }); } catch (err) { setErro((err as Error).message); }
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex flex-wrap items-center justify-between gap-2 text-lg">Produtores de cada item<span className="text-sm font-normal text-muted-foreground">{pct(media)} da venda com produtor</span></CardTitle>
        <CardDescription>A sugestão divide cada mês na proporção do que cada produtor tem livre: a previsão dele menos o que já foi prometido a outras vendas.{['PNAE', 'PAA'].includes(canal) && ` Quem está com a CAF pendente não entra em venda do ${canal}.`}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="flex flex-wrap gap-2" role="group" aria-label="Itens da venda">
          {itens.map((i, n) => <Button key={i.id} size="sm" variant={i.id === item.id ? 'default' : 'outline'} aria-pressed={i.id === item.id} onClick={() => setAba(n)}>{i.product_type}{Object.keys(i.meses).length > 0 && ` · ${pct(coberturaItem(r, i))}`}</Button>)}
        </div>

        {isError ? <p role="alert" className="text-sm text-destructive">Não foi possível carregar os produtores. <Button variant="link" className="h-auto p-0" onClick={() => void refetch()}>Tentar de novo</Button></p>
          : !meses.length ? (
            <p className="text-sm text-muted-foreground">Este item não tem quantidade por mês. Clique em Editar venda e informe os meses para indicar os produtores.{Object.keys(gravado[item.id] ?? {}).length > 0 && ' Quem já estava indicado continua na venda.'}</p>
          ) : !data ? <p className="text-sm text-muted-foreground">Carregando produtores...</p> : (<>
            {edita && <div className="flex flex-wrap gap-2">
              <Button variant="secondary" disabled={salvar.isPending} onClick={() => sugestao([item])}>Sugerir para {item.product_type}</Button>
              {comMeses.length > 1 && <Button variant="outline" disabled={salvar.isPending} onClick={() => sugestao(comMeses)}>Sugerir para todos os itens</Button>}
              <Button variant="outline" disabled={salvar.isPending || !Object.keys(r[item.id] ?? {}).length} onClick={() => { setErro(''); setR((x) => ({ ...x, [item.id]: {} })); }}>Limpar item</Button>
            </div>}
            {!lista.length ? <p className="rounded-md bg-muted p-3 text-sm">Ninguém tem saldo de {item.product_type} nesses meses. Confira a previsão em <Link className="underline" to="/production-planning">Planejamento</Link>.</p> : (
              <Table className="[&_td]:px-2 [&_th]:px-2">
                <TableHeader><TableRow><TableHead className="min-w-[180px]">Produtor</TableHead>{meses.map((m) => <TableHead key={m} className="text-right">{nomeMes(m)}</TableHead>)}<TableHead className="text-right">Total</TableHead></TableRow></TableHeader>
                <TableBody>
                  {lista.map((p) => {
                    const motivo = impedimento(p, canal, hoje), caf = cafStatus(p, hoje).code, limite = passou.get(p.id);
                    return (
                      <TableRow key={p.id} className="align-top">
                        <TableCell className="space-y-1 font-medium">
                          <span className="block">{p.registration_number != null && <span className="text-muted-foreground">{p.registration_number} · </span>}{p.name}</span>
                          {motivo ? <StatusPill tone="bad">{motivo}</StatusPill> : canal === 'PNAE' || canal === 'PAA' ? caf === 'sem_validade' ? <StatusPill tone="warn">Confira a validade da CAF</StatusPill> : caf === 'vence' && <StatusPill tone="warn">CAF vence em breve</StatusPill> : null}
                          {limite && <StatusPill tone="warn">Acima do limite do PNAE</StatusPill>}
                        </TableCell>
                        {meses.map((m) => {
                          const v = valorDe(r, item.id, p.id, m), antes = valorDe(gravado, item.id, p.id, m) || 0, d = disponivel(livre, r, itens, item, p.id, m), ruim = !Number.isFinite(v) || v < 0 || (v > d + 0.005 && v > antes);
                          return <TableCell key={m} className="text-right">
                            <Input className={cn('ml-auto h-9 w-20 px-2 text-right tabular', ruim && 'border-destructive ring-1 ring-destructive')} inputMode="decimal" value={r[item.id]?.[p.id]?.[m] ?? ''} placeholder="0"
                              aria-label={`${p.name}, ${nomeMes(m)}`} aria-invalid={ruim} disabled={!edita || salvar.isPending || (!!motivo && !antes)} onChange={(e) => mudar(p.id, m, e.target.value)} />
                            <span className="text-xs text-muted-foreground">livre {num(d)}</span>
                          </TableCell>;
                        })}
                        <TableCell className="whitespace-nowrap pt-5 text-right tabular">{num(meses.reduce((s, m) => s + (valorDe(r, item.id, p.id, m) || 0), 0))} {item.unit}</TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
                <TableFooter>
                  <TableRow><TableCell>Pedido do cliente</TableCell>{meses.map((m) => <TableCell key={m} className="text-right tabular">{num(item.meses[m])}</TableCell>)}<TableCell className="text-right tabular">{num(meses.reduce((s, m) => s + item.meses[m], 0))} {item.unit}</TableCell></TableRow>
                  <TableRow><TableCell>Com produtor</TableCell>{meses.map((m) => { const a = alocadoNoMes(r, item.id, m), q = item.meses[m]; return <TableCell key={m} className="text-right"><StatusPill tone={Math.abs(a - q) <= 0.005 ? 'ok' : a > q ? 'bad' : 'warn'}>{num(a)}</StatusPill></TableCell>; })}<TableCell className="text-right tabular">{num(meses.reduce((s, m) => s + alocadoNoMes(r, item.id, m), 0))} {item.unit}</TableCell></TableRow>
                </TableFooter>
              </Table>
            )}
          </>)}

        {avisos.map((a) => <p key={a.caf + a.ano} className="rounded-md bg-yellow-100 p-3 text-sm text-yellow-900"><b>{a.nomes.join(' e ')}</b>{a.nomes.length > 1 && ' (mesma CAF)'}: {brl(a.total)} em {a.ano} com este cliente. O limite do PNAE é {brl(LIMITE_PNAE)} por CAF, por ano e por comprador. Dá para salvar, mas confira antes.</p>)}
        {erro && <p role="alert" className="rounded-md bg-red-100 p-3 text-sm text-red-800">{erro}</p>}
        {edita && comMeses.length > 0 && <div className="flex flex-wrap items-center gap-2">
          <Button disabled={!mudou || !data || salvar.isPending} onClick={() => void gravar()}>{salvar.isPending ? 'Salvando...' : 'Salvar produtores'}</Button>
          {mudou && <><Button variant="outline" disabled={salvar.isPending} onClick={() => { setErro(''); setR(gravado); }}>Desfazer</Button><span className="text-sm text-muted-foreground">Há mudanças ainda não salvas.</span></>}
        </div>}
      </CardContent>
    </Card>
  );
}
