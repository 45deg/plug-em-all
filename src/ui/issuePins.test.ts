import { describe, expect, it } from 'vitest';
import { formatShortIssueLabel } from './issuePins';

describe('formatShortIssueLabel', () => {
  it('maps every core warning reason to a crisp short label in JP and EN', () => {
    expect(formatShortIssueLabel('この穴にはアース穴がありません（2ピン専用）', 'ja')).toBe('アース穴なし');
    expect(formatShortIssueLabel('この穴にはアース穴がありません（2ピン専用）', 'en')).toBe('No Ground');
    expect(formatShortIssueLabel('3ピンの向きが穴と合いません！アース穴に合わせて回転してください', 'ja')).toBe('向き違い');
    expect(formatShortIssueLabel('USB-Aの裏表が穴と逆です', 'ja')).toBe('USB裏表');
    expect(formatShortIssueLabel('中央スイッチに干渉しています', 'ja')).toBe('スイッチ干渉');
    expect(formatShortIssueLabel('机の天板に干渉しています', 'ja')).toBe('机と干渉');
    expect(formatShortIssueLabel('電源タップ本体に干渉しています', 'ja')).toBe('タップ干渉');
    expect(formatShortIssueLabel('隣のプラグ・ケーブルと物理的に干渉しています', 'ja')).toBe('隣と干渉');
    expect(formatShortIssueLabel('端子形状が一致しません', 'en')).toBe('Wrong Port');
  });
});
