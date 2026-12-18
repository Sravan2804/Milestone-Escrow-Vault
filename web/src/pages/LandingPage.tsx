import { Link } from 'react-router-dom';
import {
  ArrowRight,
  CheckCircle2,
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
      <section className="grid gap-10 py-14 lg:grid-cols-12 lg:items-center lg:py-20">
        <div className="lg:col-span-7">
          <h1
            className="text-balance text-3xl font-bold tracking-tight sm:text-5xl"
            style={{ color: 'var(--text-primary)', letterSpacing: '-0.03em', lineHeight: 1.08 }}
          >
            Milestone payments locked in code — neither side has to trust first.
          </h1>
          <p
            className="mt-5 max-w-[60ch] text-base leading-relaxed sm:text-lg"
            style={{ color: 'var(--text-secondary)' }}
          >
            A non-custodial escrow vault on Base Sepolia for native ETH and standard ERC-20 tokens.
            Clients only release funds for approved work, providers get paid automatically if a
            reviewer goes quiet, and a neutral arbiter breaks deadlocks with bounded timeouts.
          </p>

          <div className="mt-8 flex flex-wrap items-center gap-3">
            <Link
              to="/dashboard"
              className="btn-primary inline-flex items-center gap-2 rounded-lg px-5 py-2.5 text-sm font-semibold"
            >
              Explore Live Vault
              <ArrowRight className="h-4 w-4" />
            </Link>
            <Link
              to="/create"
              className="btn-secondary inline-flex items-center gap-2 rounded-lg px-5 py-2.5 text-sm font-semibold"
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

        {/* Live ledger snapshot (single clean surface, hairline rows) */}
        <div className="surface-card rounded-2xl p-6 lg:col-span-5">
          <div className="flex items-center justify-between gap-2 pb-4 border-b" style={{ borderColor: 'var(--border-default)' }}>
            <span className="text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>
              Live on Base Sepolia
            </span>
            <a
              href={explorerAddressUrl(VAULT_CONFIG.contractAddress)}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 font-mono text-xs underline"
              style={{ color: 'var(--accent)' }}
            >
              {truncateAddress(VAULT_CONFIG.contractAddress, 6, 4)}
              <ExternalLink className="h-3 w-3" />
            </a>
          </div>

          <dl className="divide-y text-sm" style={{ borderColor: 'var(--border-default)' }}>
            <div className="flex items-center justify-between py-3.5" style={{ borderColor: 'var(--border-default)' }}>
              <dt style={{ color: 'var(--text-secondary)' }}>Escrows created</dt>
              <dd className="font-mono font-semibold tabular-nums" style={{ color: 'var(--text-primary)' }}>
                {isLoading ? '…' : overview ? overview.totalEscrows.toString() : '—'}
              </dd>
            </div>
            <div className="flex items-center justify-between py-3.5" style={{ borderColor: 'var(--border-default)' }}>
              <dt style={{ color: 'var(--text-secondary)' }}>ETH currently locked</dt>
              <dd className="font-mono font-semibold tabular-nums" style={{ color: 'var(--text-primary)' }}>
                {isLoading
                  ? '…'
                  : ethTotals
                    ? `${formatTokenAmount(ethTotals.totalLocked, 18, 4)} ETH`
                    : '—'}
              </dd>
            </div>
            <div className="flex items-center justify-between py-3.5" style={{ borderColor: 'var(--border-default)' }}>
              <dt style={{ color: 'var(--text-secondary)' }}>ETH ready to withdraw</dt>
              <dd className="font-mono font-semibold tabular-nums" style={{ color: 'var(--text-primary)' }}>
                {isLoading
                  ? '…'
                  : ethTotals
                    ? `${formatTokenAmount(ethTotals.totalClaimable, 18, 4)} ETH`
                    : '—'}
              </dd>
            </div>
            <div className="flex items-center justify-between py-3.5" style={{ borderColor: 'var(--border-default)' }}>
              <dt style={{ color: 'var(--text-secondary)' }}>Custody</dt>
              <dd className="font-medium" style={{ color: 'var(--status-settled-fg)' }}>
                Smart contract only
              </dd>
            </div>
          </dl>

          <div
            className="mt-2 flex items-center justify-between border-t pt-4 text-xs"
            style={{ borderColor: 'var(--border-default)' }}
          >
            <span style={{ color: 'var(--text-secondary)' }}>
              Inspect a completed on-chain lifecycle:
            </span>
            <Link
              to="/escrow/0"
              className="inline-flex items-center gap-1 font-semibold underline"
              style={{ color: 'var(--accent)' }}
            >
              View Escrow #0
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </div>
      </section>

      {/* 4-Step Flow */}
      <section className="border-t py-14" style={{ borderColor: 'var(--border-default)' }}>
        <div className="max-w-2xl">
          <h2 className="text-2xl font-semibold tracking-tight" style={{ color: 'var(--text-primary)' }}>
            How an escrow moves from agreement to payout
          </h2>
          <p className="mt-2 text-sm leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
            No funds are locked until both sides agree on the milestones, amounts, deadlines, and neutral arbiter.
          </p>
        </div>

        <ol className="mt-8 divide-y border-y lg:grid lg:grid-cols-4 lg:divide-x lg:divide-y-0" style={{ borderColor: 'var(--border-default)' }}>
          {[
            {
              step: '1',
              title: 'Client proposes terms',
              actor: 'Client',
              body: 'Sets milestone amounts, delivery deadlines, review window, arbitration window, and three distinct wallets. Nothing is locked yet.',
            },
            {
              step: '2',
              title: 'Provider accepts',
              actor: 'Provider',
              body: 'Reviews every milestone amount and deadline, then explicitly signs Accept Escrow on-chain before funding is allowed.',
            },
            {
              step: '3',
              title: 'Client funds vault',
              actor: 'Client',
              body: 'Locks the exact ETH or standard ERC-20 total in the smart contract. Delivery countdowns start immediately at funding.',
            },
            {
              step: '4',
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
                  className="font-mono text-xs font-semibold tabular-nums"
                  style={{ color: 'var(--accent)' }}
                >
                  Step {item.step}
                </span>
                <span
                  className="rounded-full px-2 py-0.5 text-[11px] font-medium"
                  style={{
                    backgroundColor: 'var(--bg-subtle)',
                    color: 'var(--text-secondary)',
                  }}
                >
                  {item.actor}
                </span>
              </div>
              <h3 className="mt-3 text-base font-semibold" style={{ color: 'var(--text-primary)' }}>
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
          <h2 className="text-2xl font-semibold tracking-tight" style={{ color: 'var(--text-primary)' }}>
            Built-in protections for every role
          </h2>
          <p className="mt-2 text-sm leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
            Every timeout boundary is enforced by the smart contract so money can never get stranded if one party disappears.
          </p>
        </div>

        <div className="mt-8 grid gap-8 md:grid-cols-3">
          <div>
            <div className="flex items-center gap-2" style={{ color: 'var(--text-primary)' }}>
              <ShieldCheck className="h-4.5 w-4.5" style={{ color: 'var(--accent)' }} />
              <h3 className="text-base font-semibold">For Clients</h3>
            </div>
            <ul className="mt-3 space-y-2.5 text-sm leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
              <li className="flex gap-2">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" style={{ color: 'var(--status-settled-dot)' }} />
                <span>Cancel anytime before funding if plans change.</span>
              </li>
              <li className="flex gap-2">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" style={{ color: 'var(--status-settled-dot)' }} />
                <span>Refund any milestone automatically if the provider misses the delivery deadline.</span>
              </li>
              <li className="flex gap-2">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" style={{ color: 'var(--status-settled-dot)' }} />
                <span>Raise a dispute during the review window if delivered work is incomplete.</span>
              </li>
            </ul>
          </div>

          <div>
            <div className="flex items-center gap-2" style={{ color: 'var(--text-primary)' }}>
              <Clock className="h-4.5 w-4.5" style={{ color: 'var(--accent)' }} />
              <h3 className="text-base font-semibold">For Providers</h3>
            </div>
            <ul className="mt-3 space-y-2.5 text-sm leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
              <li className="flex gap-2">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" style={{ color: 'var(--status-settled-dot)' }} />
                <span>Funds are visibly locked on-chain before you start building.</span>
              </li>
              <li className="flex gap-2">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" style={{ color: 'var(--status-settled-dot)' }} />
                <span>Explicit consent prevents unilateral deadline or arbiter changes.</span>
              </li>
              <li className="flex gap-2">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" style={{ color: 'var(--status-settled-dot)' }} />
                <span>Claim payment automatically if the client ignores your submission past the review window.</span>
              </li>
            </ul>
          </div>

          <div>
            <div className="flex items-center gap-2" style={{ color: 'var(--text-primary)' }}>
              <Scale className="h-4.5 w-4.5" style={{ color: 'var(--accent)' }} />
              <h3 className="text-base font-semibold">For Arbiters</h3>
            </div>
            <ul className="mt-3 space-y-2.5 text-sm leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
              <li className="flex gap-2">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" style={{ color: 'var(--status-settled-dot)' }} />
                <span>Only step in if a dispute is raised—never touch normal happy-path escrows.</span>
              </li>
              <li className="flex gap-2">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" style={{ color: 'var(--status-settled-dot)' }} />
                <span>Split disputed milestones from 0% to 100% with exact zero-dust math.</span>
              </li>
              <li className="flex gap-2">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" style={{ color: 'var(--status-settled-dot)' }} />
                <span>If an arbiter is unreachable past the window, a deterministic fallback prevents lockup.</span>
              </li>
            </ul>
          </div>
        </div>
      </section>

      {/* Pull-Payment & Transparency Band */}
      <section className="border-t py-14" style={{ borderColor: 'var(--border-default)' }}>
        <div className="flex flex-col gap-6 sm:flex-row sm:items-center sm:justify-between">
          <div className="max-w-xl">
            <div className="flex items-center gap-2" style={{ color: 'var(--text-primary)' }}>
              <Wallet className="h-4.5 w-4.5" style={{ color: 'var(--status-settled-dot)' }} />
              <h2 className="text-xl font-semibold tracking-tight">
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
              className="btn-secondary rounded-lg px-4 py-2.5 text-sm font-semibold"
            >
              Open Dashboard
            </Link>
            <Link
              to="/create"
              className="btn-primary rounded-lg px-4 py-2.5 text-sm font-semibold"
            >
              Create Escrow
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
