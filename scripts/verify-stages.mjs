import os from 'node:os';
import { Worker } from 'node:worker_threads';
import { createServer } from 'vite';

/**
 * Run all shards of a prepared stage in parallel across all available CPU cores
 * using dynamic work-stealing (idle workers immediately pull the next shard).
 */
async function solveStageParallel(prepared, createShards, mergeShards, options = {}) {
  const t0 = performance.now();
  const maxCores = Math.max(1, os.availableParallelism());
  // Generate ~4x shards per core for smooth load balancing across uneven branches
  const shards = createShards(prepared, maxCores * 4);
  const workerCount = Math.min(maxCores, shards.length);

  if (workerCount <= 1) {
    const { solveShardKernel } = await import('../src/core/solverKernel.js');
    const results = shards.map((s) => solveShardKernel(prepared.flatModel, s, options));
    return mergeShards(prepared, results, performance.now() - t0, 1, options);
  }

  const workerUrl = new URL('./solver-worker.mjs', import.meta.url);
  const results = new Array(shards.length);
  let nextShardIdx = 0;
  let completed = 0;

  await new Promise((resolve, reject) => {
    const workers = [];
    let failed = false;

    const dispatchNext = (worker) => {
      if (nextShardIdx < shards.length) {
        const idx = nextShardIdx++;
        worker.postMessage({ type: 'shard', shardIndex: idx, shard: shards[idx] });
      } else {
        worker.postMessage({ type: 'shutdown' });
      }
    };

    for (let w = 0; w < workerCount; w++) {
      const worker = new Worker(workerUrl, {
        workerData: { flatModel: prepared.flatModel, options },
      });
      workers.push(worker);

      worker.on('message', (msg) => {
        if (msg.type === 'result') {
          results[msg.shardIndex] = msg.result;
          completed += 1;
          if (completed === shards.length) {
            workers.forEach((wk) => wk.terminate());
            resolve();
          } else {
            dispatchNext(worker);
          }
        }
      });

      worker.on('error', (err) => {
        if (!failed) {
          failed = true;
          workers.forEach((wk) => wk.terminate());
          reject(err);
        }
      });

      dispatchNext(worker);
    }
  });

  return mergeShards(prepared, results, performance.now() - t0, workerCount, options);
}

const server = await createServer({
  server: { middlewareMode: true },
  appType: 'custom',
  logLevel: 'error',
});

try {
  const { STAGES } = await server.ssrLoadModule('/src/core/stages.ts');
  const {
    prepareStageSearchModel,
    createShardsForStage,
    mergeShardResults,
    analyzeStageSolutions,
    formatStageAnalysis,
  } = await server.ssrLoadModule('/src/core/solver.ts');
  const { SPECIAL_ACHIEVEMENTS, summarizeStageAchievements } = await server.ssrLoadModule(
    '/src/core/achievements.ts'
  );

  const cores = os.availableParallelism();
  console.log(`🚀 Plug 'Em All 並列ステージ検証ツール (利用可能CPUコア数: ${cores})`);

  let hasUnsolvable = false;
  for (const stage of STAGES) {
    const needsMultiPortSolver = stage.adapters.some(
      (ad) => ad.ports.length > 1 || ad.ports.some((p) => p.type === 'ac')
    );
    const result = needsMultiPortSolver
      ? analyzeStageSolutions(stage, { sampleCount: 10, maxSolutionsToStore: 5000 })
      : await solveStageParallel(
          prepareStageSearchModel(stage),
          createShardsForStage,
          mergeShardResults,
          { sampleCount: 10, maxSolutionsToStore: 5000 }
        );
    console.log(formatStageAnalysis(result));
    const achCounts = summarizeStageAchievements(stage, result.solutions);
    if (SPECIAL_ACHIEVEMENTS.length > 0) {
      console.log(' [特殊アチーブメント達成可能性]');
      for (const ach of SPECIAL_ACHIEVEMENTS) {
        if (ach.skillBased) {
          console.log(`   - ${ach.labelJa} (${ach.id}): 達成可能 (プレイ依存)`);
          continue;
        }
        const count = achCounts[ach.id] ?? 0;
        console.log(
          `   - ${ach.labelJa} (${ach.id}): ${count > 0 ? `達成可能 (${count} 解)` : '達成不可 (0 解)'}`
        );
      }
      console.log('');
    }
    if (result.validSolutionCount === 0) {
      hasUnsolvable = true;
    }
  }

  if (hasUnsolvable) {
    console.error('❌ クリア不可能なステージが含まれています！');
    process.exitCode = 1;
  }
} finally {
  await server.close();
}
