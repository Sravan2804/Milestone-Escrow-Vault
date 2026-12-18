import type { Address } from 'viem';

export const NATIVE_ETH_ADDRESS: Address = '0x0000000000000000000000000000000000000000';
export const BASE_SEPOLIA_USDC_ADDRESS: Address = '0x036CbD53842c5426634e7929541eC2318f3dCF7e';

export const VAULT_CONFIG = {
  chainId: 84532,
  chainName: 'Base Sepolia',
  contractAddress: '0x401eff4ccaa06618c159004fb12daad9e4aed1c5' as Address,
  deployBlock: 73052090n,
  blockExplorerUrl: 'https://base-sepolia.blockscout.com',
  rpcUrls: [
    'https://sepolia.base.org',
    'https://base-sepolia-rpc.publicnode.com',
  ] as const,
  nativeToken: NATIVE_ETH_ADDRESS,
  usdcPreset: BASE_SEPOLIA_USDC_ADDRESS,
} as const;

export const VAULT_FALLBACK_CONSTANTS = {
  maxMilestones: 20,
  minDeliveryWindow: 86400n,
  maxDeliveryWindow: 15552000n,
  minReviewWindow: 86400n,
  maxReviewWindow: 2592000n,
  minArbitrationWindow: 259200n,
  maxArbitrationWindow: 2592000n,
} as const;

export const MAX_UINT128 = (1n << 128n) - 1n;
export const ZERO_BYTES32 =
  '0x0000000000000000000000000000000000000000000000000000000000000000' as const;
