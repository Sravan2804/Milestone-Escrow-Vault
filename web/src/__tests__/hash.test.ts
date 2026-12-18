import { keccak256, toBytes } from 'viem';
import { describe, expect, it } from 'vitest';
import { ZERO_BYTES32 } from '../contracts/config';
import { hashDeliverableText, validateRawBytes32 } from '../lib/hash';

describe('deliverable hash helpers', () => {
  it('computes exact viem keccak256 hash of trimmed text', () => {
    const url = 'https://github.com/acme/project/pull/12';
    const result = hashDeliverableText(`  ${url}  `);
    expect(result).toEqual({
      ok: true,
      hash: keccak256(toBytes(url)),
    });
  });

  it('rejects empty or whitespace-only deliverable input', () => {
    expect(hashDeliverableText('').ok).toBe(false);
    expect(hashDeliverableText('   \n\t  ').ok).toBe(false);
  });

  it('accepts valid non-zero raw bytes32 hex strings', () => {
    const valid =
      '0xaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa';
    expect(validateRawBytes32(` ${valid} `)).toEqual({
      ok: true,
      hash: valid,
    });
  });

  it('rejects zero bytes32 and malformed raw hex strings', () => {
    expect(validateRawBytes32(ZERO_BYTES32).ok).toBe(false);
    expect(validateRawBytes32('0x1234').ok).toBe(false);
    expect(
      validateRawBytes32(
        '0xgggggggggggggggggggggggggggggggggggggggggggggggggggggggggggggggg',
      ).ok,
    ).toBe(false);
  });
});
