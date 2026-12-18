import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  loadEscrowLabel,
  loadMilestoneLabel,
  saveEscrowLabel,
  saveMilestoneLabel,
} from '../lib/localLabels';

describe('localLabels safe localStorage adapter', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('saves and reads escrow and milestone labels', () => {
    saveEscrowLabel(0n, { title: 'Homepage Redesign', note: 'Phase 1' });
    saveMilestoneLabel(0n, 1, {
      title: 'Responsive Build',
      deliverableRef: 'https://github.com/org/repo/pull/9',
    });

    expect(loadEscrowLabel(0n)).toEqual({
      title: 'Homepage Redesign',
      note: 'Phase 1',
    });
    expect(loadMilestoneLabel(0n, 1)).toEqual({
      title: 'Responsive Build',
      deliverableRef: 'https://github.com/org/repo/pull/9',
    });
  });

  it('returns null safely when localStorage contains corrupt JSON', () => {
    window.localStorage.setItem('mev-local-labels-v1', '{not valid json');
    expect(loadEscrowLabel(0n)).toBeNull();
    expect(loadMilestoneLabel(0n, 0)).toBeNull();
  });

  it('returns null safely when localStorage contains JSON arrays instead of objects', () => {
    window.localStorage.setItem(
      'mev-local-labels-v1',
      JSON.stringify({ escrows: [], milestones: [] }),
    );
    saveEscrowLabel(0n, { title: 'Clean' });
    expect(loadEscrowLabel(0n)).toEqual({ title: 'Clean' });
  });

  it('does not throw when localStorage is blocked or throws QuotaExceededError', () => {
    const spy = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('QuotaExceededError');
    });
    expect(() => saveEscrowLabel(1n, { title: 'Test' })).not.toThrow();
    expect(spy).toHaveBeenCalled();
    spy.mockRestore();
  });
});
