import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Clock,
  ExternalLink,
  Scale,
  ShieldCheck,
  Wallet,
} from 'lucide-react';
import { NATIVE_ETH_ADDRESS, VAULT_CONFIG } from '../contracts/config';
import { useVaultOverview } from '../hooks/useVaultOverview';
import { explorerAddressUrl, formatTokenAmount, truncateAddress } from '../lib/format';

export function LandingPage() {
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
                  className="rounded px-2 py-0.5 font-mono text-[11px]"
                  style={{
                    backgroundColor: 'var(--bg-subtle)',
                    color: 'var(--text-secondary)',
                  }}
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

      {/* Role Protections */}
      <section className="py-14">
        <div className="max-w-2xl">
          <h2 className="text-2xl font-medium tracking-tight" style={{ color: 'var(--text-primary)' }}>
            Built-in protections for every role
          </h2>
          <p className="mt-2 text-sm leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
            Every timeout boundary is enforced by the smart contract so money can never get stranded if one party disappears.
          </p>
        </div>

        <div className="mt-8 divide-y border-y" style={{ borderColor: 'var(--border-default)' }}>
          {[
            {
              icon: ShieldCheck,
              role: 'For Clients',
              rules: [
                'Cancel anytime before funding if plans change.',
                'Refund any milestone automatically if the provider misses the delivery deadline.',
                'Raise a dispute during the review window if delivered work is incomplete.',
              ],
            },
            {
              icon: Clock,
              role: 'For Providers',
              rules: [
                'Funds are visibly locked on-chain before you start building.',
                'Explicit consent prevents unilateral deadline or arbiter changes.',
                'Claim payment automatically if the client ignores your submission past the review window.',
              ],
            },
            {
              icon: Scale,
              role: 'For Arbiters',
              rules: [
                'Only step in if a dispute is raised—never touch normal happy-path escrows.',
                'Split disputed milestones from 0% to 100% with exact zero-dust math.',
                'If an arbiter is unreachable past the window, a deterministic fallback prevents lockup.',
              ],
            },
          ].map((col) => {
            const Icon = col.icon;
            return (
              <div
                key={col.role}
                className="grid gap-4 py-6 md:grid-cols-12 md:items-start"
                style={{ borderColor: 'var(--border-default)' }}
              >
                <div className="flex items-center gap-2 md:col-span-3" style={{ color: 'var(--text-primary)' }}>
                  <Icon className="h-4 w-4" style={{ color: 'var(--accent)' }} strokeWidth={1.5} />
                  <h3 className="text-base font-medium">{col.role}</h3>
                </div>
                <ol className="space-y-2.5 text-sm leading-relaxed md:col-span-9" style={{ color: 'var(--text-secondary)' }}>
                  {col.rules.map((rule, idx) => (
                    <li key={rule} className="flex gap-3">
                      <span
                        className="mt-0.5 shrink-0 font-mono text-xs tabular-nums"
                        style={{ color: 'var(--text-muted)' }}
                      >
                        0{idx + 1}
                      </span>
                      <span>{rule}</span>
                    </li>
                  ))}
                </ol>
              </div>
            );
          })}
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
