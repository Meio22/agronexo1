import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { StatusPill } from '@/components/ui/StatusPill';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Check } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { useCobertura, useItensVenda, useMudarVenda } from '@/hooks/useVendas';
import { deleteContractFile, uploadContractFile } from '@/utils/contractFileUpload';
import { ETAPAS, dataBR, emAndamento, firmada, nomeMes, texto, type Venda } from '@/lib/vendas';
import { todaySaoPaulo } from '@/lib/contractInForce';
import { cn } from '@/lib/utils';

const brl = (n: number) => n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const num = (n: number) => n.toLocaleString('pt-BR', { maximumFractionDigits: 2 });

interface Props { venda: Venda; onChanged: () => void }

export function VendaEtapas({ venda: v, onChanged }: Props) {
  const { toast } = useToast();
  const { data: itens, isError } = useItensVenda(v.id);
  const { data: cob, isError: cobErro } = useCobertura(v, itens);
  const mudar = useMudarVenda(v);
  const [numero, setNumero] = useState(v.numero ?? '');
  const [data, setData] = useState(v.assinado_em ?? todaySaoPaulo());
  const [arquivo, setArquivo] = useState<File | null>(null);
  const [erro, setErro] = useState('');
  const [enviando, setEnviando] = useState(false);

  const cotacao = v.forma === 'Cotação';
  const etapa = ETAPAS.findIndex((e) => e.id === v.etapa);
  const semPreco = (itens ?? []).filter((i) => !(Number(i.value_per_unit) > 0)).map((i) => i.product_type);
  const semProdutor = (itens ?? []).filter((i) => {
    const alocado = new Map<string, number>();
    for (const m of i.contract_product_members ?? []) for (const x of m.contract_product_member_months) alocado.set(x.mes, (alocado.get(x.mes) ?? 0) + Number(x.quantity));
    return i.contract_product_months.length ? i.contract_product_months.some((m) => (alocado.get(m.mes) ?? 0) < Number(m.quantity) - 0.005) : !i.contract_product_members?.length;
  }).map((i) => i.product_type);
  const docNome = v.forma === 'Contrato' ? 'contrato' : 'ordem de serviço';
  const ocupado = mudar.isPending || enviando || !itens;

  const aplicar = async (patch: Partial<Venda>, ok: string) => {
    setErro('');
    try { await mudar.mutateAsync(patch); toast({ title: ok }); onChanged(); return true; } catch (e) { setErro((e as Error).message); return false; }
  };
  const avancar = (patch: Partial<Venda>, ok: string) => {
    if (!itens?.length) { setErro('Adicione os itens antes de avançar.'); return; }
    if (semPreco.length) { setErro(`Falta o preço de ${semPreco.join(', ')}. Clique em Editar venda.`); return; }
    void aplicar(patch, ok);
  };
  const anexar = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!numero.trim()) { setErro(`Informe o número do ${docNome === 'contrato' ? docNome : 'documento'}.`); return; }
    if (arquivo && arquivo.size > 10 * 1024 * 1024) { setErro('O arquivo passa de 10 MB.'); return; }
    if (semPreco.length) { setErro(`Falta o preço de ${semPreco.join(', ')}. Clique em Editar venda.`); return; }
    setErro('');
    setEnviando(true);
    try {
      const caminho = arquivo ? await uploadContractFile(arquivo, v.id) : null;
      const ok = await aplicar({ etapa: 'contrato', is_active: true, numero: numero.trim(), assinado_em: data || null, ...(caminho ? { contract_file_path: caminho } : {}) }, 'Contrato registrado');
      if (!ok && caminho) await deleteContractFile(caminho).catch(() => undefined);
    } catch (err) { setErro((err as Error).message); } finally { setEnviando(false); }
  };

  const meses = [...new Set((itens ?? []).flatMap((i) => i.contract_product_months.map((m) => m.mes)))].sort();
  const pedidoTotal = (cob ?? []).filter((c) => !c.semMeses);
  const media = pedidoTotal.length ? pedidoTotal.reduce((s, c) => s + c.coberto / c.pedido, 0) / pedidoTotal.length : null;
  const frase = media === null ? '' : ` Com a produção prevista, atendemos em média ${Math.floor(media * 100)}% dos itens.`;
  const aberta = emAndamento(v);
  // O número da cotação não serve para o contrato; no nome, ele continua
  const semCotacao = { name: v.name.replace(/^Cotação/, 'Pedido'), numero: null };
  const perder = (
    <Button variant="outline" disabled={ocupado} onClick={() => confirm('Marcar que esta venda não fechou? Ela sai das etapas, mas continua guardada.') && void aplicar({ encerrada_em: new Date().toISOString() }, 'Venda marcada como não fechada')}>Não fechou</Button>
  );

  return (
    <div className="space-y-4">
      {!cotacao && (
        <ol className="grid grid-cols-2 gap-2 lg:grid-cols-4" aria-label="Etapas da venda">
          {ETAPAS.map((e, i) => {
            const feita = i < etapa || !!v.delivered_at, atual = i === etapa && !feita;
            return (
              <li key={e.id} aria-current={atual ? 'step' : undefined} className={cn('flex gap-3 rounded-lg border p-3', atual && 'border-primary ring-1 ring-primary', i > etapa && 'opacity-60')}>
                <span className={cn('flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-bold', feita ? 'bg-green-100 text-green-800' : atual ? 'bg-primary text-primary-foreground' : 'bg-muted')}>{feita ? <Check className="h-3.5 w-3.5" aria-label="feita" /> : i + 1}</span>
                <span><b className="block text-sm">{e.nome}</b><span className="text-xs text-muted-foreground">{e.ajuda}</span></span>
              </li>
            );
          })}
        </ol>
      )}

      {v.encerrada_em ? (
        <Card><CardContent className="flex flex-wrap items-center justify-between gap-3 pt-6 text-sm">
          <p><b>Esta venda não fechou</b> ({new Date(v.encerrada_em).toLocaleDateString('pt-BR')}).</p>
          <Button variant="outline" disabled={ocupado} onClick={() => void aplicar({ encerrada_em: null }, 'Venda reaberta')}>Reabrir</Button>
        </CardContent></Card>
      ) : aberta && (cotacao ? (
        <Card><CardContent className="space-y-3 pt-6 text-sm">
          <p><b>Cotação não reserva produção.</b>{v.prazo_resposta && ` Responder até ${dataBR(v.prazo_resposta)}.`}{frase} Se o cliente aceitar, transforme em pedido:</p>
          <div className="flex flex-wrap gap-2">
            <Button disabled={ocupado} onClick={() => avancar({ forma: 'Contrato', etapa: 'pedido', ...semCotacao }, 'Cotação virou pedido com contrato')}>Virou contrato</Button>
            <Button variant="outline" disabled={ocupado} onClick={() => avancar({ forma: 'Ordem de serviço', etapa: 'pedido', ...semCotacao }, 'Cotação virou pedido com ordem de serviço')}>Virou ordem de serviço</Button>
            {perder}
          </div>
        </CardContent></Card>
      ) : v.etapa === 'demanda' ? (
        <Card><CardContent className="flex flex-wrap items-center justify-between gap-3 pt-6 text-sm">
          <p className="max-w-2xl"><b>Próximo passo: confirmar o pedido</b> quando o cliente aceitar a proposta.{v.prazo_resposta && ` Responder até ${dataBR(v.prazo_resposta)}.`}{frase}</p>
          <div className="flex flex-wrap gap-2">{perder}<Button disabled={ocupado} onClick={() => avancar({ etapa: 'pedido' }, 'Pedido confirmado')}>Confirmar pedido</Button></div>
        </CardContent></Card>
      ) : v.etapa === 'pedido' ? (
        <Card>
          <CardHeader><CardTitle className="text-lg">Próximo passo: registrar {v.forma === 'Contrato' ? 'o contrato' : 'a ordem de serviço'}</CardTitle><CardDescription>Só depois disso a venda aparece na logística, nas entregas e no app do cliente.</CardDescription></CardHeader>
          <CardContent>
            <form onSubmit={anexar} noValidate className="space-y-4">
              <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
                <div className="space-y-2"><Label htmlFor="doc-num">Número</Label><Input id="doc-num" value={numero} onChange={(e) => setNumero(e.target.value)} placeholder="Ex.: 015/2026" /></div>
                <div className="space-y-2"><Label htmlFor="doc-data">Data de assinatura</Label><Input id="doc-data" type="date" value={data} onChange={(e) => setData(e.target.value)} /></div>
                <div className="space-y-2"><Label htmlFor="doc-arq">Arquivo (PDF ou Word, opcional)</Label><Input id="doc-arq" type="file" accept=".pdf,.doc,.docx" onChange={(e) => setArquivo(e.target.files?.[0] ?? null)} /></div>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button type="submit" disabled={ocupado}>{enviando ? 'Salvando...' : 'Registrar e seguir'}</Button>
                <Button type="button" variant="outline" disabled={ocupado} onClick={() => void aplicar({ etapa: 'demanda' }, 'Voltou para demanda')}>Voltar para demanda</Button>
                {perder}
              </div>
            </form>
          </CardContent>
        </Card>
      ) : v.etapa === 'contrato' ? (
        <Card><CardContent className="flex flex-wrap items-center justify-between gap-3 pt-6 text-sm">
          <p className="max-w-2xl"><b>Próximo passo: indicar os produtores</b> de cada item, no quadro abaixo. Quando estiver tudo certo, inicie a execução.</p>
          <Button disabled={ocupado} onClick={() => (!semProdutor.length || confirm(`Ainda falta produtor para ${semProdutor.join(', ')}. Iniciar a execução mesmo assim?`)) && avancar({ etapa: 'alocado' }, 'Venda em execução')}>Iniciar execução</Button>
        </CardContent></Card>
      ) : null)}

      {erro && <p role="alert" className="rounded-md bg-red-100 p-3 text-sm text-red-800">{erro}</p>}

      <Card>
        <CardHeader>
          <CardTitle className="text-lg">Quantidade por mês</CardTitle>
          <CardDescription>{firmada(v) ? 'O que o cliente recebe em cada mês.' : 'A coluna Atendemos compara o pedido com a previsão de produção, já descontando os contratos ativos que têm quantidade por mês.'}</CardDescription>
        </CardHeader>
        <CardContent>
          {isError ? <p role="alert" className="text-sm text-destructive">Não foi possível carregar os itens.</p>
            : !itens ? <p className="text-sm text-muted-foreground">Carregando...</p>
            : !itens.length ? <p className="text-sm text-muted-foreground">Nenhum item ainda. Clique em Editar venda para adicionar.</p>
            : (
              <Table className="[&_td]:px-2 [&_th]:px-2">
                <TableHeader><TableRow>
                  <TableHead>Produto</TableHead>
                  {meses.map((m) => <TableHead key={m} className="text-right">{nomeMes(m)}</TableHead>)}
                  <TableHead className="text-right">Total</TableHead><TableHead className="text-right">Preço</TableHead><TableHead className="text-right">Valor</TableHead>
                  {!firmada(v) && <TableHead>Atendemos</TableHead>}
                </TableRow></TableHeader>
                <TableBody>
                  {itens.map((i, k) => {
                    const por = new Map(i.contract_product_months.map((m) => [m.mes, Number(m.quantity)]));
                    const soma = [...por.values()].reduce((a, b) => a + b, 0), c = cob?.[k];
                    const p = c && !c.semMeses ? c.coberto / c.pedido : null;
                    return (
                      <TableRow key={i.id}>
                        <TableCell className="font-medium">{i.product_type}<span className="block text-xs font-normal text-muted-foreground">{!por.size ? 'sem quantidade por mês' : `em ${i.unit}`}</span>
                          {por.size > 0 && Math.abs(soma - Number(i.quantity)) > 0.005 && <span className="block text-xs font-normal text-destructive">Os meses somam {texto(soma)}. Clique em Editar venda para ajustar.</span>}</TableCell>
                        {meses.map((m) => <TableCell key={m} className="text-right tabular">{por.has(m) ? num(por.get(m)!) : '–'}</TableCell>)}
                        <TableCell className="whitespace-nowrap text-right tabular">{num(Number(i.quantity))} {i.unit}</TableCell>
                        <TableCell className="whitespace-nowrap text-right tabular">{Number(i.value_per_unit) > 0 ? brl(Number(i.value_per_unit)) : 'sem preço'}</TableCell>
                        <TableCell className="whitespace-nowrap text-right font-medium tabular">{brl(Number(i.total_value) || 0)}</TableCell>
                        {!firmada(v) && <TableCell>
                          {p === null ? <span className="text-xs text-muted-foreground">{cobErro ? 'não calculado' : por.size ? '...' : 'informe os meses'}</span> : <>
                            <StatusPill tone={p >= 0.9999 ? 'ok' : p > 0 ? 'warn' : 'bad'}>{p >= 0.9999 ? '100%' : `${Math.floor(p * 100)}%`}</StatusPill>
                            {c!.faltas.length > 0 && <span className="mt-1 block text-xs text-muted-foreground">falta {c!.faltas.slice(0, 3).map((f) => `${num(f.falta)} em ${nomeMes(f.mes)}`).join(', ')}{c!.faltas.length > 3 && ` e mais ${c!.faltas.length - 3}`}</span>}
                          </>}
                        </TableCell>}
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
