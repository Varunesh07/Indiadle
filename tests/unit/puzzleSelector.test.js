import { describe, expect, it } from 'vitest';
import {
  formatCountdown,
  getDailyPuzzleNumber,
  getISTDateKey,
  getMsUntilNextISTMidnight,
  isConsecutiveDay,
} from '../../src/lib/istTime.js';
import { selectDailyTarget, selectPracticeTarget } from '../../src/lib/puzzleSelector.js';
import { TARGET_POOLS } from '../../src/lib/mapData.js';
import { GAME_MODES } from '../../src/lib/constants.js';

describe('IST time & daily puzzle scheduling', () => {
  it('rolls over daily puzzle date strictly at midnight IST (18:30 UTC)', () => {
    const beforeMidnightIST = new Date('2026-12-26T18:29:59Z');
    const atMidnightIST = new Date('2026-12-26T18:30:00Z');
    expect(getISTDateKey(beforeMidnightIST)).toBe('2026-12-26');
    expect(getISTDateKey(atMidnightIST)).toBe('2026-12-27');
    expect(isConsecutiveDay('2026-12-26', '2026-12-27')).toBe(true);
    expect(isConsecutiveDay('2026-12-26', '2026-12-28')).toBe(false);
    expect(getMsUntilNextISTMidnight(beforeMidnightIST)).toBe(1000);
    expect(formatCountdown(getMsUntilNextISTMidnight(atMidnightIST))).toBe('24:00:00');
  });

  it('produces identical daily targets regardless of input array order', () => {
    const poolA = TARGET_POOLS[GAME_MODES.STATELE];
    const poolB = [...poolA].reverse();
    const resA = selectDailyTarget(GAME_MODES.STATELE, '2026-12-26', poolA);
    const resB = selectDailyTarget(GAME_MODES.STATELE, '2026-12-26', poolB);
    expect(resA.target.id).toBe(resB.target.id);
    expect(resA.puzzleNumber).toBe(resB.puzzleNumber);
  });

  it('cycles through all 36 states & UTs before repeating in Statele', () => {
    const pool = TARGET_POOLS[GAME_MODES.STATELE];
    expect(pool.length).toBe(36);
    const seen = new Set();
    for (let day = 1; day <= 36; day++) {
      const dateStr = `2026-01-${String(day).padStart(2, '0')}`;
      const actualDate =
        day <= 31 ? dateStr : `2026-02-${String(day - 31).padStart(2, '0')}`;
      expect(getDailyPuzzleNumber(actualDate)).toBe(day);
      const { target } = selectDailyTarget(GAME_MODES.STATELE, actualDate, pool);
      expect(seen.has(target.id)).toBe(false);
      seen.add(target.id);
    }
    expect(seen.size).toBe(36);

    // Day 37 must not match Day 36
    const day36 = selectDailyTarget(GAME_MODES.STATELE, '2026-02-05', pool).target.id;
    const day37 = selectDailyTarget(GAME_MODES.STATELE, '2026-02-06', pool).target.id;
    expect(day37).not.toBe(day36);
  });

  it('avoids immediate repetition in unlimited practice mode', () => {
    const pool = [{ id: 'a' }, { id: 'b' }];
    for (let i = 0; i < 10; i++) {
      expect(selectPracticeTarget(pool, 'a').id).toBe('b');
    }
  });
});
