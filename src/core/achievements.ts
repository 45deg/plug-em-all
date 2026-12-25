import type { GameSnapshot } from './gameState';
import type { StageDefinition } from './types';
import type { StageSolution } from './solver';

export const ACHIEVEMENT_MONOCHROME_FACES = 'monochrome-faces';

function isLightHex(hex: string): boolean {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return false;
  const r = parseInt(clean.slice(0, 2), 16) / 255;
  const g = parseInt(clean.slice(2, 4), 16) / 255;
  const b = parseInt(clean.slice(4, 6), 16) / 255;
  return r * 0.299 + g * 0.587 + b * 0.114 > 0.65;
}

/**
 * Evaluate secret achievements earned on a cleared board.
 * - `monochrome-faces`: Every occupied face (socket normal) of the power strip has
 *   all of its plugged devices & adapters in the same color tone (all white OR all black).
 */
export function evaluateClearAchievements(snap: GameSnapshot): string[] {
  if (!snap.isCleared) return [];
  const unlocked: string[] = [];

  const socketById = new Map(snap.stage.strip.sockets.map((s) => [s.id, s]));
  const adapterDefById = new Map(snap.stage.adapters.map((a) => [a.id, a]));
  const deviceDefById = new Map(snap.stage.devices.map((d) => [d.id, d]));

  const resolveAdapterRootSocketId = (adapterId: string): string | null => {
    let curr: string | null = adapterId;
    const seen = new Set<string>();
    while (curr && !seen.has(curr)) {
      seen.add(curr);
      const st: GameSnapshot['adapters'][string] | undefined = snap.adapters[curr];
      if (!st) return null;
      if (st.socketId) return st.socketId;
      curr = st.hostAdapterId;
    }
    return null;
  };

  const faceTones = new Map<string, Set<'light' | 'dark'>>();

  const addToFace = (socketId: string | null, hex: string): void => {
    if (!socketId) return;
    const sock = socketById.get(socketId);
    if (!sock) return;
    const n = sock.normal ?? { x: 0, y: 1, z: 0 };
    const key = `${n.x},${n.y},${n.z}`;
    let set = faceTones.get(key);
    if (!set) {
      set = new Set();
      faceTones.set(key, set);
    }
    set.add(isLightHex(hex) ? 'light' : 'dark');
  };

  for (const ad of Object.values(snap.adapters)) {
    const rootSockId = resolveAdapterRootSocketId(ad.adapterId);
    const def = adapterDefById.get(ad.adapterId);
    if (rootSockId && def) {
      addToFace(rootSockId, def.color);
    }
  }

  for (const p of Object.values(snap.placements)) {
    const rootSockId = p.socketId ?? (p.hostAdapterId ? resolveAdapterRootSocketId(p.hostAdapterId) : null);
    const def = deviceDefById.get(p.deviceId);
    if (rootSockId && def) {
      addToFace(rootSockId, def.color);
    }
  }

  if (faceTones.size > 0 && Array.from(faceTones.values()).every((tones) => tones.size === 1)) {
    unlocked.push(ACHIEVEMENT_MONOCHROME_FACES);
  }

  return unlocked;
}

/**
 * Check whether a solver `StageSolution` satisfies the `monochrome-faces` secret achievement.
 */
export function isSolutionMonochromeFaces(
  stage: StageDefinition,
  solution: StageSolution
): boolean {
  const socketById = new Map(stage.strip.sockets.map((s) => [s.id, s]));
  const adapterDefById = new Map(stage.adapters.map((a) => [a.id, a]));
  const deviceDefById = new Map(stage.devices.map((d) => [d.id, d]));

  const faceTones = new Map<string, Set<'light' | 'dark'>>();
  const addToFace = (socketId: string, hex: string): void => {
    const sock = socketById.get(socketId);
    if (!sock) return;
    const n = sock.normal ?? { x: 0, y: 1, z: 0 };
    const key = `${n.x},${n.y},${n.z}`;
    let set = faceTones.get(key);
    if (!set) {
      set = new Set();
      faceTones.set(key, set);
    }
    set.add(isLightHex(hex) ? 'light' : 'dark');
  };

  for (const entry of solution.entries) {
    const dev = deviceDefById.get(entry.deviceId);
    if (dev) {
      addToFace(entry.socketId, dev.color);
    }
    if (entry.adapterChain && entry.adapterChain.length > 0) {
      for (const link of entry.adapterChain) {
        const ad = adapterDefById.get(link.adapterId);
        if (ad) addToFace(entry.socketId, ad.color);
      }
    } else if (entry.adapterId) {
      const ad = adapterDefById.get(entry.adapterId);
      if (ad) addToFace(entry.socketId, ad.color);
    }
  }

  return faceTones.size > 0 && Array.from(faceTones.values()).every((tones) => tones.size === 1);
}
