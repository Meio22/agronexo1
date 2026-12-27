import type { Tables } from '@/integrations/supabase/types';
import type { Tone } from '@/lib/memberList';
import { numero } from '@/lib/vendas';

export type Compra = Tables<'purchase_campaigns'>;
export type Orcamento = Tables<'purchase_campaign_quotes'>;
export type Adesao = Tables<'purchase_campaign_adhesions'> & { members: { name: string; registration_number: number | string | null; cpf: string | null; whatsapp: string | null } | null };

export type EtapaCompra = 'adesao' | 'orcamento' | 'definida';
export const ETAPAS_COMPRA: { id: EtapaCompra; nome: string; ajuda: string }[] = [
  { id: 'adesao', nome: 'Coletando adesões', ajuda: 'Cooperados informam quanto querem' },
  { id: 'orcamento', nome: 'Lote fechado', ajuda: 'Pedir e comparar orçamentos' },
  { id: 'definida', nome: 'Fornecedor definido', ajuda: 'Pedido e divisão entre cooperados' },
];
/** Rascunho e cancelada ficam fora das etapas. */
export const etapaDe = (status: string): EtapaCompra | null =>
  status === 'aberta' ? 'adesao' : status === 'encerrada' || status === 'cotando' ? 'orcamento' : status === 'fechada' ? 'definida' : null;
export const situacaoCompra = (status: string): { texto: string; tone: Tone } => {
  const e = etapaDe(status);
  if (e) return { texto: ETAPAS_COMPRA.find((x) => x.id === e)!.nome, tone: e === 'adesao' ? 'warn' : e === 'orcamento' ? 'neutral' : 'ok' };
  return status === 'cancelada' ? { texto: 'Cancelada', tone: 'bad' } : { texto: 'Rascunho', tone: 'neutral' };
};
export const PAGAMENTOS = [
  { id: 'pendente', nome: 'Em aberto' },
  { id: 'pago', nome: 'Pago' },
  { id: 'descontar', nome: 'Descontar no repasse' },
  // Só o repasse confirmado chega aqui
  { id: 'descontado', nome: 'Descontado no repasse' },
];

export const brl = (n: number) => n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
export const qtd = (n: number, un?: string) => n.toLocaleString('pt-BR', { maximumFractionDigits: 3 }) + (un ? ` ${un}` : '');

const centavos = (n: number) => Math.round(n * 100 + 1e-6) / 100;
/** Soma em milésimos: 0,1 + 0,2 não pode virar 0,30000000000000004 */
export const volumeDe = (adesoes: { quantity: number }[]) => Math.round(adesoes.reduce((s, a) => s + Number(a.quantity) * 1000, 0)) / 1000;
type Preco = Pick<Orcamento, 'unit_price' | 'freight'>;
export const totalOrcamento = (o: Preco, volume: number) => centavos(centavos(Number(o.unit_price) * volume) + Number(o.freight || 0));
export const menorTotal = (orcamentos: Preco[], volume: number) => Math.min(...orcamentos.map((o) => totalOrcamento(o, volume)));
/** Quanto se deixa de gastar em relação ao varejo; null quando não há preço de varejo. */
export const economia = (varejo: number | null, volume: number, total: number) => (Number(varejo) > 0 ? centavos(Number(varejo) * volume) - total : null);

export interface FormCompra {
  name: string; description: string; photo_url: string; unit: string; estimated_price: string;
  min_quantity: string; max_quantity: string; min_total_quantity: string; starts_at: string; ends_at: string;
}
const s = (n: number | null) => (n == null ? '' : String(n).replace('.', ','));
export const formDaCompra = (c: Compra | null, hoje: string): FormCompra => ({
  name: c?.name ?? '', description: c?.description ?? '', photo_url: c?.photo_url ?? '', unit: c?.unit ?? 'Kg', estimated_price: s(c?.estimated_price ?? null),
  min_quantity: s(c?.min_quantity ?? null), max_quantity: s(c?.max_quantity ?? null), min_total_quantity: s(c?.min_total_quantity ?? null), starts_at: c?.starts_at ?? hoje, ends_at: c?.ends_at ?? '',
});
export function erroDaCompra(f: FormCompra): string | null {
  if (f.name.trim().length < 2) return 'Informe o insumo ou produto.';
  if (!f.ends_at) return 'Informe até quando os cooperados podem aderir.';
  if (f.starts_at && f.ends_at < f.starts_at) return 'O prazo para aderir vem antes do início.';
  const ruim = ([['estimated_price', 'Preço no varejo'], ['min_quantity', 'Mínimo por cooperado'], ['max_quantity', 'Máximo por cooperado'], ['min_total_quantity', 'Meta de volume']] as const).find(([k]) => !(numero(f[k]) >= 0));
  if (ruim) return `Confira o campo ${ruim[1]}.`;
  const min = numero(f.min_quantity), max = numero(f.max_quantity);
  return min && max && min > max ? 'O mínimo por cooperado é maior que o máximo.' : null;
}
export const compraParaGravar = (f: FormCompra, hoje: string) => ({
  name: f.name.trim(), description: f.description.trim() || null, photo_url: f.photo_url.trim() || null, unit: f.unit, starts_at: f.starts_at || hoje, ends_at: f.ends_at,
  estimated_price: numero(f.estimated_price) || null, min_quantity: numero(f.min_quantity) || null, max_quantity: numero(f.max_quantity) || null, min_total_quantity: numero(f.min_total_quantity) || null,
});

/** Mesma regra do banco, para avisar antes de gravar. */
export function erroDaQuantidade(q: number, c: Pick<Compra, 'min_quantity' | 'max_quantity' | 'unit'>): string | null {
  if (!(q > 0)) return 'Informe a quantidade.';
  if (c.min_quantity && q < Number(c.min_quantity)) return `O mínimo por cooperado é ${qtd(Number(c.min_quantity), c.unit)}.`;
  if (c.max_quantity && q > Number(c.max_quantity)) return `O máximo por cooperado é ${qtd(Number(c.max_quantity), c.unit)}.`;
  return null;
}

/** Dias corridos até a data (negativo: já passou). As duas no formato AAAA-MM-DD. */
export const diasAte = (data: string, hoje: string) => Math.round((Date.parse(data.slice(0, 10)) - Date.parse(hoje)) / 864e5);
export const prazoTexto = (data: string, hoje: string) => {
  const d = diasAte(data, hoje);
  return d < 0 ? 'Prazo encerrado' : d === 0 ? 'Encerra hoje' : d === 1 ? 'Encerra amanhã' : `Encerra em ${d} dias`;
};
