import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, renderHook, waitFor } from '@testing-library/react';

const mocks = vi.hoisted(() => ({ get: vi.fn() }));
vi.mock('../services/api', () => ({ api: { get: mocks.get }, message: error => error.message }));
import { useResource } from './useResource';

function deferred() {
  let resolve;
  const promise = new Promise(done => { resolve = done; });
  return { promise, resolve };
}

describe('useResource search behavior', () => {
  afterEach(() => mocks.get.mockReset());

  it('keeps existing results visible while a changed search is loading', async () => {
    const next = deferred();
    mocks.get.mockResolvedValueOnce({ data: { items: ['existing'] } }).mockReturnValueOnce(next.promise);
    const { result, rerender } = renderHook(({ search }) => useResource('/products', { search }), { initialProps: { search: '' } });
    await waitFor(() => expect(result.current.data?.items).toEqual(['existing']));
    rerender({ search: 'new' });
    expect(result.current.loading).toBe(false);
    expect(result.current.data.items).toEqual(['existing']);
    await act(async () => next.resolve({ data: { items: ['new result'] } }));
    await waitFor(() => expect(result.current.data.items).toEqual(['new result']));
  });

  it('aborts older requests and ignores their late results', async () => {
    const oldRequest = deferred(), currentRequest = deferred();
    mocks.get.mockReturnValueOnce(oldRequest.promise).mockReturnValueOnce(currentRequest.promise);
    const { result, rerender } = renderHook(({ search }) => useResource('/products', { search }), { initialProps: { search: 'older' } });
    await waitFor(() => expect(mocks.get).toHaveBeenCalledTimes(1));
    const oldSignal = mocks.get.mock.calls[0][1].signal;
    rerender({ search: 'current' });
    await waitFor(() => expect(mocks.get).toHaveBeenCalledTimes(2));
    expect(oldSignal.aborted).toBe(true);
    await act(async () => currentRequest.resolve({ data: 'current result' }));
    await waitFor(() => expect(result.current.data).toBe('current result'));
    await act(async () => oldRequest.resolve({ data: 'stale result' }));
    expect(result.current.data).toBe('current result');
  });
});
