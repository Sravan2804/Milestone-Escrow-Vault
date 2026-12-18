import { describe, expect, it } from 'vitest';
import { decodeVaultError, KNOWN_CONTRACT_ERRORS } from '../contracts/errors';
import { milestoneEscrowVaultAbi } from '../contracts/milestoneEscrowVaultAbi';

describe('decodeVaultError', () => {
  it('covers every single error defined in the compiled ABI (27 total)', () => {
    const abiErrors = milestoneEscrowVaultAbi
      .filter((entry) => entry.type === 'error')
      .map((entry) => entry.name);

    expect(abiErrors.length).toBe(27);
    for (const name of abiErrors) {
      expect(KNOWN_CONTRACT_ERRORS[name]).toBeDefined();
      expect(KNOWN_CONTRACT_ERRORS[name].message.length).toBeGreaterThan(10);
    }
  });

  it('decodes user wallet rejection calmly without scary error copy', () => {
    const decoded = decodeVaultError({
      name: 'UserRejectedRequestError',
      message: 'User rejected the request.',
      code: 4001,
    });
    expect(decoded.isUserRejected).toBe(true);
    expect(decoded.title).toMatch(/cancelled/i);
  });

  it('decodes custom contract errors from nested viem error objects', () => {
    const decoded = decodeVaultError({
      cause: {
        data: { errorName: 'FeeOnTransferNotSupported' },
      },
      shortMessage: 'Execution reverted.',
    });
    expect(decoded.isUserRejected).toBe(false);
    expect(decoded.message).toMatch(/vault balance did not increase/i);
  });

  it('handles unknown errors gracefully', () => {
    const decoded = decodeVaultError(new Error('network blip'));
    expect(decoded.isUserRejected).toBe(false);
    expect(decoded.message).toContain('network blip');
  });
});
