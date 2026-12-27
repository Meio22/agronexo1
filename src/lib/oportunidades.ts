import { saldoDoAno, type Alocado, type PlanoMes } from './alocacao';
import { itemVazio, vendaVazia, type FormVenda } from './vendas';
import { MONTHS } from './productionPlan';

export interface Oportunidade { titulo: string; canal: string; prioridade: 'alta' | 'média' | 'baixa'; comprador: string; produtos: string[]; janela: string; por_que: string; como_acessar: string; proximo_passo: string }
export interface Sobra { nome: string; unit: string; meses: { mes: string; q: number }[] }

/** Produção ainda sem venda, do mês atual em diante, da maior quantidade para a menor. */
export function sobraDosMeses(plano: PlanoMes[], alocados: Alocado[], hoje: string, meses: number): Sobra[] {
  const [a, m] = hoje.split('-').map(Number), out = new Map<string, Sobra>();
  for (let k = 0; k < meses; k++) {
    const ano = a + Math.floor((m - 1 + k) / 12), mes = (m - 1 + k) % 12;
    for (const l of saldoDoAno(plano.filter((p) => p.year === ano), alocados.filter((x) => x.mes.startsWith(String(ano))), new Map())) {
      const q = l.previsto[mes] - l.comprometido[mes];
      if (q <= 0.005) continue;
      const s = out.get(l.chave) ?? { nome: l.produto, unit: l.unit, meses: [] };
      s.meses.push({ mes: `${MONTHS[mes]}/${String(ano).slice(2)}`, q: Math.round(q * 100) / 100 });
      out.set(l.chave, s);
    }
  }
  const total = (s: Sobra) => s.meses.reduce((t, x) => t + x.q, 0);
  return [...out.values()].sort((x, y) => total(y) - total(x));
}
export const linhaSobra = (s: Sobra) => `${s.nome} (${s.unit}): ${s.meses.map((x) => `${x.mes} ${x.q.toLocaleString('pt-BR')}`).join(', ')}`;

export function cotacaoDaOportunidade(o: Oportunidade, sobra: Sobra[]): FormVenda {
  const canal = ({ PNAE: 'PNAE', PAA: 'PAA', 'Compra institucional': 'Institucional' } as Record<string, string>)[o.canal] ?? 'Privado';
  const itens = sobra.filter((s) => o.produtos.includes(s.nome)).map((s) => itemVazio({ product_type: s.nome, unit: s.unit }));
  return { ...vendaVazia(), forma: 'Cotação', canal, ferias: canal === 'PNAE', description: `Oportunidade: ${o.titulo}`, itens: itens.length ? itens : [itemVazio()] };
}
