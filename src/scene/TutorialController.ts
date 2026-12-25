import * as THREE from 'three';
import type { GameStateManager } from '../core/gameState';
import type { StageScene } from './StageScene';

export const TUTORIAL_STEP_COUNT = 5;

export interface TutorialDeps {
  getGame: () => GameStateManager;
  getScene: () => StageScene;
  viewportEl: HTMLElement;
  cursorEl: HTMLElement;
  rippleEl: HTMLElement;
  resetBtnEl: HTMLElement;
  onStepChange: (stepIndex: number) => void;
  onComplete: () => void;
}

/**
 * Self-playing live-3D tutorial choreographer running directly on the Stage 1 board!
 * Automatically moves the 3D camera to close-up angles on every focal point (switch collision,
 * half-inserted misaligned pins, USB-A polarity flip, reusable charger swap, and HUD reset),
 * while projecting exact 3D world coordinates so the animated hand stays locked to plugs.
 */
export class TutorialController {
  private deps: TutorialDeps;
  private active = false;
  private stepIndex = 0;
  private runToken = 0;
  private rafIds = new Set<number>();
  private timeoutIds = new Set<number>();

  constructor(deps: TutorialDeps) {
    this.deps = deps;
  }

  public isActive(): boolean {
    return this.active;
  }

  public getStepIndex(): number {
    return this.stepIndex;
  }

  public start(stepIdx = 0): void {
    this.stopInternal(false);
    this.active = true;
    this.goToStep(stepIdx);
  }

  public stop(): void {
    this.stopInternal(true);
  }

  private stopInternal(resetVisuals: boolean): void {
    this.runToken += 1;
    this.active = false;
    for (const id of this.rafIds) cancelAnimationFrame(id);
    this.rafIds.clear();
    for (const id of this.timeoutIds) window.clearTimeout(id);
    this.timeoutIds.clear();

    this.deps.cursorEl.classList.add('hidden');
    this.deps.cursorEl.classList.remove('grabbing');
    this.deps.rippleEl.classList.add('hidden');
    this.deps.resetBtnEl.classList.remove('tutorial-pulse');

    if (resetVisuals) {
      const scene = this.deps.getScene();
      scene.clearDemoDrag();
      scene.setDemoHighlight(null);
      scene.resetCamera();
    }
  }

  public goToStep(idx: number): void {
    const clamped = ((idx % TUTORIAL_STEP_COUNT) + TUTORIAL_STEP_COUNT) % TUTORIAL_STEP_COUNT;
    this.runToken += 1;
    for (const id of this.rafIds) cancelAnimationFrame(id);
    this.rafIds.clear();
    for (const id of this.timeoutIds) window.clearTimeout(id);
    this.timeoutIds.clear();

    this.active = true;
    this.stepIndex = clamped;
    this.deps.onStepChange(clamped);
    this.deps.resetBtnEl.classList.remove('tutorial-pulse');

    const token = this.runToken;
    void this.playStepLoop(clamped, token);
  }

  public nextStep(): void {
    this.goToStep(this.stepIndex + 1);
  }

  public prevStep(): void {
    this.goToStep(this.stepIndex - 1);
  }

  public replayCurrentStep(): void {
    this.goToStep(this.stepIndex);
  }

  private isAlive(token: number): boolean {
    return this.active && this.runToken === token;
  }

  private wait(ms: number, token: number): Promise<boolean> {
    return new Promise((resolve) => {
      if (!this.isAlive(token)) {
        resolve(false);
        return;
      }
      const id = window.setTimeout(() => {
        this.timeoutIds.delete(id);
        resolve(this.isAlive(token));
      }, ms);
      this.timeoutIds.add(id);
    });
  }

  private tween(durationMs: number, token: number, onUpdate: (t: number) => void): Promise<boolean> {
    return new Promise((resolve) => {
      if (!this.isAlive(token)) {
        resolve(false);
        return;
      }
      const start = performance.now();
      const frame = (now: number): void => {
        if (!this.isAlive(token)) {
          resolve(false);
          return;
        }
        const raw = Math.min(1, (now - start) / Math.max(1, durationMs));
        const eased = raw < 0.5 ? 4 * raw * raw * raw : 1 - Math.pow(-2 * raw + 2, 3) / 2;
        onUpdate(eased);
        if (raw >= 1) {
          resolve(true);
        } else {
          const rid = requestAnimationFrame(frame);
          this.rafIds.add(rid);
        }
      };
      const rid = requestAnimationFrame(frame);
      this.rafIds.add(rid);
    });
  }

  private setCursorScreen(x: number, y: number, grabbing = false): void {
    this.deps.cursorEl.classList.remove('hidden');
    this.deps.cursorEl.classList.toggle('grabbing', grabbing);
    this.deps.cursorEl.style.left = `${x}px`;
    this.deps.cursorEl.style.top = `${y}px`;
  }

  private setCursorWorld(worldPos: THREE.Vector3, grabbing = false): void {
    const pt = this.deps.getScene().projectWorldToViewport(worldPos);
    this.setCursorScreen(pt.x, pt.y, grabbing);
  }

  /** Keep the cursor locked to a live 3D world anchor even while the camera smoothly pans/zooms! */
  private holdCursorAtWorld(
    getWorldPos: () => THREE.Vector3,
    durationMs: number,
    token: number,
    grabbing = false
  ): Promise<boolean> {
    return this.tween(durationMs, token, () => {
      this.setCursorWorld(getWorldPos(), grabbing);
    });
  }

  private triggerRippleAt(x: number, y: number): void {
    const el = this.deps.rippleEl;
    el.style.left = `${x}px`;
    el.style.top = `${y}px`;
    el.classList.remove('hidden', 'active');
    void el.offsetWidth;
    el.classList.add('active');
  }

  private triggerRippleWorld(worldPos: THREE.Vector3): void {
    const pt = this.deps.getScene().projectWorldToViewport(worldPos);
    this.triggerRippleAt(pt.x, pt.y);
  }

  private getElementCenterInViewport(el: HTMLElement): { x: number; y: number } {
    const vpRect = this.deps.viewportEl.getBoundingClientRect();
    const elRect = el.getBoundingClientRect();
    return {
      x: elRect.left - vpRect.left + elRect.width / 2,
      y: elRect.top - vpRect.top + elRect.height / 2,
    };
  }

  /** Fade/appear cursor at the center of the 3D play area, then glide smoothly to the first 3D target! */
  private async enterCursorFromCenterToWorld(
    getTargetWorld: () => THREE.Vector3,
    token: number,
    moveDurationMs = 540
  ): Promise<boolean> {
    const w = this.deps.viewportEl.clientWidth || 400;
    const h = this.deps.viewportEl.clientHeight || 400;
    const startX = w * 0.5;
    const startY = h * 0.44;
    this.setCursorScreen(startX, startY, false);
    if (!(await this.wait(240, token))) return false;

    return this.tween(moveDurationMs, token, (t) => {
      const targetPt = this.deps.getScene().projectWorldToViewport(getTargetWorld());
      const x = THREE.MathUtils.lerp(startX, targetPt.x, t);
      const y = THREE.MathUtils.lerp(startY, targetPt.y, t);
      this.setCursorScreen(x, y, false);
    });
  }

  /** Appear cursor at the center of the 3D play area, then glide smoothly to a 2D viewport point. */
  private async enterCursorFromCenterToScreen(
    targetX: number,
    targetY: number,
    token: number,
    moveDurationMs = 460
  ): Promise<boolean> {
    const w = this.deps.viewportEl.clientWidth || 400;
    const h = this.deps.viewportEl.clientHeight || 400;
    const startX = w * 0.5;
    const startY = h * 0.44;
    this.setCursorScreen(startX, startY, false);
    if (!(await this.wait(220, token))) return false;

    return this.tween(moveDurationMs, token, (t) => {
      const x = THREE.MathUtils.lerp(startX, targetX, t);
      const y = THREE.MathUtils.lerp(startY, targetY, t);
      this.setCursorScreen(x, y, false);
    });
  }

  private async animateMoveCursorWorld(
    from: THREE.Vector3,
    to: THREE.Vector3,
    durationMs: number,
    token: number
  ): Promise<boolean> {
    return this.tween(durationMs, token, (t) => {
      const p = new THREE.Vector3().lerpVectors(from, to, t);
      this.setCursorWorld(p, false);
    });
  }

  private async animateDragEntity(
    kind: 'device' | 'adapter',
    id: string,
    toWorld: THREE.Vector3,
    durationMs: number,
    token: number
  ): Promise<boolean> {
    const scene = this.deps.getScene();
    const startWorld =
      (kind === 'device' ? scene.getDeviceCenterWorld(id) : scene.getAdapterCenterWorld(id)) ??
      new THREE.Vector3(0, 0, -0.88);
    const liftFrom = startWorld.clone();
    const liftTo = toWorld.clone();

    return this.tween(durationMs, token, (t) => {
      const p = new THREE.Vector3().lerpVectors(liftFrom, liftTo, t);
      const arc = Math.sin(t * Math.PI) * 0.65;
      p.y = THREE.MathUtils.lerp(Math.max(0.2, liftFrom.y), Math.max(0.3, liftTo.y), t) + arc;
      scene.setDemoDrag(kind, id, p);
      // Track the actual rendered plug/brick center so the animated pointer stays glued to the body!
      const visCenter =
        (kind === 'device' ? scene.getDeviceCenterWorld(id) : scene.getAdapterCenterWorld(id)) ?? p;
      this.setCursorWorld(visCenter, true);
    });
  }

  private async animateTapEntity(
    kind: 'device' | 'adapter',
    id: string,
    token: number
  ): Promise<boolean> {
    const scene = this.deps.getScene();
    const game = this.deps.getGame();
    const getPos = () =>
      (kind === 'device' ? scene.getDeviceCenterWorld(id) : scene.getAdapterCenterWorld(id)) ??
      new THREE.Vector3();
    const pos = getPos();
    scene.setDemoHighlight({ kind, id });
    this.setCursorWorld(pos, true);
    this.triggerRippleWorld(pos);
    if (kind === 'device') game.rotateDevice(id, false);
    else game.rotateAdapter(id, false);
    if (!(await this.holdCursorAtWorld(getPos, 280, token, true))) return false;
    this.setCursorWorld(getPos(), false);
    return true;
  }

  private async playStepLoop(stepIdx: number, token: number): Promise<void> {
    const ok = await this.runStepOnce(stepIdx, token);
    if (!ok || !this.isAlive(token)) return;
    if (!(await this.wait(950, token))) return;
    if (!this.isAlive(token)) return;

    if (stepIdx < TUTORIAL_STEP_COUNT - 1) {
      this.goToStep(stepIdx + 1);
    } else {
      // All 5 tutorial steps completed -> hide cursor & trigger completion modal!
      this.deps.cursorEl.classList.add('hidden');
      this.deps.cursorEl.classList.remove('grabbing');
      this.deps.resetBtnEl.classList.remove('tutorial-pulse');
      this.deps.onComplete();
    }
  }

  private async runStepOnce(stepIdx: number, token: number): Promise<boolean> {
    const game = this.deps.getGame();
    const scene = this.deps.getScene();

    scene.clearDemoDrag();
    scene.setDemoHighlight(null);
    game.restartFresh();
    this.deps.resetBtnEl.classList.remove('tutorial-pulse');
    this.deps.cursorEl.classList.add('hidden');

    if (!(await this.wait(280, token))) return false;

    switch (stepIdx) {
      case 0:
        return this.stepDragAndDrop(token);
      case 1:
        return this.stepInterference(token);
      case 2:
        return this.stepTapRotate(token);
      case 3:
        return this.stepUsbAndChargers(token);
      case 4:
        return this.stepOrbitAndReset(token);
      default:
        return false;
    }
  }

  /** Step 1: Drag plugs onto outlets (clean 3/4 view centered on AC outlets & desk plugs) */
  private async stepDragAndDrop(token: number): Promise<boolean> {
    const game = this.deps.getGame();
    const scene = this.deps.getScene();

    scene.setDemoCameraView(1.72, 0.8, 10.4, new THREE.Vector3(-0.35, -0.25, -0.05));
    if (!(await this.wait(320, token))) return false;

    const ac1 = scene.getSocketWorldPos('ac-1')!;
    if (!(await this.enterCursorFromCenterToWorld(() => scene.getDeviceCenterWorld('lamp')!, token))) {
      return false;
    }
    scene.setDemoHighlight({ kind: 'device', id: 'lamp' });
    if (!(await this.holdCursorAtWorld(() => scene.getDeviceCenterWorld('lamp')!, 320, token))) {
      return false;
    }

    if (!(await this.animateDragEntity('device', 'lamp', ac1, 820, token))) return false;
    scene.clearDemoDrag();
    scene.setDemoHighlight(null);
    game.placeDevice('lamp', 'ac-1', false);
    if (!(await this.holdCursorAtWorld(() => ac1, 480, token))) return false;

    // Slightly pan forward to frame monitor + ac-3 cleanly
    scene.setDemoCameraView(1.58, 0.78, 9.6, new THREE.Vector3(0.05, -0.18, 0.1));
    const monPos = scene.getDeviceCenterWorld('monitor')!;
    const ac3 = scene.getSocketWorldPos('ac-3')!;
    if (!(await this.animateMoveCursorWorld(ac1, monPos, 460, token))) return false;
    scene.setDemoHighlight({ kind: 'device', id: 'monitor' });
    if (!(await this.holdCursorAtWorld(() => scene.getDeviceCenterWorld('monitor')!, 260, token))) {
      return false;
    }

    if (!(await this.animateDragEntity('device', 'monitor', ac3, 820, token))) return false;
    scene.clearDemoDrag();
    scene.setDemoHighlight(null);
    game.placeDevice('monitor', 'ac-3', false);
    return this.holdCursorAtWorld(() => ac3, 520, token);
  }

  /** Step 2: Interference against red power switch -> auto close-up on the collision point! */
  private async stepInterference(token: number): Promise<boolean> {
    const game = this.deps.getGame();
    const scene = this.deps.getScene();

    // Frame the back half of the desk + red switch + ac-1/ac-2
    scene.setDemoCameraView(1.42, 0.78, 9.2, new THREE.Vector3(-1.55, -0.15, 0.1));
    if (!(await this.wait(360, token))) return false;

    const ac1 = scene.getSocketWorldPos('ac-1')!;
    const ac2 = scene.getSocketWorldPos('ac-2')!;
    if (!(await this.enterCursorFromCenterToWorld(() => scene.getDeviceCenterWorld('laptop')!, token))) {
      return false;
    }
    scene.setDemoHighlight({ kind: 'device', id: 'laptop' });
    if (!(await this.holdCursorAtWorld(() => scene.getDeviceCenterWorld('laptop')!, 300, token))) {
      return false;
    }

    // Drag large brick onto ac-1 -> hits red switch!
    if (!(await this.animateDragEntity('device', 'laptop', ac1, 820, token))) return false;
    scene.clearDemoDrag();
    scene.setDemoHighlight(null);
    game.placeDevice('laptop', 'ac-1', false);

    // Zoom & swing directly onto the red power switch collision so the overlap is unmistakable!
    scene.setDemoCameraView(0.62, 0.66, 6.4, new THREE.Vector3(-2.0, 0.12, 0.8));
    if (!(await this.holdCursorAtWorld(() => scene.getDeviceCenterWorld('laptop')!, 1450, token))) {
      return false;
    }

    // Pull back slightly and slide laptop cleanly over to ac-2 -> conflict disappears!
    scene.setDemoCameraView(0.88, 0.72, 7.6, new THREE.Vector3(-1.35, 0.08, 0.78));
    if (!(await this.animateDragEntity('device', 'laptop', ac2, 780, token))) return false;
    scene.clearDemoDrag();
    scene.setDemoHighlight(null);
    game.placeDevice('laptop', 'ac-2', false);
    return this.holdCursorAtWorld(() => scene.getDeviceCenterWorld('laptop')!, 600, token);
  }

  /** Step 3: Tap plug to rotate 90° (pins half-out!) -> 180° (flips clear of red switch!) */
  private async stepTapRotate(token: number): Promise<boolean> {
    const game = this.deps.getGame();
    const scene = this.deps.getScene();

    // Immediately focus tightly on ac-1 & the red switch from an oblique low angle
    // so both the switch collision and the lifted metal prongs at 90° are super clear!
    game.placeDevice('laptop', 'ac-1', false);
    scene.setDemoCameraView(0.58, 0.68, 6.2, new THREE.Vector3(-1.95, 0.14, 0.8));
    if (!(await this.wait(520, token))) return false;

    if (!(await this.enterCursorFromCenterToWorld(() => scene.getDeviceCenterWorld('laptop')!, token))) {
      return false;
    }
    if (!(await this.holdCursorAtWorld(() => scene.getDeviceCenterWorld('laptop')!, 320, token))) {
      return false;
    }

    // 1st tap: 90° -> blades misaligned, brick sticks halfway out so you clearly see the prongs!
    if (!(await this.animateTapEntity('device', 'laptop', token))) return false;
    if (!(await this.holdCursorAtWorld(() => scene.getDeviceCenterWorld('laptop')!, 780, token))) {
      return false;
    }

    // 2nd tap: 180° -> asymmetric body flips away from the red switch and drops in cleanly!
    if (!(await this.animateTapEntity('device', 'laptop', token))) return false;
    scene.setDemoHighlight(null);
    return this.holdCursorAtWorld(() => scene.getDeviceCenterWorld('laptop')!, 750, token);
  }

  /** Step 4: Close-up on USB connector pull -> close-up on upside-down USB-A flip -> swap charger! */
  private async stepUsbAndChargers(token: number): Promise<boolean> {
    const game = this.deps.getGame();
    const scene = this.deps.getScene();

    // Close-up right on the foreground white & black USB chargers so pulling ONLY the USB connector is crystal clear!
    scene.setDemoCameraView(1.94, 0.78, 7.6, new THREE.Vector3(1.65, -0.4, -0.82));
    if (!(await this.wait(400, token))) return false;

    const usb1 = scene.getSocketWorldPos('usb-a-1')!;
    if (!(await this.enterCursorFromCenterToWorld(() => scene.getDeviceCenterWorld('phone')!, token))) {
      return false;
    }
    scene.setDemoHighlight({ kind: 'device', id: 'phone' });
    if (!(await this.holdCursorAtWorld(() => scene.getDeviceCenterWorld('phone')!, 380, token))) {
      return false;
    }

    // Pan smoothly toward the strip's blue USB-A ports while dragging the white USB connector!
    scene.setDemoCameraView(1.22, 0.68, 6.4, new THREE.Vector3(2.18, 0.18, 0.72));
    if (!(await this.animateDragEntity('device', 'phone', usb1, 900, token))) return false;
    scene.clearDemoDrag();
    scene.setDemoHighlight(null);
    game.placeDevice('phone', 'usb-a-1', false);

    // Pause in close-up so the upside-down half-inserted USB-A connector & red warning stand out!
    if (!(await this.holdCursorAtWorld(() => scene.getDeviceCenterWorld('phone')!, 900, token))) {
      return false;
    }

    // Tap twice to flip 180° -> seats cleanly into usb-a-1!
    if (!(await this.animateTapEntity('device', 'phone', token))) return false;
    if (!(await this.holdCursorAtWorld(() => scene.getDeviceCenterWorld('phone')!, 340, token))) {
      return false;
    }
    if (!(await this.animateTapEntity('device', 'phone', token))) return false;
    scene.setDemoHighlight(null);
    if (!(await this.holdCursorAtWorld(() => scene.getDeviceCenterWorld('phone')!, 520, token))) {
      return false;
    }

    // Pan back over the two chargers on the desk to show reusing the empty white charger brick!
    scene.setDemoCameraView(1.86, 0.78, 7.6, new THREE.Vector3(1.65, -0.4, -0.85));
    const earbudsPos = scene.getDeviceCenterWorld('earbuds')!;
    const whitePort = scene.getAdapterPortWorldPoint('charger-white', 'usb-1')!;
    if (!(await this.animateMoveCursorWorld(usb1, earbudsPos, 500, token))) return false;
    scene.setDemoHighlight({ kind: 'device', id: 'earbuds' });
    if (!(await this.holdCursorAtWorld(() => scene.getDeviceCenterWorld('earbuds')!, 340, token))) {
      return false;
    }

    if (!(await this.animateDragEntity('device', 'earbuds', whitePort, 800, token))) return false;
    scene.clearDemoDrag();
    scene.setDemoHighlight(null);
    game.placeDeviceOnAdapter('earbuds', 'charger-white', 'usb-1', false);
    if (!(await this.holdCursorAtWorld(() => scene.getDeviceCenterWorld('earbuds')!, 420, token))) {
      return false;
    }
    if (!(await this.animateTapEntity('device', 'earbuds', token))) return false;
    if (!(await this.holdCursorAtWorld(() => scene.getDeviceCenterWorld('earbuds')!, 240, token))) {
      return false;
    }
    if (!(await this.animateTapEntity('device', 'earbuds', token))) return false;
    scene.setDemoHighlight(null);
    return this.holdCursorAtWorld(() => scene.getDeviceCenterWorld('earbuds')!, 600, token);
  }

  /** Step 5: Sweep camera orbit smoothly + glide pointer up to ↺ Reset button */
  private async stepOrbitAndReset(token: number): Promise<boolean> {
    const game = this.deps.getGame();
    const scene = this.deps.getScene();

    scene.resetCamera();
    game.placeDevice('lamp', 'ac-1', false);
    game.placeDevice('laptop', 'ac-2', false);
    game.placeDevice('monitor', 'ac-3', false);
    if (!(await this.wait(420, token))) return false;

    // Show sweeping camera orbit by dragging in guaranteed-empty upper desk space
    // (works cleanly on both portrait phones and square PC frames without crossing any plugs!)
    const w = this.deps.viewportEl.clientWidth || 400;
    const h = this.deps.viewportEl.clientHeight || 400;
    const startX = w * 0.5;
    const startY = Math.max(76, h * 0.2);
    const sweepAmp = Math.min(w * 0.16, 68);
    if (!(await this.enterCursorFromCenterToScreen(startX, startY, token))) return false;
    this.setCursorScreen(startX, startY, true);
    if (
      !(await this.tween(1150, token, (t) => {
        const wave = Math.sin(t * Math.PI * 2);
        this.setCursorScreen(startX + wave * sweepAmp, startY, true);
        scene.nudgeCameraOrbit(-wave * 0.65, -Math.abs(wave) * 0.1);
      }))
    ) {
      return false;
    }
    this.setCursorScreen(startX, startY, false);
    scene.resetCamera();
    if (!(await this.wait(420, token))) return false;

    // Move animated pointer right up to the ↺ Reset button in the top HUD!
    const btnPt = this.getElementCenterInViewport(this.deps.resetBtnEl);
    this.deps.resetBtnEl.classList.add('tutorial-pulse');
    if (
      !(await this.tween(680, token, (t) => {
        const x = THREE.MathUtils.lerp(startX, btnPt.x, t);
        const y = THREE.MathUtils.lerp(startY, btnPt.y, t);
        this.setCursorScreen(x, y, false);
      }))
    ) {
      return false;
    }

    // Tap the ↺ Reset button -> everything cleanly returns to the desk!
    this.setCursorScreen(btnPt.x, btnPt.y, true);
    this.triggerRippleAt(btnPt.x, btnPt.y);
    game.restartFresh();
    if (!(await this.wait(320, token))) return false;
    this.setCursorScreen(btnPt.x, btnPt.y, false);
    this.deps.resetBtnEl.classList.remove('tutorial-pulse');
    return this.wait(650, token);
  }
}
