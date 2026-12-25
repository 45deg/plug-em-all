import { describe, expect, it } from 'vitest';
import { filterAvailableDailyEntries, getLocalDateKey, type DailyIndexEntry } from './dailyClient';

describe('dailyClient local date filtering', () => {
  it('formats local date keys as YYYY-MM-DD', () => {
    expect(getLocalDateKey(new Date(2026, 11, 25, 23, 59))).toBe('2026-12-25');
    expect(getLocalDateKey(new Date(2027, 0, 1, 0, 1))).toBe('2027-01-01');
  });

  it('hides future daily entries strictly after local today', () => {
    const entries: DailyIndexEntry[] = [
      { dateKey: '2026-12-24', archetype: 'wide-end', patterns: 10, solutionRate: 0.05 },
      { dateKey: '2026-12-25', archetype: 'dual-side-wing', patterns: 20, solutionRate: 0.08 },
      { dateKey: '2026-12-26', archetype: 'twin-tower-3', patterns: 30, solutionRate: 0.1 },
    ];
    expect(filterAvailableDailyEntries(entries, '2026-12-25').map((e) => e.dateKey)).toEqual([
      '2026-12-24',
      '2026-12-25',
    ]);
    expect(filterAvailableDailyEntries(entries, '2026-12-23')).toEqual([]);
  });
});
