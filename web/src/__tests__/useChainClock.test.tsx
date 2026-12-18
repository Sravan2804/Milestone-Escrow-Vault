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
});
