export interface FndeModalidade {
  key: string;
  label: string;
  perCapitaDia: number;
  fundoAnual: number;
  metaAF: number;
}

export const FNDE_MODALIDADES: FndeModalidade[] = [
  { key: 'creche', label: 'Creche', perCapitaDia: 1.37, fundoAnual: 274.00, metaAF: 123.30 },
  { key: 'integral', label: 'Ensino Integral', perCapitaDia: 1.37, fundoAnual: 274.00, metaAF: 123.30 },
  { key: 'indigena_quilombola', label: 'Indígena e Quilombola', perCapitaDia: 0.86, fundoAnual: 172.00, metaAF: 77.40 },
  { key: 'pre_escola', label: 'Pré-escola', perCapitaDia: 0.72, fundoAnual: 144.00, metaAF: 64.80 },
  { key: 'aee', label: 'AEE (Atend. Especializado)', perCapitaDia: 0.68, fundoAnual: 136.00, metaAF: 61.20 },
  { key: 'fundamental_medio', label: 'Fundamental e Médio', perCapitaDia: 0.50, fundoAnual: 100.00, metaAF: 45.00 },
  { key: 'eja', label: 'EJA (Jovens e Adultos)', perCapitaDia: 0.41, fundoAnual: 82.00, metaAF: 36.90 },
];

export const getFndeByKey = (key: string) => FNDE_MODALIDADES.find(m => m.key === key);

export const formatCurrency = (value: number) =>
  new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(value);
