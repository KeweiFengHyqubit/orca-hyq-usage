// A realistic snapshot for src/panel.test.tsx and src/panel.check.ts. Not imported by the
// panel or the worker, so it never reaches Orca at runtime.
import type { UsageSnapshot } from './model'

/** Everything the panel draws, all values already in yuan. */
export function sampleSnapshot(overrides: Partial<UsageSnapshot> = {}): UsageSnapshot {
  const snapshot: UsageSnapshot = {
    fetchedAt: Date.parse('2026-12-09T07:50:00Z'),
    account: {
      spend: 105.35,
      budget: 1050,
      usedPercent: 10,
      resetDate: '2027-01-01'
    },
    today: { tokens: 214_000_000, spend: 20.86 },
    month: {
      startDate: '2026-12-01',
      endDate: '2026-12-09',
      requests: 8357,
      tokens: 1_238_345_598,
      spend: 103.6
    },
    models: [
      { name: 'deepseek/deepseek-flash', spend: 44.8, share: 43.2 },
      { name: 'deepseek/deepseek-chat', spend: 28.7, share: 27.7 },
      { name: 'qwen/qwen-max', spend: 11.2, share: 10.8 },
      { name: '其他', spend: 6.3, share: 6.1 }
    ],
    rank: {
      today: {
        total: 56,
        overflow: false,
        tokens: 206_909_282,
        spend: 18.9,
        tokenRank: 2,
        spendRank: 9
      },
      month: {
        total: 100,
        overflow: false,
        tokens: 1_288_818_564,
        spend: 107.8,
        tokenRank: 4,
        spendRank: 8
      }
    }
  }
  return { ...snapshot, ...overrides }
}
