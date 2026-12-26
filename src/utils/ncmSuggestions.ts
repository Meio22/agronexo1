// Sugestões de NCM para produtos típicos da agricultura familiar.
// Sempre editável pelo usuário — trata-se apenas de uma sugestão.

export interface NcmSuggestion {
  ncm: string;
  label: string;
}

const RULES: { keywords: string[]; ncm: string; label: string }[] = [
  { keywords: ['feijao', 'feijão'], ncm: '07133399', label: 'Feijão' },
  { keywords: ['arroz'], ncm: '10063021', label: 'Arroz beneficiado' },
  { keywords: ['milho'], ncm: '10059010', label: 'Milho em grão' },
  { keywords: ['soja'], ncm: '12019000', label: 'Soja' },
  { keywords: ['cafe', 'café'], ncm: '09011110', label: 'Café em grão' },
  { keywords: ['leite'], ncm: '04012010', label: 'Leite' },
  { keywords: ['queijo'], ncm: '04061010', label: 'Queijo' },
  { keywords: ['ovo'], ncm: '04072100', label: 'Ovos' },
  { keywords: ['mel'], ncm: '04090000', label: 'Mel natural' },
  { keywords: ['farinha de mandioca', 'farinha'], ncm: '11062000', label: 'Farinha de mandioca' },
  { keywords: ['mandioca', 'macaxeira', 'aipim'], ncm: '07141000', label: 'Mandioca' },
  { keywords: ['batata doce'], ncm: '07142000', label: 'Batata-doce' },
  { keywords: ['batata'], ncm: '07019000', label: 'Batata' },
  { keywords: ['tomate'], ncm: '07020000', label: 'Tomate' },
  { keywords: ['cebola'], ncm: '07031019', label: 'Cebola' },
  { keywords: ['alho'], ncm: '07032090', label: 'Alho' },
  { keywords: ['alface', 'rucula', 'rúcula', 'agriao', 'agrião'], ncm: '07051900', label: 'Alface e folhosas' },
  { keywords: ['couve', 'repolho', 'brocolis', 'brócolis'], ncm: '07049000', label: 'Couve / brássicas' },
  { keywords: ['cenoura', 'beterraba'], ncm: '07061000', label: 'Cenoura / beterraba' },
  { keywords: ['pepino'], ncm: '07070000', label: 'Pepino' },
  { keywords: ['abobora', 'abóbora', 'moranga'], ncm: '07099300', label: 'Abóbora' },
  { keywords: ['quiabo', 'chuchu', 'berinjela', 'jilo', 'jiló', 'vagem'], ncm: '07099990', label: 'Outras hortaliças' },
  { keywords: ['pimentao', 'pimentão', 'pimenta'], ncm: '07096000', label: 'Pimentão / pimenta' },
  { keywords: ['banana'], ncm: '08030012', label: 'Banana' },
  { keywords: ['abacaxi'], ncm: '08043000', label: 'Abacaxi' },
  { keywords: ['manga'], ncm: '08045020', label: 'Manga' },
  { keywords: ['laranja'], ncm: '08051000', label: 'Laranja' },
  { keywords: ['limao', 'limão', 'lima'], ncm: '08055000', label: 'Limão' },
  { keywords: ['tangerina', 'mexerica', 'ponkan'], ncm: '08052100', label: 'Tangerina' },
  { keywords: ['melancia'], ncm: '08071100', label: 'Melancia' },
  { keywords: ['melao', 'melão'], ncm: '08071900', label: 'Melão' },
  { keywords: ['mamao', 'mamão'], ncm: '08072000', label: 'Mamão' },
  { keywords: ['maracuja', 'maracujá'], ncm: '08109000', label: 'Maracujá' },
  { keywords: ['goiaba', 'acerola', 'caju', 'jabuticaba'], ncm: '08109000', label: 'Frutas diversas' },
  { keywords: ['uva'], ncm: '08061000', label: 'Uva' },
  { keywords: ['maca', 'maçã'], ncm: '08081000', label: 'Maçã' },
  { keywords: ['polpa'], ncm: '20079900', label: 'Polpa de fruta' },
  { keywords: ['suco'], ncm: '20098900', label: 'Suco de fruta' },
  { keywords: ['doce', 'geleia', 'geléia'], ncm: '20079100', label: 'Doces e geleias' },
  { keywords: ['pao', 'pão', 'bolo', 'biscoito'], ncm: '19059090', label: 'Panificados' },
  { keywords: ['rapadura', 'acucar', 'açúcar'], ncm: '17019900', label: 'Açúcar / rapadura' },
  { keywords: ['carne', 'frango', 'suino', 'suíno'], ncm: '02071400', label: 'Carnes' },
  { keywords: ['peixe', 'tilapia', 'tilápia'], ncm: '03027900', label: 'Peixe fresco' },
  { keywords: ['castanha', 'amendoim', 'noz'], ncm: '08013200', label: 'Castanhas' },
  { keywords: ['erva', 'tempero', 'cheiro verde', 'salsa', 'coentro', 'cebolinha'], ncm: '07099990', label: 'Temperos frescos' },
];

const normalize = (s: string) =>
  s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

export function suggestNcm(productName?: string | null): NcmSuggestion | null {
  if (!productName) return null;
  const name = normalize(productName);
  for (const rule of RULES) {
    if (rule.keywords.some((k) => name.includes(normalize(k)))) {
      return { ncm: rule.ncm, label: rule.label };
    }
  }
  return null;
}

// NCM genérico para produtos hortifrúti não classificados
export const FALLBACK_NCM = '07099990';
