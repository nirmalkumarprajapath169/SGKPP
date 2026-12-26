import { beforeEach, describe, it, expect, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { Home, ProductCard, ProductDetails } from '../pages/Store';
import { money, statusName } from '../services/api';

const mocks = vi.hoisted(() => ({ add: vi.fn(), cart: [], updateCart: vi.fn(), settings: null, resource: { data: null, loading: false, error: '' } }));
vi.mock('../context/AppContext', () => ({ useApp: () => ({ add: mocks.add, cart: mocks.cart, updateCart: mocks.updateCart, settings: mocks.settings }) }));
vi.mock('../hooks/useResource', () => ({ useResource: () => mocks.resource, useDebounce: value => value }));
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
  it('swipes the product gallery horizontally and keeps arrows, count, and thumbnails in sync', async () => {
    mocks.resource = { loading: false, error: '', data: { ...product, description: 'Test product', images: [
      { publicId: 'one', url: 'https://example.com/one.jpg' }, { publicId: 'two', url: 'https://example.com/two.jpg' }
    ] } };
    const view = render(<MemoryRouter initialEntries={['/products/p1']}><Routes><Route path="/products/:id" element={<ProductDetails/>}/></Routes></MemoryRouter>);
    const imageBox = view.container.querySelector('.detail-image');
    fireEvent.touchStart(imageBox, { touches: [{ clientX: 220, clientY: 100 }] });
    fireEvent.touchEnd(imageBox, { changedTouches: [{ clientX: 120, clientY: 105 }] });
    expect(screen.getByText('2/2')).toBeInTheDocument();
    expect(view.container.querySelector('.detail-image img')).toHaveAttribute('src', 'https://example.com/two.jpg');
    expect(screen.getByRole('button', { name: 'View image 2' })).toHaveAttribute('aria-current', 'true');
    await userEvent.setup().click(screen.getByRole('button', { name: 'Previous product image' }));
    expect(screen.getByText('1/2')).toBeInTheDocument();
    expect(view.container.querySelector('.detail-image img')).toHaveAttribute('src', 'https://example.com/one.jpg');
  });
});

describe('home shop contact', () => {
  it('shows the shop name and a tap-to-call phone link', () => {
    mocks.settings = { shopName: 'Shree Sundha Plast', phone: '+919876543210' };
    render(<MemoryRouter><Home/></MemoryRouter>);
    expect(screen.getByText('Shree Sundha Plast')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: '+919876543210' })).toHaveAttribute('href', 'tel:+919876543210');
    mocks.settings = null;
  });
});
