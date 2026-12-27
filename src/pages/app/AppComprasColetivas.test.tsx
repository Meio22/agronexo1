import { render, screen, fireEvent } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { todaySaoPaulo } from '@/lib/contractInForce';

const base = { unit: 'Sacos', estimated_price: 128, ends_at: todaySaoPaulo(), total_volume: 33 };
const call = vi.fn().mockResolvedValue({ campaigns: [
  { ...base, id: '1', name: 'Calcário', status: 'aberta', my_adhesion: null },
  { ...base, id: '2', name: 'Vencida', status: 'aberta', ends_at: '2020-01-01', my_adhesion: { quantity: 2 } },
  { ...base, id: '3', name: 'Ração', status: 'fechada', final_price: 108, final_freight: 1200, my_adhesion: { quantity: 10, amount_due: 1443.64, payment_status: 'descontar' }, supplier: { supplier_name: 'Distribuidora B', delivery_days: 12 } },
] });
vi.mock('@/hooks/useMemberAppApi', () => ({ useMemberAppApi: () => ({ call }) }));
vi.mock('@/components/app/MemberAppLayout', () => ({ default: ({ children }: { children: React.ReactNode }) => <div>{children}</div> }));

it('mostra a parte do cooperado e não deixa aderir fora do prazo', async () => {
  const { default: Tela } = await import('./AppComprasColetivas');
  render(<Tela />);
  expect(await screen.findByText('Encerra hoje')).toBeInTheDocument();
  fireEvent.click(screen.getByText('Vencida'));
  expect(screen.queryByText('Atualizar')).toBeNull();
  fireEvent.click(screen.getByText('Ração'));
  const dlg = await screen.findByRole('dialog');
  expect(dlg.textContent).toContain('Distribuidora B');
  expect(dlg.textContent?.replace(/\s/g, ' ')).toContain('Sua parteR$ 1.443,64');
  expect(dlg.textContent).toContain('Descontar no repasse');
});
