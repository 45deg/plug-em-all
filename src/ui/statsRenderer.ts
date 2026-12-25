import { SPECIAL_ACHIEVEMENTS } from '../core/achievements';
import { formatTimeMs } from '../core/gameState';
import type { Language } from '../core/i18n';
import type { PlayerStats } from '../core/storage';

export interface StatsModalElements {
  kicker: HTMLElement;
  heading: HTMLElement;
  achTitle: HTMLElement;
  closeBtn: HTMLButtonElement;
  resetBtn: HTMLButtonElement;
  grid: HTMLElement;
  achList: HTMLElement;
}

/** Populate the Player Stats modal DOM from persisted lifetime stats. */
export function renderStatsModalContent(
  els: StatsModalElements,
  stats: PlayerStats,
  lang: Language
): void {
  const isJa = lang === 'ja';
  els.kicker.textContent = 'PLAYER STATS';
  els.heading.textContent = isJa ? 'プレイ統計' : 'Player Stats';
  els.achTitle.textContent = isJa ? '特殊アチーブメント達成回数' : 'Special Achievements';
  els.closeBtn.textContent = isJa ? '閉じる' : 'Close';
  els.resetBtn.textContent = isJa ? '🗑 データをリセット' : '🗑 Reset All Data';

  const tiles = [
    { label: isJa ? '総クリア回数' : 'Total Clears', value: `${stats.totalClears}` },
    { label: isJa ? '総クリア時間' : 'Total Time', value: formatTimeMs(stats.totalPlayTimeMs) },
    { label: isJa ? 'タップ（回転）' : 'Taps (Rotate)', value: `${stats.totalTaps}` },
    { label: isJa ? 'ドラッグ回数' : 'Drags', value: `${stats.totalDrags}` },
    { label: isJa ? '干渉回数' : 'Collisions', value: `${stats.totalCollisions}` },
    { label: isJa ? 'USB裏表ミス' : 'USB Flip Fails', value: `${stats.totalUsbWrongWay}` },
    { label: isJa ? 'リセット回数' : 'Resets', value: `${stats.totalResets}` },
    { label: isJa ? '最大コンボ' : 'Max Combo', value: `${stats.maxCombo}` },
  ];

  els.grid.innerHTML = tiles
    .map(
      (tile) => `
      <div class="stat-tile">
        <div class="stat-tile-value">${tile.value}</div>
        <div class="stat-tile-label">${tile.label}</div>
      </div>`
    )
    .join('');

  els.achList.innerHTML = SPECIAL_ACHIEVEMENTS.map((ach) => {
    const count = stats.achievementCounts[ach.id] ?? 0;
    const label = count > 0 ? (isJa ? ach.labelJa : ach.labelEn) : '???';
    return `
      <div class="stats-ach-row${count > 0 ? ' unlocked' : ''}">
        <span>${label}</span>
        <span class="stats-ach-count">${count}${isJa ? '回' : '×'}</span>
      </div>`;
  }).join('');
}
