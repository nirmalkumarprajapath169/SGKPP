import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { ProductCard } from '../pages/Store';
import { money, statusName } from '../services/api';

const mocks = vi.hoisted(() => ({ add: vi.fn() }));
vi.mock('../context/AppContext', () => ({ useApp: () => ({ add: mocks.add }) }));
const product = { _id: 'p1', name: 'Graph Paper', category: { name: 'Stationery' }, pricePaise: 12500,
  unit: 'pack', moq: 5, stock: 7, enabled: true, images: [] };
describe('product card', () => {
  it('starts at MOQ and caps quantity at stock', async () => {
    const user = userEvent.setup();
    render(<MemoryRouter><ProductCard product={product}/></MemoryRouter>);
    expect(screen.getByText('5', { exact: true })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Increase quantity' }));
    await user.click(screen.getByRole('button', { name: 'Increase quantity' }));
    expect(screen.getByRole('button', { name: 'Increase quantity' })).toBeDisabled();
    await user.click(screen.getByRole('button', { name: 'Add' }));
    expect(mocks.add).toHaveBeenCalledWith(product, 7);
  });
  it('disables adding when stock is below MOQ', () => {
    render(<MemoryRouter><ProductCard product={{ ...product, stock: 2 }}/></MemoryRouter>);
    expect(screen.getByRole('button', { name: 'Add' })).toBeDisabled();
    expect(screen.getByText('Below minimum')).toBeInTheDocument();
  });
  it('labels zero stock as out of stock and disables adding', () => {
    render(<MemoryRouter><ProductCard product={{ ...product, stock: 0 }}/></MemoryRouter>);
    expect(screen.getByRole('button', { name: 'Add' })).toBeDisabled();
    expect(screen.getByText('Out of stock')).toBeInTheDocument();
  });
  it('formats monetary values and statuses', () => {
    expect(money(12500)).toContain('125');
    expect(statusName('ready')).toBe('Ready for pickup');
  });
});
