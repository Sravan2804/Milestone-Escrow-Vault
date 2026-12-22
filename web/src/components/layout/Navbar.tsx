import { useEffect, useRef, useState } from 'react';
import { Link, NavLink } from 'react-router-dom';
import {
  ArrowDownToLine,
  ChevronDown,
  Copy,
  ExternalLink,
  LogOut,
  Menu,
  Moon,
  Sun,
  Wallet,
  X,
} from 'lucide-react';
import type { Address } from 'viem';
import { explorerAddressUrl, formatTokenAmount, truncateAddress } from '../../lib/format';
import type { ClaimableTokenItem } from '../../contracts/types';
import type { ThemeMode } from '../../lib/theme';

export interface NavbarProps {
  address?: Address;
  isWrongChain: boolean;
  onSwitchChain: () => void;
  onOpenConnect: () => void;
  onDisconnect: () => void;
  onOpenWithdraw: () => void;
  nonZeroClaimable: ClaimableTokenItem[];
  theme: ThemeMode;
  onToggleTheme: () => void;
}

const NAV_ITEMS = [
  { to: '/dashboard', label: 'Dashboard' },
  { to: '/create', label: 'Create' },
  { to: '/guide', label: 'Guide' },
];

export function Navbar({
  address,
  isWrongChain,
  onSwitchChain,
  onOpenConnect,
  onDisconnect,
  onOpenWithdraw,
  nonZeroClaimable,
  theme,
  onToggleTheme,
}: NavbarProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const accountRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!accountMenuOpen) return;
    const onDocClick = (e: MouseEvent) => {
      if (accountRef.current && !accountRef.current.contains(e.target as Node)) {
        setAccountMenuOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setAccountMenuOpen(false);
    };
    document.addEventListener('mousedown', onDocClick);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onDocClick);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [accountMenuOpen]);

  const claimableLabel =
    nonZeroClaimable.length === 1
      ? `${formatTokenAmount(nonZeroClaimable[0].amount, nonZeroClaimable[0].token.decimals, 4)} ${nonZeroClaimable[0].token.symbol}`
      : `${nonZeroClaimable.length} assets ready`;

  return (
    <header
      className="sticky top-0 z-40 border-b"
      style={{
        backgroundColor: 'color-mix(in srgb, var(--bg-surface) 96%, transparent)',
        borderColor: 'var(--border-default)',
      }}
    >
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-4 sm:px-6">
        <div className="flex min-w-0 items-center gap-3">
          <Link
            to="/"
            className="flex shrink-0 items-center gap-2.5 text-sm font-semibold tracking-tight"
            style={{ color: 'var(--text-primary)' }}
          >
            <span
              className="flex h-8 w-8 items-center justify-center rounded-lg border"
              style={{
                backgroundColor: 'var(--accent-soft)',
                borderColor: 'var(--accent-border)',
                color: 'var(--accent)',
              }}
              aria-hidden="true"
            >
              <svg viewBox="0 0 24 24" className="h-4.5 w-4.5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <rect x="4" y="10" width="16" height="10" rx="2" />
                <path d="M8 10V7a4 4 0 0 1 8 0v3" />
                <circle cx="12" cy="15" r="1.25" fill="currentColor" stroke="none" />
              </svg>
            </span>
            <span className="hidden sm:inline">Milestone Escrow Vault</span>
            <span className="sm:hidden">Escrow Vault</span>
          </Link>

          <button
            type="button"
            onClick={isWrongChain ? onSwitchChain : undefined}
            title={isWrongChain ? 'Click to switch to Base Sepolia' : 'Hardcoded to Base Sepolia testnet'}
            className={`${isWrongChain ? 'inline-flex' : 'hidden lg:inline-flex'} items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium`}
            style={{
              backgroundColor: isWrongChain ? 'var(--status-submitted-bg)' : 'var(--bg-subtle)',
              color: isWrongChain ? 'var(--status-submitted-fg)' : 'var(--text-secondary)',
              cursor: isWrongChain ? 'pointer' : 'default',
            }}
          >
            <span
              className="h-1.5 w-1.5 rounded-full"
              style={{
                backgroundColor: isWrongChain
                  ? 'var(--status-submitted-dot)'
                  : 'var(--status-settled-dot)',
              }}
            />
            {isWrongChain ? 'Switch to Base Sepolia' : 'Base Sepolia'}
          </button>
        </div>

        <nav aria-label="Primary navigation" className="hidden items-center gap-1 md:flex">
          {NAV_ITEMS.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              className="rounded-lg px-3 py-1.5 text-sm font-medium transition-colors"
              style={({ isActive }) => ({
                backgroundColor: isActive ? 'var(--bg-subtle)' : 'transparent',
                color: isActive ? 'var(--text-primary)' : 'var(--text-secondary)',
              })}
            >
              {item.label}
            </NavLink>
          ))}
        </nav>

        <div className="flex items-center gap-2">
          {nonZeroClaimable.length > 0 ? (
            <button
              type="button"
              onClick={onOpenWithdraw}
              className="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold tabular-nums transition-opacity hover:opacity-90"
              style={{
                backgroundColor: 'var(--status-settled-bg)',
                color: 'var(--status-settled-fg)',
              }}
            >
              <ArrowDownToLine className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Claim {claimableLabel}</span>
              <span className="sm:hidden">Claim</span>
            </button>
          ) : null}

          <button
            type="button"
            onClick={onToggleTheme}
            aria-label={theme === 'light' ? 'Switch to dark theme' : 'Switch to light theme'}
            className="flex h-9 w-9 items-center justify-center rounded-lg border transition-colors hover:bg-[var(--bg-subtle)]"
            style={{
              borderColor: 'var(--border-default)',
              color: 'var(--text-secondary)',
            }}
          >
            {theme === 'light' ? <Moon className="h-4 w-4" /> : <Sun className="h-4 w-4" />}
          </button>

          {address ? (
            <div ref={accountRef} className="relative">
              <button
                type="button"
                onClick={() => setAccountMenuOpen((v) => !v)}
                aria-expanded={accountMenuOpen}
                className="btn-secondary inline-flex h-9 items-center gap-1.5 rounded-lg px-3 font-mono text-xs font-medium tabular-nums"
              >
                <span
                  className="h-2 w-2 rounded-full"
                  style={{
                    backgroundColor: isWrongChain
                      ? 'var(--status-submitted-dot)'
                      : 'var(--status-settled-dot)',
                  }}
                />
                {truncateAddress(address, 5, 4)}
                <ChevronDown className="h-3.5 w-3.5" style={{ color: 'var(--text-muted)' }} />
              </button>

              {accountMenuOpen ? (
                <div
                  className="absolute right-0 mt-2 w-56 rounded-xl border p-1.5 text-sm"
                  style={{
                    backgroundColor: 'var(--bg-elevated)',
                    borderColor: 'var(--border-default)',
                    boxShadow: 'var(--shadow-md)',
                  }}
                >
                  <button
                    type="button"
                    onClick={() => {
                      void navigator.clipboard?.writeText(address);
                      setAccountMenuOpen(false);
                    }}
                    className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-xs font-medium transition-colors hover:bg-[var(--bg-subtle)]"
                    style={{ color: 'var(--text-primary)' }}
                  >
                    <Copy className="h-3.5 w-3.5" style={{ color: 'var(--text-muted)' }} />
                    Copy address
                  </button>
                  <a
                    href={explorerAddressUrl(address)}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => setAccountMenuOpen(false)}
                    className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-xs font-medium transition-colors hover:bg-[var(--bg-subtle)]"
                    style={{ color: 'var(--text-primary)' }}
                  >
                    <ExternalLink className="h-3.5 w-3.5" style={{ color: 'var(--text-muted)' }} />
                    View on Blockscout
                  </a>
                  <button
                    type="button"
                    onClick={() => {
                      setAccountMenuOpen(false);
                      onOpenWithdraw();
                    }}
                    className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-xs font-medium transition-colors hover:bg-[var(--bg-subtle)]"
                    style={{ color: 'var(--text-primary)' }}
                  >
                    <ArrowDownToLine className="h-3.5 w-3.5" style={{ color: 'var(--text-muted)' }} />
                    Withdraw balances
                  </button>
                  <div
                    className="my-1 border-t"
                    style={{ borderColor: 'var(--border-default)' }}
                  />
                  <button
                    type="button"
                    onClick={() => {
                      setAccountMenuOpen(false);
                      onDisconnect();
                    }}
                    className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-xs font-medium transition-colors hover:bg-[var(--status-disputed-bg)]"
                    style={{ color: 'var(--status-disputed-fg)' }}
                  >
                    <LogOut className="h-3.5 w-3.5" />
                    Disconnect
                  </button>
                </div>
              ) : null}
            </div>
          ) : (
            <button
              type="button"
              onClick={onOpenConnect}
              className="btn-primary inline-flex h-9 items-center gap-1.5 rounded-lg px-3.5 text-xs font-semibold sm:text-sm"
            >
              <Wallet className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Connect Wallet</span>
              <span className="sm:hidden">Connect</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setMenuOpen((v) => !v)}
            aria-label="Toggle navigation menu"
            aria-expanded={menuOpen}
            className="flex h-9 w-9 items-center justify-center rounded-lg border md:hidden"
            style={{
              borderColor: 'var(--border-default)',
              color: 'var(--text-secondary)',
            }}
          >
            {menuOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
          </button>
        </div>
      </div>

      {menuOpen ? (
        <nav
          aria-label="Mobile navigation"
          className="border-t px-4 py-3 md:hidden"
          style={{
            backgroundColor: 'var(--bg-surface)',
            borderColor: 'var(--border-default)',
          }}
        >
          <div className="flex flex-col gap-1">
            {NAV_ITEMS.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                onClick={() => setMenuOpen(false)}
                className="rounded-lg px-3 py-2 text-sm font-medium"
                style={({ isActive }) => ({
                  backgroundColor: isActive ? 'var(--bg-subtle)' : 'transparent',
                  color: isActive ? 'var(--text-primary)' : 'var(--text-secondary)',
                })}
              >
                {item.label}
              </NavLink>
            ))}
            {address ? (
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  onOpenWithdraw();
                }}
                className="flex items-center gap-2 rounded-lg px-3 py-2 text-left text-sm font-medium"
                style={{ color: 'var(--text-secondary)' }}
              >
                <ArrowDownToLine className="h-4 w-4" />
                Withdraw Balances
              </button>
            ) : null}
          </div>
        </nav>
      ) : null}
    </header>
  );
}
