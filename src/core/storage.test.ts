import { describe, expect, it } from 'vitest';
import {
  clearAllProgress,
  getStageRecord,
  loadProgress,
  PROGRESS_STORAGE_KEY,
  recordStageClear,
  type StorageLike,
} from './storage';

function createMemoryStorage(): StorageLike {
  const map = new Map<string, string>();
  return {
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => {
      map.set(k, v);
    },
    removeItem: (k) => {
      map.delete(k);
    },
  };
}

describe('localStorage progress & best-time persistence', () => {
  it('records first clear, updates best time only when faster, and persists clear count & min moves', () => {
    const store = createMemoryStorage();

    const initial = getStageRecord('stage-1', store);
    expect(initial.cleared).toBe(false);
    expect(initial.bestTimeMs).toBeNull();

    const first = recordStageClear('stage-1', 12_500, 'S', 7, store, 1000);
    expect(first.isNewBest).toBe(true);
    expect(first.prevBestTimeMs).toBeNull();
    expect(first.record.cleared).toBe(true);
    expect(first.record.bestTimeMs).toBe(12_500);
    expect(first.record.bestRank).toBe('S');
    expect(first.record.bestTimeMoves).toBe(7);
    expect(first.record.clearCount).toBe(1);

    // Slower run with fewer moves: bestTimeMs stays 12_500, but minMoves & clearCount update!
    const slower = recordStageClear('stage-1', 19_000, 'A', 5, store, 2000);
    expect(slower.isNewBest).toBe(false);
    expect(slower.prevBestTimeMs).toBe(12_500);
    expect(slower.record.bestTimeMs).toBe(12_500);
    expect(slower.record.bestRank).toBe('S');
    expect(slower.record.bestTimeMoves).toBe(7);
    expect(slower.record.minMoves).toBe(5);
    expect(slower.record.clearCount).toBe(2);

    // Faster run: replaces bestTimeMs and marks isNewBest = true!
    const faster = recordStageClear('stage-1', 8_200, 'S', 6, store, 3000);
    expect(faster.isNewBest).toBe(true);
    expect(faster.prevBestTimeMs).toBe(12_500);
    expect(faster.record.bestTimeMs).toBe(8_200);
    expect(faster.record.bestTimeMoves).toBe(6);
    expect(faster.record.minMoves).toBe(5);
    expect(faster.record.clearCount).toBe(3);

    // Reloading from storage preserves everything
    const reloaded = getStageRecord('stage-1', store);
    expect(reloaded).toEqual(faster.record);

    clearAllProgress(store);
    expect(getStageRecord('stage-1', store).cleared).toBe(false);
  });

  it('gracefully handles corrupted storage payloads', () => {
    const store = createMemoryStorage();
    store.setItem(PROGRESS_STORAGE_KEY, '{not valid json');
    expect(loadProgress(store)).toEqual({ version: 1, stages: {} });
  });
});
