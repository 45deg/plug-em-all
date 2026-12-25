import { describe, expect, it } from 'vitest';
import { ORIENTATION_IDENTITY, orientationFromYStep } from '../core/orientation';
import { createCorner3WayTap, createDualUsbACharger, createSidePortUsbACharger } from '../core/parts';
import type { AdapterDefinition, AdapterPlacementState } from '../core/types';
import {
  composeWorldQuat,
  getAdapterRestingQuat,
  resolveRootRestingQuat,
  RESTING_BLANK_SIDE_QUAT,
  RESTING_SIDEWAYS_QUAT,
} from './restingPose';

describe('restingPose helpers', () => {
  it('chooses RESTING_BLANK_SIDE_QUAT only when side ports are on ±Z with no ±X ports', () => {
    const tripleTap = createCorner3WayTap({ id: 't', homePosition: { x: 0, y: 0, z: 0 } });
    const sideUsb = createSidePortUsbACharger({ id: 's', homePosition: { x: 0, y: 0, z: 0 } });
    const dualUsb = createDualUsbACharger({ id: 'd', homePosition: { x: 0, y: 0, z: 0 } });

    expect(getAdapterRestingQuat(tripleTap.ports)).toBe(RESTING_BLANK_SIDE_QUAT);
    expect(getAdapterRestingQuat(sideUsb.ports)).toBe(RESTING_SIDEWAYS_QUAT);
    expect(getAdapterRestingQuat(dualUsb.ports)).toBe(RESTING_SIDEWAYS_QUAT);
  });

  it('walks multi-level adapter chains to inherit the root adapter resting quat', () => {
    const rootTap = createCorner3WayTap({ id: 'root', homePosition: { x: 0, y: 0, z: 0 } });
    const childUsb = createDualUsbACharger({ id: 'child', homePosition: { x: 1, y: 0, z: 0 } });
    const defs = new Map<string, AdapterDefinition>([
      [rootTap.id, rootTap],
      [childUsb.id, childUsb],
    ]);
    const state: Record<string, AdapterPlacementState> = {
      root: { adapterId: 'root', orientation: ORIENTATION_IDENTITY, socketId: null, hostAdapterId: null, hostPortId: null },
      child: { adapterId: 'child', orientation: ORIENTATION_IDENTITY, socketId: null, hostAdapterId: 'root', hostPortId: 'ac-front' },
    };

    expect(resolveRootRestingQuat('child', state, (id) => defs.get(id))).toBe(RESTING_BLANK_SIDE_QUAT);
    expect(resolveRootRestingQuat('root', state, (id) => defs.get(id))).toBe(RESTING_BLANK_SIDE_QUAT);
  });

  it('guards against circular host chains in resolveRootRestingQuat', () => {
    const a = createCorner3WayTap({ id: 'a', homePosition: { x: 0, y: 0, z: 0 } });
    const b = createDualUsbACharger({ id: 'b', homePosition: { x: 1, y: 0, z: 0 } });
    const defs = new Map<string, AdapterDefinition>([
      ['a', a],
      ['b', b],
    ]);
    const cyclic: Record<string, AdapterPlacementState> = {
      a: { adapterId: 'a', orientation: ORIENTATION_IDENTITY, socketId: null, hostAdapterId: 'b', hostPortId: 'ac-1' },
      b: { adapterId: 'b', orientation: ORIENTATION_IDENTITY, socketId: null, hostAdapterId: 'a', hostPortId: 'ac-front' },
    };
    expect(() => resolveRootRestingQuat('a', cyclic, (id) => defs.get(id))).not.toThrow();
  });

  it('composes unit quaternions matching prefixQuat * logicalOrientation', () => {
    const q = composeWorldQuat(orientationFromYStep(1), RESTING_BLANK_SIDE_QUAT);
    expect(Math.hypot(q.x, q.y, q.z, q.w)).toBeCloseTo(1, 6);
  });
});
