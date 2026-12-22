import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { decodeEventLog, type Address } from 'viem';
import { baseSepolia } from 'viem/chains';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Copy,
  Info,
  Loader2,
  Plus,
  Trash2,
} from 'lucide-react';
import { useAccount } from 'wagmi';
import { InvitePanel } from '../components/escrow/InvitePanel';
import { useAppShell } from '../components/layout/AppShell';
import { TokenAmount } from '../components/shared/TokenAmount';
import { TooltipInfo } from '../components/shared/TooltipInfo';
import {
  BASE_SEPOLIA_USDC_ADDRESS,
  NATIVE_ETH_ADDRESS,
  VAULT_CONFIG,
} from '../contracts/config';
import { milestoneEscrowVaultAbi } from '../contracts/milestoneEscrowVaultAbi';
import { useTokenMetadata } from '../hooks/useTokenMetadata';
import { useVaultConstants } from '../hooks/useVaultConstants';
import { useVaultWrite } from '../hooks/useVaultWrite';
import { formatDuration, formatTokenAmount } from '../lib/format';
import { saveEscrowLabel, saveMilestoneLabel } from '../lib/localLabels';
import { validateCreateEscrowInput } from '../lib/validation';

type AssetMode = 'eth' | 'usdc' | 'custom';

interface MilestoneRow {
  uid: string;
  label: string;
  amount: string;
  deliveryDays: string;
}

const REVIEW_PRESETS = [
  { label: '1 Day', days: '1' },
  { label: '3 Days', days: '3' },
  { label: '7 Days', days: '7' },
  { label: '14 Days', days: '14' },
];

// Contract MIN_ARBITRATION_WINDOW is 3 days — intentionally NO 1-day preset!
const ARBITRATION_PRESETS = [
  { label: '3 Days', days: '3' },
  { label: '7 Days', days: '7' },
  { label: '14 Days', days: '14' },
];

const DELIVERY_PRESETS = [
  { label: '1d', days: '1' },
  { label: '7d', days: '7' },
  { label: '14d', days: '14' },
  { label: '30d', days: '30' },
];

function parseDaysToSeconds(daysStr: string): bigint {
  const trimmed = daysStr.trim();
  if (!/^\d+(\.\d+)?$/.test(trimmed)) return 0n;
  const num = Number(trimmed);
  const seconds = num * 86400;
  if (!Number.isFinite(num) || !Number.isFinite(seconds) || num <= 0 || seconds <= 0) {
    return 0n;
  }
  return BigInt(Math.round(seconds));
}

function makeRow(uid: string): MilestoneRow {
  return { uid, label: '', amount: '', deliveryDays: '7' };
}

export function CreateEscrowPage() {
  const { address } = useAccount();
  const { openConnect, isWrongChain } = useAppShell();
  const { constants } = useVaultConstants();
  const { executeWrite, isPending } = useVaultWrite();

  const [escrowTitle, setEscrowTitle] = useState('');
  const [provider, setProvider] = useState('');
  const [arbiter, setArbiter] = useState('');
  const [assetMode, setAssetMode] = useState<AssetMode>('eth');
  const [customToken, setCustomToken] = useState('');
  const [reviewDays, setReviewDays] = useState('3');
  const [arbitrationDays, setArbitrationDays] = useState('7');
  const [rows, setRows] = useState<MilestoneRow[]>([makeRow('m-1')]);
  const [showErrors, setShowErrors] = useState(false);

  const [createdResult, setCreatedResult] = useState<{
    escrowId: bigint | null;
    totalFormatted: string;
    symbol: string;
    title?: string;
  } | null>(null);

  const tokenAddress =
    assetMode === 'eth'
      ? NATIVE_ETH_ADDRESS
      : assetMode === 'usdc'
        ? BASE_SEPOLIA_USDC_ADDRESS
        : customToken.trim();

  const tokenMetaQuery = useTokenMetadata(tokenAddress || undefined, address);
  const effectiveDecimals =
    assetMode === 'eth'
      ? 18
      : assetMode === 'usdc'
        ? (tokenMetaQuery.meta?.decimals ?? 6)
        : (tokenMetaQuery.meta?.decimals ?? 18);
  const effectiveSymbol =
    assetMode === 'eth'
      ? 'ETH'
      : assetMode === 'usdc'
        ? (tokenMetaQuery.meta?.symbol ?? 'USDC')
        : (tokenMetaQuery.meta?.symbol ?? 'TOKEN');

  const validation = useMemo(
    () =>
      validateCreateEscrowInput(
        {
          client: address,
          provider,
          arbiter,
          token: tokenAddress || '',
          tokenDecimals: effectiveDecimals,
          reviewWindowSeconds: parseDaysToSeconds(reviewDays),
          arbitrationWindowSeconds: parseDaysToSeconds(arbitrationDays),
          milestones: rows.map((r) => ({
            amount: r.amount,
            deliveryWindowSeconds: parseDaysToSeconds(r.deliveryDays),
          })),
        },
        constants,
      ),
    [address, provider, arbiter, tokenAddress, effectiveDecimals, reviewDays, arbitrationDays, rows, constants],
  );

  const tokenInvalidError =
    assetMode !== 'eth' && !tokenMetaQuery.isLoading && tokenMetaQuery.error
      ? tokenMetaQuery.error
      : assetMode === 'custom' && !customToken.trim()
        ? 'Enter an ERC-20 token contract address.'
        : null;

  const canSubmit =
    Boolean(address) &&
    validation.valid &&
    !tokenInvalidError &&
    !tokenMetaQuery.isLoading &&
    (assetMode === 'eth' || tokenMetaQuery.isValidContract);

  const addRow = () => {
    if (rows.length >= constants.maxMilestones) return;
    setRows((prev) => [...prev, makeRow(`m-${Date.now()}-${prev.length}`)]);
  };

  const duplicateRow = (idx: number) => {
    if (rows.length >= constants.maxMilestones) return;
    setRows((prev) => {
      const target = prev[idx];
      const next = [...prev];
      next.splice(idx + 1, 0, { ...target, uid: `m-${Date.now()}-${prev.length}` });
      return next;
    });
  };

  const removeRow = (idx: number) => {
    if (rows.length <= 1) return;
    setRows((prev) => prev.filter((_, i) => i !== idx));
  };

  const updateRow = (idx: number, patch: Partial<MilestoneRow>) => {
    setRows((prev) => prev.map((r, i) => (i === idx ? { ...r, ...patch } : r)));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setShowErrors(true);

    if (!address) {
      openConnect();
      return;
    }
    if (!canSubmit) return;

    const result = await executeWrite({
      actionLabel: 'Create Escrow',
      successTitle: 'Escrow created',
      successMessage:
        'Share the link with your Provider so they can accept the terms before funding.',
      write: (writeContractAsync) =>
        writeContractAsync({
          address: VAULT_CONFIG.contractAddress,
          abi: milestoneEscrowVaultAbi,
          functionName: 'createEscrow',
          args: [
            provider.trim() as Address,
            arbiter.trim() as Address,
            tokenAddress as Address,
            parseDaysToSeconds(reviewDays),
            parseDaysToSeconds(arbitrationDays),
            validation.parsedMilestones.map((m) => ({
              amount: m.amount,
              deliveryWindow: m.deliveryWindow,
            })),
          ],
          chain: baseSepolia,
          chainId: baseSepolia.id,
        }),
    });

    if (!result) return;

    let createdId: bigint | null = null;
    for (const log of result.receipt.logs) {
      try {
        const decoded = decodeEventLog({
          abi: milestoneEscrowVaultAbi,
          data: log.data,
          topics: log.topics,
        });
        if (decoded.eventName === 'EscrowCreated') {
          createdId = (decoded.args as { escrowId: bigint }).escrowId;
          break;
        }
      } catch {
        // Skip unrelated logs (e.g., proxy/token events).
      }
    }

    if (createdId !== null) {
      if (escrowTitle.trim()) {
        saveEscrowLabel(createdId, { title: escrowTitle.trim() });
      }
      rows.forEach((r, idx) => {
        if (r.label.trim()) {
          saveMilestoneLabel(createdId, idx, { title: r.label.trim() });
        }
      });
    }

    setCreatedResult({
      escrowId: createdId,
      totalFormatted: formatTokenAmount(validation.totalAmount, effectiveDecimals, 6),
      symbol: effectiveSymbol,
      title: escrowTitle.trim() || undefined,
    });
  };

  if (createdResult) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-12 sm:px-6">
        <div className="surface-card rounded-2xl p-6 sm:p-8">
          <div className="flex items-start gap-3">
            <CheckCircle2
              className="mt-0.5 h-6 w-6 shrink-0"
              style={{ color: 'var(--status-settled-dot)' }}
            />
            <div>
              <h1 className="text-xl font-bold" style={{ color: 'var(--text-primary)' }}>
                {createdResult.escrowId !== null
                  ? `Escrow #${createdResult.escrowId.toString()} created`
                  : 'Escrow created'}
              </h1>
              <p className="mt-1 text-sm leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                No funds are locked yet. Next, share the link below with your Provider so they can
                review and click <strong>Accept Escrow</strong>.
              </p>
            </div>
          </div>

          {createdResult.escrowId !== null ? (
            <div className="mt-6 space-y-4">
              <InvitePanel
                escrowId={createdResult.escrowId}
                totalFormatted={createdResult.totalFormatted}
                symbol={createdResult.symbol}
                escrowTitle={createdResult.title}
              />
              <div className="flex flex-wrap gap-3">
                <Link
                  to={`/escrow/${createdResult.escrowId.toString()}`}
                  className="btn-primary inline-flex items-center gap-2 rounded-lg px-4 py-2.5 text-sm font-semibold"
                >
                  Open Escrow #{createdResult.escrowId.toString()}
                  <ArrowRight className="h-4 w-4" />
                </Link>
                <Link
                  to="/dashboard"
                  className="btn-secondary rounded-lg px-4 py-2.5 text-sm font-medium"
                >
                  Go to Dashboard
                </Link>
              </div>
            </div>
          ) : (
            <div className="mt-6 flex flex-wrap gap-3">
              <Link
                to="/dashboard"
                className="btn-primary rounded-lg px-4 py-2.5 text-sm font-semibold"
              >
                View in Dashboard
              </Link>
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 sm:py-10">
      <div className="max-w-2xl">
        <h1
          className="text-2xl font-bold tracking-tight sm:text-3xl"
          style={{ color: 'var(--text-primary)', letterSpacing: '-0.025em' }}
        >
          Create Milestone Escrow
        </h1>
        <p className="mt-1.5 text-sm leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
          Propose terms, deadlines, and milestones. Nothing is locked until your provider accepts and you fund the escrow.
        </p>
      </div>

      <form onSubmit={(e) => void handleSubmit(e)} className="mt-8 grid gap-8 lg:grid-cols-12">
        {/* Left Form */}
        <div className="space-y-6 lg:col-span-8">
          {/* Local Title */}
          <section className="surface-card rounded-xl p-5 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label htmlFor="escrow-title" className="text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>
                Escrow label (optional)
              </label>
              <span
                className="rounded-full px-2 py-0.5 text-[11px] font-medium"
                style={{ backgroundColor: 'var(--bg-subtle)', color: 'var(--text-secondary)' }}
              >
                Saved on this device only
              </span>
            </div>
            <input
              id="escrow-title"
              type="text"
              value={escrowTitle}
              onChange={(e) => setEscrowTitle(e.target.value)}
              placeholder="e.g. Website Redesign — Phase 1"
              maxLength={80}
              className="field-input mt-2.5"
            />
            <p className="mt-1.5 text-xs" style={{ color: 'var(--text-muted)' }}>
              Helps you recognize this escrow in your browser. Not stored on-chain or shown to other wallets.
            </p>
          </section>

          {/* Parties */}
          <section className="surface-card rounded-xl p-5 sm:p-6">
            <div className="flex items-center gap-2">
              <h2 className="text-base font-semibold" style={{ color: 'var(--text-primary)' }}>
                1. Parties
              </h2>
              <TooltipInfo
                title="Three distinct wallets"
                text="The smart contract enforces that Client, Provider, and Arbiter are three separate non-zero addresses so no single party controls disputes."
              />
            </div>

            <div className="mt-4 space-y-4">
              <div>
                <label htmlFor="client-address" className="block text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>
                  Client (you — creates &amp; funds)
                </label>
                <input
                  id="client-address"
                  name="clientAddress"
                  type="text"
                  readOnly
                  disabled
                  value={address ?? 'Connect wallet to fill automatically'}
                  className="field-input mt-1.5 font-mono text-xs"
                />
              </div>

              <div>
                <label htmlFor="provider-address" className="block text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>
                  Provider wallet (delivers work &amp; gets paid)
                </label>
                <input
                  id="provider-address"
                  type="text"
                  value={provider}
                  onChange={(e) => setProvider(e.target.value)}
                  placeholder="0x..."
                  className="field-input mt-1.5 font-mono text-xs"
                />
                {(showErrors || provider) && validation.fieldErrors.provider ? (
                  <p className="mt-1 text-xs" style={{ color: 'var(--status-disputed-fg)' }}>
                    {validation.fieldErrors.provider}
                  </p>
                ) : null}
              </div>

              <div>
                <label htmlFor="arbiter-address" className="block text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>
                  Neutral arbiter wallet (only acts during disputes)
                </label>
                <input
                  id="arbiter-address"
                  type="text"
                  value={arbiter}
                  onChange={(e) => setArbiter(e.target.value)}
                  placeholder="0x..."
                  className="field-input mt-1.5 font-mono text-xs"
                />
                {(showErrors || arbiter) && validation.fieldErrors.arbiter ? (
                  <p className="mt-1 text-xs" style={{ color: 'var(--status-disputed-fg)' }}>
                    {validation.fieldErrors.arbiter}
                  </p>
                ) : null}
              </div>
            </div>
          </section>

          {/* Asset */}
          <section className="surface-card rounded-xl p-5 sm:p-6">
            <h2 className="text-base font-semibold" style={{ color: 'var(--text-primary)' }}>
              2. Payment asset
            </h2>
            <div
              className="mt-4 inline-flex flex-wrap rounded-lg border p-0.5"
              style={{ borderColor: 'var(--border-default)', backgroundColor: 'var(--bg-subtle)' }}
            >
              {(
                [
                  { id: 'eth', label: 'Native ETH' },
                  { id: 'usdc', label: 'USDC (Base Sepolia)' },
                  { id: 'custom', label: 'Custom ERC-20' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setAssetMode(opt.id)}
                  className="rounded-md px-3.5 py-1.5 text-xs font-semibold transition-colors"
                  style={{
                    backgroundColor: assetMode === opt.id ? 'var(--bg-surface)' : 'transparent',
                    color: assetMode === opt.id ? 'var(--text-primary)' : 'var(--text-secondary)',
                    boxShadow: assetMode === opt.id ? 'var(--shadow-sm)' : 'none',
                  }}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            {assetMode === 'custom' ? (
              <div className="mt-4">
                <label htmlFor="custom-token" className="block text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>
                  ERC-20 contract address on Base Sepolia
                </label>
                <input
                  id="custom-token"
                  type="text"
                  value={customToken}
                  onChange={(e) => setCustomToken(e.target.value)}
                  placeholder="0x..."
                  className="field-input mt-1.5 font-mono text-xs"
                />
              </div>
            ) : null}

            {assetMode !== 'eth' ? (
              <div className="mt-3 space-y-2 text-xs">
                {tokenMetaQuery.isLoading ? (
                  <p className="flex items-center gap-1.5" style={{ color: 'var(--text-secondary)' }}>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    Inspecting token contract on Base Sepolia…
                  </p>
                ) : tokenInvalidError ? (
                  <p style={{ color: 'var(--status-disputed-fg)' }}>{tokenInvalidError}</p>
                ) : tokenMetaQuery.meta ? (
                  <p style={{ color: 'var(--status-settled-fg)' }}>
                    Verified: <strong>{tokenMetaQuery.meta.name}</strong> ({tokenMetaQuery.meta.symbol}, {tokenMetaQuery.meta.decimals} decimals)
                  </p>
                ) : null}

                <div
                  className="flex items-start gap-2 rounded-lg border px-3 py-2.5"
                  style={{
                    backgroundColor: 'var(--status-submitted-bg)',
                    borderColor: 'color-mix(in srgb, var(--status-submitted-dot) 30%, transparent)',
                    color: 'var(--status-submitted-fg)',
                  }}
                >
                  <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  <span>
                    Standard ERC-20 tokens only. Funding checks that the vault receives the exact requested amount (sender-side fees that still credit the full amount may pass). Funding may not detect rebasing tokens: they may be accepted if the initial transfer delivers the exact amount, despite being unsupported.
                  </span>
                </div>
              </div>
            ) : null}
          </section>

          {/* Time Windows */}
          <section className="surface-card rounded-xl p-5 sm:p-6">
            <h2 className="text-base font-semibold" style={{ color: 'var(--text-primary)' }}>
              3. Protection windows
            </h2>
            <p className="mt-1 text-xs" style={{ color: 'var(--text-secondary)' }}>
              Bounded timers prevent either party or an unresponsive arbiter from locking funds forever.
            </p>

            <div className="mt-5 grid gap-6 sm:grid-cols-2">
              <div>
                <div className="flex items-center gap-1.5">
                  <label htmlFor="review-window" className="text-xs font-semibold" style={{ color: 'var(--text-primary)' }}>
                    Review window (days)
                  </label>
                  <TooltipInfo
                    title="Review window"
                    text="After the provider submits work, the client has this long to approve or dispute before the provider can auto-claim."
                  />
                </div>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {REVIEW_PRESETS.map((p) => (
                    <button
                      key={p.days}
                      type="button"
                      onClick={() => setReviewDays(p.days)}
                      className="rounded-md border px-2.5 py-1 text-xs font-medium"
                      style={{
                        borderColor: reviewDays === p.days ? 'var(--accent)' : 'var(--border-default)',
                        backgroundColor: reviewDays === p.days ? 'var(--accent-soft)' : 'var(--bg-surface)',
                        color: reviewDays === p.days ? 'var(--accent)' : 'var(--text-secondary)',
                      }}
                    >
                      {p.label}
                    </button>
                  ))}
                </div>
                <input
                  id="review-window"
                  type="number"
                  min="1"
                  max="30"
                  step="any"
                  value={reviewDays}
                  onChange={(e) => setReviewDays(e.target.value)}
                  className="field-input mt-2 font-mono text-xs"
                />
                <p className="mt-1 text-[11px]" style={{ color: 'var(--text-muted)' }}>
                  Allowed: {formatDuration(constants.minReviewWindow)} – {formatDuration(constants.maxReviewWindow)}
                </p>
                {validation.fieldErrors.reviewWindow ? (
                  <p className="mt-1 text-xs" style={{ color: 'var(--status-disputed-fg)' }}>
                    {validation.fieldErrors.reviewWindow}
                  </p>
                ) : null}
              </div>

              <div>
                <div className="flex items-center gap-1.5">
                  <label htmlFor="arbitration-window" className="text-xs font-semibold" style={{ color: 'var(--text-primary)' }}>
                    Arbitration window (days)
                  </label>
                  <TooltipInfo
                    title="Arbitration window"
                    text="Time allowed for the neutral arbiter to split a disputed milestone. Minimum is 3 days on-chain. If missed, stale-dispute fallback unlocks."
                  />
                </div>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {ARBITRATION_PRESETS.map((p) => (
                    <button
                      key={p.days}
                      type="button"
                      onClick={() => setArbitrationDays(p.days)}
                      className="rounded-md border px-2.5 py-1 text-xs font-medium"
                      style={{
                        borderColor: arbitrationDays === p.days ? 'var(--accent)' : 'var(--border-default)',
                        backgroundColor: arbitrationDays === p.days ? 'var(--accent-soft)' : 'var(--bg-surface)',
                        color: arbitrationDays === p.days ? 'var(--accent)' : 'var(--text-secondary)',
                      }}
                    >
                      {p.label}
                    </button>
                  ))}
                </div>
                <input
                  id="arbitration-window"
                  type="number"
                  min="3"
                  max="30"
                  step="any"
                  value={arbitrationDays}
                  onChange={(e) => setArbitrationDays(e.target.value)}
                  className="field-input mt-2 font-mono text-xs"
                />
                <p className="mt-1 text-[11px]" style={{ color: 'var(--text-muted)' }}>
                  Allowed: {formatDuration(constants.minArbitrationWindow)} – {formatDuration(constants.maxArbitrationWindow)}
                </p>
                {validation.fieldErrors.arbitrationWindow ? (
                  <p className="mt-1 text-xs" style={{ color: 'var(--status-disputed-fg)' }}>
                    {validation.fieldErrors.arbitrationWindow}
                  </p>
                ) : null}
              </div>
            </div>
          </section>

          {/* Milestones */}
          <section className="surface-card rounded-xl p-5 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-semibold" style={{ color: 'var(--text-primary)' }}>
                4. Milestones
              </h2>
              <span className="font-mono text-xs tabular-nums" style={{ color: 'var(--text-muted)' }}>
                {rows.length} / {constants.maxMilestones}
              </span>
            </div>

            <div className="mt-4 divide-y" style={{ borderColor: 'var(--border-default)' }}>
              {rows.map((row, idx) => {
                const msErr = validation.milestoneErrors[idx];
                return (
                  <div
                    key={row.uid}
                    className="py-4 first:pt-0 last:pb-0"
                    style={{ borderColor: 'var(--border-default)' }}
                  >
                    <div className="mb-3 flex items-center justify-between gap-2">
                      <span className="font-mono text-xs font-semibold" style={{ color: 'var(--text-secondary)' }}>
                        Milestone #{idx + 1}
                      </span>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          disabled={rows.length >= constants.maxMilestones}
                          onClick={() => duplicateRow(idx)}
                          aria-label={`Duplicate milestone ${idx + 1}`}
                          title="Duplicate"
                          className="rounded-md p-1.5 transition-colors hover:bg-[var(--bg-subtle)] disabled:opacity-40"
                          style={{ color: 'var(--text-muted)' }}
                        >
                          <Copy className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={rows.length <= 1}
                          onClick={() => removeRow(idx)}
                          aria-label={`Remove milestone ${idx + 1}`}
                          title="Remove"
                          className="rounded-md p-1.5 transition-colors hover:bg-[var(--status-disputed-bg)] disabled:opacity-40"
                          style={{ color: 'var(--text-muted)' }}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>

                    <div className="grid gap-3 sm:grid-cols-12">
                      <div className="sm:col-span-5">
                        <label htmlFor={`ms-label-${row.uid}`} className="block text-[11px] font-medium" style={{ color: 'var(--text-secondary)' }}>
                          Label (device only)
                        </label>
                        <input
                          id={`ms-label-${row.uid}`}
                          type="text"
                          value={row.label}
                          onChange={(e) => updateRow(idx, { label: e.target.value })}
                          placeholder={`e.g. Deliverable ${idx + 1}`}
                          className="field-input mt-1 text-xs"
                        />
                      </div>

                      <div className="sm:col-span-3">
                        <label htmlFor={`ms-amount-${row.uid}`} className="block text-[11px] font-medium" style={{ color: 'var(--text-secondary)' }}>
                          Amount ({effectiveSymbol})
                        </label>
                        <input
                          id={`ms-amount-${row.uid}`}
                          type="text"
                          inputMode="decimal"
                          value={row.amount}
                          onChange={(e) => updateRow(idx, { amount: e.target.value })}
                          placeholder={assetMode === 'usdc' ? '500' : '0.1'}
                          className="field-input mt-1 font-mono text-xs tabular-nums"
                        />
                        {(showErrors || row.amount) && msErr?.amount ? (
                          <p className="mt-1 text-[11px]" style={{ color: 'var(--status-disputed-fg)' }}>
                            {msErr.amount}
                          </p>
                        ) : null}
                      </div>

                      <div className="sm:col-span-4">
                        <label htmlFor={`ms-days-${row.uid}`} className="block text-[11px] font-medium" style={{ color: 'var(--text-secondary)' }}>
                          Delivery window (days)
                        </label>
                        <div className="mt-1 flex items-center gap-1.5">
                          <input
                            id={`ms-days-${row.uid}`}
                            type="number"
                            min="1"
                            max="180"
                            step="any"
                            value={row.deliveryDays}
                            onChange={(e) => updateRow(idx, { deliveryDays: e.target.value })}
                            className="field-input font-mono text-xs tabular-nums"
                          />
                          <div className="hidden gap-1 xl:flex">
                            {DELIVERY_PRESETS.map((p) => (
                              <button
                                key={p.days}
                                type="button"
                                onClick={() => updateRow(idx, { deliveryDays: p.days })}
                                className="rounded border px-1.5 py-1 text-[10px] font-medium"
                                style={{
                                  borderColor: row.deliveryDays === p.days ? 'var(--accent)' : 'var(--border-default)',
                                  color: row.deliveryDays === p.days ? 'var(--accent)' : 'var(--text-muted)',
                                }}
                              >
                                {p.label}
                              </button>
                            ))}
                          </div>
                        </div>
                        {msErr?.deliveryWindow ? (
                          <p className="mt-1 text-[11px]" style={{ color: 'var(--status-disputed-fg)' }}>
                            {msErr.deliveryWindow}
                          </p>
                        ) : null}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            {validation.fieldErrors.milestones ? (
              <p className="mt-3 text-xs" style={{ color: 'var(--status-disputed-fg)' }}>
                {validation.fieldErrors.milestones}
              </p>
            ) : null}

            <button
              type="button"
              disabled={rows.length >= constants.maxMilestones}
              onClick={addRow}
              className="btn-secondary mt-5 inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold"
            >
              <Plus className="h-3.5 w-3.5" />
              Add milestone
            </button>
          </section>
        </div>

        {/* Sticky Summary Receipt */}
        <aside className="lg:col-span-4">
          <div className="surface-card sticky top-24 rounded-xl p-6">
            <h2 className="text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>
              Escrow Summary
            </h2>

            <dl className="mt-4 divide-y text-sm" style={{ borderColor: 'var(--border-default)' }}>
              <div className="flex items-center justify-between py-2.5" style={{ borderColor: 'var(--border-default)' }}>
                <dt style={{ color: 'var(--text-secondary)' }}>Asset</dt>
                <dd className="font-semibold" style={{ color: 'var(--text-primary)' }}>
                  {effectiveSymbol}
                </dd>
              </div>
              <div className="flex items-center justify-between py-2.5" style={{ borderColor: 'var(--border-default)' }}>
                <dt style={{ color: 'var(--text-secondary)' }}>Milestones</dt>
                <dd className="font-mono tabular-nums" style={{ color: 'var(--text-primary)' }}>
                  {rows.length}
                </dd>
              </div>
              <div className="flex items-center justify-between py-2.5" style={{ borderColor: 'var(--border-default)' }}>
                <dt style={{ color: 'var(--text-secondary)' }}>Review window</dt>
                <dd className="font-mono text-xs tabular-nums" style={{ color: 'var(--text-primary)' }}>
                  {formatDuration(parseDaysToSeconds(reviewDays))}
                </dd>
              </div>
              <div className="flex items-center justify-between py-2.5" style={{ borderColor: 'var(--border-default)' }}>
                <dt style={{ color: 'var(--text-secondary)' }}>Arbitration window</dt>
                <dd className="font-mono text-xs tabular-nums" style={{ color: 'var(--text-primary)' }}>
                  {formatDuration(parseDaysToSeconds(arbitrationDays))}
                </dd>
              </div>
              <div className="flex items-center justify-between py-3.5" style={{ borderColor: 'var(--border-default)' }}>
                <dt className="font-semibold" style={{ color: 'var(--text-primary)' }}>
                  Total to fund later
                </dt>
                <dd>
                  <TokenAmount
                    amount={validation.totalAmount}
                    decimals={effectiveDecimals}
                    symbol={effectiveSymbol}
                    maxFrac={effectiveDecimals}
                    className="text-base font-bold"
                  />
                </dd>
              </div>
            </dl>

            {address && tokenMetaQuery.balance !== undefined ? (
              <p className="mt-2 text-xs" style={{ color: 'var(--text-secondary)' }}>
                Your wallet balance:{' '}
                <TokenAmount
                  amount={tokenMetaQuery.balance}
                  decimals={effectiveDecimals}
                  symbol={effectiveSymbol}
                  maxFrac={4}
                />
                {validation.totalAmount > tokenMetaQuery.balance ? (
                  <span className="mt-1 block" style={{ color: 'var(--status-submitted-fg)' }}>
                    Note: you can still create now, then add funds before clicking Fund Escrow.
                  </span>
                ) : null}
              </p>
            ) : null}

            <div
              className="mt-4 flex items-start gap-2 rounded-lg p-3 text-xs leading-relaxed"
              style={{ backgroundColor: 'var(--bg-subtle)', color: 'var(--text-secondary)' }}
            >
              <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <span>
                Creating does <strong>not</strong> lock funds yet. Your provider must accept first, then you fund the escrow.
              </span>
            </div>

            <button
              type="submit"
              disabled={isPending || (Boolean(address) && !canSubmit)}
              className="btn-primary mt-5 flex w-full items-center justify-center gap-2 rounded-lg px-4 py-2.5 text-sm font-semibold"
            >
              {isPending ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Creating Escrow…
                </>
              ) : !address ? (
                'Connect Wallet to Create'
              ) : isWrongChain ? (
                'Switch Network & Create Escrow'
              ) : (
                'Create Escrow'
              )}
            </button>
          </div>
        </aside>
      </form>
    </div>
  );
}
