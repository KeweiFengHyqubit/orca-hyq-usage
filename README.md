# HYQ 用量

常驻 Orca 右侧栏的 HYQ AI（ohmyai.hyqubit.com）个人用量面板：本月支出与月度额度、本月模型拆分、今日站内排名。面板不联网，所有请求由插件自己的 worker（`trusted-worker`）发出。

## 显示内容

- **本月支出**：`/api/account` 的 `spend_rmb`（人民币，本月累计）；`budget_rmb` 是月度额度，`已用 = spend_rmb / budget_rmb`。`reset_at` 显示为「额度重置」日期。
- **今日 Tokens / 今日支出 / 本月调用 / 本月 Tokens**：`/api/logs/stats`，今日窗口是今天，本月窗口是当月 1 日到今天（站点时区 `Asia/Shanghai`）；今日支出即今日 `total_spend`（人民币）。
- **按模型 · 本月**：`/api/analytics/console/usage`（当月 1 日到现在）的 `rows[].cost`（人民币）按 `model` 汇总，前 5 名 + 「其他」。
- **站内排名**：今日（`?days=1`）与本月（`start_date`=当月 1 日、`end_date`=今天）两块，各显示 `Token 排名` 与 `花费排名`（`n / 总数`）。名次按 `total_tokens` / `total_spend` 降序找登录 `username` 的 `index + 1`；自己不在返回列表时显示 `—`，列表可能被接口截断时显示「返回条数+」。排名区不再重复展示 Tokens 与金额，它们只在统计行出现一次。
- 打开时拉一次；可见时每 5 分钟自动刷新（面板隐藏时不发请求），底部有手动刷新和最后更新时间。
- 连接失败、超时、429 或 5xx 时自动重试，依次等 2/5/15 秒、最多 3 次；面板隐藏时暂停，回到可见后继续。401/403/404 等请求错误不重试，手动刷新会重置重试次数。

## 凭据

站点现在默认跳转 HYQ 统一登录（`/api/auth/sso/login`）；应急账号登录仍走 `/api/auth/login`（用户名/邮箱 + 密码），插件保存的凭据仍可用。只有 SSO、没有密码的账号无法在面板登录。

首次打开、或凭据被清除时显示用户名/密码表单。提交走 worker 的 `usage.saveCredentials`：先向站点登录验证，成功后才写入 `orca.secrets`（OS keyring 加密），失败则不改动已存凭据。登录得到的 `api_key` 只在 worker 进程内存里；任意接口 401 时用已存凭据重新登录一次。凭据与 `api_key` 不写文件、不写日志、不返回给面板。

清除已存凭据（下次打开回到表单）：

```sh
orca plugin dev request local.hyq-usage usage.clearCredentials
```

## 金额口径

- 全站统一用**人民币（¥）**，面板不再做汇率换算。
- 账户卡取 `/api/account` 的 `spend_rmb` / `budget_rmb`，百分比只用这两个数；接口里遗留的美元 `spend` / `budget` 字段忽略。
- `/api/logs/*`、`/api/analytics/*` 与 `/api/leaderboard` 的金额本身就是人民币，直接展示。
- 不做本地推算或插值：`spend_rmb` 由服务端逐步累加，面板只展示请求那一刻的值，并显示最后更新时间。
- 日期窗口按 `Asia/Shanghai` 计算（站点前端同样固定该时区），跨月/跨年由 `dateWindow` 处理。

## 自定义协议

`src/protocol.ts` 声明面板 ↔ worker 的请求；`usage.get` 一次返回面板渲染所需的完整快照，失败时附带上一次成功缓存（`storage:own`）以便继续显示；`usage.saveCredentials`、`usage.clearCredentials` 管理账号。快照类型与纯转换函数在 `src/model.ts`。

## 发布

`orca-plugin.json` 的 `version` 是发布版本号。PR 必须把它提升到高于最新 `vX.Y.Z` 标签（CI 会拒绝重复或回退的版本）；合入 `main` 后 `.github/workflows/release.yml` 自动创建 `vX.Y.Z` 标签和 GitHub Release，Orca 的安装与更新都以该标签为准。

`orca plugin validate/test/check` 需要本机安装 Orca CLI，GitHub 托管 runner 上没有，因此 CI 只做版本与标签发布；合并前请在本地跑完这三条，或接一个装了 Orca 的 self-hosted runner。

## 开发与校验

```sh
orca plugin validate .
npx tsc -p .
orca plugin test .                 # model / worker / panel 测试
orca plugin check .                # 渲染每个 src/panel.check.ts 场景
orca plugin dev load .             # 加载为开发插件（首次需 --approve <fingerprint>）
orca plugin dev request local.hyq-usage usage.get
orca plugin open local.hyq-usage --panel orca-hyq-usage
orca plugin shot local.hyq-usage --panel orca-hyq-usage --width 320
```

## 已知限制

- 今日支出取 `/api/logs/stats` 今日窗口的 `total_spend`（人民币），与模型金额同口径。
- `budget_rmb` 为 `null` 或 `0` 时不计算百分比，显示「月度额度未设置」。
- 按模型只展示金额与占比；`/api/analytics/console/usage` 行里的调用次数与 Token 数不进入面板。
- 榜单接口可能截断返回条数：自己不在列表且榜单已满时名次显示「返回条数+」，未满时显示 `—`；这不代表零用量。
- 3 次自动重试都失败后回到 5 分钟周期；再点「刷新」会重新获得 3 次重试。

## 许可证

MIT，见 [LICENSE](LICENSE)。
