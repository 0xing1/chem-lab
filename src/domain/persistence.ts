import { isApparatusLog, isApparatusState, type ApparatusLogEntry, type ApparatusState } from './apparatus';

export const PERSISTENCE_KEY = ['chem', 'lab', 'session', 'v1'].join('/');
export const PERSISTENCE_SCHEMA_VERSION = 1;

export type SessionView = 'lab' | 'library' | 'experiments' | 'equations';

export interface LabSessionSnapshot {
  scenarioId: string;
  vessels: unknown;
  past: unknown[];
  active: 'a' | 'b';
  amount: number;
  selection: string;
  report: 'observations' | 'equations';
  focused: number | null;
  choice: number | null;
  apparatus: ApparatusState;
  apparatusSelection: string | null;
  apparatusLog: ApparatusLogEntry[];
  actionSequence: number;
  undoStack: unknown[];
  filter: string;
  module: string;
  book: string;
  chapter: string;
  equationSearch: string;
}

export interface ExperimentSessionSnapshot {
  experimentId: string | null;
  step: number;
  focus: number | null;
  history: unknown[];
  benchEntries: unknown[];
  vessels: unknown;
  side: 'a' | 'b';
  reagent: string;
  amount: number;
  liveFeedback: string;
  actionEvidence?: {
    action: string;
    kind: string;
    label: string;
    stepIndex: number;
    text: string;
  } | null;
  flags: Record<string, boolean>;
  book: string;
  chapter: string;
  search: string;
}

export interface PersistedSession {
  schemaVersion: number;
  contentVersion: string;
  view: SessionView;
  lab: LabSessionSnapshot;
  experiment: ExperimentSessionSnapshot;
}

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export type ReadSessionResult =
  | { snapshot: PersistedSession; reason: 'ok' }
  | { snapshot: null; reason: 'missing' | 'invalid' | 'incompatible' | 'unavailable' };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isSessionView(value: unknown): value is SessionView {
  return value === 'lab' || value === 'library' || value === 'experiments' || value === 'equations';
}

function isSide(value: unknown): value is 'a' | 'b' {
  return value === 'a' || value === 'b';
}

function isNullableIndex(value: unknown): value is number | null {
  return value === null || (Number.isInteger(value) && (value as number) >= 0);
}

function isStringOrNull(value: unknown): value is string | null {
  return value === null || typeof value === 'string';
}

function isActionEvidence(value: unknown): boolean {
  if (value === undefined || value === null) return true;
  if (!isRecord(value)) return false;
  return typeof value.action === 'string' &&
    typeof value.kind === 'string' &&
    typeof value.label === 'string' &&
    Number.isInteger(value.stepIndex) && (value.stepIndex as number) >= 0 &&
    typeof value.text === 'string';
}

function isLabSnapshot(value: unknown): value is LabSessionSnapshot {
  if (!isRecord(value)) return false;
  return typeof value.scenarioId === 'string' &&
    isRecord(value.vessels) &&
    Array.isArray(value.past) &&
    isSide(value.active) &&
    Number.isInteger(value.amount) && (value.amount as number) >= 1 &&
    typeof value.selection === 'string' &&
    (value.report === 'observations' || value.report === 'equations') &&
    isNullableIndex(value.focused) &&
    isNullableIndex(value.choice) &&
    isApparatusState(value.apparatus) &&
    isStringOrNull(value.apparatusSelection) &&
    isApparatusLog(value.apparatusLog) &&
    Number.isInteger(value.actionSequence) && (value.actionSequence as number) >= 0 &&
    Array.isArray(value.undoStack) &&
    typeof value.filter === 'string' &&
    typeof value.module === 'string' &&
    typeof value.book === 'string' &&
    typeof value.chapter === 'string' &&
    typeof value.equationSearch === 'string';
}

function isExperimentSnapshot(value: unknown): value is ExperimentSessionSnapshot {
  if (!isRecord(value)) return false;
  return isStringOrNull(value.experimentId) &&
    Number.isInteger(value.step) && (value.step as number) >= 0 &&
    isNullableIndex(value.focus) &&
    Array.isArray(value.history) &&
    Array.isArray(value.benchEntries) &&
    isRecord(value.vessels) &&
    isSide(value.side) &&
    typeof value.reagent === 'string' &&
    Number.isInteger(value.amount) && (value.amount as number) >= 1 &&
    typeof value.liveFeedback === 'string' &&
    isActionEvidence(value.actionEvidence) &&
    isRecord(value.flags) &&
    Object.values(value.flags).every(flag => typeof flag === 'boolean') &&
    typeof value.book === 'string' &&
    typeof value.chapter === 'string' &&
    typeof value.search === 'string';
}

export function isPersistedSession(value: unknown, contentVersion: string): value is PersistedSession {
  if (!isRecord(value)) return false;
  return value.schemaVersion === PERSISTENCE_SCHEMA_VERSION &&
    value.contentVersion === contentVersion &&
    isSessionView(value.view) &&
    isLabSnapshot(value.lab) &&
    isExperimentSnapshot(value.experiment);
}

export function encodeSession(snapshot: PersistedSession): string {
  return JSON.stringify(snapshot);
}

export function decodeSession(raw: string, contentVersion: string): PersistedSession | null {
  try {
    const value: unknown = JSON.parse(raw);
    return isPersistedSession(value, contentVersion) ? value : null;
  } catch {
    return null;
  }
}

export function readSession(storage: StorageLike, contentVersion: string): ReadSessionResult {
  let raw: string | null;
  try {
    raw = storage.getItem(PERSISTENCE_KEY);
  } catch {
    return { snapshot: null, reason: 'unavailable' };
  }
  if (raw === null) return { snapshot: null, reason: 'missing' };
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!isRecord(parsed) || parsed.schemaVersion !== PERSISTENCE_SCHEMA_VERSION) {
      return { snapshot: null, reason: 'incompatible' };
    }
    if (parsed.contentVersion !== contentVersion) return { snapshot: null, reason: 'incompatible' };
    if (!isPersistedSession(parsed, contentVersion)) return { snapshot: null, reason: 'invalid' };
    return { snapshot: parsed, reason: 'ok' };
  } catch {
    return { snapshot: null, reason: 'invalid' };
  }
}

export function writeSession(storage: StorageLike, snapshot: PersistedSession): boolean {
  try {
    storage.setItem(PERSISTENCE_KEY, encodeSession(snapshot));
    return true;
  } catch {
    return false;
  }
}

export function clearSession(storage: StorageLike): boolean {
  try {
    storage.removeItem(PERSISTENCE_KEY);
    return true;
  } catch {
    return false;
  }
}


