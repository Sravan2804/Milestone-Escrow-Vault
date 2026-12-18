import type { Address, Hex } from 'viem';

export const EscrowStatus = {
  Created: 0,
  Accepted: 1,
  Funded: 2,
  Completed: 3,
  Cancelled: 4,
} as const;

export type EscrowStatusValue = (typeof EscrowStatus)[keyof typeof EscrowStatus];

export const MilestoneStatus = {
  Pending: 0,
  Submitted: 1,
  Approved: 2,
  TimedOut: 3,
  Disputed: 4,
  Resolved: 5,
} as const;

export type MilestoneStatusValue = (typeof MilestoneStatus)[keyof typeof MilestoneStatus];

export const ESCROW_STATUS_LABELS: Record<EscrowStatusValue, string> = {
  [EscrowStatus.Created]: 'Created',
  [EscrowStatus.Accepted]: 'Accepted',
  [EscrowStatus.Funded]: 'Funded',
  [EscrowStatus.Completed]: 'Completed',
  [EscrowStatus.Cancelled]: 'Cancelled',
};

export const MILESTONE_STATUS_LABELS: Record<MilestoneStatusValue, string> = {
  [MilestoneStatus.Pending]: 'Pending',
  [MilestoneStatus.Submitted]: 'Submitted',
  [MilestoneStatus.Approved]: 'Approved',
  [MilestoneStatus.TimedOut]: 'Timed Out',
  [MilestoneStatus.Disputed]: 'Disputed',
  [MilestoneStatus.Resolved]: 'Resolved',
};

export type UserRole = 'client' | 'provider' | 'arbiter' | 'spectator';

export interface EscrowRecord {
  id: bigint;
  client: Address;
  provider: Address;
  arbiter: Address;
  token: Address;
  reviewWindow: bigint;
  arbitrationWindow: bigint;
  fundedAt: bigint;
  status: EscrowStatusValue;
  milestoneCount: number;
  settledCount: number;
  totalAmount: bigint;
  remainingBalance: bigint;
}

export interface MilestoneRecord {
  id: number;
  amount: bigint;
  status: MilestoneStatusValue;
  statusChangedAt: bigint;
  deliveryWindow: bigint;
  deliverableHash: Hex;
}

export interface TokenMeta {
  address: Address;
  symbol: string;
  name: string;
  decimals: number;
  isNative: boolean;
}

export interface VaultConstants {
  maxMilestones: number;
  minDeliveryWindow: bigint;
  maxDeliveryWindow: bigint;
  minReviewWindow: bigint;
  maxReviewWindow: bigint;
  minArbitrationWindow: bigint;
  maxArbitrationWindow: bigint;
}

export interface ResolvedOutcome {
  kind: 'refunded' | 'dispute_resolved' | 'stale_dispute';
  providerAmount: bigint;
  clientAmount: bigint;
  txHash?: Hex;
}

export interface EscrowEventEntry {
  id: string;
  eventName: string;
  label: string;
  detail: string;
  blockNumber: bigint;
  txHash: Hex;
  logIndex: number;
}

export interface TokenTotals {
  token: TokenMeta;
  totalLocked: bigint;
  totalClaimable: bigint;
}

export interface ClaimableTokenItem {
  token: TokenMeta;
  amount: bigint;
}
