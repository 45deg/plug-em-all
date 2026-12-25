import {
  DESK_SURFACE_OBSTACLE_ID,
  STRIP_BODY_OBSTACLE_ID,
  STRIP_CORD_OBSTACLE_ID,
} from '../core/collision';
import type { GameSnapshot } from '../core/gameState';
import type { Language } from '../core/i18n';
import type { IssueCode } from '../core/types';
import type { StageScene } from '../scene/StageScene';

/** Exhaustive short badge label from typed IssueCode (zero brittle Japanese substring checks). */
export function formatIssuePinLabel(
  issueCode: IssueCode | undefined,
  obstacleId: string | undefined,
  lang: Language
): string {
  const isJa = lang === 'ja';
  switch (issueCode) {
    case 'no_ground_hole':
      return isJa ? 'アース穴なし' : 'No Ground';
    case 'wrong_orientation_usb_a':
      return isJa ? 'USB裏表' : 'Flip USB';
    case 'wrong_orientation_3p':
    case 'wrong_orientation_plug':
      return isJa ? '向き違い' : 'Rotate';
    case 'wrong_port':
      return isJa ? '端子違い' : 'Wrong Port';
    case 'obstacle_collision':
      if (obstacleId === DESK_SURFACE_OBSTACLE_ID) return isJa ? '机と干渉' : 'Desk!';
      if (obstacleId === STRIP_BODY_OBSTACLE_ID) return isJa ? 'タップ干渉' : 'Strip!';
      if (obstacleId === STRIP_CORD_OBSTACLE_ID) return isJa ? '元線干渉' : 'Cord!';
      if (obstacleId?.includes('switch')) return isJa ? 'スイッチ干渉' : 'Switch!';
      return isJa ? '障害物干渉' : 'Blocked!';
    case 'entity_overlap':
      return isJa ? '隣と干渉' : 'Overlap';
    default:
      return isJa ? '干渉' : 'Issue';
  }
}

/** Manages floating 3D-tracked red warning pins over conflicting/misaligned plugs and adapters. */
export class IssuePinOverlay {
  private readonly pins = new Map<string, HTMLDivElement>();

  constructor(
    private readonly layerEl: HTMLElement,
    private readonly viewportEl: HTMLElement
  ) {}

  public clear(): void {
    for (const el of this.pins.values()) el.remove();
    this.pins.clear();
  }

  public sync(snap: GameSnapshot, stageScene: StageScene, lang: Language): void {
    if (snap.isCleared) {
      if (this.pins.size > 0) this.clear();
      return;
    }

    const activeKeys = new Set<string>();
    const vw = this.viewportEl.clientWidth || 1;
    const vh = this.viewportEl.clientHeight || 1;

    const upsertPin = (
      key: string,
      label: string,
      worldPos: ReturnType<StageScene['getDeviceCenterWorld']>
    ): void => {
      if (!worldPos) return;
      const pt = stageScene.projectWorldToViewport(worldPos);
      if (pt.x < -40 || pt.x > vw + 40 || pt.y < -40 || pt.y > vh + 40) return;

      activeKeys.add(key);
      let el = this.pins.get(key);
      if (!el) {
        el = document.createElement('div');
        el.className = 'issue-pin';
        this.layerEl.appendChild(el);
        this.pins.set(key, el);
      }
      const text = `⚠ ${label}`;
      if (el.textContent !== text) el.textContent = text;
      el.style.left = `${pt.x}px`;
      el.style.top = `${Math.max(54, pt.y - 18)}px`;
    };

    for (const ev of Object.values(snap.evaluation.devices)) {
      if (ev.status !== 'conflict' && ev.status !== 'wrong_orientation') continue;
      const placement = snap.placements[ev.deviceId];
      if (placement?.hostAdapterId) {
        const hostEv = snap.evaluation.adapters[placement.hostAdapterId];
        if (hostEv && hostEv.status === ev.status && hostEv.issueCode === ev.issueCode) continue;
      }
      upsertPin(
        `d:${ev.deviceId}`,
        formatIssuePinLabel(ev.issueCode, ev.obstacleId, lang),
        stageScene.getDeviceCenterWorld(ev.deviceId)
      );
    }

    for (const ev of Object.values(snap.evaluation.adapters)) {
      if (ev.status !== 'conflict' && ev.status !== 'wrong_orientation') continue;
      const adState = snap.adapters[ev.adapterId];
      if (adState?.hostAdapterId) {
        const hostEv = snap.evaluation.adapters[adState.hostAdapterId];
        if (hostEv && hostEv.status === ev.status && hostEv.issueCode === ev.issueCode) continue;
      }
      upsertPin(
        `a:${ev.adapterId}`,
        formatIssuePinLabel(ev.issueCode, ev.obstacleId, lang),
        stageScene.getAdapterCenterWorld(ev.adapterId)
      );
    }

    for (const [k, el] of this.pins.entries()) {
      if (!activeKeys.has(k)) {
        el.remove();
        this.pins.delete(k);
      }
    }
  }
}
