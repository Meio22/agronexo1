// Funções do app do cooperado que a cooperativa pode esconder. Início, notificações e perfil ficam sempre.
export const FUNCOES_APP = [
  { id: 'producoes', nome: 'Produções' }, { id: 'contratos', nome: 'Contratos' }, { id: 'planejamento', nome: 'Planejamento' }, { id: 'fluxo-caixa', nome: 'Meu fluxo de caixa' },
  { id: 'cadastro', nome: 'Meu cadastro' }, { id: 'carteirinha', nome: 'Carteirinha virtual' }, { id: 'documentos', nome: 'Meus documentos' }, { id: 'compras', nome: 'Compras coletivas' }, { id: 'cota-parte', nome: 'Cota parte' },
] as const;
export type FuncoesApp = Record<string, boolean> | null | undefined;
/** Só fica escondida quando foi desligada. */
export const funcaoLigada = (f: FuncoesApp, id: string) => f?.[id] !== false;
/** Função de um endereço do app: /coop/app/producoes/nova vira "producoes". */
export const funcaoDoCaminho = (path: string) => path.match(/\/app\/([^/?#]+)/)?.[1] ?? '';
