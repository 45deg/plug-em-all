import { parentPort, workerData } from 'node:worker_threads';
import { solveShardKernel } from '../src/core/solverKernel.js';

const { flatModel, options } = workerData;

parentPort.on('message', (msg) => {
  if (msg.type === 'shard') {
    const result = solveShardKernel(flatModel, msg.shard, options);
    parentPort.postMessage({ type: 'result', shardIndex: msg.shardIndex, result });
  } else if (msg.type === 'shutdown') {
    parentPort.close();
  }
});
