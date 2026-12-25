import { pathToFileURL } from 'node:url';
import path from 'node:path';
import { createServer } from 'vite';

/**
 * Parameter Sweep & Hypothesis Testing Helper for Plug 'Em All
 *
 * Examples:
 *   # Sweep a single device or adapter dimension on stage-2
 *   npm run sweep-stage -- --stage stage-2 --set adapter.dual-usb.w=1.08,1.16,1.24 --set top-ac-gap=0.82,0.86,0.90
 *
 *   # Sweep with custom target rate (default: 10% max)
 *   npm run sweep-stage -- --stage stage-2 --target-rate 10 --set device.ac-brick.w=1.2,1.4,1.6 --set device.ac-brick.d=1.0,1.2
 *
 *   # Run a custom variant generator module (export function buildVariants({ STAGES, parts }) { return [{ label, stage }]; })
 *   npm run sweep-stage -- --spec ./scratch/stage3-sweep.mjs --target-rate 10
 */

function parseArgs(argv) {
  const args = {
    stageId: null,
    specPath: null,
    targetRate: 10,
    minRate: 0.0001,
    sets: [],
    json: false,
    onlyTarget: false,
    sortByRate: false,
    help: false,
  };

  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--help' || a === '-h') {
      args.help = true;
    } else if (a === '--stage' && argv[i + 1]) {
      args.stageId = argv[++i];
    } else if (a === '--spec' && argv[i + 1]) {
      args.specPath = argv[++i];
    } else if (a === '--target-rate' && argv[i + 1]) {
      args.targetRate = Number(argv[++i]);
    } else if (a === '--min-rate' && argv[i + 1]) {
      args.minRate = Number(argv[++i]);
    } else if (a === '--set' && argv[i + 1]) {
      args.sets.push(argv[++i]);
    } else if (a === '--json') {
      args.json = true;
    } else if (a === '--only-target') {
      args.onlyTarget = true;
    } else if (a === '--sort') {
      args.sortByRate = true;
    }
  }
  return args;
}

function printHelp() {
  console.log(`
Plug 'Em All — パラメータスイープ & 仮説検証ツール

Usage:
  npm run sweep-stage -- [options]

Options:
  --stage <id>          対象ステージID (例: stage-1, stage-2)
  --set <key=v1,v2,...> スイープするパラメータ（複数指定で直積を探索）
                        指定可能なキー:
                          top-ac-gap=<gap>            上面ACソケット間隔を均等調整
                          side-ac-gap=<gap>           側面ACソケット間隔を均等調整
                          device.<id>.w|d|h|cx|cy|cz  デバイスのプラグ寸法/中心オフセット
                          device.<id>.cable           デバイスのケーブル剛体長 (solidLength)
                          adapter.<id>.w|d|h|cx|cy|cz アダプターの本体寸法/中心オフセット
                          socket.<id>.x|y|z           特定ソケットの座標
  --spec <file.mjs>     カスタム仮説検証モジュールを実行
                        (export function buildVariants({ STAGES, parts }) => [{ label, stage }])
  --target-rate <pct>   目標正解率の上限% (デフォルト: 10)
  --min-rate <pct>      目標正解率の下限% (デフォルト: 0.0001)
  --only-target         目標範囲内の行だけ表示
  --sort                正解率が低い順にソートして表示
  --json                JSON形式で出力
`);
}

function parseSetSpec(raw) {
  const eq = raw.indexOf('=');
  if (eq <= 0) {
    throw new Error(`Invalid --set format (expected key=v1,v2,...): ${raw}`);
  }
  const key = raw.slice(0, eq).trim();
  const values = raw
    .slice(eq + 1)
    .split(',')
    .map((s) => Number(s.trim()));
  if (values.some((v) => Number.isNaN(v))) {
    throw new Error(`Non-numeric value in --set: ${raw}`);
  }
  return { key, values };
}

function cartesianProduct(specs) {
  if (specs.length === 0) return [{}];
  let acc = [{}];
  for (const { key, values } of specs) {
    const next = [];
    for (const row of acc) {
      for (const val of values) {
        next.push({ ...row, [key]: val });
      }
    }
    acc = next;
  }
  return acc;
}

function applyMutation(stage, key, value) {
  if (key === 'top-ac-gap' || key === 'side-ac-gap') {
    const isTop = key === 'top-ac-gap';
    const axis = stage.strip.width >= stage.strip.depth ? 'x' : 'z';
    const targets = stage.strip.sockets.filter((s) => {
      if (s.type !== 'ac') return false;
      const ny = s.normal?.y ?? 1;
      return isTop ? ny > 0.5 : Math.abs(ny) < 0.5;
    });
    if (targets.length >= 2) {
      targets.sort((a, b) => a[axis] - b[axis]);
      const center = (targets[0][axis] + targets[targets.length - 1][axis]) / 2;
      const start = center - ((targets.length - 1) * value) / 2;
      targets.forEach((s, idx) => {
        s[axis] = Number((start + idx * value).toFixed(4));
      });
    }
    return;
  }

  const parts = key.split('.');
  if (parts.length !== 3) {
    throw new Error(`Unknown mutation key: ${key}`);
  }
  const [kind, id, prop] = parts;

  if (kind === 'device') {
    const dev = stage.devices.find((d) => d.id === id);
    if (!dev) throw new Error(`Device not found: ${id}`);
    const variant = dev.variants[dev.defaultMode];
    if (!variant) throw new Error(`Default variant not found for device: ${id}`);
    const box = variant.boxes[0];
    if (prop === 'w') box.w = value;
    else if (prop === 'd') box.d = value;
    else if (prop === 'h') box.h = value;
    else if (prop === 'cx') box.cx = value;
    else if (prop === 'cy') box.cy = value;
    else if (prop === 'cz') box.cz = value;
    else if (prop === 'cable') {
      if (!variant.cableExit) throw new Error(`Device ${id} has no cableExit`);
      variant.cableExit.solidLength = value;
    } else {
      throw new Error(`Unknown device prop: ${prop}`);
    }
    return;
  }

  if (kind === 'adapter') {
    const ad = stage.adapters.find((a) => a.id === id);
    if (!ad) throw new Error(`Adapter not found: ${id}`);
    const box = ad.boxes[0];
    if (prop === 'w') box.w = value;
    else if (prop === 'd') box.d = value;
    else if (prop === 'h') box.h = value;
    else if (prop === 'cx') box.cx = value;
    else if (prop === 'cy') box.cy = value;
    else if (prop === 'cz') box.cz = value;
    else throw new Error(`Unknown adapter prop: ${prop}`);
    return;
  }

  if (kind === 'socket') {
    const sock = stage.strip.sockets.find((s) => s.id === id);
    if (!sock) throw new Error(`Socket not found: ${id}`);
    if (prop === 'x') sock.x = value;
    else if (prop === 'y') sock.y = value;
    else if (prop === 'z') sock.z = value;
    else throw new Error(`Unknown socket prop: ${prop}`);
    return;
  }

  throw new Error(`Unknown mutation target: ${kind}`);
}

function formatTable(rows, achievements) {
  if (rows.length === 0) return '(該当なし)';
  const headers = [
    'Variant',
    'Valid',
    'Patterns',
    'Rate',
    ...achievements.map((a) => a.shortLabel),
    'PlugCol',
    'ObsCol',
    'ms',
    'Status',
  ];
  const matrix = rows.map((r) => [
    r.label,
    String(r.validSolutionCount),
    String(r.uniqueSocketAssignmentCount),
    `${r.ratePct.toFixed(2)}%`,
    ...achievements.map((a) => {
      const c = r.achievements[a.id] ?? 0;
      return c > 0 ? String(c) : '0';
    }),
    String(r.plugCollisions),
    String(r.obstacleCollisions),
    r.elapsedMs.toFixed(1),
    r.status,
  ]);

  const widths = headers.map((h, col) =>
    Math.max(h.length, ...matrix.map((row) => row[col].length))
  );

  const line = (cols) => cols.map((c, i) => c.padEnd(widths[i])).join(' | ');
  const sep = widths.map((w) => '-'.repeat(w)).join('-+-');
  return [line(headers), sep, ...matrix.map(line)].join('\n');
}

const args = parseArgs(process.argv.slice(2));
if (args.help) {
  printHelp();
  process.exit(0);
}

const server = await createServer({
  server: { middlewareMode: true },
  appType: 'custom',
  logLevel: 'error',
});

try {
  const { STAGES } = await server.ssrLoadModule('/src/core/stages.ts');
  const parts = await server.ssrLoadModule('/src/core/parts.ts');
  const { analyzeStageSolutions } = await server.ssrLoadModule('/src/core/solver.ts');
  const { SPECIAL_ACHIEVEMENTS, summarizeStageAchievements } = await server.ssrLoadModule(
    '/src/core/achievements.ts'
  );

  let variants = [];

  if (args.specPath) {
    const absPath = path.resolve(process.cwd(), args.specPath);
    const mod = await import(pathToFileURL(absPath).href);
    if (typeof mod.buildVariants !== 'function') {
      throw new Error(`Spec module must export buildVariants({ STAGES, parts }): ${args.specPath}`);
    }
    variants = await mod.buildVariants({ STAGES, parts });
  } else {
    const baseStage = args.stageId
      ? STAGES.find((s) => s.id === args.stageId)
      : STAGES[STAGES.length - 1];
    if (!baseStage) {
      throw new Error(
        `Stage not found: ${args.stageId}. Available: ${STAGES.map((s) => s.id).join(', ')}`
      );
    }
    const specs = args.sets.map(parseSetSpec);
    const combos = cartesianProduct(specs);
    variants = combos.map((combo) => {
      const stage = structuredClone(baseStage);
      for (const [k, v] of Object.entries(combo)) {
        applyMutation(stage, k, v);
      }
      const label =
        Object.keys(combo).length === 0
          ? `${baseStage.id} (current)`
          : Object.entries(combo)
              .map(([k, v]) => `${k}=${v}`)
              .join(', ');
      return { label, stage, params: combo };
    });
  }

  const results = [];
  for (const v of variants) {
    const res = analyzeStageSolutions(v.stage, { sampleCount: 0, maxSolutionsToStore: 5000 });
    const achievements = summarizeStageAchievements(v.stage, res.solutions);
    const ratePct = res.solutionRate * 100;
    let status = '⚠️ EASY';
    if (res.validSolutionCount === 0) {
      status = '❌ UNSOLVABLE';
    } else if (ratePct >= args.minRate && ratePct <= args.targetRate) {
      status = '🎯 TARGET';
    } else if (ratePct < args.minRate) {
      status = '🧊 TOO TIGHT';
    }

    results.push({
      label: v.label,
      params: v.params ?? {},
      validSolutionCount: res.validSolutionCount,
      uniqueSocketAssignmentCount: res.uniqueSocketAssignmentCount,
      totalPinAlignedCombinations: res.totalPinAlignedCombinations,
      ratePct,
      achievements,
      plugCollisions: res.failureBreakdown.plugToPlugCollision,
      obstacleCollisions: res.failureBreakdown.obstacleCollision,
      elapsedMs: res.elapsedMs,
      status,
    });
  }

  let displayRows = args.onlyTarget
    ? results.filter((r) => r.status === '🎯 TARGET')
    : results;

  if (args.sortByRate) {
    displayRows = [...displayRows].sort((a, b) => a.ratePct - b.ratePct);
  }

  if (args.json) {
    console.log(JSON.stringify(displayRows, null, 2));
  } else {
    console.log(
      `🔬 Sweep Results (${variants.length} variants, target: ${args.minRate}%..${args.targetRate}%)\n`
    );
    console.log(formatTable(displayRows, SPECIAL_ACHIEVEMENTS.filter((a) => !a.skillBased)));
    const targetCount = results.filter((r) => r.status === '🎯 TARGET').length;
    console.log(`\n🎯 Target hits: ${targetCount} / ${results.length}`);
  }
} finally {
  await server.close();
}
