# HYQ 用量

常驻 Orca 右侧栏的 HYQ AI（ohmyai.hyqubit.com）个人用量面板：本月支出与月度额度、本月模型拆分、今日站内排名。面板不联网，所有请求由插件自己的 worker（`trusted-worker`）发出。

## 显示内容

- **本月支出**：`/api/account` 的 `spend`（美元，本月累计）；`/api/account` 的 `budget` 是月度额度，`已用 = spend / budget`。`reset_at` 显示为「额度重置」日期。
- **今日 Tokens / 今日支出 / 本月调用 / 本月 Tokens**：`/api/logs/stats`，今日窗口是今天，本月窗口是当月 1 日到今天（站点时区 `Asia/Shanghai`）；今日支出是今日 `total_spend ÷ 站点汇率`。
- **按模型 · 本月**：`/api/analytics/console/usage`（当月 1 日到现在）的 `rows[].cost` 按 `model` 汇总并折算为美元，前 5 名 + 「其他」。
- **站内排名**：今日（`?days=1`）与本月（`start_date`=当月 1 日、`end_date`=今天）两块，各显示 `Token 排名` 与 `花费排名`（`n / 总数`）。名次按 `total_tokens` / `total_spend` 降序找登录 `username` 的 `index + 1`；自己不在返回列表时显示 `—`，列表可能被接口截断时显示「返回条数+」。排名区不再重复展示 Tokens 与金额，它们只在统计行出现一次。
- 打开时拉一次；可见时每 5 分钟自动刷新（面板隐藏时不发请求），底部有手动刷新和最后更新时间。

## 凭据

站点现在默认跳转 HYQ 统一登录（`/api/auth/sso/login`）；应急账号登录仍走 `/api/auth/login`（用户名/邮箱 + 密码），插件保存的凭据仍可用。只有 SSO、没有密码的账号无法在面板登录。

首次打开、或凭据被清除时显示用户名/密码表单。提交走 worker 的 `usage.saveCredentials`：先向站点登录验证，成功后才写入 `orca.secrets`（OS keyring 加密），失败则不改动已存凭据。登录得到的 `api_key` 只在 worker 进程内存里；任意接口 401 时用已存凭据重新登录一次。凭据与 `api_key` 不写文件、不写日志、不返回给面板。

清除已存凭据（下次打开回到表单）：

```sh
orca plugin dev request local.hyq-usage usage.clearCredentials
```

## 金额口径

- `/api/account` 的 `spend` / `budget` 是**美元**，所以百分比只用这两个数。
- `/api/logs/*`、`/api/analytics/*` 与 `/api/leaderboard` 的金额是**人民币**。站点汇率取 `/api/account` 的 `spend_rmb ÷ spend`（当前 **7.0**），每次快照都按账户卡当次的比率折算成美元（`¥ ÷ 汇率`），今日支出与模型金额同一单位；账户还没有支出时回退到 `src/model.ts` 的 `CNY_PER_USD`。
- 不做本地推算或插值：`account.spend` 由服务端逐步累加，面板只展示请求那一刻的值，并显示最后更新时间。
- 日期窗口按 `Asia/Shanghai` 计算（站点前端同样固定该时区），跨月/跨年由 `dateWindow` 处理。

## 自定义协议

`src/protocol.ts` 声明面板 ↔ worker 的请求；`usage.get` 一次返回面板渲染所需的完整快照，失败时附带上一次成功缓存（`storage:own`）以便继续显示；`usage.saveCredentials`、`usage.clearCredentials` 管理账号。快照类型与纯转换函数在 `src/model.ts`。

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

- 今日支出取 `/api/logs/stats` 今日窗口的 `total_spend`（人民币）÷ 站点汇率，与模型金额同口径。
- `budget` 为 `null` 或 `0` 时不计算百分比，显示「月度额度未设置」。
- 按模型只展示金额与占比；`/api/analytics/console/usage` 行里的调用次数与 Token 数不进入面板。
- 日志金额的汇率来自 `/api/account` 的 `spend_rmb ÷ spend`；账户无支出时回退到 `src/model.ts` 的 `CNY_PER_USD`（当前 7.0）。
- 榜单接口可能截断返回条数：自己不在列表且榜单已满时名次显示「返回条数+」，未满时显示 `—`；这不代表零用量。
