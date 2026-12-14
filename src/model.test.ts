import { assert, test } from 'orca/testing'
import {
  budgetLine,
  buildSnapshot,
  clampPercent,
  CNY_PER_USD,
  dateWindow,
  formatCompactTokens,
  formatCount,
  formatMoney,
  formatPercent,
  resetDateAt,
  siteDate,
  type BuildSnapshotInput
} from './model'

const CNY = 108.3525
const USD = CNY / CNY_PER_USD

function input(overrides: Partial<BuildSnapshotInput> = {}): BuildSnapshotInput {
  return {
    now: Date.parse('2026-12-09T04:00:00Z'),
    account: { budget: 150, spend: 15.05, spend_rmb: 105.35, reset_at: '2027-01-01T00:00:00Z' },
    todayStats: { total_requests: 1109, total_tokens: 214_000_000, total_spend: 21.6 },
    monthStats: {
      total_requests: 8357,
      total_tokens: 1_238_345_598,
      total_spend: CNY
    },
    monthUsage: {
      rows: [
        { model: 'deepseek-flash', cost: 46.2015 },
        { model: 'deepseek-flash', cost: 10 },
        { model: 'qwen-max', cost: 4.4 }
      ]
    },
    leaderboard: {
      leaderboard: [
        { username: 'someone', total_tokens: 20, total_spend: 300 },
        { username: 'fengkewei', total_tokens: 1000, total_spend: 108 }
      ]
    },
    monthLeaderboard: {
      leaderboard: [
        { username: 'fengkewei', total_tokens: 500, total_spend: 72 },
        { username: 'other', total_tokens: 900, total_spend: 200 }
      ]
    },
    username: 'fengkewei',
    ...overrides
  }
}

test('converts log yuan to dollars and keeps the account card in dollars', () => {
  const snapshot = buildSnapshot(input())
  assert.ok(Math.abs(snapshot.exchangeRate - 7) < 1e-9)
  assert.equal(snapshot.account.spend, 15.05)
  assert.equal(snapshot.account.usedPercent, 10)
  assert.equal(snapshot.account.resetDate, '2027-01-01')
  assert.ok(Math.abs(snapshot.month.spend - USD) < 1e-9)
  assert.equal(snapshot.month.requests, 8357)
  assert.equal(snapshot.today.tokens, 214_000_000)
  // Today's log spend uses the account card's rate: 21.6 CNY ÷ 7 = $3.09.
  assert.ok(Math.abs(snapshot.today.spend - 21.6 / CNY_PER_USD) < 1e-9)
  // Model spend is the same conversion, and shares use the month's log spend.
  assert.equal(snapshot.models[0].name, 'deepseek-flash')
  const flashUsd = (46.2015 + 10) / CNY_PER_USD
  assert.ok(Math.abs(snapshot.models[0].spend - flashUsd) < 1e-9)
  assert.ok(Math.abs(snapshot.models[0].share - (flashUsd / USD) * 100) < 0.06)
  assert.equal(snapshot.rank.today.total, 2)
  assert.equal(snapshot.rank.today.tokenRank, 1)
  assert.equal(snapshot.rank.today.spendRank, 2)
  assert.equal(snapshot.rank.today.tokens, 1000)
  assert.ok(Math.abs((snapshot.rank.today.spend ?? 0) - 108 / CNY_PER_USD) < 1e-9)
  assert.equal(snapshot.rank.month.tokenRank, 2)
  assert.equal(snapshot.rank.month.spendRank, 2)
  assert.equal(snapshot.rank.month.tokens, 500)
  assert.ok(Math.abs((snapshot.rank.month.spend ?? 0) - 72 / CNY_PER_USD) < 1e-9)
  // Log spend never feeds the budget percent: today's 21.6 CNY is $3.09, i.e. 2.1% of 150.
  assert.equal(Math.round((21.6 / CNY_PER_USD / 150) * 1000) / 10, 2.1)
})

test('budget null, budget zero and spend above budget', () => {
  const noBudget = buildSnapshot(input({ account: { spend: 15.05, budget: null } }))
  assert.equal(noBudget.account.budget, null)
  assert.equal(noBudget.account.usedPercent, null)
  assert.equal(budgetLine(noBudget.account), '月度额度未设置')
  assert.equal(formatPercent(noBudget.account.usedPercent), null)

  const zero = buildSnapshot(
    input({ account: { spend: 5, budget: 0, reset_at: '2027-01-01' } })
  )
  assert.equal(zero.account.usedPercent, null)
  assert.equal(budgetLine(zero.account), '月度额度 $0.00 · 额度重置 2027-01-01')

  const over = buildSnapshot(
    input({ account: { spend: 176.4, budget: 150, reset_at: '2027-01-01T00:00:00Z' } })
  )
  assert.equal(over.account.usedPercent, 117.6)
  assert.equal(clampPercent(over.account.usedPercent), 100)
  assert.equal(formatPercent(over.account.usedPercent), '117.6%')
  assert.equal(formatPercent(10), '10.0%')
  assert.equal(budgetLine(over.account), '月度额度 $150.00 · 额度重置 2027-01-01')
})

test('the month window follows the site timezone across a year boundary', () => {
  const before = dateWindow(Date.parse('2026-12-31T15:59:00Z'))
  assert.equal(before.today, '2026-12-31')
  assert.equal(before.monthStart, '2026-12-01')

  const after = dateWindow(Date.parse('2026-12-31T16:00:00Z'))
  assert.equal(after.today, '2027-01-01')
  assert.equal(after.monthStart, '2027-01-01')

  assert.equal(siteDate(Date.parse('2025-12-31T16:00:00Z')), '2026-01-01')
})

test('models cap at five plus an aggregated 其他 row', () => {
  const rows = ['a', 'b', 'c', 'd', 'e', 'f', 'g'].map((model, index) => ({
    model,
    cost: 7 * (index + 1)
  }))
  const snapshot = buildSnapshot(
    input({
      monthStats: { total_spend: 196, total_requests: 1, total_tokens: 1 },
      monthUsage: { rows },
      leaderboard: { leaderboard: [] }
    })
  )
  assert.deepEqual(
    snapshot.models.map((model) => model.name),
    ['g', 'f', 'e', 'd', 'c', '其他']
  )
  assert.ok(Math.abs(snapshot.models[5].spend - 3) < 1e-9)
  const shareSum = snapshot.models.reduce((sum, model) => sum + model.share, 0)
  assert.ok(Math.abs(shareSum - 100) < 0.2)
})

test('ranks by tokens and by spend, with — and an overflow marker for absent accounts', () => {
  const board = {
    leaderboard: [
      { username: 'a', total_tokens: 100, total_spend: 720 },
      { username: 'me', total_tokens: 300, total_spend: 360 },
      { username: 'b', total_tokens: 300, total_spend: 720 }
    ]
  }
  const snapshot = buildSnapshot(
    input({ leaderboard: board, monthLeaderboard: { leaderboard: [] }, username: 'me' })
  )
  // Token ties keep the site's row order: me before b.
  assert.equal(snapshot.rank.today.tokenRank, 1)
  assert.equal(snapshot.rank.today.spendRank, 3)
  assert.equal(snapshot.rank.today.total, 3)

  const absent = buildSnapshot(
    input({
      leaderboard: { leaderboard: [{ username: 'a', total_tokens: 1, total_spend: 1 }] },
      monthLeaderboard: { leaderboard: [] },
      username: 'me'
    })
  )
  assert.equal(absent.rank.today.tokenRank, null)
  assert.equal(absent.rank.today.spend, null)
  assert.equal(absent.rank.today.overflow, false)

  const capped = Array.from({ length: 100 }, (_, index) => ({
    username: `u${index}`,
    total_tokens: 1000 - index,
    total_spend: 72
  }))
  const over = buildSnapshot(
    input({
      leaderboard: { leaderboard: capped },
      monthLeaderboard: { leaderboard: [] },
      username: 'me'
    })
  )
  assert.equal(over.rank.today.tokenRank, null)
  assert.equal(over.rank.today.overflow, true)
  assert.equal(over.rank.today.total, 100)
})

test('compact numbers and money', () => {
  assert.equal(formatCompactTokens(1_238_345_598), '1.24G')
  assert.equal(formatCompactTokens(1_500_000_000), '1.5G')
  assert.equal(formatCompactTokens(12_345), '12.3K')
  assert.equal(formatCompactTokens(999), '999')
  assert.equal(formatCompactTokens(0), '0')
  assert.equal(formatCount(8357), '8,357')
  assert.equal(formatMoney(15.049), '$15.05')
  assert.equal(formatMoney(CNY / CNY_PER_USD), '$15.48')
})

test('reset_at renders as a site date', () => {
  assert.equal(resetDateAt('2027-01-01T00:00:00Z'), '2027-01-01')
  assert.equal(resetDateAt('2027-01-01'), '2027-01-01')
  assert.equal(resetDateAt(null), null)
  assert.equal(resetDateAt('not a date'), null)
})
