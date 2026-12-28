import { describe, expect, it } from 'vitest';
import * as m from './mercado';
import { lerWeb } from './linkfy';

const pr = (x: Partial<m.Preco> = {}): m.Preco => ({ product_id: 'p', tipo: 'varejo', preco_unitario: 10, unidade_produto: 'kg', data_referencia: '2026-12-10', fonte: 'Visita', ...x });

describe('categoria do player', () => {
  it('traduz o tipo do Google Maps para as categorias da Prospecção', () => {
    const casos: [string | null, string, string][] = [['Supermercados', 'X', 'Supermercados'], ['Mercearia', 'X', 'Supermercados'], ['Grocery store', 'X', 'Supermercados'], ['Loja de verduras', 'X', 'Hortifrutis'], [null, 'Hortifruti e Mercado do João', 'Hortifrutis'], ['Restaurante de hotel', 'X', 'Restaurantes'], [null, 'Panificadora Pão Quente', 'Padarias'], [null, 'João da Silva', 'Outros'], ['Distribuidora de alimentos', 'X', 'Distribuidoras de alimentos'], ['Colégio', 'X', 'Escolas particulares']];
    for (const [c, n, r] of casos) expect(m.categoriaPlayer(c, n)).toBe(r);
  });
});

describe('território', () => {
  const slz = { lat: -2.53, lng: -44.3 };
  it('com raio, mede a distância', () => {
    const p = { base_lat: slz.lat, base_lng: slz.lng, raio_km: 50, ufs: ['MA'], municipios: ['São Luís'] };
    expect(m.noTerritorio({ lat: -2.56, lng: -44.05 }, p)).toBe(true);
    expect(m.noTerritorio({ lat: -5.52, lng: -47.47, uf: 'MA' }, p)).toBe(false);
    expect(m.noTerritorio({ cidade: 'Sao Luis', uf: 'MA' }, p)).toBe(true);
    expect(m.distanciaKm(slz, { lat: -5.52, lng: -47.47 })).toBeGreaterThan(400);
  });
  it('sem raio, usa cidades e depois estados; sem território, tudo entra', () => {
    expect(m.noTerritorio({ cidade: 'São Luís', uf: 'MA' }, { ufs: ['MA'], municipios: ['Imperatriz/MA'] })).toBe(false);
    expect(m.noTerritorio({ cidade: 'São Luís', uf: 'MA' }, { ufs: ['MA'], municipios: [] })).toBe(true);
    expect(m.noTerritorio({ cidade: 'Goiânia', uf: 'GO' }, { ufs: ['MA'], municipios: [] })).toBe(false);
    expect(m.noTerritorio({}, { ufs: ['MA'], municipios: [] })).toBe(null);
    expect(m.noTerritorio({}, null)).toBe(true);
    expect(m.noTerritorio({ cidade: 'X', uf: 'MA' }, { ...slz, base_lat: slz.lat, base_lng: slz.lng, raio_km: 50, ufs: ['MA'] })).toBe(null);
  });
  it('leads sem coordenada ficam perto do centro, sem se repetir', () => {
    const pts = Array.from({ length: 40 }, (_, i) => m.espalhar(slz, i));
    expect(pts[0]).toEqual(slz);
    expect(new Set(pts.map((p) => `${p.lat},${p.lng}`)).size).toBe(40);
    expect(Math.max(...pts.map((p) => m.distanciaKm(slz, p)))).toBeLessThan(5);
  });
});

describe('unidades', () => {
  it('converte para a unidade do produto', () => {
    expect(m.precoPorUnidade(6, 500, 'g', 'kg')).toBe(12);
    expect(m.precoPorUnidade(30, 5, 'quilos', 'Kg')).toBe(6);
    expect(m.precoPorUnidade(1, 1, 'un', 'dz')).toBe(12);
    expect(m.precoPorUnidade(24, 1, 'dúzia', 'un')).toBe(2);
    expect(m.precoPorUnidade(8, 1, 'caixa', 'Caixa')).toBe(8);
  });
  it('não converte o que não é comparável', () => {
    expect(m.precoPorUnidade(8, 1, 'caixa', 'kg')).toBeNull();
    expect(m.precoPorUnidade(8, 1, 'L', 'kg')).toBeNull();
    expect(m.precoPorUnidade(0, 1, 'kg', 'kg')).toBeNull();
    expect(m.unidadesPara('kg')).toEqual(['kg', 'g']);
    expect(m.unidadesPara('caixa')).toEqual(['caixa']);
  });
});

describe('comparativo', () => {
  it('usa só o último preço de cada local, dentro do prazo', () => {
    const r = m.resumoPrecos([pr({ lead_id: 'a', preco_unitario: 10, data_referencia: '2026-11-01' }), pr({ lead_id: 'a', preco_unitario: 12 }), pr({ estabelecimento: 'Feira', preco_unitario: 8 }), pr({ lead_id: 'b', preco_unitario: 99, data_referencia: '2026-01-01' })], '2026-10-01')!;
    expect(r).toMatchObject({ media: 10, menor: 8, maior: 12, locais: 2, ultima: '2026-12-10' });
    expect(m.resumoPrecos([], '2026-01-01')).toBeNull();
  });
  it('variação e competitividade', () => {
    expect(m.variacao(12, 10)).toBeCloseTo(20); expect(m.variacao(8, 10)).toBeCloseTo(-20); expect(m.variacao(8, 0)).toBeNull(); expect(m.variacao(null, 8)).toBeNull();
    expect(m.competitividade(7, 10, 'varejo')).toMatchObject({ tom: 'ok' }); expect(m.competitividade(7, 10, 'varejo').margem).toBeCloseTo(30);
    expect(m.competitividade(8.5, 10, 'varejo').tom).toBe('warn'); expect(m.competitividade(10, 10, 'varejo').tom).toBe('bad');
    expect(m.competitividade(9, 10, 'atacado').tom).toBe('ok'); expect(m.competitividade(10, 10, 'atacado').tom).toBe('brand'); expect(m.competitividade(11, 10, 'referencia').tom).toBe('warn'); expect(m.competitividade(12, 10, 'atacado').tom).toBe('bad');
    expect(m.competitividade(0, 10, 'varejo').tom).toBe('neutral'); expect(m.competitividade(5, null, 'varejo').tom).toBe('neutral');
  });
  it('datas', () => { expect(m.diasAntes('2026-03-01', 1)).toBe('2026-02-28'); expect(m.ultimosMeses('2026-02-10', 3)).toEqual(['2025-12', '2026-01', '2026-02']); });
});

describe('histórico', () => {
  const meses = m.mesesDoAno(2026);
  const mk = (v: (number | null)[], c: Partial<m.Preco> = {}) => v.flatMap((x, i) => (x == null ? [] : [pr({ preco_unitario: x, data_referencia: `${meses[i]}-05`, ...c })]));
  it('média por local, sem misturar tipos; o preço do cadastro vale até mudar', () => {
    const s = m.serieMensal(meses, [pr({ lead_id: 'a', preco_unitario: 10 }), pr({ lead_id: 'a', preco_unitario: 20 }), pr({ lead_id: 'b', preco_unitario: 5 }), pr({ tipo: 'atacado', preco_unitario: 1 }), pr({ tipo: 'referencia', preco_unitario: 3 })],
      [{ product_id: 'p', mes: '2026-02-01', preco: 6, unidade: 'kg', origem: 'informado' }, { product_id: 'p', mes: '2026-09-01', preco: 7, unidade: 'kg', origem: 'cadastro' }], 'varejo', '2026-11');
    expect(s[11]).toEqual({ mes: '2026-12', mercado: 10, referencia: 3, locais: 2, cooperativa: null });
    expect(s.map((x) => x.cooperativa)).toEqual([null, 6, null, null, null, null, null, null, 7, 7, 7, null]);
  });
  it('com menos de 6 meses diz que faltam dados', () => {
    const r = m.melhoresPeriodos(m.serieMensal(meses, mk([10, 11, 12, 13, 14]), [], 'varejo', '2026-12'));
    expect(r.situacao).toBe('insuficiente'); expect(r.melhores).toEqual([]); expect(r.texto).toContain('5 meses');
  });
  it('destaca até 3 meses acima da média', () => {
    const r = m.melhoresPeriodos(m.serieMensal(meses, mk([10, 10, 10, 10, 15, 16, 14, 13, 10, 10, 10, 10]), [], 'varejo', '2026-12'));
    expect(r).toMatchObject({ situacao: 'ok', base: 'mercado' }); expect(r.melhores.map((x) => x.mes)).toEqual(['2026-06', '2026-05', '2026-07']); expect(r.texto).toContain('maio, junho e julho');
  });
  it('preço parado não vira recomendação', () => { expect(m.melhoresPeriodos(m.serieMensal(meses, mk(Array(12).fill(10)), [], 'varejo', '2026-12')).situacao).toBe('estavel'); });
  it('empate no preço: vence o maior diferencial', () => {
    const serie = [20, 20, 10, 10, 10, 10].map((v, i) => ({ mes: meses[i], mercado: v, referencia: null, locais: 1, cooperativa: i === 1 ? 5 : 9 }));
    expect(m.melhoresPeriodos(serie).melhores[0].mes).toBe('2026-02');
  });
  it('usa a referência só quando falta histórico, e avisa', () => {
    const r = m.melhoresPeriodos(m.serieMensal(meses, [...mk([10, 10]), ...mk([5, 5, 5, 5, 5, 9], { tipo: 'referencia' })], [], 'varejo', '2026-12'));
    expect(r.base).toBe('referencia'); expect(r.texto).toContain('referência externa');
  });
});

describe('compradores e repetidos', () => {
  it('ordena por nota, potencial e distância', () => {
    const l = [{ nome: 'C' }, { nome: 'B', score: 80, distancia: 9 }, { nome: 'A', score: 80, distancia: 2 }, { nome: 'D', score: 80, potencial_mensal: 500 }, { nome: 'E', score: 0 }];
    expect(m.ranquear(l).map((x) => x.nome)).toEqual(['D', 'A', 'B', 'E', 'C']);
  });
  it('não repete preço já gravado', () => {
    const p = { product_id: 'p', tipo: 'varejo', preco: 5, quantidade: 1, unidade: 'kg', fonte: 'X', fonte_url: 'https://x', data_referencia: '2026-01-01' };
    expect(m.deduplicarPrecos([p, { ...p, unidade: 'quilo' }, { ...p, preco: 6 }])).toHaveLength(2);
    expect(m.deduplicarPrecos([p], [p])).toHaveLength(0);
  });
});

describe('pesquisa com IA: só passa o que está na fonte', () => {
  const produtos = [{ id: 'b', name: 'Banana Prata', unit: 'kg' }, { id: 'o', name: 'Ovos Caipira', unit: 'dz' }], lugar = { cidade: 'São Luís', uf: 'MA' }, hoje = '2026-12-28';
  const f: m.FonteWeb = { id: '1.1', titulo: 'Banana prata kg | Mercado Bom', texto: 'Oferta em Sao Luis: banana prata por R$ 6,99 o kg. Leve 12 e pague R$ 1.234,50.', url: 'https://www.mercadobom.com.br/x', data: '3 de dez. de 2026' };
  const ok = { fonte: '1.1', produto: 'banana prata', preco: 6.99, quantidade: 1, unidade: 'kg', tipo: 'varejo', estabelecimento: 'Mercado Bom', trecho: 'banana prata por R$ 6,99 o kg' };
  const v = (x: object, fonte = f, p = produtos) => m.validarPrecosIA([{ ...ok, ...x }], [fonte], p, lugar, hoje).propostas;
  it('aceita o preço comprovado, com a fonte e a data dela', () => {
    expect(v({})[0]).toMatchObject({ product_id: 'b', preco_unitario: 6.99, tipo: 'varejo', cidade: 'São Luís', fonte: 'mercadobom.com.br', fonte_url: f.url, data_referencia: '2026-12-03', estabelecimento: 'Mercado Bom' });
  });
  it('recusa preço, trecho, produto, fonte ou unidade inventados', () => {
    for (const x of [{ preco: 5.99 }, { preco: 12, trecho: 'Leve 12 e pague R$ 1.234,50' }, { trecho: 'banana prata por R$ 5,00 o kg', preco: 5 }, { produto: 'Caviar' }, { produto: 'Ovos Caipira' }, { fonte: '9.9' }, { unidade: 'caixa' }, { unidade: 'g', quantidade: 500 }, { quantidade: 3 }, { quantidade: 0 }]) expect(v(x), JSON.stringify(x)).toEqual([]);
    expect(m.validarPrecosIA('x', [f], produtos, lugar, hoje).propostas).toEqual([]);
    expect(m.validarPrecosIA([null, ok, ok], [f], produtos, lugar, hoje)).toMatchObject({ descartados: 2 });
  });
  it('sem a cidade na fonte vira referência; loja não citada fica em branco; data ausente fica em branco', () => {
    expect(v({ estabelecimento: 'Rede Inventada' }, { ...f, texto: 'banana prata por R$ 6,99 o kg', data: null })[0]).toMatchObject({ tipo: 'referencia', cidade: null, estabelecimento: null, data_referencia: null });
  });
  it('converte embalagem e entende plural', () => {
    expect(v({ produto: 'Ovos Caipira', preco: 25, quantidade: 30, unidade: 'unidades', trecho: 'bandeja com 30 unidades R$ 25,00' }, { ...f, titulo: 'Ovo caipira', texto: 'bandeja com 30 unidades R$ 25,00' })[0].preco_unitario).toBe(10);
  });
  it('lê números e datas em português', () => {
    expect(m.numerosDoTexto('R$ 1.234,50 e 6,99 ou 500')).toEqual([1234.5, 6.99, 500]);
    expect([m.dataDaFonte('12/03/2026', hoje), m.dataDaFonte('há 2 dias', hoje), m.dataDaFonte('5 de março de 2025', hoje), m.dataDaFonte('31/02/2026', hoje), m.dataDaFonte('01/01/2027', hoje), m.dataDaFonte('ontem', hoje)]).toEqual(['2026-03-12', '2026-12-26', '2025-03-05', null, null, null]);
  });
  it('lê os formatos da busca na web e recusa o desconhecido', () => {
    expect(lerWeb({ organic: [{ title: 'a', snippet: 'b', link: 'https://c', date: 'd' }] })).toEqual([{ titulo: 'a', texto: 'b', url: 'https://c', data: 'd' }]);
    expect(lerWeb({ data: [{ title: 'a', description: 'b', url: 'u' }] })?.[0].texto).toBe('b'); expect(lerWeb({ msg: 1 })).toBeNull();
  });
});
