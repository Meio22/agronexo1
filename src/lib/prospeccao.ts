import { supabase } from '@/integrations/supabase/client';
import { CATEGORIAS } from './mercado';

export const TIPOS: string[] = [...CATEGORIAS];
export const NOTA_QUALIFICADO = 60;
export const ETAPAS = [
  { id: 'novo', titulo: 'Novo' },
  { id: 'qualificado', titulo: 'Qualificado' },
  { id: 'contato', titulo: 'Contatado' },
  { id: 'negociacao', titulo: 'Negociando' },
  { id: 'convertido', titulo: 'Ganho' },
  { id: 'perdido', titulo: 'Perdido' },
] as const;

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type Lead = any;
export const etapaDo = (l: Lead): string => {
  if (l.status === 'novo') return (l.score ?? 0) >= NOTA_QUALIFICADO ? 'qualificado' : 'novo';
  if (l.status === 'proposta' || l.status === 'negociacao') return 'negociacao';
  return l.status;
};
export const brl = (v: number) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 });

/** Mensagem que a função devolveu, no lugar do "non-2xx status code" do Supabase. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export async function erroFn(error: any): Promise<string> {
  let t = '';
  try { t = (await error?.context?.text?.()) || ''; return JSON.parse(t).error || error?.message; } catch { return t || error?.message; }
}

/** O que muda no lead ao trocar de etapa. "Qualificado" não é um status: é um lead novo com nota suficiente. */
export function mudancaDeEtapa(lead: Lead, etapa: string): Record<string, unknown> {
  const patch: Record<string, unknown> = { status: etapa === 'qualificado' ? 'novo' : etapa };
  if (etapa === 'qualificado' && (lead.score ?? 0) < NOTA_QUALIFICADO) patch.score = NOTA_QUALIFICADO;
  if (etapa === 'novo' && (lead.score ?? 0) >= NOTA_QUALIFICADO) patch.score = NOTA_QUALIFICADO - 1;
  if (etapa === 'convertido') { patch.convertido = true; patch.convertido_em = new Date().toISOString(); }
  return patch;
}
export async function moverLead(lead: Lead, etapa: string, organizationId: string) {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { error } = await supabase.from('crm_leads').update(mudancaDeEtapa(lead, etapa) as any).eq('id', lead.id).eq('organization_id', organizationId);
  if (error) throw error;
  await supabase.from('lead_interacoes').insert({ organization_id: organizationId, lead_id: lead.id, tipo: 'etapa', descricao: `Movido para ${ETAPAS.find((e) => e.id === etapa)?.titulo}` });
}
