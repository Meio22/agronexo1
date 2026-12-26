import { describe, it, expect } from 'vitest';
import { normalizarTelefone, unificarClientes, PedidoCliente } from './clientes';

const ped = (o: Partial<PedidoCliente>): PedidoCliente => ({
  id: Math.random().toString(), origem: 'catalogo', cliente_nome: 'Ana', cliente_telefone: '63999990000',
  total: 10, status: 'novo', created_at: '2026-01-01T00:00:00Z', ...o,
});

describe('clientes', () => {
  it('normaliza telefone removendo símbolos e 55', () => {
    expect(normalizarTelefone('+55 (63) 99999-0000')).toBe('63999990000');
    expect(normalizarTelefone('(63) 99999-0000')).toBe('63999990000');
  });

  it('junta pedido ao cadastro pelo telefone', () => {
    const r = unificarClientes(
      [{ id: 'c1', nome: 'Ana Cadastro', telefone: '(63) 99999-0000' }],
      [ped({ cliente_telefone: '5563999990000', origem: 'whatsapp' })],
    );
    expect(r).toHaveLength(1);
    expect(r[0].origens).toEqual(['cadastro', 'whatsapp']);
    expect(r[0].nome).toBe('Ana Cadastro');
  });

  it('soma total, conta pedidos e pega a última compra', () => {
    const r = unificarClientes([], [
      ped({ total: 10, created_at: '2026-01-01T00:00:00Z' }),
      ped({ total: 25.5, origem: 'whatsapp', created_at: '2026-03-01T00:00:00Z' }),
    ]);
    expect(r).toHaveLength(1);
    expect(r[0].totalPedidos).toBe(2);
    expect(r[0].totalComprado).toBe(35.5);
    expect(r[0].ultimaCompra).toBe('2026-03-01T00:00:00Z');
    expect(r[0].cadastro).toBeNull();
  });

  it('telefones diferentes viram clientes diferentes', () => {
    const r = unificarClientes([], [ped({}), ped({ cliente_telefone: '63888880000', cliente_nome: 'Bia' })]);
    expect(r).toHaveLength(2);
  });
});
