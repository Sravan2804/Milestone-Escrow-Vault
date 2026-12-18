const STORAGE_KEY = 'mev-local-labels-v1';

export interface EscrowLocalLabel {
  title?: string;
  note?: string;
}

export interface MilestoneLocalLabel {
  title?: string;
  note?: string;
  deliverableRef?: string;
}

interface LabelStore {
  escrows: Record<string, EscrowLocalLabel>;
  milestones: Record<string, MilestoneLocalLabel>;
}

function emptyStore(): LabelStore {
  return { escrows: {}, milestones: {} };
}

function readStore(): LabelStore {
  if (typeof window === 'undefined') return emptyStore();
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return emptyStore();
    const parsed = JSON.parse(raw) as Partial<LabelStore>;
    return {
      escrows:
        parsed &&
        typeof parsed.escrows === 'object' &&
        parsed.escrows !== null &&
        !Array.isArray(parsed.escrows)
          ? parsed.escrows
          : {},
      milestones:
        parsed &&
        typeof parsed.milestones === 'object' &&
        parsed.milestones !== null &&
        !Array.isArray(parsed.milestones)
          ? parsed.milestones
          : {},
    };
  } catch {
    return emptyStore();
  }
}

function writeStore(store: LabelStore): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(store));
  } catch {
    // Ignore storage quota or private browsing restrictions.
  }
}

export function loadEscrowLabel(escrowId: bigint): EscrowLocalLabel | null {
  const store = readStore();
  const entry = store.escrows[escrowId.toString()];
  return entry ? { ...entry } : null;
}

export function saveEscrowLabel(escrowId: bigint, patch: EscrowLocalLabel): void {
  const store = readStore();
  const key = escrowId.toString();
  const merged: EscrowLocalLabel = {
    ...store.escrows[key],
    ...patch,
  };
  if (merged.title !== undefined) merged.title = merged.title.trim() || undefined;
  if (merged.note !== undefined) merged.note = merged.note.trim() || undefined;
  if (!merged.title && !merged.note) {
    delete store.escrows[key];
  } else {
    store.escrows[key] = merged;
  }
  writeStore(store);
}

function milestoneKey(escrowId: bigint, milestoneId: number): string {
  return `${escrowId.toString()}:${milestoneId}`;
}

export function loadMilestoneLabel(
  escrowId: bigint,
  milestoneId: number,
): MilestoneLocalLabel | null {
  const store = readStore();
  const entry = store.milestones[milestoneKey(escrowId, milestoneId)];
  return entry ? { ...entry } : null;
}

export function saveMilestoneLabel(
  escrowId: bigint,
  milestoneId: number,
  patch: MilestoneLocalLabel,
): void {
  const store = readStore();
  const key = milestoneKey(escrowId, milestoneId);
  const merged: MilestoneLocalLabel = {
    ...store.milestones[key],
    ...patch,
  };
  if (merged.title !== undefined) merged.title = merged.title.trim() || undefined;
  if (merged.note !== undefined) merged.note = merged.note.trim() || undefined;
  if (merged.deliverableRef !== undefined) {
    merged.deliverableRef = merged.deliverableRef.trim() || undefined;
  }
  if (!merged.title && !merged.note && !merged.deliverableRef) {
    delete store.milestones[key];
  } else {
    store.milestones[key] = merged;
  }
  writeStore(store);
}
