import { describe, expect, it } from 'vitest';
import { STAGES } from './stages';

describe('campaign order', () => {
  it('numbers both languages in play order', () => {
    STAGES.forEach((stage, index) => {
      expect(stage.number).toBe(index + 1);
      if (stage.number < 5) return;
      expect(stage.title).toMatch(new RegExp(`^STAGE ${index + 1}:`));
      expect(stage.titleEn).toMatch(new RegExp(`^STAGE ${index + 1}:`));
    });
  });

  it('keeps existing records attached to the same puzzles', () => {
    expect(STAGES.slice(4, 6).map((s) => [s.id, s.devices.length])).toEqual([
      ['stage-6', 7],
      ['stage-5', 8],
    ]);
  });
});
