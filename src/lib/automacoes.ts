export type ChaveAutomacao = 'producao' | 'vespera' | 'caf' | 'compra' | 'radar' | 'documentos' | 'resumo';
/** Nomes e horários. As regras de envio ficam no banco (automacao_horario e automacao_conteudo). */
export const AUTOMACOES: { id: ChaveAutomacao; nome: string; quando: string; hora: number; dia?: (d: Date) => boolean; equipe?: boolean; vazio: string }[] = [
  { id: 'producao', nome: 'Lembrete de previsão de produção', quando: 'Todo dia 28, às 8h', hora: 8, dia: (d) => d.getUTCDate() === 28, vazio: 'Todos já têm produção cadastrada' },
  { id: 'vespera', nome: 'Aviso de véspera de coleta', quando: 'Às 17h, na véspera de cada coleta marcada em Rotas de Coleta', hora: 17, vazio: 'Nenhuma coleta marcada para amanhã' },
  { id: 'caf', nome: 'Lembrete de CAF a renovar', quando: 'Dia 1 de cada mês, às 9h', hora: 9, dia: (d) => d.getUTCDate() === 1, vazio: 'Todas as CAFs estão em dia' },
  { id: 'compra', nome: 'Últimos dias de compra coletiva', quando: 'Às 8h, 3 dias antes de encerrar', hora: 8, vazio: 'Nenhuma compra encerra nos próximos 3 dias' },
  { id: 'radar', nome: 'Alerta de chamada PNAE', quando: 'Às 8h, quando o Radar encontra chamada nova', hora: 8, equipe: true, vazio: 'Nenhuma chamada aberta acima do encaixe mínimo' },
  { id: 'documentos', nome: 'Documento perto de vencer', quando: 'Às 7h, faltando 30, 15, 7 e 1 dia, e no vencimento', hora: 7, equipe: true, vazio: 'Nenhum documento vence nos próximos 30 dias' },
  { id: 'resumo', nome: 'Resumo semanal para a diretoria', quando: 'Segunda-feira, às 7h', hora: 7, dia: (d) => d.getUTCDay() === 1, equipe: true, vazio: '' },
];
export interface PainelAutomacao { key: ChaveAutomacao; enabled: boolean; emails: string[]; min_fit: number; titulo: string | null; texto: string | null; total: number; app: number; whatsapp: number }
export interface Execucao { id: string; key: string; slot: string; status: string; audience_label: string | null; people: number; message: string | null; error: string | null; created_at: string }

/** Próximo horário no fuso de Brasília. Para as que dependem de coleta, compra ou documento, é a próxima verificação. */
export function proxima(id: ChaveAutomacao, agora = new Date()): string {
  const a = AUTOMACOES.find((x) => x.id === id)!, sp = new Date(agora.getTime() - 3 * 36e5);
  for (let i = 0; i < 40; i++) {
    const d = new Date(Date.UTC(sp.getUTCFullYear(), sp.getUTCMonth(), sp.getUTCDate() + i, a.hora));
    if (d > sp && (a.dia?.(d) ?? true)) return `${i === 0 ? 'hoje' : i === 1 ? 'amanhã' : d.toLocaleDateString('pt-BR', { timeZone: 'UTC' })}, ${a.hora}h`;
  }
  return '';
}
export function situacaoExecucao(r: Execucao, agora = Date.now()): { texto: string; tone: 'ok' | 'bad' | 'warn' } {
  if (r.status === 'ok') return r.error ? { texto: `Enviado em parte: ${r.error}`, tone: 'warn' } : { texto: 'Enviado', tone: 'ok' };
  if (r.status === 'erro') return { texto: `Falhou: ${r.error ?? 'erro no envio'}`, tone: 'bad' };
  return agora - Date.parse(r.created_at) > 10 * 6e4 ? { texto: 'Interrompida', tone: 'bad' } : { texto: 'Enviando', tone: 'warn' };
}
