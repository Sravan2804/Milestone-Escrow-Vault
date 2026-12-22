import { useState } from 'react';
import { Check, Copy, ExternalLink, Pencil } from 'lucide-react';
import type { Hex } from 'viem';
import { ZERO_BYTES32 } from '../../contracts/config';
import {
  MilestoneStatus,
  type EscrowRecord,
  type MilestoneRecord,
  type ResolvedOutcome,
  type TokenMeta,
  type UserRole,
} from '../../contracts/types';
import {
  getMilestoneActions,
  type MilestoneActionId,
} from '../../lib/actionMatrix';
import {
  formatDuration,
  formatTokenAmount,
  isSafeHttpUrl,
  truncateAddress,
} from '../../lib/format';
import {
  loadMilestoneLabel,
  saveMilestoneLabel,
} from '../../lib/localLabels';
import { computeStaleDisputeSplit } from '../../lib/validation';
import { Countdown } from '../shared/Countdown';
import { MilestoneStatusBadge } from '../shared/StatusBadge';
import { TokenAmount } from '../shared/TokenAmount';

export interface MilestoneCardProps {
  escrow: EscrowRecord;
  milestone: MilestoneRecord;
  tokenMeta: TokenMeta;
  role: UserRole;
  chainNow: bigint;
  confirmedBlockTimestamp: bigint | null;
  outcome?: ResolvedOutcome;
  busy?: boolean;
  onAction: (actionId: MilestoneActionId, milestone: MilestoneRecord) => void;
  onDeadlineReached: () => void;
}

export function MilestoneCard({
  escrow,
  milestone,
  tokenMeta,
  role,
  chainNow,
  confirmedBlockTimestamp,
  outcome,
  busy = false,
  onAction,
  onDeadlineReached,
}: MilestoneCardProps) {
  const [labelData, setLabelData] = useState(() =>
    loadMilestoneLabel(escrow.id, milestone.id),
  );
  const [editing, setEditing] = useState(false);
  const [draftTitle, setDraftTitle] = useState(labelData?.title ?? '');
  const [draftNote, setDraftNote] = useState(labelData?.note ?? '');
  const [copiedHash, setCopiedHash] = useState(false);

  const evalResult = getMilestoneActions(escrow, milestone, role, chainNow);
  const TIMEOUT_ACTIONS = new Set<MilestoneActionId>([
    'refundExpired',
    'claimTimeout',
    'claimStaleDispute',
  ]);
  const deadlineConfirmedOnChain =
    evalResult.deadline === null ||
    (confirmedBlockTimestamp !== null &&
      confirmedBlockTimestamp >= evalResult.deadline);
  const hasPendingTimeoutConfirmation =
    evalResult.isDeadlinePassed &&
    !deadlineConfirmedOnChain &&
    evalResult.actions.some((a) => TIMEOUT_ACTIONS.has(a.id));
  const hasHash = milestone.deliverableHash.toLowerCase() !== ZERO_BYTES32;
  const stalePreview =
    milestone.status === MilestoneStatus.Disputed
      ? computeStaleDisputeSplit(milestone.amount, milestone.deliverableHash)
      : null;

  const handleSaveLabel = (e: React.FormEvent) => {
    e.preventDefault();
    saveMilestoneLabel(escrow.id, milestone.id, {
      title: draftTitle,
      note: draftNote,
    });
    setLabelData(loadMilestoneLabel(escrow.id, milestone.id));
    setEditing(false);
  };

  const handleCopyHash = async (hash: Hex) => {
    try {
      await navigator.clipboard.writeText(hash);
      setCopiedHash(true);
      window.setTimeout(() => setCopiedHash(false), 1500);
    } catch {
      // Ignore clipboard failure.
    }
  };

  return (
    <article className="surface-card rounded-xl p-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h3
              className="text-sm font-medium sm:text-base"
              style={{ color: 'var(--text-primary)' }}
            >
              Milestone #{milestone.id + 1}
              {labelData?.title ? (
                <span className="font-normal" style={{ color: 'var(--text-secondary)' }}>
                  {' '}
                  — {labelData.title}
                </span>
              ) : null}
            </h3>
            <MilestoneStatusBadge status={milestone.status} outcome={outcome} />
            <button
              type="button"
              onClick={() => {
                setDraftTitle(labelData?.title ?? '');
                setDraftNote(labelData?.note ?? '');
                setEditing((v) => !v);
              }}
              aria-label={`Edit local label for milestone ${milestone.id + 1}`}
              title="Rename or add a private note (saved in this browser only)"
              className="rounded p-1 transition-colors hover:bg-[var(--bg-subtle)]"
              style={{ color: 'var(--text-muted)' }}
            >
              <Pencil className="h-3.5 w-3.5" strokeWidth={1.5} />
            </button>
          </div>
          <p className="mt-1 text-xs" style={{ color: 'var(--text-muted)' }}>
            Delivery window: {formatDuration(milestone.deliveryWindow)}
            {labelData?.title || labelData?.note ? ' · Local label (this device only)' : ''}
          </p>
        </div>

        <TokenAmount
          amount={milestone.amount}
          decimals={tokenMeta.decimals}
          symbol={tokenMeta.symbol}
          maxFrac={6}
          className="text-base font-medium sm:text-lg"
        />
      </div>

      {editing ? (
        <form
          onSubmit={handleSaveLabel}
          className="mt-3 space-y-2.5 rounded-lg border p-3"
          style={{
            backgroundColor: 'var(--bg-subtle)',
            borderColor: 'var(--border-default)',
          }}
        >
          <p className="text-[11px] font-medium" style={{ color: 'var(--text-secondary)' }}>
            Saved on this device only — not stored on-chain or shared with other wallets.
          </p>
          <input
            id={`ms-local-title-${milestone.id}`}
            name={`milestoneTitle-${milestone.id}`}
            type="text"
            value={draftTitle}
            onChange={(e) => setDraftTitle(e.target.value)}
            placeholder="Milestone name"
            aria-label={`Milestone ${milestone.id + 1} local name`}
            className="field-input text-xs"
          />
          <textarea
            id={`ms-local-note-${milestone.id}`}
            name={`milestoneNote-${milestone.id}`}
            value={draftNote}
            onChange={(e) => setDraftNote(e.target.value)}
            placeholder="Private note (optional)"
            aria-label={`Milestone ${milestone.id + 1} private note`}
            rows={2}
            className="field-input text-xs"
          />
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setEditing(false)}
              className="btn-secondary rounded-md px-3 py-1 text-xs font-medium"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="btn-primary rounded-md px-3 py-1 text-xs font-semibold"
            >
              Save label
            </button>
          </div>
        </form>
      ) : null}

      {labelData?.note ? (
        <p className="mt-2.5 text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
          {labelData.note}
        </p>
      ) : null}

      {/* Outcome / Countdown / Deliverable Hash */}
      <div className="mt-4 flex flex-wrap items-center gap-3">
        {evalResult.deadline !== null ? (
          <Countdown
            deadline={evalResult.deadline}
            chainNow={chainNow}
            label={evalResult.deadlineLabel}
            onExpired={onDeadlineReached}
          />
        ) : null}

        {hasHash ? (
          <span
            className="inline-flex items-center gap-1.5 rounded-md border px-2 py-1 font-mono text-xs"
            style={{
              backgroundColor: 'var(--bg-subtle)',
              borderColor: 'var(--border-default)',
              color: 'var(--text-primary)',
            }}
            title={milestone.deliverableHash}
          >
            <span className="font-sans text-[11px]" style={{ color: 'var(--text-secondary)' }}>
              Proof hash:
            </span>
            {truncateAddress(milestone.deliverableHash, 10, 6)}
            <button
              type="button"
              onClick={() => void handleCopyHash(milestone.deliverableHash)}
              aria-label="Copy deliverable hash"
              className="rounded p-0.5 hover:bg-[var(--bg-surface)]"
              style={{ color: copiedHash ? 'var(--status-settled-dot)' : 'var(--text-muted)' }}
            >
              {copiedHash ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
            </button>
          </span>
        ) : null}
      </div>

      {/* Safely rendered local deliverable reference (only http/https become links) */}
      {labelData?.deliverableRef ? (
        <p className="mt-2 text-xs" style={{ color: 'var(--text-secondary)' }}>
          Saved reference (this device only):{' '}
          {isSafeHttpUrl(labelData.deliverableRef) ? (
            <a
              href={labelData.deliverableRef}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 break-all font-medium underline"
              style={{ color: 'var(--accent)' }}
            >
              {labelData.deliverableRef}
              <ExternalLink className="h-3 w-3 shrink-0" />
            </a>
          ) : (
            <span className="break-all font-mono" style={{ color: 'var(--text-primary)' }}>
              {labelData.deliverableRef}
            </span>
          )}
        </p>
      ) : null}

      {/* Enriched Resolved split details */}
      {milestone.status === MilestoneStatus.Resolved && outcome ? (
        <p
          className="mt-3 rounded-lg px-3 py-2 text-xs font-medium"
          style={{
            backgroundColor: 'var(--bg-subtle)',
            color: 'var(--text-primary)',
          }}
        >
          Final split — Provider:{' '}
          <span className="font-mono tabular-nums">
            {formatTokenAmount(outcome.providerAmount, tokenMeta.decimals, 6)} {tokenMeta.symbol}
          </span>{' '}
          · Client:{' '}
          <span className="font-mono tabular-nums">
            {formatTokenAmount(outcome.clientAmount, tokenMeta.decimals, 6)} {tokenMeta.symbol}
          </span>
        </p>
      ) : null}

      {/* Stale dispute preview while Disputed */}
      {stalePreview ? (
        <p
          className="mt-3 rounded-lg px-3 py-2 text-xs leading-relaxed"
          style={{
            backgroundColor: 'var(--status-disputed-bg)',
            color: 'var(--status-disputed-fg)',
          }}
        >
          <strong>Fallback if arbiter misses deadline:</strong>{' '}
          {stalePreview.hasDeliverable
            ? `50% / 50% split — Provider ${formatTokenAmount(stalePreview.providerAmount, tokenMeta.decimals, 6)} ${tokenMeta.symbol} (${stalePreview.providerAmount.toString()} ${tokenMeta.decimals === 18 ? 'wei' : 'units'}), Client ${formatTokenAmount(stalePreview.clientAmount, tokenMeta.decimals, 6)} ${tokenMeta.symbol} (${stalePreview.clientAmount.toString()} ${tokenMeta.decimals === 18 ? 'wei' : 'units'}). Odd wei goes to Client.`
            : `100% refund to Client (${formatTokenAmount(stalePreview.clientAmount, tokenMeta.decimals, 6)} ${tokenMeta.symbol}) because no deliverable hash was submitted.`}
        </p>
      ) : null}

      {/* Helper & Action Row */}
      <div
        className="mt-4 flex flex-col gap-3 border-t pt-3.5 sm:flex-row sm:items-center sm:justify-between"
        style={{ borderColor: 'var(--border-default)' }}
      >
        <p className="text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
          {hasPendingTimeoutConfirmation
            ? 'Countdown reached zero locally — waiting for a fresh Base Sepolia block to confirm the deadline before enabling this action.'
            : evalResult.helperText}
        </p>

        {evalResult.actions.length > 0 ? (
          <div className="flex shrink-0 flex-wrap gap-2">
            {evalResult.actions.map((action) => {
              const awaitingBlock =
                TIMEOUT_ACTIONS.has(action.id) && !deadlineConfirmedOnChain;
              return (
              <button
                key={action.id}
                type="button"
                disabled={busy || awaitingBlock}
                onClick={() => onAction(action.id, milestone)}
                className={
                  action.variant === 'primary'
                    ? 'btn-primary rounded-lg px-3.5 py-2 text-xs font-semibold'
                    : action.variant === 'danger-outline'
                      ? 'btn-danger-outline rounded-lg px-3.5 py-2 text-xs font-semibold'
                      : 'btn-secondary rounded-lg px-3.5 py-2 text-xs font-semibold'
                }
              >
                {awaitingBlock ? 'Confirming deadline…' : action.label}
              </button>
              );
            })}
          </div>
        ) : null}
      </div>
    </article>
  );
}
