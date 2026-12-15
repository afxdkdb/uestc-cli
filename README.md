# UESTC-CLI

在终端或浏览器里查电子科技大学的课表、考试、电量和班车。也可以让 AI 助手通过 [Agent Skill](skills/uestc-cli/SKILL.md) 调用同一套命令。

[安装与更新](#安装与更新) · [首次使用](#首次使用) · [校园控制台](#校园控制台) · [文件导出](#文件导出) · [命令速查](#命令速查) · [自动化与配置](#自动化与配置) · [AI 助手](#ai-助手接入) · [常见问题](#常见问题)

[![成电校园今日总览，显示宿舍电量、一卡通余额、最近考试和未读消息，点击查看完整页面](docs/images/dashboard-overview.png)](docs/images/dashboard.png)

*界面截图均使用模拟数据。点击上图可查看含课程、考试、班车、公告和友情链接的完整首页。*

## 安装与更新

需要 Node.js 20 或更高版本和 npm。支持 Windows、macOS 和 Linux，无第三方运行时依赖。安装后可使用 `uestc` 或 `uestc-cli`。

> **想使用本页全部功能，请从 `main` 构建。** [GitHub v0.2.0 发布包](https://github.com/itknow666/uestc-cli/releases/tag/v0.2.0) 和当前主分支的版本号都显示 `0.2.0`。考试月历、周课表 12 节同屏、教务处公告、六个友情链接、控制台内扫码登录、校园工具和 Windows 托盘都在该版本发布后加入。

安装脚本默认向用户目录写入 Agent 技能。如需跳过，请在首次执行 npm 命令前设置环境变量 `UESTC_CLI_NO_SKILL=1`。具体路径见 [AI 助手接入](#ai-助手接入)。

### 从主分支安装

需要 Git。在新目录中执行以下命令，先构建再安装生成的包。

```bash
git clone https://github.com/itknow666/uestc-cli.git
cd uestc-cli
npm ci
npm run build
npm pack
npm install -g ./uestc-cli-0.2.0.tgz
uestc --version
```

更新时，在已克隆的 `main` 分支运行 `git pull --ff-only`，再从 `npm ci` 开始重复上面的步骤。包名以 `npm pack` 输出为准。只想在仓库内运行时，构建完成后执行 `node dist/bin/uestc.js ui` 即可。

### 使用 GitHub 发布包

无需克隆仓库。可在 [Releases](https://github.com/itknow666/uestc-cli/releases) 选择版本，以下命令安装 v0.2.0。

```bash
npm install -g https://github.com/itknow666/uestc-cli/releases/download/v0.2.0/uestc-cli-0.2.0.tgz
```

也可以通过 `npx` 直接试查下一班校车，无需全局安装或校园账号。

```bash
npx --yes --package=https://github.com/itknow666/uestc-cli/releases/download/v0.2.0/uestc-cli-0.2.0.tgz uestc bus next
```

## 首次使用

**只查公开信息**时可直接运行 `uestc calendar`、`uestc bus next` 或 `uestc lib search "信号与系统"`。打开 `uestc ui` 也可以阅读教务处公开公告。

**本科生**可以按以下顺序查看课表和考试。登录时用微信扫描终端中的二维码，在手机上确认。

```bash
uestc auth login-wechat
uestc eams sync --webvpn
uestc today
uestc ui
```

- `eams sync` 同步学期、课表和全部类型的考表。校外建议使用 `--webvpn`，能直连教务系统时可省略。检查返回的 `coursesSynced`、`examsSynced` 和 `warnings`，确认两项都已更新。
- `today` 输出 JSON 简报，包括教学周、今明课程、考试倒计时、电量与可用天数估算、一卡通、门户消息、借阅数量、校内通知和班车。部分服务不可用时可查看 `degraded`。只使用本地数据时运行 `uestc today --offline`。
- `ui` 会打开默认浏览器。使用期间保留终端进程，按 `Ctrl+C` 停止。下次直接运行 `uestc ui`，需要更新教务安排时再点「同步课表」。

**研究生**登录后使用 `uestc grad schedule`、`uestc grad exams`、`uestc grad grades` 和 `uestc grad profile`。网页周课表和考试区读取本科教务缓存，研究生课表可通过命令行单独导出。

## 校园控制台

在线控制台会检查登录状态。首页提示过期时点「重新登录」，用微信扫描弹窗中的二维码并在手机确认，也可从右上角账号菜单重新登录。成功后页面会重新加载校园服务并尝试同步课表和考表。遇到网络故障可先刷新检查。离线快照不提供登录入口。

运行 `uestc ui` 或别名 `uestc dashboard`。桌面用顶部导航，窄屏用底部导航。右上角可切换[浅色与深色主题](docs/images/dashboard-themes.png)，浏览器记住选择，页头和标签页图标同步使用彩色或白色校徽。

| 页面 | 能做什么 |
| --- | --- |
| 今日总览 | 查看按时段和姓名生成的问候、教学周、提醒与四张摘要卡片，切换今天和明天的课程，查看近期考试、下一班校车和校园通知。 |
| 课表与考试 | 切换教学周，查看连堂与冲突课程，按考试进度筛选列表或月历，导出课表和考表。 |
| 电费与一卡通 | 查询宿舍电量、余额、日均用量与预计可用天数，查看近 30 天剩余电量曲线、历史记录和校园卡信息。 |
| 图书与教师 | 按书名、作者或关键词查馆藏，点入查看校区、索书号、架位与在架状态。按姓名或姓氏查找教师主页。 |
| 消息与校车 | 查看收件箱、按来源筛选公告、查看两校区双向班车的乘车点与后续班次。 |

### 今日总览

在线控制台仅在核对当前登录账号后显示姓名。暂时取不到姓名时显示「成电人」。点击电量、余额、考试、消息卡片可跳到相应页面。右上角可查看提醒、账号、数据时间和教务加载状态。

- **同步课表**通过 WebVPN 更新本科课表和所选类型的考表。默认同步全部考试。要只更新考表，请在「本学期考试」里选好类型，再点「更新考表」。
- **刷新数据**重新读取校园服务、通知和本地教务缓存。遇到改课、调考，应使用「同步课表」。
- **提醒**包括宿舍电量或余额偏低、一卡通余额偏低、14 天内的考试、未读邮件与待办，以及教务缓存缺失或学期不符。

首页底部的友情链接可直达 [学校官网](https://www.uestc.edu.cn/) · [教务处](https://www.jwc.uestc.edu.cn/) · [学工部](https://xgb.uestc.edu.cn/) · [云中成电](https://eportal.uestc.edu.cn/new/index.html?browser=no) · [正版软件](https://ms.uestc.edu.cn/) · [大创](https://cxxl.uestc.edu.cn/System/Home/Default)。

### 校园工具与提醒

在线首页显示当前安排、学期进度、剩余课次和参考假期倒计时。点击摘要卡片下方的更新时间，可以单独刷新课表、考表、用电、校园卡、消息或公告。页面按北京时间更新正在进行的课程、考试和班车，跨日后自动刷新。

| 首页入口 | 使用方法 |
| --- | --- |
| 日程 | 按日、周或月查看课程和考试。添加作业、实验、答辩、比赛等个人安排，修改、勾选完成或删除。时间重叠会标出冲突。可将当前视图中未完成的安排导出为 ICS 文件，导入系统日历。 |
| 成绩 | 打开后按学期从新到旧列出本科教务成绩和学期汇总。输入课程名、课程代码或课程序号即时筛选，同名课程保留各学期记录。点「学期明细」查看期末、总评、补考、最终成绩与绩点，也可切换「平时成绩」。 |
| 自习室 | 按日期、节次、校区和楼栋找空教室，收藏常用地点。也可以输入教务系统的校区和楼栋编号。未返回或状态不明确的教室需要另行核实。若教务系统返回 403，页面会提示权限受限，并提供教务系统入口。 |
| 消费 | 按日期查询最多 93 天的一卡通流水，查看每日支出、分类、日周月汇总和月预算。汇总取决于查询范围与可识别的交易。旧门户可能只返回近期流水，此时界面标注已知支出，无法确认的剩余预算不显示。电费充值根据相邻采样的余额净增加估算。 |
| 搜索 | 按 `Ctrl+K` 搜索已加载的课程、任课教师、考试、个人日程、通知和功能入口。输入课程名并点「查成绩」，或输入「高等数学成绩」后按回车，直接跨学期查询。 |
| 偏好 | 设置主题色、背景、字号和隐私模式。可拖动首页摘要卡片排序，也能在偏好中调整顺序、大小或隐藏卡片。 |

**成绩查询**默认为「全部学期」。选择一个学期后，搜索只查该学期，切回「全部学期」即可跨学期查找。平时成绩按学期查询，从全部学期切入时默认查当前学期。搜索在浏览器内完成，Excel 导出所选学期和成绩类型下的全部课程，不受搜索词影响。表格下方可展开成绩分布、均分、学分加权均分和历年学期绩点走势，也可用目标绩点计算器估算剩余课程所需的平均绩点。未提供的成绩显示为「—」，以教务系统公布的数据为准。

桌面提醒默认关闭。在「偏好」中开启并允许浏览器发送通知，可设置上课、考试、个人日程和班车的提前量、提醒方向、低电量阈值与免打扰时段。作业按填入的开始或截止时间提醒。启用提醒后，日程导出的 ICS 也会附上已设置的非零提前量。

可另选新成绩和新公告提醒，公告支持关键词。启用后，页面每 30 分钟检查成绩，每 15 分钟按设置检查公告和用电。请保持在线控制台窗口打开。系统休眠、浏览器限制后台活动或关闭页面都可能导致漏提醒。重要考试请同时导入系统日历。

### 周课表与考试月历

**周课表**按窗口可用高度排列周一至周日的 12 节课，连堂色块覆盖完整节次，冲突课程并排展示。在线查看本周时，正在上课的色块会高亮并标出当前时间线。用左右箭头切周，点「本周」返回。窄屏可左右滑动查看各天。课块空间有限时，点击课程可查看完整课名、周次、节次、教室和教师。

![周课表按窗口高度同屏显示第 1 至 12 节，含连堂和晚课](docs/images/dashboard-week.png)

**本学期考试**可以点击或滑动切换「全部」「已考完」「未考完」。在线页面按北京时间每分钟更新。到结束时间才标记为已考完，正在进行的考试仍算未考完。只有日期时，次日才标记为已考完。

点击「切换为日历显示」后，原区域每次显示一个月，切回列表会保留筛选条件。

- 首次优先显示本月。本月没有符合条件的考试时，显示下一场所在月。没有后续安排时，显示最后一场所在月。
- 左右箭头在有匹配考试的月份间切换，支持跨年。点「本月」可直接返回，即使当月为 0 场。已在本月时按钮变灰。
- 电脑上直接查看考试时间、地点和座位。窄屏点有考试的日期可跳到当天详情。无法识别日期的考试列在「日期待定」下。

<details>
<summary>查看考试月历示例</summary>

![考试月历中可按进度筛选、逐月翻页或一键返回本月](docs/images/dashboard-exams.png)

</details>

### 校园通知与收件箱

两处「全部已读」的作用范围不同。

| 入口 | 阅读与筛选 | 点击「全部已读」的影响 |
| --- | --- | --- |
| 今日总览 → 校园通知，或消息与校车 → 校内通知 | 可按来源、日期、部门和关键词筛选，支持收藏与置顶。正文加载成功后，未读圆点消失。 | 标记当前筛选下**已加载的全部通知**，包括总览前 5 条之外的内容。只更新浏览器中的记录。 |
| 消息与校车 → 校园收件箱 | 在「全部」「未读」中分页查看群发消息的来源、时间、正文及可用的原文链接。打开未读消息会同步单条已读。 | 向融合门户提交**所有分页的群发消息**已读，确认后更新未读列表和首页计数。邮件、待办和校园通知不受影响。 |

校园通知保留融合门户的置顶项，合并教务处[学生事务公告](https://www.jwc.uestc.edu.cn/tzgg/xsswgg.htm)和[教师事务公告](https://www.jwc.uestc.edu.cn/tzgg/jsswgg.htm)两个栏目的首页内容，按发布时间从新到旧排列。总览显示当前筛选的前 5 条，点「查看全部」进入完整列表。两个面板共享筛选和已读状态。

点通知可在弹窗读正文、打开支持的校内附件，教务处公告还可点「查看原文」。加载失败可重试，按 `Esc` 关闭。教务处栏目无需登录，刷新数据时分别读取，一个栏目不可用时仍会显示其他来源。

在线页面还会加载[学工部](https://xgb.uestc.edu.cn/)、[学科竞赛](https://www.jwc.uestc.edu.cn/sjjx/cxjy/xkjs.htm)和教务处[实践教学公告](https://www.jwc.uestc.edu.cn/tzgg/xsswgg/sjjx_dwhzjl_gg.htm)中的大创、竞赛信息。在消息页点击「检索正文」会逐条读取已加载的公告，可中途停止。校内通知每页默认 5 条。群发消息、未读邮件和云中成电待办各自分页，默认每页 6 条。使用「上一页」「下一页」翻页，或调整每页条数，最多 20 条。筛选和正文检索以已加载的通知为范围。

校园通知的已读记录按账号保留在当前浏览器，最多记住最近 256 条。无账号、禁用浏览器存储或查看离线快照时，标记只在当前页面有效。收件箱写入遇到网络中断时，请先刷新核对结果。

#### 连接学生邮箱

校园登录可以获取门户显示的未读邮件数。要查看邮件，请在「消息与校车 → 校园收件箱 → 未读邮件」选择「连接学生邮箱」，核对 `@std.uestc.edu.cn` 前的账号，并在本地页面填写客户端专用密码。在 [Coremail 网页邮箱](https://edu.icoremail.net/) 的设置里启用 IMAP、生成客户端专用密码。请勿将密码发到聊天、命令行、日志或 Issue。

- 控制台通过 TLS 连接学生邮箱。仅连接时使用密码，程序不将其写入文件或浏览器存储。刷新网页、切换校园账号、点击「断开」或闲置 15 分钟后需要重新连接。
- 浏览未读列表、翻页和刷新不会标为已读。点击某一封邮件，成功显示正文后，只给该邮件设置已读标记，并向邮箱服务器回查。同步未确认时请刷新核对。门户的未读统计可能稍后更新。
- 阅读器只显示正文文本，不下载外部图片供显示，也不提供附件下载。大于 4 MiB、只有附件或无法完整预览的邮件请到网页邮箱查看。未能展示正文时不会发送已读请求。群发消息的「全部已读」不会更改邮箱。
- 仅在线控制台提供邮箱连接。离线 HTML、日程、通知检索和群发消息列表均不包含邮件正文。

### 校际班车

「今日总览」和「消息与校车」根据北京时间及内置工作日、周末参考时刻表，每分钟重新计算双向下一班车、候车分钟数和后续班次。当天停发后可在班车详情查看次日首班。倒计时按计划发车时间计算，临时调整以学校通知和预约系统为准。跨日后按页面提示刷新课程和考试数据。

## 文件导出

### 课表、考表和校历

在「课表与考试」点击「导出课表」或「导出考表」，在[导出弹窗](docs/images/dashboard-exports.png)选择格式并下载。「今日总览 → 近期考试」也有考表导出入口。

| 数据 | 控制台下载 | 命令行导出 | 范围 |
| --- | --- | --- | --- |
| 本科课表 | Excel、CSV、ICS | `uestc eams schedule` | 所选学期全部周次，切换周次不缩小范围 |
| 本科考表 | Excel、CSV、ICS | `uestc eams exams` | 已同步或查询到的可导出场次，网页筛选和当前月份不影响结果 |
| 研究生课表 | — | `uestc grad schedule` | 需要指定 `--start-date` |
| 参考校历 | — | `uestc calendar` | 按学年导出各教学周的周一 |

网页默认选择 Excel（`.xlsx`）。Excel 和 CSV 按日期、开始时间排序，CSV 使用带 BOM 的 UTF-8 编码。ICS 可导入系统日历或 Outlook。命令行每次选 `--xlsx` 或 `--ics` 其中一种，省略扩展名会自动补全。**CSV 仅在控制台提供。**

```bash
uestc eams schedule --offline --ics schedule.ics
uestc eams exams --offline --xlsx exams.xlsx
uestc grad schedule --start-date 2026-08-31 --xlsx grad.xlsx
uestc calendar --year 2026-2027 --ics calendar.ics
```

时间均按北京时间计算。课表起始日期必须是第 1 周的周一，请将示例日期换成实际日期。本科课表优先匹配参考校历，匹配失败时可在弹窗补选日期，或在命令行传入 `--start-date YYYY-MM-DD`。无法识别日期或时间段的考试会被跳过，导出结果会提示数量。

### 单文件 HTML 快照

```bash
uestc ui --export-html ./campus.html
uestc ui --export-html ./campus-offline.html --offline
```

第一条会联网采集可用的校园数据，课表与考表仍取自本地缓存。第二条只使用本地缓存、历史记录和内置参考数据。`ui` 的 `--offline` 仅用于导出 HTML。

快照可直接在浏览器打开，无需启动服务。可以切周、切月、切换主题和筛选通知，考试进度与班车倒计时保留生成时刻。快照不提供在线检索、同步、下载或门户写入，通知和收件箱只保留摘要。学号和卡号默认掩码，文件仍可能含有课程、考场、座位和消息标题，请妥善保管。

## 命令速查

运行 `uestc --help` 查看命令组，运行 `uestc eams --help` 等查看组内参数。下表中的尖括号表示需要替换的值。

### 登录与会话

| 命令 | 用途 |
| --- | --- |
| `uestc auth doctor` | 无需登录，诊断网络、代理和校园服务可达性。 |
| `uestc auth login-wechat` | 在终端显示二维码。`--wait` 为等待秒数，范围 5–300。 |
| `uestc auth login-wechat --start` | 在非交互环境生成扫码会话，返回 `qrUrl` 和 `qrAscii`。 |
| `uestc auth login-wechat --poll` | 查询一次扫码状态。加 `--wait 60` 可等待确认。`--start` 与 `--poll` 分两次运行。 |
| `uestc auth login -u <学号>` | 交互输入密码，支持 `--password-stdin`。`--force` 强制重新登录，`--remember-password` 显式选择保存密码。 |
| `uestc auth whoami` | 查看本地登录状态。加 `--online` 联网核实会话，扫码登录后可尝试补全账号。 |
| `uestc auth logout` | 退出统一认证，清理本地会话、教务缓存和电费历史。默认保留设备指纹，可加 `--forget-device` 一并清除。 |

如果返回 `mfa_required`，先运行 `uestc auth mfa list` 查看可用方式。按学校返回的流程完成二次认证。

- 验证码方式先执行 `uestc auth mfa send --type <编号>`，再执行 `uestc auth mfa verify --type <编号> --code <验证码>`。
- 支持微信时可运行 `uestc auth mfa verify --wechat`。若非交互终端已返回扫码会话，确认后用 `uestc auth login-wechat --poll` 继续。
- 密码方式可通过 `--password-stdin` 提供。仅在个人可信设备上考虑添加 `--trust-device`。

### 本科教务

| 命令 | 用途与选项 |
| --- | --- |
| `uestc eams semesters` | 查看可选学期，获取 `--semester` 所需编号或学期标签。 |
| `uestc eams sync` | 强制同步学期表、指定学期课表和考表。支持 `--type all`（默认）或 `1` 至 `4`。省略 `--semester` 时优先匹配当前学期。 |
| `uestc eams schedule` | 查课表。支持 `--semester`、`--offline`、`--refresh` 和[文件导出](#文件导出)。 |
| `uestc eams exams` | 查考表。支持相同的学期和缓存选项。`--type` 可选 `1` 期末（默认）、`2` 期中、`3` 补考、`4` 缓考、`all` 全部。 |
| `uestc eams grades` | 查看学期成绩。`--semester` 指定学期，`--usual` 查平时成绩，`--all` 查全部学期成绩。 |
| `uestc eams gpa` | 查询绩点。 |
| `uestc eams profile` | 查询本科学籍。 |
| `uestc eams classroom --sections 3-4` | 查空教室。可加 `--date YYYY-MM-DD`、`--campus <校区编号>`、`--building <楼栋编号>`。默认今天第 1–2 节，支持第 1–12 节中的单节或连续区间。 |

课表按学期、考表按学期和考试类型分别保留最近同步的版本。指定其他学期查询时，会保留原本正在使用的课表和考表。正常查询在学期、类型匹配时可复用缓存。非空课表有效期 7 天，非空考表 24 小时，空考表 1 小时。`--offline` 只读已有缓存，`--refresh` 强制联网，两者互斥。

例如，要将全部类型的考试带到离线环境，先联网查一次，再用相同类型导出。`eams exams` 联网查询默认查期末，离线未指定类型时读取所选学期已有的考表。

```bash
uestc eams exams --type all --refresh --webvpn
uestc eams exams --type all --offline --ics all-exams.ics
```

### 研究生培养

| 命令 | 用途 |
| --- | --- |
| `uestc grad profile` | 查询研究生学籍。 |
| `uestc grad schedule` | 查课表，可用 `--term <学期>` 指定学期。导出时另传第 1 周周一的日期。 |
| `uestc grad grades` | 查询研究生成绩。 |
| `uestc grad exams` | 查询研究生考试安排。 |

### 宿舍电费、校园卡和门户

| 命令 | 用途与选项 |
| --- | --- |
| `uestc power query` | 查询宿舍剩余电量和余额，写入本地记录。 |
| `uestc power trend --days 30` | 从本地记录计算日均消耗与预计可用天数。计算时跳过充值造成的上涨区间。 |
| `uestc power history --limit 30` | 查看本地采样记录。历史和趋势均可用 `--room <房间名>` 指定房间，`--limit` 和 `--days` 分别表示条数和天数，均为 1–365。 |
| `uestc ecard info` | 查询余额、状态及有效期，优先通过融合门户直连。 |
| `uestc ecard bills` | 查消费流水，可用 `--start-date` 和 `--end-date` 指定日期，格式为 `YYYY-MM-DD`。`recentOnly` 为真表示仅从门户近期流水中筛选。 |
| `uestc ecard loss` | 默认只预演挂失。**加 `--confirm` 会提交真实挂失请求**，需要卡密码时用 `--password-stdin`。 |
| `uestc portal user` | 读取融合门户个人信息。 |
| `uestc portal notices` | 查询门户校内通知，`--limit` 默认 10、最大 50。教务处两个公开栏目在网页中合并展示。 |
| `uestc portal inbox` | 获取邮件未读数、大厅待办和群发消息摘要，`--limit` 默认 10、最大 30。 |

电费历史来自实际查询时的采样。记录不足时，预计天数可能为空。挂失等写入操作如果返回 `uncertain`，先核实校园卡状态，避免重复提交。

### 图书、教师、校历和班车

| 命令 | 用途 |
| --- | --- |
| `uestc lib search "信号与系统"` | 免登录检索馆藏。记录中的 `recordId` 可用于查详情。 |
| `uestc lib detail <recordId>` | 免登录查书目、馆藏地点、索书号、架位和在架状态。 |
| `uestc lib loans` | 登录后查本人当前在借册数。 |
| `uestc teacher search "张"` | 通过融合门户按姓名或姓氏查教师主页。教师和图书检索的 `--limit` 默认 20、最大 50。 |
| `uestc calendar --year 2026-2027` | 查询内置参考校历，返回当前学期和教学周。省略 `--year` 可列出全部内置学期。 |
| `uestc bus next --route qsh-sh` | 计算清水河到沙河的下一班车。`sh-qsh` 表示反向，`all` 表示双向（默认）。 |
| `uestc bus` | 查看班车参考时刻与上车点。也可用 `uestc bus list` 或 `uestc bus schedule`，另支持 `--route campus` 查看校内交通。 |

校历、班车参考数据随程序提供，无需登录。当前内置校历涵盖 2025–2026 学年春季和 2026–2027 学年秋、春季，具体安排以学校正式通知为准。

### 校园网、单点登录和 WebVPN

| 命令 | 用途 |
| --- | --- |
| `uestc net types` | 列出清水河、沙河的 7 种深澜接入类型及网关。请从结果选择适合所在区域和运营商的 `type`。 |
| `uestc net status --type qsh-edu` | 在校园网内查询接入状态，可用 `--server` 指定支持的网关。 |
| `uestc net login -u <账号> --type <类型> --dry-run` | 预演校园网登录。去掉 `--dry-run` 才会登录，可用 `--password-stdin`。 |
| `uestc net logout --type <类型> --dry-run` | 预演校园网注销。去掉 `--dry-run` 会断开相应接入。登录和注销均可指定 `--ip`、`--server`。 |
| `uestc sso list` | 列出已支持的单点登录子系统名称。 |
| `uestc sso check eams` | 检查指定子系统的登录状态，名称取自 `sso list`。 |
| `uestc webvpn url https://eams.uestc.edu.cn/eams/login.action` | 在本地将支持的校内地址转换为 WebVPN 链接，无需登录。 |

校园网接入和统一身份认证是两个独立流程。需要退出校园服务账号时用 `uestc auth logout`，需要断开深澜接入时用 `uestc net logout`。

## 自动化与配置

### 命令输出

`uestc --version`（`-v`）输出版本文本。`uestc version` 返回 JSON，包含工具版本、Node.js 版本、平台和架构。`uestc --help`（`-h`）输出帮助文本。

业务命令完成时向 `stdout` 写一个 JSON 对象。成功时读取 `ok` 和 `data`，失败时检查 `error.kind`、`error.message` 以及可选的 `hint` 和 `details`。退出码 0 表示成功，[错误类型与退出码](src/core/errors.ts)可用于脚本分支。诊断信息写入 `stderr`。常驻的 `uestc ui` 在停止时才返回结果。

| 选项 | 环境变量 | 作用 |
| --- | --- | --- |
| `--compact` | `UESTC_CLI_COMPACT=1` | 输出单行 JSON，便于脚本处理。 |
| `--webvpn` | `UESTC_CLI_WEBVPN=1` | 为支持的校园请求启用学校 WebVPN。 |
| `--timeout <秒>` | `UESTC_CLI_TIMEOUT` | 设置默认单次 HTTP 超时，范围 3–120 秒，默认 30 秒。 |
| `--config-dir <路径>` | `UESTC_CLI_CONFIG_DIR` | 指定会话、缓存和历史记录目录。 |
| `-u` 或 `--username` | `UESTC_USERNAME` | 指定统一认证或校园网账号。 |
| `--password-stdin` | `UESTC_PASSWORD` | 前者从标准输入读取密码。未指定标准输入或密码参数时，可从环境变量读取。 |

在交互终端里，直接执行 `uestc auth login -u <学号>` 可按提示输入密码。脚本应避免使用会出现在命令历史中的 `-p`、`--password` 和 `--card-password`。以下为 Bash 用法，变量由运行环境提供。

```bash
printf '%s\n' "$UESTC_PASSWORD" | uestc auth login -u "$UESTC_USERNAME" --password-stdin
uestc today --offline --compact
```

### AI 助手接入

[技能文件](skills/uestc-cli/SKILL.md)说明如何查询参数、调用 CLI 和理解返回值。安装脚本在允许执行 npm 生命周期脚本时运行。表中的 `~` 表示用户主目录。

| 工具 | 安装位置与条件 |
| --- | --- |
| Claude Code | 默认写入 `~/.claude/skills/uestc-cli/SKILL.md`。 |
| Codex、DeepSeek Harness（DSH） | 默认写入 `~/.agents/skills/uestc-cli/SKILL.md`。已配置且存在的自定义 `DSH_HOME` 也会收到一份。 |
| Cursor、OpenClaw | 检测到 `~/.cursor`、`~/.openclaw` 时，在相应目录下写入 `skills/uestc-cli/SKILL.md`。 |
| Gemini、Antigravity | 检测到 `~/.gemini/config`、`~/.gemini/antigravity` 时，在相应目录下写入同一技能文件。 |

在源码目录运行 `npm run install-skill` 可重新安装。`npm run install-skill:dsh` 只安装到 `$DSH_HOME/skills/uestc-cli/`，未设置时使用 `~/.dsh/skills/uestc-cli/`。CI 和设置了 `UESTC_CLI_NO_SKILL=1` 的环境默认跳过自动安装。

支持 Agent Skills 的工具也可以通过 `npx skills add itknow666/uestc-cli` 单独安装技能。运行校园命令仍需安装 CLI。可让助手先试「用离线缓存列出我明天的课，按时间排序」，或「查清水河到沙河的下一班校车」。

### 桌面启动器

`uestc ui` 默认只监听 `127.0.0.1:3721`。用 `--port 0` 自动分配可用端口，或用 `--port 3722` 指定其他端口。`--no-open` 只向标准错误输出入口链接，适合自行管理浏览器的启动器。

如果希望重复点击快捷方式时复用同一进程，可让启动器运行 `uestc ui --reopen-on-stdin` 并保持标准输入管道打开。每次向该管道写入一行 `open`，控制台就会生成新的一次性入口并按设置打开浏览器。旧入口立即失效，已打开的页面会话继续有效。关闭标准输入会停止服务。桌面快捷方式应指向启动器，避免保存含令牌的链接。

**可选的 Windows 托盘** 需要 Python 3、pywin32、Git for Windows 及全局安装的 CLI。将 [campus-desktop.pyw](scripts/campus-desktop.pyw) 复制到固定目录，在桌面创建指向 `pythonw.exe` 的快捷方式，参数为 `-I "脚本的绝对路径"`。启动器会查找 Git Bash、Node 和当前用户的 npm 全局安装，也可在脚本同目录的 `desktop.json` 中用 `bash`、`node`、`cli` 三个字段指定对应的绝对路径。可将图标命名为 `uestc.ico` 放在同一目录。

双击快捷方式可打开独立窗口，系统找不到 Edge 或 Chrome 时会使用默认浏览器。右键托盘图标可重新打开、重启或退出服务，也可自行开启或关闭开机启动。默认不开机启动。托盘保留本地服务，网页提醒仍需窗口保持打开。

## 数据与隐私

- **本地存储**　Windows 默认使用 `%APPDATA%\uestc-cli`，macOS 和 Linux 默认使用 `~/.config/uestc-cli`，设置了 `XDG_CONFIG_HOME` 时使用其下的 `uestc-cli` 目录。需要隔离多个账号时，可为每个账号指定不同的 `--config-dir`。
- **会话与教务缓存**　`session.enc.json` 和 `academic_cache.enc.json` 使用 scrypt 和 AES-256-GCM 加密。默认密钥在 `local.key`，可通过 `UESTC_CLI_KEY` 提供固定密钥。程序在支持 POSIX 权限的系统上以 `0700` 创建配置目录，以 `0600` 写入私有文件。密码默认不保存。程序在切换账号或退出时清理原账号的教务缓存和电费历史。
- **历史与导出**　`power_history.json` 以明文 JSON 保存分房间的电量采样，写入时清理该房间超过 365 天的记录。请保护整个配置目录和导出文件，不要公开上传登录二维码、Cookie、令牌或个人数据。
- **浏览器数据**　个人日程、收藏、预算和提醒偏好按账号保存在当前浏览器的本地存储中，未加密。外观设置在同一浏览器中共享。清除站点数据会删除这些记录。隐私模式仅遮挡界面中的部分信息。请妥善保管日历与成绩导出文件。
- **本地服务**　浏览器用一次性入口换取 `HttpOnly`、`SameSite=Strict` 会话 Cookie。服务校验 Host 和写请求来源，页面使用 CSP。教务处公开请求与登录会话隔离。
- **网络请求**　校园服务、微信扫码、电费网关和深澜认证分别限制可访问的主机，重定向时逐跳检查。程序只解析教务页面中的数据，不执行页面脚本。

更多实现细节和私密反馈方式见 [安全说明](SECURITY.md)、[协议说明](docs/PROTOCOL.md)和[项目设计](docs/PLAN.md)。

## 常见问题

**按包名安装时报 `E404` 怎么办？**

可直接使用 [GitHub 发布包](#使用-github-发布包)的下载地址安装。需要最新功能时，请按[主分支安装步骤](#从主分支安装)构建。

**为什么安装后看不到「本月」或教务处公告？**

先核对安装来源。v0.2.0 发布包早于这些功能。按[主分支安装步骤](#从主分支安装)更新后，停止旧的控制台进程，重新运行 `uestc ui`。使用离线 HTML 时需重新导出。

**浏览器提示缺少访问令牌，或返回 401，怎么办？**

新入口 10 分钟内有效，只能使用一次。浏览器已有有效会话时可以刷新页面。会话失效后，请通过[桌面启动器](#桌面启动器)重新打开，或停止原进程并重新运行 `uestc ui`，使用新链接。不要收藏旧的令牌地址。

**教务系统超时、返回 HTTP 202 或无法同步怎么办？**

先运行 `uestc auth doctor`，再用 `uestc auth whoami --online` 检查会话。校外尝试 `uestc eams sync --webvpn`。若代理将校园域名解析到 Fake-IP 网段，可检查代理的直连规则。遇到学校安全验证时请在官方页面完成验证，避免频繁重试。已有缓存可用 `uestc today --offline` 查看。

**微信扫码提示账号未绑定怎么办？**

在浏览器访问[学校统一身份认证](https://idas.uestc.edu.cn/authserver/login)，按官方页面提示完成首次绑定，再运行 `uestc auth login-wechat`。

**课表为空，或导出日期和预期不符怎么办？**

运行 `uestc eams semesters` 核实学期，用 `uestc eams sync --semester <编号> --webvpn` 重新同步。导出时检查第 1 周周一的日期。查其他类型的考试时，确认 `--type` 与缓存一致。

## 开发与贡献

在源码目录执行以下检查。开发时可在 `npm run build` 后使用 `npm link` 将全局命令指向当前工作目录，修改源码后需重新构建。设置 `UESTC_TEST_BROWSER` 为本机 Chromium、Chrome 或 Edge 可执行文件的路径，可启用浏览器交互测试。

```bash
npm ci
npm run typecheck
npm test
npm pack --dry-run
```

[持续集成](.github/workflows/ci.yml)覆盖 Ubuntu、macOS、Windows 和 Node.js 20、22，在 Linux 上启用浏览器测试。提交前请阅读[贡献指南](CONTRIBUTING.md)。反馈问题时附上 `uestc version` 输出、复现步骤和脱敏后的错误信息。

## 致谢与免责声明

本项目基于公开 HTTP 协议，以 TypeScript 独立实现。协议研究参考了 `The-Brotherhood-of-SCU/SCU-CLI`、`kasuha07/uestc-client`、`kasuha07/uestc-power-monitor`、`fumiama/go-nd-portal`、`H3CoF6/uestc-login`、`Saafo/uestc-coursetable-parser`、`Vizards/uestc-api` 等社区项目的公开文档与接口约定。

本项目按 [MIT 许可证](LICENSE) 开源。请仅使用本人获授权的账号，遵守学校相关规定。严禁用于高频刷课、绕过安全验证、密码爆破或其他违规行为。
