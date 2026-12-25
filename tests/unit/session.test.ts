import { describe, expect, it } from 'vitest';
import {
  commitSessionHistory,
  formatSessionTime,
  nextSessionStamp,
  popSessionHistory,
} from '../../src/domain/session';

describe('deterministic session history', () => {
  it('formats stable session times', () => {
    expect(formatSessionTime(1)).toBe('T+0001');
    expect(formatSessionTime(42)).toBe('T+0042');
    expect(nextSessionStamp(9)).toEqual({ sequence: 10, at: 'T+0010' });
  });

  it('rejects invalid sequence values', () => {
    expect(() => formatSessionTime(0)).toThrow(RangeError);
    expect(() => nextSessionStamp(-1)).toThrow(RangeError);
    expect(() => nextSessionStamp(1.5)).toThrow(RangeError);
  });

  it('commits and pops immutable history arrays', () => {
    const first = commitSessionHistory([], 0, '加入水', { value: 1 });
    const second = commitSessionHistory(first.history, first.stamp.sequence, '使用试管', { value: 0 });
    expect(first.history).toHaveLength(1);
    expect(second.history.map(item => item.stamp.at)).toEqual(['T+0001', 'T+0002']);
    expect(second.history[1].snapshot).toEqual({ value: 0 });

    const popped = popSessionHistory(second.history);
    expect(popped.entry?.label).toBe('使用试管');
    expect(popped.history).toEqual(first.history);
    expect(popSessionHistory([])).toEqual({ history: [], entry: null });
  });
});
