import { describe, expect, it } from 'vitest';
import { MAX_UINT128, NATIVE_ETH_ADDRESS, VAULT_FALLBACK_CONSTANTS, ZERO_BYTES32 } from '../contracts/config';
import {
  computeSplitByBps,
  computeSplitByProviderAmount,
  computeStaleDisputeSplit,
  validateCreateEscrowInput,
} from '../lib/validation';

const CLIENT = '0x1111111111111111111111111111111111111111' as const;
const PROVIDER = '0x2222222222222222222222222222222222222222' as const;
const ARBITER = '0x3333333333333333333333333333333333333333' as const;

describe('validation and zero-dust math', () => {
  it('accepts a valid create escrow input', () => {
    const res = validateCreateEscrowInput(
      {
        client: CLIENT,
        provider: PROVIDER,
        arbiter: ARBITER,
        token: NATIVE_ETH_ADDRESS,
        tokenDecimals: 18,
        reviewWindowSeconds: 86400n,
        arbitrationWindowSeconds: 259200n,
        milestones: [{ amount: '0.5', deliveryWindowSeconds: 604800n }],
      },
      VAULT_FALLBACK_CONSTANTS,
    );
    expect(res.valid).toBe(true);
    expect(res.totalAmount).toBe(500_000_000_000_000_000n);
  });

  it('rejects zero addresses and duplicate roles across client, provider, arbiter', () => {
    const zeroProvider = validateCreateEscrowInput(
      {
        client: CLIENT,
        provider: NATIVE_ETH_ADDRESS,
        arbiter: ARBITER,
        token: NATIVE_ETH_ADDRESS,
        tokenDecimals: 18,
        reviewWindowSeconds: 86400n,
        arbitrationWindowSeconds: 259200n,
        milestones: [{ amount: '1', deliveryWindowSeconds: 86400n }],
      },
      VAULT_FALLBACK_CONSTANTS,
    );
    expect(zeroProvider.valid).toBe(false);
    expect(zeroProvider.fieldErrors.provider).toBeTruthy();

    const dup = validateCreateEscrowInput(
      {
        client: CLIENT,
        provider: CLIENT,
        arbiter: PROVIDER,
        token: NATIVE_ETH_ADDRESS,
        tokenDecimals: 18,
        reviewWindowSeconds: 86400n,
        arbitrationWindowSeconds: 259200n,
        milestones: [{ amount: '1', deliveryWindowSeconds: 86400n }],
      },
      VAULT_FALLBACK_CONSTANTS,
    );
    expect(dup.valid).toBe(false);
    expect(dup.fieldErrors.provider).toMatch(/different/i);

    const dupArbiter = validateCreateEscrowInput(
      {
        client: CLIENT,
        provider: PROVIDER,
        arbiter: PROVIDER.toUpperCase().replace('0X', '0x'),
        token: NATIVE_ETH_ADDRESS,
        tokenDecimals: 18,
        reviewWindowSeconds: 86400n,
        arbitrationWindowSeconds: 259200n,
        milestones: [{ amount: '1', deliveryWindowSeconds: 86400n }],
      },
      VAULT_FALLBACK_CONSTANTS,
    );
    expect(dupArbiter.valid).toBe(false);
    expect(dupArbiter.fieldErrors.arbiter).toMatch(/different/i);
  });

  it('rejects 1-day arbitration window and accepts 3-day arbitration window', () => {
    const tooShort = validateCreateEscrowInput(
      {
        client: CLIENT,
        provider: PROVIDER,
        arbiter: ARBITER,
        token: NATIVE_ETH_ADDRESS,
        tokenDecimals: 18,
        reviewWindowSeconds: 86400n,
        arbitrationWindowSeconds: 86400n,
        milestones: [{ amount: '1', deliveryWindowSeconds: 86400n }],
      },
      VAULT_FALLBACK_CONSTANTS,
    );
    expect(tooShort.valid).toBe(false);
    expect(tooShort.fieldErrors.arbitrationWindow).toMatch(/3 days/i);

    const ok = validateCreateEscrowInput(
      {
        client: CLIENT,
        provider: PROVIDER,
        arbiter: ARBITER,
        token: NATIVE_ETH_ADDRESS,
        tokenDecimals: 18,
        reviewWindowSeconds: 86400n,
        arbitrationWindowSeconds: 259200n,
        milestones: [{ amount: '1', deliveryWindowSeconds: 86400n }],
      },
      VAULT_FALLBACK_CONSTANTS,
    );
    expect(ok.valid).toBe(true);
  });

  it('enforces milestone count 1..20 and rejects extra decimals / uint128 overflow', () => {
    const empty = validateCreateEscrowInput(
      {
        client: CLIENT,
        provider: PROVIDER,
        arbiter: ARBITER,
        token: NATIVE_ETH_ADDRESS,
        tokenDecimals: 18,
        reviewWindowSeconds: 86400n,
        arbitrationWindowSeconds: 259200n,
        milestones: [],
      },
      VAULT_FALLBACK_CONSTANTS,
    );
    expect(empty.valid).toBe(false);

    const twenty = Array.from({ length: 20 }, () => ({
      amount: '1',
      deliveryWindowSeconds: 86400n,
    }));
    expect(
      validateCreateEscrowInput(
        {
          client: CLIENT,
          provider: PROVIDER,
          arbiter: ARBITER,
          token: NATIVE_ETH_ADDRESS,
          tokenDecimals: 6,
          reviewWindowSeconds: 86400n,
          arbitrationWindowSeconds: 259200n,
          milestones: twenty,
        },
        VAULT_FALLBACK_CONSTANTS,
      ).valid,
    ).toBe(true);

    const twentyOne = [...twenty, { amount: '1', deliveryWindowSeconds: 86400n }];
    expect(
      validateCreateEscrowInput(
        {
          client: CLIENT,
          provider: PROVIDER,
          arbiter: ARBITER,
          token: NATIVE_ETH_ADDRESS,
          tokenDecimals: 6,
          reviewWindowSeconds: 86400n,
          arbitrationWindowSeconds: 259200n,
          milestones: twentyOne,
        },
        VAULT_FALLBACK_CONSTANTS,
      ).valid,
    ).toBe(false);

    const badDecimal = validateCreateEscrowInput(
      {
        client: CLIENT,
        provider: PROVIDER,
        arbiter: ARBITER,
        token: '0x036CbD53842c5426634e7929541eC2318f3dCF7e',
        tokenDecimals: 6,
        reviewWindowSeconds: 86400n,
        arbitrationWindowSeconds: 259200n,
        milestones: [{ amount: '1.1234567', deliveryWindowSeconds: 86400n }],
      },
      VAULT_FALLBACK_CONSTANTS,
    );
    expect(badDecimal.valid).toBe(false);
    expect(badDecimal.milestoneErrors[0]?.amount).toBeTruthy();

    const overflow = validateCreateEscrowInput(
      {
        client: CLIENT,
        provider: PROVIDER,
        arbiter: ARBITER,
        token: NATIVE_ETH_ADDRESS,
        tokenDecimals: 0,
        reviewWindowSeconds: 86400n,
        arbitrationWindowSeconds: 259200n,
        milestones: [
          { amount: MAX_UINT128.toString(), deliveryWindowSeconds: 86400n },
          { amount: '1', deliveryWindowSeconds: 86400n },
        ],
      },
      VAULT_FALLBACK_CONSTANTS,
    );
    expect(overflow.valid).toBe(false);
    expect(overflow.fieldErrors.milestones).toMatch(/maximum/i);
  });

  it('maintains zero-dust invariant for arbitration splits including odd wei', () => {
    for (const amount of [1n, 3n, 7n, 1000000000000000001n]) {
      for (const bps of [0, 3333, 5000, 6667, 10000]) {
        const split = computeSplitByBps(amount, bps);
        expect(split.providerAmount + split.clientAmount).toBe(amount);
        expect(split.providerAmount >= 0n).toBe(true);
        expect(split.clientAmount >= 0n).toBe(true);
      }
    }

    expect(computeSplitByProviderAmount(100n, 101n).ok).toBe(false);
    expect(computeSplitByProviderAmount(100n, -1n).ok).toBe(false);
    expect(computeSplitByProviderAmount(100n, 40n)).toEqual({
      ok: true,
      providerAmount: 40n,
      clientAmount: 60n,
    });
  });

  it('mirrors contract stale-dispute fallback flooring with odd wei going to client', () => {
    const submittedHash =
      '0x1111111111111111111111111111111111111111111111111111111111111111' as const;

    // No deliverable submitted -> 100% client
    expect(computeStaleDisputeSplit(1000000000000000001n, ZERO_BYTES32)).toEqual({
      providerAmount: 0n,
      clientAmount: 1000000000000000001n,
      hasDeliverable: false,
    });

    // Deliverable submitted with odd wei -> provider gets floor(amount / 2), client gets extra wei
    expect(computeStaleDisputeSplit(1n, submittedHash)).toEqual({
      providerAmount: 0n,
      clientAmount: 1n,
      hasDeliverable: true,
    });
    expect(computeStaleDisputeSplit(3n, submittedHash)).toEqual({
      providerAmount: 1n,
      clientAmount: 2n,
      hasDeliverable: true,
    });
    expect(computeStaleDisputeSplit(1000000000000000001n, submittedHash)).toEqual({
      providerAmount: 500000000000000000n,
      clientAmount: 500000000000000001n,
      hasDeliverable: true,
    });
  });
});
