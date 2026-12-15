# Changelog

All notable changes to `uestc-cli` are documented in this file.

## [0.2.0] - Unreleased

### Added
- 在线首页按登录账号显示姓名，新增教务处和学工部链接。
- 校园通知支持正文阅读与本地已读记录。群发消息支持查看详情、单条已读和跨页全部已读，后两项会同步至融合门户。
- 本学期考试可按北京时间筛选已考完和未考完场次，导出始终包含全部场次。

### Changed
- 控制台的课表、考表导出弹窗新增 CSV，默认选择 Excel，保留日历导出。
- 调整本地控制台五个视图的布局和配色，新增小屏底部导航、未读消息筛选及深浅色偏好记忆。
- 顶部导航和浏览器标签页随主题切换彩色、白色校徽，离线快照也包含两种版本。
- 总览和校际班车页每分钟按北京时间自动更新下一班车、候车分钟数和后续班次，离线快照保留导出时刻。

### Fixed
- 修复连堂课程色块只占单元格顶部的问题。课程按钮覆盖实际起止节次，重叠课程保留各自的时间范围。

## [0.1.0] - 2026-12-14

### Added
- **核心架构与零依赖 CLI**：基于 Node.js >= 20 标准库实现的 TypeScript ESM 命令行工具，注册 `uestc` 与 `uestc-cli` 双入口，支持全局安装与 `npx uestc-cli` 免安装运行。
- **统一身份认证与会话隔离**：实现 IDAS AES-CBC 密码加密、BFP 设备指纹、终端纯 TS ISO/IEC 18004 二维码微信扫码、MFA reauth 分步流程、`AES-256-GCM` + `scrypt` 加密会话存储（`0700/0600` 原子写入与祖先符号链接校验）以及跨账号切换自动隔离清理。
- **四通道安全 HTTP 与 WebVPN**：实现 `campus` / `wechat` / `power_gateway` / `portal_srun` 主机白名单、手动逐跳重定向、响应体上限、WebVPN AES-128-CFB 透明代理与两跳握手，以及子系统 20 分钟就绪复用和并发单飞去重。
- **成电今日一屏简报 (`uestc today`)**：聚合教学周、今日/明日课表、未结束考试倒计时、宿舍实时电费与 30 日趋势、一卡通、收件箱、在借图书、校内通知、下一班校车及智能告警，支持优雅降级与 `--offline`。
- **本地可视化校园控制台 (`uestc ui`)**：零依赖内置 Web 控制台，提供今日总览、7×12 冲突合并周课表、30 日电费 SVG 趋势图、OPAC 图书馆与教师实时检索、消息与校车时刻 5 个视图，支持深浅色切换及 `--export-html` 脱敏离线快照导出。
- **本科与研究生教务**：支持 `eams sync` 本地加密课表/考表离线缓存、双引擎课表解析与 `.ics` 导出、成绩/GPA/平时成绩、考表与 `.ics` 导出、学籍、空教室，以及研究生系统自适应解析。
- **校园生活与校园网**：融合门户公网直连电费与一卡通、365 天电量趋势预测、OPAC 书目检索与精确馆藏架位 `lib detail`、成电教师主页检索 `teacher search`、融合门户收件箱 `portal inbox`、清水河/沙河班车实时倒计时 `bus next`、校历及深澜 SRUN 7 种校园网接入。
- **多 Agent 技能分发与开源工程化**：提供标准 `skills/uestc-cli/SKILL.md`、多 Agent 自动安装脚本 `scripts/postinstall.mjs`（原生适配 DeepSeek Harness/DSH、Claude Code、Codex、Cursor、Antigravity、OpenClaw，支持 `--dsh` 与自定义 `DSH_HOME`）、跨平台 GitHub Actions CI/Release 流水线、`SECURITY.md` 与 `CONTRIBUTING.md`。
