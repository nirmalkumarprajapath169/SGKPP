import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { OrderDetail } from './Orders';

const mocks = vi.hoisted(() => ({ add: vi.fn(), notify: vi.fn(), get: vi.fn(), order: null }));
vi.mock('../context/AppContext', () => ({ useApp: () => ({ add: mocks.add, notify: mocks.notify }) }));
vi.mock('../hooks/useResource', () => ({ useResource: () => ({ data: mocks.order, loading: false, error: '' }) }));
vi.mock('../services/api', async importOriginal => {
  const actual = await importOriginal();
  return { ...actual, api: { get: mocks.get } };
});

describe('variant order history and reorder', () => {
  it('shows the saved colour and reorders that colour selection', async () => {
    const variant = { _id: 'aaaaaaaaaaaaaaaaaaaaaaaa', name: 'Blue', pricePaise: 200, stock: 8 };
    const product = { _id: 'p2', name: 'Colour Paper', pricePaise: 200, moq: 2, stock: 8, enabled: true, variants: [variant] };
    mocks.order = { _id: 'order1', token: 'ORD-TEST-0001', createdAt: new Date().toISOString(), status: 'completed',
      history: [{ status: 'completed', at: new Date().toISOString() }], items: [{ product: 'p2', variantId: variant._id,
        variantName: 'Blue', name: 'Colour Paper', pricePaise: 200, quantity: 2, unit: 'piece', subtotalPaise: 400 }],
      totalPaise: 400, paymentMethod: 'cash', paid: true, contact: { name: 'Buyer', phone: '9876543210' } };
    mocks.get.mockResolvedValue({ data: product }); mocks.add.mockReturnValue(true);
    const user = userEvent.setup();
    render(<MemoryRouter initialEntries={['/orders/order1']}><Routes>
      <Route path="/orders/:id" element={<OrderDetail/>}/><Route path="/cart" element={<p>Cart</p>}/>
    </Routes></MemoryRouter>);
    expect(screen.getByText(/Colour Paper · Blue/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Reorder' }));
    expect(await screen.findByText('Cart')).toBeInTheDocument();
    expect(mocks.add).toHaveBeenCalledWith(product, 2, variant);
  });
});
