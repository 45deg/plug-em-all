import type { AdapterDefinition, DeviceDefinition, RotationStep, Vec3 } from './types';

export interface PartPlacementOptions {
  id: string;
  homePosition: Vec3;
  color?: string;
  accentColor?: string;
  initialRotation?: RotationStep;
}

/** Plain slim 2-pin AC plug (JIS Type A straight molded plug). */
export function createPlain2PinPlug(
  opts: PartPlacementOptions & { name?: string; shortName?: string }
): DeviceDefinition {
  const color = opts.color ?? '#f4f4f5';
  const isLight = color.toLowerCase().startsWith('#f') || color.toLowerCase().startsWith('#e');
  return {
    id: opts.id,
    name: opts.name ?? '2ピンプラグ',
    shortName: opts.shortName ?? '2P',
    icon: '💡',
    color,
    accentColor: opts.accentColor ?? (isLight ? '#d4d4d8' : '#3f3f46'),
    defaultMode: 'ac',
    homePosition: opts.homePosition,
    variants: {
      ac: {
        mode: 'ac',
        pinType: 'ac-2pin',
        label: '標準2ピンプラグ',
        allowedRotations: [0, 1, 2, 3],
        initialRotation: opts.initialRotation ?? 0,
        boxes: [
          { cx: 0, cy: 0.3, cz: -0.04, w: 0.44, h: 0.6, d: 0.4, part: 'body' },
          {
            cx: 0,
            cy: 0.72,
            cz: -0.04,
            w: 0.15,
            h: 0.26,
            d: 0.15,
            part: 'cable',
            color: isLight ? '#e5e7eb' : '#18181b',
          },
        ],
        cableExit: {
          x: 0,
          y: 0.84,
          z: -0.04,
          dirX: 0,
          dirY: 1,
          dirZ: 0,
          solidLength: 1.5,
          fadeLength: 0.75,
          radius: 0.042,
        },
      },
    },
  };
}

/** Bulky matte-black 2-pin wall-wart AC adapter with side-exit cable. */
export function createLargeWallWart(
  opts: PartPlacementOptions & { name?: string; shortName?: string; width?: number }
): DeviceDefinition {
  return {
    id: opts.id,
    name: opts.name ?? '大型ACアダプター',
    shortName: opts.shortName ?? '大型AC',
    icon: '🔌',
    color: opts.color ?? '#22262c',
    accentColor: opts.accentColor ?? '#3f4752',
    defaultMode: 'ac',
    homePosition: opts.homePosition,
    variants: {
      ac: {
        mode: 'ac',
        pinType: 'ac-2pin',
        label: '大型ACアダプター 2ピン',
        allowedRotations: [0, 1, 2, 3],
        initialRotation: opts.initialRotation ?? 0,
        boxes: [
          { cx: -0.1, cy: 0.56, cz: 0, w: opts.width ?? 1.24, h: 1.12, d: 0.84, part: 'body' },
          {
            cx: -0.1,
            cy: 0.42,
            cz: 0.52,
            w: 0.2,
            h: 0.2,
            d: 0.2,
            part: 'cable',
            color: '#18181b',
          },
        ],
        cableExit: {
          x: -0.1,
          y: 0.42,
          z: 0.62,
          dirX: 0,
          dirY: 0,
          dirZ: 1,
          solidLength: 1.65,
          fadeLength: 0.75,
          radius: 0.052,
        },
      },
    },
  };
}

/** Realistic matte-black 3-pin grounded PC plug (NEMA 5-15P). */
export function createGrounded3PinPlug(
  opts: PartPlacementOptions & { name?: string; shortName?: string }
): DeviceDefinition {
  return {
    id: opts.id,
    name: opts.name ?? '3ピン電源',
    shortName: opts.shortName ?? '3P',
    icon: '🖥️',
    color: opts.color ?? '#27272a',
    accentColor: opts.accentColor ?? '#52525b',
    defaultMode: 'ac',
    homePosition: opts.homePosition,
    variants: {
      ac: {
        mode: 'ac',
        pinType: 'ac-3pin',
        label: '3ピン標準プラグ',
        allowedRotations: [0, 1, 2, 3],
        initialRotation: opts.initialRotation ?? 0,
        boxes: [
          { cx: 0, cy: 0.46, cz: 0.05, w: 0.66, h: 0.92, d: 0.66, part: 'body' },
          {
            cx: 0,
            cy: 1.07,
            cz: -0.06,
            w: 0.2,
            h: 0.3,
            d: 0.2,
            part: 'cable',
            color: '#18181b',
          },
        ],
        cableExit: {
          x: 0,
          y: 1.21,
          z: -0.06,
          dirX: 0,
          dirY: 1,
          dirZ: 0,
          solidLength: 1.5,
          fadeLength: 0.75,
          radius: 0.064,
        },
      },
    },
  };
}

/** Tall smooth USB-A cable connector (white or matte-black). */
export function createUsbACable(
  opts: PartPlacementOptions & { name?: string; shortName?: string; variant?: 'white' | 'black' }
): DeviceDefinition {
  const isWhite = (opts.variant ?? 'white') === 'white';
  return {
    id: opts.id,
    name: opts.name ?? (isWhite ? '白USBケーブル' : '黒USBケーブル'),
    shortName: opts.shortName ?? 'USB',
    icon: isWhite ? '📱' : '🎧',
    color: opts.color ?? (isWhite ? '#f8fafc' : '#272a30'),
    accentColor: opts.accentColor ?? (isWhite ? '#e2e8f0' : '#3f444e'),
    defaultMode: 'usb-a',
    homePosition: opts.homePosition,
    variants: {
      'usb-a': {
        mode: 'usb-a',
        pinType: 'usb-a',
        label: isWhite ? '白USB-Aケーブル' : '黒USB-Aケーブル',
        allowedRotations: [0, 1, 2, 3],
        initialRotation: opts.initialRotation ?? 0,
        boxes: isWhite
          ? [
              { cx: 0, cy: 0.36, cz: 0, w: 0.22, h: 0.72, d: 0.38, part: 'body' },
              {
                cx: 0,
                cy: 0.85,
                cz: 0,
                w: 0.13,
                h: 0.28,
                d: 0.16,
                part: 'cable',
                color: '#e5e7eb',
              },
            ]
          : [
              { cx: 0, cy: 0.34, cz: 0, w: 0.21, h: 0.68, d: 0.36, part: 'body' },
              {
                cx: 0,
                cy: 0.81,
                cz: 0,
                w: 0.12,
                h: 0.26,
                d: 0.15,
                part: 'cable',
                color: '#18181b',
              },
            ],
        cableExit: isWhite
          ? {
              x: 0,
              y: 0.98,
              z: 0,
              dirX: 0,
              dirY: 1,
              dirZ: 0,
              solidLength: 1.45,
              fadeLength: 0.7,
              radius: 0.044,
            }
          : {
              x: 0,
              y: 0.94,
              z: 0,
              dirX: 0,
              dirY: 1,
              dirZ: 0,
              solidLength: 1.4,
              fadeLength: 0.7,
              radius: 0.042,
            },
      },
    },
  };
}

/** Single-port white or black AC-to-USB-A wall charger brick. */
export function createSingleUsbACharger(opts: {
  id: string;
  homePosition: Vec3;
  variant: 'white' | 'black';
  portBaseRotation?: RotationStep;
  initialRotation?: RotationStep;
  initialDeviceId?: string;
}): AdapterDefinition {
  const isWhite = opts.variant === 'white';
  return {
    id: opts.id,
    name: isWhite ? '白USB充電器' : '黒USB充電器',
    color: isWhite ? '#f8fafc' : '#272a30',
    accentColor: isWhite ? '#e2e8f0' : '#3f444e',
    pinType: 'ac-2pin',
    initialRotation: opts.initialRotation ?? 0,
    homePosition: opts.homePosition,
    boxes: isWhite
      ? [{ cx: 0.22, cy: 0.5, cz: 0, w: 1.12, h: 1.0, d: 0.84, part: 'body' }]
      : [{ cx: 0.21, cy: 0.43, cz: 0, w: 1.08, h: 0.86, d: 0.78, part: 'body' }],
    ports: [
      {
        id: 'usb-1',
        type: 'usb-a',
        localOffset: isWhite ? { x: 0.22, y: 1.0, z: 0 } : { x: 0.21, y: 0.86, z: 0 },
        baseRotation: opts.portBaseRotation ?? (isWhite ? 2 : 0),
        initialDeviceId: opts.initialDeviceId,
      },
    ],
  };
}

/** Compact 2-port AC-to-USB-A wall charger brick (hosts two USB-A cables side-by-side!). */
export function createDualUsbACharger(opts: {
  id: string;
  homePosition: Vec3;
  variant?: 'white' | 'black';
  initialRotation?: RotationStep;
  initialDeviceIds?: [string?, string?];
}): AdapterDefinition {
  const isWhite = (opts.variant ?? 'white') === 'white';
  return {
    id: opts.id,
    name: '2口USB充電器',
    color: isWhite ? '#f8fafc' : '#272a30',
    accentColor: isWhite ? '#e2e8f0' : '#3f444e',
    pinType: 'ac-2pin',
    initialRotation: opts.initialRotation ?? 0,
    homePosition: opts.homePosition,
    boxes: [{ cx: 0, cy: 0.46, cz: 0.14, w: 1.16, h: 0.92, d: 0.86, part: 'body' }],
    ports: [
      {
        id: 'usb-1',
        type: 'usb-a',
        localOffset: { x: -0.27, y: 0.92, z: 0.14 },
        baseRotation: 0,
        initialDeviceId: opts.initialDeviceIds?.[0],
      },
      {
        id: 'usb-2',
        type: 'usb-a',
        localOffset: { x: 0.27, y: 0.92, z: 0.14 },
        baseRotation: 2,
        initialDeviceId: opts.initialDeviceIds?.[1],
      },
    ],
  };
}

/** Narrow-width, deeper 2-port USB-A charger (ports stacked along Z so it fits tight X gaps). */
export function createSlimDualUsbACharger(opts: {
  id: string;
  homePosition: Vec3;
  variant?: 'white' | 'black';
  width?: number;
  initialRotation?: RotationStep;
}): AdapterDefinition {
  const isWhite = (opts.variant ?? 'black') === 'white';
  return {
    id: opts.id,
    name: 'スリム縦長2口充電器',
    color: isWhite ? '#f8fafc' : '#272a30',
    accentColor: isWhite ? '#e2e8f0' : '#3f444e',
    pinType: 'ac-2pin',
    initialRotation: opts.initialRotation ?? 0,
    homePosition: opts.homePosition,
    boxes: [{ cx: 0, cy: 0.48, cz: 0.12, w: opts.width ?? 0.76, h: 0.96, d: 1.18, part: 'body' }],
    ports: [
      { id: 'usb-1', type: 'usb-a', localOffset: { x: 0, y: 0.96, z: -0.16 }, baseRotation: 0 },
      { id: 'usb-2', type: 'usb-a', localOffset: { x: 0, y: 0.96, z: 0.4 }, baseRotation: 2 },
    ],
  };
}

/** Slim 1-port USB-A charger whose port faces sideways (+X). */
export function createSidePortUsbACharger(opts: {
  id: string;
  homePosition: Vec3;
  variant?: 'white' | 'black';
  initialRotation?: RotationStep;
}): AdapterDefinition {
  const isWhite = (opts.variant ?? 'white') === 'white';
  return {
    id: opts.id,
    name: '横出し1口充電器',
    color: isWhite ? '#f8fafc' : '#272a30',
    accentColor: isWhite ? '#e2e8f0' : '#3f444e',
    pinType: 'ac-2pin',
    initialRotation: opts.initialRotation ?? 0,
    homePosition: opts.homePosition,
    boxes: [{ cx: 0, cy: 0.36, cz: 0, w: 0.62, h: 0.72, d: 0.68, part: 'body' }],
    ports: [
      {
        id: 'usb-1',
        type: 'usb-a',
        localOffset: { x: 0.31, y: 0.36, z: 0 },
        normal: { x: 1, y: 0, z: 0 },
        baseRotation: 0,
      },
    ],
  };
}

/** Ultra-compact 1-port USB-A cube charger. */
export function createCompactCubeUsbACharger(opts: {
  id: string;
  homePosition: Vec3;
  variant?: 'white' | 'black';
  initialRotation?: RotationStep;
}): AdapterDefinition {
  const isWhite = (opts.variant ?? 'black') === 'white';
  return {
    id: opts.id,
    name: '小型キューブ充電器',
    color: isWhite ? '#f8fafc' : '#272a30',
    accentColor: isWhite ? '#e2e8f0' : '#3f444e',
    pinType: 'ac-2pin',
    initialRotation: opts.initialRotation ?? 0,
    homePosition: opts.homePosition,
    boxes: [{ cx: 0, cy: 0.34, cz: 0, w: 0.64, h: 0.68, d: 0.64, part: 'body' }],
    ports: [
      { id: 'usb-1', type: 'usb-a', localOffset: { x: 0, y: 0.68, z: 0 }, baseRotation: 0 },
    ],
  };
}

/** Compact 2-pin to 3-pin grounded AC conversion adapter (with green/yellow ground wire accent). */
export function create2Pto3PAdapter(opts: {
  id: string;
  homePosition: Vec3;
  variant?: 'white' | 'black';
  initialRotation?: RotationStep;
}): AdapterDefinition {
  const isWhite = (opts.variant ?? 'black') === 'white';
  return {
    id: opts.id,
    name: '2P-3P変換アダプター',
    color: isWhite ? '#f8fafc' : '#272a30',
    accentColor: '#eab308',
    pinType: 'ac-2pin',
    initialRotation: opts.initialRotation ?? 0,
    homePosition: opts.homePosition,
    boxes: [{ cx: 0, cy: 0.34, cz: 0, w: 0.78, h: 0.68, d: 0.72, part: 'body' }],
    ports: [
      {
        id: 'ac-3p',
        type: 'ac',
        localOffset: { x: 0, y: 0.68, z: 0 },
        baseRotation: 0,
        supports3Pin: true,
      },
    ],
  };
}

/** Classic compact 3-way AC triple tap (top + front + back 2-pin outlets for 3D daisy-chaining!). */
export function createCorner3WayTap(opts: {
  id: string;
  homePosition: Vec3;
  variant?: 'white' | 'black';
  initialRotation?: RotationStep;
}): AdapterDefinition {
  const isWhite = (opts.variant ?? 'white') === 'white';
  return {
    id: opts.id,
    name: '3個口トリプルタップ',
    color: isWhite ? '#f8fafc' : '#272a30',
    accentColor: isWhite ? '#cbd5e1' : '#3f444e',
    pinType: 'ac-2pin',
    initialRotation: opts.initialRotation ?? 0,
    homePosition: opts.homePosition,
    boxes: [{ cx: 0, cy: 0.36, cz: 0, w: 0.78, h: 0.72, d: 0.78, part: 'body' }],
    ports: [
      {
        id: 'ac-top',
        type: 'ac',
        localOffset: { x: 0, y: 0.72, z: 0 },
        normal: { x: 0, y: 1, z: 0 },
        baseRotation: 0,
        supports3Pin: false,
      },
      {
        id: 'ac-front',
        type: 'ac',
        localOffset: { x: 0, y: 0.36, z: 0.39 },
        normal: { x: 0, y: 0, z: 1 },
        baseRotation: 0,
        supports3Pin: false,
      },
      {
        id: 'ac-back',
        type: 'ac',
        localOffset: { x: 0, y: 0.36, z: -0.39 },
        normal: { x: 0, y: 0, z: -1 },
        baseRotation: 0,
        supports3Pin: false,
      },
    ],
  };
}
