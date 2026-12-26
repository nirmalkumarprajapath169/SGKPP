import { describe, it, expect, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { Checkout } from './Cart';

const mocks = vi.hoisted(() => ({
  post: vi.fn(), get: vi.fn(), updateCart: vi.fn(),
  product: { _id: 'p1', name: 'Paper', variantId: 'bbbbbbbbbbbbbbbbbbbbbbbb', variantName: 'Black', pricePaise: 10000,
    moq: 5, stock: 20, enabled: true, quantity: 5,
    variants: [{ _id: 'bbbbbbbbbbbbbbbbbbbbbbbb', name: 'Black', pricePaise: 10000, stock: 20 }] }
}));
vi.mock('../context/AppContext', () => ({ cartLineKey: item => String(item._id) + ':' + (item.variantId || ''), useApp: () => ({
  user: { name: 'Buyer', phone: '9876543210' }, settings: { open: true, minOrderPaise: 0 },
  cart: [mocks.product], updateCart: mocks.updateCart
}) }));
vi.mock('../services/api', async importOriginal => {
  const actual = await importOriginal();
  return { ...actual, api: { get: mocks.get, post: mocks.post } };
});
vi.mock('../hooks/useResource', () => ({ useResource: () => ({
  loading: false, error: '', data: { timezone: 'Asia/Kolkata', slots: [
    { date: '2099-01-01', startsAt: '2099-01-01T04:00:00.000Z', endsAt: '2099-01-01T04:30:00.000Z', timezone: 'Asia/Kolkata' }
  ] }
}) }));
describe('pickup checkout', () => {
  it('requires a pickup slot and submits only in-store payment details', async () => {
    mocks.get.mockResolvedValue({ data: mocks.product });
    mocks.post.mockResolvedValue({ data: { _id: 'order1' } });
    const user = userEvent.setup();
    render(<MemoryRouter><Routes><Route path="/" element={<Checkout/>}/><Route path="/orders/:id" element={<p>Confirmation</p>}/></Routes></MemoryRouter>);
    expect(screen.queryByLabelText(/address/i)).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Confirm order' })).toBeDisabled();
    await user.selectOptions(screen.getByLabelText('Pickup date'), '2099-01-01');
    await user.selectOptions(screen.getByLabelText('Pickup time slot'), '2099-01-01T04:00:00.000Z');
    await user.click(screen.getByLabelText('UPI at pickup'));
    await waitFor(() => expect(screen.getByRole('button', { name: 'Confirm order' })).toBeEnabled());
    await user.click(screen.getByRole('button', { name: 'Confirm order' }));
    await screen.findByText('Confirmation');
    const [path, body] = mocks.post.mock.calls[0];
    expect(path).toBe('/orders');
    expect(body.pickupStart).toBe('2099-01-01T04:00:00.000Z');
    expect(body.paymentMethod).toBe('upi');
    expect(body.contact).toEqual({ name: 'Buyer', phone: '9876543210' });
    expect(body.items).toEqual([{ product: 'p1', variantId: 'bbbbbbbbbbbbbbbbbbbbbbbb', quantity: 5 }]);
  });
});
