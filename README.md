# UESTC-CLI

电子科技大学（UESTC）校园服务命令行工具、本地可视化控制台与 AI Agent Skill。

适用于所有成电本科生与研究生日常终端查询、本地可视化看课表与电费，以及接入 DeepSeek Harness（DSH）、Claude Code、Codex、Cursor、Antigravity、OpenClaw 等 AI 助手。

## 功能一览

- **今日一屏简报 (`uestc today`)**：一次汇总当前教学周、今日上课状态与明日预告、未结束考试倒计时、宿舍剩余电量与 30 日可用天数估算、一卡通余额、融合门户收件箱、在借图书、校内通知和下一班校车，并自动生成低电费/低余额/临近考试提醒。
- **本地可视化控制台 (`uestc ui`)**：零依赖内置 Web 控制台，包含今日总览、7×12 交互周课表（按窗口高度同屏显示全天 12 节课，连堂课程覆盖完整节次，支持切周、冲突课程并排显示与课程详情）、30 日电费折线图与一卡通、成电图书馆 OPAC 与教师主页实时检索、消息与校车时刻 5 个视图（在线控制台按北京时间每分钟更新班车倒计时），支持深浅色切换及 `--export-html` 导出单文件离线快照。[查看总览与连堂课表示例（模拟数据）](docs/images/dashboard.png)
- **本科与研究生教务 (`uestc eams` / `uestc grad`)**：学期发现、课表与 `.ics` 日历导出、成绩与 GPA、考表与 `.ics` 导出、学籍、空教室，支持 `uestc eams sync` 加密缓存到本地实现毫秒级离线查询。
- **宿舍电费、一卡通与校园生活 (`uestc power` / `ecard` / `portal` / `lib` / `teacher` / `bus` / `calendar`)**：融合门户公网直连查电费与一卡通、365 天电量趋势估算、图书馆 OPAC 精确架位与在架状态、教师主页直达、门户收件箱、清水河/沙河班车实时倒计时与校历。
- **深澜校园网认证 (`uestc net`)**：支持清水河与沙河 7 种接入类型登录、状态查询与注销。
- **零外部运行时依赖**：仅使用 Node.js >= 20 原生标准库，`dependencies` 为空，跨 macOS / Linux / Windows 秒装免编译。

## 快速安装

前置要求：Node.js >= 20（可通过 `node -v` 检查）。

### 方式一：npm 全局安装（推荐）

```bash
npm install -g uestc-cli
```

安装完成后可直接在任意目录运行 `uestc`，同时自动把 [skills/uestc-cli/SKILL.md](skills/uestc-cli/SKILL.md) 同步到本机 AI Agent 技能目录（默认 `~/.claude/skills/uestc-cli/` 与 `~/.agents/skills/uestc-cli/`——DeepSeek Harness/DSH 与 Codex 均原生扫描 `~/.agents/skills`；若设置了自定义 `DSH_HOME` 或运行 `npm run install-skill:dsh` 则同步写入 `$DSH_HOME/skills/uestc-cli/`，同时自动适配已存在的 `~/.cursor`、`~/.openclaw`、`~/.gemini/config`、`~/.gemini/antigravity`；设置 `UESTC_CLI_NO_SKILL=1` 可跳过）。

### 方式二：免安装直接试用（npx）

```bash
npx uestc-cli bus next
npx uestc-cli lib search "信号与系统"
npx uestc-cli ui
```

### 方式三：仅安装 AI Agent Skill

如果你使用支持 Agent Skills 规范的工具，也可直接从仓库安装技能文件：

```bash
npx skills add itknow666/uestc-cli
```

### 方式四：源码克隆构建

```bash
git clone https://github.com/itknow666/uestc-cli.git
cd uestc-cli
npm install
npm run build
npm test
npm link
```

## 快速上手

```bash
# 1. 免认证诊断本机到成电各系统的网络连通性（自动提示代理与 WebVPN 状态）
uestc auth doctor

# 2. 微信扫码登录（推荐，终端直接渲染二维码，免输密码）
uestc auth login-wechat

# 或：使用学号与密码通过 stdin 安全登录
printf '%s\n' "$UESTC_PASSWORD" | uestc auth login -u 2026xxxxxx --password-stdin

# 3. 同步本地加密课表与考表（校外访问教务建议加 --webvpn）
uestc eams sync --webvpn

# 4. 查看今日一屏简报，或用系统默认浏览器打开本地可视化控制台
uestc today
uestc ui
uestc ui --export-html ./campus-today.html --offline
```

### 常用命令速查

| 场景 | 命令示例 | 说明 |
| :--- | :--- | :--- |
| 今日简报 | `uestc today` / `uestc today --offline` | 一屏聚合课表、考试、电费、一卡通、消息与校车 |
| 可视化控制台 | `uestc ui` / `uestc ui --port 3721` | 仅监听 `127.0.0.1`，自动用系统默认浏览器打开 |
| 课表与导出日历 | `uestc eams schedule --webvpn --ics schedule.ics` | 自动匹配学期开学日并生成 `.ics` |
| 成绩与 GPA | `uestc eams grades --webvpn --all` / `uestc eams gpa --webvpn` | 全部成绩、平时成绩与历年绩点 |
| 考表与导出日历 | `uestc eams exams --webvpn --ics exams.ics` | 默认查期末考试，`--type all` 查全部类型 |
| 宿舍电费与趋势 | `uestc power query` / `uestc power trend --days 30` | 公网直连门户，自动记录每日电量并估算可用天数 |
| 一卡通与收件箱 | `uestc ecard info` / `uestc portal inbox` | 免 `--webvpn` 公网直达 |
| 图书馆与架位 | `uestc lib search "信号与系统"` / `uestc lib detail <recordId>` | 免登录查馆藏书目、索书号、校区和在架状态 |
| 教师主页检索 | `uestc teacher search "张"` | 快速定位 `faculty.uestc.edu.cn` 教师主页 |
| 校车与校历 | `uestc bus next` / `uestc calendar` | 免登录查清水河/沙河班车实时倒计时与教学周 |
| 校园网认证 | `uestc net types` / `uestc net status --type qsh-edu` | 校内深澜 SRUN 登录、查状态与注销 |
| WebVPN 链接转换 | `uestc webvpn url https://eams.uestc.edu.cn/eams/login.action` | 本地离线计算校外 WebVPN 访问链接 |

### 校园收件箱

在「全部」或「未读」中点击一条群发消息，可查看来源、时间和正文。有校内原文链接时，可点击「查看原文」在新标签页中打开。打开未读消息后，控制台会向融合门户同步这条消息的已读状态。离线快照和命令行摘要不包含消息正文或原文链接。

在「消息与校车 → 校园收件箱」点击「全部已读」，会在融合门户将**所有分页中的群发消息**标记为已读。操作成功后，「未读」列表和首页未读消息数同步更新。邮件、待办和下方的校内通知不受影响。离线 HTML 快照不支持此操作。

### 校园通知

「校园通知」合并显示融合门户通知和教务处[学生事务公告](https://www.jwc.uestc.edu.cn/tzgg/xsswgg.htm)、[教师事务公告](https://www.jwc.uestc.edu.cn/tzgg/jsswgg.htm)两个栏目的首页内容。置顶通知优先，其余按发布日期从新到旧排列。总览展示当前筛选的前 5 条，点击「查看全部」可浏览该来源已加载的全部通知。「全部已读」只标记当前筛选范围内的通知。

点击教务处公告可在弹窗中阅读正文、打开校内附件，或点「查看原文」访问官网。刷新数据时会重新读取两个公开栏目，无需校园登录。使用 `--offline` 时不会请求官网。

在「今日总览 → 校园通知」或「消息与校车 → 校内通知」点击通知所在行，即可在弹窗中查看正文。正文加载成功后，该条通知的绿色未读圆点会消失。加载失败时可重试，按 Esc 可关闭弹窗。离线 HTML 快照仅保留通知列表。

点击「全部已读」可一次标记当前列表中的所有通知。已读状态按账号保存在当前浏览器中，不会改动融合门户、校园收件箱、邮件或待办。离线快照、无账号或浏览器禁用存储时，标记只在当前页面有效。

### 导出课表、考表和校历

在控制台点击「导出课表」或「导出考表」，从[导出弹窗](docs/images/dashboard-exports.png)选择 **Excel（.xlsx，默认）**、**CSV（.csv）** 或 **日历（.ics）**，再点击下载。Excel 和 CSV 按日期和开始时间排序。CSV 使用带 BOM 的 UTF-8 编码，方便在 Excel 中直接打开中文表格。

课表覆盖本学期全部周次。若无法自动匹配校历，可在弹窗中补选第 1 周的周一。考表使用已同步的考试数据，跳过日期或时间无法识别的考试时会提示数量。时间均按北京时间显示，离线 HTML 快照不提供下载。

命令行每次选一种格式，省略扩展名时会自动补全。研究生课表还需提供第 1 周周一的日期。

```bash
uestc calendar --xlsx 校历
uestc eams schedule --offline --ics 课表
uestc eams exams --offline --xlsx 考表
uestc grad schedule --xlsx 研究生课表 --start-date 2026-08-31
```

### 本学期考试

在「课表与考试 → 本学期考试」顶部点击或滑动切换「全部」「已考完」「未考完」，每项显示对应场数。按北京时间到达考试结束时刻后，该场自动标记为「已考完」。正在进行的考试仍算「未考完」。只有日期时，次日才标记为「已考完」。

点击「切换为日历显示」，用左右箭头在有考试的月份之间切换。首次打开时优先显示本月。若本月没有符合筛选条件的考试，则显示下一场考试所在的月份。若没有后续安排，则显示最后一场考试所在的月份。

点击右侧「本月」可一键返回当前月份，保留进度筛选。本月没有符合条件的考试时，日历显示「0 场考试」。已在本月时，按钮变灰。

电脑上可直接查看每日安排，窄屏上点有考试的日期可定位到当天详情。日期无法识别的考试会列在「日期待定」下。点击「切换为列表显示」可返回原列表。

在线控制台每分钟更新，离线快照按生成时刻显示。两种视图共用当前筛选，导出考表仍包含全部可导出的考试。

## 支持的 AI Agent

| 工具 | Skill 加载路径 | 说明 |
| :--- | :--- | :--- |
| DeepSeek Harness（DSH） | `~/.agents/skills/uestc-cli/SKILL.md` 或 `$DSH_HOME/skills/uestc-cli/SKILL.md` | 默认通过 `~/.agents/skills` 自动发现（避免同名重复），在 `dsh tui` / `dsh web` / `dsh headless` 中支持 `/uestc-cli` 或自动触发；自定义 `DSH_HOME` 时自动写入，或执行 `npm run install-skill:dsh` 单独写入 `$DSH_HOME/skills` |
| Claude Code | `~/.claude/skills/uestc-cli/SKILL.md` | `npm install -g` 默认安装 |
| Codex | `~/.agents/skills/uestc-cli/SKILL.md` | 默认通过 `~/.agents/skills` 自动发现 |
| Cursor / OpenClaw / Antigravity | 各自用户配置目录下的 `skills/uestc-cli/SKILL.md` | 检测到对应工具目录时自动写入 |

所有命令均遵循 Agent 友好契约：`stdout` 固定输出单个 JSON 对象（支持 `--compact` 省 token），诊断提示走 `stderr`，非 TTY 终端绝不卡死等待交互。

## 安全与隐私设计

详细安全架构与漏洞报告方式见 [SECURITY.md](SECURITY.md) 与 [docs/PLAN.md](docs/PLAN.md)：

- **本地加密与权限隔离**：会话凭据与教务离线缓存采用 `AES-256-GCM` + `scrypt` 加密存放在本机用户配置目录（目录 `0700`、文件 `0600`、原子写入、逐级校验防符号链接），默认**不落盘密码**，切换账号与 `logout` 自动清理旧账号会话与缓存。
- **不上传第三方服务器**：工具仅直接与电子科技大学官方域名与微信扫码接口通信，不经过任何中转服务器或统计埋点。
- **本地控制台纵深防护**：`uestc ui` 严格绑定 `127.0.0.1`、校验 Host 头防 DNS Rebinding、一次性入口令牌（10 分钟有效且用后作废）换取独立 `HttpOnly; SameSite=Strict` 会话 Cookie、POST 写接口校验同源 Origin 与自定义头防 CSRF、全页随机 CSP nonce、静态导出 HTML 默认掩码学号与卡号并以 `0600` 权限落盘。
- **四通道 HTTP 隔离与零 `eval`**：手动逐跳跟随重定向，严格隔离 `campus` / `wechat` / `power_gateway` / `portal_srun` 主机白名单；不执行上游脚本，EAMS JS 字面量由纯词法递归下降解析器解析。

## 常见问题

1. **校外访问本科教务报超时或 HTTP 202 挑战怎么办？**
   校外查询本科教务请加上 `--webvpn`（或设置环境变量 `UESTC_CLI_WEBVPN=1`）。同步一次 `uestc eams sync --webvpn` 后，日常使用 `uestc today`、`uestc ui` 和 `uestc eams schedule --offline` 均可毫秒级离线读取，减少教务限流触发。
2. **开了系统代理 / TUN 后连不上学校网站？**
   若 `uestc auth doctor` 提示 DNS 解析落入 `198.18.x.x` Fake-IP 网段，请在代理规则中将 `*.uestc.edu.cn` 设为直连（`DIRECT`）。
3. **微信扫码提示未绑定账号？**
   请先在浏览器打开 `https://idas.uestc.edu.cn/authserver/login` 点击微信扫码完成一次首次绑定，之后即可随时免密扫码登录。
4. **Windows 用户如何打开可视化控制台？**
   运行 `uestc ui` 会自动打开默认浏览器。终端打印的链接仅可使用一次。浏览器会话失效后，直接访问端口或再次使用旧链接会返回 401。

   桌面启动器可以用 `uestc ui --reopen-on-stdin` 启动一个常驻进程，保留标准输入管道。再次点击快捷方式时，向同一进程写入一行 `open` 即可用新的一次性链接打开控制台。旧链接立即失效，已打开页面的会话仍然有效。关闭标准输入会停止该进程。搭配 `--no-open` 时只在标准错误输出链接。请勿把含令牌的地址保存到快捷方式或日志中。

## 致谢与免责声明

本项目所有代码均为基于公开 HTTP 协议规范的净室 TypeScript 实现。协议研究参考了 `The-Brotherhood-of-SCU/SCU-CLI`、`kasuha07/uestc-client`、`kasuha07/uestc-power-monitor`、`fumiama/go-nd-portal`、`H3CoF6/uestc-login`、`Saafo/uestc-coursetable-parser`、`Vizards/uestc-api` 等社区开源项目的公开文档与接口约定；接口细节见 [docs/PROTOCOL.md](docs/PROTOCOL.md)。

本项目按 MIT 协议开源（见 [LICENSE](LICENSE)），仅限电子科技大学师生合法操作本人授权账号使用，严禁用于高频刷课、绕过安全挑战、密码爆破或任何违规用途。
