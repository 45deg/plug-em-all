import { describe, expect, it } from 'vitest';
import {
  encodeRandomHash,
  FAST_RANDOM_ARCHETYPES,
  generateRandomSeed,
  parseRandomHash,
} from './randomLink';

describe('randomLink share hash codec', () => {
  it('round-trips every fast random archetype cleanly', () => {
    for (const arch of FAST_RANDOM_ARCHETYPES) {
      const seed = generateRandomSeed(() => 0.42);
      const hash = encodeRandomHash(arch, seed);
      const parsed = parseRandomHash(hash);
      expect(parsed).not.toBeNull();
      expect(parsed?.version).toBe('v1');
      expect(parsed?.archetype).toBe(arch);
      expect(parsed?.seed).toBe(seed);
    }
  });

  it('rejects malformed or unknown archetype hashes safely', () => {
    expect(parseRandomHash('')).toBeNull();
    expect(parseRandomHash('#r=v2-cube-abc123')).toBeNull();
    expect(parseRandomHash('#r=v1-nope-abc123')).toBeNull();
    expect(parseRandomHash('#r=v1-cube-ab')).toBeNull();
    expect(parseRandomHash('#foo=bar')).toBeNull();
  });
});
