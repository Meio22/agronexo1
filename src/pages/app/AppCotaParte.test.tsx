import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { expect, it, vi } from 'vitest';
import AppCotaParte from './AppCotaParte';

const base = { amount: 100, discounted_amount: 0, payment_date: null, payment_method: null, status: 'pending' };
const call = vi.fn().mockResolvedValue({
  participation: { id: 'p' }, summary: { quota_value: 300, total_paid: 130, pending: 170, paid_count: 1, total_installments: 3 },
  payments: [
    { ...base, id: '1', installment_number: 1, due_date: '2020-01-10', status: 'paid', payment_method: 'repasse', payment_date: '2020-01-10' },
    { ...base, id: '2', installment_number: 2, due_date: '2020-02-10', status: 'descontar', discounted_amount: 30 },
    { ...base, id: '3', installment_number: 3, due_date: '2099-01-10' },
  ],
});
vi.mock('@/hooks/useMemberAppApi', () => ({ useMemberAppApi: () => ({ call }) }));
vi.mock('@/components/app/MemberAppLayout', () => ({ default: ({ children }: { children: React.ReactNode }) => <div>{children}</div> }));

it('mostra ao cooperado o que foi e o que será descontado', async () => {
  render(<MemoryRouter><AppCotaParte /></MemoryRouter>);
  expect(await screen.findByText(/Descontada em 10\/01\/2020/)).toBeTruthy();
  expect(screen.getByText(/Será descontada do seu próximo pagamento \(R\$\s30,00 já descontados\)/)).toBeTruthy();
  expect(screen.getByRole('list', { name: /Cota de janeiro a dezembro/ }).children).toHaveLength(12);
});
