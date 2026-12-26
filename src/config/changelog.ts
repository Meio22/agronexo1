export interface ChangelogEntry {
  version: string;
  date: string;
  changes: string[];
}

export const CHANGELOG: ChangelogEntry[] = [
  {
    version: '2.1.0',
    date: '2026-08-12',
    changes: [
      'Versão do sistema visível no App do Cooperado e no App do Cliente',
      'Atualização automática: novas versões são aplicadas sem precisar limpar o cache',
      'Meu Cadastro no App do Cooperado com envio de documentos e aprovação pelo gestor',
      'Meu Fluxo de Caixa com produto opcional vindo do Planejamento de Produção',
      'Filtros por mês e por titular da conta no Fluxo de Caixa',
    ],
  },
];
