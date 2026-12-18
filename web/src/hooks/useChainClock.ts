import { useCallback, useEffect, useRef, useState } from 'react';
import { usePublicClient } from 'wagmi';
import { VAULT_CONFIG } from '../contracts/config';

/**
 * Keeps a live 1-second chain clock synchronized to Base Sepolia's latest
 * block.timestamp so deadline countdowns and button visibility match Solidity.
 */
export function useChainClock() {
  const publicClient = usePublicClient({ chainId: VAULT_CONFIG.chainId });
  const offsetSecondsRef = useRef<number>(0);
  const requestGenRef = useRef<number>(0);
  const [chainNow, setChainNow] = useState<bigint>(() =>
    BigInt(Math.floor(Date.now() / 1000)),
  );
  const [confirmedBlockTimestamp, setConfirmedBlockTimestamp] = useState<bigint | null>(null);
  const [isSynced, setIsSynced] = useState(false);
  const [syncError, setSyncError] = useState(false);

  const resync = useCallback(async () => {
    if (!publicClient) return;
    const gen = ++requestGenRef.current;
    try {
      const block = await publicClient.getBlock({ blockTag: 'latest' });
      if (gen !== requestGenRef.current) return;
      const localSec = Math.floor(Date.now() / 1000);
      const blockSec = Number(block.timestamp);
      offsetSecondsRef.current = blockSec - localSec;
      setChainNow(block.timestamp);
      setConfirmedBlockTimestamp(block.timestamp);
      setIsSynced(true);
      setSyncError(false);
    } catch {
      if (gen !== requestGenRef.current) return;
      setSyncError(true);
    }
  }, [publicClient]);

  useEffect(() => {
    void resync();
    const resyncInterval = window.setInterval(() => {
      void resync();
    }, 30_000);
    return () => {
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
