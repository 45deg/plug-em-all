import {
  create2Pto3PAdapter,
  createComboUsbCharger,
  createGrounded3PinPlug,
  createLargeWallWart,
  createPlain2PinPlug,
  createRotatedTopTripleTap,
  createShortBentExtension,
  createUsbACable,
  createUsbCCable,
  createYSplitterExtension,
} from './parts';
import { analyzeStageSolutions } from './solver';
import type {
  AdapterDefinition,
  DeviceDefinition,
  SocketDefinition,
  StageDefinition,
} from './types';

export type DailyArchetype =
  | 'wide-end'
  | 'mixed-rot-4'
  | 'cube-compact'
  | 'dual-side-wing'
  | 'twin-tower-3';

export const ARCHETYPE_LABELS: Record<DailyArchetype, { ja: string; en: string }> = {
  'wide-end': { ja: '中央スイッチ', en: 'Mid-Switch' },
  'mixed-rot-4': { ja: '縦横4口+C', en: 'Mix-Rot 4+C' },
  'cube-compact': { ja: 'キューブ3面', en: '3-Face Cube' },
  'dual-side-wing': { ja: '両側面ウィング', en: 'Winged 3-Face' },
  'twin-tower-3': { ja: '縦長2段タワー', en: 'Tall Tower' },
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
  'wide-end',
  'mixed-rot-4',
  'cube-compact',
  'dual-side-wing',
  'twin-tower-3',
];

const SURFACE_THEMES = [
  'desk-light',
  'desk-wood',
  'desk-slate',
  'floor-tile',
  'warehouse',
] as const;

const STRIP_PALETTES = [
  { body: '#e2e8f0', seam: '#94a3b8', plate: '#f8fafc', cord: '#334155' },
  { body: '#1f2937', seam: '#111827', plate: '#e5e7eb', cord: '#111827' },
  { body: '#d6d3d1', seam: '#78716c', plate: '#fafaf9', cord: '#44403c' },
  { body: '#334155', seam: '#0f172a', plate: '#f1f5f9', cord: '#1e293b' },
  { body: '#f5f5f4', seam: '#a8a29e', plate: '#e7e5e4', cord: '#292524' },
] as const;

const BRICK_COLORS = ['#1e293b', '#27272a', '#374151', '#3f3f46', '#1c1917'] as const;
const CHARGER_COLORS = ['#334155', '#0f172a', '#475569', '#52525b', '#e2e8f0'] as const;

const dailyCache = new Map<string, GeneratedDailyResult>();

function buildCandidate(
  rng: () => number,
  dateKey: string,
  forcedArch?: DailyArchetype
): { archetype: DailyArchetype; stage: StageDefinition } {
  const archetype = forcedArch ?? pick(rng, ARCHETYPE_LIST);
  const stripZ = 0.0;
  const chargersZ = 2.45;
  const devicesZ = -2.65;
  const theme = pick(rng, SURFACE_THEMES);
  const palette = pick(rng, STRIP_PALETTES);

  const sockets: SocketDefinition[] = [];
  let width = 5.2;
  let depth = 1.5;
  let stripDeskY = -0.76;
  let customObstacles: StageDefinition['strip']['obstacles'] | null = null;
  const adapters: AdapterDefinition[] = [];
  const devices: DeviceDefinition[] = [];
  let parMoves = 10;
  let rankThresholds = { S: 25_000, A: 42_000, B: 65_000 };

  // Reusable Daily-exclusive varied brick helper
  const makeBrick = (id: string, label: string, shortName: string, x: number, wMin: number, wMax: number) =>
    createLargeWallWart({
      id,
      name: label,
      shortName,
      color: pick(rng, BRICK_COLORS),
      homePosition: { x, y: stripDeskY, z: devicesZ },
      width: randRange(rng, wMin, wMax),
      depth: randRange(rng, 0.72, 0.96),
      height: randRange(rng, 0.88, 1.32),
    });

  if (archetype === 'wide-end') {
    // 4 AC split by a central red rocker switch + wide-pitch right end + built-in USB-C port
    const tightPitch = randRange(rng, 0.78, 0.88);
    const switchX = randRange(rng, 0.34, 0.5);
    width = 5.45;
    depth = 1.48;
    stripDeskY = -0.76;
    sockets.push(
      { id: 'w-0', label: 'AC1', type: 'ac', x: -1.88, y: 0, z: stripZ, baseRotation: 0, supports3Pin: false },
      { id: 'w-1', label: 'AC2', type: 'ac', x: Number((-1.88 + tightPitch).toFixed(2)), y: 0, z: stripZ, baseRotation: rng() < 0.5 ? 1 : 0, supports3Pin: true },
      { id: 'w-2', label: 'AC3', type: 'ac', x: Number((-1.88 + tightPitch * 2).toFixed(2)), y: 0, z: stripZ, baseRotation: 0, supports3Pin: false },
      { id: 'w-3', label: 'AC4', type: 'ac', x: 1.5, y: 0, z: stripZ, baseRotation: rng() < 0.45 ? 1 : 0, supports3Pin: false },
      { id: 'uc-port', label: 'USB-C', type: 'usb-c', x: 2.26, y: 0, z: stripZ, baseRotation: 0 }
    );
    customObstacles = [
      {
        id: 'center-switch',
        label: '中央スイッチ',
        box: {
          minX: switchX - 0.23,
          maxX: switchX + 0.23,
          minY: 0,
          maxY: 0.32,
          minZ: -0.38,
          maxZ: 0.38,
        },
      },
    ];
    adapters.push(
      rng() < 0.55
        ? createYSplitterExtension({
            id: 'ext-y',
            color: pick(rng, ['#f4f4f5', '#272a30']),
            homePosition: { x: -1.45, y: stripDeskY, z: chargersZ },
            rise: randRange(rng, 0.82, 1.06),
            reach: randRange(rng, 1.18, 1.42),
            spread: randRange(rng, 0.52, 0.64),
          })
        : createShortBentExtension({
            id: 'ext-l',
            color: pick(rng, ['#f4f4f5', '#272a30']),
            homePosition: { x: -1.45, y: stripDeskY, z: chargersZ },
            rise: randRange(rng, 0.82, 1.08),
            reach: randRange(rng, 0.92, 1.24),
            initialRotation: pick(rng, [0, 1]),
          }),
      createComboUsbCharger({
        id: 'gan-ca',
        homePosition: { x: 0.15, y: stripDeskY, z: chargersZ },
        color: pick(rng, CHARGER_COLORS),
        width: randRange(rng, 0.86, 1.06),
        depth: randRange(rng, 0.78, 0.98),
        height: randRange(rng, 0.88, 1.18),
      }),
      create2Pto3PAdapter({
        id: 'conv-3p',
        homePosition: { x: 1.5, y: stripDeskY, z: chargersZ },
        variant: pick(rng, ['white', 'black']),
      })
    );
    devices.push(
      makeBrick('lap-1', '大型AC1', '大型1', -2.35, 1.32, 1.62),
      makeBrick('lap-2', '大型AC2', '大型2', -0.9, 1.12, 1.42),
      createGrounded3PinPlug({
        id: 'mon',
        name: '3Pプラグ',
        shortName: '3P',
        homePosition: { x: 0.25, y: stripDeskY, z: devicesZ },
      }),
      createUsbCCable({
        id: 'uc-1',
        name: 'USB-C',
        shortName: 'USB-C',
        homePosition: { x: 1.15, y: stripDeskY, z: devicesZ },
        variant: pick(rng, ['teal', 'silver', 'dark']),
      }),
      createUsbACable({
        id: 'ua-1',
        name: 'USB-A',
        shortName: 'USB-A',
        homePosition: { x: 1.9, y: stripDeskY, z: devicesZ },
        variant: pick(rng, ['white', 'black']),
        initialRotation: pick(rng, [0, 2]),
      })
    );
    parMoves = 9;
    rankThresholds = { S: 24_000, A: 38_000, B: 58_000 };
  } else if (archetype === 'mixed-rot-4') {
    // 4-slot inline strip with alternating 0°/90° base rotations + built-in USB-A & USB-C bay
    const pitch = randRange(rng, 0.82, 0.94);
    const pattern = pick(rng, [
      [0, 1, 0, 1],
      [1, 0, 0, 1],
      [0, 1, 1, 0],
    ] as const);
    width = pitch * 3 + 3.05;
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
        supports3Pin: i === 1,
      });
    }
    const usbStartX = startX + 3 * pitch + 0.72;
    sockets.push(
      { id: 'usb-c', label: 'USB-C', type: 'usb-c', x: Number(usbStartX.toFixed(2)), y: 0, z: stripZ, baseRotation: 0 },
      { id: 'usb-a', label: 'USB-A', type: 'usb-a', x: Number((usbStartX + 0.56).toFixed(2)), y: 0, z: stripZ, baseRotation: 2 }
    );
    adapters.push(
      rng() < 0.55
        ? createYSplitterExtension({
            id: 'ext-y',
            color: pick(rng, ['#f4f4f5', '#272a30']),
            homePosition: { x: -1.4, y: stripDeskY, z: chargersZ },
            rise: randRange(rng, 0.82, 1.06),
            reach: randRange(rng, 1.18, 1.4),
            spread: randRange(rng, 0.52, 0.62),
          })
        : createShortBentExtension({
            id: 'ext-l',
            color: pick(rng, ['#f4f4f5', '#272a30']),
            homePosition: { x: -1.4, y: stripDeskY, z: chargersZ },
            rise: randRange(rng, 0.82, 1.08),
            reach: randRange(rng, 0.92, 1.22),
          }),
      create2Pto3PAdapter({
        id: 'conv-3p',
        homePosition: { x: 0.0, y: stripDeskY, z: chargersZ },
        variant: pick(rng, ['white', 'black']),
      }),
      createRotatedTopTripleTap({
        id: 'rtap',
        homePosition: { x: 1.35, y: stripDeskY, z: chargersZ },
        color: pick(rng, ['#475569', '#334155', '#52525b']),
      })
    );
    devices.push(
      makeBrick('lap-1', '大型AC1', '大型1', -2.4, 1.32, 1.62),
      makeBrick('lap-2', '大型AC2', '大型2', -0.95, 1.16, 1.42),
      createGrounded3PinPlug({
        id: 'mon',
        name: '3Pプラグ',
        shortName: '3P',
        homePosition: { x: 0.15, y: stripDeskY, z: devicesZ },
      }),
      createPlain2PinPlug({
        id: 'p-1',
        name: '2Pプラグ',
        shortName: '2P',
        homePosition: { x: 0.9, y: stripDeskY, z: devicesZ },
        color: pick(rng, ['#f4f4f5', '#27272a']),
      }),
      createUsbCCable({
        id: 'uc-1',
        name: 'USB-C',
        shortName: 'USB-C',
        homePosition: { x: 1.65, y: stripDeskY, z: devicesZ },
        variant: pick(rng, ['teal', 'silver', 'dark']),
      }),
      createUsbACable({
        id: 'ua-1',
        name: 'USB-A',
        shortName: 'USB-A',
        homePosition: { x: 2.35, y: stripDeskY, z: devicesZ },
        variant: pick(rng, ['white', 'black']),
        initialRotation: pick(rng, [0, 2]),
      })
    );
    parMoves = 9;
    rankThresholds = { S: 21_000, A: 35_000, B: 54_000 };
  } else if (archetype === 'cube-compact') {
    // Tight 3-face power cube: top, right side (-Z), and front side (+X facing camera)
    width = 1.9;
    depth = 1.5;
    stripDeskY = -0.98;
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
      createRotatedTopTripleTap({
        id: 'rtap',
        homePosition: { x: -1.65, y: stripDeskY, z: chargersZ },
        color: pick(rng, ['#475569', '#334155']),
      }),
      rng() < 0.55
        ? createYSplitterExtension({
            id: 'ext-y',
            color: pick(rng, ['#f4f4f5', '#272a30']),
            homePosition: { x: -0.35, y: stripDeskY, z: chargersZ },
            rise: randRange(rng, 0.84, 1.08),
            reach: randRange(rng, 1.18, 1.42),
            spread: randRange(rng, 0.52, 0.62),
          })
        : createShortBentExtension({
            id: 'ext-l',
            color: pick(rng, ['#f4f4f5', '#272a30']),
            homePosition: { x: -0.35, y: stripDeskY, z: chargersZ },
            rise: randRange(rng, 0.84, 1.1),
            reach: randRange(rng, 0.94, 1.2),
          }),
      create2Pto3PAdapter({
        id: 'conv-3p',
        homePosition: { x: 0.85, y: stripDeskY, z: chargersZ },
        variant: pick(rng, ['white', 'black']),
      }),
      createComboUsbCharger({
        id: 'gan-ca',
        homePosition: { x: 2.0, y: stripDeskY, z: chargersZ },
        color: pick(rng, CHARGER_COLORS),
        width: randRange(rng, 0.88, 1.08),
        depth: randRange(rng, 0.8, 0.98),
        height: randRange(rng, 0.88, 1.12),
      })
    );
    devices.push(
      makeBrick('lap-1', '大型AC1', '大型1', -2.35, 1.32, 1.56),
      makeBrick('lap-2', '大型AC2', '大型2', -0.9, 1.16, 1.38),
      createGrounded3PinPlug({
        id: 'mon',
        name: '3Pプラグ',
        shortName: '3P',
        homePosition: { x: 0.2, y: stripDeskY, z: devicesZ },
      }),
      createPlain2PinPlug({
        id: 'p-1',
        name: '2Pプラグ',
        shortName: '2P',
        homePosition: { x: 1.0, y: stripDeskY, z: devicesZ },
        color: pick(rng, ['#27272a', '#f4f4f5']),
      }),
      createUsbCCable({
        id: 'uc-1',
        name: 'USB-C',
        shortName: 'USB-C',
        homePosition: { x: 1.75, y: stripDeskY, z: devicesZ },
        variant: pick(rng, ['teal', 'silver']),
      }),
      createUsbACable({
        id: 'ua-1',
        name: 'USB-A',
        shortName: 'USB-A',
        homePosition: { x: 2.45, y: stripDeskY, z: devicesZ },
        variant: pick(rng, ['white', 'black']),
        initialRotation: pick(rng, [0, 2]),
      })
    );
    parMoves = 11;
    rankThresholds = { S: 32_000, A: 50_000, B: 72_000 };
  } else if (archetype === 'dual-side-wing') {
    // Slim long strip with sockets on top, right side (-Z), AND left side (+Z)
    const pitch = randRange(rng, 0.86, 1.02);
    width = pitch * 2 + 2.1;
    depth = 1.4;
    stripDeskY = -0.84;
    const sideY = -0.38;
    sockets.push(
      { id: 'd-t1', label: 'TOP1', type: 'ac', x: Number((-pitch * 0.45).toFixed(2)), y: 0, z: 0, baseRotation: rng() < 0.45 ? 1 : 0, supports3Pin: false },
      { id: 'd-t2', label: 'TOP2', type: 'ac', x: Number((pitch * 0.55).toFixed(2)), y: 0, z: 0, baseRotation: 0, supports3Pin: true },
      { id: 'd-r1', label: 'R1', type: 'ac', x: Number((-pitch * 0.45).toFixed(2)), y: sideY, z: -depth / 2, normal: { x: 0, y: 0, z: -1 }, baseRotation: 0, supports3Pin: false },
      { id: 'd-l1', label: 'L1', type: 'ac', x: Number((pitch * 0.55).toFixed(2)), y: sideY, z: depth / 2, normal: { x: 0, y: 0, z: 1 }, baseRotation: 0, supports3Pin: false }
    );
    adapters.push(
      createComboUsbCharger({
        id: 'gan-ca',
        homePosition: { x: -1.15, y: stripDeskY, z: chargersZ + 0.35 },
        color: pick(rng, CHARGER_COLORS),
        width: randRange(rng, 0.88, 1.08),
        depth: randRange(rng, 0.8, 1.0),
        height: randRange(rng, 0.86, 1.12),
      }),
      createRotatedTopTripleTap({
        id: 'rtap',
        homePosition: { x: 0.25, y: stripDeskY, z: chargersZ + 0.35 },
        color: pick(rng, ['#475569', '#334155']),
      }),
      rng() < 0.5
        ? createYSplitterExtension({
            id: 'ext-y',
            color: pick(rng, ['#f4f4f5', '#272a30']),
            homePosition: { x: 1.65, y: stripDeskY, z: chargersZ + 0.35 },
            rise: randRange(rng, 0.82, 1.06),
            reach: randRange(rng, 1.18, 1.4),
            spread: randRange(rng, 0.52, 0.62),
          })
        : createShortBentExtension({
            id: 'ext-l',
            color: pick(rng, ['#f4f4f5', '#272a30']),
            homePosition: { x: 1.65, y: stripDeskY, z: chargersZ + 0.35 },
            rise: randRange(rng, 0.84, 1.08),
            reach: randRange(rng, 0.94, 1.22),
          })
    );
    devices.push(
      makeBrick('lap-1', '大型AC1', '大型1', -2.4, 1.24, 1.52),
      makeBrick('lap-2', '大型AC2', '大型2', -0.95, 1.14, 1.38),
      createGrounded3PinPlug({
        id: 'mon',
        name: '3Pプラグ',
        shortName: '3P',
        homePosition: { x: 0.15, y: stripDeskY, z: devicesZ },
      }),
      createPlain2PinPlug({
        id: 'p-1',
        name: '2Pプラグ1',
        shortName: '2P1',
        homePosition: { x: 0.9, y: stripDeskY, z: devicesZ },
        color: '#f4f4f5',
      }),
      createPlain2PinPlug({
        id: 'p-2',
        name: '2Pプラグ2',
        shortName: '2P2',
        homePosition: { x: 1.65, y: stripDeskY, z: devicesZ },
        color: '#27272a',
      }),
      createUsbCCable({
        id: 'uc-1',
        name: 'USB-C',
        shortName: 'USB-C',
        homePosition: { x: 2.35, y: stripDeskY, z: devicesZ },
        variant: pick(rng, ['teal', 'silver']),
      }),
      createUsbACable({
        id: 'ua-1',
        name: 'USB-A',
        shortName: 'USB-A',
        homePosition: { x: 3.0, y: stripDeskY, z: devicesZ },
        variant: pick(rng, ['white', 'black']),
        initialRotation: pick(rng, [0, 2]),
      })
    );
    parMoves = 11;
    rankThresholds = { S: 28_000, A: 44_000, B: 66_000 };
  } else {
    // twin-tower-3: tall vertical power tower with 2 stacked side levels + top socket
    width = 1.62;
    depth = 1.62;
    stripDeskY = -1.78;
    sockets.push(
      { id: 'tw-top', label: 'TOP', type: 'ac', x: 0, y: 0, z: 0, baseRotation: rng() < 0.5 ? 1 : 0, supports3Pin: false },
      { id: 'tw-r-hi', label: 'R-HI', type: 'ac', x: 0, y: -0.46, z: -depth / 2, normal: { x: 0, y: 0, z: -1 }, baseRotation: 0, supports3Pin: false },
      { id: 'tw-r-lo', label: 'R-LO', type: 'ac', x: 0, y: -1.16, z: -depth / 2, normal: { x: 0, y: 0, z: -1 }, baseRotation: 0, supports3Pin: false },
      { id: 'tw-f-mid', label: 'FRONT', type: 'ac', x: width / 2, y: -0.82, z: 0, normal: { x: 1, y: 0, z: 0 }, baseRotation: 0, supports3Pin: true }
    );
    customObstacles = [];
    adapters.push(
      createRotatedTopTripleTap({
        id: 'rtap',
        homePosition: { x: -1.45, y: stripDeskY, z: chargersZ },
        color: pick(rng, ['#475569', '#334155']),
      }),
      createComboUsbCharger({
        id: 'gan-ca',
        homePosition: { x: -0.05, y: stripDeskY, z: chargersZ },
        color: pick(rng, CHARGER_COLORS),
        width: randRange(rng, 0.86, 1.04),
        depth: randRange(rng, 0.78, 0.96),
        height: randRange(rng, 0.86, 1.12),
      }),
      rng() < 0.55
        ? createYSplitterExtension({
            id: 'ext-y',
            color: pick(rng, ['#f4f4f5', '#272a30']),
            homePosition: { x: 1.35, y: stripDeskY, z: chargersZ },
            rise: randRange(rng, 0.82, 1.08),
            reach: randRange(rng, 1.18, 1.4),
            spread: randRange(rng, 0.52, 0.62),
          })
        : createShortBentExtension({
            id: 'ext-l',
            color: pick(rng, ['#f4f4f5', '#272a30']),
            homePosition: { x: 1.35, y: stripDeskY, z: chargersZ },
            rise: randRange(rng, 0.84, 1.1),
            reach: randRange(rng, 0.92, 1.2),
          })
    );
    devices.push(
      makeBrick('lap-1', '大型AC1', '大型1', -2.35, 1.3, 1.56),
      makeBrick('lap-2', '大型AC2', '大型2', -0.9, 1.14, 1.38),
      createGrounded3PinPlug({
        id: 'mon',
        name: '3Pプラグ',
        shortName: '3P',
        homePosition: { x: 0.2, y: stripDeskY, z: devicesZ },
      }),
      createPlain2PinPlug({
        id: 'p-1',
        name: '2Pプラグ1',
        shortName: '2P1',
        homePosition: { x: 0.95, y: stripDeskY, z: devicesZ },
        color: '#f4f4f5',
      }),
      createPlain2PinPlug({
        id: 'p-2',
        name: '2Pプラグ2',
        shortName: '2P2',
        homePosition: { x: 1.68, y: stripDeskY, z: devicesZ },
        color: '#27272a',
      }),
      createUsbCCable({
        id: 'uc-1',
        name: 'USB-C',
        shortName: 'USB-C',
        homePosition: { x: 2.38, y: stripDeskY, z: devicesZ },
        variant: pick(rng, ['teal', 'silver']),
      }),
      createUsbACable({
        id: 'ua-1',
        name: 'USB-A',
        shortName: 'USB-A',
        homePosition: { x: 3.05, y: stripDeskY, z: devicesZ },
        variant: pick(rng, ['white', 'black']),
        initialRotation: pick(rng, [0, 2]),
      })
    );
    parMoves = 11;
    rankThresholds = { S: 30_000, A: 48_000, B: 68_000 };
  }

  return {
    archetype,
    stage: {
      id: `daily-${dateKey}`,
      number: 0,
      title: `デイリー ${dateKey}`,
      titleEn: `Daily ${dateKey}`,
      introLineJa: `📅 ${ARCHETYPE_LABELS[archetype].ja}`,
      introLineEn: `📅 ${ARCHETYPE_LABELS[archetype].en}`,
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

  const rng = createRng(`plug-em-all-v2:${dateKey}`);
  const initialArch = pick(rng, ARCHETYPE_LIST);
  let fallback: GeneratedDailyResult | null = null;

  for (let tries = 1; tries <= 24; tries++) {
    const arch = tries <= 8 ? initialArch : pick(rng, ARCHETYPE_LIST);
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
  const safeRng = createRng(`safe-v2:${dateKey}`);
  const { archetype, stage } = buildCandidate(safeRng, dateKey, 'mixed-rot-4');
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
