export const APPARATUS_CATALOG = [
  { id: 'test-tube', name: '试管', hint: '取样 / 加热' },
  { id: 'burette', name: '滴定管', hint: '逐滴加入' },
  { id: 'lamp', name: '酒精灯', hint: '点燃 / 熄灭' },
  { id: 'tube', name: '导管', hint: '连接导气' },
  { id: 'balance', name: '天平', hint: '称量读数' },
] as const;

export type ApparatusId = typeof APPARATUS_CATALOG[number]['id'];
export type ApparatusSide = 'a' | 'b';

interface PlacedApparatus {
  placed: boolean;
  side: ApparatusSide | null;
}

export interface ApparatusState {
  'test-tube': PlacedApparatus & { sampled: boolean };
  burette: PlacedApparatus & { drops: number };
  lamp: PlacedApparatus & { lit: boolean };
  tube: {
    placed: boolean;
    from: ApparatusSide | null;
    to: ApparatusSide | null;
    connected: boolean;
    flowing: boolean;
  };
  balance: PlacedApparatus & { measured: boolean; reading: string };
}

export interface ApparatusLogEntry {
  id: ApparatusId;
  name: string;
  side: ApparatusSide | null;
  action: string;
  comment: string;
  sequence: number;
  at: string;
}

export function createApparatusState(): ApparatusState {
  return {
    'test-tube': { placed: false, side: null, sampled: false },
    burette: { placed: false, side: null, drops: 0 },
    lamp: { placed: false, side: null, lit: false },
    tube: { placed: false, from: null, to: null, connected: false, flowing: false },
    balance: { placed: false, side: null, measured: false, reading: '' },
  };
}

export function isApparatusId(value: unknown): value is ApparatusId {
  return typeof value === 'string' && APPARATUS_CATALOG.some((item) => item.id === value);
}

export function apparatusName(value: unknown): string {
  return APPARATUS_CATALOG.find((item) => item.id === value)?.name ?? String(value ?? '');
}

function isSide(value: unknown): value is ApparatusSide {
  return value === 'a' || value === 'b';
}

function isNullableSide(value: unknown): value is ApparatusSide | null {
  return value === null || isSide(value);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function hasExactKeys(value: Record<string, unknown>, keys: readonly string[]): boolean {
  const actual = Object.keys(value).sort();
  return actual.length === keys.length && keys.every((key) => actual.includes(key));
}

function isPlacedState(value: unknown): value is PlacedApparatus {
  return isRecord(value) &&
    typeof value.placed === 'boolean' && isNullableSide(value.side) &&
    (!value.placed ? value.side === null : isSide(value.side));
}

function isTestTubeState(value: unknown): value is ApparatusState['test-tube'] {
  return isRecord(value) && hasExactKeys(value, ['placed', 'side', 'sampled']) &&
    isPlacedState(value) && typeof value.sampled === 'boolean' &&
    (!value.sampled || value.placed);
}

function isBuretteState(value: unknown): value is ApparatusState['burette'] {
  return isRecord(value) && hasExactKeys(value, ['placed', 'side', 'drops']) &&
    isPlacedState(value) && Number.isInteger(value.drops) && (value.drops as number) >= 0 &&
    (value.drops === 0 || value.placed);
}

function isLampState(value: unknown): value is ApparatusState['lamp'] {
  return isRecord(value) && hasExactKeys(value, ['placed', 'side', 'lit']) &&
    isPlacedState(value) && typeof value.lit === 'boolean' && (!value.lit || value.placed);
}

function isTubeState(value: unknown): value is ApparatusState['tube'] {
  if (!isRecord(value) || !hasExactKeys(value, ['placed', 'from', 'to', 'connected', 'flowing'])) return false;
  if (typeof value.placed !== 'boolean' || !isNullableSide(value.from) || !isNullableSide(value.to) ||
    typeof value.connected !== 'boolean' || typeof value.flowing !== 'boolean') return false;
  if (!value.placed) return value.from === null && value.to === null && !value.connected && !value.flowing;
  if (!isSide(value.from)) return false;
  if (!value.connected) return value.to === null && !value.flowing;
  return isSide(value.to) && value.to !== value.from;
}

function isBalanceState(value: unknown): value is ApparatusState['balance'] {
  return isRecord(value) && hasExactKeys(value, ['placed', 'side', 'measured', 'reading']) &&
    isPlacedState(value) && typeof value.measured === 'boolean' && typeof value.reading === 'string' &&
    (!value.measured ? value.reading === '' : value.placed && value.reading.length > 0);
}

export function isApparatusState(value: unknown): value is ApparatusState {
  if (!isRecord(value) || !hasExactKeys(value, ['test-tube', 'burette', 'lamp', 'tube', 'balance'])) return false;
  return isTestTubeState(value['test-tube']) && isBuretteState(value.burette) &&
    isLampState(value.lamp) && isTubeState(value.tube) && isBalanceState(value.balance);
}

export function isApparatusLogEntry(value: unknown): value is ApparatusLogEntry {
  if (!isRecord(value)) return false;
  return isApparatusId(value.id) && typeof value.name === 'string' && value.name.length > 0 &&
    isNullableSide(value.side) && typeof value.action === 'string' && value.action.length > 0 &&
    typeof value.comment === 'string' && value.comment.length > 0 &&
    Number.isInteger(value.sequence) && (value.sequence as number) >= 1 &&
    typeof value.at === 'string' && /^T\+\d+$/.test(value.at);
}

export function isApparatusLog(value: unknown): value is ApparatusLogEntry[] {
  return Array.isArray(value) && value.every(isApparatusLogEntry);
}
