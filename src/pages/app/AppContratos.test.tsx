import { render, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import AppContratos from './AppContratos';

const call = vi.fn().mockResolvedValue({ contracts: [
  { id: '1', contract_product_member_months: [{ mes: '2027-03-01', quantity: 7 }, { mes: '2027-02-01', quantity: 5.5 }],
    contract_products: { product_type: 'Alface', unit: 'kg', quantity: 100, used_quantity: 40, contracts: { name: 'PNAE Sinop', forma: 'Contrato', numero: '1/27', cliente: { nome: 'Prefeitura' } } } },
  { id: '2', contract_product_member_months: [], contract_products: { product_type: 'Couve', unit: 'kg', quantity: 10, used_quantity: 0, contracts: { name: 'Mercado', forma: 'Contrato', numero: null, cliente: null } } },
] });
vi.mock('@/hooks/useMemberAppApi', () => ({ useMemberAppApi: () => ({ call }) }));
vi.mock('@/components/app/MemberAppLayout', () => ({ default: ({ children }: { children: React.ReactNode }) => <div>{children}</div> }));

it('mostra ao cooperado quanto entrega em cada mês', async () => {
  render(<AppContratos />);
  expect(await screen.findByText('PNAE Sinop')).toBeTruthy();
  expect(screen.getByText('Prefeitura · Contrato 1/27')).toBeTruthy();
  expect(screen.getByText(/12,5 kg/)).toBeTruthy();
  expect(screen.getAllByRole('listitem').map((l) => l.textContent)).toEqual(['Fev/27: 5,5', 'Mar/27: 7']);
  expect(screen.getByText(/quantidade a combinar/)).toBeTruthy();
});
