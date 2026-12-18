import { describe, expect, it } from 'vitest';
import { buildEscrowShareUrl, buildInviteMessage } from '../lib/invite';

describe('invite helpers', () => {
  it('builds a hash-routed shareable URL compatible with static hosts', () => {
    expect(
      buildEscrowShareUrl(0n, 'https://example.github.io', '/vault/'),
    ).toBe('https://example.github.io/vault/#/escrow/0');
    expect(buildEscrowShareUrl(12n, 'https://app.example.com', '/')).toBe(
      'https://app.example.com/#/escrow/12',
    );
  });

  it('generates role-specific plain-English invite messages', () => {
    const providerMsg = buildInviteMessage({
      escrowId: 5n,
      role: 'provider',
      totalFormatted: '0.25',
      symbol: 'ETH',
      escrowTitle: 'Mobile UI Audit',
      url: 'https://app.example.com/#/escrow/5',
    });
    expect(providerMsg).toContain('Escrow #5');
    expect(providerMsg).toContain('Mobile UI Audit');
    expect(providerMsg).toContain('0.25 ETH');
    expect(providerMsg).toMatch(/Accept Escrow/i);
    expect(providerMsg).toContain('https://app.example.com/#/escrow/5');

    const arbiterMsg = buildInviteMessage({
      escrowId: 5n,
      role: 'arbiter',
      totalFormatted: '0.25',
      symbol: 'ETH',
      url: 'https://app.example.com/#/escrow/5',
    });
    expect(arbiterMsg).toMatch(/arbiter/i);
    expect(arbiterMsg).toContain('Base Sepolia');
  });
});
