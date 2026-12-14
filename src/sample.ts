// A realistic snapshot for src/panel.test.tsx and src/panel.check.ts. Not imported by the
// panel or the worker, so it never reaches Orca at runtime.
import type { UsageSnapshot } from './model'

/** Everything the panel draws, all values already in dollars. */
export function sampleSnapshot(overrides: Partial<UsageSnapshot> = {}): UsageSnapshot {
  const snapshot: UsageSnapshot = {
    fetchedAt: Date.parse('2026-12-09T07:50:00Z'),
    exchangeRate: 7,
    account: {
      spend: 15.05,
      budget: 150,
      usedPercent: 10,
      resetDate: '2027-01-01'
    },
    today: { tokens: 214_000_000, spend: 2.98 },
    month: {
      startDate: '2026-12-01',
      endDate: '2026-12-09',
      requests: 8357,
      tokens: 1_238_345_598,
      spend: 14.8
    },
    models: [
      { name: 'deepseek/deepseek-flash', spend: 6.4, share: 43.2 },
      { name: 'deepseek/deepseek-chat', spend: 4.1, share: 27.7 },
      { name: 'qwen/qwen-max', spend: 1.6, share: 10.8 },
      { name: '其他', spend: 0.9, share: 6.1 }
    ],
    rank: {
      today: {
        total: 56,
        overflow: false,
        tokens: 206_909_282,
        spend: 2.7,
        tokenRank: 2,
        spendRank: 9
      },
      month: {
        total: 100,
        overflow: false,
        tokens: 1_288_818_564,
        spend: 15.4,
        tokenRank: 4,
        spendRank: 8
      }
    }
  }
  return { ...snapshot, ...overrides }
}
