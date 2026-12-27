// Alocação de produtores: saldo livre, divisão automática e regras da CAF e do limite do PNAE.
// As mesmas regras são conferidas no banco por salvar_alocacao (supabase/novo-banco/04-alocacao.sql).
import { normalizeProductName as norm, productKey } from '@/utils/productKey';
import { cafStatus } from './memberList';
import { nomeMes, numero, texto } from './vendas';

/** Limite de venda ao PNAE por CAF, por ano e por entidade compradora. */
export const LIMITE_PNAE = 40000;
const REGULADOS = ['PNAE', 'PAA'];
const FOLGA = 0.005;

export interface Produtor { id: string; name: string; registration_number: number | string | null; status: string; caf_dap_number: string | null; caf_valid_until: string | null }
export interface PlanoMes { member_id: string; product_type: string; unit: string | null; year: number; month: number; estimated_quantity: number }
/** Quantidade já indicada para um produtor, em qualquer venda. */
export interface Alocado {
  venda_id: string; venda: string; cliente_id: string | null; canal: string; item_id: string; product_type: string; unit: string; preco: number;
  member_id: string; mes: string; quantidade: number;
}
export interface ItemVenda { id: string; product_type: string; unit: string; preco: number; meses: Record<string, number> }
/** item → produtor → mês → texto digitado */
export type Rascunho = Record<string, Record<string, Record<string, string>>>;

export const chaveDe = (p: { product_type: string; unit: string | null }) => productKey(p.product_type, p.unit || 'kg');
export const mesDe = (ano: number, mes: number) => `${ano}-${String(mes).padStart(2, '0')}-01`;
const k = (membro: string, chave: string, mes: string) => `${membro}|${chave}|${mes}`;

export const cafPendente = (p: Pick<Produtor, 'caf_dap_number' | 'caf_valid_until'>, hoje: string) => ['sem_numero', 'vencida'].includes(cafStatus(p, hoje).code);

/** Motivo que impede o produtor de entrar (ou aumentar) na venda, ou null. */
export function impedimento(p: Produtor, canal: string, hoje: string): string | null {
  if (p.status !== 'active') return 'Inativo';
  if (REGULADOS.includes(canal) && cafPendente(p, hoje)) return `CAF pendente: não pode vender ao ${canal}`;
  return null;
}

/** Previsão menos o comprometido, por produtor, produto e mês. Pode ficar negativo se a previsão baixou depois. */
export function saldoLivre(plano: PlanoMes[], alocados: Alocado[]): Map<string, number> {
  const livre = new Map<string, number>();
  const soma = (c: string, q: number) => livre.set(c, (livre.get(c) ?? 0) + q);
  for (const p of plano) soma(k(p.member_id, chaveDe(p), mesDe(p.year, p.month)), Number(p.estimated_quantity) || 0);
  for (const a of alocados) soma(k(a.member_id, chaveDe(a), a.mes), -a.quantidade);
  return livre;
}

export const valorDe = (r: Rascunho, item: string, membro: string, mes: string) => numero(r[item]?.[membro]?.[mes] ?? '');
const valido = (n: number) => (Number.isFinite(n) && n > 0 ? n : 0);

/** Quanto o produtor ainda pode entregar neste item e mês. `livre` já desconta as outras vendas; aqui saem os outros itens iguais desta. */
export function disponivel(livre: Map<string, number>, r: Rascunho, itens: ItemVenda[], item: ItemVenda, membro: string, mes: string): number {
  const outros = itens.filter((i) => i.id !== item.id && chaveDe(i) === chaveDe(item)).reduce((s, i) => s + valido(valorDe(r, i.id, membro, mes)), 0);
  return Math.max(0, (livre.get(k(membro, chaveDe(item), mes)) ?? 0) - outros);
}

export const alocadoNoMes = (r: Rascunho, item: string, mes: string) => Object.keys(r[item] ?? {}).reduce((s, m) => s + valido(valorDe(r, item, m, mes)), 0);

/** Parte do item que já tem produtor, de 0 a 1, contando no máximo o pedido de cada mês. */
export function coberturaItem(r: Rascunho, item: ItemVenda): number {
  let pedido = 0, coberto = 0;
  for (const [mes, q] of Object.entries(item.meses)) { pedido += q; coberto += Math.min(q, alocadoNoMes(r, item.id, mes)); }
  return pedido ? coberto / pedido : 0;
}

/** Divide o pedido na proporção do que cada um tem disponível, sem passar do disponível de ninguém. */
export function repartir(pedido: number, produtores: { id: string; livre: number }[]): Record<string, number> {
  const f = Number.isInteger(pedido) ? 1 : 100; // inteiros continuam inteiros; com vírgula, vai até centésimos
  const alvo = Math.round(pedido * f);
  const cs = produtores.map((p) => ({ id: p.id, a: Math.floor(p.livre * f + 1e-6), g: 0 })).filter((c) => c.a > 0);
  const tem = cs.reduce((s, c) => s + c.a, 0);
  if (!tem || alvo <= 0) return {};
  for (const c of cs) c.g = tem <= alvo ? c.a : Math.floor((alvo * c.a) / tem);
  let resto = Math.min(alvo, tem) - cs.reduce((s, c) => s + c.g, 0);
  for (const c of [...cs].sort((x, y) => (y.a - y.g) - (x.a - x.g))) {
    if (resto <= 0) break;
    const mais = Math.min(1, resto, c.a - c.g);
    c.g += mais; resto -= mais;
  }
  return Object.fromEntries(cs.filter((c) => c.g > 0).map((c) => [c.id, c.g / f]));
}

/** Refaz a divisão de um item entre os produtores liberados. */
export function sugerir(r: Rascunho, itens: ItemVenda[], item: ItemVenda, produtores: string[], livre: Map<string, number>): Rascunho {
  const novo: Record<string, Record<string, string>> = {};
  for (const [mes, q] of Object.entries(item.meses)) {
    const parte = repartir(q, produtores.map((id) => ({ id, livre: disponivel(livre, r, itens, item, id, mes) })));
    for (const [id, v] of Object.entries(parte)) (novo[id] ??= {})[mes] = texto(v);
  }
  return { ...r, [item.id]: novo };
}

/** Primeiro problema que impede gravar, ou null. `antes` é o que está gravado: manter ou reduzir sempre pode. */
export function erroDaAlocacao(r: Rascunho, antes: Rascunho, itens: ItemVenda[], livre: Map<string, number>, produtores: Map<string, Produtor>, canal: string, hoje: string): string | null {
  for (const item of itens) {
    for (const [id, meses] of Object.entries(r[item.id] ?? {})) {
      const p = produtores.get(id), nome = p?.name ?? 'Produtor';
      for (const mes of Object.keys(meses)) {
        const v = valorDe(r, item.id, id, mes);
        if (!Number.isFinite(v) || v < 0) return `Quantidade inválida para ${nome} em ${nomeMes(mes)}.`;
        if (v <= valido(valorDe(antes, item.id, id, mes)) + FOLGA) continue;
        const motivo = p && impedimento(p, canal, hoje);
        if (motivo) return `${nome}: ${motivo}.`;
        const d = disponivel(livre, r, itens, item, id, mes);
        if (v > d + FOLGA) return `${nome} só tem ${texto(d)} ${item.unit} livres de ${item.product_type} em ${nomeMes(mes)}.`;
      }
    }
    const meses = new Set([...Object.keys(item.meses), ...Object.values(r[item.id] ?? {}).flatMap((m) => Object.keys(m))]);
    for (const mes of [...meses].sort()) {
      const soma = alocadoNoMes(r, item.id, mes), pedido = item.meses[mes] ?? 0;
      if (soma > pedido + FOLGA) return `Os produtores de ${item.product_type} somam ${texto(soma)} em ${nomeMes(mes)}, e a venda tem ${texto(pedido)}.`;
    }
  }
  return null;
}

/** Itens sem quantidade por mês mantêm os produtores já indicados; nos demais, só entra quem tem quantidade. */
export function alocacaoParaGravar(r: Rascunho, itens: ItemVenda[]) {
  return itens.flatMap((i) => Object.entries(r[i.id] ?? {}).map(([member_id, meses]) => ({
    contract_product_id: i.id, member_id,
    meses: Object.fromEntries(Object.keys(meses).map((m) => [m, valorDe(r, i.id, member_id, m)]).filter(([, q]) => (q as number) > 0)) as Record<string, number>,
  })).filter((a) => Object.keys(a.meses).length || !Object.keys(i.meses).length));
}

export interface AvisoLimite { caf: string; ano: number; total: number; nomes: string[]; produtores: string[] }
/** CAFs que passam do limite anual do PNAE com este comprador, somando as outras vendas. Só avisa. */
export function acimaDoLimite(r: Rascunho, itens: ItemVenda[], venda: { id: string; cliente_id: string | null; canal: string }, alocados: Alocado[], produtores: Map<string, Produtor>): AvisoLimite[] {
  if (venda.canal !== 'PNAE') return [];
  const g = new Map<string, AvisoLimite>();
  const soma = (id: string, mes: string, valor: number) => {
    const p = produtores.get(id);
    if (!p || !(valor > 0)) return;
    const caf = p.caf_dap_number?.trim().toUpperCase() || p.name, ano = Number(mes.slice(0, 4)), c = `${caf}|${ano}`;
    const x = g.get(c) ?? { caf, ano, total: 0, nomes: [], produtores: [] };
    x.total += valor;
    if (!x.produtores.includes(id)) { x.produtores.push(id); x.nomes.push(p.name); }
    g.set(c, x);
  };
  for (const i of itens) for (const [id, meses] of Object.entries(r[i.id] ?? {})) for (const mes of Object.keys(meses)) soma(id, mes, valido(valorDe(r, i.id, id, mes)) * i.preco);
  const daqui = new Set(g.keys());
  for (const a of alocados) if (a.venda_id !== venda.id && a.canal === 'PNAE' && venda.cliente_id && a.cliente_id === venda.cliente_id) soma(a.member_id, a.mes, a.quantidade * a.preco);
  return [...g].filter(([c, x]) => daqui.has(c) && x.total > LIMITE_PNAE + FOLGA).map(([, x]) => x);
}

// ---- Saldo do ano ----
export interface LinhaSaldo { chave: string; produto: string; unit: string; previsto: number[]; comprometido: number[]; produtores: { id: string; nome: string; previsto: number[]; comprometido: number[] }[] }
const zeros = () => Array<number>(12).fill(0);
export function saldoDoAno(plano: PlanoMes[], alocados: Alocado[], nomes: Map<string, string>): LinhaSaldo[] {
  const linhas = new Map<string, LinhaSaldo>();
  const soma = (p: { member_id: string; product_type: string; unit: string | null }, mes: number, q: number, campo: 'previsto' | 'comprometido') => {
    if (!(q > 0)) return;
    const chave = chaveDe(p);
    const l = linhas.get(chave) ?? { chave, produto: p.product_type, unit: chave.split('|')[1], previsto: zeros(), comprometido: zeros(), produtores: [] };
    linhas.set(chave, l);
    let m = l.produtores.find((x) => x.id === p.member_id);
    if (!m) l.produtores.push((m = { id: p.member_id, nome: nomes.get(p.member_id) ?? 'Produtor', previsto: zeros(), comprometido: zeros() }));
    l[campo][mes] += q; m[campo][mes] += q;
  };
  for (const p of plano) soma(p, p.month - 1, Number(p.estimated_quantity) || 0, 'previsto');
  for (const a of alocados) soma(a, Number(a.mes.slice(5, 7)) - 1, a.quantidade, 'comprometido');
  const pt = (a: string, b: string) => a.localeCompare(b, 'pt-BR');
  return [...linhas.values()].map((l) => ({ ...l, produtores: l.produtores.sort((a, b) => pt(a.nome, b.nome)) })).sort((a, b) => pt(a.produto, b.produto));
}

// ---- Entregas do mês ----
export interface PedidoMes { venda_id: string; venda: string; cliente: string; item_id: string; product_type: string; unit: string; quantidade: number }
export interface Entregue { item_id: string; member_id: string | null; nome: string | null; quantidade: number }
export interface EntregaVenda extends PedidoMes { alocado: number; entregue: number; produtores: { id: string; nome: string; quantidade: number; entregue: number }[]; situacao: { texto: string; tone: 'ok' | 'warn' | 'bad' | 'neutral' } }

export function entregasDoMes(mes: string, hoje: string, pedidos: PedidoMes[], alocados: Alocado[], entregues: Entregue[], nomes: Map<string, string>): EntregaVenda[] {
  const passou = mes.slice(0, 7) < hoje.slice(0, 7), atual = mes.slice(0, 7) === hoje.slice(0, 7);
  const fmt = (n: number) => n.toLocaleString('pt-BR', { maximumFractionDigits: 2 });
  return pedidos.map((p) => {
    const produtores = alocados.filter((a) => a.item_id === p.item_id && a.mes === mes).map((a) => ({ id: a.member_id, nome: nomes.get(a.member_id) ?? 'Produtor', quantidade: a.quantidade, entregue: 0 }));
    let entregue = 0;
    for (const e of entregues.filter((x) => x.item_id === p.item_id)) {
      entregue += e.quantidade;
      // Entrega que saiu do estoque guarda só o nome; nome repetido não é atribuído a ninguém
      const iguais = produtores.filter((x) => (e.member_id ? x.id === e.member_id : !!e.nome && norm(x.nome) === norm(e.nome)));
      if (iguais.length === 1) iguais[0].entregue += e.quantidade;
    }
    const alocado = produtores.reduce((s, x) => s + x.quantidade, 0), falta = p.quantidade - alocado;
    const situacao: EntregaVenda['situacao'] = entregue >= p.quantidade - FOLGA ? { texto: 'Entregue', tone: 'ok' }
      : passou ? { texto: entregue > 0 ? 'Entregue em parte' : 'Sem entrega registrada', tone: 'bad' }
      : falta > FOLGA ? { texto: `Falta indicar ${fmt(falta)} ${p.unit}`, tone: 'bad' }
      : entregue > 0 ? { texto: 'Entregue em parte', tone: 'warn' }
      : { texto: atual ? 'Programada' : 'Prevista', tone: 'neutral' };
    return { ...p, alocado, entregue, produtores: produtores.sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR')), situacao };
  });
}
