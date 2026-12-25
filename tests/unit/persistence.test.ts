import { describe, expect, it } from 'vitest';
import {
  PERSISTENCE_KEY,
  PERSISTENCE_SCHEMA_VERSION,
  clearSession,
  decodeSession,
  encodeSession,
  readSession,
  writeSession,
  type PersistedSession,
  type StorageLike,
} from '../../src/domain/persistence';
import { createApparatusState } from '../../src/domain/apparatus';

function makeSnapshot(): PersistedSession {
  return {
    schemaVersion: PERSISTENCE_SCHEMA_VERSION,
    contentVersion: 'test-v1',
    view: 'experiments',
    lab: {
      scenarioId: 'carbonate',
      vessels: { a: { liquid: 0 }, b: { liquid: 0 } },
      past: [],
      active: 'a',
      amount: 1,
      selection: 'water',
      report: 'observations',
      focused: null,
      choice: null,
      apparatus: createApparatusState(),
      apparatusSelection: null,
      apparatusLog: [],
      actionSequence: 0,
      undoStack: [],
      filter: 'all',
      module: 'all',
      book: 'all',
      chapter: 'all',
      equationSearch: '',
    },
    experiment: {
      experimentId: null,
      step: 0,
      focus: null,
      history: [],
      benchEntries: [],
      vessels: { a: { liquid: 0 }, b: { liquid: 0 } },
      side: 'a',
      reagent: 'water',
      amount: 1,
      liveFeedback: '',
      actionEvidence: {
        action: 'prepare',
        kind: 'setup',
        label: '准备',
        stepIndex: 0,
        text: '器材与样品就位状态已记录。器材与样品已就位。',
      },
      flags: {},
      book: 'all',
      chapter: 'all',
      search: '',
    },
  };
}

function makeStorage(initial: Record<string, string> = {}): StorageLike & { values: Record<string, string> } {
  const values = { ...initial };
  return {
    values,
    getItem: key => values[key] ?? null,
    setItem: (key, value) => { values[key] = value; },
    removeItem: key => { delete values[key]; },
  };
}

describe('versioned local session persistence', () => {
  it('round trips a snapshot and uses the stable storage key', () => {
    const storage = makeStorage();
    const snapshot = makeSnapshot();
    expect(writeSession(storage, snapshot)).toBe(true);
    expect(storage.values[PERSISTENCE_KEY]).toBe(encodeSession(snapshot));
    expect(readSession(storage, 'test-v1')).toEqual({ snapshot, reason: 'ok' });
    expect(decodeSession(storage.values[PERSISTENCE_KEY], 'test-v1')).toEqual(snapshot);
  });

  it('rejects incompatible, malformed, and structurally incomplete data', () => {
    const storage = makeStorage({ [PERSISTENCE_KEY]: '{bad json' });
    expect(readSession(storage, 'test-v1')).toEqual({ snapshot: null, reason: 'invalid' });
    storage.values[PERSISTENCE_KEY] = JSON.stringify({ schemaVersion: 99, contentVersion: 'test-v1' });
    expect(readSession(storage, 'test-v1')).toEqual({ snapshot: null, reason: 'incompatible' });
    storage.values[PERSISTENCE_KEY] = JSON.stringify({ ...makeSnapshot(), contentVersion: 'old-v1' });
    expect(readSession(storage, 'test-v1')).toEqual({ snapshot: null, reason: 'incompatible' });
    expect(decodeSession('{}', 'test-v1')).toBeNull();
  });

  it('rejects malformed apparatus state and log entries', () => {
    const storage = makeStorage();
    const snapshot = makeSnapshot();
    const malformedState = structuredClone(snapshot) as any;
    malformedState.lab.apparatus.tube.placed = true;
    malformedState.lab.apparatus.tube.from = 'a';
    malformedState.lab.apparatus.tube.connected = true;
    malformedState.lab.apparatus.tube.to = 'a';
    storage.values[PERSISTENCE_KEY] = encodeSession(malformedState);
    expect(readSession(storage, 'test-v1')).toEqual({ snapshot: null, reason: 'invalid' });

    const malformedLog = structuredClone(snapshot) as any;
    malformedLog.lab.apparatusLog = [{ id: 'lamp', name: '酒精灯', side: 'a', action: '点燃', comment: '已点燃', sequence: 0, at: 'T+0000' }];
    storage.values[PERSISTENCE_KEY] = encodeSession(malformedLog);
    expect(readSession(storage, 'test-v1')).toEqual({ snapshot: null, reason: 'invalid' });
  });

  it('keeps the app usable when storage throws and clears only its own key', () => {
    const throwingStorage: StorageLike = {
      getItem: () => { throw new Error('blocked'); },
      setItem: () => { throw new Error('blocked'); },
      removeItem: () => { throw new Error('blocked'); },
    };
    expect(readSession(throwingStorage, 'test-v1')).toEqual({ snapshot: null, reason: 'unavailable' });
    expect(writeSession(throwingStorage, makeSnapshot())).toBe(false);
    expect(clearSession(throwingStorage)).toBe(false);

    const storage = makeStorage({ [PERSISTENCE_KEY]: 'x', other: 'keep' });
    expect(clearSession(storage)).toBe(true);
    expect(storage.values).toEqual({ other: 'keep' });
  });
});
