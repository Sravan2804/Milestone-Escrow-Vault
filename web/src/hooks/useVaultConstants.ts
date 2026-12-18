import { useReadContracts } from 'wagmi';
import { VAULT_CONFIG, VAULT_FALLBACK_CONSTANTS } from '../contracts/config';
import { milestoneEscrowVaultAbi } from '../contracts/milestoneEscrowVaultAbi';
import type { VaultConstants } from '../contracts/types';

export function useVaultConstants(): { constants: VaultConstants; isLoading: boolean } {
  const { data, isLoading } = useReadContracts({
    contracts: [
      {
        address: VAULT_CONFIG.contractAddress,
        abi: milestoneEscrowVaultAbi,
        functionName: 'MAX_MILESTONES',
        chainId: VAULT_CONFIG.chainId,
      },
      {
        address: VAULT_CONFIG.contractAddress,
        abi: milestoneEscrowVaultAbi,
        functionName: 'MIN_DELIVERY_WINDOW',
        chainId: VAULT_CONFIG.chainId,
      },
      {
        address: VAULT_CONFIG.contractAddress,
        abi: milestoneEscrowVaultAbi,
        functionName: 'MAX_DELIVERY_WINDOW',
        chainId: VAULT_CONFIG.chainId,
      },
      {
        address: VAULT_CONFIG.contractAddress,
        abi: milestoneEscrowVaultAbi,
        functionName: 'MIN_REVIEW_WINDOW',
        chainId: VAULT_CONFIG.chainId,
      },
      {
        address: VAULT_CONFIG.contractAddress,
        abi: milestoneEscrowVaultAbi,
        functionName: 'MAX_REVIEW_WINDOW',
        chainId: VAULT_CONFIG.chainId,
      },
      {
        address: VAULT_CONFIG.contractAddress,
        abi: milestoneEscrowVaultAbi,
        functionName: 'MIN_ARBITRATION_WINDOW',
        chainId: VAULT_CONFIG.chainId,
      },
      {
        address: VAULT_CONFIG.contractAddress,
        abi: milestoneEscrowVaultAbi,
        functionName: 'MAX_ARBITRATION_WINDOW',
        chainId: VAULT_CONFIG.chainId,
      },
    ],
    query: {
      staleTime: 60 * 60 * 1000,
    },
  });

  const constants: VaultConstants = {
    maxMilestones:
      data?.[0]?.status === 'success'
        ? Number(data[0].result)
        : VAULT_FALLBACK_CONSTANTS.maxMilestones,
    minDeliveryWindow:
      data?.[1]?.status === 'success'
        ? data[1].result
        : VAULT_FALLBACK_CONSTANTS.minDeliveryWindow,
    maxDeliveryWindow:
      data?.[2]?.status === 'success'
        ? data[2].result
        : VAULT_FALLBACK_CONSTANTS.maxDeliveryWindow,
    minReviewWindow:
      data?.[3]?.status === 'success'
        ? data[3].result
        : VAULT_FALLBACK_CONSTANTS.minReviewWindow,
    maxReviewWindow:
      data?.[4]?.status === 'success'
        ? data[4].result
        : VAULT_FALLBACK_CONSTANTS.maxReviewWindow,
    minArbitrationWindow:
      data?.[5]?.status === 'success'
        ? data[5].result
        : VAULT_FALLBACK_CONSTANTS.minArbitrationWindow,
    maxArbitrationWindow:
      data?.[6]?.status === 'success'
        ? data[6].result
        : VAULT_FALLBACK_CONSTANTS.maxArbitrationWindow,
  };

  return { constants, isLoading };
}
