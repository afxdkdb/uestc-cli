# 成电校园 · iPhone 版

适用于 iOS 17 及以上的 iPhone。社区项目，非学校官方客户端。安装成功后点桌面校徽即可使用，手机内运行控制台和校园服务，无需连接电脑上的服务。手机和电脑的本地记录独立保存。

## 使用 Windows 和 iPhone 安装

[v2.1.3 发布页](https://github.com/itknow666/uestc-cli/releases/tag/v2.1.3) 提供 ARM64 真机包 `Campus-unsigned.ipa` 和 SHA-256 校验文件。**IPA 尚未签名，不能直接在 Safari 点开安装**。要在自己的设备上测试，需用自己的 Apple 账户签名。请勿向项目维护者、聊天窗口或在线代签网站发送密码、验证码或证书。

1. 在 Windows 上按 [AltStore Classic 官方 Windows 说明](https://faq.altstore.io/altstore-classic/how-to-install-altstore-windows) 安装所需的 iTunes 和 AltServer。AltStore Classic 是可选的第三方工具，使用前请自行核实来源并阅读它的账户说明。
2. 用数据线连接 iPhone，按提示信任电脑。运行 AltServer，在系统托盘点「Install AltStore」并选择自己的 iPhone。按工具提示在本机登录 Apple 账户。在手机上按系统要求信任自己的开发者身份并开启开发者模式。
3. 在 iPhone 上从[项目的 GitHub Releases](https://github.com/itknow666/uestc-cli/releases) 下载 iOS 版 IPA 到「文件」。保持 AltServer 在线，打开 AltStore Classic，在「My Apps」点「+」，选择该 IPA，按提示完成签名与安装。
4. 点桌面「成电校园」后选「账号登录」，输入本人的学校统一身份认证账号，在手机上完成校方验证。微信扫码入口仍可用。

使用免费个人账号安装通常需要每 7 天刷新签名。到期前让手机能连接 AltServer，在 [My Apps 中刷新](https://faq.altstore.io/altstore-classic/your-altstore)。平时查看课表不依赖 AltServer。卸载前请导出重要数据。安装和续签受系统版本、账号和设备管理策略限制。

## 功能与数据

- 使用与 Android 相同的控制台页面、主题和服务模块。支持课表、考试、选课规划、成绩、空教室、用电、一卡通、图书、班车、检索、消息与校园通知等。各项数据依赖学校服务与账号权限。
- 直连暂未返回完整数据（HTTP 202）时，可在首页点「用教务网页同步」。学校明确要求验证时，点「偏好 → 验证并开启自动同步」，在应用内完成同一学号的学校验证。验证有效时，前台每 6 小时更新本学期课表和考表，回到前台补同步。失效时需重新验证。可查看同步进度，点「停止同步」取消，在当前学校页面点「重新同步」重试。单步停滞 15 秒或整轮达到 48 秒会停止读取并保留原记录。保留手动读取和文件导入。
- 导出时选择「文件」中的目标位置，支持 Excel、CSV、ICS、PNG、JSON，单次最多 8 MB。外部 HTTPS 链接交给系统打开。
- 仅监听手机本机回环地址。Node 在应用进程内运行，数据写入私有的 Application Support 目录并排除系统备份。校方页面按账号使用独立的 WebKit 存储空间，不向网页提供原生消息接口。切到后台时遮挡应用预览。没有系统常驻后台任务。
- 可在「偏好 → 手机提醒与隐私」开启系统定时提醒并允许通知。按北京时间预约未来 7 天内最早 60 个课程、考试和日程提醒时点，遵循提前量和免打扰设置，通知不含课名和地点。修改安排会更新计划，关闭时取消。建议每天打开应用补充计划。iOS 版暂不提供 Android 桌面小组件。

应用内登录成功后会更换本地会话。发行构建关闭网页检查，使用与 Android 相同的压缩运行文件，不包含源码映射。签名仍需由使用者或发行者单独完成。

## 从源码构建

在带 iOS SDK 和 iPhone 模拟器的 Apple 芯片 Mac 上，安装 Xcode、XcodeGen、Node.js 22 和 Python 3，在仓库根目录执行

```bash
npm ci --ignore-scripts
npm run build
bash scripts/ios/build.sh
```

构建脚本校验 [NodeMobile 24.22.1-0](https://github.com/fogtape/nodejs-mobile/releases/tag/v24.22.1-0) 社区预览运行库和许可证的 SHA-256，使用与 Android 相同的移动端入口及教务脚本。生成的未签名 IPA 位于 `scripts/ios/build/artifacts/`。默认还会在一次性 iPhone 模拟器上测试内置服务、页面和消息接口。模拟器测试不会登录真实账号。

只生成工程可传入 `--project-only`。用 Xcode 打开 `scripts/ios/build/Campus/Campus.xcodeproj`，在 Signing & Capabilities 选择自己的 Team 和唯一的 Bundle Identifier，再选真机运行。详见 [Apple 个人设备测试说明](https://developer.apple.com/help/account/basics/about-your-developer-account)。生成目录会在下次构建时重建。请勿把个人签名材料加入仓库或上传为发布附件。
