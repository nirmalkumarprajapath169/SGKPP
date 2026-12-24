import { describe, it, expect, vi, afterEach } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { InstallApp } from './InstallApp';

afterEach(() => { cleanup(); vi.restoreAllMocks(); });

describe('PWA install controls', () => {
  it('shows the install button when the browser offers its install prompt', () => {
    render(<InstallApp/>);
    const event = new Event('beforeinstallprompt', { cancelable: true });
    event.prompt = vi.fn();
    event.userChoice = Promise.resolve({ outcome: 'accepted' });
    fireEvent(window, event);
    expect(screen.getByRole('button', { name: /install app/i })).toBeInTheDocument();
  });
  it('gives iPhone users Safari home screen instructions', () => {
    vi.spyOn(window.navigator, 'userAgent', 'get').mockReturnValue('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)');
    render(<InstallApp/>);
    expect(screen.getByText('Add to Home Screen', { selector: 'summary' })).toBeInTheDocument();
    expect(screen.getByText(/In Safari, tap the Share button/)).toBeInTheDocument();
  });
});
