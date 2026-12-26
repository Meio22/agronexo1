import { format, parseISO } from 'date-fns';
import { formatInTimeZone, toZonedTime } from 'date-fns-tz';
import { ptBR } from 'date-fns/locale';

// Fuso horário do Brasil
const BRAZIL_TIMEZONE = 'America/Sao_Paulo';

/**
 * Formata uma data para o fuso horário brasileiro
 */
export const formatDateBR = (date: string | Date, pattern: string = 'dd/MM/yyyy'): string => {
  try {
    const dateObj = typeof date === 'string' ? parseISO(date) : date;
    return formatInTimeZone(dateObj, BRAZIL_TIMEZONE, pattern, { locale: ptBR });
  } catch (error) {
    console.error('Error formatting date:', error);
    return 'Data inválida';
  }
};

/**
 * Formata uma data e hora para o fuso horário brasileiro
 */
export const formatDateTimeBR = (date: string | Date): string => {
  return formatDateBR(date, 'dd/MM/yyyy HH:mm');
};

/**
 * Formata apenas a hora para o fuso horário brasileiro
 */
export const formatTimeBR = (date: string | Date): string => {
  return formatDateBR(date, 'HH:mm');
};

/**
 * Converte uma data para o fuso horário brasileiro
 */
export const toZonedTimeBR = (date: string | Date): Date => {
  try {
    const dateObj = typeof date === 'string' ? parseISO(date) : date;
    return toZonedTime(dateObj, BRAZIL_TIMEZONE);
  } catch (error) {
    console.error('Error converting to zoned time:', error);
    return new Date();
  }
};

/**
 * Obter data atual no fuso horário brasileiro
 */
export const getCurrentDateBR = (): Date => {
  return toZonedTime(new Date(), BRAZIL_TIMEZONE);
};

/**
 * Formatar data atual no fuso horário brasileiro
 */
export const getCurrentDateStringBR = (pattern: string = 'yyyy-MM-dd'): string => {
  return formatInTimeZone(new Date(), BRAZIL_TIMEZONE, pattern);
};

/**
 * Formatar valor monetário em Real brasileiro
 */
export const formatCurrencyBR = (value: number): string => {
  return value.toLocaleString('pt-BR', {
    style: 'currency',
    currency: 'BRL',
    minimumFractionDigits: 2
  });
};

/**
 * Formatar número para padrão brasileiro
 */
export const formatNumberBR = (value: number, minimumFractionDigits: number = 2): string => {
  return value.toLocaleString('pt-BR', { minimumFractionDigits });
};

/**
 * Formatar data para exibição no padrão brasileiro
 */
export const formatDateForDisplay = (date: string | Date): string => {
  return formatDateBR(date, 'dd/MM/yyyy');
};

/**
 * Formatar data para input HTML (formato YYYY-MM-DD)
 */
export const formatDateForInput = (date: string | Date): string => {
  try {
    const dateObj = typeof date === 'string' ? parseISO(date) : date;
    return format(dateObj, 'yyyy-MM-dd');
  } catch (error) {
    console.error('Error formatting date for input:', error);
    return '';
  }
};