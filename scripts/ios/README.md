# 成电校园 · iPhone 版

适用于 iOS 17 及以上的 iPhone。社区项目，非学校官方客户端。安装成功后点桌面校徽即可使用，手机内运行控制台和校园服务，无需连接电脑上的服务。手机和电脑的本地记录独立保存。

## 使用 Windows 和 iPhone 安装

[v2.2.4 发布页](https://github.com/itknow666/uestc-cli/releases/tag/v2.2.4) 提供 ARM64 真机包 `Campus-unsigned.ipa` 和 SHA-256 校验文件。**IPA 尚未签名，不能直接在 Safari 点开安装**。要在自己的设备上测试，需用自己的 Apple 账户签名。请勿向项目维护者、聊天窗口或在线代签网站发送密码、验证码或证书。

1. 在 Windows 上按 [AltStore Classic 官方 Windows 说明](https://faq.altstore.io/altstore-classic/how-to-install-altstore-windows) 安装所需的 iTunes 和 AltServer。AltStore Classic 是可选的第三方工具，使用前请自行核实来源并阅读它的账户说明。
2. 用数据线连接 iPhone，按提示信任电脑。运行 AltServer，在系统托盘点「Install AltStore」并选择自己的 iPhone。按工具提示在本机登录 Apple 账户。在手机上按系统要求信任自己的开发者身份并开启开发者模式。
3. 在 iPhone 上从[项目的 GitHub Releases](https://github.com/itknow666/uestc-cli/releases) 下载 iOS 版 IPA 到「文件」。保持 AltServer 在线，打开 AltStore Classic，在「My Apps」点「+」，选择该 IPA，按提示完成签名与安装。
4. 点桌面「成电校园」后选「账号登录」，输入本人的学校统一身份认证账号，在手机上完成校方验证。微信扫码入口仍可用。

使用免费个人账号安装通常需要每 7 天刷新签名。到期前让手机能连接 AltServer，在 [My Apps 中刷新](https://faq.altstore.io/altstore-classic/your-altstore)。平时查看课表不依赖 AltServer。卸载前请导出重要数据。安装和续签受系统版本、账号和设备管理策略限制。

## 功能与数据

- 使用与 Android 相同的控制台页面、主题和服务模块。支持课表、考试、选课规划、成绩、空教室、用电、一卡通、图书、班车、检索、消息与校园通知等。各项数据依赖学校服务与账号权限。
- 直连暂未返回完整数据（HTTP 202）时，可在首页点「用教务网页同步」。学校明确要求验证时，点「偏好 → 教务与校历 → 验证并开启自动同步」，在应用内完成同一学号的学校验证。验证有效时，前台每 6 小时更新本学期课表和考表，回到前台补同步。失效时需重新验证。可查看同步进度，点「停止同步」取消，在当前学校页面点「重新同步」重试。单步停滞 15 秒或整轮达到 48 秒会停止读取并保留原记录。保留手动读取和文件导入。
- 导出时选择「文件」中的目标位置，支持 Excel、CSV、ICS、PNG、JSON，单次最多 8 MB。外部 HTTPS 链接交给系统打开。
- 仅监听手机本机回环地址。Node 在应用进程内运行，数据写入私有的 Application Support 目录并排除系统备份。校方页面按账号使用独立的 WebKit 存储空间，不向网页提供原生消息接口。切到后台时遮挡应用预览。没有系统常驻后台任务。
- 可在「偏好 → 提醒与通知 → 手机提醒与隐私」开启系统定时提醒并允许通知。按北京时间预约未来 7 天内最早 60 个课程、考试和日程提醒时点，遵循提前量和免打扰设置，通知不含课名和地点。修改安排会更新计划，关闭时取消。建议每天打开应用补充计划。

应用内登录成功后会更换本地会话。发行构建关闭网页检查，使用与 Android 相同的压缩运行文件，不包含源码映射。签名仍需由使用者或发行者单独完成。

## iPhone 桌面小组件

1. 签名安装时保留 `CampusWidget.appex` 扩展，主应用和扩展都需要同一开发团队授权的 [App Group](https://developer.apple.com/documentation/xcode/configuring-app-groups)。如果签名工具移除了扩展或没有配置共享容器，组件无法读取数据。没有可用的共享容器时，应用会提示检查签名，课程和考试的系统定时提醒仍可单独启用。
2. 打开成电校园，登录并同步后，在「偏好 → 提醒与通知 → 手机提醒与隐私」勾选「允许桌面小组件显示详情」。默认为关闭。
3. 长按 iPhone 主屏幕空白处，进入添加小组件界面并搜索「成电校园」。小号显示下一节课、地点和倒计时，中号显示今日课次、待办数和最近考试，大号另有今日课表、余电和校园卡余额。

共享容器只保存显示所需的本地快照，包含课程、考试和未完成待办的时间，课名与地点，课表和考表的更新时间，以及余电和余额。它不包含账号、密码、密钥、座位号或待办正文。组件依照北京时间展示最近同步的安排，不在后台登录学校。超过七天未更新的快照不再展示。

关闭详情、切换账号、应用识别到退出登录或开启隐私模式后，应用会删除共享快照并请求 [WidgetKit 更新时间线](https://developer.apple.com/documentation/widgetkit/timeline)。主屏幕可能短暂保留系统缓存，分享屏幕前请确认详情已隐藏。

## 考试组件与快捷指令

- 在小组件列表中选择「近期考试」。小号显示最近一场，中号最多两场，大号最多五场。锁屏矩形版只显示类型与开始时间。轻触打开本机复习计划。桌面日程组件打开校园日程。日程锁屏卡片根据下一项类型跳转，考试进入复习计划，课程进入日程。锁屏时间采用北京时间，跨日显示月日，矩形卡片在一天内显示倒计时。
- 开启实时活动后，锁屏和灵动岛展开区域会显示开始前两小时的进度和北京时间。轻触分别进入考试或日程页面。快照只在应用收到更新时刷新，改期后请重新打开应用核对。
- 在「快捷指令」中搜索成电校园，可进入日程、考试、自习室、课程知识库、待办和学业规划。「查询下一节课和考试时间」只从已允许的本机小组件快照读取北京时间，按系统[身份验证策略](https://developer.apple.com/documentation/appintents/appintent/authenticationpolicy)执行，不返回课名、地点或余额。开启应用锁时请在应用内查看。

「查询今日校园简报」沿用查询时间的授权和应用锁规则。只汇总北京时间当天尚未开始的课程、考试和待办数量，报告下一项开始时间。过期或隐藏时不返回快照内容。

## 锁屏与设备功能

锁屏小组件、实时活动和 App Shortcuts 使用与主屏幕相同的应用版本。更换 Bundle ID 时请保持 App Group 一致，并在 Xcode 中保留 Background Modes 的 Background fetch。应用锁可选用面容 ID、触控 ID 或设备密码。更新系统日历时会请求完整访问，以读取并更新先前由应用创建的安排。操作与数据范围见[手机端功能与验证](../../docs/mobile-2.2.md)。

## 从源码构建

在带 iOS SDK 和 iPhone 模拟器的 Apple 芯片 Mac 上，安装 Xcode、XcodeGen、Node.js 22 和 Python 3，在仓库根目录执行

```bash
npm ci --ignore-scripts
npm run build
bash scripts/ios/build.sh
```

构建脚本校验 [NodeMobile 24.22.1-0](https://github.com/fogtape/nodejs-mobile/releases/tag/v24.22.1-0) 社区预览运行库和许可证的 SHA-256，使用与 Android 相同的移动端入口及教务脚本。生成的未签名 IPA 位于 `scripts/ios/build/artifacts/`。默认还会在一次性 iPhone 模拟器上测试内置服务、页面和消息接口。模拟器测试不会登录真实账号。

## 签名与验证

传入 `--project-only` 只生成工程。用 Xcode 打开 `scripts/ios/build/Campus/Campus.xcodeproj`，按照 [Apple 设备测试说明](https://developer.apple.com/help/account/basics/about-your-developer-account) 配置签名。

- 在工程的 Build Settings 中设置唯一的 `CAMPUS_BUNDLE_ID`。主应用使用该 ID，扩展使用该 ID 加 `.widget`。
- 将 `CAMPUS_APP_GROUP` 设置为团队已注册的组名，默认值是 `group.$(CAMPUS_BUNDLE_ID)`。在 Campus 和 CampusWidget 的 Signing & Capabilities 中选择同一 Team，并确保两个 App ID 均启用同一组权限。两个目标共用 `Campus.entitlements`。仅修改其中一个 Bundle Identifier 或只重签主应用无法完成配置。
- 选择真机运行。若通过 Windows 重新签名 IPA，请确保工具能同时处理主应用、扩展及对应 App Group。未签名包本身没有 Apple 授权。请勿将签名材料放进仓库或公开发布。

默认构建会运行 Swift 快照与隐私测试，检查打包后的 IPA 及模拟器应用中确实存在 ARM64 扩展，核对版本和组名，再通过独立模拟器验证容器写入、读取和清除。签名后还应在自己的 iPhone 上添加三种尺寸，验证更新、开关和隐私遮挡。生成目录会在下次构建时重建。
