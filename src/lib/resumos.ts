// Contas dos resumos de produtores e de vendas.
import { saldoDoAno, type Alocado, type PlanoMes, type Produtor } from './alocacao';
import { canalDe, emAndamento, firmada, type Venda } from './vendas';
import { formatProductLabel, normalizeUnit, productKey } from '@/utils/productKey';

export interface ProdutoRef { name: string; unit: string; price_per_unit: number | null }
export interface LinhaProduto { chave: string; nome: string; unit: string; produtores: number; previsto: number[]; livre: number[]; total: number; preco: number }
export interface LinhaProdutor { id: string; nome: string; matricula: number | string | null; principal: string; volumes: Volume[]; valor: number; semPreco: boolean }
export interface Volume { unit: string; q: number }

const soma = (l: number[]) => l.reduce((s, n) => s + n, 0);
/** Unidades diferentes não se somam: devolve um total por unidade, kg primeiro. */
export function porUnidade(l: { unit: string; q: number }[]): Volume[] {
  const m = new Map<string, number>();
  for (const x of l) if (x.q > 0) { const u = normalizeUnit(x.unit) || 'un'; m.set(u, (m.get(u) ?? 0) + x.q); }
  return [...m].map(([unit, q]) => ({ unit, q })).sort((a, b) => Number(b.unit === 'kg') - Number(a.unit === 'kg') || b.q - a.q);
}
export const quantidade = (q: number, unit: string) => `${q.toLocaleString('pt-BR', { maximumFractionDigits: q < 100 ? 1 : 0 })} ${unit}`;

export function resumoProdutores(plano: PlanoMes[], alocados: Alocado[], produtores: Produtor[], produtos: ProdutoRef[]) {
  const ativos = new Map(produtores.filter((p) => p.status === 'active').map((p) => [p.id, p]));
  const precos = new Map(produtos.map((p) => [productKey(p.name, p.unit), Number(p.price_per_unit) || 0]));
  const linhas: LinhaProduto[] = saldoDoAno(plano.filter((p) => ativos.has(p.member_id)), alocados, new Map()).map((l) => ({
    chave: l.chave, nome: l.produto, unit: l.unit, produtores: l.produtores.filter((p) => soma(p.previsto) > 0).length, previsto: l.previsto,
    livre: l.previsto.map((q, m) => Math.max(0, q - l.comprometido[m])), total: soma(l.previsto), preco: precos.get(l.chave) ?? 0,
  })).filter((l) => l.total > 0).sort((a, b) => b.total - a.total);

  const itens = new Map<string, Map<string, { nome: string; unit: string; q: number; preco: number }>>();
  for (const p of plano) {
    const q = Number(p.estimated_quantity) || 0;
    if (!(q > 0) || !ativos.has(p.member_id)) continue;
    const c = productKey(p.product_type, p.unit), dele = itens.get(p.member_id) ?? new Map();
    const x = dele.get(c) ?? { nome: p.product_type, unit: p.unit ?? '', q: 0, preco: precos.get(c) ?? 0 };
    x.q += q; dele.set(c, x); itens.set(p.member_id, dele);
  }
  const maiores: LinhaProdutor[] = [...itens].map(([id, m]) => {
    const l = [...m.values()].sort((a, b) => b.q * b.preco - a.q * a.preco || b.q - a.q), p = ativos.get(id)!;
    return { id, nome: p.name, matricula: p.registration_number, principal: formatProductLabel(l[0].nome, l[0].unit), volumes: porUnidade(l), valor: soma(l.map((x) => x.q * x.preco)), semPreco: l.some((x) => !x.preco) };
  }).sort((a, b) => b.valor - a.valor || (b.volumes[0]?.q ?? 0) - (a.volumes[0]?.q ?? 0));
  return { ativos: ativos.size, comProducao: itens.size, linhas, maiores };
}

export interface ItemVendido { contract_id: string; quantity: number; used_quantity: number; value_per_unit: number }
export interface Entrega { data: string; quantidade: number; item: { product_type: string; unit: string; value_per_unit: number; contract_id: string } }
export interface LinhaContrato { id: string; nome: string; canal: string; valor: number; entregue: number }
export interface LinhaVendido { chave: string; nome: string; unit: string; q: number; valor: number; canal: string }

export function resumoVendas(vendas: Venda[], itens: ItemVendido[], entregas: Entrega[], ano: number) {
  const canalPorId = new Map(vendas.map((v) => [v.id, canalDe(v)]));
  const total = new Map<string, number>(), entregue = new Map<string, number>();
  for (const i of itens) {
    total.set(i.contract_id, (total.get(i.contract_id) ?? 0) + Number(i.quantity) * Number(i.value_per_unit));
    entregue.set(i.contract_id, (entregue.get(i.contract_id) ?? 0) + Number(i.used_quantity) * Number(i.value_per_unit));
  }
  const valorDe = (v: Venda) => total.get(v.id) || Number(v.total_value) || 0;
  const andamento = vendas.filter(emAndamento);
  const contratos: LinhaContrato[] = andamento.filter(firmada).map((v) => ({ id: v.id, nome: v.name, canal: canalDe(v), valor: valorDe(v), entregue: entregue.get(v.id) ?? 0 })).sort((a, b) => b.valor - a.valor);
  const negociacao = andamento.filter((v) => !firmada(v));

  const doAno = entregas.filter((e) => e.data.startsWith(String(ano)) && e.quantidade > 0);
  const meses = Array<number>(12).fill(0), canais = new Map<string, number>(), prod = new Map<string, LinhaVendido & { por: Map<string, number> }>();
  for (const e of doAno) {
    const valor = e.quantidade * Number(e.item.value_per_unit), canal = canalPorId.get(e.item.contract_id) ?? 'Outro', c = productKey(e.item.product_type, e.item.unit);
    meses[Number(e.data.slice(5, 7)) - 1] += valor;
    canais.set(canal, (canais.get(canal) ?? 0) + valor);
    const p = prod.get(c) ?? { chave: c, nome: e.item.product_type, unit: normalizeUnit(e.item.unit), q: 0, valor: 0, canal: '', por: new Map() };
    p.q += e.quantidade; p.valor += valor; p.por.set(canal, (p.por.get(canal) ?? 0) + valor); prod.set(c, p);
  }
  return {
    contratos, valorContratos: soma(contratos.map((c) => c.valor)), negociacao: negociacao.length, valorNegociacao: soma(negociacao.map(valorDe)),
    meses, entregueNoAno: soma(meses), volumes: porUnidade(doAno.map((e) => ({ unit: e.item.unit, q: e.quantidade }))),
    canais: [...canais].map(([canal, valor]) => ({ canal, valor })).sort((a, b) => b.valor - a.valor),
    produtos: [...prod.values()].map(({ por, ...p }) => ({ ...p, canal: [...por].sort((a, b) => b[1] - a[1])[0][0] })).sort((a, b) => b.valor - a.valor),
  };
}
