import { createDShapeGroundHoleGeometry } from './powerStripBuilder';
import * as THREE from 'three';
import { getActiveVariant, resolveCableMetrics } from '../core/collision';
import { buildSocketBaseOrientation, orientationToQuaternion } from '../core/orientation';
import type {
  AdapterDefinition,
  AdapterPortDefinition,
  CableExit,
  DeviceDefinition,
  PinType,
  PortType,
} from '../core/types';

export type PlugHighlightMode = 'none' | 'hover' | 'selected' | 'conflict';

export interface PlugVisual {
  deviceId: string;
  mode: PortType;
  root: THREE.Group;
  restingHalfDepth: number;
  bodyMaterials: THREE.MeshStandardMaterial[];
  outlineGroup: THREE.Group;
  outlineMaterial: THREE.MeshBasicMaterial;
  prongsGroup: THREE.Group;
  cableGroup: THREE.Group;
  setCableCompact: (compact: boolean) => void;
  setHighlight: (mode: PlugHighlightMode, pulsePhase?: number) => void;
  dispose: () => void;
}

export interface AdapterVisual {
  adapterId: string;
  root: THREE.Group;
  restingHalfDepth: number;
  bodyMaterials: THREE.MeshStandardMaterial[];
  outlineGroup: THREE.Group;
  outlineMaterial: THREE.MeshBasicMaterial;
  prongsGroup: THREE.Group;
  portRingMats: Map<string, THREE.MeshBasicMaterial>;
  setHighlight: (mode: PlugHighlightMode, pulsePhase?: number) => void;
  dispose: () => void;
}

const OUTLINE_SCALE_HOVER = 1.05;
const OUTLINE_SCALE_SELECTED = 1.07;
const OUTLINE_SCALE_CONFLICT = 1.11;

let cachedFadeAlphaTexture: THREE.CanvasTexture | null = null;
const usbMarkTextureCache = new Map<string, THREE.CanvasTexture>();

function isLightColor(hex: string): boolean {
  const c = new THREE.Color(hex);
  return c.r * 0.299 + c.g * 0.587 + c.b * 0.114 > 0.65;
}

function getCableFadeAlphaMap(): THREE.CanvasTexture {
  if (cachedFadeAlphaTexture) return cachedFadeAlphaTexture;

  const canvas = document.createElement('canvas');
  canvas.width = 4;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 0, canvas.height);
  grad.addColorStop(0.0, '#000000');
  grad.addColorStop(1.0, '#ffffff');

  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  cachedFadeAlphaTexture = new THREE.CanvasTexture(canvas);
  cachedFadeAlphaTexture.needsUpdate = true;
  return cachedFadeAlphaTexture;
}

/** Draw the crisp USB-IF trident symbol onto a transparent CanvasTexture for one side of USB-A housings. */
function getUsbTridentTexture(strokeColor: string): THREE.CanvasTexture {
  const cached = usbMarkTextureCache.get(strokeColor);
  if (cached) return cached;

  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  ctx.strokeStyle = strokeColor;
  ctx.fillStyle = strokeColor;
  ctx.lineWidth = 10;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  const cx = 64;

  ctx.beginPath();
  ctx.arc(cx, 206, 17, 0, Math.PI * 2);
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(cx, 190);
  ctx.lineTo(cx, 54);
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(cx, 26);
  ctx.lineTo(cx - 18, 62);
  ctx.lineTo(cx + 18, 62);
  ctx.closePath();
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(cx, 162);
  ctx.quadraticCurveTo(cx - 32, 146, cx - 32, 118);
  ctx.lineTo(cx - 32, 102);
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(cx - 32, 92, 12, 0, Math.PI * 2);
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(cx, 134);
  ctx.quadraticCurveTo(cx + 32, 118, cx + 32, 90);
  ctx.lineTo(cx + 32, 78);
  ctx.stroke();

  ctx.fillRect(cx + 21, 60, 22, 22);

  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  usbMarkTextureCache.set(strokeColor, tex);
  return tex;
}

function createRoundedBoxGeometry(
  w: number,
  h: number,
  d: number,
  cornerRadius: number,
  bevelSize: number
): THREE.BufferGeometry {
  const b = Math.min(bevelSize, w * 0.16, h * 0.18, d * 0.16);
  const innerW = Math.max(0.02, w - 2 * b);
  const innerD = Math.max(0.02, d - 2 * b);
  const innerH = Math.max(0.02, h - 2 * b);
  const r = Math.min(cornerRadius, innerW * 0.45, innerD * 0.45);

  const hw = innerW / 2;
  const hd = innerD / 2;

  const shape = new THREE.Shape();
  shape.moveTo(-hw + r, -hd);
  shape.lineTo(hw - r, -hd);
  shape.quadraticCurveTo(hw, -hd, hw, -hd + r);
  shape.lineTo(hw, hd - r);
  shape.quadraticCurveTo(hw, hd, hw - r, hd);
  shape.lineTo(-hw + r, hd);
  shape.quadraticCurveTo(-hw, hd, -hw, hd - r);
  shape.lineTo(-hw, -hd + r);
  shape.quadraticCurveTo(-hw, -hd, -hw + r, -hd);

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: innerH,
    bevelEnabled: true,
    bevelThickness: b,
    bevelSize: b,
    bevelSegments: 2,
    curveSegments: 6,
  });

  geo.translate(0, 0, -innerH / 2);
  geo.rotateX(Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

function createTapered2PinBodyGeometry(w: number, h: number, d: number): THREE.BufferGeometry {
  const geo = createRoundedBoxGeometry(w, h, d, 0.06, 0.024);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i);
    const t = THREE.MathUtils.clamp((y + h / 2) / h, 0, 1);
    const scaleX = THREE.MathUtils.lerp(0.95, 0.62, t);
    const scaleZ = THREE.MathUtils.lerp(0.88, 0.62, t);
    pos.setX(i, pos.getX(i) * scaleX);
    pos.setZ(i, pos.getZ(i) * scaleZ);
  }
  pos.needsUpdate = true;
  geo.computeVertexNormals();
  return geo;
}

function createGrounded3PinBaseGeometry(w: number, h: number, d: number): THREE.BufferGeometry {
  const slabD = Math.min(d * 0.48, 0.32);
  const b = Math.min(0.026, w * 0.07, h * 0.07, slabD * 0.14);
  const innerW = Math.max(0.02, w - 2 * b);
  const innerD = Math.max(0.02, slabD - 2 * b);
  const innerH = Math.max(0.02, h - 2 * b);

  const hw = innerW / 2;
  const hd = innerD / 2;
  const r = 0.045;

  const shape = new THREE.Shape();
  shape.moveTo(-hw + r, -hd);
  shape.lineTo(hw - r, -hd);
  shape.quadraticCurveTo(hw, -hd, hw, -hd + r);
  shape.lineTo(hw, hd - r);
  shape.quadraticCurveTo(hw, hd, hw - r, hd);
  shape.lineTo(-hw + r, hd);
  shape.quadraticCurveTo(-hw, hd, -hw, hd - r);
  shape.lineTo(-hw, -hd + r);
  shape.quadraticCurveTo(-hw, -hd, -hw + r, -hd);

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: innerH,
    steps: 10,
    bevelEnabled: true,
    bevelThickness: b,
    bevelSize: b,
    bevelSegments: 2,
    curveSegments: 6,
  });

  geo.translate(0, 0, -innerH / 2);
  geo.rotateX(Math.PI / 2);

  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i);
    const t = THREE.MathUtils.clamp((y + h / 2) / h, 0, 1);
    if (t > 0.56) {
      const u = (t - 0.56) / 0.44;
      const pinch = Math.sin(u * Math.PI);
      const flare = Math.exp(-Math.pow((u - 0.88) / 0.2, 2));
      const sx = 1.0 - 0.12 * pinch + 0.07 * flare;
      const sz = 1.0 - 0.14 * pinch + 0.12 * flare;
      pos.setX(i, pos.getX(i) * sx);
      pos.setZ(i, pos.getZ(i) * sz);
    }
  }
  pos.needsUpdate = true;
  geo.computeVertexNormals();
  return geo;
}

function createGroundPinRidgeGeometry(ridgeRadius: number, ridgeLength: number): THREE.BufferGeometry {
  const geo = new THREE.CapsuleGeometry(
    ridgeRadius,
    Math.max(0.05, ridgeLength - ridgeRadius * 2),
    6,
    12
  );
  geo.translate(0, ridgeLength / 2, 0);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    if (pos.getY(i) < ridgeRadius) {
      pos.setY(i, 0);
    }
  }
  pos.needsUpdate = true;
  geo.computeVertexNormals();
  return geo;
}

function buildStraightFadingCable(
  device: DeviceDefinition,
  mode: PortType,
  isPlain2Pin: boolean,
  exit: CableExit,
  ownerData: Record<string, unknown>,
  bodyMaterials: THREE.MeshStandardMaterial[]
): THREE.Group {
  const { solidLength, fadeLength, radius } = resolveCableMetrics(exit);
  const visRadius = Math.max(radius * 0.86, mode === 'ac' ? 0.044 : 0.032);
  const dir = new THREE.Vector3(exit.dirX, exit.dirY, exit.dirZ).normalize();

  const group = new THREE.Group();
  group.position.set(exit.x, exit.y, exit.z);
  group.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
  group.userData = ownerData;

  const light = isLightColor(device.color);
  const cordColor = light ? 0xe5e7eb : 0x1c1f24;

  // 1. Solid opaque collidable cable segment (exact 1:1 visual match for collision zone!)
  if (solidLength > 0.01) {
    const solidGeo = new THREE.CylinderGeometry(visRadius * 0.96, visRadius, solidLength, 10, 1, false);
    if (isPlain2Pin) solidGeo.scale(1.32, 1, 0.56);
    solidGeo.translate(0, solidLength / 2, 0);

    const solidMat = new THREE.MeshStandardMaterial({
      color: cordColor,
      roughness: 0.72,
      metalness: 0.03,
    });
    bodyMaterials.push(solidMat);

    const solidMesh = new THREE.Mesh(solidGeo, solidMat);
    solidMesh.castShadow = true;
    solidMesh.receiveShadow = true;
    solidMesh.userData = ownerData;
    group.add(solidMesh);
  }

  // 2. Smooth fade-out tail beyond the collidable zone
  if (fadeLength > 0.01) {
    const fadeGeo = new THREE.CylinderGeometry(visRadius * 0.92, visRadius * 0.96, fadeLength, 10, 1, true);
    if (isPlain2Pin) fadeGeo.scale(1.32, 1, 0.56);
    fadeGeo.translate(0, solidLength + fadeLength / 2, 0);

    const fadeMat = new THREE.MeshStandardMaterial({
      color: cordColor,
      roughness: 0.72,
      transparent: true,
      alphaMap: getCableFadeAlphaMap(),
      depthWrite: false,
    });
    const fadeMesh = new THREE.Mesh(fadeGeo, fadeMat);
    fadeMesh.renderOrder = 2;
    fadeMesh.userData = ownerData;
    group.add(fadeMesh);
  }

  return group;
}

function createPartGeometry(
  box: { w: number; h: number; d: number; part: 'body' | 'cable' | 'accent' },
  pinType: PinType,
  exitDir: THREE.Vector3
): THREE.BufferGeometry {
  if (box.part === 'body') {
    if (pinType === 'ac-3pin') {
      return createGrounded3PinBaseGeometry(box.w, box.h, box.d);
    }
    if (pinType === 'usb-a') {
      return createRoundedBoxGeometry(box.w, box.h, box.d, 0.055, 0.02);
    }
    const isPlain2Pin = box.w < 0.6;
    if (isPlain2Pin) {
      return createTapered2PinBodyGeometry(box.w, box.h, box.d);
    }
    return createRoundedBoxGeometry(box.w, box.h, box.d, 0.14, 0.045);
  }

  const axisLen =
    Math.abs(exitDir.y) > 0.7 ? box.h : Math.abs(exitDir.z) > 0.7 ? box.d : box.w;
  const cross =
    Math.abs(exitDir.y) > 0.7
      ? Math.min(box.w, box.d)
      : Math.abs(exitDir.z) > 0.7
        ? Math.min(box.w, box.h)
        : Math.min(box.h, box.d);

  const boot = new THREE.CylinderGeometry(cross * 0.36, cross * 0.54, axisLen, 10, 1);
  const quat = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), exitDir);
  boot.applyQuaternion(quat);
  return boot;
}

function buildUsbMarkDecal(
  box: { cx: number; cy: number; cz: number; w: number; h: number; d: number },
  lightHousing: boolean,
  deviceId: string
): THREE.Mesh {
  const stroke = lightHousing ? '#64748b' : '#cbd5e1';
  const tex = getUsbTridentTexture(stroke);
  const mat = new THREE.MeshBasicMaterial({
    map: tex,
    transparent: true,
    depthWrite: false,
  });
  const planeW = box.d * 0.64;
  const planeH = Math.min(box.h * 0.66, planeW * 1.9);
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(planeW, planeH), mat);
  mesh.rotation.y = Math.PI / 2;
  mesh.position.set(box.cx + box.w / 2 + 0.005, box.cy, box.cz);
  mesh.userData = { kind: 'device', deviceId };
  return mesh;
}

function buildMetallicBlades(ownerData: Record<string, unknown>, includeGroundPin: boolean): THREE.Group {
  const group = new THREE.Group();
  const metalMat = new THREE.MeshStandardMaterial({
    color: 0xb8c4d0,
    roughness: 0.22,
    metalness: 0.86,
  });
  const holeDarkMat = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    roughness: 0.9,
  });

  const bladeZ = includeGroundPin ? -0.06 : 0;
  const bladeGeo = createRoundedBoxGeometry(0.04, 0.3, 0.165, 0.012, 0.008);
  const bladeHoleGeo = new THREE.CylinderGeometry(0.028, 0.028, 0.048, 8);
  bladeHoleGeo.rotateZ(Math.PI / 2);

  for (const xPos of [-0.145, 0.145]) {
    const blade = new THREE.Mesh(bladeGeo.clone(), metalMat);
    blade.position.set(xPos, -0.125, bladeZ);
    blade.userData = ownerData;
    group.add(blade);

    const tipHole = new THREE.Mesh(bladeHoleGeo.clone(), holeDarkMat);
    tipHole.position.set(xPos, -0.195, bladeZ);
    tipHole.userData = ownerData;
    group.add(tipHole);
  }

  if (includeGroundPin) {
    const chromeMat = new THREE.MeshStandardMaterial({
      color: 0xd1dae3,
      roughness: 0.18,
      metalness: 0.92,
    });
    const groundPin = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.054, 0.36, 12), chromeMat);
    groundPin.position.set(0, -0.155, 0.21);
    groundPin.userData = ownerData;

    const tipCap = new THREE.Mesh(new THREE.SphereGeometry(0.052, 10, 8), chromeMat);
    tipCap.position.set(0, -0.335, 0.21);
    tipCap.userData = ownerData;
    group.add(groundPin, tipCap);
  }

  return group;
}

/** Build a device plug visual (plain 2-pin, 3-pin grounded, wall-wart AC brick, or tall USB-A cable). */
export function buildPlugVisual(device: DeviceDefinition, mode: PortType): PlugVisual {
  const variant = getActiveVariant(device, mode);
  const root = new THREE.Group();
  root.rotation.order = 'XYZ';
  const ownerData = { kind: 'device', deviceId: device.id };
  root.userData = ownerData;

  const light = isLightColor(device.color);
  const bodyBoxDef = variant.boxes.find((b) => b.part === 'body');
  const isPlain2Pin = variant.pinType === 'ac-2pin' && Boolean(bodyBoxDef && bodyBoxDef.w < 0.6);
  const exitDir = new THREE.Vector3(
    variant.cableExit.dirX,
    variant.cableExit.dirY,
    variant.cableExit.dirZ
  ).normalize();

  const bodyMaterials: THREE.MeshStandardMaterial[] = [];
  const outlineGroup = new THREE.Group();
  const outlineMaterial = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
    side: THREE.BackSide,
  });
  outlineGroup.visible = false;
  root.add(outlineGroup);

  const outlineEntries: { mesh: THREE.Mesh }[] = [];
  let maxHalfDepth = 0.2;

  for (const box of variant.boxes) {
    const colorHex = box.color ?? device.color;
    const mat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(colorHex),
      roughness: box.part === 'cable' ? 0.72 : light ? 0.36 : 0.56,
      metalness: 0.04,
    });
    bodyMaterials.push(mat);

    const geo = createPartGeometry(box, variant.pinType, exitDir);
    const mesh = new THREE.Mesh(geo, mat);
    const meshZ = variant.pinType === 'ac-3pin' && box.part === 'body' ? -0.06 : box.cz;
    mesh.position.set(box.cx, box.cy, meshZ);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.userData = ownerData;
    root.add(mesh);

    maxHalfDepth = Math.max(maxHalfDepth, Math.abs(box.cz) + box.d / 2);

    if (box.part === 'body') {
      if (isPlain2Pin) {
        const flangeGeo = createRoundedBoxGeometry(box.w + 0.04, 0.09, box.d * 0.88, 0.045, 0.016);
        const flange = new THREE.Mesh(flangeGeo, mat);
        flange.position.set(box.cx, 0.045, box.cz);
        flange.castShadow = true;
        flange.userData = ownerData;
        root.add(flange);

        const outFlange = new THREE.Mesh(flangeGeo.clone(), outlineMaterial);
        outFlange.position.copy(flange.position);
        outFlange.scale.setScalar(OUTLINE_SCALE_SELECTED);
        outFlange.userData = { isOutline: true };
        outlineGroup.add(outFlange);
        outlineEntries.push({ mesh: outFlange });
      }

      if (variant.pinType === 'ac-3pin') {
        const ridgeRadius = 0.135;
        const ridgeLen = box.h * 0.64;
        const ridgeGeo = createGroundPinRidgeGeometry(ridgeRadius, ridgeLen);
        const ridge = new THREE.Mesh(ridgeGeo, mat);
        ridge.position.set(0, 0, 0.16);
        ridge.castShadow = true;
        ridge.receiveShadow = true;
        ridge.userData = ownerData;
        root.add(ridge);

        const bridgeGeo = new THREE.BoxGeometry(ridgeRadius * 1.98, ridgeLen - ridgeRadius, 0.18);
        const bridge = new THREE.Mesh(bridgeGeo, mat);
        bridge.position.set(0, (ridgeLen - ridgeRadius) / 2, 0.07);
        bridge.castShadow = true;
        bridge.userData = ownerData;
        root.add(bridge);

        const outRidge = new THREE.Mesh(ridgeGeo.clone(), outlineMaterial);
        outRidge.position.copy(ridge.position);
        outRidge.scale.setScalar(OUTLINE_SCALE_SELECTED);
        outRidge.userData = { isOutline: true };
        outlineGroup.add(outRidge);
        outlineEntries.push({ mesh: outRidge });
      }

      if (variant.pinType === 'usb-a') {
        root.add(buildUsbMarkDecal(box, light, device.id));

        // Slightly generous invisible grab-target collar around slim USB connectors
        // so clicking/dragging the USB connector never accidentally hits the host charger brick!
        const grabMat = new THREE.MeshBasicMaterial({
          transparent: true,
          opacity: 0,
          depthWrite: false,
        });
        const grabMesh = new THREE.Mesh(
          new THREE.BoxGeometry(box.w + 0.16, box.h + 0.16, box.d + 0.16),
          grabMat
        );
        grabMesh.position.set(box.cx, box.cy + 0.04, box.cz);
        grabMesh.userData = { ...ownerData, isUsbGrabTarget: true };
        root.add(grabMesh);
      }
    } else if (box.part === 'cable') {
      if (isPlain2Pin) {
        const ribMat = new THREE.MeshStandardMaterial({
          color: light ? 0xd4d4d8 : 0x18181b,
          roughness: 0.78,
        });
        for (const dy of [-0.075, -0.025, 0.025, 0.075]) {
          const rib = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.024, 0.12), ribMat);
          rib.position.set(box.cx, box.cy + dy, box.cz);
          rib.userData = ownerData;
          root.add(rib);
        }
      }

      if (variant.pinType === 'ac-3pin') {
        const ringMat = new THREE.MeshStandardMaterial({
          color: 0x14161a,
          roughness: 0.85,
        });
        for (const rs of [
          { dy: -0.09, r: 0.125 },
          { dy: 0.0, r: 0.11 },
          { dy: 0.09, r: 0.095 },
        ]) {
          const ring = new THREE.Mesh(new THREE.CylinderGeometry(rs.r, rs.r, 0.045, 14), ringMat);
          ring.position.set(box.cx, box.cy + rs.dy, box.cz);
          ring.userData = ownerData;
          root.add(ring);
        }
      }
    }

    const outMesh = new THREE.Mesh(geo.clone(), outlineMaterial);
    outMesh.position.set(box.cx, box.cy, meshZ);
    outMesh.scale.setScalar(OUTLINE_SCALE_SELECTED);
    outMesh.userData = { isOutline: true };
    outlineGroup.add(outMesh);
    outlineEntries.push({ mesh: outMesh });
  }

  // Metallic Prongs / USB-A Metal Shell underneath y = 0
  let prongsGroup: THREE.Group;
  if (variant.pinType === 'ac-2pin' || variant.pinType === 'ac-3pin') {
    prongsGroup = buildMetallicBlades(ownerData, variant.pinType === 'ac-3pin');
  } else {
    prongsGroup = new THREE.Group();
    const metalMat = new THREE.MeshStandardMaterial({
      color: 0xb8c4d0,
      roughness: 0.22,
      metalness: 0.86,
    });
    const holeDarkMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.9 });

    if (variant.pinType === 'usb-a') {
      const shellW = 0.14;
      const shellH = 0.34;
      const shellD = 0.34;
      const shroud = new THREE.Mesh(new THREE.BoxGeometry(shellW, shellH, shellD), metalMat);
      shroud.position.set(0, -shellH / 2, 0);
      shroud.userData = ownerData;
      prongsGroup.add(shroud);

      for (const zOff of [-0.085, 0.085]) {
        const hole = new THREE.Mesh(new THREE.BoxGeometry(shellW + 0.014, 0.076, 0.076), holeDarkMat);
        hole.position.set(0, -0.16, zOff);
        hole.userData = ownerData;
        prongsGroup.add(hole);
      }

      const tongueMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.45 });
      const plugTongue = new THREE.Mesh(new THREE.BoxGeometry(0.055, shellH - 0.03, 0.28), tongueMat);
      plugTongue.position.set(0.042, -shellH / 2 - 0.006, 0);
      plugTongue.userData = ownerData;
      prongsGroup.add(plugTongue);
    } else {
      const usbCTip = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.22, 0.2), metalMat);
      usbCTip.position.set(0, -0.11, 0);
      usbCTip.userData = ownerData;
      prongsGroup.add(usbCTip);
    }
  }
  root.add(prongsGroup);

  const cableGroup = buildStraightFadingCable(
    device,
    mode,
    isPlain2Pin,
    variant.cableExit,
    ownerData,
    bodyMaterials
  );
  root.add(cableGroup);

  const setCableCompact = (compact: boolean): void => {
    cableGroup.scale.set(1, compact ? 0.22 : 1, 1);
  };

  const setHighlight = (highlightMode: PlugHighlightMode, pulsePhase = 0): void => {
    if (highlightMode === 'none') {
      outlineGroup.visible = false;
      for (const m of bodyMaterials) {
        m.emissive.setHex(0x000000);
        m.emissiveIntensity = 0;
      }
      return;
    }
    outlineGroup.visible = true;
    if (highlightMode === 'hover') {
      outlineMaterial.color.setHex(light ? 0x0284c7 : 0x7dd3fc);
      for (const o of outlineEntries) o.mesh.scale.setScalar(OUTLINE_SCALE_HOVER);
      for (const m of bodyMaterials) {
        m.emissive.setHex(light ? 0x0284c7 : 0x0ea5e9);
        m.emissiveIntensity = light ? 0.24 : 0.08;
      }
    } else if (highlightMode === 'selected') {
      outlineMaterial.color.setHex(light ? 0x0369a1 : 0x38bdf8);
      for (const o of outlineEntries) o.mesh.scale.setScalar(OUTLINE_SCALE_SELECTED);
      for (const m of bodyMaterials) {
        m.emissive.setHex(light ? 0x0284c7 : 0x0ea5e9);
        m.emissiveIntensity = light ? 0.34 : 0.14;
      }
    } else {
      outlineMaterial.color.setHex(0xef4444);
      const pulse = 0.5 + 0.5 * Math.sin(pulsePhase * 10);
      const scale = OUTLINE_SCALE_CONFLICT + pulse * 0.03;
      for (const o of outlineEntries) o.mesh.scale.setScalar(scale);
      for (const m of bodyMaterials) {
        m.emissive.setHex(0xdc2626);
        m.emissiveIntensity = 0.22 + pulse * 0.26;
      }
    }
  };

  const dispose = (): void => {
    root.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.geometry.dispose();
        if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
        else obj.material.dispose();
      }
    });
  };

  return {
    deviceId: device.id,
    mode,
    root,
    restingHalfDepth: maxHalfDepth,
    bodyMaterials,
    outlineGroup,
    outlineMaterial,
    prongsGroup,
    cableGroup,
    setCableCompact,
    setHighlight,
    dispose,
  };
}

function buildAdapterPortVisual(
  port: AdapterPortDefinition,
  lightBrick: boolean,
  ownerData: Record<string, unknown>,
  compactPlate = false
): { group: THREE.Group; ringMat: THREE.MeshBasicMaterial; plateMat?: THREE.MeshStandardMaterial } {
  const portGroup = new THREE.Group();
  portGroup.position.set(port.localOffset.x, port.localOffset.y, port.localOffset.z);
  const baseOri = buildSocketBaseOrientation(port.normal ?? { x: 0, y: 1, z: 0 }, port.baseRotation ?? 0);
  portGroup.quaternion.copy(orientationToQuaternion(baseOri));

  const slotDarkMat = new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.9 });
  let ringInner = 0.22;
  let ringOuter = 0.3;
  let plateMat: THREE.MeshStandardMaterial | undefined;

  if (port.type === 'usb-a') {
    const rimMat = new THREE.MeshStandardMaterial({
      color: 0x94a3b8,
      roughness: 0.28,
      metalness: 0.8,
    });
    const rim = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.032, 0.42), rimMat);
    rim.position.y = 0.008;
    rim.userData = ownerData;
    portGroup.add(rim);

    const cavity = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.036, 0.36), slotDarkMat);
    cavity.position.y = 0.011;
    cavity.userData = ownerData;
    portGroup.add(cavity);

    const tongueMat = new THREE.MeshStandardMaterial({
      color: lightBrick ? 0x64748b : 0x2563eb,
      roughness: 0.45,
    });
    const tongue = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.04, 0.3), tongueMat);
    tongue.position.set(-0.048, 0.013, 0);
    tongue.userData = ownerData;
    portGroup.add(tongue);
  } else if (port.type === 'usb-c') {
    const rimMat = new THREE.MeshStandardMaterial({
      color: 0x94a3b8,
      roughness: 0.25,
      metalness: 0.82,
    });
    const rim = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.03, 0.3), rimMat);
    rim.position.y = 0.008;
    rim.userData = ownerData;
    portGroup.add(rim);

    const cavity = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.034, 0.24), slotDarkMat);
    cavity.position.y = 0.011;
    cavity.userData = ownerData;
    portGroup.add(cavity);
    ringInner = 0.18;
    ringOuter = 0.25;
  } else {
    // Realistic AC female outlet (2-pin or grounded 3-pin!)
    const hasGround = port.supports3Pin !== false;
    plateMat = new THREE.MeshStandardMaterial({
      color: lightBrick ? 0xe2e8f0 : 0x333740,
      roughness: 0.55,
    });
    if (!compactPlate) {
      const plateSize = hasGround ? 0.64 : 0.54;
      const plate = new THREE.Mesh(new THREE.BoxGeometry(plateSize, 0.02, plateSize), plateMat);
      plate.position.y = 0.004;
      plate.userData = ownerData;
      portGroup.add(plate);
    }

    const slotZ = hasGround ? -0.06 : 0;
    const bladeSlotGeo = new THREE.BoxGeometry(0.06, 0.028, 0.22);
    for (const xPos of [-0.145, 0.145]) {
      const slot = new THREE.Mesh(bladeSlotGeo.clone(), slotDarkMat);
      slot.position.set(xPos, 0.008, slotZ);
      slot.userData = ownerData;
      portGroup.add(slot);
    }

    if (hasGround) {
      const groundHole = new THREE.Mesh(createDShapeGroundHoleGeometry(0.068, 0.028), slotDarkMat);
      groundHole.position.set(0, 0.008, 0.21);
      groundHole.userData = ownerData;
      portGroup.add(groundHole);
    }
    ringInner = compactPlate ? 0.24 : 0.36;
    ringOuter = compactPlate ? 0.32 : 0.46;
  }

  const ringGeo = new THREE.RingGeometry(ringInner, ringOuter, 4);
  ringGeo.rotateX(-Math.PI / 2);
  ringGeo.rotateY(Math.PI / 4);
  const ringMat = new THREE.MeshBasicMaterial({
    color: 0x22c55e,
    transparent: true,
    opacity: 0,
    depthWrite: false,
  });
  const ringMesh = new THREE.Mesh(ringGeo, ringMat);
  ringMesh.position.y = 0.026;
  ringMesh.userData = { isOutline: true };
  portGroup.add(ringMesh);

  return { group: portGroup, ringMat, plateMat };
}

/**
 * Build a reusable AC adapter brick (1-port or multi-port USB/AC) with realistic recessed ports,
 * per-port snap highlight rings, metallic AC blades, and dynamic outline!
 */
export function buildAdapterVisual(adapter: AdapterDefinition): AdapterVisual {
  const root = new THREE.Group();
  root.rotation.order = 'XYZ';
  const ownerData = { kind: 'adapter', adapterId: adapter.id };
  root.userData = ownerData;

  const light = isLightColor(adapter.color);
  const bodyMaterials: THREE.MeshStandardMaterial[] = [];
  const outlineGroup = new THREE.Group();
  const outlineMaterial = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
    side: THREE.BackSide,
  });
  outlineGroup.visible = false;
  root.add(outlineGroup);

  const outlineEntries: { mesh: THREE.Mesh }[] = [];
  let maxHalfDepth = 0.4;

  const isExtensionCord =
    adapter.boxes.some((b) => b.part === 'cable') &&
    adapter.ports.length >= 1 &&
    adapter.ports.every((p) => p.type === 'ac');

  for (const box of adapter.boxes) {
    if (isExtensionCord && box.part === 'cable') {
      continue; // rendered below as smooth curved TubeGeometry cords
    }
    const isCable = box.part === 'cable';
    const mat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(box.color ?? (isCable ? '#18181b' : adapter.color)),
      roughness: isCable ? 0.72 : light ? 0.36 : 0.56,
      metalness: 0.04,
    });
    bodyMaterials.push(mat);

    let geo: THREE.BufferGeometry;
    if (isExtensionCord && box.part === 'body') {
      const isMalePlug = Math.abs(box.cx) < 0.05 && Math.abs(box.cz) < 0.05;
      const isFemaleHead = box.cz > 0.6;
      if (isMalePlug) {
        geo = createTapered2PinBodyGeometry(box.w, box.h, box.d);
      } else if (isFemaleHead) {
        geo = createTapered2PinBodyGeometry(box.w, box.d, box.h);
        geo.rotateX(-Math.PI / 2);
      } else {
        geo = createRoundedBoxGeometry(box.w, box.h, box.d, 0.1, 0.032);
      }
    } else if (isCable) {
      geo = createRoundedBoxGeometry(box.w, box.h, box.d, 0.045, 0.015);
    } else {
      geo = createRoundedBoxGeometry(box.w, box.h, box.d, 0.14, 0.045);
    }
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(box.cx, box.cy, box.cz);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.userData = ownerData;
    root.add(mesh);

    maxHalfDepth = Math.max(maxHalfDepth, Math.abs(box.cz) + box.d / 2);

    const outMesh = new THREE.Mesh(geo.clone(), outlineMaterial);
    outMesh.position.set(box.cx, box.cy, box.cz);
    outMesh.scale.setScalar(OUTLINE_SCALE_SELECTED);
    outMesh.userData = { isOutline: true };
    outlineGroup.add(outMesh);
    outlineEntries.push({ mesh: outMesh });
  }

  // Smooth curved molded cord(s) + ribbed strain-relief boots for short extension cords & Y-splitters
  if (isExtensionCord) {
    const cordMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(adapter.color),
      roughness: light ? 0.48 : 0.62,
      metalness: 0.02,
    });
    bodyMaterials.push(cordMat);

    const addCordTube = (points: THREE.Vector3[], radius: number): void => {
      const curve = new THREE.CatmullRomCurve3(points);
      const tubeGeo = new THREE.TubeGeometry(curve, 20, radius, 10, false);
      const tube = new THREE.Mesh(tubeGeo, cordMat);
      tube.castShadow = true;
      tube.receiveShadow = true;
      tube.userData = ownerData;
      root.add(tube);

      const outTube = new THREE.Mesh(tubeGeo.clone(), outlineMaterial);
      outTube.scale.setScalar(1.0);
      outTube.userData = { isOutline: true };
      outlineGroup.add(outTube);
      outlineEntries.push({ mesh: outTube });
    };

    const addRibs = (pos: THREE.Vector3, axis: 'y' | 'z', count: number): void => {
      const ribMat = new THREE.MeshStandardMaterial({
        color: light ? 0xdbe2ea : 0x18181b,
        roughness: 0.65,
      });
      for (let i = 0; i < count; i++) {
        const offset = i * 0.065;
        const geo =
          axis === 'y'
            ? new THREE.CylinderGeometry(0.095 - i * 0.006, 0.1 - i * 0.006, 0.036, 10)
            : new THREE.CylinderGeometry(0.095 - i * 0.006, 0.1 - i * 0.006, 0.036, 10);
        if (axis === 'z') geo.rotateX(Math.PI / 2);
        const rib = new THREE.Mesh(geo, ribMat);
        rib.position.set(
          pos.x,
          pos.y + (axis === 'y' ? offset : 0),
          pos.z + (axis === 'z' ? -offset : 0)
        );
        rib.userData = ownerData;
        root.add(rib);
      }
    };

    const plugBox = adapter.boxes.find((b) => b.part === 'body' && Math.abs(b.cx) < 0.05 && Math.abs(b.cz) < 0.05);
    const plugTopY = plugBox ? plugBox.cy + plugBox.h / 2 : 0.6;
    const plugTop = new THREE.Vector3(0, plugTopY - 0.02, 0);
    addRibs(new THREE.Vector3(0, plugTopY + 0.02, 0), 'y', 3);

    if (adapter.ports.length === 1) {
      const p = adapter.ports[0].localOffset;
      const headBox = adapter.boxes.find((b) => b.part === 'body' && b.cz > 0.6);
      const headDepth = headBox ? headBox.d : 0.6;
      const headBackZ = p.z - headDepth;
      const pts = [
        plugTop,
        new THREE.Vector3(0, Math.max(plugTopY + 0.08, p.y * 0.85), 0.04),
        new THREE.Vector3(0, p.y, Math.max(0.22, headBackZ * 0.45)),
        new THREE.Vector3(p.x, p.y, headBackZ + 0.04),
      ];
      addCordTube(pts, 0.068);
      addRibs(new THREE.Vector3(p.x, p.y, headBackZ + 0.02), 'z', 3);
    } else {
      // Y-splitter: stem from male plug to hub, then two curved arms to each female head
      const hubBox = adapter.boxes.find((b) => b.part === 'body' && b.cz > 0.1 && Math.abs(b.cx) < 0.05);
      const hub = hubBox
        ? new THREE.Vector3(hubBox.cx, hubBox.cy, hubBox.cz)
        : new THREE.Vector3(0, adapter.ports[0].localOffset.y, 0.55);
      const hubBackZ = hubBox ? hub.z - hubBox.d / 2 : hub.z - 0.2;
      const hubFrontZ = hubBox ? hub.z + hubBox.d / 2 : hub.z + 0.2;

      addCordTube(
        [
          plugTop,
          new THREE.Vector3(0, Math.max(plugTopY + 0.08, hub.y * 0.85), hubBackZ * 0.35),
          new THREE.Vector3(0, hub.y, hubBackZ + 0.03),
        ],
        0.068
      );

      for (const port of adapter.ports) {
        const p = port.localOffset;
        const headBox = adapter.boxes.find(
          (b) => b.part === 'body' && b.cz > 0.6 && Math.abs(b.cx - p.x) < 0.1
        );
        const headDepth = headBox ? headBox.d : 0.6;
        const headBackZ = p.z - headDepth;
        const sx = Math.sign(p.x) || 1;
        addCordTube(
          [
            new THREE.Vector3(sx * 0.09, hub.y, hubFrontZ - 0.02),
            new THREE.Vector3(p.x * 0.55, p.y, (hubFrontZ + headBackZ) * 0.5),
            new THREE.Vector3(p.x, p.y, headBackZ + 0.04),
          ],
          0.062
        );
        addRibs(new THREE.Vector3(p.x, p.y, headBackZ + 0.02), 'z', 3);
      }
    }
  }

  const portRingMats = new Map<string, THREE.MeshBasicMaterial>();
  for (const port of adapter.ports) {
    const built = buildAdapterPortVisual(port, light, ownerData, isExtensionCord);
    portRingMats.set(port.id, built.ringMat);
    if (built.plateMat) bodyMaterials.push(built.plateMat);
    root.add(built.group);
  }

  const prongsGroup = buildMetallicBlades(ownerData, adapter.pinType === 'ac-3pin');
  root.add(prongsGroup);

  // Iconic 2P-to-3P conversion adapter visual: ribbed body, curved green/yellow ground wire & metallic Y-fork terminal
  const is2Pto3P =
    adapter.pinType === 'ac-2pin' &&
    adapter.ports.length === 1 &&
    adapter.ports[0].type === 'ac' &&
    adapter.ports[0].supports3Pin !== false;
  if (is2Pto3P) {
    const wireGroup = new THREE.Group();
    wireGroup.userData = ownerData;

    // Subtle molded grip ribs along the black housing
    const ribMat = new THREE.MeshStandardMaterial({
      color: light ? 0xe2e8f0 : 0x1c1f24,
      roughness: 0.68,
      metalness: 0.04,
    });
    for (let i = -2; i <= 2; i++) {
      const rib = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.032, 0.64), ribMat);
      rib.position.set(0, 0.34 + i * 0.1, 0);
      rib.userData = ownerData;
      wireGroup.add(rib);
    }

    // Strain relief boot on the ground-hole (+Z) side of the housing
    const bootMat = new THREE.MeshStandardMaterial({
      color: light ? 0xcbd5e1 : 0x18181b,
      roughness: 0.62,
    });
    const boot = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.092, 0.16, 10), bootMat);
    boot.rotation.x = Math.PI / 2;
    boot.position.set(0, 0.24, 0.4);
    boot.castShadow = true;
    boot.userData = ownerData;
    wireGroup.add(boot);

    // Green & yellow striped wire texture (classic Japanese grounding wire)
    const stripeCanvas = document.createElement('canvas');
    stripeCanvas.width = 64;
    stripeCanvas.height = 64;
    const sctx = stripeCanvas.getContext('2d')!;
    sctx.fillStyle = '#facc15';
    sctx.fillRect(0, 0, 64, 64);
    sctx.fillStyle = '#16a34a';
    sctx.fillRect(0, 0, 64, 24);
    const wireTex = new THREE.CanvasTexture(stripeCanvas);
    wireTex.wrapS = THREE.RepeatWrapping;
    wireTex.wrapT = THREE.RepeatWrapping;
    wireTex.repeat.set(1, 2);

    // Smooth S-curve arching outward (+Z) and up (+Y) so it's unmistakable both on the desk and plugged in!
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0.24, 0.44),
      new THREE.Vector3(0, 0.36, 0.72),
      new THREE.Vector3(0.08, 0.62, 0.86),
      new THREE.Vector3(0.02, 0.86, 0.64),
      new THREE.Vector3(-0.08, 0.96, 0.38),
    ]);
    const wireGeo = new THREE.TubeGeometry(curve, 24, 0.036, 8, false);
    const wireMat = new THREE.MeshStandardMaterial({
      map: wireTex,
      roughness: 0.42,
      metalness: 0.04,
    });
    const wireMesh = new THREE.Mesh(wireGeo, wireMat);
    wireMesh.castShadow = true;
    wireMesh.userData = ownerData;
    wireGroup.add(wireMesh);

    // Silver metallic U-shaped spade/fork terminal (Y端子) at the tip of the ground wire
    const forkMat = new THREE.MeshStandardMaterial({
      color: 0xd4d4d8,
      roughness: 0.22,
      metalness: 0.92,
    });
    const endPt = curve.getPoint(1);
    const tangent = curve.getTangent(1).normalize();
    const forkGroup = new THREE.Group();
    forkGroup.position.copy(endPt);
    forkGroup.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), tangent);
    forkGroup.userData = ownerData;

    const crimp = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.044, 0.11, 8), forkMat);
    crimp.position.y = 0.04;
    crimp.userData = ownerData;
    forkGroup.add(crimp);

    const baseBar = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.04, 0.026), forkMat);
    baseBar.position.y = 0.1;
    baseBar.userData = ownerData;
    forkGroup.add(baseBar);

    const tineL = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.12, 0.026), forkMat);
    tineL.position.set(-0.058, 0.16, 0);
    tineL.userData = ownerData;
    forkGroup.add(tineL);

    const tineR = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.12, 0.026), forkMat);
    tineR.position.set(0.058, 0.16, 0);
    tineR.userData = ownerData;
    forkGroup.add(tineR);

    wireGroup.add(forkGroup);
    root.add(wireGroup);
  }

  const setHighlight = (highlightMode: PlugHighlightMode, pulsePhase = 0): void => {
    if (highlightMode === 'none') {
      outlineGroup.visible = false;
      for (const m of bodyMaterials) {
        m.emissive.setHex(0x000000);
        m.emissiveIntensity = 0;
      }
      return;
    }
    outlineGroup.visible = true;
    if (highlightMode === 'hover') {
      outlineMaterial.color.setHex(light ? 0x0284c7 : 0x7dd3fc);
      for (const o of outlineEntries) o.mesh.scale.setScalar(OUTLINE_SCALE_HOVER);
      for (const m of bodyMaterials) {
        m.emissive.setHex(light ? 0x0284c7 : 0x0ea5e9);
        m.emissiveIntensity = light ? 0.24 : 0.08;
      }
    } else if (highlightMode === 'selected') {
      outlineMaterial.color.setHex(light ? 0x0369a1 : 0x38bdf8);
      for (const o of outlineEntries) o.mesh.scale.setScalar(OUTLINE_SCALE_SELECTED);
      for (const m of bodyMaterials) {
        m.emissive.setHex(light ? 0x0284c7 : 0x0ea5e9);
        m.emissiveIntensity = light ? 0.34 : 0.14;
      }
    } else {
      outlineMaterial.color.setHex(0xef4444);
      const pulse = 0.5 + 0.5 * Math.sin(pulsePhase * 10);
      const scale = OUTLINE_SCALE_CONFLICT + pulse * 0.03;
      for (const o of outlineEntries) o.mesh.scale.setScalar(scale);
      for (const m of bodyMaterials) {
        m.emissive.setHex(0xdc2626);
        m.emissiveIntensity = 0.22 + pulse * 0.26;
      }
    }
  };

  const dispose = (): void => {
    root.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.geometry.dispose();
        if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
        else obj.material.dispose();
      }
    });
  };

  return {
    adapterId: adapter.id,
    root,
    restingHalfDepth: maxHalfDepth,
    bodyMaterials,
    outlineGroup,
    outlineMaterial,
    prongsGroup,
    portRingMats,
    setHighlight,
    dispose,
  };
}

/** Build a translucent snap preview ghost mesh for dragging a device plug or USB cable. */
export function buildGhostVisual(device: DeviceDefinition, mode: PortType): {
  root: THREE.Group;
  material: THREE.MeshBasicMaterial;
  dispose: () => void;
} {
  const variant = getActiveVariant(device, mode);
  const root = new THREE.Group();
  const exitDir = new THREE.Vector3(
    variant.cableExit.dirX,
    variant.cableExit.dirY,
    variant.cableExit.dirZ
  ).normalize();

  const material = new THREE.MeshBasicMaterial({
    color: 0x22c55e,
    transparent: true,
    opacity: 0.34,
    depthWrite: false,
  });

  for (const box of variant.boxes) {
    const geo = createPartGeometry(box, variant.pinType, exitDir);
    const mesh = new THREE.Mesh(geo, material);
    const meshZ = variant.pinType === 'ac-3pin' && box.part === 'body' ? -0.06 : box.cz;
    mesh.position.set(box.cx, box.cy, meshZ);
    root.add(mesh);
  }

  // Also preview the solid collidable cable beam so players see cable interference while dragging!
  const { solidLength, radius, collidable } = resolveCableMetrics(variant.cableExit);
  if (collidable && solidLength > 0.01) {
    const cableGeo = new THREE.CylinderGeometry(radius * 0.85, radius * 0.9, solidLength, 8, 1);
    cableGeo.translate(0, solidLength / 2, 0);
    const cableGhost = new THREE.Mesh(cableGeo, material);
    cableGhost.position.set(variant.cableExit.x, variant.cableExit.y, variant.cableExit.z);
    cableGhost.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), exitDir);
    root.add(cableGhost);
  }

  const dispose = (): void => {
    root.traverse((obj) => {
      if (obj instanceof THREE.Mesh) obj.geometry.dispose();
    });
    material.dispose();
  };

  return { root, material, dispose };
}

/** Build a translucent snap preview ghost mesh for dragging a reusable AC adapter brick. */
export function buildAdapterGhostVisual(adapter: AdapterDefinition): {
  root: THREE.Group;
  material: THREE.MeshBasicMaterial;
  dispose: () => void;
} {
  const root = new THREE.Group();
  const material = new THREE.MeshBasicMaterial({
    color: 0x22c55e,
    transparent: true,
    opacity: 0.34,
    depthWrite: false,
  });

  for (const box of adapter.boxes) {
    const geo = createRoundedBoxGeometry(box.w, box.h, box.d, 0.14, 0.045);
    const mesh = new THREE.Mesh(geo, material);
    mesh.position.set(box.cx, box.cy, box.cz);
    root.add(mesh);
  }

  const dispose = (): void => {
    root.traverse((obj) => {
      if (obj instanceof THREE.Mesh) obj.geometry.dispose();
    });
    material.dispose();
  };

  return { root, material, dispose };
}
