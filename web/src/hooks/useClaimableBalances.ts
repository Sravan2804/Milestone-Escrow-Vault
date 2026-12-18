import { useQuery } from '@tanstack/react-query';
import type { Address } from 'viem';
import { usePublicClient } from 'wagmi';
import { NATIVE_ETH_ADDRESS, VAULT_CONFIG } from '../contracts/config';
import { milestoneEscrowVaultAbi } from '../contracts/milestoneEscrowVaultAbi';
import type { ClaimableTokenItem } from '../contracts/types';
import { fetchTokenMetaMap } from './useVaultOverview';

export function useClaimableBalances(
  account: Address | undefined,
  knownTokenAddresses: Address[],
) {
  const publicClient = usePublicClient({ chainId: VAULT_CONFIG.chainId });

  const normalizedKey = knownTokenAddresses
    .map((a) => a.toLowerCase())
    .sort()
    .join(',');

  const query = useQuery<ClaimableTokenItem[]>({
    queryKey: [
      'claimable-balances',
      account?.toLowerCase() ?? '',
      normalizedKey,
    ],
    enabled: Boolean(publicClient && account),
    staleTime: 10_000,
    refetchInterval: 25_000,
    queryFn: async () => {
      if (!publicClient || !account) return [];

      const unique = new Map<string, Address>();
      unique.set(NATIVE_ETH_ADDRESS.toLowerCase(), NATIVE_ETH_ADDRESS);
      for (const addr of knownTokenAddresses) {
        unique.set(addr.toLowerCase(), addr);
      }

      const addresses = Array.from(unique.values());
      const metaMap = await fetchTokenMetaMap(publicClient, addresses);

      const results = await publicClient.multicall({
        contracts: addresses.map((token) => ({
          address: VAULT_CONFIG.contractAddress,
          abi: milestoneEscrowVaultAbi,
          functionName: 'claimableBalances' as const,
          args: [account, token] as const,
        })),
        allowFailure: true,
      });

      return addresses.map((addr, idx) => ({
        token: metaMap[addr.toLowerCase()],
        amount: results[idx]?.status === 'success' ? (results[idx].result as bigint) : 0n,
      }));
    },
  });

  const items = query.data ?? [];
  const nonZeroItems = items.filter((i) => i.amount > 0n);

  return {
    items,
    nonZeroItems,
    hasAnyClaimable: nonZeroItems.length > 0,
    isLoading: query.isLoading,
    refetch: query.refetch,
  };
}
