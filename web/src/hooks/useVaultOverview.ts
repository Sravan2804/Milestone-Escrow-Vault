import { useQuery } from '@tanstack/react-query';
import { type Address } from 'viem';
import { usePublicClient } from 'wagmi';
import {
  BASE_SEPOLIA_USDC_ADDRESS,
  NATIVE_ETH_ADDRESS,
  VAULT_CONFIG,
} from '../contracts/config';
import { erc20Abi } from '../contracts/erc20Abi';
import { milestoneEscrowVaultAbi } from '../contracts/milestoneEscrowVaultAbi';
import type {
  EscrowRecord,
  EscrowStatusValue,
  TokenMeta,
  TokenTotals,
} from '../contracts/types';
import { truncateAddress } from '../lib/format';

export const NATIVE_ETH_META: TokenMeta = {
  address: NATIVE_ETH_ADDRESS,
  symbol: 'ETH',
  name: 'Ether',
  decimals: 18,
  isNative: true,
};

export interface VaultOverviewData {
  totalEscrows: bigint;
  escrows: EscrowRecord[];
  discoveredTokens: TokenMeta[];
  tokenMetaByAddress: Record<string, TokenMeta>;
  totalsByToken: TokenTotals[];
}

const CHUNK_SIZE = 25;

export async function fetchTokenMetaMap(
  publicClient: NonNullable<ReturnType<typeof usePublicClient>>,
  addresses: Address[],
): Promise<Record<string, TokenMeta>> {
  const uniqueMap = new Map<string, Address>();
  uniqueMap.set(NATIVE_ETH_ADDRESS.toLowerCase(), NATIVE_ETH_ADDRESS);
  for (const addr of addresses) {
    uniqueMap.set(addr.toLowerCase(), addr);
  }

  const map: Record<string, TokenMeta> = {
    [NATIVE_ETH_ADDRESS.toLowerCase()]: NATIVE_ETH_META,
  };

  const erc20s = Array.from(uniqueMap.values()).filter(
    (addr) => addr.toLowerCase() !== NATIVE_ETH_ADDRESS.toLowerCase(),
  );
  if (erc20s.length === 0) return map;

  const calls = erc20s.flatMap((address) => [
    { address, abi: erc20Abi, functionName: 'symbol' as const },
    { address, abi: erc20Abi, functionName: 'name' as const },
    { address, abi: erc20Abi, functionName: 'decimals' as const },
  ]);

  const results = await publicClient.multicall({
    contracts: calls,
    allowFailure: true,
  });

  erc20s.forEach((address, idx) => {
    const sym = results[idx * 3];
    const name = results[idx * 3 + 1];
    const dec = results[idx * 3 + 2];
    const isUsdc = address.toLowerCase() === BASE_SEPOLIA_USDC_ADDRESS.toLowerCase();
    map[address.toLowerCase()] = {
      address,
      symbol:
        sym?.status === 'success' && typeof sym.result === 'string'
          ? sym.result
          : isUsdc
            ? 'USDC'
            : truncateAddress(address, 4, 4),
      name:
        name?.status === 'success' && typeof name.result === 'string'
          ? name.result
          : isUsdc
            ? 'USD Coin'
            : 'ERC-20 Token',
      decimals:
        dec?.status === 'success' && typeof dec.result === 'number'
          ? dec.result
          : isUsdc
            ? 6
            : 18,
      isNative: false,
    };
  });

  return map;
}

export function useVaultOverview() {
  const publicClient = usePublicClient({ chainId: VAULT_CONFIG.chainId });

  return useQuery<VaultOverviewData>({
    queryKey: ['vault-overview', VAULT_CONFIG.contractAddress],
    enabled: Boolean(publicClient),
    staleTime: 15_000,
    refetchInterval: 30_000,
    queryFn: async () => {
      if (!publicClient) {
        throw new Error('Base Sepolia RPC client is not initialized.');
      }

      const nextEscrowId = await publicClient.readContract({
        address: VAULT_CONFIG.contractAddress,
        abi: milestoneEscrowVaultAbi,
        functionName: 'nextEscrowId',
      });

      const escrows: EscrowRecord[] = [];
      const total = Number(nextEscrowId);

      for (let start = 0; start < total; start += CHUNK_SIZE) {
        const end = Math.min(total, start + CHUNK_SIZE);
        const batchCalls = [];
        for (let i = start; i < end; i++) {
          batchCalls.push({
            address: VAULT_CONFIG.contractAddress,
            abi: milestoneEscrowVaultAbi,
            functionName: 'getEscrow' as const,
            args: [BigInt(i)] as const,
          });
        }
        const results = await publicClient.multicall({
          contracts: batchCalls,
          allowFailure: true,
        });

        results.forEach((res, offset) => {
          if (res.status === 'success') {
            const raw = res.result;
            escrows.push({
              id: BigInt(start + offset),
              client: raw.client,
              provider: raw.provider,
              arbiter: raw.arbiter,
              token: raw.token,
              reviewWindow: raw.reviewWindow,
              arbitrationWindow: raw.arbitrationWindow,
              fundedAt: raw.fundedAt,
              status: Number(raw.status) as EscrowStatusValue,
              milestoneCount: Number(raw.milestoneCount),
              settledCount: Number(raw.settledCount),
              totalAmount: raw.totalAmount,
              remainingBalance: raw.remainingBalance,
            });
          }
        });
      }

      // Newest escrows first while keeping Escrow #0 easy to inspect
      const discoveredSet = new Map<string, Address>();
      discoveredSet.set(NATIVE_ETH_ADDRESS.toLowerCase(), NATIVE_ETH_ADDRESS);
      for (const e of escrows) {
        discoveredSet.set(e.token.toLowerCase(), e.token);
      }

      const tokenAddresses = Array.from(discoveredSet.values());
      const tokenMetaByAddress = await fetchTokenMetaMap(publicClient, tokenAddresses);

      const totalsCalls = tokenAddresses.flatMap((token) => [
        {
          address: VAULT_CONFIG.contractAddress,
          abi: milestoneEscrowVaultAbi,
          functionName: 'totalLocked' as const,
          args: [token] as const,
        },
        {
          address: VAULT_CONFIG.contractAddress,
          abi: milestoneEscrowVaultAbi,
          functionName: 'totalClaimable' as const,
          args: [token] as const,
        },
      ]);

      const totalsResults = await publicClient.multicall({
        contracts: totalsCalls,
        allowFailure: true,
      });

      const totalsByToken: TokenTotals[] = tokenAddresses.map((addr, idx) => ({
        token: tokenMetaByAddress[addr.toLowerCase()],
        totalLocked:
          totalsResults[idx * 2]?.status === 'success'
            ? (totalsResults[idx * 2].result as bigint)
            : 0n,
        totalClaimable:
          totalsResults[idx * 2 + 1]?.status === 'success'
            ? (totalsResults[idx * 2 + 1].result as bigint)
            : 0n,
      }));

      return {
        totalEscrows: nextEscrowId,
        escrows: escrows.sort((a, b) => (a.id > b.id ? -1 : a.id < b.id ? 1 : 0)),
        discoveredTokens: tokenAddresses.map(
          (addr) => tokenMetaByAddress[addr.toLowerCase()],
        ),
        tokenMetaByAddress,
        totalsByToken,
      };
    },
  });
}
