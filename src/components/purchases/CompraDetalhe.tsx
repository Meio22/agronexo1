import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Progress } from '@/components/ui/progress';
import { StatusPill } from '@/components/ui/StatusPill';
import { ArrowLeft, Check, Download } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { compras, useCompra, useGravarCompra } from '@/hooks/useCompras';
import { brl, economia, ETAPAS_COMPRA, etapaDe, menorTotal, PAGAMENTOS, prazoTexto, qtd, situacaoCompra, volumeDe, type Compra } from '@/lib/compras';
import { dataBR } from '@/lib/vendas';
import { todaySaoPaulo } from '@/lib/contractInForce';
import { exportToXLSX } from '@/utils/xlsxExport';
import { cn } from '@/lib/utils';
import { AdesoesCompra } from './AdesoesCompra';
import { OrcamentosCompra } from './OrcamentosCompra';

interface Props { compra: Compra; onBack: () => void; onEdit: () => void; onDelete: () => void }

export function CompraDetalhe({ compra: c, onBack, onEdit, onDelete }: Props) {
  const { toast } = useToast();
  const { data, isError, refetch } = useCompra(c.id);
  const gravar = useGravarCompra();
  const [erro, setErro] = useState('');
  const adesoes = data?.adesoes ?? [], orcamentos = data?.orcamentos ?? [];
  const volume = volumeDe(adesoes), meta = Number(c.min_total_quantity) || 0, varejo = Number(c.estimated_price) || 0;
  const etapa = etapaDe(c.status), idx = ETAPAS_COMPRA.findIndex((e) => e.id === etapa), sit = situacaoCompra(c.status);
  const vencedor = orcamentos.find((o) => o.is_winner);
  const definida = etapa === 'definida';
  const eco = definida ? economia(varejo, volume, Number(c.final_total)) : orcamentos.length && volume ? economia(varejo, volume, menorTotal(orcamentos, volume)) : null;
  const ocupado = gravar.isPending || !data;

  const executar = async (acao: () => Promise<unknown>, ok: string | ((r: unknown) => string)) => {
    setErro('');
    try { const r = await gravar.mutateAsync(acao); toast({ title: typeof ok === 'string' ? ok : ok(r) }); } catch (e) { setErro((e as Error).message); }
  };
  const mudarPara = (status: string, ok: string) => executar(() => compras.editar(c.id, { status }), ok);
  const exportar = () => exportToXLSX({
    title: `Compra coletiva: ${c.name}`, filename: `compra-${c.name.replace(/\s+/g, '-').toLowerCase()}`,
    columns: [
      { header: 'Cooperado', dataKey: 'nome', width: 30 }, { header: 'Matrícula', dataKey: 'matricula', width: 12 }, { header: 'CPF', dataKey: 'cpf', width: 16 }, { header: 'WhatsApp', dataKey: 'whatsapp', width: 16 },
      { header: `Quantidade (${c.unit})`, dataKey: 'quantidade', width: 18, type: 'number' },
      ...(definida ? [{ header: 'Valor a pagar', dataKey: 'valor', width: 16, type: 'currency' as const }, { header: 'Pagamento', dataKey: 'pagamento', width: 20 }] : []),
      { header: 'Observações', dataKey: 'obs', width: 30 },
    ],
    data: adesoes.map((a) => ({ nome: a.members?.name ?? '-', matricula: a.members?.registration_number ?? '-', cpf: a.members?.cpf ?? '-', whatsapp: a.members?.whatsapp ?? '-', quantidade: Number(a.quantity), valor: Number(a.amount_due), pagamento: PAGAMENTOS.find((p) => p.id === a.payment_status)?.nome ?? '', obs: a.notes ?? '' })),
  });
  const cancelar = <Button variant="outline" disabled={ocupado} onClick={() => confirm('Cancelar esta compra? As adesões ficam guardadas, mas ninguém mais pode aderir.') && void mudarPara('cancelada', 'Compra cancelada')}>Cancelar compra</Button>;
  const kpi = (rotulo: string, valor: string, ajuda: string, extra?: React.ReactNode) => (
    <Card><CardContent className="p-4"><div className="text-xs text-muted-foreground">{rotulo}</div><div className="text-xl font-bold sm:text-2xl">{valor}</div>{extra}<div className="mt-1 text-xs text-muted-foreground">{ajuda}</div></CardContent></Card>
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <Button variant="ghost" size="sm" className="-ml-3 mb-1" onClick={onBack}><ArrowLeft className="mr-1 h-4 w-4" /> Compras coletivas</Button>
          <h1 className="flex flex-wrap items-center gap-2 text-2xl font-bold">{c.name} <StatusPill tone={sit.tone}><span className="font-normal">{sit.texto}</span></StatusPill></h1>
          {c.description && <p className="text-sm text-muted-foreground">{c.description}</p>}
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" disabled={!adesoes.length} onClick={exportar}><Download className="mr-2 h-4 w-4" /> Exportar</Button>
          <Button variant="outline" onClick={onEdit}>Editar</Button>
          <Button variant="outline" onClick={onDelete}>Excluir</Button>
        </div>
      </div>

      {etapa && (
        <ol className="grid grid-cols-1 gap-2 sm:grid-cols-3" aria-label="Etapas da compra">
          {ETAPAS_COMPRA.map((e, i) => {
            const feita = i < idx || definida, atual = i === idx && !feita;
            return (
              <li key={e.id} aria-current={atual ? 'step' : undefined} className={cn('flex gap-3 rounded-lg border p-3', atual && 'border-primary ring-1 ring-primary', i > idx && 'opacity-60')}>
                <span className={cn('flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-bold', feita ? 'bg-green-100 text-green-800' : atual ? 'bg-primary text-primary-foreground' : 'bg-muted')}>{feita ? <Check className="h-3.5 w-3.5" aria-label="feita" /> : i + 1}</span>
                <span><b className="block text-sm">{e.nome}</b><span className="text-xs text-muted-foreground">{e.ajuda}</span></span>
              </li>
            );
          })}
        </ol>
      )}

      <Card><CardContent className="flex flex-wrap items-center justify-between gap-3 pt-6 text-sm">
        {c.status === 'rascunho' ? <>
          <p><b>Rascunho.</b> Ao abrir, os cooperados ativos recebem um aviso e podem aderir pelo app.</p>
          <div className="flex flex-wrap gap-2">{cancelar}<Button disabled={ocupado} onClick={() => void mudarPara('aberta', 'Compra aberta para adesão')}>Abrir para adesão</Button></div>
        </> : c.status === 'cancelada' ? <>
          <p><b>Esta compra foi cancelada.</b></p>
          <Button variant="outline" disabled={ocupado} onClick={() => void mudarPara('rascunho', 'Compra voltou para rascunho')}>Voltar para rascunho</Button>
        </> : etapa === 'adesao' ? <>
          <p className="max-w-2xl"><b>Próximo passo: fechar o lote</b> quando terminarem as adesões, para pedir orçamentos com o volume definido.{meta > 0 && volume < meta && ' O volume ainda está abaixo da meta, mas dá para fechar assim mesmo.'}</p>
          <div className="flex flex-wrap gap-2">{cancelar}<Button disabled={ocupado || !adesoes.length} onClick={() => void mudarPara(orcamentos.length ? 'cotando' : 'encerrada', 'Lote fechado')}>Fechar lote</Button></div>
        </> : etapa === 'orcamento' ? <>
          <p className="max-w-2xl"><b>Próximo passo: escolher o fornecedor.</b> {orcamentos.length ? `${orcamentos.length === 1 ? 'Há 1 orçamento' : `Há ${orcamentos.length} orçamentos`} para comparar abaixo.` : 'Adicione abaixo os orçamentos recebidos.'}</p>
          <div className="flex flex-wrap gap-2">{cancelar}<Button variant="outline" disabled={ocupado} onClick={() => confirm('Reabrir as adesões? Os cooperados recebem um aviso e podem mudar a quantidade.') && void mudarPara('aberta', 'Adesões reabertas')}>Reabrir adesões</Button></div>
        </> : <>
          <div className="max-w-2xl space-y-1">
            <p><b>Fornecedor definido: {vencedor?.supplier_name ?? '...'}.</b> {brl(Number(c.final_price))} por {c.unit}{Number(c.final_freight) > 0 && ` + ${brl(Number(c.final_freight))} de frete`}, total de <b>{brl(Number(c.final_total))}</b>.</p>
            {c.choice_reason && <p className="text-muted-foreground">Motivo da escolha: {c.choice_reason}</p>}
            {c.notified_at && <p className="text-muted-foreground">Cooperados avisados em {new Date(c.notified_at).toLocaleDateString('pt-BR')}.</p>}
          </div>
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" disabled={ocupado} onClick={() => confirm('Trocar o fornecedor? A divisão entre os cooperados será refeita.') && void executar(() => compras.reabrir(c.id), 'Escolha outro orçamento')}>Trocar fornecedor</Button>
            <Button variant={c.notified_at ? 'outline' : 'default'} disabled={ocupado} onClick={() => confirm(`Avisar ${adesoes.length} ${adesoes.length === 1 ? 'cooperado' : 'cooperados'} pelo app, cada um com o seu valor?`) && void executar(() => compras.avisar(c.id), (n) => `Aviso enviado para ${n} ${n === 1 ? 'cooperado' : 'cooperados'}`)}>{c.notified_at ? 'Avisar de novo' : 'Avisar cooperados'}</Button>
          </div>
        </>}
      </CardContent></Card>
      {erro && <p role="alert" className="rounded-md bg-red-100 p-3 text-sm text-red-800">{erro}</p>}

      {isError ? <p role="alert" className="text-sm text-destructive">Não foi possível carregar esta compra. <Button variant="link" className="h-auto p-0" onClick={() => void refetch()}>Tentar de novo</Button></p>
        : !data ? <p className="text-sm text-muted-foreground">Carregando...</p> : <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {kpi('Volume somado', qtd(volume, c.unit), meta ? `meta de ${qtd(meta, c.unit)}` : 'sem meta definida', meta > 0 && <Progress className="mt-2 h-2" value={Math.min(100, (volume / meta) * 100)} aria-label="Volume em relação à meta" />)}
            {kpi('Cooperados', String(adesoes.length), [c.min_quantity && `mín. ${qtd(Number(c.min_quantity))}`, c.max_quantity && `máx. ${qtd(Number(c.max_quantity))}`].filter(Boolean).join(' · ') + (c.min_quantity || c.max_quantity ? ` ${c.unit} cada` : 'sem limite por cooperado'))}
            {kpi(definida ? 'Economia' : 'Melhor economia possível', eco === null ? '–' : brl(eco), varejo ? `sobre ${brl(varejo)} por ${c.unit} no varejo` : 'informe o preço no varejo para calcular')}
            {kpi('Prazo para aderir', dataBR(c.ends_at), etapa === 'adesao' ? prazoTexto(c.ends_at, todaySaoPaulo()) : `aberta em ${dataBR(c.starts_at)}`)}
          </div>
          {(etapa === 'orcamento' || definida) && <OrcamentosCompra compra={c} orcamentos={orcamentos} volume={volume} />}
          <AdesoesCompra compra={c} adesoes={adesoes} volume={volume} />
          {(etapa === 'adesao' || (c.status === 'cancelada' && orcamentos.length > 0)) && <OrcamentosCompra compra={c} orcamentos={orcamentos} volume={volume} />}
        </>}
    </div>
  );
}
