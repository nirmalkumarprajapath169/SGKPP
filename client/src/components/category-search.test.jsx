import { describe, it, expect, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { CategorySearch, filterCategories } from './Common';

const categories = [{ _id: '1', name: 'Plastic Pipes' }, { _id: '2', name: 'PVC Covers' }, { _id: '3', name: 'Pipe Fittings' }];

describe('category search', () => {
  it('filters partial names without case sensitivity', () => {
    expect(filterCategories(categories, 'pIpE').map(category => category.name)).toEqual(['Plastic Pipes', 'Pipe Fittings']);
    expect(filterCategories(categories, ' pvc ').map(category => category.name)).toEqual(['PVC Covers']);
    expect(filterCategories(categories, 'not here')).toEqual([]);
  });
  it('shows the category placeholder and clears entered text', () => {
    const onChange = vi.fn();
    render(<CategorySearch value="pipe" onChange={onChange}/>);
    expect(screen.getByRole('textbox', { name: 'Search categories' })).toHaveAttribute('placeholder', 'Search categories...');
    fireEvent.click(screen.getByRole('button', { name: 'Clear category search' }));
    expect(onChange).toHaveBeenCalledWith('');
  });
  it('updates typed text immediately and emits only the final query after 300ms', () => {
    vi.useFakeTimers();
    const onChange = vi.fn();
    render(<CategorySearch value="" onChange={onChange}/>);
    const input = screen.getByRole('textbox', { name: 'Search categories' });
    input.focus();
    fireEvent.change(input, { target: { value: 'p' } });
    expect(input).toHaveValue('p');
    fireEvent.change(input, { target: { value: 'pipes' } });
    expect(input).toHaveFocus();
    act(() => vi.advanceTimersByTime(299));
    expect(onChange).not.toHaveBeenCalled();
    act(() => vi.advanceTimersByTime(1));
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange).toHaveBeenCalledWith('pipes');
    vi.useRealTimers();
  });
  it('does not rerender the owning page for each draft character', () => {
    let pageRenders = 0;
    function Page() { pageRenders++; return <CategorySearch value="" onChange={() => {}}/>; }
    render(<Page/>);
    const input = screen.getByRole('textbox', { name: 'Search categories' });
    fireEvent.change(input, { target: { value: 'p' } });
    fireEvent.change(input, { target: { value: 'pipes' } });
    expect(input).toHaveValue('pipes');
    expect(pageRenders).toBe(1);
  });
});
