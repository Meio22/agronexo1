// Alertas calculados pelo banco (alertas_da_cooperativa); aqui ficam o texto, a urgência e o botão de cada um.
import type { RascunhoAviso } from './avisos';
import type { Tone } from './memberList';
import { emDias } from './documentos';
import { dataBR } from './vendas';

export interface DadosAlertas {
  documentos: { id: string; nome: string; validade: string; dias: number }[];
  caf: string[];
  vendas: { id: string; nome: string }[];
  entregas: number;
  compras: { id: string; nome: string; status: string; dias: number; fim: string; adesoes: number; orcamentos: number }[];
  radar: { id: string; orgao: string | null; numero: string | null; prazo: string; dias: number }[];
  sem_producao: number;
  cota: { cooperados: number; valor: number };
}
export interface Alerta {
  id: string; etiqueta: string; tone: Tone; titulo: string; detalhe: string;
  /** Página de origem: quem não tem acesso a ela não vê o alerta. */
  pagina: string;
  ir?: { texto: string; para: string };
  avisar?: Partial<RascunhoAviso>;
}

const quantos = (n: number) => (n === 1 ? '1 cooperado' : `${n} cooperados`);
const nomes = (l: string[]) => (l.length <= 5 ? l.join(', ') : `${l.slice(0, 5).join(', ')} e mais ${l.length - 5}`);
const brl = (n: number) => Number(n).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

export function montarAlertas(d: DadosAlertas, hoje: string): Alerta[] {
  const mes = new Date(`${hoje.slice(0, 10)}T12:00:00Z`).toLocaleString('pt-BR', { month: 'long', timeZone: 'UTC' }), A: Alerta[] = [];
  for (const x of d.documentos) A.push({
    id: `doc-${x.id}`, pagina: '/documentos-cooperativa', titulo: x.nome, ir: { texto: 'Renovar', para: `/documentos-cooperativa?renovar=${x.id}` },
    ...(x.dias < 0 ? { etiqueta: 'Vencido', tone: 'bad' as const, detalhe: `Venceu em ${dataBR(x.validade)}. Pode impedir a habilitação em chamadas públicas.` }
      : { etiqueta: 'Vence em breve', tone: 'warn' as const, detalhe: x.dias === 0 ? 'Vence hoje.' : `Vence em ${dataBR(x.validade)}, em ${emDias(x.dias)}.` }),
  });
  for (const x of d.radar) A.push({
    id: `radar-${x.id}`, pagina: '/pnae-cooperativa', etiqueta: 'Radar PNAE', tone: 'bad', titulo: `Chamada ${x.numero ? `${x.numero} ` : ''}encerra ${x.dias === 0 ? 'hoje' : `em ${emDias(x.dias)}`}`,
    detalhe: [x.orgao, 'Ainda sem venda cadastrada.'].filter(Boolean).join('. '), ir: { texto: 'Ver chamadas', para: '/pnae-cooperativa' },
  });
  for (const x of d.compras) {
    const base = { id: `compra-${x.id}`, pagina: '/compras-coletivas', etiqueta: 'Compras' };
    const adesoes = `${x.adesoes} ${x.adesoes === 1 ? 'adesão' : 'adesões'}`, para = `/compras-coletivas?compra=${x.id}`;
    if (x.status !== 'aberta') A.push({ ...base, tone: 'neutral', titulo: `${x.nome}: falta escolher o fornecedor`, detalhe: `${adesoes}, ${x.orcamentos} ${x.orcamentos === 1 ? 'orçamento recebido' : 'orçamentos recebidos'}.`, ir: { texto: 'Ver orçamentos', para } });
    else if (x.dias < 0) A.push({ ...base, tone: 'warn', titulo: `${x.nome}: o prazo para aderir acabou`, detalhe: `Terminou em ${dataBR(x.fim)} com ${adesoes}. Encerre para pedir os orçamentos.`, ir: { texto: 'Abrir compra', para } });
    else A.push({ ...base, tone: 'neutral', titulo: `${x.nome}: adesão encerra ${x.dias === 0 ? 'hoje' : `em ${emDias(x.dias)}`}`, detalhe: `${adesoes} até agora.`, ir: { texto: 'Abrir compra', para },
      avisar: { titulo: `Últimos dias: ${x.nome}`.slice(0, 80), texto: `A compra coletiva de ${x.nome} encerra em ${dataBR(x.fim)}. Quem ainda quiser participar, informe a quantidade pelo app ou com a equipe.`, tipo: 'all', link: '/app/compras' } });
  }
  for (const x of d.vendas) A.push({ id: `venda-${x.id}`, pagina: '/contracts', etiqueta: 'Vendas', tone: 'warn', titulo: `${x.nome}: falta indicar os produtores`, detalhe: 'O contrato está assinado, mas a entrega ainda não foi toda distribuída.', ir: { texto: 'Indicar produtores', para: `/contracts/${x.id}` } });
  if (d.caf.length) A.push({
    id: 'caf', pagina: '/members', etiqueta: 'Cooperados', tone: 'warn', titulo: `${quantos(d.caf.length)} com CAF a renovar ou pendente`, detalhe: `${nomes(d.caf)}. Sem CAF válida, não entram em vendas ao PNAE e ao PAA.`,
    ir: { texto: 'Ver lista', para: '/members?caf=regularizar' },
    avisar: { titulo: 'Renove sua CAF', texto: 'Sua CAF vence em breve ou está pendente. Sem ela, não conseguimos incluir sua produção nas vendas ao PNAE e ao PAA. Procure a equipe para agendar.', tipo: 'caf', link: '/app/cadastro' },
  });
  if (d.cota.cooperados) A.push({ id: 'cota', pagina: '/cashflow', etiqueta: 'Cota', tone: 'warn', titulo: `${quantos(d.cota.cooperados)} com cota-parte em atraso`, detalhe: `${brl(d.cota.valor)} em parcelas vencidas.`, ir: { texto: 'Ver cotas', para: '/cashflow?aba=quota' } });
  if (d.entregas) A.push({
    id: 'entregas', pagina: '/contracts', etiqueta: 'Entregas', tone: 'neutral', titulo: `${quantos(d.entregas)} ${d.entregas === 1 ? 'entrega' : 'entregam'} em ${mes}`, detalhe: 'Confirme a coleta com quem vai entregar.',
    avisar: { titulo: `Entregas de ${mes}`, texto: `Você tem entregas programadas em ${mes}. Confira no app as quantidades de cada produto. Qualquer dúvida, fale com a equipe.`, tipo: 'month', link: '/app/contratos' },
  });
  if (d.sem_producao) A.push({
    id: 'sem-producao', pagina: '/members', etiqueta: 'Cooperados', tone: 'neutral', titulo: `${quantos(d.sem_producao)} sem produção cadastrada`, detalhe: 'Ficam de fora na hora de indicar produtores para as vendas.', ir: { texto: 'Ver lista', para: '/members?produto=nenhum' },
    avisar: { titulo: 'Cadastre sua produção', texto: 'Ainda não temos a sua produção cadastrada. Informe no app o que você planta e quanto espera colher, para podermos incluir você nas vendas.', tipo: 'no_production', link: '/app/planejamento' },
  });
  const ordem: Tone[] = ['bad', 'warn', 'neutral', 'ok'];
  return A.map((a, i) => ({ a, i })).sort((x, y) => ordem.indexOf(x.a.tone) - ordem.indexOf(y.a.tone) || x.i - y.i).map((x) => x.a);
}
export const urgentes = (as: Alerta[]) => as.filter((a) => a.tone === 'bad').length;
