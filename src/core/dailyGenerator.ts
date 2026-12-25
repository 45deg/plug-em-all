import {
  create2Pto3PAdapter,
  createCorner3WayTap,
  createDualUsbACharger,
  createGrounded3PinPlug,
  createLargeWallWart,
  createPlain2PinPlug,
  createSingleUsbACharger,
  createSlimDualUsbACharger,
  createUsbACable,
} from './parts';
import { analyzeStageSolutions } from './solver';
import type {
  AdapterDefinition,
  DeviceDefinition,
  SocketDefinition,
  StageDefinition,
} from './types';

export type DailyArchetype =
  | 'one-row-side'
  | 'two-row'
  | 'mini-triple'
  | 'top-side-2'
  | 'wide-end'
  | 'mixed-rot-4'
  | 'cube-compact'
  | 'dual-side-wing';

export const ARCHETYPE_LABELS: Record<DailyArchetype, { ja: string; en: string }> = {
  'one-row-side': { ja: '上面＋側面', en: 'Top+Side' },
  'two-row': { ja: '2列6口', en: '2-Row 6' },
  'mini-triple': { ja: '3口タコ足', en: 'Triple Stack' },
  'top-side-2': { ja: '2口タワー', en: '2-Port Boss' },
  'wide-end': { ja: '中央スイッチ', en: 'Mid-Switch' },
  'mixed-rot-4': { ja: '縦横4口+USB', en: 'Mix-Rot 4+USB' },
  'cube-compact': { ja: 'キューブ3面', en: '3-Face Cube' },
  'dual-side-wing': { ja: '両側面ウィング', en: 'Winged 3-Face' },
};

export interface GeneratedDailyResult {
  dateKey: string;
  archetype: DailyArchetype;
  stage: StageDefinition;
  validCount: number;
  patterns: number;
  solutionRate: number;
  tries: number;
}

/** Format a local Date as YYYY-MM-DD. */
export function formatDateKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getTodayDateKey(): string {
  return formatDateKey(new Date());
}

export function shiftDateKey(dateKey: string, deltaDays: number): string {
  const [y, m, d] = dateKey.split('-').map(Number);
  const dt = new Date(y, (m || 1) - 1, d || 1);
  dt.setDate(dt.getDate() + deltaDays);
  return formatDateKey(dt);
}

/** Deterministic seeded PRNG (Mulberry32 with FNV-1a string hash). */
function createRng(seedStr: string): () => number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < seedStr.length; i++) {
    h ^= seedStr.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  let a = h >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function pick<T>(rng: () => number, arr: readonly T[]): T {
  return arr[Math.floor(rng() * arr.length)];
}

function randRange(rng: () => number, min: number, max: number): number {
  return Number((min + rng() * (max - min)).toFixed(2));
}

const ARCHETYPE_LIST: readonly DailyArchetype[] = [
  'one-row-side',
  'two-row',
  'mini-triple',
  'top-side-2',
  'wide-end',
  'mixed-rot-4',
  'cube-compact',
  'dual-side-wing',
];

const SURFACE_THEMES = [
  'desk-light',
  'desk-wood',
  'desk-slate',
  'floor-tile',
  'warehouse',
] as const;

const STRIP_PALETTES = [
  { body: '#f8fafc', seam: '#cbd5e1', plate: '#f1f5f9', cord: '#27272a' },
  { body: '#2a2f36', seam: '#1b1f24', plate: '#dce3ec', cord: '#18181b' },
  { body: '#dbe4ee', seam: '#94a3b8', plate: '#f8fafc', cord: '#334155' },
  { body: '#e7e5e4', seam: '#a8a29e', plate: '#fafaf9', cord: '#44403c' },
  { body: '#3f3f46', seam: '#18181b', plate: '#f4f4f5', cord: '#18181b' },
] as const;

const dailyCache = new Map<string, GeneratedDailyResult>();

function buildCandidate(
  rng: () => number,
  dateKey: string,
  forcedArch?: DailyArchetype
): { archetype: DailyArchetype; stage: StageDefinition } {
  const archetype = forcedArch ?? pick(rng, ARCHETYPE_LIST);
  const deskY = archetype === 'top-side-2' ? -0.88 : archetype === 'one-row-side' ? -0.78 : -0.74;
  const stripZ = 0.0;
  const chargersZ = 2.3;
  const devicesZ = -2.55;
  const theme = pick(rng, SURFACE_THEMES);
  const palette = pick(rng, STRIP_PALETTES);

  const sockets: SocketDefinition[] = [];
  let width = 5.2;
  let depth = 1.5;
  let stripDeskY = archetype === 'top-side-2'
    ? -0.88
    : archetype === 'cube-compact'
      ? -1.16
      : archetype === 'dual-side-wing'
        ? -0.84
        : archetype === 'one-row-side'
          ? -0.78
          : -0.74;
  let customObstacles: StageDefinition['strip']['obstacles'] | null = null;
  const adapters: AdapterDefinition[] = [];
  const devices: DeviceDefinition[] = [];
  let parMoves = 10;
  let rankThresholds = { S: 25_000, A: 42_000, B: 65_000 };

  if (archetype === 'one-row-side') {
    const pitch = randRange(rng, 0.78, 0.9);
    const sideCount = pick(rng, [1, 2]);
    const topCount = 3;
    const startX = -((topCount - 1) * pitch) / 2;
    for (let i = 0; i < topCount; i++) {
      sockets.push({
        id: `t-${i}`,
        label: `T${i + 1}`,
        type: 'ac',
        x: Number((startX + i * pitch).toFixed(2)),
        y: 0,
        z: stripZ,
        baseRotation: rng() < 0.25 ? 1 : 0,
        supports3Pin: i === 0 || rng() < 0.55,
      });
    }
    for (let i = 0; i < sideCount; i++) {
      sockets.push({
        id: `s-${i}`,
        label: `S${i + 1}`,
        type: 'ac',
        x: sideCount === 1 ? 0 : i === 0 ? -0.52 : 0.52,
        y: -0.36,
        z: -depth / 2,
        normal: { x: 0, y: 0, z: -1 },
        baseRotation: 0,
        supports3Pin: false,
      });
    }
    width = topCount * pitch + 2.0;
    adapters.push(
      rng() < 0.55
        ? createDualUsbACharger({
            id: 'ad-usb',
            homePosition: { x: 0.6, y: deskY, z: chargersZ },
            variant: pick(rng, ['white', 'black']),
            initialRotation: pick(rng, [0, 2]),
          })
        : createSlimDualUsbACharger({
            id: 'ad-usb',
            homePosition: { x: 0.6, y: deskY, z: chargersZ },
            variant: pick(rng, ['white', 'black']),
          })
    );
    if (rng() < 0.5) {
      adapters.push(
        create2Pto3PAdapter({
          id: 'conv-3p',
          homePosition: { x: -0.8, y: deskY, z: chargersZ },
          variant: pick(rng, ['white', 'black']),
        })
      );
    }
    devices.push(
      createLargeWallWart({
        id: 'lap-1',
        name: '大型AC1',
        shortName: '大型1',
        homePosition: { x: -2.2, y: deskY, z: devicesZ },
        width: randRange(rng, 1.24, 1.52),
      })
    );
    if (sideCount === 2) {
      devices.push(
        createLargeWallWart({
          id: 'lap-2',
          name: '大型AC2',
          shortName: '大型2',
          homePosition: { x: -0.85, y: deskY, z: devicesZ },
          width: randRange(rng, 1.18, 1.42),
        })
      );
    }
    devices.push(
      createGrounded3PinPlug({
        id: 'mon',
        name: '3Pプラグ',
        shortName: '3P',
        homePosition: { x: 0.25, y: deskY, z: devicesZ },
      })
    );
    devices.push(
      createPlain2PinPlug({
        id: 'p-1',
        name: '2Pプラグ1',
        shortName: '2P1',
        homePosition: { x: 1.0, y: deskY, z: devicesZ },
        color: pick(rng, ['#f4f4f5', '#27272a']),
      })
    );
    devices.push(
      createUsbACable({
        id: 'u-1',
        name: '白USB',
        shortName: '白USB',
        homePosition: { x: 1.72, y: deskY, z: devicesZ },
        variant: 'white',
        initialRotation: pick(rng, [0, 2]),
      })
    );
    devices.push(
      createUsbACable({
        id: 'u-2',
        name: '黒USB',
        shortName: '黒USB',
        homePosition: { x: 2.38, y: deskY, z: devicesZ },
        variant: 'black',
        initialRotation: pick(rng, [0, 2]),
      })
    );
    parMoves = 8;
    rankThresholds = { S: 18_000, A: 30_000, B: 48_000 };
  } else if (archetype === 'two-row') {
    const colGap = randRange(rng, 0.88, 1.02);
    const rowGap = randRange(rng, 0.88, 1.04);
    width = colGap * 2 + 2.1;
    depth = rowGap + 1.08;
    for (let r = 0; r < 2; r++) {
      for (let c = 0; c < 3; c++) {
        sockets.push({
          id: `r${r + 1}-${c + 1}`,
          label: `R${r + 1}C${c + 1}`,
          type: 'ac',
          x: Number(((c - 1) * colGap).toFixed(2)),
          y: 0,
          z: Number(((r === 0 ? 1 : -1) * (rowGap / 2)).toFixed(2)),
          baseRotation: (r + c) % 2 === 0 ? 0 : 1,
          supports3Pin: false,
        });
      }
    }
    adapters.push(
      create2Pto3PAdapter({
        id: 'conv-3p',
        homePosition: { x: -0.9, y: deskY, z: chargersZ },
        variant: pick(rng, ['white', 'black']),
      })
    );
    adapters.push(
      rng() < 0.6
        ? createDualUsbACharger({
            id: 'dual-usb',
            homePosition: { x: 0.9, y: deskY, z: chargersZ },
            variant: pick(rng, ['white', 'black']),
          })
        : createSlimDualUsbACharger({
            id: 'dual-usb',
            homePosition: { x: 0.9, y: deskY, z: chargersZ },
            variant: pick(rng, ['white', 'black']),
          })
    );
    devices.push(
      createLargeWallWart({
        id: 'lap-1',
        name: '大型AC1',
        shortName: '大型1',
        homePosition: { x: -2.45, y: deskY, z: devicesZ },
        width: randRange(rng, 1.22, 1.44),
      })
    );
    devices.push(
      createLargeWallWart({
        id: 'lap-2',
        name: '大型AC2',
        shortName: '大型2',
        homePosition: { x: -1.05, y: deskY, z: devicesZ },
        width: randRange(rng, 1.14, 1.34),
      })
    );
    devices.push(
      createGrounded3PinPlug({
        id: 'mon',
        name: '3Pプラグ',
        shortName: '3P',
        homePosition: { x: 0.1, y: deskY, z: devicesZ },
      })
    );
    devices.push(
      createPlain2PinPlug({
        id: 'p-1',
        name: '2Pプラグ1',
        shortName: '2P1',
        homePosition: { x: 0.85, y: deskY, z: devicesZ },
        color: '#f4f4f5',
      })
    );
    devices.push(
      createPlain2PinPlug({
        id: 'p-2',
        name: '2Pプラグ2',
        shortName: '2P2',
        homePosition: { x: 1.55, y: deskY, z: devicesZ },
        color: '#27272a',
      })
    );
    devices.push(
      createUsbACable({
        id: 'u-1',
        name: '白USB',
        shortName: '白USB',
        homePosition: { x: 2.25, y: deskY, z: devicesZ },
        variant: 'white',
        initialRotation: pick(rng, [0, 2]),
      })
    );
    devices.push(
      createUsbACable({
        id: 'u-2',
        name: '黒USB',
        shortName: '黒USB',
        homePosition: { x: 2.9, y: deskY, z: devicesZ },
        variant: 'black',
        initialRotation: pick(rng, [0, 2]),
      })
    );
    parMoves = 9;
    rankThresholds = { S: 22_000, A: 36_000, B: 56_000 };
  } else if (archetype === 'mini-triple') {
    const pitch = randRange(rng, 1.0, 1.18);
    width = pitch * 2 + 2.0;
    sockets.push(
      { id: 'ac-1', label: 'AC1', type: 'ac', x: -pitch, y: 0, z: stripZ, baseRotation: 0, supports3Pin: false },
      { id: 'ac-2', label: 'AC2', type: 'ac', x: 0, y: 0, z: stripZ, baseRotation: 0, supports3Pin: false },
      { id: 'ac-3', label: 'AC3', type: 'ac', x: pitch, y: 0, z: stripZ, baseRotation: 0, supports3Pin: true }
    );
    adapters.push(
      createCorner3WayTap({
        id: 'tap-w',
        homePosition: { x: -1.4, y: deskY, z: chargersZ },
        variant: 'white',
      })
    );
    adapters.push(
      createCorner3WayTap({
        id: 'tap-b',
        homePosition: { x: 0, y: deskY, z: chargersZ },
        variant: 'black',
      })
    );
    adapters.push(
      createSingleUsbACharger({
        id: 's-usb',
        homePosition: { x: 1.4, y: deskY, z: chargersZ },
        variant: pick(rng, ['white', 'black']),
      })
    );
    devices.push(
      createLargeWallWart({
        id: 'lap-1',
        name: '大型AC1',
        shortName: '大型1',
        homePosition: { x: -2.45, y: deskY, z: devicesZ },
        width: randRange(rng, 1.24, 1.5),
      })
    );
    devices.push(
      createLargeWallWart({
        id: 'lap-2',
        name: '大型AC2',
        shortName: '大型2',
        homePosition: { x: -1.0, y: deskY, z: devicesZ },
        width: randRange(rng, 1.16, 1.38),
      })
    );
    devices.push(
      createGrounded3PinPlug({
        id: 'mon',
        name: '3Pプラグ',
        shortName: '3P',
        homePosition: { x: 0.1, y: deskY, z: devicesZ },
      })
    );
    devices.push(
      createPlain2PinPlug({
        id: 'p-1',
        name: '2Pプラグ1',
        shortName: '2P1',
        homePosition: { x: 0.85, y: deskY, z: devicesZ },
        color: '#f4f4f5',
      })
    );
    devices.push(
      createPlain2PinPlug({
        id: 'p-2',
        name: '2Pプラグ2',
        shortName: '2P2',
        homePosition: { x: 1.55, y: deskY, z: devicesZ },
        color: '#27272a',
      })
    );
    devices.push(
      createPlain2PinPlug({
        id: 'p-3',
        name: '2Pプラグ3',
        shortName: '2P3',
        homePosition: { x: 2.25, y: deskY, z: devicesZ },
        color: '#f4f4f5',
      })
    );
    devices.push(
      createUsbACable({
        id: 'u-1',
        name: '白USB',
        shortName: '白USB',
        homePosition: { x: 2.9, y: deskY, z: devicesZ },
        variant: pick(rng, ['white', 'black']),
        initialRotation: pick(rng, [0, 2]),
      })
    );
    parMoves = 11;
    rankThresholds = { S: 32_000, A: 48_000, B: 68_000 };
  } else if (archetype === 'wide-end') {
    // 4 sockets split by a central rocker switch obstacle + wide-pitch right end
    const tightPitch = randRange(rng, 0.78, 0.88);
    const switchX = randRange(rng, 0.35, 0.52);
    width = 5.4;
    depth = 1.46;
    stripDeskY = -0.76;
    sockets.push(
      { id: 'w-0', label: 'AC1', type: 'ac', x: Number((-1.85).toFixed(2)), y: 0, z: stripZ, baseRotation: 0, supports3Pin: false },
      { id: 'w-1', label: 'AC2', type: 'ac', x: Number((-1.85 + tightPitch).toFixed(2)), y: 0, z: stripZ, baseRotation: rng() < 0.5 ? 1 : 0, supports3Pin: true },
      { id: 'w-2', label: 'AC3', type: 'ac', x: Number((-1.85 + tightPitch * 2).toFixed(2)), y: 0, z: stripZ, baseRotation: 0, supports3Pin: false },
      { id: 'w-3', label: 'AC4', type: 'ac', x: 1.52, y: 0, z: stripZ, baseRotation: rng() < 0.4 ? 1 : 0, supports3Pin: rng() < 0.5 },
      { id: 'u-port', label: 'USB-A', type: 'usb-a', x: 2.24, y: 0, z: stripZ, baseRotation: 0 }
    );
    customObstacles = [
      {
        id: 'center-switch',
        label: '中央スイッチ',
        box: {
          minX: switchX - 0.23,
          maxX: switchX + 0.23,
          minY: 0,
          maxY: 0.3,
          minZ: -0.38,
          maxZ: 0.38,
        },
      },
    ];
    adapters.push(
      rng() < 0.55
        ? createSingleUsbACharger({
            id: 's-usb',
            homePosition: { x: 0.6, y: stripDeskY, z: chargersZ },
            variant: pick(rng, ['white', 'black']),
          })
        : createSlimDualUsbACharger({
            id: 's-usb',
            homePosition: { x: 0.6, y: stripDeskY, z: chargersZ },
            variant: pick(rng, ['white', 'black']),
          })
    );
    if (rng() < 0.55) {
      adapters.push(
        create2Pto3PAdapter({
          id: 'conv-3p',
          homePosition: { x: -0.8, y: stripDeskY, z: chargersZ },
          variant: pick(rng, ['white', 'black']),
        })
      );
    }
    devices.push(
      createLargeWallWart({
        id: 'lap-1',
        name: '大型AC1',
        shortName: '大型1',
        homePosition: { x: -2.4, y: stripDeskY, z: devicesZ },
        width: randRange(rng, 1.32, 1.58),
      })
    );
    devices.push(
      createLargeWallWart({
        id: 'lap-2',
        name: '大型AC2',
        shortName: '大型2',
        homePosition: { x: -0.95, y: stripDeskY, z: devicesZ },
        width: randRange(rng, 1.18, 1.38),
      })
    );
    devices.push(
      createGrounded3PinPlug({
        id: 'mon',
        name: '3Pプラグ',
        shortName: '3P',
        homePosition: { x: 0.2, y: stripDeskY, z: devicesZ },
      })
    );
    devices.push(
      createUsbACable({
        id: 'u-1',
        name: '白USB',
        shortName: '白USB',
        homePosition: { x: 1.15, y: stripDeskY, z: devicesZ },
        variant: 'white',
        initialRotation: pick(rng, [0, 2]),
      })
    );
    devices.push(
      createUsbACable({
        id: 'u-2',
        name: '黒USB',
        shortName: '黒USB',
        homePosition: { x: 1.9, y: stripDeskY, z: devicesZ },
        variant: 'black',
        initialRotation: pick(rng, [0, 2]),
      })
    );
    parMoves = 9;
    rankThresholds = { S: 22_000, A: 36_000, B: 56_000 };
  } else if (archetype === 'mixed-rot-4') {
    // 4-slot inline strip with alternating 0°/90° base rotations + built-in USB-A bay
    const pitch = randRange(rng, 0.84, 0.96);
    const pattern = pick(rng, [
      [0, 1, 0, 1],
      [1, 0, 0, 1],
      [0, 1, 1, 0],
    ] as const);
    width = pitch * 3 + 3.0;
    depth = 1.48;
    stripDeskY = -0.74;
    const startX = -width / 2 + 1.15;
    for (let i = 0; i < 4; i++) {
      sockets.push({
        id: `m-${i}`,
        label: `AC${i + 1}`,
        type: 'ac',
        x: Number((startX + i * pitch).toFixed(2)),
        y: 0,
        z: stripZ,
        baseRotation: pattern[i],
        supports3Pin: i === 1 || (i === 3 && rng() < 0.5),
      });
    }
    const usbStartX = startX + 3 * pitch + 0.72;
    sockets.push(
      { id: 'usb-1', label: 'USB1', type: 'usb-a', x: Number(usbStartX.toFixed(2)), y: 0, z: stripZ, baseRotation: 0 },
      { id: 'usb-2', label: 'USB2', type: 'usb-a', x: Number((usbStartX + 0.56).toFixed(2)), y: 0, z: stripZ, baseRotation: 2 }
    );
    adapters.push(
      create2Pto3PAdapter({
        id: 'conv-3p',
        homePosition: { x: -0.7, y: stripDeskY, z: chargersZ },
        variant: pick(rng, ['white', 'black']),
      })
    );
    if (rng() < 0.65) {
      adapters.push(
        createCorner3WayTap({
          id: 'tap-1',
          homePosition: { x: 0.75, y: stripDeskY, z: chargersZ },
          variant: pick(rng, ['white', 'black']),
        })
      );
    }
    devices.push(
      createLargeWallWart({
        id: 'lap-1',
        name: '大型AC1',
        shortName: '大型1',
        homePosition: { x: -2.4, y: stripDeskY, z: devicesZ },
        width: randRange(rng, 1.28, 1.54),
      })
    );
    devices.push(
      createLargeWallWart({
        id: 'lap-2',
        name: '大型AC2',
        shortName: '大型2',
        homePosition: { x: -0.95, y: stripDeskY, z: devicesZ },
        width: randRange(rng, 1.16, 1.36),
      })
    );
    devices.push(
      createGrounded3PinPlug({
        id: 'mon',
        name: '3Pプラグ',
        shortName: '3P',
        homePosition: { x: 0.15, y: stripDeskY, z: devicesZ },
      })
    );
    devices.push(
      createPlain2PinPlug({
        id: 'p-1',
        name: '2Pプラグ1',
        shortName: '2P1',
        homePosition: { x: 0.9, y: stripDeskY, z: devicesZ },
        color: '#f4f4f5',
      })
    );
    devices.push(
      createUsbACable({
        id: 'u-1',
        name: '白USB',
        shortName: '白USB',
        homePosition: { x: 1.65, y: stripDeskY, z: devicesZ },
        variant: 'white',
        initialRotation: pick(rng, [0, 2]),
      })
    );
    devices.push(
      createUsbACable({
        id: 'u-2',
        name: '黒USB',
        shortName: '黒USB',
        homePosition: { x: 2.35, y: stripDeskY, z: devicesZ },
        variant: 'black',
        initialRotation: pick(rng, [0, 2]),
      })
    );
    parMoves = 8;
    rankThresholds = { S: 19_000, A: 32_000, B: 50_000 };
  } else if (archetype === 'cube-compact') {
    // Tight 3-face power cube: top, right side (-Z), and front side (+X facing camera)
    width = 1.88;
    depth = 1.48;
    stripDeskY = -0.96;
    const sideY = -0.44;
    sockets.push(
      { id: 'c-top', label: 'TOP', type: 'ac', x: 0.22, y: 0, z: 0, baseRotation: rng() < 0.5 ? 1 : 0, supports3Pin: false },
      { id: 'c-right', label: 'RIGHT', type: 'ac', x: 0.16, y: sideY, z: -depth / 2, normal: { x: 0, y: 0, z: -1 }, baseRotation: 0, supports3Pin: false },
      { id: 'c-front', label: 'FRONT', type: 'ac', x: width / 2, y: sideY, z: 0, normal: { x: 1, y: 0, z: 0 }, baseRotation: 0, supports3Pin: false }
    );
    customObstacles = [
      {
        id: 'cube-switch',
        label: '主電源スイッチ',
        box: {
          minX: -width / 2 + 0.14,
          maxX: -width / 2 + 0.52,
          minY: 0,
          maxY: 0.28,
          minZ: -0.34,
          maxZ: 0.34,
        },
      },
    ];
    adapters.push(
      createCorner3WayTap({
        id: 'tap-w',
        homePosition: { x: -1.5, y: stripDeskY, z: chargersZ },
        variant: 'white',
      })
    );
    adapters.push(
      create2Pto3PAdapter({
        id: 'conv-3p',
        homePosition: { x: -0.3, y: stripDeskY, z: chargersZ },
        variant: pick(rng, ['white', 'black']),
      })
    );
    adapters.push(
      createDualUsbACharger({
        id: 'dual-usb',
        homePosition: { x: 0.95, y: stripDeskY, z: chargersZ },
        variant: pick(rng, ['white', 'black']),
      })
    );
    devices.push(
      createLargeWallWart({
        id: 'lap-1',
        name: '大型AC1',
        shortName: '大型1',
        homePosition: { x: -2.35, y: stripDeskY, z: devicesZ },
        width: randRange(rng, 1.34, 1.56),
      })
    );
    devices.push(
      createLargeWallWart({
        id: 'lap-2',
        name: '大型AC2',
        shortName: '大型2',
        homePosition: { x: -0.95, y: stripDeskY, z: devicesZ },
        width: randRange(rng, 1.2, 1.38),
      })
    );
    devices.push(
      createGrounded3PinPlug({
        id: 'mon',
        name: '3Pプラグ',
        shortName: '3P',
        homePosition: { x: 0.15, y: stripDeskY, z: devicesZ },
      })
    );
    devices.push(
      createPlain2PinPlug({
        id: 'p-2',
        name: '黒2P',
        shortName: '黒2P',
        homePosition: { x: 0.95, y: stripDeskY, z: devicesZ },
        color: '#27272a',
      })
    );
    devices.push(
      createUsbACable({
        id: 'u-1',
        name: '白USB',
        shortName: '白USB',
        homePosition: { x: 1.75, y: stripDeskY, z: devicesZ },
        variant: 'white',
        initialRotation: pick(rng, [0, 2]),
      })
    );
    devices.push(
      createUsbACable({
        id: 'u-2',
        name: '黒USB',
        shortName: '黒USB',
        homePosition: { x: 2.45, y: stripDeskY, z: devicesZ },
        variant: 'black',
        initialRotation: pick(rng, [0, 2]),
      })
    );
    parMoves = 10;
    rankThresholds = { S: 30_000, A: 48_000, B: 68_000 };
  } else if (archetype === 'dual-side-wing') {
    // Slim long strip with sockets on top, right side (-Z), AND left side (+Z)
    const pitch = randRange(rng, 0.88, 1.04);
    width = pitch * 2 + 2.1;
    depth = 1.4;
    stripDeskY = -0.84;
    const sideY = -0.38;
    sockets.push(
      { id: 'd-t1', label: 'TOP1', type: 'ac', x: Number((-pitch * 0.45).toFixed(2)), y: 0, z: 0, baseRotation: rng() < 0.4 ? 1 : 0, supports3Pin: false },
      { id: 'd-t2', label: 'TOP2', type: 'ac', x: Number((pitch * 0.55).toFixed(2)), y: 0, z: 0, baseRotation: 0, supports3Pin: true },
      { id: 'd-r1', label: 'R1', type: 'ac', x: Number((-pitch * 0.45).toFixed(2)), y: sideY, z: -depth / 2, normal: { x: 0, y: 0, z: -1 }, baseRotation: 0, supports3Pin: false },
      { id: 'd-l1', label: 'L1', type: 'ac', x: Number((pitch * 0.55).toFixed(2)), y: sideY, z: depth / 2, normal: { x: 0, y: 0, z: 1 }, baseRotation: 0, supports3Pin: false }
    );
    adapters.push(
      createDualUsbACharger({
        id: 'ad-usb',
        homePosition: { x: -0.7, y: stripDeskY, z: chargersZ + 0.35 },
        variant: pick(rng, ['white', 'black']),
        initialRotation: pick(rng, [0, 2]),
      })
    );
    adapters.push(
      createCorner3WayTap({
        id: 'tap-w',
        homePosition: { x: 0.9, y: stripDeskY, z: chargersZ + 0.35 },
        variant: pick(rng, ['white', 'black']),
      })
    );
    devices.push(
      createLargeWallWart({
        id: 'lap-1',
        name: '大型AC1',
        shortName: '大型1',
        homePosition: { x: -2.4, y: stripDeskY, z: devicesZ },
        width: randRange(rng, 1.24, 1.48),
      })
    );
    devices.push(
      createLargeWallWart({
        id: 'lap-2',
        name: '大型AC2',
        shortName: '大型2',
        homePosition: { x: -0.95, y: stripDeskY, z: devicesZ },
        width: randRange(rng, 1.16, 1.34),
      })
    );
    devices.push(
      createGrounded3PinPlug({
        id: 'mon',
        name: '3Pプラグ',
        shortName: '3P',
        homePosition: { x: 0.15, y: stripDeskY, z: devicesZ },
      })
    );
    devices.push(
      createPlain2PinPlug({
        id: 'p-1',
        name: '白2P',
        shortName: '白2P',
        homePosition: { x: 0.9, y: stripDeskY, z: devicesZ },
        color: '#f4f4f5',
      })
    );
    devices.push(
      createPlain2PinPlug({
        id: 'p-2',
        name: '黒2P',
        shortName: '黒2P',
        homePosition: { x: 1.65, y: stripDeskY, z: devicesZ },
        color: '#27272a',
      })
    );
    devices.push(
      createUsbACable({
        id: 'u-1',
        name: '白USB',
        shortName: '白USB',
        homePosition: { x: 2.35, y: stripDeskY, z: devicesZ },
        variant: 'white',
        initialRotation: pick(rng, [0, 2]),
      })
    );
    devices.push(
      createUsbACable({
        id: 'u-2',
        name: '黒USB',
        shortName: '黒USB',
        homePosition: { x: 3.0, y: stripDeskY, z: devicesZ },
        variant: 'black',
        initialRotation: pick(rng, [0, 2]),
      })
    );
    parMoves = 10;
    rankThresholds = { S: 26_000, A: 42_000, B: 62_000 };
  } else {
    // top-side-2: orthogonal 2-outlet boss style
    const offsetX = randRange(rng, 0.38, 0.5);
    width = 3.1;
    depth = 1.48;
    sockets.push(
      { id: 'ac-top', label: 'AC上', type: 'ac', x: -offsetX, y: 0, z: stripZ, baseRotation: 0, supports3Pin: false },
      {
        id: 'ac-side',
        label: 'AC側面',
        type: 'ac',
        x: offsetX,
        y: -0.44,
        z: -depth / 2,
        normal: { x: 0, y: 0, z: -1 },
        baseRotation: 0,
        supports3Pin: false,
      }
    );
    adapters.push(
      createCorner3WayTap({
        id: 'tap-w',
        homePosition: { x: -1.65, y: deskY, z: chargersZ },
        variant: 'white',
      })
    );
    adapters.push(
      createCorner3WayTap({
        id: 'tap-b',
        homePosition: { x: -0.5, y: deskY, z: chargersZ },
        variant: 'black',
      })
    );
    adapters.push(
      create2Pto3PAdapter({
        id: 'conv-3p',
        homePosition: { x: 0.6, y: deskY, z: chargersZ },
        variant: pick(rng, ['white', 'black']),
      })
    );
    adapters.push(
      createSlimDualUsbACharger({
        id: 'slim-dual',
        homePosition: { x: 1.75, y: deskY, z: chargersZ },
        variant: pick(rng, ['white', 'black']),
        width: 0.76,
      })
    );
    devices.push(
      createLargeWallWart({
        id: 'lap-1',
        name: '大型AC1',
        shortName: '大型1',
        homePosition: { x: -2.6, y: deskY, z: devicesZ },
        width: randRange(rng, 1.24, 1.42),
      })
    );
    devices.push(
      createLargeWallWart({
        id: 'lap-2',
        name: '大型AC2',
        shortName: '大型2',
        homePosition: { x: -1.15, y: deskY, z: devicesZ },
        width: randRange(rng, 1.16, 1.28),
      })
    );
    devices.push(
      createGrounded3PinPlug({
        id: 'mon',
        name: '3Pプラグ',
        shortName: '3P',
        homePosition: { x: 0.0, y: deskY, z: devicesZ },
      })
    );
    devices.push(
      createPlain2PinPlug({
        id: 'p-1',
        name: '白2P',
        shortName: '白2P',
        homePosition: { x: 0.85, y: deskY, z: devicesZ },
        color: '#f4f4f5',
      })
    );
    devices.push(
      createPlain2PinPlug({
        id: 'p-2',
        name: '黒2P',
        shortName: '黒2P',
        homePosition: { x: 1.6, y: deskY, z: devicesZ },
        color: '#27272a',
      })
    );
    devices.push(
      createUsbACable({
        id: 'u-1',
        name: '白USB',
        shortName: '白USB',
        homePosition: { x: 2.35, y: deskY, z: devicesZ },
        variant: 'white',
        initialRotation: pick(rng, [0, 2]),
      })
    );
    devices.push(
      createUsbACable({
        id: 'u-2',
        name: '黒USB',
        shortName: '黒USB',
        homePosition: { x: 3.05, y: deskY, z: devicesZ },
        variant: 'black',
        initialRotation: pick(rng, [0, 2]),
      })
    );
    parMoves = 12;
    rankThresholds = { S: 38_000, A: 58_000, B: 80_000 };
  }

  return {
    archetype,
    stage: {
      id: `daily-${dateKey}`,
      number: 0,
      title: `デイリー ${dateKey}`,
      titleEn: `Daily ${dateKey}`,
      introLineJa: `📅 ${dateKey}`,
      introLineEn: `📅 ${dateKey}`,
      subtitle: '',
      hint: '',
      parMoves,
      rankThresholds,
      strip: {
        centerX: 0,
        centerZ: stripZ,
        width,
        height: Math.abs(stripDeskY),
        depth,
        bodyColor: palette.body,
        seamColor: palette.seam,
        plateColor: palette.plate,
        cordColor: palette.cord,
        surfaceTheme: theme,
        deskY: stripDeskY,
        sockets,
        obstacles: customObstacles ?? [
          {
            id: 'power-switch',
            label: '主電源スイッチ',
            box: {
              minX: -width / 2 + 0.16,
              maxX: -width / 2 + 0.62,
              minY: 0,
              maxY: 0.28,
              minZ: -0.34,
              maxZ: 0.34,
            },
          },
        ],
      },
      adapters,
      devices,
    },
  };
}

/**
 * Deterministically generate and solver-verify a hard Daily Challenge stage for `dateKey` (YYYY-MM-DD).
 * Cached in memory so switching dates is instant.
 */
export function generateDailyStage(dateKey: string): GeneratedDailyResult {
  const cached = dailyCache.get(dateKey);
  if (cached) return cached;

  const rng = createRng(`plug-em-all:${dateKey}`);
  const initialArch = pick(rng, ARCHETYPE_LIST);
  let fallback: GeneratedDailyResult | null = null;

  for (let tries = 1; tries <= 24; tries++) {
    const arch = tries <= 6 ? initialArch : pick(rng, ARCHETYPE_LIST);
    const { archetype, stage } = buildCandidate(rng, dateKey, arch);
    const res = analyzeStageSolutions(stage, { sampleCount: 0, maxSolutionsToStore: 0 });
    if (res.validSolutionCount > 0) {
      const candidate: GeneratedDailyResult = {
        dateKey,
        archetype,
        stage,
        validCount: res.validSolutionCount,
        patterns: res.uniqueSocketAssignmentCount,
        solutionRate: res.solutionRate,
        tries,
      };
      if (!fallback || candidate.solutionRate < fallback.solutionRate) {
        fallback = candidate;
      }
      if (res.uniqueSocketAssignmentCount >= 4 && res.solutionRate <= 0.18) {
        dailyCache.set(dateKey, candidate);
        return candidate;
      }
    }
  }

  if (fallback) {
    dailyCache.set(dateKey, fallback);
    return fallback;
  }

  // Deterministic guaranteed-solvable safety fallback
  const safeRng = createRng(`safe:${dateKey}`);
  const { archetype, stage } = buildCandidate(safeRng, dateKey, 'two-row');
  const res = analyzeStageSolutions(stage, { sampleCount: 0, maxSolutionsToStore: 0 });
  const result: GeneratedDailyResult = {
    dateKey,
    archetype,
    stage,
    validCount: res.validSolutionCount,
    patterns: res.uniqueSocketAssignmentCount,
    solutionRate: res.solutionRate,
    tries: 25,
  };
  dailyCache.set(dateKey, result);
  return result;
}
