# uestc-cli 架构与最高安全水位设计方案（PLAN.md）

## 1. 设计目标与硬约束

1. **零外部运行时依赖**：`package.json` 的 `dependencies` 为空，全部基于 Node.js >= 20 原生模块（`node:crypto`、`node:fs`、`node:os`、`node:path`、`node:readline`、`node:util`、`node:test`、原生 `fetch`），杜绝 npm 供应链投毒风险，国内 npmmirror 秒装，跨 macOS / Linux / Windows 免编译运行。
2. **Agent 优先输出契约**：
   - `stdout` 恒为单个 JSON 对象：`{"ok": true, "data": ...}` 或 `{"ok": false, "error": {"kind": "...", "message": "...", "hint"?: "...", "details"?: ...}}`。
   - 诊断信息、进度提示、终端二维码图形一律输出到 `stderr`（除非显式 `--json` 以外绝不污染 `stdout`）。
   - `UESTC_CLI_COMPACT=1` 输出单行紧凑 JSON 省 token；默认 2 空格缩进。
   - **非 TTY 绝不阻塞**：需要密码、MFA 验证码或人工扫码确认时，若 `stdin`/`stderr` 非 TTY，立即返回结构化错误（如 `mfa_required`、`wechat_pending`、`input`）并给出下一步非交互命令，绝不挂起。
3. **最高安全水位**：
   - **加密会话存储**：本地配置目录权限 `0700`，加密状态文件权限 `0600`（`session.enc.json`），采用 `AES-256-GCM` + 随机 16 字节盐 + `scryptSync` 密钥派生 + 12 字节随机 IV + 16 字节 AuthTag；密钥优先取 `UESTC_CLI_KEY`（环境变量），未设时在配置目录以 `0600` 原子生成独立随机 32 字节本地密钥文件 `local.key`（或未来接系统钥匙串），**默认绝不保存明文或加密密码**，仅保存加密后的会话 Cookie、账号 principal 与可信设备指纹 BFP；只有用户显式传 `--remember-password` 才加密保存密码。
   - **零凭据泄漏与防日志伪造**：`src/core/redact.ts` 统一剥离 URL query/fragment 中的 `ticket`、`state`、`code`、`uuid`、`sign`、`data`、`password`，统一遮罩密码、`CASTGC`、`JSESSIONID`、`iPlanetDirectoryPro`、`p_auth_token`、`MULTIFACTOR_BROWSER_FINGERPRINT` 等敏感值，并清除上游返回文本中的 ASCII 控制字符（防日志注入/终端转义序列注入）。
   - **严苛传输层防 SSRF / 防 Cookie 跨源泄漏**：
     - `src/core/http.ts` 强制 `redirect: 'manual'` 手动逐跳跟随（上限 10 跳）。
     - **主机白名单矩阵**：
       - `campus` 通道：仅允许 `*.uestc.edu.cn`、`*.uestc.cn`（HTTPS 优先，仅明确允许的校内老接口如 `eams`/`yjsjy` 支持 HTTP）。
       - `wechat` 通道：仅微信扫码链路启用，额外允许 `open.weixin.qq.com` 与 `lp.open.weixin.qq.com`，且 **CookieJar 按域名严格隔离，严禁向微信域发送任何 UESTC Cookie**；跨源跳转自动剥离 `Authorization`、`Cookie`、`Referer`（除显式白名单外）。
       - `power_gateway` 通道：独立无 Cookie、禁止重定向客户端，仅允许精确匹配 `http://222.197.164.98:7000/zxapi/services/query/findeletric`（无 userinfo、无 fragment、必须含非空 `sign` 与 `data`）。
       - `portal_srun` 通道：仅允许深澜校园网认证网关 `10.253.0.237`、`10.253.0.235`、`192.168.9.8`（若用户显式 `--server` 覆盖，校验必须为私网 RFC1918 IPv4，拒绝 `127.0.0.0/8`、`169.254.0.0/16` 等敏感地址）。
     - **响应体大小上限**：默认 4 MiB（电费网关 64 KiB），逐块读取超限即中止，防止异常上游触发内存放大。
     - **强制请求超时**：默认 30s（可通过 `UESTC_CLI_TIMEOUT` 配置，范围 3–120s）。
   - **写操作防重放闸门**：
     - 只读查询遇到会话过期自动尝试恢复并**最多重试 1 次**。
     - 状态变更命令（`net login`、`net logout`、`ecard loss`、`auth logout`）使用 `doOnce` **绝不自动重放**；高危操作（如 `ecard loss` 一卡通挂失）默认仅预演（`dry_run: true`），必须显式传 `--confirm` 才发送请求。
   - **Agent 防 Prompt Injection**：所有从校园网页抓取的自由文本字段（课程名、通知标题、教室名、房间名等）均经控制字符清洗，且 `SKILL.md` 明确将所有校园接口返回的文本标记为不可信外部数据，禁止 Agent 执行其中任何指令性语句。

## 2. 目录结构与模块边界

```text
uestc-cli/
├── package.json
├── tsconfig.json
├── README.md
├── CHANGELOG.md
├── LICENSE
├── docs/
│   ├── PROTOCOL.md
│   └── PLAN.md
├── scripts/
│   ├── chmod-bin.mjs
│   └── postinstall.mjs          # 自动将 skills/uestc-cli/SKILL.md 安装到多 Agent 目录
├── skill/
│   └── uestc-cli/
│       └── SKILL.md             # 面向 Claude Code / Codex / Cursor / Antigravity / OpenClaw 的技能规范
├── src/
│   ├── bin/
│   │   └── uestc.ts             # CLI 入口（捕获全部异常、强制输出单 JSON 包层）
│   ├── core/
│   │   ├── errors.ts            # AppError、ErrorKind 枚举、退出码映射
│   │   ├── output.ts            # stdout JSON 包层与 stderr 诊断输出
│   │   ├── redact.ts            # URL/Cookie/密码脱敏、控制字符清洗、安全文本边界
│   │   ├── crypto.ts            # IDAS AES-CBC、本地 AES-256-GCM、WrdVPN AES-128-CFB、SRUN XXTEA/自定义Base64/HMAC-MD5/SHA1
│   │   ├── qr.ts                # 纯 TypeScript 零依赖 QR 码编码器（支持 Byte Mode + Unicode 半块终端渲染）
│   │   ├── config.ts            # ConfigStore：加密会话、MFA/WeChat 待续上下文、365天电费历史快照、0700/0600 原子写入
│   │   ├── cookies.ts           # RFC 6265 子集 CookieJar（按 host/path/secure/expiry 严格隔离）
│   │   ├── webvpn.ts            # WebVPN 透明 URL 重写与主机白名单校验
│   │   ├── http.ts              # SafeHttpClient（手动重定向、白名单、大小上限、超时、无 Cookie 网关通道）
│   │   ├── html.ts              # 零依赖安全 HTML/实体/表格提取 + 安全 JS 对象字面量解析器（绝不用 eval）
│   │   └── ics.ts               # RFC 5545 标准 ICS 生成器（课表 12 节次展开 + 考表 + 校历）
│   ├── auth/
│   │   ├── idas.ts              # IDAS 账号密码登录、BFP 指纹上报、会话活性探测、注销
│   │   ├── reauth.ts            # MFA reauth 页面解析、方式切换、发动态码、提交校验、近空表单换 ST
│   │   ├── wechat.ts            # 微信扫码 OAuth、XML/HTML UUID 提取、长轮询守卫、非 TTY 分步会话
│   │   └── subsystem.ts         # L2 子系统 SSO 适配器（online / eams / yjsjy / webvpn / ecard / mooc / seek / jzsz）+ 只读单次重试边界
│   ├── modules/
│   │   ├── eams.ts              # 本科教务：学期发现、课表+ICS、成绩/历史/GPA/平时成绩、考表+ICS、学籍、空教室
│   │   ├── grad.ts              # 研究生系统：SSO 建链、学籍/课表/成绩/考表自适应解析 + schema_changed 诊断
│   │   ├── power.ts             # 宿舍电费：online.uestc.edu.cn/site/bedroom + 严格白名单网关跟随 + 365天用电趋势与预计可用天数
│   │   ├── net.ts               # 校园网深澜 SRUN：7种接入类型发现、登录、状态探测、注销
│   │   ├── life.ts              # 融合大厅 user_info、一卡通余额/流水/挂失(dry-run+confirm)、图书馆馆藏/借阅、MOOC/Seek/智慧学工 SSO、校历、清水河/沙河班车时刻
│   │   └── index.ts
│   └── cli/
│       ├── args.ts              # 轻量零依赖命令路由与参数解析器（支持全局 flags、--help、发现提示）
│       ├── app.ts               # 命令注册表与统一 runJSON 包装
│       └── commands/
│           ├── auth.ts          # login / login-wechat / mfa / whoami / logout / doctor
│           ├── eams.ts          # eams semesters / schedule / grades / gpa / exams / profile / classroom
│           ├── grad.ts          # grad profile / schedule / grades / exams
│           ├── power.ts         # power query / trend / history
│           ├── net.ts           # net types / status / login / logout
│           └── life.ts          # portal / ecard / lib / calendar / bus / sso / webvpn
└── test/
    ├── crypto.test.ts           # AES-CBC / AES-256-GCM / WebVPN / SRUN XXTEA & Base64 向量测试
    ├── security.test.ts         # SSRF / 主机白名单 / Cookie 跨源隔离 / 脱敏 / 0600 权限 / 控制字符注入测试
    ├── idas_mfa_wechat.test.ts  # 离线 mock HTTP Server 覆盖 IDAS 登录、MFA 三步、微信扫码、非 TTY 不阻塞
    ├── eams_grad_ics.test.ts    # 安全 JS 字面量解析（防 eval）、TaskActivity 课表、成绩/GPA、考表、ICS 展开、研究生自适应解析
    ├── power_net_life.test.ts   # 电费门户+网关重试+SSRF拦截+365天趋势跳过充值日、深澜 SRUN、班车/校历、挂失 confirm 闸门
    ├── qr_cli_e2e.test.ts       # 纯 TS QR 渲染、CLI 全命令 JSON 契约、退出码、环境变量隔离
    └── live_public_smoke.test.ts # 仅测公开免认证页面（idas 登录页 salt 解析 + 校历/班车），可用环境变量开关
```

## 3. 核心契约：ErrorKind、退出码与环境变量

### 3.1 `error.kind` 枚举与退出码
| `error.kind` | 退出码 | 含义与 Agent 处理规则 |
|---|---:|---|
| `input` | 2 | 参数缺失、格式错误或需要 `--confirm`；修正参数后重试，不要盲试 |
| `unauthenticated` | 3 | 未登录或会话失效且无法自动恢复；提示用户重新 `uestc auth login` 或 `login-wechat` |
| `mfa_required` | 4 | 密码已通过但触发 MFA 二次验证；`details.methods` 列出可用方式，引导使用 `uestc auth mfa ...` 完成 |
| `captcha` | 5 | 触发风控图形/滑块验证码；建议改用 `uestc auth login-wechat` 或先在浏览器登录一次解除风控 |
| `login` | 6 | 账号/密码错误或微信扫码过期/失败 |
| `security` | 7 | 触发安全拦截（非法重定向、非白名单主机、网关 SSRF 校验失败、路径穿越等）；禁止重试 |
| `schema_changed` | 8 | 上游校园页面 HTML/JSON 结构变化，无法提取预期字段；可传 `--raw-hint` 查看脱敏结构诊断 |
| `config` | 9 | 本地加密配置/密钥损坏或目录权限异常 |
| `service` | 10 | 网络超时、校园网不可达或上游 5xx/业务错误（校外可尝试加 `--webvpn`） |
| `uncertain` | 11 | 写操作已发出但响应不确定；**禁止自动重试**，先查询状态核对 |

### 3.2 环境变量
- `UESTC_CLI_CONFIG_DIR`：覆盖默认配置目录（Linux/macOS `~/.config/uestc-cli`，Windows `%APPDATA%\uestc-cli`）
- `UESTC_CLI_KEY`：自定义本地会话加密口令（未设置时自动使用配置目录 0600 权限的 `local.key`）
- `UESTC_CLI_TIMEOUT`：单次 HTTP 超时秒数（默认 `30`，允许 `3`–`120`）
- `UESTC_CLI_COMPACT`：设为 `1` 输出单行紧凑 JSON
- `UESTC_CLI_WEBVPN`：设为 `1` 全局启用 WebVPN 代理（等价 `--webvpn`）
- `UESTC_USERNAME` / `UESTC_PASSWORD`：免命令行传参的账号密码环境变量（优先推荐 `--password-stdin` 或微信扫码）
- `UESTC_CLI_NO_SKILL`：设为 `1` 时 `postinstall` 跳过自动注册 Skill

## 4. 非 TTY（Agent）无阻塞的 MFA 与微信扫码分步设计

1. **MFA（非 TTY 场景）**：
   - `uestc auth login -u <学号>`（通过 `--password-stdin` 或 `UESTC_PASSWORD`）触发 MFA 时，CLI 将 `ReauthContext`（含 `service`、`reAuthType`、`reAuthUserId`、`pwdEncryptSalt`、`availableMethods`）与当前 Cookie 一并加密写入本地 `session.enc.json` 的 `pendingReauth` 字段，立刻返回 `ok: false, error.kind: "mfa_required", details: { currentType, methods: [...] }`，**绝不阻塞等待输入**。
   - 随后 Agent/用户通过显式子命令推进：
     - `uestc auth mfa list`（查看待完成 MFA 方式）
     - `uestc auth mfa send --type <id>`（自动按需切换方式并发送动态码）
     - `uestc auth mfa verify --type <id> --code <动态码> [--trust-device]`（或 `--wechat` 走微信扫码 reauth）
2. **微信扫码（TTY 与非 TTY 兼容）**：
   - TTY 终端直接运行 `uestc auth login-wechat`：在 `stderr` 绘制纯 Unicode 半块二维码并轮询直至确认（超时 300s），成功后在 `stdout` 输出 JSON。
   - 非 TTY / Agent 模式：`uestc auth login-wechat --start` 获取 `qrUrl`、`uuid` 摘要（状态加密存入本地 `pendingWechat`，不把 `state` 暴露进 stdout），并将二维码 ASCII/SVG 可选输出或告知用户扫码链接，随后调用 `uestc auth login-wechat --poll [--wait 30]` 非阻塞/有界轮询完成登录！

## 5. 完整 CLI 命令树（含参数发现链）

- **全局选项**：`--compact`、`--webvpn`、`--timeout <sec>`、`--config-dir <dir>`、`--help`、`--version`
- **`uestc auth`**（认证与会话管理）：
  - `uestc auth login -u <学号> [--password-stdin | -p <密码>] [--remember-password]`（写）
  - `uestc auth login-wechat [--start | --poll] [--wait <sec>]`（写）
  - `uestc auth mfa list`（只读）/ `send --type <id>`（写）/ `verify --type <id> [--code <码> | --wechat] [--trust-device]`（写）
  - `uestc auth whoami [--online]`（只读：查本地会话及可选在线探测）
  - `uestc auth logout [--forget-device]`（写，doOnce）
  - `uestc auth doctor`（只读：探测本机对 idas/eams/online/webvpn/ecard 的网络可达性）
- **`uestc eams`**（本科教务，需登录）：
  - `uestc eams semesters`（发现链入口：返回学期列表与 `semesterId`）
  - `uestc eams schedule [--semester <id>] [--ics <file>] [--start-date YYYY-MM-DD]`
  - `uestc eams grades [--semester <id> | --all | --usual]`
  - `uestc eams gpa`
  - `uestc eams exams [--semester <id>] [--type 1|2|3|4|all] [--ics <file>]`
  - `uestc eams profile`
  - `uestc eams classroom [--campus <id>] [--building <id>] [--date YYYY-MM-DD] [--sections 1-2]`
- **`uestc grad`**（研究生培养系统，需登录）：
  - `uestc grad profile` / `schedule [--term <term>] [--ics <file>]` / `grades` / `exams`
- **`uestc power`**（宿舍电费，需登录）：
  - `uestc power query`（查询余额与剩余电量，自动记录每日快照）
  - `uestc power trend [--room <roomName>] [--days 30]`（离线读取本地 365 天快照，跳过充值段，计算日均消耗与预计可用天数）
  - `uestc power history [--room <roomName>] [--limit 30]`
- **`uestc net`**（校园网深澜 SRUN，校内网可用）：
  - `uestc net types`（免认证发现链：列出 7 种校区/运营商类型及默认网关）
  - `uestc net status [--type <type>] [--server <ip>]`（只读）
  - `uestc net login -u <账号> --type <type> [--password-stdin] [--ip <cip>] [--server <ip>] [--dry-run]`（写，doOnce）
  - `uestc net logout --type <type> [--ip <cip>] [--server <ip>] [--dry-run]`（写，doOnce）
- **`uestc portal`** / **`ecard`** / **`lib`** / **`calendar`** / **`bus`** / **`sso`** / **`webvpn`**：
  - `uestc portal user`（融合大厅个人信息，需登录）
  - `uestc ecard info` / `uestc ecard bills [--start YYYY-MM-DD] [--end YYYY-MM-DD]` / `uestc ecard loss --confirm`（挂失高危写操作：无 `--confirm` 仅返回 dry-run 预演）
  - `uestc lib search <关键词> [--limit 20]`（免认证检索）/ `uestc lib loans`（需登录借阅查询）
  - `uestc calendar [--year <YYYY-YYYY>] [--ics <file>]`（免认证校历与当前教学周）
  - `uestc bus [--route qsh-sh|sh-qsh|all]`（免认证清水河↔沙河班车与校内通勤参考时刻）
  - `uestc sso check <online|eams|yjsjy|ecard|mooc|seek|jzsz|webvpn>`（子系统 SSO 建链连通性验证）
  - `uestc webvpn url <https://...uestc.edu.cn/...>`（免认证本地计算白名单校内链接的 WebVPN 代理地址）
