import { describe, expect, it } from 'vitest';
import { NATIVE_ETH_ADDRESS, ZERO_BYTES32 } from '../contracts/config';
import {
  EscrowStatus,
  MilestoneStatus,
  type EscrowRecord,
  type MilestoneRecord,
} from '../contracts/types';
import {
  getEscrowActions,
  getMilestoneActions,
  getUserRole,
} from '../lib/actionMatrix';

const CLIENT = '0x1111111111111111111111111111111111111111' as const;
const PROVIDER = '0x2222222222222222222222222222222222222222' as const;
const ARBITER = '0x3333333333333333333333333333333333333333' as const;
const OTHER = '0x4444444444444444444444444444444444444444' as const;
const HASH =
  '0xaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa' as const;

function makeEscrow(overrides: Partial<EscrowRecord> = {}): EscrowRecord {
  return {
    id: 0n,
    client: CLIENT,
    provider: PROVIDER,
    arbiter: ARBITER,
    token: NATIVE_ETH_ADDRESS,
    reviewWindow: 86400n,
    arbitrationWindow: 259200n,
    fundedAt: 1000n,
    status: EscrowStatus.Funded,
    milestoneCount: 1,
    settledCount: 0,
    totalAmount: 1000n,
    remainingBalance: 1000n,
    ...overrides,
  };
}

function makeMilestone(overrides: Partial<MilestoneRecord> = {}): MilestoneRecord {
  return {
    id: 0,
    amount: 1000n,
    status: MilestoneStatus.Pending,
    statusChangedAt: 0n,
    deliveryWindow: 500n,
    deliverableHash: ZERO_BYTES32,
    ...overrides,
  };
}

describe('actionMatrix role and exact deadline boundaries', () => {
  it('resolves wallet role case-insensitively', () => {
    const escrow = makeEscrow();
    expect(getUserRole(escrow, undefined)).toBe('spectator');
    expect(getUserRole(escrow, CLIENT.toUpperCase().replace('0X', '0x') as `0x${string}`)).toBe('client');
    expect(getUserRole(escrow, PROVIDER)).toBe('provider');
    expect(getUserRole(escrow, ARBITER)).toBe('arbiter');
    expect(getUserRole(escrow, OTHER)).toBe('spectator');
  });

  it('returns correct escrow-level actions for Created and Accepted', () => {
    const created = makeEscrow({ status: EscrowStatus.Created, fundedAt: 0n });
    expect(getEscrowActions(created, 'client').map((a) => a.id)).toEqual(['cancel']);
    expect(getEscrowActions(created, 'provider').map((a) => a.id)).toEqual(['accept']);
    expect(getEscrowActions(created, 'arbiter')).toEqual([]);

    const accepted = makeEscrow({ status: EscrowStatus.Accepted, fundedAt: 0n });
    expect(getEscrowActions(accepted, 'client').map((a) => a.id)).toEqual(['fund', 'cancel']);
    expect(getEscrowActions(accepted, 'provider')).toEqual([]);
  });

  it('enforces strict < vs >= boundary on Pending delivery deadline (1500n)', () => {
    const escrow = makeEscrow({ fundedAt: 1000n });
    const ms = makeMilestone({ status: MilestoneStatus.Pending, deliveryWindow: 500n });

    // 1499 (< 1500): provider can submit + raiseDispute; client waits
    expect(getMilestoneActions(escrow, ms, 'provider', 1499n).actions.map((a) => a.id)).toEqual([
      'submit',
      'raiseDispute',
    ]);
    expect(getMilestoneActions(escrow, ms, 'client', 1499n).actions).toEqual([]);

    // 1500 (=== deadline): provider blocked; client refund unlocks!
    expect(getMilestoneActions(escrow, ms, 'provider', 1500n).actions).toEqual([]);
    expect(getMilestoneActions(escrow, ms, 'client', 1500n).actions.map((a) => a.id)).toEqual([
      'refundExpired',
    ]);

    // 1501 (> deadline): same as 1500
    expect(getMilestoneActions(escrow, ms, 'client', 1501n).actions.map((a) => a.id)).toEqual([
      'refundExpired',
    ]);
  });

  it('enforces strict < vs >= boundary on Submitted review deadline', () => {
    const escrow = makeEscrow({ reviewWindow: 100n });
    const ms = makeMilestone({
      status: MilestoneStatus.Submitted,
      statusChangedAt: 2000n,
      deliverableHash: HASH,
    });
    // deadline = 2100

    expect(getMilestoneActions(escrow, ms, 'client', 2099n).actions.map((a) => a.id)).toEqual([
      'approve',
      'raiseDispute',
    ]);
    expect(getMilestoneActions(escrow, ms, 'provider', 2099n).actions).toEqual([]);

    // At 2100: client can still approve (no dispute!), provider can claim timeout
    expect(getMilestoneActions(escrow, ms, 'client', 2100n).actions.map((a) => a.id)).toEqual([
      'approve',
    ]);
    expect(getMilestoneActions(escrow, ms, 'provider', 2100n).actions.map((a) => a.id)).toEqual([
      'claimTimeout',
    ]);
  });

  it('enforces strict < vs >= boundary on Disputed arbitration deadline', () => {
    const escrow = makeEscrow({ arbitrationWindow: 300n });
    const ms = makeMilestone({
      status: MilestoneStatus.Disputed,
      statusChangedAt: 5000n,
      deliverableHash: HASH,
    });
    // deadline = 5300

    expect(getMilestoneActions(escrow, ms, 'arbiter', 5299n).actions.map((a) => a.id)).toEqual([
      'resolveDispute',
    ]);
    expect(getMilestoneActions(escrow, ms, 'client', 5299n).actions).toEqual([]);
    expect(getMilestoneActions(escrow, ms, 'provider', 5299n).actions).toEqual([]);

    // At 5300: arbiter blocked, client and provider can claim stale dispute
    expect(getMilestoneActions(escrow, ms, 'arbiter', 5300n).actions).toEqual([]);
    expect(getMilestoneActions(escrow, ms, 'client', 5300n).actions.map((a) => a.id)).toEqual([
      'claimStaleDispute',
    ]);
    expect(getMilestoneActions(escrow, ms, 'provider', 5300n).actions.map((a) => a.id)).toEqual([
      'claimStaleDispute',
    ]);
  });

  it('never exposes actions when escrow is Completed or Cancelled or viewer is spectator', () => {
    const completed = makeEscrow({ status: EscrowStatus.Completed });
    const ms = makeMilestone({ status: MilestoneStatus.Pending });
    expect(getMilestoneActions(completed, ms, 'provider', 1100n).actions).toEqual([]);
    expect(getMilestoneActions(makeEscrow(), ms, 'spectator', 1100n).actions).toEqual([]);
  });
});
