// No build step: Orca strips the types and compiles the JSX when the panel loads.
// The panel renders what one worker request answers; it never does HTTP itself.
import {
  atom,
  Badge,
  Button,
  Callout,
  Heading,
  Input,
  KeyValue,
  Link,
  plugin,
  Progress,
  read,
  RelativeTime,
  Row,
  Separator,
  set,
  shell,
  Spinner,
  Stack,
  Text,
  type PanelContext,
  type Tone
} from 'orca'
import {
  budgetLine,
  clampPercent,
  formatCompactTokens,
  formatCount,
  formatMoney,
  formatPercent,
  type BoardSummary,
  type UsageResult,
  type UsageSnapshot
} from './model'

const SITE_URL = 'https://ohmyai.hyqubit.com/dashboard'
/** A visible panel refreshes at most this often. */
const REFRESH_MS = 5 * 60_000
/** How often the panel checks whether it is visible and due; no network unless both hold. */
const TICK_MS = 30_000
const REQUEST_TIMEOUT_MS = 45_000

const snapshot = atom<UsageSnapshot | null>(null)
const loading = atom(false)
const needsCredentials = atom(false)
const authMessage = atom<string | null>(null)
const failure = atom<{ status: number | null; message: string } | null>(null)
const formUsername = atom('')
/** Kept in memory for the one save request, then cleared; never persisted or rendered. */
const formPassword = atom('')
const formBusy = atom(false)
const formError = atom<string | null>(null)

let lastFetchedAt = 0
let panelSignal: AbortSignal | undefined

function applyResult(result: UsageResult): void {
  lastFetchedAt = Date.now()
  if (result.kind === 'ok') {
    set(snapshot, result.snapshot)
    set(needsCredentials, false)
    set(authMessage, null)
    set(failure, null)
    return
  }
  if (result.kind === 'needs_credentials') {
    set(needsCredentials, true)
    set(authMessage, result.message ?? null)
    set(failure, null)
    return
  }
  set(failure, { status: result.status, message: result.message })
  if (result.stale) set(snapshot, result.stale)
}

async function refresh(): Promise<void> {
  if (read(loading)) return
  set(loading, true)
  try {
    const result = await plugin.request('usage.get', undefined, {
      signal: panelSignal,
      timeoutMs: REQUEST_TIMEOUT_MS
    })
    applyResult(result)
  } catch (error) {
    set(failure, {
      status: null,
      message: error instanceof Error && error.message ? error.message : '无法读取用量'
    })
  } finally {
    set(loading, false)
  }
}

async function switchAccount(): Promise<void> {
  try {
    const result = await plugin.request('usage.clearCredentials', undefined, {
      signal: panelSignal,
      timeoutMs: 10_000
    })
    applyResult(result)
  } catch (error) {
    set(failure, {
      status: null,
      message: error instanceof Error && error.message ? error.message : '无法清除已保存的账号'
    })
  }
}

async function saveCredentials(): Promise<void> {
  if (read(formBusy)) return
  const username = read(formUsername).trim()
  const password = read(formPassword)
  if (!username || !password) {
    set(formError, '请输入用户名和密码')
    return
  }
  set(formBusy, true)
  set(formError, null)
  try {
    const result = await plugin.request(
      'usage.saveCredentials',
      { username, password },
      { signal: panelSignal, timeoutMs: REQUEST_TIMEOUT_MS }
    )
    applyResult(result)
    if (result.kind !== 'needs_credentials') set(formPassword, '')
  } catch (error) {
    set(formError, error instanceof Error && error.message ? error.message : '保存失败')
  } finally {
    set(formBusy, false)
  }
}

/** Runs once before the first render; what it pushes to `subscriptions` ends with the panel. */
export function setup(ctx: PanelContext): void {
  panelSignal = ctx.signal
  void refresh()
  const timer = setInterval(() => {
    if (!read(ctx.visible)) return
    if (read(loading) || read(needsCredentials)) return
    if (Date.now() - lastFetchedAt < REFRESH_MS) return
    void refresh()
  }, TICK_MS)
  ctx.subscriptions.push({ dispose: () => clearInterval(timer) })
}

function SectionTitle(props: { title: string; hint?: string }) {
  return (
    <Row justify="between" align="center" gap="sm">
      <Text size="sm" weight="semibold">
        {props.title}
      </Text>
      {props.hint ? (
        <Text size="xs" muted>
          {props.hint}
        </Text>
      ) : null}
    </Row>
  )
}

function rankText(rank: number | null, board: BoardSummary): string {
  if (rank !== null) return `${rank} / ${board.total}`
  return board.overflow ? `${board.total}+` : '—'
}

function RankBoard(props: { title: string; board: BoardSummary }) {
  return (
    <Stack gap="none">
      <Text size="xs" muted>
        {props.title}
      </Text>
      <Row justify="between" align="center" gap="sm">
        <Text size="sm">Token 排名</Text>
        <Text size="sm" muted>
          {rankText(props.board.tokenRank, props.board)}
        </Text>
      </Row>
      <Row justify="between" align="center" gap="sm">
        <Text size="sm">花费排名</Text>
        <Text size="sm" muted>
          {rankText(props.board.spendRank, props.board)}
        </Text>
      </Row>
    </Stack>
  )
}

function CredentialsView() {
  const busy = read(formBusy)
  const message = read(authMessage)
  const error = read(formError)
  return (
    <Stack gap="md">
      <Stack gap="xs">
        <Heading level={2}>连接 HYQ AI</Heading>
        <Text size="sm" muted>
          账号只保存在本机插件的加密凭据里，不会写入代码、日志或面板文本。
        </Text>
      </Stack>
      {message || error ? (
        <Callout tone="danger" title="登录失败">
          <Text size="sm">{message ?? error}</Text>
        </Callout>
      ) : null}
      <Input
        label="用户名"
        value={read(formUsername)}
        placeholder="HYQ 账号"
        disabled={busy}
        onChange={(value) => set(formUsername, value)}
      />
      <Input
        label="密码"
        type="password"
        value={read(formPassword)}
        disabled={busy}
        onChange={(value) => set(formPassword, value)}
        onSubmit={() => void saveCredentials()}
      />
      <Button onPress={() => void saveCredentials()} disabled={busy}>
        {busy ? '正在登录…' : '保存并读取'}
      </Button>
      <Text size="xs" muted>
        数据来自 ohmyai.hyqubit.com，只用于读取你自己的用量。
      </Text>
    </Stack>
  )
}

function FailureNotice(props: { problem: { status: number | null; message: string } }) {
  const prefix = props.problem.status ? `HTTP ${props.problem.status} · ` : ''
  return (
    <Callout tone="danger" title="读取失败">
      <Stack gap="xs">
        <Text size="sm">{`${prefix}${props.problem.message}`}</Text>
        <Link onPress={() => void shell.openExternal(SITE_URL)}>打开 HYQ AI</Link>
      </Stack>
    </Callout>
  )
}

function UsageView(props: {
  value: UsageSnapshot
  problem: { status: number | null; message: string } | null
  busy: boolean
}) {
  const { value } = props
  const percent = value.account.usedPercent
  const percentText = formatPercent(percent)
  const tone: Tone =
    percent === null ? 'neutral' : percent > 100 ? 'danger' : percent >= 80 ? 'warning' : 'accent'
  return (
    <Stack gap="md">
      <Stack gap="sm">
        <Row justify="between" align="end" gap="sm">
          <Stack gap="none">
            <Text size="xs" muted>
              本月支出
            </Text>
            <Row gap="xs" align="end">
              <Heading level={2}>{formatMoney(value.account.spend)}</Heading>
              {value.account.budget !== null ? (
                <Text size="xs" muted>
                  {`/ ${formatMoney(value.account.budget)}`}
                </Text>
              ) : null}
            </Row>
          </Stack>
          <Badge tone={tone}>
            {percentText ? `已用 ${percentText}` : '未设额度'}
          </Badge>
        </Row>
        {percent !== null ? (
          <Progress label="额度使用" labelHidden value={clampPercent(percent)} />
        ) : null}
        <Text size="xs" muted>
          {budgetLine(value.account)}
        </Text>
      </Stack>

      <KeyValue
        items={[
          { label: '今日 Tokens', value: formatCompactTokens(value.today.tokens) },
          { label: '今日支出', value: formatMoney(value.today.spend) },
          { label: '本月调用', value: formatCount(value.month.requests) },
          { label: '本月 Tokens', value: formatCompactTokens(value.month.tokens) }
        ]}
      />

      <Separator />

      <Stack gap="sm">
        <SectionTitle title="按模型 · 本月" hint={formatMoney(value.month.spend)} />
        {value.models.length === 0 ? (
          <Text size="xs" muted>
            本月还没有模型用量
          </Text>
        ) : (
          value.models.map((model) => (
            <Stack key={model.name} gap="none">
              <Row justify="between" gap="xs">
                <Text size="sm" truncate>
                  {model.name}
                </Text>
                <Text size="xs" muted>
                  {`${formatMoney(model.spend)} · ${model.share.toFixed(1)}%`}
                </Text>
              </Row>
              <Progress
                label={`${model.name} 占比`}
                labelHidden
                value={Math.min(100, Math.max(0, model.share))}
              />
            </Stack>
          ))
        )}
      </Stack>

      <Separator />

      <Stack gap="sm">
        <SectionTitle title="站内排名" />
        <RankBoard title="今日" board={value.rank.today} />
        <RankBoard title="本月" board={value.rank.month} />
      </Stack>

      <Text size="xs" muted>
        {`日志金额按 ¥ ÷ ${value.exchangeRate.toFixed(2)} 折算为美元`}
      </Text>

      {props.problem ? <FailureNotice problem={props.problem} /> : null}

      <Separator />

      <Row justify="between" align="center" gap="xs">
        <Row gap="xs">
          <Button
            size="sm"
            variant="outline"
            icon="refresh"
            disabled={props.busy}
            onPress={() => void refresh()}
          >
            {props.busy ? '刷新中…' : '刷新'}
          </Button>
          <Button
            size="sm"
            variant="ghost"
            tooltip="清除已保存的账号，重新填写"
            onPress={() => void switchAccount()}
          >
            更换账号
          </Button>
        </Row>
        <Text size="xs" muted>
          {props.problem ? '缓存 · ' : ''}
          <RelativeTime at={value.fetchedAt} format="short" /> 更新
        </Text>
      </Row>
    </Stack>
  )
}

export default function Panel() {
  const value = read(snapshot)
  const creds = read(needsCredentials)
  const busy = read(loading)
  const problem = read(failure)

  if (creds) return <CredentialsView />
  if (value === null) {
    if (problem) {
      return (
        <Stack gap="md">
          <FailureNotice problem={problem} />
          <Button
            size="sm"
            variant="outline"
            icon="refresh"
            disabled={busy}
            onPress={() => void refresh()}
          >
            {busy ? '刷新中…' : '重试'}
          </Button>
        </Stack>
      )
    }
    return (
      <Row gap="xs" align="center">
        {busy ? <Spinner label="正在读取用量" /> : null}
        <Text size="sm" muted>
          正在读取用量…
        </Text>
      </Row>
    )
  }
  return <UsageView value={value} problem={problem} busy={busy} />
}
