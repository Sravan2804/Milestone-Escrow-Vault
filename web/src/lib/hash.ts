import { keccak256, toBytes, type Hex } from 'viem';
import { ZERO_BYTES32 } from '../contracts/config';

export { ZERO_BYTES32 };

export type HashResult =
  | { ok: true; hash: Hex }
  | { ok: false; error: string };

export function hashDeliverableText(input: string): HashResult {
  const trimmed = input.trim();
  if (!trimmed) {
    return { ok: false, error: 'Enter a deliverable link, CID, or description.' };
  }
  return { ok: true, hash: keccak256(toBytes(trimmed)) };
}

export function validateRawBytes32(input: string): HashResult {
  const trimmed = input.trim();
  if (!/^0x[0-9a-fA-F]{64}$/.test(trimmed)) {
    return {
      ok: false,
      error: 'Enter a valid 32-byte hex hash (0x followed by 64 hex characters).',
    };
  }
  if (trimmed.toLowerCase() === ZERO_BYTES32) {
    return {
      ok: false,
      error: 'Hash cannot be all zeros (the contract rejects an empty deliverable hash).',
    };
  }
  return { ok: true, hash: trimmed as Hex };
}
