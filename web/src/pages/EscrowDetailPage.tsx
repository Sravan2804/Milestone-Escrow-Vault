import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  ExternalLink,
  Eye,
  Loader2,
  Pencil,
  RefreshCw,
} from 'lucide-react';
import type { Hex } from 'viem';
import { baseSepolia } from 'viem/chains';
import { useAccount } from 'wagmi';
import { EscrowEventLog } from '../components/escrow/EscrowEventLog';
import { InvitePanel } from '../components/escrow/InvitePanel';
import { LifecycleStepper } from '../components/escrow/LifecycleStepper';
import { MilestoneCard } from '../components/escrow/MilestoneCard';
import { ResolveDisputeModal } from '../components/escrow/ResolveDisputeModal';
import { SubmitDeliverableModal } from '../components/escrow/SubmitDeliverableModal';
import { useAppShell } from '../components/layout/AppShell';
import { AddressChip } from '../components/shared/AddressChip';
import { ConfirmDialog } from '../components/shared/ConfirmDialog';
import { EmptyState } from '../components/shared/EmptyState';
import { Skeleton } from '../components/shared/Skeleton';
import { EscrowStatusBadge } from '../components/shared/StatusBadge';
import { TokenAmount } from '../components/shared/TokenAmount';
import { VAULT_CONFIG } from '../contracts/config';
import { erc20Abi } from '../contracts/erc20Abi';
import { milestoneEscrowVaultAbi } from '../contracts/milestoneEscrowVaultAbi';
import {
  EscrowStatus,
  MilestoneStatus,
  type MilestoneRecord,
} from '../contracts/types';
import { useChainClock } from '../hooks/useChainClock';
import { useEscrowDetail } from '../hooks/useEscrowDetail';
import { useTokenMetadata } from '../hooks/useTokenMetadata';
import { useVaultWrite } from '../hooks/useVaultWrite';
import {
  getEscrowActions,
  getNextStepSummary,
  getUserRole,
  type MilestoneActionId,
} from '../lib/actionMatrix';
import {
  explorerAddressUrl,
  formatDuration,
  formatTimestamp,
  formatTokenAmount,
} from '../lib/format';
import {
  loadEscrowLabel,
  saveEscrowLabel,
  saveMilestoneLabel,
} from '../lib/localLabels';
import { computeStaleDisputeSplit } from '../lib/validation';

export function EscrowDetailPage() {
  const { id: rawId } = useParams<{ id: string }>();
  const parsedId = useMemo(() => {
    if (!rawId || !/^\d+$/.test(rawId)) return null;
    try {
      return BigInt(rawId);
    } catch {
      return null;
    }
  }, [rawId]);

  if (parsedId === null) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-14 sm:px-6">
        <EmptyState
          icon={<AlertCircle className="h-5 w-5" />}
          title="Invalid escrow ID"
          description="Escrow IDs are non-negative whole numbers like 0, 1, or 2."
          action={
            <>
              <Link to="/escrow/0" className="btn-primary rounded-lg px-4 py-2 text-sm font-semibold">
                View Escrow #0
              </Link>
              <Link to="/dashboard" className="btn-secondary rounded-lg px-4 py-2 text-sm font-medium">
                Back to Dashboard
              </Link>
            </>
          }
        />
      </div>
    );
  }

  return <EscrowDetailWorkspace key={parsedId.toString()} parsedId={parsedId} />;
}

function EscrowDetailWorkspace({ parsedId }: { parsedId: bigint }) {

  const { address } = useAccount();
  const { isWrongChain, openWithdraw } = useAppShell();
  const { chainNow, confirmedBlockTimestamp, isSynced, resync } = useChainClock();
  const { data, isLoading, isError, refetch, isFetching } = useEscrowDetail(parsedId);
  const { executeWrite, isPending } = useVaultWrite();

  const tokenMetaQuery = useTokenMetadata(
    data?.escrow.token,
    address,
  );

  const [localLabel, setLocalLabel] = useState(() => loadEscrowLabel(parsedId));
  const [editingTitle, setEditingTitle] = useState(false);
  const [draftTitle, setDraftTitle] = useState('');
  const [labelVersion, setLabelVersion] = useState(0);

  const [submitModalMs, setSubmitModalMs] = useState<MilestoneRecord | null>(null);
  const [resolveModalMs, setResolveModalMs] = useState<MilestoneRecord | null>(null);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [disputeModalMs, setDisputeModalMs] = useState<MilestoneRecord | null>(null);
  const [staleModalMs, setStaleModalMs] = useState<MilestoneRecord | null>(null);

  // Close open action modals if user switches wallet accounts mid-flow.
  useEffect(() => {
    setSubmitModalMs(null);
    setResolveModalMs(null);
    setCancelOpen(false);
    setDisputeModalMs(null);
    setStaleModalMs(null);
  }, [address]);

  const handleDeadlineReached = useCallback(() => {
    void resync();
    void refetch();
  }, [resync, refetch]);

  if (isLoading) {
    return (
      <div className="mx-auto max-w-5xl space-y-6 px-4 py-10 sm:px-6">
        <Skeleton className="h-8 w-56" />
        <Skeleton className="h-24 w-full rounded-xl" />
        <Skeleton className="h-44 w-full rounded-xl" />
      </div>
    );
  }

  if (isError) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-14 sm:px-6">
        <EmptyState
          icon={<AlertCircle className="h-5 w-5" />}
          title="Could not load escrow from Base Sepolia"
          description="The public RPC may be temporarily rate-limited. Try again in a moment."
          action={
            <button
              type="button"
              onClick={() => void refetch()}
              className="btn-primary rounded-lg px-4 py-2 text-sm font-semibold"
            >
              Retry
            </button>
          }
        />
      </div>
    );
  }

  if (!data) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-14 sm:px-6">
        <EmptyState
          icon={<AlertCircle className="h-5 w-5" />}
          title={`Escrow #${parsedId.toString()} does not exist`}
          description="No escrow has been created with this ID on the Base Sepolia vault contract yet."
          action={
            <>
              <Link to="/escrow/0" className="btn-primary rounded-lg px-4 py-2 text-sm font-semibold">
                Inspect Escrow #0
              </Link>
              <Link to="/dashboard" className="btn-secondary rounded-lg px-4 py-2 text-sm font-medium">
                All Escrows
              </Link>
            </>
          }
        />
      </div>
    );
  }

  const { escrow, milestones, tokenMeta, resolvedOutcomes, events, eventsUnavailable } = data;
  const role = getUserRole(escrow, address);
  const escrowActions = getEscrowActions(escrow, role);
  const nextStepSummary = getNextStepSummary(escrow, milestones, role, chainNow);
  const currentTitle = localLabel?.title ?? loadEscrowLabel(escrow.id)?.title;
  const totalFormatted = formatTokenAmount(escrow.totalAmount, tokenMeta.decimals, 6);

  const lockedPct =
    escrow.totalAmount > 0n
      ? Math.round(Number((escrow.remainingBalance * 100n) / escrow.totalAmount))
      : 0;

  const isCheckingAllowance =
    !tokenMeta.isNative &&
    escrow.status === EscrowStatus.Accepted &&
    role === 'client' &&
    tokenMetaQuery.isLoading;

  const needsErc20Approval =
    !tokenMeta.isNative &&
    escrow.status === EscrowStatus.Accepted &&
    role === 'client' &&
    !tokenMetaQuery.isLoading &&
    (tokenMetaQuery.allowance ?? 0n) < escrow.totalAmount;

  const insufficientBalance =
    escrow.status === EscrowStatus.Accepted &&
    role === 'client' &&
    tokenMetaQuery.balance !== undefined &&
    tokenMetaQuery.balance < escrow.totalAmount;

  const handleAccept = async () => {
    await executeWrite({
      actionLabel: `Accept Escrow #${escrow.id.toString()}`,
      successTitle: 'Escrow accepted',
      successMessage: 'The client can now fund this escrow to start delivery timers.',
      write: (writeContractAsync) =>
        writeContractAsync({
          address: VAULT_CONFIG.contractAddress,
          abi: milestoneEscrowVaultAbi,
          functionName: 'acceptEscrow',
          args: [escrow.id],
          chain: baseSepolia,
          chainId: baseSepolia.id,
        }),
    });
  };

  const handleCancel = async () => {
    const res = await executeWrite({
      actionLabel: `Cancel Escrow #${escrow.id.toString()}`,
      successTitle: 'Escrow cancelled',
      successMessage: 'No funds were locked.',
      write: (writeContractAsync) =>
        writeContractAsync({
          address: VAULT_CONFIG.contractAddress,
          abi: milestoneEscrowVaultAbi,
          functionName: 'cancelEscrow',
          args: [escrow.id],
          chain: baseSepolia,
          chainId: baseSepolia.id,
        }),
    });
    if (res) setCancelOpen(false);
  };

  const handleApproveToken = async () => {
    await executeWrite({
      actionLabel: `Approve ${totalFormatted} ${tokenMeta.symbol}`,
      successTitle: 'Token allowance approved',
      successMessage: 'Step 1 complete. Now click Fund Escrow to lock the funds.',
      write: (writeContractAsync) =>
        writeContractAsync({
          address: escrow.token,
          abi: erc20Abi,
          functionName: 'approve',
          args: [VAULT_CONFIG.contractAddress, escrow.totalAmount],
          chain: baseSepolia,
          chainId: baseSepolia.id,
        }),
    });
  };

  const handleFund = async () => {
    await executeWrite({
      actionLabel: `Fund Escrow #${escrow.id.toString()}`,
      successTitle: 'Escrow funded',
      successMessage: `${totalFormatted} ${tokenMeta.symbol} is now locked in the vault and delivery timers have started.`,
      write: (writeContractAsync) =>
        writeContractAsync({
          address: VAULT_CONFIG.contractAddress,
          abi: milestoneEscrowVaultAbi,
          functionName: 'fundEscrow',
          args: [escrow.id],
          value: tokenMeta.isNative ? escrow.totalAmount : 0n,
          chain: baseSepolia,
          chainId: baseSepolia.id,
        }),
    });
  };

  const handleMilestoneAction = (actionId: MilestoneActionId, ms: MilestoneRecord) => {
    switch (actionId) {
      case 'submit':
        setSubmitModalMs(ms);
        return;
      case 'resolveDispute':
        setResolveModalMs(ms);
        return;
      case 'raiseDispute':
        setDisputeModalMs(ms);
        return;
      case 'claimStaleDispute':
        setStaleModalMs(ms);
        return;
      case 'approve':
        void executeWrite({
          actionLabel: `Approve Milestone #${ms.id + 1}`,
          successTitle: 'Milestone approved',
          successMessage:
            'Payout credited to the provider’s withdrawable vault balance.',
          write: (writeContractAsync) =>
            writeContractAsync({
              address: VAULT_CONFIG.contractAddress,
              abi: milestoneEscrowVaultAbi,
              functionName: 'approveMilestone',
              args: [escrow.id, BigInt(ms.id)],
              chain: baseSepolia,
            }),
        });
        return;
      case 'claimTimeout':
        void executeWrite({
          actionLabel: `Claim Timed-Out Milestone #${ms.id + 1}`,
          successTitle: 'Milestone claimed',
          successMessage:
            'Payment credited to your withdrawable balance. Open Withdraw to transfer to your wallet.',
          write: (writeContractAsync) =>
            writeContractAsync({
              address: VAULT_CONFIG.contractAddress,
              abi: milestoneEscrowVaultAbi,
              functionName: 'claimTimedOutMilestone',
              args: [escrow.id, BigInt(ms.id)],
              chain: baseSepolia,
            }),
        });
        return;
      case 'refundExpired':
        void executeWrite({
          actionLabel: `Refund Expired Milestone #${ms.id + 1}`,
          successTitle: 'Milestone refunded to vault balance',
          successMessage:
            'Funds are waiting in your withdrawable vault balance (pull-over-push). Open Withdraw to transfer to your wallet.',
          write: (writeContractAsync) =>
            writeContractAsync({
              address: VAULT_CONFIG.contractAddress,
              abi: milestoneEscrowVaultAbi,
              functionName: 'refundExpiredMilestone',
              args: [escrow.id, BigInt(ms.id)],
              chain: baseSepolia,
            }),
        });
        return;
    }
  };

  const handleSubmitDeliverable = async (hash: Hex, localRef?: string) => {
    if (!submitModalMs) return;
    const ms = submitModalMs;
    const res = await executeWrite({
      actionLabel: `Submit Milestone #${ms.id + 1}`,
      successTitle: 'Deliverable submitted',
      successMessage:
        'Proof hash recorded on-chain and the client review window has started.',
      write: (writeContractAsync) =>
        writeContractAsync({
          address: VAULT_CONFIG.contractAddress,
          abi: milestoneEscrowVaultAbi,
          functionName: 'submitMilestone',
          args: [escrow.id, BigInt(ms.id), hash],
          chain: baseSepolia,
          chainId: baseSepolia.id,
        }),
    });
    if (res) {
      if (localRef) {
        saveMilestoneLabel(escrow.id, ms.id, { deliverableRef: localRef });
        setLabelVersion((v) => v + 1);
      }
      setSubmitModalMs(null);
    }
  };

  const handleConfirmDispute = async () => {
    if (!disputeModalMs) return;
    const ms = disputeModalMs;
    const res = await executeWrite({
      actionLabel: `Raise Dispute on Milestone #${ms.id + 1}`,
      successTitle: 'Dispute raised',
      successMessage:
        'This milestone is now frozen. The neutral arbiter can resolve it within the arbitration window.',
      write: (writeContractAsync) =>
        writeContractAsync({
          address: VAULT_CONFIG.contractAddress,
          abi: milestoneEscrowVaultAbi,
          functionName: 'raiseDispute',
          args: [escrow.id, BigInt(ms.id)],
          chain: baseSepolia,
          chainId: baseSepolia.id,
        }),
    });
    if (res) setDisputeModalMs(null);
  };

  const handleResolveDispute = async (providerAmount: bigint) => {
    if (!resolveModalMs) return;
    const ms = resolveModalMs;
    const res = await executeWrite({
      actionLabel: `Resolve Dispute on Milestone #${ms.id + 1}`,
      successTitle: 'Dispute resolved',
      successMessage:
        'Shares have been credited to client and provider withdrawable balances with zero dust.',
      write: (writeContractAsync) =>
        writeContractAsync({
          address: VAULT_CONFIG.contractAddress,
          abi: milestoneEscrowVaultAbi,
          functionName: 'resolveDispute',
          args: [escrow.id, BigInt(ms.id), providerAmount],
          chain: baseSepolia,
          chainId: baseSepolia.id,
        }),
    });
    if (res) setResolveModalMs(null);
  };

  const handleClaimStaleDispute = async () => {
    if (!staleModalMs) return;
    const ms = staleModalMs;
    const res = await executeWrite({
      actionLabel: `Claim Stale Dispute on Milestone #${ms.id + 1}`,
      successTitle: 'Stale dispute settled',
      successMessage:
        'Fallback split credited to withdrawable vault balances. Open Withdraw to claim.',
      write: (writeContractAsync) =>
        writeContractAsync({
          address: VAULT_CONFIG.contractAddress,
          abi: milestoneEscrowVaultAbi,
          functionName: 'claimStaleDispute',
          args: [escrow.id, BigInt(ms.id)],
          chain: baseSepolia,
          chainId: baseSepolia.id,
        }),
    });
    if (res) setStaleModalMs(null);
  };

  const handleSaveEscrowTitle = (e: React.FormEvent) => {
    e.preventDefault();
    saveEscrowLabel(escrow.id, { title: draftTitle });
    setLocalLabel(loadEscrowLabel(escrow.id));
    setEditingTitle(false);
  };

  const staleConfirmPreview = staleModalMs
    ? computeStaleDisputeSplit(staleModalMs.amount, staleModalMs.deliverableHash)
    : null;

  return (
    <div className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-6 sm:py-10">
      {/* Header */}
      <div>
        <Link
          to="/dashboard"
          className="inline-flex items-center gap-1.5 text-xs font-medium underline"
          style={{ color: 'var(--text-secondary)' }}
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to Dashboard
        </Link>

        <div className="mt-3 flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <h1
                className="font-mono text-2xl font-medium tabular-nums sm:text-3xl"
                style={{ color: 'var(--text-primary)', letterSpacing: '-0.02em' }}
              >
                Escrow #{escrow.id.toString()}
              </h1>
              <EscrowStatusBadge status={escrow.status} />
              <button
                type="button"
                onClick={() => {
                  setDraftTitle(currentTitle ?? '');
                  setEditingTitle((v) => !v);
                }}
                aria-label="Edit local escrow title"
                title="Rename locally in this browser"
                className="rounded p-1 transition-colors hover:bg-[var(--bg-subtle)]"
                style={{ color: 'var(--text-muted)' }}
              >
                <Pencil className="h-4 w-4" />
              </button>
            </div>

            {currentTitle ? (
              <p className="mt-1 text-sm" style={{ color: 'var(--text-secondary)' }}>
                {currentTitle}{' '}
                <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                  (saved on this device only)
                </span>
              </p>
            ) : null}

            {editingTitle ? (
              <form onSubmit={handleSaveEscrowTitle} className="mt-2.5 flex max-w-sm gap-2">
                <input
                  id="escrow-local-title"
                  name="escrowLocalTitle"
                  type="text"
                  value={draftTitle}
                  onChange={(e) => setDraftTitle(e.target.value)}
                  placeholder="Device-only escrow title"
                  aria-label="Device-only escrow title"
                  className="field-input h-8 text-xs"
                />
                <button type="submit" className="btn-primary h-8 rounded-md px-3 text-xs font-semibold">
                  Save
                </button>
                <button
                  type="button"
                  onClick={() => setEditingTitle(false)}
                  className="btn-secondary h-8 rounded-md px-2.5 text-xs font-medium"
                >
                  Cancel
                </button>
              </form>
            ) : null}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="mr-1 text-left sm:text-right">
              <span className="block text-[11px]" style={{ color: 'var(--text-muted)' }}>
                Total Escrow Value
              </span>
              <TokenAmount
                amount={escrow.totalAmount}
                decimals={tokenMeta.decimals}
                symbol={tokenMeta.symbol}
                maxFrac={6}
                className="text-lg font-medium"
              />
            </div>

            <button
              type="button"
              onClick={() => {
                void resync();
                void refetch();
              }}
              aria-label="Refresh escrow"
              className="btn-secondary inline-flex h-9 w-9 items-center justify-center rounded-lg"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${isFetching ? 'animate-spin' : ''}`} />
            </button>
            <a
              href={explorerAddressUrl(VAULT_CONFIG.contractAddress)}
              target="_blank"
              rel="noopener noreferrer"
              className="btn-secondary inline-flex h-9 items-center gap-1.5 rounded-lg px-3 text-xs font-medium"
            >
              Blockscout
              <ExternalLink className="h-3.5 w-3.5" />
            </a>
          </div>
        </div>
      </div>

      {/* Read-Only Banner */}
      {!address || role === 'spectator' ? (
        <div
          className="flex items-center gap-2.5 rounded-xl border px-4 py-3 text-xs sm:text-sm"
          style={{
            backgroundColor: 'var(--bg-subtle)',
            borderColor: 'var(--border-default)',
            color: 'var(--text-secondary)',
          }}
        >
          <Eye className="h-4 w-4 shrink-0" />
          <span>
            {!address
              ? 'Read-only view. Connect the Client, Provider, or Arbiter wallet to perform actions.'
              : 'Your connected wallet is not a party to this escrow (spectator view).'}
          </span>
        </div>
      ) : null}

      {/* Lifecycle Stepper */}
      <LifecycleStepper status={escrow.status} nextStepSummary={nextStepSummary} />

      {/* Share / Invite Panel */}
      {escrow.status === EscrowStatus.Created || escrow.status === EscrowStatus.Accepted ? (
        <InvitePanel
          escrowId={escrow.id}
          totalFormatted={totalFormatted}
          symbol={tokenMeta.symbol}
          escrowTitle={currentTitle}
          status={escrow.status}
        />
      ) : (
        <InvitePanel
          escrowId={escrow.id}
          totalFormatted={totalFormatted}
          symbol={tokenMeta.symbol}
          escrowTitle={currentTitle}
          status={escrow.status}
          compact
        />
      )}

      {/* Escrow-level Action Card (Accept / Fund / Cancel) */}
      {escrowActions.length > 0 ? (
        <section
          className="surface-card rounded-xl p-5"
          style={{ borderColor: 'var(--accent-border)' }}
        >
          {escrow.status === EscrowStatus.Created && role === 'provider' ? (
            <div className="space-y-4">
              <div>
                <h2 className="text-base font-semibold" style={{ color: 'var(--text-primary)' }}>
                  Review terms before accepting
                </h2>
                <p className="mt-1 text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                  Accepting locks your consent to the {milestones.length} milestone{milestones.length === 1 ? '' : 's'}, delivery windows, review window ({formatDuration(escrow.reviewWindow)}), arbitration window ({formatDuration(escrow.arbitrationWindow)}), and arbiter below. Once accepted, the client can fund the vault.
                </p>
              </div>
              <div className="flex flex-wrap gap-2.5">
                <button
                  type="button"
                  disabled={isPending}
                  onClick={() => void handleAccept()}
                  className="btn-primary inline-flex items-center gap-2 rounded-lg px-4 py-2.5 text-sm font-semibold"
                >
                  {isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCircle2 className="h-4 w-4" />}
                  {isWrongChain ? 'Switch Network & Accept Escrow' : 'Accept Escrow'}
                </button>
              </div>
            </div>
          ) : escrow.status === EscrowStatus.Accepted && role === 'client' ? (
            <div className="space-y-4">
              <div>
                <h2 className="text-base font-semibold" style={{ color: 'var(--text-primary)' }}>
                  {needsErc20Approval
                    ? `Step 1 of 2: Approve ${totalFormatted} ${tokenMeta.symbol}`
                    : `Fund Escrow (${totalFormatted} ${tokenMeta.symbol})`}
                </h2>
                <p className="mt-1 text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                  {needsErc20Approval
                    ? 'Allow the vault contract to transfer the exact escrow total (no unlimited approval). Once approved, Step 2 unlocks immediately.'
                    : 'Funding locks the exact total inside the smart contract and starts every milestone delivery countdown immediately.'}
                </p>
                {tokenMetaQuery.balance !== undefined ? (
                  <p className="mt-1.5 text-xs" style={{ color: 'var(--text-secondary)' }}>
                    Your balance:{' '}
                    <TokenAmount
                      amount={tokenMetaQuery.balance}
                      decimals={tokenMeta.decimals}
                      symbol={tokenMeta.symbol}
                      maxFrac={6}
                    />
                  </p>
                ) : null}
                {insufficientBalance ? (
                  <p className="mt-1.5 text-xs font-medium" style={{ color: 'var(--status-disputed-fg)' }}>
                    Insufficient {tokenMeta.symbol} balance in your wallet to fund this escrow.
                  </p>
                ) : null}
              </div>

              <div className="flex flex-wrap gap-2.5">
                {isCheckingAllowance ? (
                  <button
                    type="button"
                    disabled
                    className="btn-primary inline-flex items-center gap-2 rounded-lg px-4 py-2.5 text-sm font-semibold"
                  >
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Checking allowance…
                  </button>
                ) : needsErc20Approval ? (
                  <button
                    type="button"
                    disabled={isPending || insufficientBalance}
                    onClick={() => void handleApproveToken()}
                    className="btn-primary inline-flex items-center gap-2 rounded-lg px-4 py-2.5 text-sm font-semibold"
                  >
                    {isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                    {isWrongChain
                      ? `Switch Network & Approve ${tokenMeta.symbol}`
                      : `Step 1: Approve ${tokenMeta.symbol}`}
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={isPending || insufficientBalance}
                    onClick={() => void handleFund()}
                    className="btn-primary inline-flex items-center gap-2 rounded-lg px-4 py-2.5 text-sm font-semibold"
                  >
                    {isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                    {isWrongChain
                      ? tokenMeta.isNative
                        ? `Switch Network & Fund ${totalFormatted} ETH`
                        : `Switch Network & Fund ${totalFormatted} ${tokenMeta.symbol}`
                      : tokenMeta.isNative
                        ? `Fund ${totalFormatted} ETH`
                        : `Step 2: Fund ${totalFormatted} ${tokenMeta.symbol}`}
                  </button>
                )}
                <button
                  type="button"
                  disabled={isPending}
                  onClick={() => setCancelOpen(true)}
                  className="btn-danger-outline rounded-lg px-4 py-2.5 text-sm font-semibold"
                >
                  Cancel Escrow
                </button>
              </div>
            </div>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-xs leading-relaxed sm:text-sm" style={{ color: 'var(--text-secondary)' }}>
                Waiting for the Provider to accept. You can cancel anytime before funds are locked.
              </p>
              <button
                type="button"
                disabled={isPending}
                onClick={() => setCancelOpen(true)}
                className="btn-danger-outline rounded-lg px-4 py-2 text-xs font-semibold sm:text-sm"
              >
                Cancel Escrow
              </button>
            </div>
          )}
        </section>
      ) : null}

      {/* Two-Column Ledger Workspace */}
      <div className="grid gap-6 lg:grid-cols-12 lg:items-start">
        {/* Left: Milestone Ledger & On-Chain Activity */}
        <div className="space-y-6 lg:col-span-8">
          <section className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-medium" style={{ color: 'var(--text-primary)' }}>
                Milestones ({escrow.settledCount} / {escrow.milestoneCount} settled)
              </h2>
              {role === 'client' || role === 'provider' ? (
                <button
                  type="button"
                  onClick={openWithdraw}
                  className="text-xs font-medium underline"
                  style={{ color: 'var(--accent)' }}
                >
                  Open Withdraw Drawer
                </button>
              ) : null}
            </div>

            <div className="space-y-3" key={labelVersion}>
              {milestones.map((ms) => (
                <MilestoneCard
                  key={`${escrow.id.toString()}-${ms.id}`}
                  escrow={escrow}
                  milestone={ms}
                  tokenMeta={tokenMeta}
                  role={role}
                  chainNow={chainNow}
                  confirmedBlockTimestamp={confirmedBlockTimestamp}
                  outcome={resolvedOutcomes[ms.id]}
                  busy={isPending}
                  onAction={handleMilestoneAction}
                  onDeadlineReached={handleDeadlineReached}
                />
              ))}
            </div>
          </section>

          <EscrowEventLog events={events} unavailable={eventsUnavailable} />
        </div>

        {/* Right: Sticky Contract & Participants Rail */}
        <aside className="lg:col-span-4">
          <section
            className="surface-card sticky top-24 divide-y rounded-xl"
            style={{ borderColor: 'var(--border-default)' }}
          >
            <div className="space-y-3 p-5" style={{ borderColor: 'var(--border-default)' }}>
              <h2 className="text-sm font-medium" style={{ color: 'var(--text-primary)' }}>
                Participants
              </h2>
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span style={{ color: 'var(--text-secondary)' }}>Client</span>
                  <AddressChip address={escrow.client} isYou={role === 'client'} />
                </div>
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span style={{ color: 'var(--text-secondary)' }}>Provider</span>
                  <AddressChip address={escrow.provider} isYou={role === 'provider'} />
                </div>
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span style={{ color: 'var(--text-secondary)' }}>Arbiter</span>
                  <AddressChip address={escrow.arbiter} isYou={role === 'arbiter'} />
                </div>
              </div>
            </div>

            <div className="space-y-3 p-5" style={{ borderColor: 'var(--border-default)' }}>
              <h2 className="text-sm font-medium" style={{ color: 'var(--text-primary)' }}>
                Contract terms
              </h2>
              <dl className="space-y-2.5 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <dt style={{ color: 'var(--text-secondary)' }}>Review window</dt>
                  <dd className="font-mono font-medium tabular-nums" style={{ color: 'var(--text-primary)' }}>
                    {formatDuration(escrow.reviewWindow)}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <dt style={{ color: 'var(--text-secondary)' }}>Arbitration window</dt>
                  <dd className="font-mono font-medium tabular-nums" style={{ color: 'var(--text-primary)' }}>
                    {formatDuration(escrow.arbitrationWindow)}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <dt style={{ color: 'var(--text-secondary)' }}>Funded at</dt>
                  <dd className="font-mono tabular-nums" style={{ color: 'var(--text-primary)' }}>
                    {escrow.fundedAt > 0n ? formatTimestamp(escrow.fundedAt) : 'Not funded yet'}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <dt style={{ color: 'var(--text-secondary)' }}>Chain clock</dt>
                  <dd className="font-mono" style={{ color: 'var(--text-muted)' }}>
                    {isSynced ? 'Synced to Base Sepolia' : 'Syncing…'}
                  </dd>
                </div>
              </dl>

              {escrow.status === EscrowStatus.Funded || escrow.status === EscrowStatus.Completed ? (
                <div className="border-t pt-3" style={{ borderColor: 'var(--border-default)' }}>
                  <div className="mb-1.5 flex items-center justify-between text-xs">
                    <span style={{ color: 'var(--text-secondary)' }}>Remaining locked</span>
                    <TokenAmount
                      amount={escrow.remainingBalance}
                      decimals={tokenMeta.decimals}
                      symbol={tokenMeta.symbol}
                      maxFrac={6}
                    />
                  </div>
                  <div
                    className="h-1.5 w-full overflow-hidden rounded"
                    style={{ backgroundColor: 'var(--bg-subtle)' }}
                  >
                    <div
                      className="h-full rounded transition-[width] duration-300 ease-[var(--ease-ledger)]"
                      style={{
                        width: `${lockedPct}%`,
                        backgroundColor: 'var(--accent)',
                      }}
                    />
                  </div>
                </div>
              ) : null}
            </div>
          </section>
        </aside>
      </div>

      {/* Modals & Confirm Dialogs */}
      <SubmitDeliverableModal
        open={submitModalMs !== null}
        milestoneNumber={(submitModalMs?.id ?? 0) + 1}
        busy={isPending}
        onClose={() => setSubmitModalMs(null)}
        onSubmit={(hash, localRef) => void handleSubmitDeliverable(hash, localRef)}
      />

      {resolveModalMs ? (
        <ResolveDisputeModal
          open
          milestoneNumber={resolveModalMs.id + 1}
          amount={resolveModalMs.amount}
          tokenMeta={tokenMeta}
          busy={isPending}
          onClose={() => setResolveModalMs(null)}
          onResolve={(providerAmount) => void handleResolveDispute(providerAmount)}
        />
      ) : null}

      <ConfirmDialog
        open={cancelOpen}
        title={`Cancel Escrow #${escrow.id.toString()}?`}
        description="This permanently marks the escrow as Cancelled before funding. You can always create a new escrow later."
        confirmLabel="Cancel Escrow"
        variant="danger"
        busy={isPending}
        onConfirm={() => void handleCancel()}
        onClose={() => setCancelOpen(false)}
      />

      <ConfirmDialog
        open={disputeModalMs !== null}
        title={`Raise dispute on Milestone #${(disputeModalMs?.id ?? 0) + 1}?`}
        description={`This freezes the milestone and starts the ${formatDuration(escrow.arbitrationWindow)} arbitration window for arbiter ${escrow.arbiter}. If the arbiter does not respond in time, stale-dispute fallback unlocks automatically (${
          role === 'provider' && disputeModalMs?.status === MilestoneStatus.Pending
            ? '100% refund to Client since no deliverable was submitted yet'
            : '50% / 50% split if a deliverable hash was submitted, else 100% to Client'
        }).`}
        confirmLabel="Raise Dispute"
        variant="danger"
        busy={isPending}
        onConfirm={() => void handleConfirmDispute()}
        onClose={() => setDisputeModalMs(null)}
      />

      <ConfirmDialog
        open={staleModalMs !== null}
        title={`Claim stale dispute on Milestone #${(staleModalMs?.id ?? 0) + 1}?`}
        description="The arbitration window has elapsed without a ruling. Settling credits both parties' withdrawable vault balances with the contract's deterministic fallback:"
        confirmLabel="Settle Stale Dispute"
        busy={isPending}
        onConfirm={() => void handleClaimStaleDispute()}
        onClose={() => setStaleModalMs(null)}
      >
        {staleConfirmPreview ? (
          <div
            className="grid grid-cols-2 gap-3 rounded-lg border p-3 text-xs"
            style={{
              backgroundColor: 'var(--bg-subtle)',
              borderColor: 'var(--border-default)',
            }}
          >
            <div>
              <span className="block" style={{ color: 'var(--text-secondary)' }}>
                Provider receives
              </span>
              <span className="mt-0.5 block font-mono font-semibold tabular-nums" style={{ color: 'var(--text-primary)' }}>
                {formatTokenAmount(staleConfirmPreview.providerAmount, tokenMeta.decimals, 6)} {tokenMeta.symbol}
              </span>
              <span className="mt-0.5 block font-mono text-[10px] tabular-nums" style={{ color: 'var(--text-muted)' }}>
                {staleConfirmPreview.providerAmount.toString()} {tokenMeta.decimals === 18 ? 'wei' : 'units'}
              </span>
            </div>
            <div>
              <span className="block" style={{ color: 'var(--text-secondary)' }}>
                Client receives
              </span>
              <span className="mt-0.5 block font-mono font-semibold tabular-nums" style={{ color: 'var(--text-primary)' }}>
                {formatTokenAmount(staleConfirmPreview.clientAmount, tokenMeta.decimals, 6)} {tokenMeta.symbol}
              </span>
              <span className="mt-0.5 block font-mono text-[10px] tabular-nums" style={{ color: 'var(--text-muted)' }}>
                {staleConfirmPreview.clientAmount.toString()} {tokenMeta.decimals === 18 ? 'wei' : 'units'}
              </span>
            </div>
          </div>
        ) : null}
      </ConfirmDialog>
    </div>
  );
}
