export interface SessionStamp {
  sequence: number;
  at: string;
}

export interface SessionHistoryEntry<T> {
  label: string;
  stamp: SessionStamp;
  snapshot: T;
}

export interface CommittedSessionEntry<T> {
  history: SessionHistoryEntry<T>[];
  stamp: SessionStamp;
}

export function formatSessionTime(sequence: number): string {
  if (!Number.isInteger(sequence) || sequence < 1) {
    throw new RangeError('session sequence must be a positive integer');
  }
  return 'T+' + String(sequence).padStart(4, '0');
}

export function nextSessionStamp(previousSequence: number): SessionStamp {
  if (!Number.isInteger(previousSequence) || previousSequence < 0) {
    throw new RangeError('previous session sequence must be a non-negative integer');
  }
  const sequence = previousSequence + 1;
  return { sequence, at: formatSessionTime(sequence) };
}

export function commitSessionHistory<T>(
  history: SessionHistoryEntry<T>[],
  previousSequence: number,
  label: string,
  snapshot: T,
): CommittedSessionEntry<T> {
  if (!label.trim()) throw new Error('session history label is required');
  const stamp = nextSessionStamp(previousSequence);
  return {
    history: [...history, { label, stamp, snapshot }],
    stamp,
  };
}

export function popSessionHistory<T>(history: SessionHistoryEntry<T>[]): {
  history: SessionHistoryEntry<T>[];
  entry: SessionHistoryEntry<T> | null;
} {
  if (!history.length) return { history: [], entry: null };
  return { history: history.slice(0, -1), entry: history[history.length - 1] };
}
