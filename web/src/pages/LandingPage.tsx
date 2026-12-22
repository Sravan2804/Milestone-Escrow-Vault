import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  ExternalLink,
  Wallet,
} from 'lucide-react';
import { NATIVE_ETH_ADDRESS, VAULT_CONFIG } from '../contracts/config';
import { useVaultOverview } from '../hooks/useVaultOverview';
import { explorerAddressUrl, formatTokenAmount, truncateAddress } from '../lib/format';

type RoleTab = 'client' | 'provider' | 'arbiter';

interface RoleProtectionSpec {
  id: RoleTab;
  label: string;
  scope: string;
  thesis: string;
  protections: Array<{
    lead: string;
    detail: string;
  }>;
  guards: Array<{
    comment: string;
    condition: string;
    call: string;
    effect: string;
  }>;
}

const ROLE_SPECS: Record<RoleTab, RoleProtectionSpec> = {
  client: {
    id: 'client',
    label: 'Client',
    scope: 'escrow.client',
    thesis: 'Funds stay cancellable until deposit, and missed delivery settles directly back to your balance.',
    protections: [
      {
        lead: 'Exit cleanly before lockup.',
        detail: 'Cancel anytime in Created or Accepted before signing fundEscrow—zero assets move.',
      },
      {
        lead: 'Reclaim missed delivery windows.',
        detail: 'If a milestone passes fundedAt + deliveryWindow without submission, claim a 100% refund with no arbiter required.',
      },
      {
        lead: 'Approve or freeze submitted work.',
        detail: 'Release payouts immediately when satisfied, or raise a dispute inside reviewWindow if the deliverable is incomplete.',
      },
    ],
    guards: [
      {
        comment: '// Pre-funding abort',
        condition: 'status in {Created, Accepted}',
        call: 'cancelEscrow(id)',
        effect: 'Transitions to Cancelled; 0 funds locked.',
      },
      {
        comment: '// Missed delivery (1–180d)',
        condition: 'now >= fundedAt + deliveryWindow',
        call: 'refundExpiredMilestone(id, ms)',
        effect: 'Credits 100% to client claimableBalances.',
      },
      {
        comment: '// Challenge submitted deliverable',
        condition: 'Submitted && now < statusChangedAt + review',
        call: 'raiseDispute(id, ms)',
        effect: 'Freezes milestone for arbiter review.',
      },
    ],
  },
  provider: {
    id: 'provider',
    label: 'Provider',
    scope: 'escrow.provider',
    thesis: 'Terms require your on-chain signature before work begins, and client silence still pays out.',
    protections: [
      {
        lead: 'No unilateral term changes.',
        detail: 'A client cannot fund an escrow until you review every amount, deadline, and arbiter and sign acceptEscrow.',
      },
      {
        lead: 'Verified collateral before you build.',
        detail: 'fundEscrow verifies balanceAfter - balanceBefore == totalAmount for ERC-20 and ETH so funds sit in the contract.',
      },
      {
        lead: 'Self-claim on reviewer silence.',
        detail: 'Once your deliverable hash is submitted, missing review past reviewWindow lets you pull the full milestone amount.',
      },
    ],
    guards: [
      {
        comment: '// Explicit consent gate',
        condition: 'status == Created',
        call: 'acceptEscrow(id)',
        effect: 'Unlocks client funding; locks deadlines.',
      },
      {
        comment: '// Exact deposit verification',
        condition: 'balanceAfter - balanceBefore == totalAmount',
        call: 'fundEscrow(id)',
        effect: 'Sets fundedAt; starts deliveryWindow.',
      },
      {
        comment: '// Client silent past reviewWindow (1–30d)',
        condition: 'now >= statusChangedAt + reviewWindow',
        call: 'claimTimedOutMilestone(id, ms)',
        effect: 'Credits 100% to provider claimableBalances.',
      },
    ],
  },
  arbiter: {
    id: 'arbiter',
    label: 'Arbiter',
    scope: 'escrow.arbiter',
    thesis: 'Called strictly when a milestone is disputed—zero custody or intervention on normal payouts.',
    protections: [
      {
        lead: 'Scoped only to frozen milestones.',
        detail: 'Happy-path approvals, expired refunds, and review timeouts settle directly between client and provider.',
      },
      {
        lead: 'Zero-dust resolution math.',
        detail: 'Allocate any providerAmount from 0 to milestone.amount; the client receives exact amount - providerAmount.',
      },
      {
        lead: 'Deterministic fallback prevents lockup.',
        detail: 'If arbitrationWindow (3–30 days) expires unresolved, either party settles via work-aware fallback.',
      },
    ],
    guards: [
      {
        comment: '// Bounded ruling window (3–30d)',
        condition: 'Disputed && now < statusChangedAt + arb',
        call: 'resolveDispute(id, ms, providerAmt)',
        effect: 'Splits providerAmt and amount - providerAmt.',
      },
      {
        comment: '// Stale dispute: nothing delivered',
        condition: 'deliverableHash == bytes32(0)',
        call: 'claimStaleDispute(id, ms)',
        effect: 'Fallback credits 100% to client, 0% provider.',
      },
      {
        comment: '// Stale dispute: work submitted',
        condition: 'deliverableHash != bytes32(0)',
        call: 'claimStaleDispute(id, ms)',
        effect: 'Fallback credits 50% provider, remainder client.',
      },
    ],
  },
};

export function LandingPage() {
  const [activeRole, setActiveRole] = useState<RoleTab>('client');
  const activeSpec = ROLE_SPECS[activeRole];
  const { data: overview, isLoading } = useVaultOverview();
  const ethTotals = overview?.totalsByToken.find(
    (t) => t.token.address.toLowerCase() === NATIVE_ETH_ADDRESS.toLowerCase(),
  );

  return (
    <div className="mx-auto max-w-6xl px-4 sm:px-6">
      {/* Hero */}
      <section className="grid gap-12 py-12 lg:grid-cols-12 lg:items-center lg:py-20">
        <div className="lg:col-span-6">
          <div className="mb-4 flex items-center gap-2 font-mono text-xs" style={{ color: 'var(--text-muted)' }}>
            <span
              className="rounded px-2 py-1 font-medium"
              style={{ backgroundColor: 'var(--bg-subtle)', color: 'var(--text-secondary)' }}
            >
              Chain 84532 · Base Sepolia
            </span>
            <span>Non-custodial settlement</span>
          </div>

          <h1
            className="text-balance text-3xl font-medium sm:text-5xl"
            style={{
              color: 'var(--text-primary)',
              letterSpacing: '-0.025em',
              lineHeight: 1.06,
            }}
          >
            Milestone payments locked in code — neither side has to trust first.
          </h1>
          <p
            className="mt-5 max-w-[54ch] text-base leading-relaxed"
            style={{ color: 'var(--text-secondary)' }}
          >
            A non-custodial escrow vault on Base Sepolia for native ETH and standard ERC-20 tokens.
            Clients only release funds for approved work, providers get paid automatically if a
            reviewer goes quiet, and a neutral arbiter breaks deadlocks with bounded timeouts.
          </p>

          <div className="mt-8 flex flex-wrap items-center gap-3">
            <Link
              to="/dashboard"
              className="btn-primary inline-flex h-11 items-center gap-2 rounded-lg px-5 text-sm font-medium"
            >
              Explore Live Vault
              <ArrowRight className="h-4 w-4" strokeWidth={1.5} />
            </Link>
            <Link
              to="/create"
              className="btn-secondary inline-flex h-11 items-center gap-2 rounded-lg px-5 text-sm font-medium"
            >
              Create an Escrow
            </Link>
            <Link
              to="/guide"
              className="px-2 py-2 text-sm font-medium underline"
              style={{ color: 'var(--text-secondary)' }}
            >
              How it works
            </Link>
          </div>
        </div>

        {/* Hero Visual Moment: Clearing Ledger Docket */}
        <div className="surface-card rounded-xl lg:col-span-6">
          <div
            className="flex items-center justify-between gap-3 border-b px-5 py-4"
            style={{ borderColor: 'var(--border-default)' }}
          >
            <div className="flex items-center gap-2">
              <span
                className="h-2 w-2 rounded-full"
                style={{ backgroundColor: 'var(--status-settled-dot)' }}
                aria-hidden="true"
              />
              <span className="text-sm font-medium" style={{ color: 'var(--text-primary)' }}>
                Vault clearing ledger
              </span>
            </div>
            <a
              href={explorerAddressUrl(VAULT_CONFIG.contractAddress)}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 font-mono text-xs underline"
              style={{ color: 'var(--accent)' }}
            >
              {truncateAddress(VAULT_CONFIG.contractAddress, 6, 4)}
              <ExternalLink className="h-3 w-3" strokeWidth={1.5} />
            </a>
          </div>

          {/* 3-cell live vault counters */}
          <dl
            className="grid grid-cols-3 divide-x border-b"
            style={{ borderColor: 'var(--border-default)' }}
          >
            <div className="px-5 py-4" style={{ borderColor: 'var(--border-default)' }}>
              <dt className="text-xs" style={{ color: 'var(--text-muted)' }}>
                Escrows
              </dt>
              <dd
                className="mt-1 font-mono text-xl font-medium tabular-nums"
                style={{ color: 'var(--text-primary)' }}
              >
                {isLoading ? '…' : overview ? overview.totalEscrows.toString() : '—'}
              </dd>
            </div>
            <div className="px-5 py-4" style={{ borderColor: 'var(--border-default)' }}>
              <dt className="text-xs" style={{ color: 'var(--text-muted)' }}>
                Locked ETH
              </dt>
              <dd
                className="mt-1 font-mono text-xl font-medium tabular-nums"
                style={{ color: 'var(--text-primary)' }}
              >
                {isLoading
                  ? '…'
                  : ethTotals
                    ? formatTokenAmount(ethTotals.totalLocked, 18, 4)
                    : '—'}
              </dd>
            </div>
            <div className="px-5 py-4" style={{ borderColor: 'var(--border-default)' }}>
              <dt className="text-xs" style={{ color: 'var(--text-muted)' }}>
                Claimable ETH
              </dt>
              <dd
                className="mt-1 font-mono text-xl font-medium tabular-nums"
                style={{ color: 'var(--accent)' }}
              >
                {isLoading
                  ? '…'
                  : ethTotals
                    ? formatTokenAmount(ethTotals.totalClaimable, 18, 4)
                    : '—'}
              </dd>
            </div>
          </dl>

          {/* Bounded liveness clock schematic */}
          <div className="space-y-4 px-5 py-5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium" style={{ color: 'var(--text-secondary)' }}>
                Enforced liveness clocks
              </span>
              <span className="font-mono" style={{ color: 'var(--text-muted)' }}>
                Zero-dust settlement
              </span>
            </div>

            <div className="space-y-2">
              <div
                className="grid grid-cols-12 gap-1 overflow-hidden rounded p-1"
                style={{ backgroundColor: 'var(--bg-inset)' }}
                aria-hidden="true"
              >
                <div
                  className="col-span-6 rounded-sm px-2 py-1.5 font-mono text-[11px] font-medium"
                  style={{
                    backgroundColor: 'var(--bg-surface)',
                    color: 'var(--text-primary)',
                  }}
                >
                  Delivery 1–180d
                </div>
                <div
                  className="col-span-3 rounded-sm px-2 py-1.5 font-mono text-[11px] font-medium"
                  style={{
                    backgroundColor: 'var(--bg-surface)',
                    color: 'var(--text-secondary)',
                  }}
                >
                  Review 1–30d
                </div>
                <div
                  className="col-span-3 rounded-sm px-2 py-1.5 font-mono text-[11px] font-medium"
                  style={{
                    backgroundColor: 'var(--bg-surface)',
                    color: 'var(--accent)',
                  }}
                >
                  Arb 3–30d
                </div>
              </div>
              <p className="text-xs leading-relaxed" style={{ color: 'var(--text-muted)' }}>
                Missed delivery unlocks client refund; missed review unlocks provider claim; missed arbitration triggers work-aware fallback.
              </p>
            </div>
          </div>

          <div
            className="flex items-center justify-between border-t px-5 py-3 text-xs"
            style={{
              borderColor: 'var(--border-default)',
              backgroundColor: 'var(--bg-subtle)',
            }}
          >
            <span style={{ color: 'var(--text-secondary)' }}>
              Custody: smart contract only (pull-over-push)
            </span>
            <Link
              to="/escrow/0"
              className="inline-flex items-center gap-1 font-medium underline"
              style={{ color: 'var(--accent)' }}
            >
              View Escrow #0
              <ArrowRight className="h-3.5 w-3.5" strokeWidth={1.5} />
            </Link>
          </div>
        </div>
      </section>

      {/* 4-Step Flow */}
      <section className="border-t py-14" style={{ borderColor: 'var(--border-default)' }}>
        <div className="max-w-2xl">
          <h2 className="text-2xl font-medium tracking-tight" style={{ color: 'var(--text-primary)' }}>
            How an escrow moves from agreement to payout
          </h2>
          <p className="mt-2 text-sm leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
            No funds are locked until both sides agree on the milestones, amounts, deadlines, and neutral arbiter.
          </p>
        </div>

        <ol
          className="mt-8 divide-y border-y lg:grid lg:grid-cols-4 lg:divide-x lg:divide-y-0"
          style={{ borderColor: 'var(--border-default)' }}
        >
          {[
            {
              step: '01',
              title: 'Client proposes terms',
              actor: 'Client',
              body: 'Sets milestone amounts, delivery deadlines, review window, arbitration window, and three distinct wallets. Nothing is locked yet.',
            },
            {
              step: '02',
              title: 'Provider accepts',
              actor: 'Provider',
              body: 'Reviews every milestone amount and deadline, then explicitly signs Accept Escrow on-chain before funding is allowed.',
            },
            {
              step: '03',
              title: 'Client funds vault',
              actor: 'Client',
              body: 'Locks the exact ETH or standard ERC-20 total in the smart contract. Delivery countdowns start immediately at funding.',
            },
            {
              step: '04',
              title: 'Approve & withdraw',
              actor: 'Client / Provider',
              body: 'Provider submits proof of delivery. Approved or timed-out payouts move into your withdrawable balance to claim anytime.',
            },
          ].map((item) => (
            <li
              key={item.step}
              className="py-6 lg:px-6 lg:first:pl-0 lg:last:pr-0"
              style={{ borderColor: 'var(--border-default)' }}
            >
              <div className="flex items-center justify-between gap-2">
                <span
                  className="font-mono text-xs font-medium tabular-nums"
                  style={{ color: 'var(--accent)' }}
                >
                  {item.step}
                </span>
                <span
                  className="font-mono text-[11px]"
                  style={{ color: 'var(--text-muted)' }}
                >
                  {item.actor}
                </span>
              </div>
              <h3 className="mt-3 text-base font-medium" style={{ color: 'var(--text-primary)' }}>
                {item.title}
              </h3>
              <p className="mt-2 text-sm leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                {item.body}
              </p>
            </li>
          ))}
        </ol>
      </section>

      {/* Role Protections — Interactive Switcher + Contract Proof */}
      <section className="py-14">
        <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
          <div className="max-w-xl">
            <h2 className="text-2xl font-medium tracking-tight" style={{ color: 'var(--text-primary)' }}>
              Built-in protections for every role
            </h2>
            <p className="mt-2 text-sm leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
              Inspect the exact smart contract guarantees and fallback rules enforced for each wallet.
            </p>
          </div>

          <div
            role="tablist"
            aria-label="Select escrow participant role"
            className="inline-flex w-fit rounded-lg border p-1"
            style={{
              backgroundColor: 'var(--bg-inset)',
              borderColor: 'var(--border-default)',
            }}
          >
            {(['client', 'provider', 'arbiter'] as const).map((tab) => {
              const selected = activeRole === tab;
              return (
                <button
                  key={tab}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  onClick={() => setActiveRole(tab)}
                  className="inline-flex items-center gap-2 rounded-md px-3.5 py-1.5 text-sm font-medium transition-colors"
                  style={{
                    backgroundColor: selected ? 'var(--bg-surface)' : 'transparent',
                    color: selected ? 'var(--text-primary)' : 'var(--text-secondary)',
                    boxShadow: selected ? 'var(--shadow-sm)' : 'none',
                  }}
                >
                  {selected ? (
                    <span
                      className="h-1.5 w-1.5 rounded-full"
                      style={{ backgroundColor: 'var(--accent)' }}
                      aria-hidden="true"
                    />
                  ) : null}
                  {ROLE_SPECS[tab].label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="surface-card mt-6 overflow-hidden rounded-xl">
          <div className="grid lg:grid-cols-12" role="tabpanel" aria-label={`${activeSpec.label} protections`}>
            {/* Left: Concise thesis + bold lead-ins */}
            <div className="flex flex-col justify-between p-6 sm:p-8 lg:col-span-7">
              <div>
                <p
                  className="text-base font-medium leading-snug sm:text-lg"
                  style={{ color: 'var(--text-primary)' }}
                >
                  {activeSpec.thesis}
                </p>

                <ul className="mt-6 space-y-5">
                  {activeSpec.protections.map((item) => (
                    <li
                      key={item.lead}
                      className="border-l-2 pl-4"
                      style={{ borderColor: 'var(--border-strong)' }}
                    >
                      <p className="text-sm leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                        <strong className="font-medium" style={{ color: 'var(--text-primary)' }}>
                          {item.lead}
                        </strong>{' '}
                        {item.detail}
                      </p>
                    </li>
                  ))}
                </ul>
              </div>

              <div
                className="mt-8 flex flex-wrap items-center justify-between gap-3 border-t pt-4 text-xs"
                style={{ borderColor: 'var(--border-default)', color: 'var(--text-muted)' }}
              >
                <span>All payouts credit pull-based withdrawable balances via CEI + transient reentrancy guard.</span>
                <Link
                  to="/guide"
                  className="inline-flex items-center gap-1 font-medium underline"
                  style={{ color: 'var(--text-primary)' }}
                >
                  Read full rules
                  <ArrowRight className="h-3.5 w-3.5" strokeWidth={1.5} />
                </Link>
              </div>
            </div>

            {/* Right: Minimal monospace contract proof */}
            <div
              className="flex flex-col justify-between border-t p-6 sm:p-8 lg:col-span-5 lg:border-l lg:border-t-0"
              style={{
                backgroundColor: 'var(--bg-inset)',
                borderColor: 'var(--border-default)',
              }}
            >
              <div>
                <div
                  className="flex items-center justify-between gap-2 border-b pb-3"
                  style={{ borderColor: 'var(--border-default)' }}
                >
                  <span className="font-mono text-xs font-medium" style={{ color: 'var(--text-primary)' }}>
                    On-chain guard readout
                  </span>
                  <span className="font-mono text-[11px]" style={{ color: 'var(--accent)' }}>
                    {activeSpec.scope}
                  </span>
                </div>

                <div className="mt-4 space-y-4 font-mono text-xs">
                  {activeSpec.guards.map((g) => (
                    <div key={g.comment} className="space-y-1">
                      <div style={{ color: 'var(--text-muted)' }}>{g.comment}</div>
                      <div className="leading-relaxed">
                        <span style={{ color: 'var(--text-secondary)' }}>{g.condition}</span>{' '}
                        <span style={{ color: 'var(--accent)' }}>→</span>{' '}
                        <span className="font-medium" style={{ color: 'var(--text-primary)' }}>
                          {g.call}
                        </span>
                      </div>
                      <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                        {g.effect}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div
                className="mt-6 flex items-center justify-between border-t pt-3 font-mono text-[11px]"
                style={{ borderColor: 'var(--border-default)', color: 'var(--text-muted)' }}
              >
                <span>MilestoneEscrowVault.sol</span>
                <a
                  href={explorerAddressUrl(VAULT_CONFIG.contractAddress)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 underline"
                  style={{ color: 'var(--text-secondary)' }}
                >
                  Verify contract
                  <ExternalLink className="h-3 w-3" strokeWidth={1.5} />
                </a>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Pull-Payment & Transparency Band */}
      <section className="border-t py-14" style={{ borderColor: 'var(--border-default)' }}>
        <div className="flex flex-col gap-6 sm:flex-row sm:items-center sm:justify-between">
          <div className="max-w-xl">
            <div className="flex items-center gap-2" style={{ color: 'var(--text-primary)' }}>
              <Wallet className="h-4 w-4" style={{ color: 'var(--accent)' }} strokeWidth={1.5} />
              <h2 className="text-xl font-medium tracking-tight">
                Ready to inspect or start an escrow?
              </h2>
            </div>
            <p className="mt-2 text-sm leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
              Connect a browser wallet only when you are ready to sign. Everything on the vault dashboard is publicly readable first.
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <Link
              to="/dashboard"
              className="btn-secondary rounded-lg px-4 py-2.5 text-sm font-medium"
            >
              Open Dashboard
            </Link>
            <Link
              to="/create"
              className="btn-primary rounded-lg px-4 py-2.5 text-sm font-medium"
            >
              Create Escrow
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
