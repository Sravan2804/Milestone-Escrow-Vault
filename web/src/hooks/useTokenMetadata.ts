import { useQuery } from '@tanstack/react-query';
import { isAddress, type Address } from 'viem';
import { usePublicClient } from 'wagmi';
import { NATIVE_ETH_ADDRESS, VAULT_CONFIG } from '../contracts/config';
import { erc20Abi } from '../contracts/erc20Abi';
import type { TokenMeta } from '../contracts/types';
import { NATIVE_ETH_META } from './useVaultOverview';

export interface TokenMetadataResult {
  meta: TokenMeta | null;
  isValidContract: boolean;
  balance?: bigint;
  allowance?: bigint;
  isLoading: boolean;
  error: string | null;
  refetch: () => void;
}

export function useTokenMetadata(
  tokenAddress: string | undefined,
  ownerAddress?: Address,
): TokenMetadataResult {
  const publicClient = usePublicClient({ chainId: VAULT_CONFIG.chainId });
  const trimmed = tokenAddress?.trim() ?? '';
  const isNative =
    trimmed.toLowerCase() === NATIVE_ETH_ADDRESS.toLowerCase();
  const isValidSyntax = isAddress(trimmed, { strict: false });

  const query = useQuery({
    queryKey: ['token-metadata', trimmed.toLowerCase(), ownerAddress?.toLowerCase() ?? ''],
    enabled: Boolean(publicClient && trimmed && isValidSyntax),
    staleTime: 10_000,
    queryFn: async () => {
      if (!publicClient) throw new Error('RPC client unavailable.');
      if (isNative) {
        const balance = ownerAddress
          ? await publicClient.getBalance({ address: ownerAddress })
          : undefined;
        return {
          meta: NATIVE_ETH_META,
          isValidContract: true,
          balance,
          allowance: undefined,
          error: null as string | null,
        };
      }

      const address = trimmed as Address;
      const code = await publicClient.getCode({ address });
      if (!code || code === '0x') {
        return {
          meta: null,
          isValidContract: false,
          balance: undefined,
          allowance: undefined,
          error: 'No smart contract found at this address on Base Sepolia.',
        };
      }

      const contracts = [
        { address, abi: erc20Abi, functionName: 'symbol' as const },
        { address, abi: erc20Abi, functionName: 'name' as const },
        { address, abi: erc20Abi, functionName: 'decimals' as const },
        ...(ownerAddress
          ? [
              {
                address,
                abi: erc20Abi,
                functionName: 'balanceOf' as const,
                args: [ownerAddress] as const,
              },
              {
                address,
                abi: erc20Abi,
                functionName: 'allowance' as const,
                args: [ownerAddress, VAULT_CONFIG.contractAddress] as const,
              },
            ]
          : []),
      ];

      const results = await publicClient.multicall({
        contracts,
        allowFailure: true,
      });

      const symbolRes = results[0];
      const nameRes = results[1];
      const decimalsRes = results[2];

      if (symbolRes.status !== 'success' || decimalsRes.status !== 'success') {
        return {
          meta: null,
          isValidContract: false,
          balance: undefined,
          allowance: undefined,
          error: 'This contract does not appear to implement standard ERC-20 symbol() and decimals().',
        };
      }

      return {
        meta: {
          address,
          symbol: String(symbolRes.result),
          name: nameRes.status === 'success' ? String(nameRes.result) : String(symbolRes.result),
          decimals: Number(decimalsRes.result),
          isNative: false,
        },
        isValidContract: true,
        balance:
          ownerAddress && results[3]?.status === 'success'
            ? (results[3].result as bigint)
            : undefined,
        allowance:
          ownerAddress && results[4]?.status === 'success'
            ? (results[4].result as bigint)
            : undefined,
        error: null as string | null,
      };
    },
  });

  if (!trimmed) {
    return {
      meta: null,
      isValidContract: false,
      isLoading: false,
      error: null,
      refetch: () => void query.refetch(),
    };
  }

  if (!isValidSyntax) {
    return {
      meta: null,
      isValidContract: false,
      isLoading: false,
      error: 'Enter a valid 0x token contract address.',
      refetch: () => void query.refetch(),
    };
  }

  return {
    meta: query.data?.meta ?? null,
    isValidContract: query.data?.isValidContract ?? false,
    balance: query.data?.balance,
    allowance: query.data?.allowance,
    isLoading: query.isLoading,
    error: query.data?.error ?? (query.isError ? 'Failed to inspect token on Base Sepolia.' : null),
    refetch: () => void query.refetch(),
  };
}
