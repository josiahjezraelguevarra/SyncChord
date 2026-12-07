import { renderHook, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useWakeLock } from '../useWakeLock';

describe('useWakeLock', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    delete (navigator as unknown as { wakeLock?: unknown }).wakeLock;
  });

  it('gracefully degrades when navigator.wakeLock is unavailable', () => {
    delete (navigator as unknown as { wakeLock?: unknown }).wakeLock;
    const { result } = renderHook(() => useWakeLock(true));
    expect(result.current.supported).toBe(false);
    expect(result.current.active).toBe(false);
  });

  it('acquires wakeLock on mount and releases it on unmount', async () => {
    const releaseMock = vi.fn(async () => {});
    const requestMock = vi.fn(async () => ({
      released: false,
      release: releaseMock,
    }));

    Object.defineProperty(navigator, 'wakeLock', {
      configurable: true,
      value: { request: requestMock },
    });

    const { result, unmount } = renderHook(() => useWakeLock(true));
    await waitFor(() => expect(result.current.active).toBe(true));
    expect(requestMock).toHaveBeenCalledWith('screen');

    unmount();
    expect(releaseMock).toHaveBeenCalledTimes(1);
  });
});
