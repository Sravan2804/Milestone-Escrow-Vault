import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  ArrowDownToLine,
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Inbox,
  Plus,
  RefreshCw,
  Search,
  Wallet,
} from 'lucide-react';
import { useAccount } from 'wagmi';
import { useAppShell } from '../components/layout/AppShell';
import { EmptyState } from '../components/shared/EmptyState';
import { Skeleton } from '../components/shared/Skeleton';
import { EscrowStatusBadge } from '../components/shared/StatusBadge';
import { TokenAmount } from '../components/shared/TokenAmount';
import {
  ESCROW_STATUS_LABELS,
  EscrowStatus,
  type EscrowStatusValue,
  type UserRole,
} from '../contracts/types';
import { NATIVE_ETH_META, useVaultOverview } from '../hooks/useVaultOverview';
import { getUserRole } from '../lib/actionMatrix';
import { formatTokenAmount } from '../lib/format';
import { loadEscrowLabel } from '../lib/localLabels';

const PAGE_SIZE = 15;

const ROLE_LABELS: Record<UserRole, string> = {
  client: 'Client',
  provider: 'Provider',
  arbiter: 'Arbiter',
  spectator: 'Spectator',
};

export function DashboardPage() {
  const navigate = useNavigate();
  const { address } = useAccount();
  const { openConnect, openWithdraw, nonZeroClaimable, hasAnyClaimable } = useAppShell();
  const { data: overview, isLoading, isError, refetch, isFetching } = useVaultOverview();

  const [tab, setTab] = useState<'all' | 'mine'>('all');
  const [statusFilter, setStatusFilter] = useState<EscrowStatusValue | 'all'>('all');
  const [roleFilter, setRoleFilter] = useState<'all' | 'client' | 'provider' | 'arbiter'>('all');
  const [jumpInput, setJumpInput] = useState('');
  const [jumpError, setJumpError] = useState<string | null>(null);
  const [page, setPage] = useState(0);

  const enrichedEscrows = useMemo(() => {
    const list = overview?.escrows ?? [];
    return list.map((escrow) => ({
      escrow,
      role: getUserRole(escrow, address),
      tokenMeta:
        overview?.tokenMetaByAddress[escrow.token.toLowerCase()] ?? NATIVE_ETH_META,
      localTitle: loadEscrowLabel(escrow.id)?.title,
    }));
  }, [overview, address]);

  const filteredEscrows = useMemo(() => {
    return enrichedEscrows.filter((item) => {
      if (tab === 'mine') {
        if (!address || item.role === 'spectator') return false;
        if (roleFilter !== 'all' && item.role !== roleFilter) return false;
      }
      if (statusFilter !== 'all' && item.escrow.status !== statusFilter) return false;
      return true;
    });
  }, [enrichedEscrows, tab, address, roleFilter, statusFilter]);

  const pageCount = Math.max(1, Math.ceil(filteredEscrows.length / PAGE_SIZE));
  const safePage = Math.min(page, pageCount - 1);
  const visibleEscrows = filteredEscrows.slice(
    safePage * PAGE_SIZE,
    safePage * PAGE_SIZE + PAGE_SIZE,
  );

  const handleJump = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = jumpInput.trim().replace(/^#/, '');
    if (!/^\d+$/.test(cleaned)) {
      setJumpError('Enter a valid escrow number (e.g. 0).');
      return;
    }
    setJumpError(null);
    navigate(`/escrow/${cleaned}`);
  };

  const totals = overview?.totalsByToken ?? [];

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 sm:py-10">
      {/* Header Row */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1
            className="text-2xl font-medium sm:text-3xl"
            style={{ color: 'var(--text-primary)', letterSpacing: '-0.02em' }}
          >
            Vault Dashboard
          </h1>
          <p className="mt-1 text-sm" style={{ color: 'var(--text-secondary)' }}>
            Live on-chain escrows on Base Sepolia. Readable by anyone without connecting a wallet.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <form onSubmit={handleJump} className="flex flex-col">
            <div className="flex items-center gap-1.5">
              <div className="relative">
                <Search
                  className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2"
                  style={{ color: 'var(--text-muted)' }}
                />
                <input
                  id="dashboard-escrow-jump"
                  name="escrowId"
                  type="text"
                  inputMode="numeric"
                  value={jumpInput}
                  onChange={(e) => {
                    setJumpInput(e.target.value);
                    if (jumpError) setJumpError(null);
                  }}
                  placeholder="Escrow #ID"
                  aria-label="Jump to Escrow ID"
                  className="field-input h-9 w-36 pl-9 font-mono text-xs"
                />
              </div>
              <button
                type="submit"
                className="btn-secondary h-9 rounded-lg px-3 text-xs font-medium"
              >
                Open
              </button>
            </div>
            {jumpError ? (
              <span className="mt-1 text-[11px]" style={{ color: 'var(--status-disputed-fg)' }}>
                {jumpError}
              </span>
            ) : null}
          </form>

          <button
            type="button"
            onClick={() => void refetch()}
            aria-label="Refresh on-chain data"
            className="btn-secondary inline-flex h-9 w-9 items-center justify-center rounded-lg"
            title="Refresh from Base Sepolia"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${isFetching ? 'animate-spin' : ''}`} />
          </button>

          <Link
            to="/create"
            className="btn-primary inline-flex h-9 items-center gap-1.5 rounded-lg px-4 text-sm font-semibold"
          >
            <Plus className="h-4 w-4" />
            New Escrow
          </Link>
        </div>
      </div>

      {/* Pull-Payment Banner */}
      {hasAnyClaimable ? (
        <div
          className="mt-6 flex flex-col gap-3 rounded-xl border p-4 sm:flex-row sm:items-center sm:justify-between"
          style={{
            backgroundColor: 'var(--status-settled-bg)',
            borderColor: 'color-mix(in srgb, var(--status-settled-dot) 35%, transparent)',
          }}
        >
          <div className="flex items-start gap-2.5 text-sm" style={{ color: 'var(--status-settled-fg)' }}>
            <ArrowDownToLine className="mt-0.5 h-4 w-4 shrink-0" />
            <div>
              <p className="font-semibold">
                You have{' '}
                {nonZeroClaimable
                  .map(
                    (i) =>
                      `${formatTokenAmount(i.amount, i.token.decimals, 6)} ${i.token.symbol}`,
                  )
                  .join(' and ')}{' '}
                ready to withdraw.
              </p>
              <p className="text-xs opacity-90">
                Payouts and refunds wait in your vault balance (pull-over-push) until you claim them.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={openWithdraw}
            className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-lg px-4 py-2 text-xs font-semibold text-white transition-opacity hover:opacity-90"
            style={{ backgroundColor: 'var(--status-settled-dot)' }}
          >
            Withdraw Now
          </button>
        </div>
      ) : null}

      {/* RPC Error Banner */}
      {isError ? (
        <div
          className="mt-6 flex flex-col gap-3 rounded-xl border p-4 sm:flex-row sm:items-center sm:justify-between"
          style={{
            backgroundColor: 'var(--status-disputed-bg)',
            borderColor: 'color-mix(in srgb, var(--status-disputed-dot) 35%, transparent)',
            color: 'var(--status-disputed-fg)',
          }}
        >
          <div className="flex items-center gap-2 text-sm font-medium">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>Could not load vault data from Base Sepolia RPC right now.</span>
          </div>
          <button
            type="button"
            onClick={() => void refetch()}
            className="btn-secondary rounded-lg px-3.5 py-1.5 text-xs font-semibold"
          >
            Retry
          </button>
        </div>
      ) : null}

      {/* Compact Vault Summary Strip */}
      <section
        className="surface-card mt-6 grid divide-y rounded-xl md:grid-cols-3 md:divide-x md:divide-y-0"
        style={{ borderColor: 'var(--border-default)' }}
        aria-label="Vault totals"
      >
        <div className="px-5 py-4" style={{ borderColor: 'var(--border-default)' }}>
          <p className="text-xs font-medium" style={{ color: 'var(--text-muted)' }}>
            Total Escrows
          </p>
          {isLoading ? (
            <Skeleton className="mt-2 h-7 w-16" />
          ) : (
            <p
              className="mt-1 font-mono text-2xl font-medium tabular-nums"
              style={{ color: 'var(--text-primary)' }}
            >
              {overview ? overview.totalEscrows.toString() : '—'}
            </p>
          )}
        </div>

        <div className="px-5 py-4" style={{ borderColor: 'var(--border-default)' }}>
          <p className="text-xs font-medium" style={{ color: 'var(--text-muted)' }}>
            Total Locked (Active Escrows)
          </p>
          {isLoading ? (
            <Skeleton className="mt-2 h-7 w-32" />
          ) : totals.length === 0 ? (
            <p className="mt-1 font-mono text-2xl font-medium tabular-nums" style={{ color: 'var(--text-primary)' }}>
              —
            </p>
          ) : (
            <div className="mt-1 space-y-1">
              {totals
                .filter((t) => t.token.isNative || t.totalLocked > 0n)
                .map((t) => (
                  <TokenAmount
                    key={t.token.address}
                    amount={t.totalLocked}
                    decimals={t.token.decimals}
                    symbol={t.token.symbol}
                    maxFrac={4}
                    className={
                      t.token.isNative
                        ? 'block text-2xl font-medium'
                        : 'block text-sm font-medium'
                    }
                  />
                ))}
            </div>
          )}
        </div>

        <div className="px-5 py-4" style={{ borderColor: 'var(--border-default)' }}>
          <p className="text-xs font-medium" style={{ color: 'var(--text-muted)' }}>
            Total Ready to Withdraw (All Users)
          </p>
          {isLoading ? (
            <Skeleton className="mt-2 h-7 w-32" />
          ) : totals.length === 0 ? (
            <p className="mt-1 font-mono text-2xl font-medium tabular-nums" style={{ color: 'var(--text-primary)' }}>
              —
            </p>
          ) : (
            <div className="mt-1 space-y-1">
              {totals
                .filter((t) => t.token.isNative || t.totalClaimable > 0n)
                .map((t) => (
                  <TokenAmount
                    key={t.token.address}
                    amount={t.totalClaimable}
                    decimals={t.token.decimals}
                    symbol={t.token.symbol}
                    maxFrac={4}
                    className={
                      t.token.isNative
                        ? 'block text-2xl font-medium'
                        : 'block text-sm font-medium'
                    }
                  />
                ))}
            </div>
          )}
        </div>
      </section>

      {/* Tabs & Filters */}
      <section className="mt-8">
        <div
          className="flex flex-col gap-3 border-b pb-3 sm:flex-row sm:items-center sm:justify-between"
          style={{ borderColor: 'var(--border-default)' }}
        >
          <div className="inline-flex rounded-lg border p-0.5" style={{ borderColor: 'var(--border-default)', backgroundColor: 'var(--bg-subtle)' }}>
            <button
              type="button"
              onClick={() => {
                setTab('all');
                setPage(0);
              }}
              className="rounded-md px-3.5 py-1.5 text-xs font-semibold transition-colors"
              style={{
                backgroundColor: tab === 'all' ? 'var(--bg-surface)' : 'transparent',
                color: tab === 'all' ? 'var(--text-primary)' : 'var(--text-secondary)',
                boxShadow: tab === 'all' ? 'var(--shadow-sm)' : 'none',
              }}
            >
              All Escrows
            </button>
            <button
              type="button"
              onClick={() => {
                setTab('mine');
                setPage(0);
              }}
              className="rounded-md px-3.5 py-1.5 text-xs font-semibold transition-colors"
              style={{
                backgroundColor: tab === 'mine' ? 'var(--bg-surface)' : 'transparent',
                color: tab === 'mine' ? 'var(--text-primary)' : 'var(--text-secondary)',
                boxShadow: tab === 'mine' ? 'var(--shadow-sm)' : 'none',
              }}
            >
              My Escrows
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {(['all', EscrowStatus.Created, EscrowStatus.Accepted, EscrowStatus.Funded, EscrowStatus.Completed, EscrowStatus.Cancelled] as const).map(
              (st) => {
                const active = statusFilter === st;
                return (
                  <button
                    key={String(st)}
                    type="button"
                    onClick={() => {
                      setStatusFilter(st);
                      setPage(0);
                    }}
                    className="rounded px-2.5 py-1 text-xs font-medium transition-colors"
                    style={{
                      backgroundColor: active ? 'var(--accent-soft)' : 'transparent',
                      color: active ? 'var(--accent)' : 'var(--text-secondary)',
                    }}
                  >
                    {st === 'all' ? 'All statuses' : ESCROW_STATUS_LABELS[st]}
                  </button>
                );
              },
            )}
          </div>
        </div>

        {tab === 'mine' && address ? (
          <div className="mt-3 flex flex-wrap items-center gap-1.5 text-xs">
            <span style={{ color: 'var(--text-muted)' }}>Role:</span>
            {(['all', 'client', 'provider', 'arbiter'] as const).map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => {
                  setRoleFilter(r);
                  setPage(0);
                }}
                className="rounded-md border px-2 py-0.5 font-medium capitalize transition-colors"
                style={{
                  borderColor: roleFilter === r ? 'var(--accent)' : 'var(--border-default)',
                  backgroundColor: roleFilter === r ? 'var(--accent-soft)' : 'var(--bg-surface)',
                  color: roleFilter === r ? 'var(--accent)' : 'var(--text-secondary)',
                }}
              >
                {r}
              </button>
            ))}
          </div>
        ) : null}

        {/* Content */}
        <div className="mt-4">
          {tab === 'mine' && !address ? (
            <EmptyState
              icon={<Wallet className="h-5 w-5" />}
              title="Connect your wallet to see your escrows"
              description="We filter escrows where your wallet is listed as Client, Provider, or Arbiter."
              action={
                <button
                  type="button"
                  onClick={openConnect}
                  className="btn-primary rounded-lg px-4 py-2 text-sm font-semibold"
                >
                  Connect Wallet
                </button>
              }
            />
          ) : isLoading ? (
            <div className="surface-card space-y-3 rounded-xl p-5">
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-full" />
            </div>
          ) : visibleEscrows.length === 0 ? (
            <EmptyState
              icon={<Inbox className="h-5 w-5" />}
              title={
                tab === 'mine'
                  ? 'No escrows match your wallet yet'
                  : 'No escrows match this filter'
              }
              description={
                tab === 'mine'
                  ? 'Create a new escrow as a Client, or ask a Client to share their invite link so you can accept as Provider.'
                  : 'Try clearing the status filter or create a new milestone escrow on Base Sepolia.'
              }
              action={
                <>
                  {statusFilter !== 'all' || roleFilter !== 'all' ? (
                    <button
                      type="button"
                      onClick={() => {
                        setStatusFilter('all');
                        setRoleFilter('all');
                      }}
                      className="btn-secondary rounded-lg px-4 py-2 text-sm font-medium"
                    >
                      Clear filters
                    </button>
                  ) : null}
                  <Link
                    to="/create"
                    className="btn-primary rounded-lg px-4 py-2 text-sm font-semibold"
                  >
                    Create Escrow
                  </Link>
                </>
              }
            />
          ) : (
            <>
              {/* Desktop Table */}
              <div className="surface-card hidden overflow-x-auto rounded-xl md:block">
                <table className="w-full border-collapse text-left text-sm">
                  <thead>
                    <tr
                      className="border-b text-xs font-medium"
                      style={{
                        borderColor: 'var(--border-default)',
                        color: 'var(--text-secondary)',
                      }}
                    >
                      <th className="px-5 py-3">Escrow</th>
                      <th className="px-4 py-3">Your Role</th>
                      <th className="px-4 py-3">Asset &amp; Total</th>
                      <th className="px-4 py-3">Progress</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-5 py-3 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y" style={{ borderColor: 'var(--border-default)' }}>
                    {visibleEscrows.map(({ escrow, role, tokenMeta, localTitle }) => {
                      const pct =
                        escrow.milestoneCount > 0
                          ? Math.round((escrow.settledCount / escrow.milestoneCount) * 100)
                          : 0;
                      return (
                        <tr
                          key={escrow.id.toString()}
                          className="transition-colors hover:bg-[var(--bg-subtle)]"
                          style={{ borderColor: 'var(--border-default)' }}
                        >
                          <td className="px-5 py-3.5">
                            <div className="font-mono text-sm font-semibold tabular-nums" style={{ color: 'var(--text-primary)' }}>
                              #{escrow.id.toString()}
                            </div>
                            {localTitle ? (
                              <div className="max-w-[200px] truncate text-xs" style={{ color: 'var(--text-secondary)' }} title={`${localTitle} (saved locally)`}>
                                {localTitle}
                              </div>
                            ) : null}
                          </td>
                          <td className="px-4 py-3.5">
                            <span
                              className="rounded px-2 py-0.5 text-xs font-medium"
                              style={{
                                backgroundColor:
                                  role === 'spectator' ? 'var(--bg-subtle)' : 'var(--accent-soft)',
                                color: role === 'spectator' ? 'var(--text-secondary)' : 'var(--accent)',
                              }}
                            >
                              {ROLE_LABELS[role]}
                            </span>
                          </td>
                          <td className="px-4 py-3.5">
                            <TokenAmount
                              amount={escrow.totalAmount}
                              decimals={tokenMeta.decimals}
                              symbol={tokenMeta.symbol}
                              maxFrac={4}
                              className="text-sm font-medium"
                            />
                          </td>
                          <td className="px-4 py-3.5">
                            <div className="flex items-center gap-2.5">
                              <div
                                className="h-1.5 w-20 overflow-hidden rounded-full"
                                style={{ backgroundColor: 'var(--bg-subtle)' }}
                              >
                                <div
                                  className="h-full rounded-full transition-[width] duration-300 ease-[var(--ease-ledger)]"
                                  style={{
                                    width: `${pct}%`,
                                    backgroundColor: 'var(--status-settled-dot)',
                                  }}
                                />
                              </div>
                              <span className="font-mono text-xs tabular-nums" style={{ color: 'var(--text-secondary)' }}>
                                {escrow.settledCount}/{escrow.milestoneCount}
                              </span>
                            </div>
                          </td>
                          <td className="px-4 py-3.5">
                            <EscrowStatusBadge status={escrow.status} />
                          </td>
                          <td className="px-5 py-3.5 text-right">
                            <Link
                              to={`/escrow/${escrow.id.toString()}`}
                              className="inline-flex items-center gap-1 text-xs font-semibold underline"
                              style={{ color: 'var(--accent)' }}
                            >
                              View
                              <ArrowRight className="h-3.5 w-3.5" />
                            </Link>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Mobile Card List */}
              <div className="space-y-3 md:hidden">
                {visibleEscrows.map(({ escrow, role, tokenMeta, localTitle }) => (
                  <Link
                    key={escrow.id.toString()}
                    to={`/escrow/${escrow.id.toString()}`}
                    className="surface-card block rounded-xl p-4 transition-colors hover:border-[var(--border-strong)]"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <span className="font-mono text-sm font-semibold tabular-nums" style={{ color: 'var(--text-primary)' }}>
                          Escrow #{escrow.id.toString()}
                        </span>
                        {localTitle ? (
                          <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>
                            {localTitle}
                          </p>
                        ) : null}
                      </div>
                      <EscrowStatusBadge status={escrow.status} />
                    </div>
                    <div className="mt-3 flex items-center justify-between text-xs">
                      <TokenAmount
                        amount={escrow.totalAmount}
                        decimals={tokenMeta.decimals}
                        symbol={tokenMeta.symbol}
                        maxFrac={4}
                        className="text-sm font-semibold"
                      />
                      <span className="font-mono tabular-nums" style={{ color: 'var(--text-secondary)' }}>
                        {escrow.settledCount}/{escrow.milestoneCount} settled · {ROLE_LABELS[role]}
                      </span>
                    </div>
                  </Link>
                ))}
              </div>

              {/* Pagination */}
              {pageCount > 1 ? (
                <div className="mt-4 flex items-center justify-between text-xs" style={{ color: 'var(--text-secondary)' }}>
                  <span>
                    Showing {safePage * PAGE_SIZE + 1}–
                    {Math.min((safePage + 1) * PAGE_SIZE, filteredEscrows.length)} of{' '}
                    {filteredEscrows.length}
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={safePage === 0}
                      onClick={() => setPage((p) => Math.max(0, p - 1))}
                      className="btn-secondary inline-flex items-center gap-1 rounded-md px-2.5 py-1.5 font-medium"
                    >
                      <ChevronLeft className="h-3.5 w-3.5" /> Prev
                    </button>
                    <button
                      type="button"
                      disabled={safePage >= pageCount - 1}
                      onClick={() => setPage((p) => Math.min(pageCount - 1, p + 1))}
                      className="btn-secondary inline-flex items-center gap-1 rounded-md px-2.5 py-1.5 font-medium"
                    >
                      Next <ChevronRight className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ) : null}
            </>
          )}
        </div>
      </section>
    </div>
  );
}
