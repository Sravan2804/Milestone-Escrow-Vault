import { describe, expect, it } from 'vitest';
import {
  explorerAddressUrl,
  explorerTxUrl,
  formatCountdown,
  formatDuration,
  formatTokenAmount,
  isSafeHttpUrl,
  parseTokenAmount,
  truncateAddress,
} from '../lib/format';

describe('format helpers', () => {
  it('truncates Ethereum addresses consistently', () => {
    expect(truncateAddress('0x401eff4ccaa06618c159004fb12daad9e4aed1c5')).toBe(
      '0x401e...d1c5',
    );
  });

  it('formats bigint token amounts for 6 and 18 decimals without float loss', () => {
    expect(formatTokenAmount(1_500_000n, 6, 4)).toBe('1.5');
    expect(formatTokenAmount(1_000_001n, 6, 6)).toBe('1.000001');
    expect(formatTokenAmount(1000000000000000001n, 18, 6)).toBe('1.000000');
    expect(formatTokenAmount(250000000000000000n, 18, 4)).toBe('0.25');
    expect(formatTokenAmount(0n, 18, 4)).toBe('0');
  });

  it('formats tiny non-zero balances clearly instead of rounding to zero silently', () => {
    expect(formatTokenAmount(1n, 18, 6)).toBe('< 0.000001');
  });

  it('parses valid token amounts using bigint math', () => {
    expect(parseTokenAmount('1.25', 18)).toEqual({
      ok: true,
      value: 1_250_000_000_000_000_000n,
    });
    expect(parseTokenAmount('10.123456', 6)).toEqual({
      ok: true,
      value: 10_123_456n,
    });
  });

  it('rejects extra decimals, zero, negative, and malformed token amounts', () => {
    expect(parseTokenAmount('1.1234567', 6).ok).toBe(false);
    expect(parseTokenAmount('0', 18).ok).toBe(false);
    expect(parseTokenAmount('-5', 18).ok).toBe(false);
    expect(parseTokenAmount('abc', 18).ok).toBe(false);
    expect(parseTokenAmount('1..2', 18).ok).toBe(false);
    expect(parseTokenAmount('', 18).ok).toBe(false);
  });

  it('formats durations and live countdowns accurately', () => {
    expect(formatDuration(86400n)).toBe('1 day');
    expect(formatDuration(259200n)).toBe('3 days');
    expect(formatDuration(90000n)).toBe('1d 1h');
    expect(formatDuration(3600n)).toBe('1 hour');
    expect(formatCountdown(90061n)).toBe('1d 01h 01m 01s');
    expect(formatCountdown(3661n)).toBe('01:01:01');
    expect(formatCountdown(0n)).toBe('00:00:00');
    expect(formatCountdown(-15n)).toBe('00:00:00');
  });

  it('builds Base Sepolia Blockscout links', () => {
    expect(explorerAddressUrl('0x401eff4ccaa06618c159004fb12daad9e4aed1c5')).toBe(
      'https://base-sepolia.blockscout.com/address/0x401eff4ccaa06618c159004fb12daad9e4aed1c5',
    );
    expect(explorerTxUrl('0xabc')).toBe(
      'https://base-sepolia.blockscout.com/tx/0xabc',
    );
  });

  it('allows only safe http/https URLs and rejects javascript/data schemes', () => {
    expect(isSafeHttpUrl('https://github.com/org/repo/pull/42')).toBe(true);
    expect(isSafeHttpUrl('http://example.com/file')).toBe(true);
    expect(isSafeHttpUrl('javascript:alert(1)')).toBe(false);
    expect(isSafeHttpUrl('data:text/html,<script>alert(1)</script>')).toBe(false);
    expect(isSafeHttpUrl('ipfs://Qm12345')).toBe(false);
    expect(isSafeHttpUrl('not a url')).toBe(false);
  });
});
