import {
  ESCROW_STATUS_LABELS,
  EscrowStatus,
  MILESTONE_STATUS_LABELS,
  MilestoneStatus,
  type EscrowStatusValue,
  type MilestoneStatusValue,
  type ResolvedOutcome,
} from '../../contracts/types';

type Tone =
  | 'created'
  | 'accepted'
  | 'funded'
  | 'submitted'
  | 'disputed'
  | 'settled'
  | 'cancelled';

function escrowTone(status: EscrowStatusValue): Tone {
  switch (status) {
    case EscrowStatus.Created:
      return 'created';
    case EscrowStatus.Accepted:
      return 'accepted';
    case EscrowStatus.Funded:
      return 'funded';
    case EscrowStatus.Completed:
      return 'settled';
    case EscrowStatus.Cancelled:
      return 'cancelled';
  }
}

function milestoneTone(status: MilestoneStatusValue, outcome?: ResolvedOutcome): Tone {
  switch (status) {
    case MilestoneStatus.Pending:
      return 'created';
    case MilestoneStatus.Submitted:
      return 'submitted';
    case MilestoneStatus.Approved:
    case MilestoneStatus.TimedOut:
      return 'settled';
    case MilestoneStatus.Disputed:
      return 'disputed';
    case MilestoneStatus.Resolved:
      return outcome?.kind === 'refunded' ? 'cancelled' : 'settled';
  }
}

function BadgePill({ tone, label }: { tone: Tone; label: string }) {
  return (
    <span
      className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium whitespace-nowrap"
      style={{
        backgroundColor: `var(--status-${tone}-bg)`,
        color: `var(--status-${tone}-fg)`,
      }}
    >
      <span
        className="h-1.5 w-1.5 rounded-full"
        style={{ backgroundColor: `var(--status-${tone}-dot)` }}
        aria-hidden="true"
      />
      {label}
    </span>
  );
}

export function EscrowStatusBadge({ status }: { status: EscrowStatusValue }) {
  return <BadgePill tone={escrowTone(status)} label={ESCROW_STATUS_LABELS[status]} />;
}

export function MilestoneStatusBadge({
  status,
  outcome,
}: {
  status: MilestoneStatusValue;
  outcome?: ResolvedOutcome;
}) {
  let label = MILESTONE_STATUS_LABELS[status];
  if (status === MilestoneStatus.Resolved && outcome) {
    if (outcome.kind === 'refunded') label = 'Resolved · Refunded';
    else if (outcome.kind === 'stale_dispute') label = 'Resolved · Stale Fallback';
    else label = 'Resolved · Arbitrated';
  }
  return <BadgePill tone={milestoneTone(status, outcome)} label={label} />;
}
