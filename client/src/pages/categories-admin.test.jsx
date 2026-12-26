import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { CategoriesAdmin } from './Admin';
import { api } from '../services/api';

const mocked = vi.hoisted(() => ({ data: [{ _id: 'c1', name: 'Fittings' }, { _id: 'c2', name: 'Pipes' }] }));
vi.mock('../hooks/useResource', () => ({ useResource: () => ({ data: mocked.data, loading: false, error: '' }) }));

describe('category deletion choices', () => {
  beforeEach(() => vi.restoreAllMocks());

  it('defaults to moving products and requires the exact category name for the destructive choice', async () => {
    const user = userEvent.setup();
    vi.spyOn(api, 'get').mockResolvedValue({ data: { productCount: 2, activeCount: 1, archivedCount: 1,
      products: [{ name: 'PVC elbow', hidden: false }, { name: 'Old tee', hidden: true }] } });
    const remove = vi.spyOn(api, 'delete').mockResolvedValue({ data: { ok: true, deletedProducts: 2 } });
    render(<MemoryRouter><CategoriesAdmin/></MemoryRouter>);
    await user.click(screen.getAllByRole('button', { name: 'Delete' })[0]);
    const moveChoice = screen.getByRole('radio', { name: /Move products to another category, then delete/ });
    expect(moveChoice).toBeChecked();
    await user.click(screen.getByRole('radio', { name: /Delete category and all its products/ }));
    expect(screen.getByText('PVC elbow')).toBeInTheDocument();
    expect(screen.getByText('Old tee (hidden)')).toBeInTheDocument();
    const confirm = screen.getByRole('button', { name: 'Delete all products and category' });
    expect(confirm).toBeDisabled();
    const input = screen.getByLabelText('Type Fittings to confirm');
    await user.type(input, 'Fittings');
    expect(confirm).toBeEnabled();
    await user.click(confirm);
    await waitFor(() => expect(remove).toHaveBeenCalledWith('/categories/c1', { data: { deleteProducts: true } }));
  });
});
