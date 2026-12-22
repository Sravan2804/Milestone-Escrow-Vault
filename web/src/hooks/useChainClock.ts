import { useCallback, useEffect, useRef, useState } from 'react';
import { usePublicClient } from 'wagmi';
import { VAULT_CONFIG } from '../contracts/config';

/**
 * Keeps a live 1-second chain clock synchronized to Base Sepolia's latest
 * block.timestamp so deadline countdowns and button visibility match Solidity.
 *
 * Note: viem's default HTTP retries across fallback RPCs with a 12s per-request
 * timeout can exceed the 30s polling interval. We therefore allow a slow
 * successful read to advance `confirmedBlockTimestamp` monotonically while
 * rejecting stale (lower timestamp) writes, superseded errors, and writes from
 * an unmounted hook or previous publicClient.
 */
export function useChainClock() {
  const publicClient = usePublicClient({ chainId: VAULT_CONFIG.chainId });
  const offsetSecondsRef = useRef<number>(0);
  const requestGenRef = useRef<number>(0);
  const lastSuccessGenRef = useRef<number>(0);
  const effectGenRef = useRef<number>(0);
  const confirmedTimestampRef = useRef<bigint | null>(null);
  const [chainNow, setChainNow] = useState<bigint>(() =>
    BigInt(Math.floor(Date.now() / 1000)),
  );
  const [confirmedBlockTimestamp, setConfirmedBlockTimestamp] = useState<bigint | null>(null);
  const [isSynced, setIsSynced] = useState(false);
  const [syncError, setSyncError] = useState(false);

  const resync = useCallback(async () => {
    if (!publicClient) return;
    const effectGen = effectGenRef.current;
    const gen = ++requestGenRef.current;
    try {
      const block = await publicClient.getBlock({ blockTag: 'latest' });
      if (effectGen !== effectGenRef.current) return;

      const prevConfirmed = confirmedTimestampRef.current;
      const advancesBlock = prevConfirmed === null || block.timestamp > prevConfirmed;
      if (!advancesBlock && gen !== requestGenRef.current) return;

      if (prevConfirmed !== null && block.timestamp < prevConfirmed) {
        return;
      }

      const localSec = Math.floor(Date.now() / 1000);
      const blockSec = Number(block.timestamp);
      offsetSecondsRef.current = blockSec - localSec;
      confirmedTimestampRef.current = block.timestamp;
      if (gen > lastSuccessGenRef.current) {
        lastSuccessGenRef.current = gen;
      }
      setChainNow(block.timestamp);
      setConfirmedBlockTimestamp(block.timestamp);
      setIsSynced(true);
      setSyncError(false);
    } catch {
      if (effectGen !== effectGenRef.current || lastSuccessGenRef.current > gen) return;
      setSyncError(true);
    }
  }, [publicClient]);

  useEffect(() => {
    void resync();
    const resyncInterval = window.setInterval(() => {
      void resync();
    }, 30_000);
    return () => {
      effectGenRef.current += 1;
      requestGenRef.current += 1;
      window.clearInterval(resyncInterval);
    };
  }, [resync]);

  useEffect(() => {
    const tickInterval = window.setInterval(() => {
      const localSec = Math.floor(Date.now() / 1000);
      setChainNow(BigInt(localSec + offsetSecondsRef.current));
    }, 1000);
    return () => window.clearInterval(tickInterval);
  }, []);

  return { chainNow, confirmedBlockTimestamp, isSynced, syncError, resync };
}
