// Do documento lido pela IA até a venda preenchida, com a conferência das contas.
import { normalizarDocumento, tipoDocumento } from './documento';
import { itemVazio, texto, vendaVazia, type FormVenda, type ItemForm } from './vendas';
import { normalizeProductName as norm, normalizeUnit } from '@/utils/productKey';

export interface ItemLido { produto: string; unidade: string; quantidade: number; preco: number; total: number }
export interface Leitura {
  programa: string; contratante: string; cnpj: string; municipio: string; uf: string; numero: string; chamada: string; assinado_em: string; prazo_resposta: string;
  inicio: string; fim: string; contratada: string; valor: number; cronograma: string; observacoes: string; itens: ItemLido[];
}
/** O que o documento diz de cada item, pela chave do item no formulário. */
export interface Conferencia { itens: Record<string, ItemLido>; contratada: string; cronograma: string; observacoes: string; escaneado: boolean }
interface Produto { name: string; unit: string }

function distancia(a: string, b: string): number {
  let ant = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const lin = [i];
    for (let j = 1; j <= b.length; j++) lin[j] = Math.min(ant[j] + 1, lin[j - 1] + 1, ant[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    ant = lin;
  }
  return ant[b.length];
}

/** Produto do cadastro: nome igual, um começa com o outro, ou poucas letras de diferença. Na dúvida entre dois, nenhum. */
export function casarProduto<T extends Produto>(nome: string, unidade: string, produtos: T[]): T | null {
  const n = norm(nome), u = normalizeUnit(unidade);
  if (n.length < 3) return null;
  const nota = (p: Produto) => {
    const x = norm(p.name);
    if (x === n) return 3;
    if (Math.min(x.length, n.length) >= 4 && (x.startsWith(`${n} `) || n.startsWith(`${x} `) || n.startsWith(`${x},`))) return 2;
    return distancia(x, n) <= Math.min(2, Math.floor(Math.min(x.length, n.length) / 4)) ? 1 : 0;
  };
  const notas = produtos.map((p) => ({ p, s: nota(p) })), melhor = Math.max(0, ...notas.map((x) => x.s));
  if (!melhor) return null;
  const iguais = notas.filter((x) => x.s === melhor).map((x) => x.p), daUnidade = iguais.filter((p) => normalizeUnit(p.unit) === u);
  const lista = daUnidade.length ? daUnidade : iguais;
  return new Set(lista.map((p) => norm(p.name))).size === 1 && (daUnidade.length > 0 || lista.length === 1) ? lista[0] : null;
}

const canal = (p: string) => (/pnae|escolar/i.test(p) ? 'PNAE' : /paa|aquisi[cç][aã]o de alimentos/i.test(p) ? 'PAA' : /institucional/i.test(p) ? 'Institucional' : /privad/i.test(p) ? 'Privado' : '');

export function vendaDaLeitura(l: Leitura, forma: string, clientes: { id: string; nome: string; documento: string | null }[], produtos: Produto[], escaneado: boolean): { form: FormVenda; conferencia: Conferencia } {
  const doc = tipoDocumento(l.cnpj) ? normalizarDocumento(l.cnpj) : '';
  const cliente = (doc && clientes.find((c) => normalizarDocumento(c.documento) === doc)) || clientes.find((c) => l.contratante && norm(c.nome) === norm(l.contratante) && (!doc || !normalizarDocumento(c.documento)));
  const cotacao = forma === 'Cotação', itens: Record<string, ItemLido> = {};
  const lista: ItemForm[] = l.itens.map((i) => {
    const p = casarProduto(i.produto, i.unidade, produtos);
    const item = itemVazio({ product_type: p?.name ?? '', unit: p?.unit ?? (normalizeUnit(i.unidade) || 'kg'), quantidade: i.quantidade ? texto(i.quantidade) : '', preco: i.preco ? texto(i.preco) : '' });
    itens[item.chave] = i;
    return item;
  });
  const soma = l.itens.reduce((s, i) => s + i.quantidade * i.preco, 0), c = canal(l.programa);
  return {
    conferencia: { itens, contratada: l.contratada, cronograma: l.cronograma, observacoes: l.observacoes, escaneado },
    form: {
      ...vendaVazia(), forma, etapa: cotacao ? 'demanda' : l.numero ? 'contrato' : 'pedido', canal: c, ferias: c === 'PNAE', numero: l.numero, chamada: l.chamada,
      assinado_em: cotacao ? '' : l.assinado_em, prazo_resposta: cotacao ? l.prazo_resposta : '', start_date: l.inicio || (l.fim ? l.assinado_em : ''), end_date: l.fim,
      valor: l.valor && Math.abs(l.valor - soma) > 0.005 ? texto(l.valor) : '', cliente_id: cliente ? cliente.id : '',
      clienteNovo: cliente || !l.contratante ? null : { nome: l.contratante, documento: doc, municipio: l.municipio, uf: l.uf }, itens: lista,
    },
  };
}

/** Compara quantidade × preço com o total da linha. `usar`: quantidade inteira que faria a conta bater. */
export function conferirItem(quantidade: number, preco: number, lido: ItemLido): { confere: boolean; usar: number | null } {
  if (!lido.total || Math.abs(quantidade * preco - lido.total) < 0.015) return { confere: true, usar: null };
  const q = preco > 0 ? lido.total / preco : 0;
  return { confere: false, usar: q > 0 && Math.abs(q - Math.round(q)) < 0.001 ? Math.round(q) : null };
}
export const nomeProduto = (s: string) => { const t = s.trim().replace(/\s+/g, ' ').slice(0, 80).toLowerCase(); return t.charAt(0).toUpperCase() + t.slice(1); };
