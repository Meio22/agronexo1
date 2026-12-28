import { describe, expect, it } from 'vitest';
import { corpoBusca, erroLinkfy, lerLocais, nomeDoLugar } from './linkfy';

describe('busca de locais no Linkfy', () => {
  it('monta o pedido por nome do lugar', () => {
    expect(corpoBusca({ query: ' pizzaria ', page: 0, location: nomeDoLugar('', 'São Paulo', null) })).toEqual({ query: 'pizzaria', location: 'São Paulo, Brazil', results: 20, page: 0, country: 'br', language: 'pt-br' });
  });
  it('com coordenadas não manda o nome', () => {
    const c = corpoBusca({ query: 'x', page: 1, location: 'São Paulo, Brazil', latitude: -23.5, longitude: 0, zoom: 30 });
    expect(c).toMatchObject({ latitude: -23.5, longitude: 0, zoom: 20, page: 1 });
    expect(c).not.toHaveProperty('location');
  });
  it('lê a lista e separa vazio de formato desconhecido', () => {
    expect(lerLocais({ places: [] })).toEqual([]);
    expect(lerLocais({ data: { places: [1] } })).toEqual([1]);
    expect(lerLocais({ data: [2] })).toEqual([2]);
    expect(lerLocais({ mensagem: 'ok' })).toBeNull();
    expect(lerLocais(null)).toBeNull();
  });
  it('explica o erro', () => expect(erroLinkfy(401)).toMatch(/LINKFY_API_TOKEN/));
});
