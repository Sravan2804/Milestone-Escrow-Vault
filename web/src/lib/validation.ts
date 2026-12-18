import { isAddress, type Hex } from 'viem';
import { MAX_UINT128, NATIVE_ETH_ADDRESS, ZERO_BYTES32 } from '../contracts/config';
import type { VaultConstants } from '../contracts/types';
import { formatDuration, parseTokenAmount } from './format';

export interface MilestoneDraftInput {
  amount: string;
  deliveryWindowSeconds: bigint;
}

export interface CreateEscrowFormInput {
  client?: string;
  provider: string;
  arbiter: string;
  token: string;
  tokenDecimals: number;
  reviewWindowSeconds: bigint;
  arbitrationWindowSeconds: bigint;
  milestones: MilestoneDraftInput[];
}

export interface MilestoneValidationError {
  amount?: string;
  deliveryWindow?: string;
}

export interface CreateEscrowValidation {
  valid: boolean;
  totalAmount: bigint;
  parsedMilestones: Array<{ amount: bigint; deliveryWindow: bigint }>;
  fieldErrors: {
    provider?: string;
    arbiter?: string;
    token?: string;
    reviewWindow?: string;
    arbitrationWindow?: string;
    milestones?: string;
  };
  milestoneErrors: MilestoneValidationError[];
}

function sameAddr(a?: string, b?: string): boolean {
  if (!a || !b) return false;
  return a.toLowerCase() === b.toLowerCase();
}

export function validateCreateEscrowInput(
  input: CreateEscrowFormInput,
  constants: VaultConstants,
): CreateEscrowValidation {
  const fieldErrors: CreateEscrowValidation['fieldErrors'] = {};
  const milestoneErrors: MilestoneValidationError[] = [];
  const parsedMilestones: Array<{ amount: bigint; deliveryWindow: bigint }> = [];

  const provider = input.provider.trim();
  const arbiter = input.arbiter.trim();
  const client = input.client?.trim();

  const providerValid = isAddress(provider, { strict: false });
  const arbiterValid = isAddress(arbiter, { strict: false });

  if (!provider) {
    fieldErrors.provider = 'Enter the provider wallet address.';
  } else if (!providerValid) {
    fieldErrors.provider = 'Enter a valid 0x wallet address.';
  } else if (sameAddr(provider, NATIVE_ETH_ADDRESS)) {
    fieldErrors.provider = 'Provider cannot be the zero address.';
  } else if (client && sameAddr(provider, client)) {
    fieldErrors.provider = 'Provider must be a different address from Client.';
  }

  if (!arbiter) {
    fieldErrors.arbiter = 'Enter the neutral arbiter wallet address.';
  } else if (!arbiterValid) {
    fieldErrors.arbiter = 'Enter a valid 0x wallet address.';
  } else if (sameAddr(arbiter, NATIVE_ETH_ADDRESS)) {
    fieldErrors.arbiter = 'Arbiter cannot be the zero address.';
  } else if (client && sameAddr(arbiter, client)) {
    fieldErrors.arbiter = 'Arbiter must be a different address from Client.';
  } else if (providerValid && sameAddr(arbiter, provider)) {
    fieldErrors.arbiter = 'Arbiter must be a different address from Provider.';
  }

  if (!isAddress(input.token.trim(), { strict: false })) {
    fieldErrors.token = 'Enter a valid ERC-20 token contract address.';
  }

  if (
    input.reviewWindowSeconds < constants.minReviewWindow ||
    input.reviewWindowSeconds > constants.maxReviewWindow
  ) {
    fieldErrors.reviewWindow = `Review window must be between ${formatDuration(constants.minReviewWindow)} and ${formatDuration(constants.maxReviewWindow)}.`;
  }

  if (
    input.arbitrationWindowSeconds < constants.minArbitrationWindow ||
    input.arbitrationWindowSeconds > constants.maxArbitrationWindow
  ) {
    fieldErrors.arbitrationWindow = `Arbitration window must be between ${formatDuration(constants.minArbitrationWindow)} and ${formatDuration(constants.maxArbitrationWindow)}.`;
  }

  if (input.milestones.length === 0) {
    fieldErrors.milestones = 'Add at least 1 milestone.';
  } else if (input.milestones.length > constants.maxMilestones) {
    fieldErrors.milestones = `Maximum ${constants.maxMilestones} milestones per escrow.`;
  }

  let totalAmount = 0n;
  for (const ms of input.milestones) {
    const err: MilestoneValidationError = {};
    const parsedAmt = parseTokenAmount(ms.amount, input.tokenDecimals);
    let amountVal = 0n;
    if (!parsedAmt.ok) {
      err.amount = parsedAmt.error;
    } else if (parsedAmt.value > MAX_UINT128) {
      err.amount = 'Amount exceeds contract uint128 maximum.';
    } else {
      amountVal = parsedAmt.value;
    }

    if (
      ms.deliveryWindowSeconds < constants.minDeliveryWindow ||
      ms.deliveryWindowSeconds > constants.maxDeliveryWindow
    ) {
      err.deliveryWindow = `Must be ${formatDuration(constants.minDeliveryWindow)} to ${formatDuration(constants.maxDeliveryWindow)}.`;
    }

    milestoneErrors.push(err);
    parsedMilestones.push({ amount: amountVal, deliveryWindow: ms.deliveryWindowSeconds });
    totalAmount += amountVal;
  }

  if (totalAmount > MAX_UINT128) {
    fieldErrors.milestones = 'Total escrow amount exceeds the contract maximum (uint128).';
  }

  const hasFieldError = Object.keys(fieldErrors).length > 0;
  const hasMilestoneError = milestoneErrors.some((m) => m.amount || m.deliveryWindow);

  return {
    valid: !hasFieldError && !hasMilestoneError && parsedMilestones.length > 0,
    totalAmount,
    parsedMilestones,
    fieldErrors,
    milestoneErrors,
  };
}

/**
 * Computes zero-dust split from basis points (0..10000).
 * Client always absorbs the remainder so providerAmount + clientAmount === amount.
 */
export function computeSplitByBps(
  amount: bigint,
  bps: number,
): { providerAmount: bigint; clientAmount: bigint } {
  const clamped = Math.max(0, Math.min(10000, Math.round(bps)));
  const providerAmount = (amount * BigInt(clamped)) / 10000n;
  const clientAmount = amount - providerAmount;
  return { providerAmount, clientAmount };
}

export function computeSplitByProviderAmount(
  amount: bigint,
  providerAmount: bigint,
):
  | { ok: true; providerAmount: bigint; clientAmount: bigint }
  | { ok: false; error: string } {
  if (providerAmount < 0n) {
    return { ok: false, error: 'Provider share cannot be negative.' };
  }
  if (providerAmount > amount) {
    return { ok: false, error: 'Provider share cannot exceed the milestone amount.' };
  }
  return {
    ok: true,
    providerAmount,
    clientAmount: amount - providerAmount,
  };
}

/**
 * Mirrors Solidity `claimStaleDispute`:
 * `providerAmount = deliverableHash == bytes32(0) ? 0 : amount / 2;`
 * `clientAmount = amount - providerAmount;`
 */
export function computeStaleDisputeSplit(
  amount: bigint,
  deliverableHash: Hex,
): { providerAmount: bigint; clientAmount: bigint; hasDeliverable: boolean } {
  const hasDeliverable = deliverableHash.toLowerCase() !== ZERO_BYTES32;
  const providerAmount = hasDeliverable ? amount / 2n : 0n;
  const clientAmount = amount - providerAmount;
  return { providerAmount, clientAmount, hasDeliverable };
}
