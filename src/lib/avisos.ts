// Avisos aos cooperados: grupos, canais e textos.
export type TipoGrupo = 'all' | 'community' | 'product' | 'sale' | 'purchase' | 'month' | 'caf' | 'no_production' | 'no_app' | 'members';
export const GRUPOS: { id: TipoGrupo; nome: string; escolha?: string }[] = [
  { id: 'all', nome: 'Todos os cooperados ativos' },
  { id: 'community', nome: 'Uma comunidade', escolha: 'Quem é de' },
  { id: 'product', nome: 'Quem produz um produto', escolha: 'Quem produz' },
  { id: 'sale', nome: 'Quem entrega em uma venda', escolha: 'Quem entrega em' },
  { id: 'purchase', nome: 'Quem aderiu a uma compra coletiva', escolha: 'Quem aderiu a' },
  { id: 'month', nome: 'Quem entrega este mês' },
  { id: 'caf', nome: 'CAF a renovar ou pendente' },
  { id: 'no_production', nome: 'Sem produção cadastrada' },
  { id: 'no_app', nome: 'Sem o app do cooperado' },
  { id: 'members', nome: 'Cooperados escolhidos' },
];
/** Telas do app que o aviso pode abrir. */
export const LINKS_APP: [string, string][] = [
  ['', 'O próprio aviso'], ['/app/producoes', 'Minha produção'], ['/app/planejamento', 'Planejamento'], ['/app/contratos', 'Contratos'],
  ['/app/compras', 'Compras coletivas'], ['/app/cota-parte', 'Cota-parte'], ['/app/documentos', 'Meus documentos'], ['/app/cadastro', 'Meu cadastro'],
];

export interface Destinatario { id: string; nome: string; app: boolean; whatsapp: string | null }
export interface OpcaoGrupo { id: string; nome: string }
export type OpcoesGrupo = Partial<Record<TipoGrupo, OpcaoGrupo[]>>;
export interface RascunhoAviso { titulo: string; texto: string; tipo: TipoGrupo; valor: string; ids: string[]; link: string; app: boolean; whatsapp: boolean }
export const avisoVazio = (p: Partial<RascunhoAviso> = {}): RascunhoAviso => ({ titulo: '', texto: '', tipo: 'all', valor: '', ids: [], link: '', app: true, whatsapp: false, ...p });

export interface AvisoEnviado {
  id: string; titulo: string; texto: string; grupo: string | null; tipo: TipoGrupo; canais: string[]; total: number; criado: string;
  app: number; lidos: number; wa: number; wa_enviados: number; wa_pendentes: number; wa_erros: number;
}
export interface PessoaAviso { id: string; nome: string; whatsapp: string | null; app: boolean; lido: string | null; wa: 'pendente' | 'enviando' | 'enviado' | 'erro' | null; erro: string | null }

export function nomeGrupo(a: Pick<RascunhoAviso, 'tipo' | 'valor' | 'ids'>, opcoes: OpcoesGrupo): string {
  const g = GRUPOS.find((x) => x.id === a.tipo)!;
  if (a.tipo === 'members') return `${a.ids.length} ${a.ids.length === 1 ? 'cooperado escolhido' : 'cooperados escolhidos'}`;
  const o = g.escolha && opcoes[a.tipo]?.find((x) => x.id === a.valor)?.nome;
  return o ? `${g.escolha} ${o}` : g.nome;
}
export const precisaEscolher = (t: TipoGrupo) => !!GRUPOS.find((g) => g.id === t)?.escolha;
export const cooperados = (n: number) => `${n} ${n === 1 ? 'cooperado' : 'cooperados'}`;

/** Quem recebe por cada canal e quem fica de fora. */
export function alcance(lista: Destinatario[], a: Pick<RascunhoAviso, 'app' | 'whatsapp'>) {
  const app = a.app ? lista.filter((p) => p.app).length : 0, whatsapp = a.whatsapp ? lista.filter((p) => p.whatsapp).length : 0;
  return { app, whatsapp, fora: lista.filter((p) => !(a.app && p.app) && !(a.whatsapp && p.whatsapp)).length };
}
export function erroDoAviso(a: RascunhoAviso, lista: Destinatario[]): string | null {
  if (a.titulo.trim().length < 3) return 'Informe um título.';
  if (a.texto.trim().length < 10) return 'Escreva a mensagem.';
  if (precisaEscolher(a.tipo) && !a.valor) return 'Escolha qual grupo vai receber.';
  if (!a.app && !a.whatsapp) return 'Escolha ao menos um canal.';
  if (!lista.length) return 'Nenhum cooperado neste grupo.';
  const r = alcance(lista, a);
  return r.app + r.whatsapp === 0 ? 'Ninguém deste grupo pode receber pelos canais escolhidos.' : null;
}
/** Conversa no WhatsApp já com o texto escrito, para mandar pelo próprio celular ou computador. */
export const linkWhatsApp = (telefone: string, titulo: string, texto: string) => `https://wa.me/${telefone}?text=${encodeURIComponent(`*${titulo}*\n\n${texto}`)}`;
export const taxaLeitura = (as: Pick<AvisoEnviado, 'app' | 'lidos'>[]): number | null => {
  const total = as.reduce((s, a) => s + a.app, 0);
  return total ? Math.round((as.reduce((s, a) => s + a.lidos, 0) / total) * 100) : null;
};
