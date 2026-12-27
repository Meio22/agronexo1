// Documentos da cooperativa: tipos, validade e lista de habilitação PNAE/PAA.
import type { Tables } from '@/integrations/supabase/types';
import type { Tone } from './memberList';
import { dataBR } from './vendas';

export type Documento = Tables<'cooperative_documents'>;
export type VersaoDocumento = Tables<'cooperative_document_versions'>;
export type ItemHabilitacao = Tables<'qualification_items'>;
export type TipoDocumento = Documento['document_type'];

export const TIPOS_DOCUMENTO: { grupo: string; tipos: [TipoDocumento, string][] }[] = [
  { grupo: 'Institucional', tipos: [['estatuto', 'Estatuto social'], ['regimento', 'Regimento interno'], ['ata_posse', 'Ata de posse da diretoria'], ['ata_assembleia', 'Ata de assembleia']] },
  { grupo: 'Cadastros', tipos: [['cnpj', 'Comprovante de inscrição no CNPJ'], ['caf_juridica', 'CAF jurídica da cooperativa']] },
  { grupo: 'Regularidade fiscal', tipos: [['certidao_federal', 'Certidão Negativa Federal'], ['certidao_estadual', 'Certidão Negativa Estadual'], ['certidao_municipal', 'Certidão Negativa Municipal'], ['certidao_trabalhista', 'Certidão Trabalhista (CNDT)'], ['certidao_fgts', 'Certidão FGTS']] },
  { grupo: 'Licenças', tipos: [['alvara_funcionamento', 'Alvará de Funcionamento'], ['licenca_operacao', 'Licença de Operação'], ['licenca_sanitaria', 'Licença Sanitária'], ['licenca_ambiental', 'Licença Ambiental'], ['dedetizacao', 'Dedetização / Controle de Pragas'], ['laudo_bombeiros', 'Laudo / Vistoria Bombeiros'], ['avcb', 'AVCB']] },
  { grupo: 'Declarações', tipos: [['declaracao_producao', 'Declaração de produção própria'], ['declaracao_limite', 'Declaração de limite individual de venda']] },
  { grupo: 'Outros', tipos: [['outro', 'Outro']] },
];
const NOMES = new Map<string, string>(TIPOS_DOCUMENTO.flatMap((g) => g.tipos));
export const nomeTipo = (t: string, outro?: string | null) => (t === 'outro' && outro ? outro : NOMES.get(t) ?? t);

/** Mesmo prazo do banco (alertas_da_cooperativa). */
export const DIAS_AVISO = 45;
export type CodigoDocumento = 'vencido' | 'vencendo' | 'vigente' | 'sem_vencimento';
export const diasEntre = (de: string, ate: string) => Math.round((Date.parse(`${ate.slice(0, 10)}T00:00:00Z`) - Date.parse(`${de.slice(0, 10)}T00:00:00Z`)) / 86400000);
export const emDias = (n: number) => `${n} ${n === 1 ? 'dia' : 'dias'}`;

export function situacaoDocumento(validade: string | null, hoje: string): { codigo: CodigoDocumento; texto: string; tone: Tone } {
  if (!validade) return { codigo: 'sem_vencimento', texto: 'Sem vencimento', tone: 'neutral' };
  const n = diasEntre(hoje, validade);
  if (n < 0) return { codigo: 'vencido', texto: `Vencido há ${emDias(-n)}`, tone: 'bad' };
  if (n <= DIAS_AVISO) return { codigo: 'vencendo', texto: n === 0 ? 'Vence hoje' : `Vence em ${emDias(n)}`, tone: 'warn' };
  return { codigo: 'vigente', texto: `Válido até ${dataBR(validade)}`, tone: 'ok' };
}

export interface SituacaoItem {
  texto: string; tone: Tone;
  /** Conta como resolvido no resumo. */
  pronto: boolean;
  /** Documento vencido ou perto de vencer, para renovar. */
  renovar?: Documento;
  /** Tipo que ainda não foi enviado. */
  falta?: TipoDocumento;
}

const semArquivo = (d: Documento) => !d.file_path;
/** Com mais de um documento do mesmo tipo vale o melhor: com arquivo e com a validade mais longa. */
const melhor = (ds: Documento[]) => [...ds].sort((a, b) => Number(semArquivo(a)) - Number(semArquivo(b)) || (b.expiry_date ?? '9999').localeCompare(a.expiry_date ?? '9999'))[0];

export function situacaoItem(item: ItemHabilitacao, docs: Documento[], hoje: string): SituacaoItem {
  if (item.not_applicable) return { texto: 'Não se aplica', tone: 'neutral', pronto: true };
  if (item.per_call) return { texto: 'Feito por chamada', tone: 'neutral', pronto: true };
  const achados: Documento[] = [];
  if (item.document_types.length) {
    for (const t of item.document_types) {
      const d = melhor(docs.filter((x) => x.document_type === t));
      if (!d) return { texto: item.document_types.length > 1 ? `Falta: ${nomeTipo(t).toLowerCase()}` : 'Falta enviar', tone: 'bad', pronto: false, falta: t as TipoDocumento };
      achados.push(d);
    }
  } else {
    const d = docs.find((x) => x.id === item.document_id);
    if (!d) return { texto: 'Falta enviar', tone: 'bad', pronto: false, falta: 'outro' };
    achados.push(d);
  }
  const de = (c: CodigoDocumento) => achados.find((d) => situacaoDocumento(d.expiry_date, hoje).codigo === c);
  const vencido = de('vencido'), vencendo = de('vencendo'), vazio = achados.find(semArquivo);
  if (vencido) return { texto: 'Vencido', tone: 'bad', pronto: false, renovar: vencido };
  if (vazio) return { texto: 'Sem arquivo anexado', tone: 'bad', pronto: false, renovar: vazio };
  if (vencendo) return { texto: situacaoDocumento(vencendo.expiry_date, hoje).texto, tone: 'warn', pronto: true, renovar: vencendo };
  return { texto: 'Pronto', tone: 'ok', pronto: true };
}
export const resumoHabilitacao = (itens: ItemHabilitacao[], docs: Documento[], hoje: string) => {
  const contam = itens.filter((i) => !i.not_applicable);
  return { total: contam.length, prontos: contam.filter((i) => situacaoItem(i, docs, hoje).pronto).length };
};
