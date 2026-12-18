import {
  EscrowStatus,
  MilestoneStatus,
  type EscrowRecord,
  type MilestoneRecord,
  type UserRole,
} from '../contracts/types';

export type EscrowActionId = 'accept' | 'fund' | 'cancel';
export type MilestoneActionId =
  | 'submit'
  | 'approve'
  | 'claimTimeout'
  | 'refundExpired'
  | 'raiseDispute'
  | 'resolveDispute'
  | 'claimStaleDispute';

export interface EscrowActionDescriptor {
  id: EscrowActionId;
  label: string;
  variant: 'primary' | 'danger-outline';
}

export interface MilestoneActionDescriptor {
  id: MilestoneActionId;
  label: string;
  variant: 'primary' | 'secondary' | 'danger-outline';
}

export interface MilestoneActionResult {
  actions: MilestoneActionDescriptor[];
  deadline: bigint | null;
  deadlineLabel: string | null;
  isDeadlinePassed: boolean;
  helperText: string;
}

export function getUserRole(
  escrow: Pick<EscrowRecord, 'client' | 'provider' | 'arbiter'>,
  connectedAddress?: string,
): UserRole {
  if (!connectedAddress) return 'spectator';
  const addr = connectedAddress.toLowerCase();
  if (escrow.client.toLowerCase() === addr) return 'client';
  if (escrow.provider.toLowerCase() === addr) return 'provider';
  if (escrow.arbiter.toLowerCase() === addr) return 'arbiter';
  return 'spectator';
}

export function getEscrowActions(
  escrow: EscrowRecord,
  role: UserRole,
): EscrowActionDescriptor[] {
  if (escrow.status === EscrowStatus.Created) {
    if (role === 'provider') {
      return [{ id: 'accept', label: 'Accept Escrow', variant: 'primary' }];
    }
    if (role === 'client') {
      return [{ id: 'cancel', label: 'Cancel Escrow', variant: 'danger-outline' }];
    }
  }

  if (escrow.status === EscrowStatus.Accepted && role === 'client') {
    return [
      { id: 'fund', label: 'Fund Escrow', variant: 'primary' },
      { id: 'cancel', label: 'Cancel Escrow', variant: 'danger-outline' },
    ];
  }

  return [];
}

/**
 * Exact boundary checks matching `MilestoneEscrowVault.sol`:
 * - `submitMilestone`, `raiseDispute`, `resolveDispute` require `block.timestamp < deadline`
 * - `refundExpiredMilestone`, `claimTimedOutMilestone`, `claimStaleDispute` require `block.timestamp >= deadline`
 */
export function getMilestoneActions(
  escrow: EscrowRecord,
  milestone: MilestoneRecord,
  role: UserRole,
  chainNow: bigint,
): MilestoneActionResult {
  const isFunded = escrow.status === EscrowStatus.Funded;

  if (milestone.status === MilestoneStatus.Pending) {
    if (escrow.fundedAt === 0n) {
      return {
        actions: [],
        deadline: null,
        deadlineLabel: null,
        isDeadlinePassed: false,
        helperText: 'Delivery clock starts once the client funds this escrow.',
      };
    }

    const deadline = escrow.fundedAt + milestone.deliveryWindow;
    const passed = chainNow >= deadline;

    if (!isFunded) {
      return {
        actions: [],
        deadline,
        deadlineLabel: 'Delivery deadline',
        isDeadlinePassed: passed,
        helperText: 'This escrow is no longer active.',
      };
    }

    if (!passed) {
      if (role === 'provider') {
        return {
          actions: [
            { id: 'submit', label: 'Submit Deliverable', variant: 'primary' },
            { id: 'raiseDispute', label: 'Raise Dispute', variant: 'danger-outline' },
          ],
          deadline,
          deadlineLabel: 'Delivery deadline',
          isDeadlinePassed: false,
          helperText: 'Submit a deliverable hash before the delivery deadline expires.',
        };
      }
      if (role === 'client') {
        return {
          actions: [],
          deadline,
          deadlineLabel: 'Delivery deadline',
          isDeadlinePassed: false,
          helperText: 'Waiting for provider delivery. Refund unlocks if the deadline passes.',
        };
      }
      return {
        actions: [],
        deadline,
        deadlineLabel: 'Delivery deadline',
        isDeadlinePassed: false,
        helperText: 'In progress. Waiting for the provider to submit proof of delivery.',
      };
    }

    // Delivery deadline passed (`chainNow >= deadline`)
    if (role === 'client') {
      return {
        actions: [
          { id: 'refundExpired', label: 'Refund Expired Milestone', variant: 'primary' },
        ],
        deadline,
        deadlineLabel: 'Delivery deadline passed',
        isDeadlinePassed: true,
        helperText:
          'Deadline passed without delivery. Refund credits your withdrawable vault balance.',
      };
    }
    return {
      actions: [],
      deadline,
      deadlineLabel: 'Delivery deadline passed',
      isDeadlinePassed: true,
      helperText:
        role === 'provider'
          ? 'Delivery window closed. The client can now refund this milestone.'
          : 'Delivery window expired without submission. Eligible for client refund.',
    };
  }

  if (milestone.status === MilestoneStatus.Submitted) {
    const deadline = milestone.statusChangedAt + escrow.reviewWindow;
    const passed = chainNow >= deadline;

    if (!isFunded) {
      return {
        actions: [],
        deadline,
        deadlineLabel: 'Review deadline',
        isDeadlinePassed: passed,
        helperText: 'This escrow is no longer active.',
      };
    }

    if (!passed) {
      if (role === 'client') {
        return {
          actions: [
            { id: 'approve', label: 'Approve Milestone', variant: 'primary' },
            { id: 'raiseDispute', label: 'Raise Dispute', variant: 'danger-outline' },
          ],
          deadline,
          deadlineLabel: 'Review window ends',
          isDeadlinePassed: false,
          helperText:
            'Approving credits the provider’s withdrawable balance. Dispute before the timer ends if work is incomplete.',
        };
      }
      if (role === 'provider') {
        return {
          actions: [],
          deadline,
          deadlineLabel: 'Auto-claim unlocks in',
          isDeadlinePassed: false,
          helperText:
            'Submitted for client review. If the client does not respond before the timer ends, you can claim payment.',
        };
      }
      return {
        actions: [],
        deadline,
        deadlineLabel: 'Review window ends',
        isDeadlinePassed: false,
        helperText: 'Deliverable submitted. Waiting for client approval or dispute.',
      };
    }

    // Review deadline passed (`chainNow >= deadline`)
    if (role === 'client') {
      return {
        actions: [{ id: 'approve', label: 'Approve Milestone', variant: 'primary' }],
        deadline,
        deadlineLabel: 'Review window passed',
        isDeadlinePassed: true,
        helperText:
          'Review window ended. You can still approve now, or the provider may claim payment at any time.',
      };
    }
    if (role === 'provider') {
      return {
        actions: [
          { id: 'claimTimeout', label: 'Claim Timed-Out Milestone', variant: 'primary' },
        ],
        deadline,
        deadlineLabel: 'Review window passed',
        isDeadlinePassed: true,
        helperText:
          'Review window ended without objection. Claiming credits your withdrawable vault balance.',
      };
    }
    return {
      actions: [],
      deadline,
      deadlineLabel: 'Review window passed',
      isDeadlinePassed: true,
      helperText:
        'Review window elapsed. Either client approval or provider timeout claim will settle this milestone.',
    };
  }

  if (milestone.status === MilestoneStatus.Disputed) {
    const deadline = milestone.statusChangedAt + escrow.arbitrationWindow;
    const passed = chainNow >= deadline;

    if (!isFunded) {
      return {
        actions: [],
        deadline,
        deadlineLabel: 'Arbitration deadline',
        isDeadlinePassed: passed,
        helperText: 'This escrow is no longer active.',
      };
    }

    if (!passed) {
      if (role === 'arbiter') {
        return {
          actions: [{ id: 'resolveDispute', label: 'Resolve Dispute', variant: 'primary' }],
          deadline,
          deadlineLabel: 'Arbitration deadline',
          isDeadlinePassed: false,
          helperText:
            'Split the milestone between provider and client with zero leftover wei before the deadline.',
        };
      }
      return {
        actions: [],
        deadline,
        deadlineLabel: 'Arbitration deadline',
        isDeadlinePassed: false,
        helperText:
          role === 'client' || role === 'provider'
            ? 'Waiting for the neutral arbiter. If the arbiter misses the deadline, stale-dispute fallback unlocks.'
            : 'Frozen in dispute. Waiting for the arbiter decision.',
      };
    }

    // Arbitration deadline passed (`chainNow >= deadline`)
    if (role === 'client' || role === 'provider') {
      return {
        actions: [
          { id: 'claimStaleDispute', label: 'Claim Stale Dispute', variant: 'primary' },
        ],
        deadline,
        deadlineLabel: 'Arbitration deadline passed',
        isDeadlinePassed: true,
        helperText:
          'Arbiter did not act in time. Either client or provider can settle using the work-aware fallback split.',
      };
    }
    return {
      actions: [],
      deadline,
      deadlineLabel: 'Arbitration deadline passed',
      isDeadlinePassed: true,
      helperText:
        role === 'arbiter'
          ? 'Arbitration window closed. Client or provider can now settle via the stale-dispute fallback.'
          : 'Arbitration window expired. Eligible for stale-dispute fallback settlement.',
    };
  }

  if (milestone.status === MilestoneStatus.Approved) {
    return {
      actions: [],
      deadline: null,
      deadlineLabel: null,
      isDeadlinePassed: false,
      helperText: 'Approved by client and credited to the provider’s withdrawable vault balance.',
    };
  }

  if (milestone.status === MilestoneStatus.TimedOut) {
    return {
      actions: [],
      deadline: null,
      deadlineLabel: null,
      isDeadlinePassed: false,
      helperText:
        'Settled after the review window elapsed. Credited to the provider’s withdrawable vault balance.',
    };
  }

  return {
    actions: [],
    deadline: null,
    deadlineLabel: null,
    isDeadlinePassed: false,
    helperText: 'Settled on-chain. Any credited funds are available in the Withdraw Drawer.',
  };
}

export function getNextStepSummary(
  escrow: EscrowRecord,
  milestones: MilestoneRecord[],
  role: UserRole,
  chainNow: bigint,
): string {
  if (escrow.status === EscrowStatus.Created) {
    if (role === 'provider') {
      return 'Review the milestones and deadlines, then accept this escrow so the client can fund it.';
    }
    if (role === 'client') {
      return 'Share the invite link with your provider. Funds cannot be locked until they accept.';
    }
    return 'Waiting for the provider to accept the proposed terms.';
  }

  if (escrow.status === EscrowStatus.Accepted) {
    if (role === 'client') {
      return 'Provider accepted! Fund this escrow to lock the amount and start delivery timers.';
    }
    return 'Terms accepted. Waiting for the client to fund this escrow.';
  }

  if (escrow.status === EscrowStatus.Cancelled) {
    return 'This escrow was cancelled before funding. No funds were locked.';
  }

  if (escrow.status === EscrowStatus.Completed) {
    return 'Every milestone is settled. Participants can withdraw their vault balances anytime.';
  }

  // Funded
  const actionable = milestones.filter(
    (ms) => getMilestoneActions(escrow, ms, role, chainNow).actions.length > 0,
  );
  if (actionable.length > 0) {
    return `${actionable.length} milestone${actionable.length === 1 ? '' : 's'} ready for your action below.`;
  }

  const disputedCount = milestones.filter((m) => m.status === MilestoneStatus.Disputed).length;
  if (disputedCount > 0) {
    return `${disputedCount} milestone${disputedCount === 1 ? ' is' : 's are'} in dispute awaiting resolution.`;
  }

  const submittedCount = milestones.filter((m) => m.status === MilestoneStatus.Submitted).length;
  if (submittedCount > 0) {
    return `${submittedCount} submitted milestone${submittedCount === 1 ? ' is' : 's are'} waiting for client review.`;
  }

  return 'Funded and active. Waiting for provider milestone deliveries.';
}
