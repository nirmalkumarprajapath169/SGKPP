import { beforeEach, describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { ProductCard } from '../pages/Store';
import { money, statusName } from '../services/api';

const mocks = vi.hoisted(() => ({ add: vi.fn(), cart: [], updateCart: vi.fn() }));
vi.mock('../context/AppContext', () => ({ useApp: () => ({ add: mocks.add, cart: mocks.cart, updateCart: mocks.updateCart }) }));
const product = { _id: 'p1', name: 'Graph Paper', category: { name: 'Stationery' }, pricePaise: 12500,
  unit: 'pack', moq: 5, stock: 7, enabled: true, images: [] };

describe('product card', () => {
  beforeEach(() => {
    mocks.add.mockReset().mockReturnValue(true);
    mocks.cart = [];
    mocks.updateCart.mockReset().mockImplementation(update => {
      mocks.cart = typeof update === 'function' ? update(mocks.cart) : update;
    });
  });

  it('shows only an accessible cart button when the product is not in the cart and adds MOQ', async () => {
    const user = userEvent.setup();
    render(<MemoryRouter><ProductCard product={product}/></MemoryRouter>);
    const addButton = screen.getByRole('button', { name: 'Add Graph Paper to cart at minimum quantity 5' });
    expect(addButton).toBeEnabled();
    expect(screen.queryByRole('button', { name: 'Increase Graph Paper quantity' })).not.toBeInTheDocument();
    await user.click(addButton);
    expect(mocks.add).toHaveBeenCalledTimes(1);
    expect(mocks.add).toHaveBeenCalledWith(product, 5);
  });

  it('locks repeated taps so the minimum is added only once', async () => {
    const user = userEvent.setup();
    render(<MemoryRouter><ProductCard product={product}/></MemoryRouter>);
    await user.dblClick(screen.getByRole('button', { name: 'Add Graph Paper to cart at minimum quantity 5' }));
    expect(mocks.add).toHaveBeenCalledTimes(1);
  });

  it('shows actual cart quantity, caps at stock, and updates using the card controls', async () => {
    const user = userEvent.setup();
    mocks.cart = [{ ...product, quantity: 6 }];
    const view = render(<MemoryRouter><ProductCard product={product}/></MemoryRouter>);
    expect(screen.getByText('6', { exact: true })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Increase Graph Paper quantity' }));
    view.rerender(<MemoryRouter><ProductCard product={product}/></MemoryRouter>);
    expect(screen.getByText('7', { exact: true })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Increase Graph Paper quantity' })).toBeDisabled();
    await user.click(screen.getByRole('button', { name: 'Decrease Graph Paper quantity' }));
    view.rerender(<MemoryRouter><ProductCard product={product}/></MemoryRouter>);
    expect(screen.getByText('6', { exact: true })).toBeInTheDocument();
  });

  it('removes the item at MOQ and returns to the cart icon', async () => {
    const user = userEvent.setup();
    mocks.cart = [{ ...product, quantity: product.moq }];
    const view = render(<MemoryRouter><ProductCard product={product}/></MemoryRouter>);
    await user.click(screen.getByRole('button', { name: 'Remove Graph Paper from cart' }));
    view.rerender(<MemoryRouter><ProductCard product={product}/></MemoryRouter>);
    expect(mocks.cart).toHaveLength(0);
    expect(screen.getByRole('button', { name: 'Add Graph Paper to cart at minimum quantity 5' })).toBeInTheDocument();
  });

  it('disables adding when stock is below MOQ', () => {
    render(<MemoryRouter><ProductCard product={{ ...product, stock: 2 }}/></MemoryRouter>);
    expect(screen.getByRole('button', { name: 'Add Graph Paper to cart at minimum quantity 5' })).toBeDisabled();
    expect(screen.getByText('Below minimum')).toBeInTheDocument();
  });

  it('labels zero stock as out of stock and disables adding', () => {
    render(<MemoryRouter><ProductCard product={{ ...product, stock: 0 }}/></MemoryRouter>);
    expect(screen.getByRole('button', { name: 'Add Graph Paper to cart at minimum quantity 5' })).toBeDisabled();
    expect(screen.getByText('Out of stock')).toBeInTheDocument();
  });

  it('formats monetary values and statuses', () => {
    expect(money(12500)).toContain('125');
    expect(statusName('ready')).toBe('Ready for pickup');
  });
});
