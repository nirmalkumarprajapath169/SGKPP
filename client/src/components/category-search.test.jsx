import { describe, it, expect, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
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
});
