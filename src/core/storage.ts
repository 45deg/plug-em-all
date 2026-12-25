import type { ClearRank } from './types';

export const PROGRESS_STORAGE_KEY = 'plug-em-all.progress.v1';

export interface StageRecord {
  stageId: string;
  cleared: boolean;
  bestTimeMs: number | null;
  bestRank: ClearRank | null;
  bestTimeMoves: number | null;
  minMoves: number | null;
  clearCount: number;
  lastClearedAt: number | null;
}

export interface ProgressStoreData {
  version: 1;
  stages: Record<string, StageRecord>;
  achievements?: string[];
}

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export interface ClearRecordResult {
  record: StageRecord;
  isNewBest: boolean;
  prevBestTimeMs: number | null;
}

function getDefaultStorage(): StorageLike | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
  } catch {
    // Ignore restricted/private-mode storage access errors
  }
  return null;
}

export function createEmptyStageRecord(stageId: string): StageRecord {
  return {
    stageId,
    cleared: false,
    bestTimeMs: null,
    bestRank: null,
    bestTimeMoves: null,
    minMoves: null,
    clearCount: 0,
    lastClearedAt: null,
  };
}

export function loadProgress(storage: StorageLike | null = getDefaultStorage()): ProgressStoreData {
  if (!storage) return { version: 1, stages: {} };
  try {
    const raw = storage.getItem(PROGRESS_STORAGE_KEY);
    if (!raw) return { version: 1, stages: {} };
    const parsed = JSON.parse(raw) as Partial<ProgressStoreData>;
    if (parsed && parsed.version === 1 && parsed.stages && typeof parsed.stages === 'object') {
      return {
        version: 1,
        stages: { ...parsed.stages },
        achievements: Array.isArray(parsed.achievements) ? [...parsed.achievements] : [],
      };
    }
  } catch {
    // Ignore corrupted JSON or storage errors
  }
  return { version: 1, stages: {} };
}

export function saveProgress(
  data: ProgressStoreData,
  storage: StorageLike | null = getDefaultStorage()
): boolean {
  if (!storage) return false;
  try {
    storage.setItem(PROGRESS_STORAGE_KEY, JSON.stringify(data));
    return true;
  } catch {
    return false;
  }
}

export function getStageRecord(
  stageId: string,
  storage: StorageLike | null = getDefaultStorage()
): StageRecord {
  const data = loadProgress(storage);
  return data.stages[stageId] ?? createEmptyStageRecord(stageId);
}

export function recordStageClear(
  stageId: string,
  clearTimeMs: number,
  rank: ClearRank,
  moveCount: number,
  storage: StorageLike | null = getDefaultStorage(),
  nowMs = Date.now()
): ClearRecordResult {
  const data = loadProgress(storage);
  const existing = data.stages[stageId] ?? createEmptyStageRecord(stageId);
  const prevBestTimeMs = existing.bestTimeMs;
  const isNewBest = prevBestTimeMs === null || clearTimeMs < prevBestTimeMs;

  const updated: StageRecord = {
    stageId,
    cleared: true,
    bestTimeMs: isNewBest ? clearTimeMs : prevBestTimeMs,
    bestRank: isNewBest ? rank : existing.bestRank,
    bestTimeMoves: isNewBest ? moveCount : existing.bestTimeMoves,
    minMoves:
      existing.minMoves === null ? moveCount : Math.min(existing.minMoves, moveCount),
    clearCount: existing.clearCount + 1,
    lastClearedAt: nowMs,
  };

  data.stages[stageId] = updated;
  saveProgress(data, storage);
  return { record: updated, isNewBest, prevBestTimeMs };
}

export function unlockAchievements(
  ids: string[],
  storage: StorageLike | null = getDefaultStorage()
): { newlyUnlocked: string[]; allUnlocked: string[] } {
  const data = loadProgress(storage);
  const set = new Set<string>(data.achievements ?? []);
  const newlyUnlocked: string[] = [];
  for (const id of ids) {
    if (!set.has(id)) {
      set.add(id);
      newlyUnlocked.push(id);
    }
  }
  const allUnlocked = Array.from(set);
  if (newlyUnlocked.length > 0) {
    data.achievements = allUnlocked;
    saveProgress(data, storage);
  }
  return { newlyUnlocked, allUnlocked };
}

export function clearAllProgress(storage: StorageLike | null = getDefaultStorage()): void {
  if (!storage) return;
  try {
    storage.removeItem(PROGRESS_STORAGE_KEY);
  } catch {
    // Ignore storage errors
  }
}
