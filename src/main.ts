import './style.css';
import { SoundEffects } from './audio/sfx';
import { evaluateClearAchievements, SPECIAL_ACHIEVEMENTS } from './core/achievements';
import {
  ARCHETYPE_LABELS,
  generateDailyStage,
  getTodayDateKey,
  shiftDateKey,
  type GeneratedDailyResult,
} from './core/dailyGenerator';
import { formatTimeMs, GameStateManager, type GameEvent, type GameSnapshot } from './core/gameState';
import {
  buildClipboardShareText,
  buildShareIntentUrl,
  getStageDisplayTitle,
  getStrings,
  loadLanguage,
  localizeWarningReason,
  saveLanguage,
  type Language,
  type SharePayload,
  type SharePlatform,
} from './core/i18n';
import { STAGES } from './core/stages';
import {
  clearAllProgress,
  getStageRecord,
  incrementStats,
  loadProgress,
  loadStats,
  recordStageClear,
  unlockAchievements,
  type ClearRecordResult,
} from './core/storage';
import type { StageDefinition } from './core/types';
import { ResultEffects } from './scene/ResultEffects';
import { renderResultCardDataUrl } from './scene/resultCardRenderer';
import { StageScene } from './scene/StageScene';
import { TUTORIAL_STEP_COUNT, TutorialController } from './scene/TutorialController';

type AppScreen = 'title' | 'tutorial' | 'countdown' | 'playing' | 'cleared';

const viewportEl = document.getElementById('viewport')!;
const playFxCanvasEl = document.getElementById('play-fx-canvas') as HTMLCanvasElement;
const comboPopEl = document.getElementById('combo-pop')!;
const issuePinsLayerEl = document.getElementById('issue-pins-layer')!;
const hudTopEl = document.getElementById('hud-top')!;
const stageBadgeEl = document.getElementById('stage-badge')!;
const timerPillEl = document.getElementById('timer-pill')!;
const timerValueEl = document.getElementById('timer-value')!;
const movesPillEl = document.getElementById('moves-pill')!;
const movesValueEl = document.getElementById('moves-value')!;
const powerPillEl = document.getElementById('power-pill')!;
const powerCountEl = document.getElementById('power-count')!;
const statusBannerEl = document.getElementById('status-banner')!;

const btnReset = document.getElementById('btn-reset') as HTMLButtonElement;
const btnCamera = document.getElementById('btn-camera') as HTMLButtonElement;
const btnMute = document.getElementById('btn-mute') as HTMLButtonElement;
const btnHome = document.getElementById('btn-home') as HTMLButtonElement;
const zoomControlsEl = document.getElementById('zoom-controls')!;
const btnZoomIn = document.getElementById('btn-zoom-in') as HTMLButtonElement;
const btnZoomOut = document.getElementById('btn-zoom-out') as HTMLButtonElement;

const titleOverlayEl = document.getElementById('title-overlay')!;
const titleKickerEl = document.getElementById('title-kicker')!;
const titleJpSubtitleEl = document.getElementById('title-jp-subtitle')!;
const titleProgressPillEl = document.getElementById('title-progress-pill')!;
const titleStageListEl = document.getElementById('title-stage-list')!;
const btnTitlePlay = document.getElementById('btn-title-play') as HTMLButtonElement;
const btnDailyPlay = document.getElementById('btn-daily-play') as HTMLButtonElement;
const dailyPlayTitleEl = document.getElementById('daily-play-title')!;
const dailyPlayMetaEl = document.getElementById('daily-play-meta')!;
const btnDailyPrev = document.getElementById('btn-daily-prev') as HTMLButtonElement;
const btnDailyNext = document.getElementById('btn-daily-next') as HTMLButtonElement;
const btnDailyRand = document.getElementById('btn-daily-rand') as HTMLButtonElement;
const btnTitleTutorial = document.getElementById('btn-title-tutorial') as HTMLButtonElement;
const btnTitleStats = document.getElementById('btn-title-stats') as HTMLButtonElement;
const statsOverlayEl = document.getElementById('stats-overlay')!;
const statsKickerEl = document.getElementById('stats-kicker')!;
const statsHeadingEl = document.getElementById('stats-heading')!;
const statsGridEl = document.getElementById('stats-grid')!;
const statsAchTitleEl = document.getElementById('stats-ach-title')!;
const statsAchListEl = document.getElementById('stats-ach-list')!;
const btnStatsClose = document.getElementById('btn-stats-close') as HTMLButtonElement;
const btnStatsReset = document.getElementById('btn-stats-reset') as HTMLButtonElement;
const confirmResetOverlayEl = document.getElementById('confirm-reset-overlay')!;
const confirmResetHeadingEl = document.getElementById('confirm-reset-heading')!;
const confirmResetDescEl = document.getElementById('confirm-reset-desc')!;
const btnConfirmResetYes = document.getElementById('btn-confirm-reset-yes') as HTMLButtonElement;
const btnConfirmResetNo = document.getElementById('btn-confirm-reset-no') as HTMLButtonElement;
const btnLangJa = document.getElementById('btn-lang-ja') as HTMLButtonElement;
const btnLangEn = document.getElementById('btn-lang-en') as HTMLButtonElement;

const countdownOverlayEl = document.getElementById('countdown-overlay')!;
const countdownTextEl = document.getElementById('countdown-text')!;

const tutorialCursorEl = document.getElementById('tutorial-cursor')!;
const tutorialRippleEl = document.getElementById('tutorial-ripple')!;
const tutorialPanelEl = document.getElementById('tutorial-panel')!;
const tutorialStepBadgeEl = document.getElementById('tutorial-step-badge')!;
const tutorialDotsEl = document.getElementById('tutorial-dots')!;
const tutorialTitleEl = document.getElementById('tutorial-title')!;
const tutorialDescEl = document.getElementById('tutorial-desc')!;
const tutorialCompleteOverlayEl = document.getElementById('tutorial-complete-overlay')!;
const tutDoneKickerEl = document.getElementById('tut-done-kicker')!;
const tutDoneHeadingEl = document.getElementById('tut-done-heading')!;
const tutDoneDescEl = document.getElementById('tut-done-desc')!;
const btnTutDoneReplay = document.getElementById('btn-tut-done-replay') as HTMLButtonElement;
const btnTutDoneTitle = document.getElementById('btn-tut-done-title') as HTMLButtonElement;

const resultOverlayEl = document.getElementById('result-overlay')!;
const resultFxCanvasEl = document.getElementById('result-fx-canvas') as HTMLCanvasElement;
const resultCardEl = document.getElementById('result-card')!;
const resultKickerEl = document.getElementById('result-kicker')!;
const resultHeadingEl = document.getElementById('result-heading')!;
const resultRankEl = document.getElementById('result-rank')!;
const resultTimeLabelEl = document.getElementById('result-time-label')!;
const resultNewBestEl = document.getElementById('result-new-best')!;
const resultTimeEl = document.getElementById('result-time')!;
const resultBestSubEl = document.getElementById('result-best-sub')!;
const resultMovesEl = document.getElementById('result-moves')!;
const resultBonusesEl = document.getElementById('result-bonuses')!;
const resultSnapshotEl = document.getElementById('result-snapshot') as HTMLImageElement;

const shareLabelEl = document.getElementById('share-label')!;
const btnShareImage = document.getElementById('btn-share-image') as HTMLButtonElement;
const btnShareX = document.getElementById('btn-share-x') as HTMLButtonElement;
const btnShareBsky = document.getElementById('btn-share-bsky') as HTMLButtonElement;
const btnShareThreads = document.getElementById('btn-share-threads') as HTMLButtonElement;
const btnShareLine = document.getElementById('btn-share-line') as HTMLButtonElement;
const btnShareCopy = document.getElementById('btn-share-copy') as HTMLButtonElement;

const btnNextStage = document.getElementById('btn-next-stage') as HTMLButtonElement;
const btnRetry = document.getElementById('btn-retry') as HTMLButtonElement;
const btnDownloadShot = document.getElementById('btn-download-shot') as HTMLButtonElement;
const btnInspect = document.getElementById('btn-inspect') as HTMLButtonElement;
const btnResultTitle = document.getElementById('btn-result-title') as HTMLButtonElement;
const btnReturnResult = document.getElementById('btn-return-result') as HTMLButtonElement;

const sfx = new SoundEffects();
const playFx = new ResultEffects(playFxCanvasEl);
const resultFx = new ResultEffects(resultFxCanvasEl);
let lang: Language = loadLanguage();
let screen: AppScreen = 'title';
let selectedStageId = STAGES[0].id;
let dailyDateKey = getTodayDateKey();
let currentDaily: GeneratedDailyResult | null = null;
let activeStage: StageDefinition = STAGES[0];
let game: GameStateManager;
let stageScene: StageScene;
let unsubscribeGame: (() => void) | null = null;
let countdownTimers: number[] = [];
let resultAnimTimers: number[] = [];
let resultRollRafId = 0;
let resultSafetyTimer = 0;
let copyResetTimer = 0;
let shareImageResetTimer = 0;
let comboCount = 0;
let comboHideTimer = 0;
let confirmModalMode: 'data' | 'board' | 'home' = 'data';
let lastSnapshotDataUrl = '';
let lastResultCardDataUrl = '';
let lastClearSnap: GameSnapshot | null = null;
let lastClearSaved: ClearRecordResult | null = null;

const tutorial = new TutorialController({
  getGame: () => game,
  getScene: () => stageScene,
  viewportEl,
  cursorEl: tutorialCursorEl,
  rippleEl: tutorialRippleEl,
  resetBtnEl: btnReset,
  onStepChange: () => {
    tutorialCompleteOverlayEl.classList.add('hidden');
    renderTutorialPanel();
  },
  onComplete: () => {
    if (screen === 'tutorial') {
      tutorialCompleteOverlayEl.classList.remove('hidden');
    }
  },
});

function renderTutorialPanel(): void {
  const t = getStrings(lang);
  const idx = tutorial.getStepIndex();
  const copy = t.tutorialSteps[idx] ?? t.tutorialSteps[0];
  tutorialStepBadgeEl.textContent = copy.badge;
  tutorialTitleEl.textContent = copy.title;
  tutorialDescEl.textContent = copy.desc;

  tutDoneKickerEl.textContent = t.tutorialDoneKicker;
  tutDoneHeadingEl.textContent = t.tutorialDoneHeading;
  tutDoneDescEl.textContent = t.tutorialDoneDesc;
  btnTutDoneReplay.textContent = t.tutorialDoneReplay;
  btnTutDoneTitle.textContent = t.tutorialDoneTitle;

  tutorialDotsEl.innerHTML = '';
  for (let i = 0; i < TUTORIAL_STEP_COUNT; i++) {
    const dot = document.createElement('button');
    dot.type = 'button';
    dot.className = `tutorial-dot${i === idx ? ' active' : ''}`;
    dot.setAttribute('aria-label', `Step ${i + 1}`);
    dot.addEventListener('click', () => tutorial.goToStep(i));
    tutorialDotsEl.appendChild(dot);
  }
}

function startTutorialMode(): void {
  resetCombo();
  playFx.stop();
  clearCountdownTimers();
  hideResultModal();
  clearLastResultData();
  tutorialCompleteOverlayEl.classList.add('hidden');
  titleOverlayEl.classList.add('hidden');
  hudTopEl.classList.remove('hidden');
  zoomControlsEl.classList.add('hidden');
  tutorialPanelEl.classList.remove('hidden');
  screen = 'tutorial';

  if (activeStage.id !== STAGES[0].id) {
    mountStage(STAGES[0]);
  }
  stageScene.setInteractionLocked(true);
  stageScene.setTitleOrbit(false);
  stageScene.resetCamera();
  tutorial.start(0);
}

function getShareableGameUrl(): string {
  return window.location.href.split('#')[0];
}

function applyLanguageUI(): void {
  const t = getStrings(lang);
  document.documentElement.lang = lang;
  document.title = t.pageTitle;

  btnLangJa.classList.toggle('active', lang === 'ja');
  btnLangEn.classList.toggle('active', lang === 'en');

  titleKickerEl.textContent = t.titleKicker;
  titleJpSubtitleEl.textContent = t.titleSubtitle || '\u00A0';
  titleJpSubtitleEl.style.visibility = t.titleSubtitle ? 'visible' : 'hidden';
  titleJpSubtitleEl.classList.remove('hidden');
  btnTitlePlay.textContent = t.playButton;
  btnTitleTutorial.textContent = t.tutorialButton;
  btnTitleStats.textContent = lang === 'ja' ? '📊 スタッツ' : '📊 Stats';


  movesPillEl.title = t.hudMovesTooltip;
  btnReset.title = t.resetTooltip;
  btnCamera.title = t.cameraTooltip;
  btnMute.title = t.muteTooltip;
  btnHome.title = t.homeTooltip;
  btnZoomIn.title = lang === 'ja' ? 'ズームイン' : 'Zoom in';
  btnZoomOut.title = lang === 'ja' ? 'ズームアウト' : 'Zoom out';
  btnReturnResult.textContent = t.returnResult;

  resultKickerEl.textContent = t.resultKicker;
  resultTimeLabelEl.textContent = t.clearTimeLabel;
  resultNewBestEl.textContent = t.newBestBadge;
  shareLabelEl.textContent = t.shareLabel;
  btnShareImage.textContent = t.shareWithImageBtn;
  btnShareImage.classList.remove('copied');
  btnShareCopy.textContent = t.copyLabel;
  btnShareCopy.classList.remove('copied');

  btnNextStage.textContent = t.nextStageBtn;
  btnRetry.textContent = t.retryBtn;
  btnDownloadShot.textContent = t.saveShotBtn;
  btnInspect.textContent = t.inspectBtn;
  btnResultTitle.textContent = t.titleBtn;

  renderTitleScreen();
  renderTutorialPanel();
  if (game) {
    renderUI(game.getSnapshot());
  }
  if (lastClearSnap && lastClearSaved && screen === 'cleared') {
    populateResultTexts(lastClearSnap, lastClearSaved);
  }
}

function setLanguage(next: Language): void {
  if (lang === next) return;
  lang = next;
  saveLanguage(lang);
  applyLanguageUI();
}

function clearCountdownTimers(): void {
  for (const id of countdownTimers) window.clearTimeout(id);
  countdownTimers = [];
  countdownOverlayEl.classList.add('hidden');
}

function mountStage(stage: StageDefinition): void {
  if (unsubscribeGame) {
    unsubscribeGame();
    unsubscribeGame = null;
  }
  if (stageScene) {
    stageScene.dispose();
  }
  viewportEl.innerHTML = '';

  activeStage = stage;
  game = new GameStateManager(stage);
  stageScene = new StageScene(viewportEl, game, (elapsedMs) => {
    timerValueEl.textContent = formatTimeMs(elapsedMs);
    syncIssuePins();
  });
  stageScene.setInteractionLocked(screen !== 'playing');

  unsubscribeGame = game.subscribe((snap, event) => renderUI(snap, event));
  renderUI(game.getSnapshot());

  if (import.meta.env.DEV) {
    (window as unknown as Record<string, unknown>).__PLUG_DEBUG__ = {
      getCoords: () => stageScene.getDebugScreenCoords(),
      getSnapshot: () => game.getSnapshot(),
      goToTutorialStep: (step: number) => {
        if (screen !== 'tutorial') startTutorialMode();
        tutorial.goToStep(step);
      },
    };
  }
}

function renderStatsModal(): void {
  const s = loadStats();
  const isJa = lang === 'ja';
  statsKickerEl.textContent = 'PLAYER STATS';
  statsHeadingEl.textContent = isJa ? 'プレイ統計' : 'Player Stats';
  statsAchTitleEl.textContent = isJa ? '特殊アチーブメント達成回数' : 'Special Achievements';
  btnStatsClose.textContent = isJa ? '閉じる' : 'Close';
  btnStatsReset.textContent = isJa ? '🗑 データをリセット' : '🗑 Reset All Data';

  const tiles = [
    { label: isJa ? '総クリア回数' : 'Total Clears', value: `${s.totalClears}` },
    { label: isJa ? '総クリア時間' : 'Total Time', value: formatTimeMs(s.totalPlayTimeMs) },
    { label: isJa ? 'タップ（回転）' : 'Taps (Rotate)', value: `${s.totalTaps}` },
    { label: isJa ? 'ドラッグ回数' : 'Drags', value: `${s.totalDrags}` },
    { label: isJa ? '干渉回数' : 'Collisions', value: `${s.totalCollisions}` },
    { label: isJa ? 'USB裏表ミス' : 'USB Flip Fails', value: `${s.totalUsbWrongWay}` },
    { label: isJa ? 'リセット回数' : 'Resets', value: `${s.totalResets}` },
    { label: isJa ? '最大コンボ' : 'Max Combo', value: `${s.maxCombo}` },
  ];

  statsGridEl.innerHTML = tiles
    .map(
      (tile) => `
      <div class="stat-tile">
        <div class="stat-tile-value">${tile.value}</div>
        <div class="stat-tile-label">${tile.label}</div>
      </div>`
    )
    .join('');

  statsAchListEl.innerHTML = SPECIAL_ACHIEVEMENTS.map((ach) => {
    const count = s.achievementCounts[ach.id] ?? 0;
    const label = count > 0 ? (isJa ? ach.labelJa : ach.labelEn) : '???';
    return `
      <div class="stats-ach-row${count > 0 ? ' unlocked' : ''}">
        <span>${label}</span>
        <span class="stats-ach-count">${count}${isJa ? '回' : '×'}</span>
      </div>`;
  }).join('');
}

function showStatsModal(): void {
  renderStatsModal();
  statsOverlayEl.classList.remove('hidden');
}

function hideStatsModal(): void {
  statsOverlayEl.classList.add('hidden');
}

function renderDailyBar(): void {
  if (!currentDaily || currentDaily.dateKey !== dailyDateKey) {
    currentDaily = generateDailyStage(dailyDateKey);
  }
  const isJa = lang === 'ja';
  const ratePct = (currentDaily.solutionRate * 100).toFixed(1);
  const archLabel = ARCHETYPE_LABELS[currentDaily.archetype][isJa ? 'ja' : 'en'];
  dailyPlayTitleEl.textContent = isJa ? '📅 デイリーチャレンジ' : '📅 Daily Challenge';
  dailyPlayMetaEl.textContent = isJa
    ? `${dailyDateKey} · ${archLabel} · 正解率 ${ratePct}% (${currentDaily.patterns}通り)`
    : `${dailyDateKey} · ${archLabel} · ${ratePct}% (${currentDaily.patterns} patterns)`;
}

function renderTitleScreen(): void {
  renderDailyBar();
  const t = getStrings(lang);
  const progress = loadProgress();
  const clearedCount = STAGES.filter((s) => progress.stages[s.id]?.cleared).length;
  titleProgressPillEl.textContent = `CLEAR ${clearedCount} / ${STAGES.length}`;
  titleProgressPillEl.classList.toggle('all-cleared', clearedCount === STAGES.length && STAGES.length > 0);

  titleStageListEl.innerHTML = '';
  STAGES.forEach((stage, idx) => {
    const rec = progress.stages[stage.id] ?? getStageRecord(stage.id);
    const prevStage = idx > 0 ? STAGES[idx - 1] : null;
    const isUnlocked = !prevStage || Boolean(progress.stages[prevStage.id]?.cleared);

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `stage-item${stage.id === selectedStageId ? ' selected' : ''}${isUnlocked ? '' : ' locked'}`;
    btn.dataset.stageId = stage.id;
    btn.disabled = !isUnlocked;

    const rankClass = !isUnlocked ? 'locked' : rec.bestRank ? `rank-${rec.bestRank}` : 'unplayed';
    const rankText = !isUnlocked ? '🔒' : rec.bestRank ?? String(stage.number);
    const displayTitle = isUnlocked ? getStageDisplayTitle(stage, lang) : '???';
    const newBadgeHtml = isUnlocked && !rec.cleared ? '<span class="stage-new-badge">NEW!</span>' : '';
    const statusText = !isUnlocked
      ? lang === 'ja'
        ? `STAGE ${prevStage!.number} クリアで開放`
        : `Clear Stage ${prevStage!.number} to unlock`
      : rec.cleared
        ? t.clearCount(rec.clearCount)
        : t.notCleared;
    const bestTimeText =
      isUnlocked && rec.bestTimeMs !== null ? formatTimeMs(rec.bestTimeMs) : '--:--.--';
    const bestMovesText =
      isUnlocked && rec.bestTimeMoves !== null
        ? t.refMovesShort(rec.bestTimeMoves)
        : isUnlocked
          ? t.bestTimeLabel
          : '';

    btn.innerHTML = `
      <div class="stage-item-left">
        <div class="stage-mini-rank ${rankClass}">${rankText}</div>
        <div class="stage-item-info">
          <div class="stage-item-title-row">
            <span class="stage-item-title">${displayTitle}</span>
            ${newBadgeHtml}
          </div>
          <div class="stage-item-status${isUnlocked && rec.cleared ? ' cleared' : ''}">${statusText}</div>
        </div>
      </div>
      <div class="stage-item-right">
        <div class="stage-best-time${!isUnlocked || rec.bestTimeMs === null ? ' empty' : ''}">${bestTimeText}</div>
        <div class="stage-best-moves">${bestMovesText}</div>
      </div>
    `;

    if (isUnlocked) {
      btn.addEventListener('click', () => {
        selectedStageId = stage.id;
        startStageWithCountdown(stage, true);
      });
    }

    titleStageListEl.appendChild(btn);
  });
}

function resetCombo(): void {
  comboCount = 0;
  window.clearTimeout(comboHideTimer);
  comboPopEl.classList.add('hidden');
  comboPopEl.classList.remove('animate', 'tier-3', 'tier-4', 'tier-5');
}

function triggerComboPop(combo: number): void {
  if (combo < 2 || screen !== 'playing') return;
  const suffix = combo >= 5 ? ' ✨' : combo >= 4 ? ' 🔥' : combo >= 3 ? ' ⚡' : '!';
  comboPopEl.textContent = `${combo} COMBO${suffix}`;
  comboPopEl.classList.remove('hidden', 'animate', 'tier-3', 'tier-4', 'tier-5');
  if (combo >= 5) comboPopEl.classList.add('tier-5');
  else if (combo >= 4) comboPopEl.classList.add('tier-4');
  else if (combo >= 3) comboPopEl.classList.add('tier-3');
  void comboPopEl.offsetWidth;
  comboPopEl.classList.add('animate');

  playFx.sparkAt(0.5, 0.22, combo);

  window.clearTimeout(comboHideTimer);
  comboHideTimer = window.setTimeout(() => {
    comboPopEl.classList.add('hidden');
    comboPopEl.classList.remove('animate');
  }, 860);
}

function clearLastResultData(): void {
  lastSnapshotDataUrl = '';
  lastResultCardDataUrl = '';
  lastClearSnap = null;
  lastClearSaved = null;
}

function clearShareTimers(): void {
  window.clearTimeout(copyResetTimer);
  copyResetTimer = 0;
  window.clearTimeout(shareImageResetTimer);
  shareImageResetTimer = 0;
}

function formatShortIssueLabel(reason: string | undefined): string {
  const isJa = lang === 'ja';
  if (!reason) return isJa ? '干渉' : 'Blocked';
  if (reason.includes('USB-Aの裏表')) return isJa ? 'USB裏表' : 'Flip USB';
  if (reason.includes('プラグの向き') || reason.includes('ピンの向き')) {
    return isJa ? '向き違い' : 'Rotate';
  }
  if (reason.includes('主電源スイッチ')) return isJa ? 'スイッチ干渉' : 'Switch!';
  if (reason.includes('机の天板')) return isJa ? '机と干渉' : 'Desk!';
  if (reason.includes('電源タップ本体')) return isJa ? 'タップ干渉' : 'Strip!';
  if (reason.includes('隣のプラグ')) return isJa ? '隣と干渉' : 'Overlap';
  return isJa ? '干渉' : 'Issue';
}

const issuePinEls = new Map<string, HTMLDivElement>();

function clearIssuePins(): void {
  for (const el of issuePinEls.values()) el.remove();
  issuePinEls.clear();
}

function syncIssuePins(): void {
  if (!game || !stageScene || (screen !== 'playing' && screen !== 'tutorial')) {
    if (issuePinEls.size > 0) clearIssuePins();
    return;
  }
  const snap = game.getSnapshot();
  if (snap.isCleared) {
    if (issuePinEls.size > 0) clearIssuePins();
    return;
  }

  const activeKeys = new Set<string>();
  const vw = viewportEl.clientWidth || 1;
  const vh = viewportEl.clientHeight || 1;

  const upsertPin = (key: string, label: string, worldPos: ReturnType<StageScene['getDeviceCenterWorld']>): void => {
    if (!worldPos) return;
    const pt = stageScene.projectWorldToViewport(worldPos);
    if (pt.x < -40 || pt.x > vw + 40 || pt.y < -40 || pt.y > vh + 40) return;

    activeKeys.add(key);
    let el = issuePinEls.get(key);
    if (!el) {
      el = document.createElement('div');
      el.className = 'issue-pin';
      issuePinsLayerEl.appendChild(el);
      issuePinEls.set(key, el);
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
    const wp = stageScene.getDeviceCenterWorld(ev.deviceId);
    upsertPin(`d:${ev.deviceId}`, formatShortIssueLabel(ev.reason), wp);
  }

  for (const ev of Object.values(snap.evaluation.adapters)) {
    if (ev.status !== 'conflict' && ev.status !== 'wrong_orientation') continue;
    const adState = snap.adapters[ev.adapterId];
    if (adState?.hostAdapterId) {
      const hostEv = snap.evaluation.adapters[adState.hostAdapterId];
      if (hostEv && hostEv.status === ev.status && hostEv.reason === ev.reason) continue;
    }
    const wp = stageScene.getAdapterCenterWorld(ev.adapterId);
    upsertPin(`a:${ev.adapterId}`, formatShortIssueLabel(ev.reason), wp);
  }

  for (const [k, el] of issuePinEls.entries()) {
    if (!activeKeys.has(k)) {
      el.remove();
      issuePinEls.delete(k);
    }
  }
}

function showTitleScreen(): void {
  resetCombo();
  playFx.stop();
  tutorial.stop();
  tutorialPanelEl.classList.add('hidden');
  tutorialCompleteOverlayEl.classList.add('hidden');
  clearCountdownTimers();
  hideResultModal();
  clearLastResultData();
  screen = 'title';
  hudTopEl.classList.add('hidden');
  zoomControlsEl.classList.add('hidden');
  statusBannerEl.classList.add('hidden');
  game.restartFresh();
  stageScene.setInteractionLocked(true);
  stageScene.resetCamera();
  stageScene.setTitleOrbit(true);
  renderTitleScreen();
  titleOverlayEl.classList.remove('hidden');
}

function triggerCountdownVisual(label: string, mode: 'digit' | 'go' | 'intro'): void {
  countdownOverlayEl.classList.remove('hidden');
  countdownTextEl.textContent = label;
  countdownTextEl.classList.remove('pop', 'go', 'intro-line');
  void countdownTextEl.offsetWidth;
  if (mode === 'go') countdownTextEl.classList.add('go');
  else if (mode === 'intro') countdownTextEl.classList.add('intro-line');
  else countdownTextEl.classList.add('pop');
}

function startStageWithCountdown(stage: StageDefinition, freshRestart: boolean): void {
  resetCombo();
  playFx.stop();
  tutorial.stop();
  tutorialPanelEl.classList.add('hidden');
  tutorialCompleteOverlayEl.classList.add('hidden');
  clearCountdownTimers();
  hideResultModal();
  clearLastResultData();
  titleOverlayEl.classList.add('hidden');
  hudTopEl.classList.remove('hidden');
  zoomControlsEl.classList.add('hidden');
  selectedStageId = stage.id;
  screen = 'countdown';

  if (activeStage.id !== stage.id) {
    mountStage(stage);
  } else if (freshRestart) {
    game.restartFresh();
  } else {
    game.resetStage(true);
  }

  stageScene.setInteractionLocked(true);
  stageScene.setTitleOrbit(false);
  stageScene.resetCamera();

  const introLine = lang === 'ja' ? stage.introLineJa : stage.introLineEn;
  const introOffsetMs = introLine ? 1200 : 0;
  if (introLine) {
    triggerCountdownVisual(introLine, 'intro');
    stageScene.focusIntroCamera(stage.id);
    const resetCamId = window.setTimeout(() => {
      if (screen !== 'countdown') return;
      stageScene.resetCamera();
    }, introOffsetMs);
    countdownTimers.push(resetCamId);
  }

  const stepMs = 600;
  const steps = ['3', '2', '1'];

  steps.forEach((digit, idx) => {
    const id = window.setTimeout(() => {
      if (screen !== 'countdown') return;
      triggerCountdownVisual(digit, 'digit');
      sfx.playCountdownTick();
    }, introOffsetMs + idx * stepMs);
    countdownTimers.push(id);
  });

  const goId = window.setTimeout(() => {
    if (screen !== 'countdown') return;
    screen = 'playing';
    triggerCountdownVisual('GO!', 'go');
    sfx.playCountdownGo();
    stageScene.setInteractionLocked(false);
    zoomControlsEl.classList.remove('hidden');
    game.startRun();

    const hideId = window.setTimeout(() => {
      countdownOverlayEl.classList.add('hidden');
    }, 520);
    countdownTimers.push(hideId);
  }, introOffsetMs + steps.length * stepMs);
  countdownTimers.push(goId);
}

function renderUI(snap: GameSnapshot, event?: GameEvent): void {
  const t = getStrings(lang);
  const { stage, evaluation } = snap;
  stageBadgeEl.textContent = stage.number > 0 ? `STAGE ${stage.number}` : 'DAILY';

  timerPillEl.classList.toggle('running', snap.timerRunning);
  timerPillEl.classList.toggle('cleared', snap.isCleared);
  timerValueEl.textContent = formatTimeMs(snap.clearTimeMs ?? snap.elapsedMs);
  movesValueEl.textContent = t.hudMoves(snap.moveCount);

  powerCountEl.textContent = `${evaluation.poweredCount} / ${evaluation.totalCount}`;
  powerPillEl.classList.toggle('complete', snap.isCleared);

  const devIssues = Object.values(evaluation.devices).filter(
    (d) => d.status === 'conflict' || d.status === 'wrong_orientation'
  );
  const adapterIssues = Object.values(evaluation.adapters).filter(
    (a) => a.status === 'conflict' || a.status === 'wrong_orientation'
  );
  const firstReason = devIssues[0]?.reason ?? adapterIssues[0]?.reason;

  if (
    (devIssues.length > 0 || adapterIssues.length > 0) &&
    !snap.isCleared &&
    screen === 'tutorial'
  ) {
    statusBannerEl.className = 'status-banner error';
    statusBannerEl.textContent = `⚠ ${localizeWarningReason(firstReason, lang)}`;
  } else {
    statusBannerEl.className = 'status-banner hidden';
    statusBannerEl.textContent = '';
  }
  syncIssuePins();

  if (event) {
    const isPlaying = screen === 'playing';
    switch (event.type) {
      case 'placed':
      case 'placed_on_adapter':
      case 'adapter_placed':
      case 'adapter_placed_on_adapter': {
        const isUsbWrongWay =
          'wrongOrientation' in event &&
          Boolean(event.wrongOrientation) &&
          'deviceId' in event &&
          game.getSnapshot().placements[event.deviceId]?.mode === 'usb-a';
        if (isPlaying) {
          incrementStats({
            totalDrags: 1,
            totalCollisions: event.valid ? 0 : 1,
            totalUsbWrongWay: isUsbWrongWay ? 1 : 0,
          });
        }
        if (event.valid) {
          if (isPlaying) {
            comboCount += 1;
            incrementStats({ maxCombo: comboCount });
            sfx.playSnap(comboCount);
            triggerComboPop(comboCount);
          } else {
            sfx.playSnap(1);
          }
        } else {
          resetCombo();
          sfx.playConflict();
        }
        break;
      }
      case 'rotated':
      case 'adapter_rotated': {
        const isUsbWrongWay =
          event.type === 'rotated' &&
          Boolean(event.wrongOrientation) &&
          game.getSnapshot().placements[event.deviceId]?.mode === 'usb-a';
        if (isPlaying) {
          incrementStats({
            totalTaps: 1,
            totalCollisions: event.valid ? 0 : 1,
            totalUsbWrongWay: isUsbWrongWay ? 1 : 0,
          });
        }
        if (event.valid) {
          sfx.playRotate();
        } else {
          resetCombo();
          sfx.playConflict();
        }
        break;
      }
      case 'unplugged':
      case 'adapter_unplugged':
        if (isPlaying) {
          incrementStats({ totalDrags: 1 });
        }
        resetCombo();
        sfx.playUnplug();
        break;
      case 'cleared': {
        screen = 'cleared';
        zoomControlsEl.classList.add('hidden');
        stageScene.setInteractionLocked(true);
        sfx.playClear();
        incrementStats({
          totalClears: 1,
          totalPlayTimeMs: event.clearTimeMs,
        });
        const saved = recordStageClear(
          stage.id,
          event.clearTimeMs,
          event.rank,
          snap.moveCount
        );
        const earned = evaluateClearAchievements(snap);
        if (earned.length > 0) unlockAchievements(earned);
        lastClearSnap = snap;
        lastClearSaved = saved;
        renderTitleScreen();
        showResultModal(snap, saved);
        break;
      }
      case 'reset':
        if (isPlaying) {
          incrementStats({ totalResets: 1 });
        }
        resetCombo();
        hideResultModal();
        stageScene.resetCamera();
        break;
    }
  }
}

function getResultBonuses(snap: GameSnapshot): { label: string; secret?: boolean }[] {
  const t = getStrings(lang);
  const bonuses: { label: string; secret?: boolean }[] = [];
  if (snap.resetCount === 0) bonuses.push({ label: t.bonusNoReset });
  const usbDirect = Object.values(snap.placements).filter(
    (p) => p.socketId !== null && p.mode !== 'ac'
  ).length;
  if (usbDirect > 0) bonuses.push({ label: t.bonusDirectUsb(usbDirect) });
  const earned = evaluateClearAchievements(snap);
  for (const achId of earned) {
    const def = SPECIAL_ACHIEVEMENTS.find((a) => a.id === achId);
    if (def) {
      bonuses.push({ label: lang === 'ja' ? def.labelJa : def.labelEn, secret: true });
    }
  }
  return bonuses;
}

async function ensureResultCardDataUrl(): Promise<string> {
  if (lastResultCardDataUrl) return lastResultCardDataUrl;
  if (!lastClearSnap || !lastClearSaved) return lastSnapshotDataUrl;
  lastResultCardDataUrl = await renderResultCardDataUrl({
    stage: lastClearSnap.stage,
    lang,
    clearTimeMs: lastClearSnap.clearTimeMs ?? lastClearSnap.elapsedMs,
    rank: lastClearSnap.rank ?? 'C',
    moveCount: lastClearSnap.moveCount,
    dragCount: lastClearSnap.dragCount,
    tapCount: lastClearSnap.tapCount,
    isNewBest: lastClearSaved.isNewBest,
    bonuses: getResultBonuses(lastClearSnap),
    boardSnapshotDataUrl: lastSnapshotDataUrl,
  });
  return lastResultCardDataUrl;
}

function populateResultTexts(snap: GameSnapshot, saved: ClearRecordResult): void {
  const t = getStrings(lang);
  const rank = snap.rank ?? 'C';
  const clearMs = snap.clearTimeMs ?? snap.elapsedMs;
  resultHeadingEl.textContent =
    snap.stage.number > 0
      ? t.stageClearHeading(snap.stage.number)
      : `${getStageDisplayTitle(snap.stage, lang)} CLEAR!`;
  resultRankEl.textContent = rank;
  resultRankEl.className = `rank-badge rank-${rank}`;
  resultTimeEl.textContent = formatTimeMs(clearMs);

  resultNewBestEl.classList.toggle('hidden', !saved.isNewBest);
  if (saved.isNewBest && saved.prevBestTimeMs !== null) {
    const diff = saved.prevBestTimeMs - clearMs;
    resultBestSubEl.textContent = t.newBestImproved(formatTimeMs(diff));
    resultBestSubEl.className = 'result-best-sub improved';
  } else if (saved.isNewBest) {
    resultBestSubEl.textContent = t.firstClearSaved;
    resultBestSubEl.className = 'result-best-sub improved';
  } else if (saved.record.bestTimeMs !== null) {
    resultBestSubEl.textContent = t.bestSub(formatTimeMs(saved.record.bestTimeMs));
    resultBestSubEl.className = 'result-best-sub';
  } else {
    resultBestSubEl.textContent = '';
    resultBestSubEl.className = 'result-best-sub';
  }

  resultMovesEl.textContent = t.hudMoves(snap.moveCount);

  const bonuses = getResultBonuses(snap);
  lastResultCardDataUrl = '';

  resultBonusesEl.innerHTML = bonuses
    .map(
      (b, i) =>
        `<span class="bonus-tag${b.secret ? ' secret-achievement' : ''}" style="animation-delay: ${460 + i * 95}ms">${b.label}</span>`
    )
    .join('');

  btnShareImage.textContent = t.shareWithImageBtn;
  btnShareImage.classList.remove('copied');
  btnShareCopy.textContent = t.copyLabel;
  btnShareCopy.classList.remove('copied');

  const curIdx = STAGES.findIndex((s) => s.id === snap.stage.id);
  const hasNext = curIdx >= 0 && curIdx < STAGES.length - 1;
  btnNextStage.classList.toggle('hidden', !hasNext);
  btnRetry.className = hasNext ? 'secondary-btn' : 'primary-btn';
}

function clearResultAnimations(): void {
  cancelAnimationFrame(resultRollRafId);
  for (const id of resultAnimTimers) window.clearTimeout(id);
  resultAnimTimers = [];
  resultFx.stop();
  resultCardEl.classList.remove('slam');
  resultRankEl.classList.remove('rank-slam');
}

function playResultDopamineSequence(snap: GameSnapshot, saved: ClearRecordResult): void {
  clearResultAnimations();
  const clearMs = snap.clearTimeMs ?? snap.elapsedMs;
  const rank = snap.rank ?? 'C';

  // 1. Immediate confetti + electric sparks cannon burst!
  resultFx.burst(rank, saved.isNewBest);

  // 2. Slot-machine time roll-up (00:00.00 -> clearMs over 460ms with rising digital tick SFX!)
  const rollDuration = 460;
  const startTime = performance.now();
  let lastTickStep = -1;
  resultRankEl.style.opacity = '0';

  const rollFrame = (now: number): void => {
    const raw = Math.min(1, (now - startTime) / rollDuration);
    const eased = 1 - Math.pow(1 - raw, 3);
    resultTimeEl.textContent = formatTimeMs(Math.round(clearMs * eased));

    const tickStep = Math.floor(raw * 10);
    if (tickStep > lastTickStep && raw < 1) {
      lastTickStep = tickStep;
      sfx.playResultTick(raw);
    }

    if (raw < 1) {
      resultRollRafId = requestAnimationFrame(rollFrame);
      return;
    }

    // 3. Final lock-in: Rank stamp SLAM + card micro-shake + bass/chime impact!
    resultTimeEl.textContent = formatTimeMs(clearMs);
    resultRankEl.style.opacity = '';
    resultRankEl.classList.remove('rank-slam');
    resultCardEl.classList.remove('slam');
    void resultRankEl.offsetWidth;
    resultRankEl.classList.add('rank-slam');
    resultCardEl.classList.add('slam');
    sfx.playRankSlam(rank === 'S' || rank === 'A' || saved.isNewBest);

    // Extra second celebratory burst for S rank, NEW BEST, or secret achievement!
    if (rank === 'S' || saved.isNewBest || evaluateClearAchievements(snap).length > 0) {
      resultFx.burst(rank === 'S' || evaluateClearAchievements(snap).length > 0 ? 'S' : rank, true);
    }
  };
  resultRollRafId = requestAnimationFrame(rollFrame);

  // 4. Staggered bonus pop SFX synced with each bonus-tag CSS pop-in!
  const bonusCount = resultBonusesEl.children.length;
  for (let i = 0; i < bonusCount; i++) {
    const tid = window.setTimeout(() => {
      if (screen === 'cleared') sfx.playBonusPop(i);
    }, 460 + i * 95);
    resultAnimTimers.push(tid);
  }
}

function showResultModal(snap: GameSnapshot, saved: ClearRecordResult): void {
  btnReturnResult.classList.add('hidden');
  let opened = false;

  const openModalWithShot = (shotDataUrl: string): void => {
    if (opened || !game.getSnapshot().isCleared || screen !== 'cleared') return;
    opened = true;
    lastSnapshotDataUrl = shotDataUrl;
    resultSnapshotEl.src = lastSnapshotDataUrl;
    populateResultTexts(snap, saved);
    resultOverlayEl.classList.remove('hidden');
    playResultDopamineSequence(snap, saved);
  };

  stageScene.moveToClearShowcaseAndCapture(openModalWithShot);

  // Safety net in case the clear camera animation is throttled (e.g. tab switch)
  window.clearTimeout(resultSafetyTimer);
  resultSafetyTimer = window.setTimeout(() => {
    resultSafetyTimer = 0;
    if (!opened && game.getSnapshot().isCleared && screen === 'cleared') {
      openModalWithShot(stageScene.captureScreenshot());
    }
  }, 950);
}

function hideResultModal(): void {
  window.clearTimeout(resultSafetyTimer);
  resultSafetyTimer = 0;
  clearShareTimers();
  clearResultAnimations();
  resultOverlayEl.classList.add('hidden');
  btnReturnResult.classList.add('hidden');
}

function getCurrentSharePayload(): SharePayload | null {
  if (!lastClearSnap || !lastClearSaved) return null;
  return {
    stage: lastClearSnap.stage,
    clearTimeMs: lastClearSnap.clearTimeMs ?? lastClearSnap.elapsedMs,
    rank: lastClearSnap.rank ?? 'C',
    moveCount: lastClearSnap.moveCount,
    isNewBest: lastClearSaved.isNewBest,
    lang,
    gameUrl: getShareableGameUrl(),
  };
}

async function dataUrlToPngBlob(dataUrl: string): Promise<Blob | null> {
  if (!dataUrl) return null;
  try {
    const res = await fetch(dataUrl);
    return await res.blob();
  } catch {
    return null;
  }
}

async function copyScreenshotImageToClipboard(): Promise<boolean> {
  if (!lastSnapshotDataUrl || typeof ClipboardItem === 'undefined' || !navigator.clipboard?.write) {
    return false;
  }
  try {
    const cardUrl = await ensureResultCardDataUrl();
    const blob = await dataUrlToPngBlob(cardUrl);
    if (!blob) return false;
    await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
    return true;
  } catch {
    return false;
  }
}

function openSnsShare(platform: SharePlatform): void {
  const payload = getCurrentSharePayload();
  if (!payload) return;
  // Best-effort: copy the 3D clear screenshot to clipboard on PC so user can Ctrl+V right into the post!
  void copyScreenshotImageToClipboard();
  const intentUrl = buildShareIntentUrl(platform, payload);
  window.open(intentUrl, '_blank', 'noopener,noreferrer');
}

async function shareWithScreenshot(): Promise<void> {
  const payload = getCurrentSharePayload();
  if (!payload) return;
  const text = buildClipboardShareText(payload);
  const cardUrl = await ensureResultCardDataUrl();
  const blob = await dataUrlToPngBlob(cardUrl);

  // 1. Mobile / iPad / supported browsers: native Web Share API with PNG screenshot attached!
  if (blob && typeof navigator.share === 'function') {
    const file = new File([blob], `plug-em-all-${payload.stage.id}.png`, { type: 'image/png' });
    const shareData: ShareData = {
      title: "Plug 'Em All",
      text,
      files: [file],
    };
    if (typeof navigator.canShare !== 'function' || navigator.canShare(shareData)) {
      try {
        await navigator.share(shareData);
        return;
      } catch (err) {
        if ((err as { name?: string })?.name === 'AbortError') return;
      }
    }
  }

  // 2. Desktop fallback: copy PNG image directly to clipboard for instant Ctrl+V paste!
  const copied = await copyScreenshotImageToClipboard();
  if (copied) {
    btnShareImage.textContent = getStrings(lang).shareImageCopied;
    btnShareImage.classList.add('copied');
    window.clearTimeout(shareImageResetTimer);
    shareImageResetTimer = window.setTimeout(() => {
      btnShareImage.textContent = getStrings(lang).shareWithImageBtn;
      btnShareImage.classList.remove('copied');
    }, 2400);
    return;
  }

  // 3. Final fallback: download the PNG result card
  if (cardUrl) {
    const link = document.createElement('a');
    link.download = `plug-em-all-${activeStage.id}-${Date.now()}.png`;
    link.href = cardUrl;
    link.click();
  }
}

async function copyShareText(): Promise<void> {
  const payload = getCurrentSharePayload();
  if (!payload) return;
  const text = buildClipboardShareText(payload);

  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(text);
    } else {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
    }
    const t = getStrings(lang);
    btnShareCopy.textContent = t.copiedLabel;
    btnShareCopy.classList.add('copied');
    window.clearTimeout(copyResetTimer);
    copyResetTimer = window.setTimeout(() => {
      btnShareCopy.textContent = getStrings(lang).copyLabel;
      btnShareCopy.classList.remove('copied');
    }, 1800);
  } catch {
    // Ignore clipboard rejection
  }
}

// Language toggle buttons
btnLangJa.addEventListener('click', () => setLanguage('ja'));
btnLangEn.addEventListener('click', () => setLanguage('en'));

// Title Screen buttons
btnTitlePlay.addEventListener('click', () => {
  const stage = STAGES.find((s) => s.id === selectedStageId) ?? STAGES[0];
  startStageWithCountdown(stage, true);
});

btnDailyPlay.addEventListener('click', () => {
  if (!currentDaily || currentDaily.dateKey !== dailyDateKey) {
    currentDaily = generateDailyStage(dailyDateKey);
  }
  startStageWithCountdown(currentDaily.stage, true);
});

btnDailyPrev.addEventListener('click', () => {
  dailyDateKey = shiftDateKey(dailyDateKey, -1);
  currentDaily = null;
  renderDailyBar();
});

btnDailyNext.addEventListener('click', () => {
  dailyDateKey = shiftDateKey(dailyDateKey, 1);
  currentDaily = null;
  renderDailyBar();
});

btnDailyRand.addEventListener('click', () => {
  const offset = Math.floor(Math.random() * 730) - 365;
  dailyDateKey = shiftDateKey(dailyDateKey, offset === 0 ? 1 : offset);
  currentDaily = null;
  renderDailyBar();
});

btnTitleTutorial.addEventListener('click', () => {
  startTutorialMode();
});

btnTitleStats.addEventListener('click', () => {
  showStatsModal();
});

btnStatsClose.addEventListener('click', () => {
  hideStatsModal();
});

function openConfirmModal(mode: 'data' | 'board' | 'home'): void {
  confirmModalMode = mode;
  const isJa = lang === 'ja';
  if (mode === 'data') {
    confirmResetHeadingEl.textContent = isJa ? 'データをリセット？' : 'Reset All Data?';
    confirmResetDescEl.textContent = isJa
      ? 'これまでのクリア記録・ベストタイム・スタッツ・アチーブメントがすべて消去されます。'
      : 'All cleared stages, best times, stats, and achievements will be permanently erased.';
    btnConfirmResetYes.textContent = isJa ? '消去する' : 'Reset';
    btnConfirmResetNo.textContent = isJa ? 'やめる' : 'Cancel';
  } else if (mode === 'home') {
    confirmResetHeadingEl.textContent = isJa ? 'タイトルに戻る？' : 'Return to Title?';
    confirmResetDescEl.textContent = isJa
      ? '現在のプレイ状態は保存されません。'
      : 'Your current progress on this board will be lost.';
    btnConfirmResetYes.textContent = isJa ? 'タイトルに戻る' : 'Return to Title';
    btnConfirmResetNo.textContent = isJa ? 'ステージを続ける' : 'Keep Playing';
  } else {
    confirmResetHeadingEl.textContent = isJa ? '盤面をリセット？' : 'Reset Board?';
    confirmResetDescEl.textContent = isJa
      ? 'プラグとアダプターを初期位置に戻します。'
      : 'Return all plugs and adapters to their starting positions.';
    btnConfirmResetYes.textContent = isJa ? 'リセット' : 'Reset';
    btnConfirmResetNo.textContent = isJa ? 'ステージを続ける' : 'Keep Playing';
  }
  confirmResetOverlayEl.classList.remove('hidden');
}

btnStatsReset.addEventListener('click', () => {
  openConfirmModal('data');
});

btnConfirmResetNo.addEventListener('click', () => {
  confirmResetOverlayEl.classList.add('hidden');
});

btnConfirmResetYes.addEventListener('click', () => {
  confirmResetOverlayEl.classList.add('hidden');
  if (confirmModalMode === 'data') {
    clearAllProgress();
    selectedStageId = STAGES[0].id;
    renderStatsModal();
    renderTitleScreen();
  } else if (confirmModalMode === 'home') {
    showTitleScreen();
  } else {
    resetCombo();
    game.resetStage(true);
    stageScene.resetCamera();
  }
});

confirmResetOverlayEl.addEventListener('click', (e) => {
  if (e.target === confirmResetOverlayEl) {
    confirmResetOverlayEl.classList.add('hidden');
  }
});

statsOverlayEl.addEventListener('click', (e) => {
  if (e.target === statsOverlayEl) hideStatsModal();
});

// Tutorial controls
btnTutDoneReplay.addEventListener('click', () => {
  tutorialCompleteOverlayEl.classList.add('hidden');
  tutorial.start(0);
});
btnTutDoneTitle.addEventListener('click', () => showTitleScreen());

// Top HUD buttons
btnReset.addEventListener('click', () => {
  if (screen === 'title' || screen === 'countdown') return;
  if (screen === 'tutorial') {
    tutorial.replayCurrentStep();
    return;
  }
  if (screen === 'cleared') {
    startStageWithCountdown(activeStage, false);
    return;
  }
  openConfirmModal('board');
});

btnCamera.addEventListener('click', () => {
  stageScene.resetCamera();
});

btnZoomIn.addEventListener('click', () => {
  stageScene.zoomBy(-2.2);
});

btnZoomOut.addEventListener('click', () => {
  stageScene.zoomBy(2.2);
});

btnMute.addEventListener('click', () => {
  const muted = sfx.toggleMute();
  btnMute.textContent = muted ? '🔇' : '🔊';
});

btnHome.addEventListener('click', () => {
  if (screen === 'playing') {
    openConfirmModal('home');
    return;
  }
  showTitleScreen();
});

// 1-Click Share buttons
btnShareImage.addEventListener('click', () => {
  void shareWithScreenshot();
});
btnShareX.addEventListener('click', () => openSnsShare('x'));
btnShareBsky.addEventListener('click', () => openSnsShare('bluesky'));
btnShareThreads.addEventListener('click', () => openSnsShare('threads'));
btnShareLine.addEventListener('click', () => openSnsShare('line'));
btnShareCopy.addEventListener('click', () => {
  void copyShareText();
});

// Result modal buttons
btnNextStage.addEventListener('click', () => {
  const curIdx = STAGES.findIndex((s) => s.id === activeStage.id);
  if (curIdx >= 0 && curIdx < STAGES.length - 1) {
    startStageWithCountdown(STAGES[curIdx + 1], true);
  }
});

btnRetry.addEventListener('click', () => {
  startStageWithCountdown(activeStage, true);
});

btnInspect.addEventListener('click', () => {
  resultOverlayEl.classList.add('hidden');
  btnReturnResult.classList.remove('hidden');
});

btnReturnResult.addEventListener('click', () => {
  btnReturnResult.classList.add('hidden');
  resultOverlayEl.classList.remove('hidden');
});

btnResultTitle.addEventListener('click', () => {
  showTitleScreen();
});

btnDownloadShot.addEventListener('click', async () => {
  if (!lastSnapshotDataUrl) return;
  const cardUrl = await ensureResultCardDataUrl();
  const link = document.createElement('a');
  link.download = `plug-em-all-${activeStage.id}-${Date.now()}.png`;
  link.href = cardUrl;
  link.click();
});

// Keyboard shortcuts
window.addEventListener('keydown', (e) => {
  if (e.repeat) return;
  if (screen === 'title') {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      const stage = STAGES.find((s) => s.id === selectedStageId) ?? STAGES[0];
      startStageWithCountdown(stage, true);
    }
    return;
  }
  if (screen === 'tutorial') {
    if (e.key === 'ArrowRight') tutorial.nextStep();
    else if (e.key === 'ArrowLeft') tutorial.prevStep();
    else if (e.key === 'Escape') showTitleScreen();
    return;
  }
  if (e.key === 'Escape') {
    startStageWithCountdown(activeStage, false);
    return;
  }
  if ((e.key === 'r' || e.key === 'R') && screen === 'playing') {
    stageScene.rotateActivePlug();
  }
});

// Instant tactile click SFX on pointerdown so it feels snappy and never overlaps countdown ticks
document.addEventListener(
  'pointerdown',
  (e) => {
    const target = e.target as HTMLElement | null;
    const btn = target?.closest('button') as HTMLButtonElement | null;
    if (!btn || btn.disabled || btn.id === 'btn-mute') return;
    sfx.playUiClick();
  },
  true
);

// Prevent iOS/iPadOS Safari double-tap zoom & pinch-zoom (since Safari ignores user-scalable=no)
let lastTouchEndMs = 0;
document.addEventListener(
  'touchend',
  (e) => {
    const now = Date.now();
    const target = e.target as HTMLElement | null;
    const isInteractive = Boolean(target?.closest('button, a, input, select, textarea'));
    if (now - lastTouchEndMs < 320 && !isInteractive) {
      e.preventDefault();
    }
    lastTouchEndMs = now;
  },
  { passive: false }
);
const preventSafariGesture = (e: Event): void => {
  e.preventDefault();
};
document.addEventListener('gesturestart', preventSafariGesture, { passive: false });
document.addEventListener('gesturechange', preventSafariGesture, { passive: false });
document.addEventListener('gestureend', preventSafariGesture, { passive: false });

// Boot directly into Title Screen once CSS/layout settles so Safari never measures an unstyled frame!
const appRootEl = document.getElementById('app');
const syncViewportAfterLoad = (): void => {
  window.dispatchEvent(new Event('resize'));
  if (stageScene) {
    stageScene.resize();
    stageScene.resetCamera();
  }
  appRootEl?.classList.add('ready');
};

mountStage(STAGES[0]);
applyLanguageUI();
showTitleScreen();

requestAnimationFrame(() => {
  requestAnimationFrame(syncViewportAfterLoad);
});
window.addEventListener('load', syncViewportAfterLoad, { once: true });
document.fonts?.ready.then(() => {
  window.dispatchEvent(new Event('resize'));
  stageScene?.resize();
});
