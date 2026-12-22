import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const getBlockMock = vi.fn();
const mockPublicClient = { getBlock: getBlockMock };

vi.mock('wagmi', async () => {
  const actual = await vi.importActual<typeof import('wagmi')>('wagmi');
  return {
    ...actual,
    usePublicClient: () => mockPublicClient,
  };
});

import { useChainClock } from '../hooks/useChainClock';

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

describe('useChainClock request generation guard', () => {
  beforeEach(() => {
    getBlockMock.mockReset();
  });

  it('ignores a superseded older response so it cannot overwrite the latest confirmed timestamp', async () => {
    const first = deferred<{ timestamp: bigint }>();
    const second = deferred<{ timestamp: bigint }>();

    getBlockMock.mockReturnValueOnce(first.promise).mockReturnValueOnce(second.promise);

    const { result } = renderHook(() => useChainClock());

    // Start newer resync while initial request is still in flight.
    let secondCall!: Promise<void>;
    act(() => {
      secondCall = result.current.resync();
    });

    // Resolve newer request first (timestamp 2000).
    await act(async () => {
      second.resolve({ timestamp: 2000n });
      await secondCall;
    });
    expect(result.current.confirmedBlockTimestamp).toBe(2000n);
    expect(result.current.chainNow).toBe(2000n);
    expect(result.current.isSynced).toBe(true);
    expect(result.current.syncError).toBe(false);

    // Late resolution of older request (timestamp 1000) must be ignored.
    await act(async () => {
      first.resolve({ timestamp: 1000n });
      await first.promise;
    });
    expect(result.current.confirmedBlockTimestamp).toBe(2000n);
    expect(result.current.chainNow).toBe(2000n);
  });

  it('ignores a superseded older rejection so it cannot flip syncError', async () => {
    const first = deferred<{ timestamp: bigint }>();
    const second = deferred<{ timestamp: bigint }>();

    getBlockMock.mockReturnValueOnce(first.promise).mockReturnValueOnce(second.promise);

    const { result } = renderHook(() => useChainClock());

    let secondCall!: Promise<void>;
    act(() => {
      secondCall = result.current.resync();
    });

    await act(async () => {
      second.resolve({ timestamp: 3000n });
      await secondCall;
    });
    expect(result.current.syncError).toBe(false);
    expect(result.current.confirmedBlockTimestamp).toBe(3000n);

    await act(async () => {
      first.reject(new Error('stale rpc timeout'));
      await first.promise.catch(() => undefined);
    });
    expect(result.current.syncError).toBe(false);
    expect(result.current.confirmedBlockTimestamp).toBe(3000n);
  });

  it('allows a slow successful read spanning the 30s polling interval to advance confirmedBlockTimestamp', async () => {
    vi.useFakeTimers();
    try {
      const slowFirst = deferred<{ timestamp: bigint }>();
      const pendingSecond = deferred<{ timestamp: bigint }>();

      getBlockMock
        .mockReturnValueOnce(slowFirst.promise)
        .mockReturnValueOnce(pendingSecond.promise);

      const { result } = renderHook(() => useChainClock());

      // Advance past the 30s poll interval while the first read is still in flight.
      await act(async () => {
        vi.advanceTimersByTime(30_000);
      });
      expect(getBlockMock).toHaveBeenCalledTimes(2);

      // Slow first read succeeds with a newer block while poll #2 is still pending.
      await act(async () => {
        slowFirst.resolve({ timestamp: 2500n });
        await slowFirst.promise;
      });
      expect(result.current.confirmedBlockTimestamp).toBe(2500n);
      expect(result.current.isSynced).toBe(true);
      expect(result.current.syncError).toBe(false);
    } finally {
      vi.useRealTimers();
    }
  });

  it('surfaces syncError on repeated failures even when newer polls have already started', async () => {
    const first = deferred<{ timestamp: bigint }>();
    const second = deferred<{ timestamp: bigint }>();
    const third = deferred<{ timestamp: bigint }>();

    getBlockMock
      .mockReturnValueOnce(first.promise)
      .mockReturnValueOnce(second.promise)
      .mockReturnValueOnce(third.promise);

    const { result } = renderHook(() => useChainClock());

    // Start poll #2 while poll #1 is pending, then reject poll #1.
    act(() => {
      void result.current.resync();
    });
    await act(async () => {
      first.reject(new Error('rpc timeout 1'));
      await first.promise.catch(() => undefined);
    });
    expect(result.current.syncError).toBe(true);

    // Start poll #3 while poll #2 is pending, then reject poll #2.
    act(() => {
      void result.current.resync();
    });
    await act(async () => {
      second.reject(new Error('rpc timeout 2'));
      await second.promise.catch(() => undefined);
    });
    expect(result.current.syncError).toBe(true);

    // Finally poll #3 succeeds -> syncError clears.
    await act(async () => {
      third.resolve({ timestamp: 4000n });
      await third.promise;
    });
    expect(result.current.syncError).toBe(false);
    expect(result.current.confirmedBlockTimestamp).toBe(4000n);
  });
});
