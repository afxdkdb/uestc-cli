export const CLI_VERSION = '2.1.0';

export function renderMainHelp(): string {
  return `uestc-cli v${CLI_VERSION} — 电子科技大学（UESTC）校园服务 CLI & AI Agent Skill

用法：
  uestc <命令组> [子命令] [选项]

全局选项：
  --compact               输出单行紧凑 JSON（等价 UESTC_CLI_COMPACT=1）
  --webvpn                启用学校 WebVPN 透明代理（等价 UESTC_CLI_WEBVPN=1）
  --timeout <秒>          单次 HTTP 请求超时（3–120，默认 30）
  --profile <名称>        在独立账号目录内使用命令，例如 --profile study
  --config-dir <路径>     覆盖加密会话与快照配置目录（等价 UESTC_CLI_CONFIG_DIR）
  -v, --version           查看版本
  -h, --help              查看帮助

命令组（所有业务命令 stdout 恒输出单 JSON 包层）：
  today     成电今日一屏简报（课表/考表倒计时/电费/一卡通/收件箱/下班校车）
  ui        启动本地可视化校园控制台（仅监听 127.0.0.1，支持 --export-html 静态导出）
  auth      统一身份认证（login / login-wechat / mfa / whoami / logout / forget-local / doctor）
  eams      本科教务（sync / semesters / schedule / grades / gpa / exams / profile / classroom / plan / courses / eval / textbooks）
  grad      研究生培养（profile / schedule / grades / exams）
  mooc      成电学堂（semesters / courses / todos / course <id>）
  power     宿舍电费与趋势（query / trend / history）
  net       校园网深澜 SRUN（types / status / login / logout）
  portal    融合门户信息、办事与资讯（user / notices / inbox / flows / news / hot / apps）
  notice    校内公开公告与学术讲座（jwc / extra / grad / lectures / detail <id>，免认证）
  mail      学生邮箱 IMAP 未读列表与正文读取（list / read <uid>）
  ecard     校园一卡通（info 免VPN直连 / bills / loss）
  lib       图书馆 OPAC 检索、馆藏详情与在借统计（search / detail / loans）
  teacher   成电教师主页检索（search <姓名>）
  calendar  校历与当前教学周（免认证，支持 --ics / --xlsx 导出）
  bus       清水河↔沙河班车与下一班倒计时（next / 时刻参考，免认证）
  sso       子系统 SSO 列表与探测（list / check <name>）
  webvpn    白名单校内 URL 转 WebVPN 代理链接（url <校内URL>）
  version   输出 JSON 格式版本与运行时信息

参数发现链（AI Agent 无需猜内部编号）：
  --semester <id>   来源：uestc eams semesters
  --type <id> (MFA) 来源：uestc auth mfa list
  --type <netType>  来源：uestc net types
  <subsystem>       来源：uestc sso list

安全约定：
  优先使用微信扫码（uestc auth login-wechat）或 --password-stdin / UESTC_PASSWORD；
  默认不落盘密码；本地会话使用 AES-256-GCM 加密与 0600 权限原子写入；
  高危操作（如 ecard loss）默认仅 dry-run，必须显式 --confirm 才会执行。
`;
}

export function renderGroupHelp(group: string): string {
  switch (group) {
    case 'auth':
      return `uestc auth — 电子科技大学统一身份认证与诊断

子命令：
  uestc auth login -u <学号> [--password-stdin | -p <密码>] [--remember-password] [--force]
  uestc auth login-wechat [--start | --poll] [--wait <秒>]
  uestc auth mfa list
  uestc auth mfa send --type <id>                    （id 来源：uestc auth mfa list）
  uestc auth mfa verify [--type <id> [--code-stdin] | --wechat] [--trust-device]
  uestc auth whoami [--online]
  uestc auth logout [--forget-device]
  uestc auth forget-local [--profile <name>]  仅清除所选配置的本机登录状态和设备指纹
  uestc auth doctor                                  （免认证探测校内各系统可达性）
`;
    case 'today':
      return `uestc today — 成电今日一屏简报

用法：
  uestc today [--offline]                            （汇总今日/明日课表、考试倒计时、电费、一卡通、收件箱与下班校车）
`;
    case 'ui':
    case 'dashboard':
      return `uestc ui — 本地可视化校园控制台（零依赖，仅监听 127.0.0.1 + 一次性令牌认证）

用法：
  uestc ui [--port 3721] [--no-open]                 （启动本地 Web 控制台并自动打开浏览器）
  uestc ui --webvpn=false                            （固定直连。--webvpn 固定走学校 WebVPN，省略时教务自动选择）
  uestc ui --demo                                    （本地模拟数据，无须校园登录）
  uestc ui --offline                                 （仅查看本地缓存，不请求校园服务）
  uestc ui --reopen-on-stdin                         （从标准输入逐行接收 open 以重新打开控制台，输入关闭时退出）
  uestc ui --export-html campus.html [--offline]     （导出独立离线静态 HTML 简报，无需后台服务）
`;
    case 'eams':
      return `uestc eams — 本科教务系统（eams.uestc.edu.cn，校外建议加 --webvpn）

子命令：
  uestc eams sync [--semester <id>] [--type 1|2|3|4|all] （同步课表与考表，默认全部考试类型）
  uestc eams semesters                               （发现全部学期与 semesterId）
  uestc eams schedule [--semester <id>] [--offline | --refresh] [--ics <file> | --xlsx <file>] [--start-date YYYY-MM-DD]
  uestc eams grades [--semester <id> | --all | --usual]
  uestc eams gpa
  uestc eams exams [--semester <id>] [--type 1|2|3|4|all] [--offline | --refresh] [--ics <file> | --xlsx <file>]
  uestc eams profile
  uestc eams classroom [--date YYYY-MM-DD] [--campus <id>] [--building <id>] [--sections 1-2]
  uestc eams planner <方案.json>                     （离线选课、权重分配与冲突检查）
  uestc eams plan                                    （培养方案与毕业学分完成情况）
  uestc eams courses [--keyword <词>] [--teacher <师>] [--weekday 1-7] （全校开课与蹭课检索）
  uestc eams eval [--semester <id>]                  （学期教学评教状态检测）
  uestc eams textbooks                               （学期教材订购清单与开放状态）
  uestc eams elect-log [--semester <id>]             （本人选课操作日志）
  uestc eams elect-results [--semester <id>]         （核对本人选课日志与实时课表）
  uestc eams restudy [--semester <id>]               （重修申请记录）
  uestc eams payment                                 （学费欠费与资助明细）
`;
    case 'mooc':
      return `uestc mooc — 成电学堂网络教学平台（mooc2.uestc.edu.cn）

子命令：
  uestc mooc semesters                               （查看慕课学期列表）
  uestc mooc courses [--page 1] [--limit 20] [--semester <id>]
  uestc mooc todos                                   （查看待办作业与测验 DDL）
  uestc mooc course <courseId>                       （查看单门课程作业、测验与公告）
`;
    case 'grad':
      return `uestc grad — 研究生培养系统（yjsjy.uestc.edu.cn）

子命令：
  uestc grad profile
  uestc grad schedule [--term <学期>] [--ics <file> | --xlsx <file>] [--start-date YYYY-MM-DD]
  uestc grad grades
  uestc grad exams
`;
    case 'power':
      return `uestc power — 宿舍电费查询与用电趋势（online.uestc.edu.cn）

子命令：
  uestc power query                                  （查询剩余电量/余额并记录本地快照）
  uestc power trend [--room <房间名>] [--days 30]    （离线计算日均消耗与预计可用天数）
  uestc power history [--room <房间名>] [--limit 30]
`;
    case 'net':
      return `uestc net — 电子科大校园网深澜 SRUN 认证（校内网直连）

子命令：
  uestc net types                                    （发现 7 种清水河/沙河接入类型与网关）
  uestc net status [--type <type>] [--server <ip>]
  uestc net login -u <账号> --type <type> [--password-stdin] [--ip <cip>] [--server <ip>] [--dry-run]
  uestc net logout --type <type> [--ip <cip>] [--server <ip>] [--dry-run]
`;
    case 'ecard':
      return `uestc ecard — 校园一卡通（info 优先走融合门户公网直连；bills/loss 走旧门户）

子命令：
  uestc ecard info
  uestc ecard bills [--start-date YYYY-MM-DD] [--end-date YYYY-MM-DD]
  uestc ecard loss [--confirm] [--password-stdin | --card-password <密码>]
`;
    case 'portal':
      return `uestc portal — 融合门户（online.uestc.edu.cn）

子命令：
  uestc portal user                                  （查看统一融合门户个人信息）
  uestc portal notices [--limit 10] [--page 1]       （查看校内通知公告）
  uestc portal inbox [--limit 10] [--page 1]         （聚合邮箱未读、大厅待办与企业微信校园群发）
  uestc portal flows [--limit 10] [--page 1]         （查看办事大厅审批流程进度）
  uestc portal news [--limit 10] [--page 1]          （查看融合门户新闻中心）
  uestc portal news-detail <id>                      （查看融合门户新闻详情）
  uestc portal hot [--limit 10]                      （查看近 7 天校园公众号热文）
  uestc portal apps [关键词] [--limit 20]            （检索融合门户全校服务应用）
  uestc portal resources [--limit 20] [--page 1]     （查看正版软件与校内资源列表）
`;
    case 'notice':
      return `uestc notice — 校内公开公告与学术讲座（免认证直连）

子命令：
  uestc notice jwc                                   （本科教务处学生/教师公告）
  uestc notice extra                                 （学工部 / 学科竞赛 / 大创公告）
  uestc notice grad                                  （研究生院重要公告 / 教学管理 / 招生信息）
  uestc notice lectures                              （成电新闻网信息公告与科研学术讲座）
  uestc notice detail <id>                           （查看 jwc: / xgb: / gr: / news: 公告正文）
`;
    case 'mail':
      return `uestc mail — 学生邮箱只读客户端（IMAP，密码不落盘）

子命令：
  uestc mail list [--user <邮箱>] [--password-stdin] [--limit 10]
  uestc mail read <uid> [--user <邮箱>] [--password-stdin]
`;
    case 'lib':
      return `uestc lib — 电子科大图书馆 OPAC 检索（免认证）、馆藏架位与借阅统计

子命令：
  uestc lib search <关键词> [--limit 20]             （免认证检索 opac.uestc.edu.cn 馆藏书目）
  uestc lib detail <recordId>                        （免认证查询清水河/沙河精确索书号与在架状态）
  uestc lib loans                                    （查看本人当前在借册数）
  uestc lib seats [--webvpn]                         （查看图书馆各校区/楼层/分区实时空位）
  uestc lib rooms [--webvpn]                         （查看图书馆研修室类型目录）
`;
    case 'teacher':
      return `uestc teacher — 成电教师主页检索（faculty.uestc.edu.cn）

子命令：
  uestc teacher search <姓名> [--limit 20]
`;
    case 'calendar':
      return `uestc calendar — 电子科大校历与当前教学周（免认证）

用法：
  uestc calendar [--year 2026-2027] [--sync] [--holidays] [--ics uestc-cal.ics | --xlsx 校历.xlsx]
`;
    case 'bus':
      return `uestc bus — 清水河↔沙河班车实时倒计时与参考时刻（免认证）

用法：
  uestc bus next [--route qsh-sh|sh-qsh|all]         （按北京时间计算下一班发车与剩余分钟数）
  uestc bus [--route qsh-sh|sh-qsh|campus|all]       （查看完整参考时刻说明）
`;
    case 'sso':
      return `uestc sso — 成电子系统 SSO 探测

子命令：
  uestc sso list
  uestc sso check <subsystem>
`;
    case 'webvpn':
      return `uestc webvpn — 校内白名单 URL 转 WebVPN 代理链接（免认证）

子命令：
  uestc webvpn url <校内URL>
`;
    default:
      return renderMainHelp();
  }
}
