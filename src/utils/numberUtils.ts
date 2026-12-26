
const units = ['', 'um', 'dois', 'três', 'quatro', 'cinco', 'seis', 'sete', 'oito', 'nove'];
const teens = ['dez', 'onze', 'doze', 'treze', 'quatorze', 'quinze', 'dezesseis', 'dezessete', 'dezoito', 'dezenove'];
const tens = ['', '', 'vinte', 'trinta', 'quarenta', 'cinquenta', 'sessenta', 'setenta', 'oitenta', 'noventa'];
const hundreds = ['', 'cento', 'duzentos', 'trezentos', 'quatrocentos', 'quinhentos', 'seiscentos', 'setecentos', 'oitocentos', 'novecentos'];

function convertGroup(n: number): string {
  if (n === 0) return '';
  if (n === 100) return 'cem';

  const parts: string[] = [];
  const h = Math.floor(n / 100);
  const remainder = n % 100;
  const t = Math.floor(remainder / 10);
  const u = remainder % 10;

  if (h > 0) parts.push(hundreds[h]);

  if (remainder >= 10 && remainder <= 19) {
    parts.push(teens[remainder - 10]);
  } else {
    if (t > 0) parts.push(tens[t]);
    if (u > 0) parts.push(units[u]);
  }

  return parts.join(' e ');
}

/**
 * Converte um valor numérico em texto por extenso em português (reais).
 * Ex: 1000 → "Um mil reais", 66 → "Sessenta e seis reais"
 */
export function numberToWordsBRL(value: number): string {
  if (value === 0) return 'zero reais';

  const intPart = Math.floor(Math.abs(value));
  const centsPart = Math.round((Math.abs(value) - intPart) * 100);

  const parts: string[] = [];

  if (intPart > 0) {
    const millions = Math.floor(intPart / 1000000);
    const thousands = Math.floor((intPart % 1000000) / 1000);
    const remainder = intPart % 1000;

    if (millions > 0) {
      parts.push(millions === 1 ? 'um milhão' : `${convertGroup(millions)} milhões`);
    }

    if (thousands > 0) {
      parts.push(thousands === 1 ? 'mil' : `${convertGroup(thousands)} mil`);
    }

    if (remainder > 0) {
      parts.push(convertGroup(remainder));
    }

    const reaisWord = intPart === 1 ? 'real' : 'reais';
    const intText = parts.join(' e ');
    
    if (centsPart > 0) {
      const centsWord = centsPart === 1 ? 'centavo' : 'centavos';
      const centsText = convertGroup(centsPart);
      return capitalize(`${intText} ${reaisWord} e ${centsText} ${centsWord}`);
    }

    return capitalize(`${intText} ${reaisWord}`);
  }

  if (centsPart > 0) {
    const centsWord = centsPart === 1 ? 'centavo' : 'centavos';
    return capitalize(`${convertGroup(centsPart)} ${centsWord}`);
  }

  return 'zero reais';
}

function capitalize(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}
