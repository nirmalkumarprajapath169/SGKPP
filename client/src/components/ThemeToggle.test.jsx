import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { ThemeToggle } from './ThemeToggle';

afterEach(() => {
  cleanup();
  localStorage.clear();
  delete document.documentElement.dataset.theme;
});

describe('site theme toggle', () => {
  it('switches between day and night and remembers the choice', () => {
    document.documentElement.dataset.theme = 'night';
    render(<ThemeToggle/>);

    fireEvent.click(screen.getByRole('button', { name: 'Switch to day mode' }));
    expect(document.documentElement.dataset.theme).toBe('day');
    expect(localStorage.getItem('sgkpp-theme')).toBe('day');

    fireEvent.click(screen.getByRole('button', { name: 'Switch to night mode' }));
    expect(document.documentElement.dataset.theme).toBe('night');
    expect(localStorage.getItem('sgkpp-theme')).toBe('night');
  });
});
