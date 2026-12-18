import { formatUnits, parseUnits } from 'viem';
import { VAULT_CONFIG } from '../contracts/config';

export function truncateAddress(address: string, head = 6, tail = 4): string {
  if (!address || address.length <= head + tail + 3) return address;
  return `${address.slice(0, head)}...${address.slice(-tail)}`;
}

/**
 * Formats a bigint token amount without floating-point rounding bugs.
 * Keeps `maxFrac` decimal places when a value is truncated so tiny dust
 * remains visible (e.g. `1.000000` instead of silently showing `1`).
 */
export function formatTokenAmount(
  amount: bigint,
  decimals: number,
  maxFrac = 6,
): string {
  if (amount === 0n) return '0';
  const negative = amount < 0n;
  const abs = negative ? -amount : amount;
  const raw = formatUnits(abs, decimals);
  const [whole, frac = ''] = raw.split('.');

  if (!frac) {
    return `${negative ? '-' : ''}${whole}`;
  }

  const trimmedFull = frac.replace(/0+$/, '');
  if (!trimmedFull) {
    return `${negative ? '-' : ''}${whole}`;
  }

  if (decimals === 0 || maxFrac <= 0) {
    return `${negative ? '-' : ''}${whole}`;
  }

  if (trimmedFull.length <= maxFrac) {
    return `${negative ? '-' : ''}${whole}.${trimmedFull}`;
  }

  const sliced = frac.slice(0, maxFrac);
  if (whole === '0' && /^0+$/.test(sliced)) {
    const threshold = `0.${'0'.repeat(Math.max(0, maxFrac - 1))}1`;
    return `${negative ? '-' : ''}< ${threshold}`;
  }

  return `${negative ? '-' : ''}${whole}.${sliced}`;
}

export type ParseAmountResult =
  | { ok: true; value: bigint }
  | { ok: false; error: string };

export function parseTokenAmount(
  rawInput: string,
  decimals: number,
): ParseAmountResult {
  const cleaned = rawInput.trim().replaceAll(',', '');
  if (!cleaned) {
    return { ok: false, error: 'Enter an amount.' };
  }
  if (cleaned.startsWith('-')) {
    return { ok: false, error: 'Amount must be greater than zero.' };
  }
  if (!/^\d+(\.\d+)?$/.test(cleaned)) {
    return { ok: false, error: 'Enter a valid positive number.' };
  }

  const [, frac = ''] = cleaned.split('.');
  if (frac.length > decimals) {
    return {
      ok: false,
      error:
        decimals === 0
          ? 'This token only accepts whole numbers.'
          : `Maximum ${decimals} decimal places allowed.`,
    };
  }

  try {
    const value = parseUnits(cleaned, decimals);
    if (value <= 0n) {
      return { ok: false, error: 'Amount must be greater than zero.' };
    }
    return { ok: true, value };
  } catch {
    return { ok: false, error: 'Amount is invalid or too large.' };
  }
}

export function formatDuration(seconds: bigint): string {
  const total = seconds < 0n ? 0n : seconds;
  const days = total / 86400n;
  const hours = (total % 86400n) / 3600n;
  const minutes = (total % 3600n) / 60n;

  if (days > 0n && hours === 0n && minutes === 0n) {
    return days === 1n ? '1 day' : `${days.toString()} days`;
  }
  if (days > 0n) {
    return hours > 0n ? `${days.toString()}d ${hours.toString()}h` : `${days.toString()}d`;
  }
  if (hours > 0n && minutes === 0n) {
    return hours === 1n ? '1 hour' : `${hours.toString()} hours`;
  }
  if (hours > 0n) {
    return `${hours.toString()}h ${minutes.toString()}m`;
  }
  if (minutes > 0n) {
    return minutes === 1n ? '1 min' : `${minutes.toString()} mins`;
  }
  return `${total.toString()}s`;
}

export function formatCountdown(secondsRemaining: bigint): string {
  const clamped = secondsRemaining <= 0n ? 0n : secondsRemaining;
  const days = clamped / 86400n;
  const hours = (clamped % 86400n) / 3600n;
  const minutes = (clamped % 3600n) / 60n;
  const secs = clamped % 60n;

  const pad = (n: bigint) => n.toString().padStart(2, '0');
  if (days > 0n) {
    return `${days.toString()}d ${pad(hours)}h ${pad(minutes)}m ${pad(secs)}s`;
  }
  return `${pad(hours)}:${pad(minutes)}:${pad(secs)}`;
}

export function formatTimestamp(unixSeconds: bigint): string {
  if (unixSeconds <= 0n) return '—';
  const date = new Date(Number(unixSeconds) * 1000);
  if (Number.isNaN(date.getTime())) return '—';
  return new Intl.DateTimeFormat(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

export function explorerAddressUrl(address: string): string {
  return `${VAULT_CONFIG.blockExplorerUrl}/address/${address}`;
}

export function explorerTxUrl(txHash: string): string {
  return `${VAULT_CONFIG.blockExplorerUrl}/tx/${txHash}`;
}

export function isSafeHttpUrl(value: string): boolean {
  try {
    const parsed = new URL(value.trim());
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}
