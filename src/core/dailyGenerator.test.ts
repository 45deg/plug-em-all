import { describe, expect, it } from 'vitest';
import { ARCHETYPE_LABELS, formatDateKey, generateDailyStage, shiftDateKey } from './dailyGenerator';

describe('daily challenge generator', () => {
  it('formats and shifts date keys accurately across month and year boundaries', () => {
    expect(formatDateKey(new Date(2026, 11, 25))).toBe('2026-12-25');
    expect(shiftDateKey('2026-12-31', 1)).toBe('2027-01-01');
    expect(shiftDateKey('2027-01-01', -1)).toBe('2026-12-31');
    expect(shiftDateKey('2024-02-28', 1)).toBe('2024-02-29');
  });

  it('is deterministic and cached for identical date keys', () => {
    const a = generateDailyStage('2026-12-01');
    const b = generateDailyStage('2026-12-01');
    expect(a.archetype).toBe(b.archetype);
    expect(a.validCount).toBe(b.validCount);
    expect(a.patterns).toBe(b.patterns);
    expect(a.stage.id).toBe('daily-2026-12-01');
    expect(a).toBe(b);
  });

  it('generates solvable Daily-exclusive stages with valid metadata across sample dates', () => {
    const sampleDates = ['2026-12-01', '2026-12-02', '2026-12-04'];
    for (const dk of sampleDates) {
      const res = generateDailyStage(dk);
      expect(res.validCount).toBeGreaterThan(0);
      expect(res.patterns).toBeGreaterThan(0);
      expect(ARCHETYPE_LABELS[res.archetype]).toBeDefined();
      expect(res.stage.number).toBe(0);
      expect(res.stage.strip.sockets.length).toBeGreaterThan(0);
      expect(res.stage.devices.length).toBeGreaterThan(0);

      // Differently-sized large wall warts must use distinct finishes/colors
      const warts = res.stage.devices.filter((d) => d.id.startsWith('lap-'));
      if (warts.length >= 2) {
        expect(new Set(warts.map((w) => w.color.toLowerCase())).size).toBe(warts.length);
      }
    }
  });
});
