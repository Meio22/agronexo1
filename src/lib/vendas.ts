// Vendas por etapas: demanda → pedido → contrato → em execução, com quantidade por mês.
import type { Tables } from '@/integrations/supabase/types';
import { normalizeProductName as norm, normalizeUnit, productKey } from '@/utils/productKey';
import type { Tone } from './memberList';
import { MONTHS } from './productionPlan';
import { normalizarDocumento, tipoDocumento } from './documento';
import { parseNumberBR } from './spreadsheet';

export type Venda = Tables<'contracts'>;
export type Etapa = 'demanda' | 'pedido' | 'contrato' | 'alocado';
export const ETAPAS: { id: Etapa; plural: string; nome: string; ajuda: string }[] = [
  { id: 'demanda', plural: 'Demandas', nome: 'Demanda', ajuda: 'O cliente pediu preço ou proposta' },
  { id: 'pedido', plural: 'Pedidos', nome: 'Pedido', ajuda: 'O cliente confirmou' },
  { id: 'contrato', plural: 'Contratos', nome: 'Contrato', ajuda: 'Assinado, falta indicar produtores' },
  { id: 'alocado', plural: 'Em execução', nome: 'Em execução', ajuda: 'Entregas em andamento' },
];
export const FORMAS = ['Contrato', 'Ordem de serviço', 'Cotação'] as const;
export const CANAIS = ['PNAE', 'PAA', 'Institucional', 'Privado'] as const;
/** Etapas que contam como venda firmada, para filtrar consultas. */
export const FIRMADAS = ['contrato', 'alocado'];

export const firmada = (v: Pick<Venda, 'etapa'>) => FIRMADAS.includes(v.etapa ?? 'contrato');
export const canalDe = (v: Pick<Venda, 'canal' | 'type'>) => v.canal ?? v.type;

export function situacao(v: Pick<Venda, 'etapa' | 'forma' | 'is_active' | 'delivered_at' | 'encerrada_em'>): { texto: string; tone: Tone } {
  if (v.delivered_at) return { texto: 'Entregue', tone: 'ok' };
  if (v.encerrada_em) return { texto: 'Não fechou', tone: 'bad' };
  if (v.forma === 'Cotação') return { texto: 'Cotação', tone: 'neutral' };
  if (v.etapa === 'demanda') return { texto: 'Demanda', tone: 'neutral' };
  if (v.etapa === 'pedido') return { texto: 'Pedido', tone: 'warn' };
  if (!v.is_active) return { texto: 'Inativo', tone: 'neutral' };
  return v.etapa === 'alocado' ? { texto: 'Em execução', tone: 'ok' } : { texto: 'Contrato', tone: 'warn' };
}
/** Venda que ainda está em alguma etapa (não entregue, inativa nem perdida). */
export const emAndamento = (v: Pick<Venda, 'etapa' | 'is_active' | 'delivered_at' | 'encerrada_em'>) =>
  !v.delivered_at && !v.encerrada_em && (v.is_active || !firmada(v));

export const dataBR = (s?: string | null) => (s ? s.slice(0, 10).split('-').reverse().join('/') : '');
export const nomeMes = (mes: string) => `${MONTHS[Number(mes.slice(5, 7)) - 1]}/${mes.slice(2, 4)}`;

const MAX_MESES = 60;
/** Primeiro dia de cada mês entre as datas, inclusive. Vazio quando o período é inválido. */
export function mesesDoPeriodo(inicio: string, fim: string): string[] {
  if (!inicio || !fim || fim < inicio) return [];
  const out: string[] = [];
  let [a, m] = inicio.split('-').map(Number);
  for (; out.length < MAX_MESES; m === 12 ? (a++, (m = 1)) : m++) {
    const mes = `${a}-${String(m).padStart(2, '0')}-01`;
    if (mes.slice(0, 7) > fim.slice(0, 7)) break;
    out.push(mes);
  }
  return out;
}
export const FERIAS = ['01', '07'];

/** Divide o total em partes iguais; a sobra vai para os primeiros meses (inteiros) ou para o último (com decimais). */
export function dividir(total: number, meses: string[]): Record<string, number> {
  const n = meses.length;
  if (!n || !(total > 0)) return {};
  if (Number.isInteger(total)) {
    const base = Math.floor(total / n), resto = total - base * n;
    return Object.fromEntries(meses.map((m, i) => [m, base + (i < resto ? 1 : 0)]));
  }
  const base = Math.floor((total * 100) / n) / 100;
  return Object.fromEntries(meses.map((m, i) => [m, i < n - 1 ? base : Math.round((total - base * (n - 1)) * 100) / 100]));
}

export interface ItemForm {
  chave: string; id?: string; product_type: string; unit: string; quantidade: string; preco: string; notes: string | null;
  meses: Record<string, string>;
  /** Divisão automática: acompanha o total e o período até alguém digitar um mês. */
  auto: boolean;
  usado: number;
}
export interface FormVenda {
  name: string; forma: string; etapa: Etapa; canal: string; cliente_id: string;
  /** Preenchido quando o cliente ainda não está no cadastro. */
  clienteNovo: { nome: string; documento: string; municipio: string; uf: string } | null;
  numero: string; assinado_em: string; chamada: string; radar_chamada_id: string | null; prazo_resposta: string;
  start_date: string; end_date: string; valor: string; description: string; ferias: boolean; itens: ItemForm[];
}

let seq = 0;
export const itemVazio = (o: Partial<ItemForm> = {}): ItemForm => ({ chave: `n${++seq}`, product_type: '', unit: 'kg', quantidade: '', preco: '', notes: null, meses: {}, auto: true, usado: 0, ...o });
export const vendaVazia = (): FormVenda => ({
  name: '', forma: 'Contrato', etapa: 'demanda', canal: '', cliente_id: '', clienteNovo: null, numero: '', assinado_em: '', chamada: '', radar_chamada_id: null,
  prazo_resposta: '', start_date: '', end_date: '', valor: '', description: '', ferias: false, itens: [itemVazio()],
});

export const numero = (s: string) => (s.trim() ? parseNumberBR(s) : 0) ?? NaN;
export const texto = (n: number) => String(Math.round(n * 1e6) / 1e6).replace('.', ',');
const bate = (a: number, b: number) => Math.abs(a - b) <= 0.005;
export const totalItens = (itens: ItemForm[]) => itens.reduce((s, i) => s + (numero(i.quantidade) * numero(i.preco) || 0), 0);

/** Soma só os meses dentro do período: o que ficou fora não será gravado. */
export const somaMeses = (i: ItemForm, meses: string[]) => meses.reduce((s, m) => s + (numero(i.meses[m] ?? '') || 0), 0);

export const mesesParaDividir = (f: Pick<FormVenda, 'start_date' | 'end_date' | 'ferias'>) => {
  const todos = mesesDoPeriodo(f.start_date, f.end_date);
  const aulas = f.ferias ? todos.filter((m) => !FERIAS.includes(m.slice(5, 7))) : todos;
  return aulas.length ? aulas : todos;
};
export const redividir = (i: ItemForm, f: Pick<FormVenda, 'start_date' | 'end_date' | 'ferias'>): ItemForm => ({
  ...i, auto: true, meses: Object.fromEntries(Object.entries(dividir(numero(i.quantidade), mesesParaDividir(f))).map(([m, q]) => [m, texto(q)])),
});
/** Refaz as divisões automáticas depois de mudar total, período ou férias. */
export const comDivisao = (f: FormVenda): FormVenda => ({ ...f, itens: f.itens.map((i) => (i.auto ? redividir(i, f) : i)) });

export type ItemBanco = Tables<'contract_products'> & { contract_product_months: { mes: string; quantity: number }[];
  contract_product_members?: { member_id: string; contract_product_member_months: { mes: string; quantity: number }[] }[];
};

export function formDaVenda(v: Venda, itens: ItemBanco[]): FormVenda {
  const lista = itens.map((i) => itemVazio({
    id: i.id, product_type: i.product_type, unit: i.unit, quantidade: texto(Number(i.quantity)), preco: texto(Number(i.value_per_unit)), notes: i.notes,
    usado: Number(i.used_quantity || 0), auto: false, meses: Object.fromEntries(i.contract_product_months.map((m) => [m.mes, texto(Number(m.quantity))])),
  }));
  // Valor igual à soma continua acompanhando os itens; diferente é o do documento e fica como está
  const segueSoma = v.total_value == null || (lista.length > 0 && bate(Number(v.total_value), totalItens(lista)));
  return {
    name: v.name, forma: v.forma, etapa: v.etapa as Etapa, canal: v.canal ?? '', cliente_id: v.cliente_id ?? '', clienteNovo: null, numero: v.numero ?? '', assinado_em: v.assinado_em ?? '',
    chamada: v.chamada ?? '', radar_chamada_id: v.radar_chamada_id, prazo_resposta: v.prazo_resposta ?? '', start_date: v.start_date ?? '', end_date: v.end_date ?? '',
    valor: segueSoma ? '' : texto(Number(v.total_value)), description: v.description ?? '', ferias: v.canal === 'PNAE', itens: lista,
  };
}

/** Primeiro problema que impede gravar, ou null. `antiga`: contrato que já existia pode seguir sem cliente e sem itens. */
export function erroDaVenda(f: FormVenda, antiga: boolean): string | null {
  if (!antiga && !f.cliente_id && !f.clienteNovo) return 'Escolha o cliente.';
  if (f.clienteNovo && f.clienteNovo.nome.trim().length < 2) return 'Informe o nome do cliente novo.';
  if (f.clienteNovo && normalizarDocumento(f.clienteNovo.documento) && !tipoDocumento(f.clienteNovo.documento)) return 'CPF ou CNPJ do cliente inválido. Confira os números.';
  if (!antiga && firmada(f) && !f.numero.trim()) return 'Informe o número do documento assinado.';
  if (f.start_date && f.end_date && f.end_date < f.start_date) return 'A data de fim é antes da data de início.';
  const meses = mesesDoPeriodo(f.start_date, f.end_date);
  if (meses.length === MAX_MESES) return 'O período passa de 5 anos. Confira as datas.';
  if (Number.isNaN(numero(f.valor)) || numero(f.valor) < 0) return 'Valor do documento inválido.';
  if (!f.itens.length && !antiga) return 'Adicione pelo menos um item.';
  const vistos = new Set<string>();
  for (const [n, i] of f.itens.entries()) {
    if (!i.product_type) return `Escolha o produto do item ${n + 1}.`;
    const q = numero(i.quantidade), p = numero(i.preco), k = productKey(i.product_type, i.unit);
    if (!(q > 0)) return `Informe a quantidade de ${i.product_type}.`;
    if (Number.isNaN(p) || p < 0) return `Preço inválido em ${i.product_type}.`;
    // Preço zerado de contrato antigo não trava a edição
    if (!i.id && p === 0 && f.forma !== 'Cotação' && f.etapa !== 'demanda') return `Informe o preço de ${i.product_type}.`;
    if (q < i.usado) return `${i.product_type} já tem ${texto(i.usado)} ${i.unit} entregues. A quantidade não pode ser menor.`;
    if (vistos.has(k) && !i.id) return `${i.product_type} aparece mais de uma vez. Junte em um só item.`;
    vistos.add(k);
    if (meses.some((m) => { const x = numero(i.meses[m] ?? ''); return Number.isNaN(x) || x < 0; })) return `Há um mês com quantidade inválida em ${i.product_type}.`;
    const temMeses = Object.values(i.meses).some((x) => numero(x) !== 0);
    if (temMeses && !meses.length) return 'Informe o início e o fim das entregas para guardar as quantidades por mês.';
    if (temMeses && !bate(somaMeses(i, meses), q)) return `A soma dos meses de ${i.product_type} é ${texto(somaMeses(i, meses))} e o total é ${texto(q)}. Ajuste ou clique em Dividir por igual.`;
  }
  return null;
}

export function vendaParaGravar(f: FormVenda, nomeCliente: string) {
  const t = (s: string) => s.trim() || null;
  const novo = f.clienteNovo;
  const cliente = novo ? novo.nome.trim() : nomeCliente;
  const meses = mesesDoPeriodo(f.start_date, f.end_date);
  return {
    dados: {
      name: f.name.trim() || [[f.forma === 'Contrato' ? f.canal || 'Venda' : f.forma, f.numero.trim()].filter(Boolean).join(' '), cliente].filter(Boolean).join(' · '),
      forma: f.forma, etapa: f.etapa, canal: t(f.canal), cliente_id: novo ? null : t(f.cliente_id), numero: t(f.numero), assinado_em: t(f.assinado_em), chamada: t(f.chamada),
      radar_chamada_id: f.radar_chamada_id, prazo_resposta: t(f.prazo_resposta), start_date: t(f.start_date), end_date: t(f.end_date), description: t(f.description),
      total_value: f.valor.trim() ? numero(f.valor) : null,
      ...(novo ? { cliente_novo: { ...novo, nome: novo.nome.trim(), documento: normalizarDocumento(novo.documento) } } : {}),
    },
    itens: f.itens.map((i) => ({
      id: i.id ?? null, product_type: i.product_type, unit: i.unit, quantity: numero(i.quantidade), value_per_unit: numero(i.preco), notes: i.notes,
      meses: Object.fromEntries(meses.map((m) => [m, numero(i.meses[m] ?? '')]).filter(([, q]) => (q as number) > 0)),
    })),
  };
}

export interface MesProduto { product_type: string; unit: string | null; mes: string; quantidade: number }
export interface Cobertura { pedido: number; coberto: number; faltas: { mes: string; falta: number }[]; semMeses: boolean }

/** Quanto da venda a previsão de produção cobre, mês a mês, depois de descontar o que já foi vendido em outros contratos. */
export function cobertura(itens: { product_type: string; unit: string; meses: { mes: string; quantity: number }[] }[], plano: MesProduto[], vendido: MesProduto[]): Cobertura[] {
  const chave = (m: { product_type: string; unit: string | null }, mes: string) => `${productKey(m.product_type, m.unit || 'kg')}|${mes}`;
  const livre = new Map<string, number>();
  for (const p of plano) livre.set(chave(p, p.mes), (livre.get(chave(p, p.mes)) ?? 0) + p.quantidade);
  for (const v of vendido) livre.set(chave(v, v.mes), (livre.get(chave(v, v.mes)) ?? 0) - v.quantidade);
  return itens.map((i) => {
    const r: Cobertura = { pedido: 0, coberto: 0, faltas: [], semMeses: !i.meses.length };
    for (const { mes, quantity } of i.meses) {
      const k = chave(i, mes), usa = Math.min(quantity, Math.max(0, livre.get(k) ?? 0));
      livre.set(k, (livre.get(k) ?? 0) - usa);
      r.pedido += quantity;
      r.coberto += usa;
      if (quantity - usa > 0.005) r.faltas.push({ mes, falta: quantity - usa });
    }
    return r;
  });
}

interface ItemChamada { produto?: string | null; descricao?: string | null; unidade?: string | null; volume_demanda?: number | null; volume_sugerido?: number | null; preco: number | null }
interface ChamadaRadar { id: string; numero: string | null; orgao: string | null; cnpj_comprador: string | null; municipio: string | null; uf: string | null; prazo_final: string | null; objeto: string | null }

/** Demanda a partir de uma chamada do Radar: só os itens que a cooperativa produz. */
export function vendaDaChamada(c: ChamadaRadar, itens: ItemChamada[], clientes: { id: string; nome: string; documento: string | null }[], produtos: { name: string; unit: string }[]): { form: FormVenda; fora: string[] } {
  const doc = tipoDocumento(c.cnpj_comprador) ? normalizarDocumento(c.cnpj_comprador) : '';
  const cliente = (doc && clientes.find((x) => normalizarDocumento(x.documento) === doc)) || clientes.find((x) => c.orgao && norm(x.nome) === norm(c.orgao) && (!doc || !normalizarDocumento(x.documento)));
  const fora: string[] = [];
  const mapa = new Map<string, { nome: string; unit: string; q: number; preco: number | null }>();
  for (const i of itens) {
    const q = Number(i.volume_sugerido) > 0 ? Number(i.volume_sugerido) : Number(i.volume_demanda) || 0;
    if (!i.produto) { fora.push(i.descricao || 'Item sem descrição'); continue; }
    const mesmos = produtos.filter((p) => norm(p.name) === norm(i.produto));
    const cat = mesmos.find((p) => normalizeUnit(p.unit) === normalizeUnit(i.unidade));
    const unit = cat?.unit ?? (normalizeUnit(i.unidade) || mesmos[0]?.unit || 'kg');
    const nome = cat?.name ?? mesmos[0]?.name ?? i.produto, k = productKey(nome, unit), ja = mapa.get(k);
    if (ja) { // mesmo produto em duas linhas do edital: soma, com preço médio
      ja.preco = ja.preco && i.preco && ja.q + q > 0 ? (ja.preco * ja.q + i.preco * q) / (ja.q + q) : ja.preco ?? i.preco;
      ja.q += q;
    } else mapa.set(k, { nome, unit, q, preco: i.preco });
  }
  const lista = [...mapa.values()].map((i) => itemVazio({ product_type: i.nome, unit: i.unit, quantidade: i.q ? texto(i.q) : '', preco: i.preco ? texto(Math.round(i.preco * 100) / 100) : '' }));
  return {
    fora,
    form: {
      ...vendaVazia(), canal: 'PNAE', ferias: true, radar_chamada_id: c.id, chamada: c.numero ?? '', prazo_resposta: c.prazo_final?.slice(0, 10) ?? '', cliente_id: cliente ? cliente.id : '',
      clienteNovo: cliente ? null : { nome: c.orgao ?? '', documento: doc, municipio: c.municipio ?? '', uf: c.uf ?? '' }, description: c.objeto ?? '', itens: lista.length ? lista : [itemVazio()],
    },
  };
}
