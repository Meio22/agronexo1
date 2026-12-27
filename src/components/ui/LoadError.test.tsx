import { expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { LoadError } from './LoadError';

it('avisa o que faltou e tenta de novo', async () => {
  let fim = () => {};
  const retry = vi.fn(() => new Promise<void>((r) => { fim = r; }));
  render(<LoadError what="os membros" onRetry={retry} />);
  expect(screen.getByRole('alert').textContent).toContain('Não foi possível carregar os membros.');
  fireEvent.click(screen.getByRole('button', { name: 'Tentar de novo' }));
  expect((screen.getByRole('button') as HTMLButtonElement).disabled).toBe(true);
  fim();
  await waitFor(() => expect((screen.getByRole('button') as HTMLButtonElement).disabled).toBe(false));
  expect(retry).toHaveBeenCalledTimes(1);
});
