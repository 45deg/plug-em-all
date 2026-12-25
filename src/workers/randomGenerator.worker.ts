import { generateDailyStage } from '../core/dailyGenerator';
import type { DailyArchetype } from '../core/dailyClient';
import { encodeRandomHash } from '../core/randomLink';

export interface RandomWorkerRequest {
  requestId: number;
  archetype: DailyArchetype;
  seed: string;
}

export interface RandomWorkerResponse {
  requestId: number;
  stage: ReturnType<typeof generateDailyStage>['stage'];
  archetype: DailyArchetype;
  seed: string;
  hash: string;
  solutionRate: number;
  patterns: number;
}

self.onmessage = (event: MessageEvent<RandomWorkerRequest>) => {
  const { requestId, archetype, seed } = event.data;
  const result = generateDailyStage(`rand-v1:${seed}`, archetype);
  const hash = encodeRandomHash(archetype, seed);
  const stage = {
    ...result.stage,
    id: `random-${seed}`,
    number: 0,
    title: `ランダム #${seed}`,
    titleEn: `Random #${seed}`,
    introLineJa: `🎲 #${seed}`,
    introLineEn: `🎲 #${seed}`,
  };
  const payload: RandomWorkerResponse = {
    requestId,
    stage,
    archetype,
    seed,
    hash,
    solutionRate: result.solutionRate,
    patterns: result.patterns,
  };
  self.postMessage(payload);
};
