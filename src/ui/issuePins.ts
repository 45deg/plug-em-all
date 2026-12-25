import type { GameSnapshot } from '../core/gameState';
import type { Language } from '../core/i18n';
import type { StageScene } from '../scene/StageScene';

/** Map a detailed evaluation warning reason to a compact badge label shown beside a conflicting part. */
export function formatShortIssueLabel(reason: string | undefined, lang: Language): string {
  const isJa = lang === 'ja';
  if (!reason) return isJa ? '干渉' : 'Blocked';
  if (reason.includes('アース穴がありません')) return isJa ? 'アース穴なし' : 'No Ground';
  if (reason.includes('3ピンの向き')) return isJa ? '向き違い' : 'Rotate';
  if (reason.includes('USB-Aの裏表')) return isJa ? 'USB裏表' : 'Flip USB';
  if (reason.includes('プラグの向き') || reason.includes('ピンの向き')) {
    return isJa ? '向き違い' : 'Rotate';
  }
  if (reason.includes('スイッチ')) return isJa ? 'スイッチ干渉' : 'Switch!';
  if (reason.includes('机の天板')) return isJa ? '机と干渉' : 'Desk!';
  if (reason.includes('電源タップ本体')) return isJa ? 'タップ干渉' : 'Strip!';
  if (reason.includes('隣のプラグ')) return isJa ? '隣と干渉' : 'Overlap';
  if (reason.includes('端子形状') || reason.includes('ACコンセント') || reason.includes('AC口')) {
    return isJa ? '端子違い' : 'Wrong Port';
  }
  return isJa ? '干渉' : 'Issue';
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
        if (hostEv && hostEv.status === ev.status && hostEv.reason === ev.reason) continue;
      }
      upsertPin(
        `d:${ev.deviceId}`,
        formatShortIssueLabel(ev.reason, lang),
        stageScene.getDeviceCenterWorld(ev.deviceId)
      );
    }

    for (const ev of Object.values(snap.evaluation.adapters)) {
      if (ev.status !== 'conflict' && ev.status !== 'wrong_orientation') continue;
      const adState = snap.adapters[ev.adapterId];
      if (adState?.hostAdapterId) {
        const hostEv = snap.evaluation.adapters[adState.hostAdapterId];
        if (hostEv && hostEv.status === ev.status && hostEv.reason === ev.reason) continue;
      }
      upsertPin(
        `a:${ev.adapterId}`,
        formatShortIssueLabel(ev.reason, lang),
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
