import { describe, expect, it } from 'vitest';
import {
  alignOrientationToNormal,
  applyOrientation,
  buildSocketBaseOrientation,
  multiplyOrientation,
  ORIENTATION_IDENTITY,
  orientationFromYStep,
  orientationToQuaternion,
  rotateOrientationWorld,
  transposeOrientation,
  type Orientation3D,
} from './orientation';

const CARDINAL_NORMALS = [
  { x: 0, y: 1, z: 0 },
  { x: 0, y: -1, z: 0 },
  { x: 1, y: 0, z: 0 },
  { x: -1, y: 0, z: 0 },
  { x: 0, y: 0, z: 1 },
  { x: 0, y: 0, z: -1 },
] as const;

describe('orientation 3D rotation helpers', () => {
  it('generates exactly 24 unique orthonormal orientations via BFS', () => {
    const keyOf = (o: Orientation3D) => o.join(',');
    const seen = new Set<string>([keyOf(ORIENTATION_IDENTITY)]);
    const queue: Orientation3D[] = [ORIENTATION_IDENTITY];

    while (queue.length > 0) {
      const cur = queue.shift()!;
      for (const next of [
        rotateOrientationWorld(cur, 'x', 1),
        rotateOrientationWorld(cur, 'y', 1),
        rotateOrientationWorld(cur, 'z', 1),
      ]) {
        const k = keyOf(next);
        if (!seen.has(k)) {
          seen.add(k);
          queue.push(next);
        }
      }
    }

    expect(seen.size).toBe(24);
  });

  it('satisfies M * M^T = I for transposeOrientation', () => {
    const sample = multiplyOrientation(
      rotateOrientationWorld(ORIENTATION_IDENTITY, 'x', 1),
      rotateOrientationWorld(ORIENTATION_IDENTITY, 'y', 1)
    );
    expect(multiplyOrientation(sample, transposeOrientation(sample))).toEqual(ORIENTATION_IDENTITY);
  });

  it('aligns local +Y to every cardinal socket normal', () => {
    for (const normal of CARDINAL_NORMALS) {
      const base = buildSocketBaseOrientation(normal, 0);
      expect(applyOrientation(base, { x: 0, y: 1, z: 0 })).toEqual(normal);

      const aligned = alignOrientationToNormal(ORIENTATION_IDENTITY, normal);
      expect(applyOrientation(aligned, { x: 0, y: 1, z: 0 })).toEqual(normal);
    }
  });

  it('rotates socket base orientation clockwise in 90° steps around local +Y', () => {
    const r0 = buildSocketBaseOrientation({ x: 0, y: 1, z: 0 }, 0);
    const r1 = buildSocketBaseOrientation({ x: 0, y: 1, z: 0 }, 1);
    const r2 = buildSocketBaseOrientation({ x: 0, y: 1, z: 0 }, 2);
    const r3 = buildSocketBaseOrientation({ x: 0, y: 1, z: 0 }, 3);

    expect(r0).toEqual(orientationFromYStep(0));
    expect(r1).toEqual(orientationFromYStep(1));
    expect(r2).toEqual(orientationFromYStep(2));
    expect(r3).toEqual(orientationFromYStep(3));

    // +Z rotates across 90° steps in XZ plane
    expect(applyOrientation(r0, { x: 0, y: 0, z: 1 })).toEqual({ x: 0, y: 0, z: 1 });
    expect(applyOrientation(r2, { x: 0, y: 0, z: 1 })).toEqual({ x: 0, y: 0, z: -1 });
  });

  it('produces unit quaternions from orientation matrices', () => {
    for (const step of [0, 1, 2, 3] as const) {
      const q = orientationToQuaternion(orientationFromYStep(step));
      const len = Math.hypot(q.x, q.y, q.z, q.w);
      expect(len).toBeCloseTo(1, 6);
    }
  });
});
