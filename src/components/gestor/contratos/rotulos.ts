import type { StatusContrato, StatusSignatario } from '@/lib/contratoAssinatura';

type Cor = 'ok' | 'warn' | 'bad' | 'neutral' | 'brand';
export const BADGE_CONTRATO: Record<StatusContrato, [Cor, string]> = {
  rascunho: ['neutral', 'Rascunho'], enviado: ['brand', 'Enviado'], visualizado: ['brand', 'Visualizado'], parcial: ['warn', 'Assinado em parte'],
  assinado: ['ok', 'Assinado'], recusado: ['bad', 'Recusado'], cancelado: ['neutral', 'Cancelado'], expirado: ['bad', 'Expirado'],
};
export const BADGE_SIGNATARIO: Record<StatusSignatario, [Cor, string]> = {
  aguardando: ['neutral', 'Aguardando'], visualizado: ['brand', 'Visualizou'], em_analise: ['warn', 'Identidade em análise'], assinado: ['ok', 'Concluiu'], recusado: ['bad', 'Recusou'],
};
export const EVENTOS: Record<string, string> = {
  enviado: 'Contrato enviado', falha_envio: 'Falha no envio', cancelado: 'Contrato cancelado', reenviado: 'Aviso reenviado', link_gerado: 'Link de assinatura gerado',
  'document.created': 'Documento criado na Autentique', 'document.updated': 'Documento atualizado', 'document.deleted': 'Documento excluído na Autentique', 'document.finished': 'Todos concluíram',
  'signature.created': 'Pedido de assinatura criado', 'signature.updated': 'Pedido de assinatura atualizado', 'signature.deleted': 'Signatário removido', 'signature.viewed': 'Visualizou o contrato', 'signature.accepted': 'Assinou', 'signature.rejected': 'Recusou',
  'signature.biometric_approved': 'Identidade aprovada', 'signature.biometric_unapproved': 'Identidade em análise', 'signature.biometric_rejected': 'Identidade recusada', 'signature.biometric_auto_rejected': 'Identidade recusada', 'signature.biometric_reset': 'Nova verificação de identidade pedida', 'signature.delivery_failed': 'O e-mail não foi entregue',
};
export const quando = (d: string | null) => d ? new Date(d).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '-';
export const dia = (d: string | null) => d ? new Date(d).toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' }) : '-';
