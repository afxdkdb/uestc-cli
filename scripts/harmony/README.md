# 成电校园 · HarmonyOS 7 开发版

使用 [HarmonyOS 7 配套的 API 26](https://developer.huawei.com/consumer/cn/doc/doccenter-release-notes/upgrade-adaptation) 构建 Stage 模型应用。支持生成 ARM64 手机包和 x86_64 模拟器包。此目录为主分支适配，已发布的 v2.2.1 下载页仍保留原有平台。

## 在手机上运行

1. 已有打包好的 DevEco 工程时，解压到不含中文和空格的短路径，例如 `D:\Campus`。在 DevEco Studio 中打开包含 `AppScope` 和 `build-profile.json5` 的工程目录。直接使用仓库源码时先执行下方构建步骤。
2. 在鸿蒙 7 手机打开开发者选项和 USB 调试，连接电脑并在手机上确认授权。在 DevEco Studio 的设备列表选择这台手机。
3. 打开 **File → Project Structure → Project → Signing Configs**，在本机登录华为开发者账号，为调试版本选择 **Automatically generate signature**。若账号无该包名的权限，在生成工程的 `AppScope/app.json5` 中使用自己已登记的包名，之后更新继续沿用同一包名和签名。
4. 选择 `entry` 并点 **Run**。安装完成后可拔掉数据线，点击「成电校园」图标。首次登录按校方页面完成本人验证。

未签名 HAP 无法直接安装到普通真机。自动签名生成的调试包受设备和证书有效期限制。公开分发需使用相应的发布签名。参阅[华为调试和签名说明](https://developer.huawei.com/consumer/cn/doc/app/agc-help-debug-overview-0000001955332054/)。请勿上传签名配置、证书、私钥或账号数据。

## 在模拟器上运行

在 DevEco Studio 的 Device Manager 创建 HarmonyOS 7 手机模拟器，选择配套系统镜像。Windows x86_64 模拟器需要下方的双架构工程或 `--abi x86_64` 工程。仅含 ARM64 的手机工程不能在 x86_64 模拟器上运行。

## 从仓库生成工程

需要 DevEco Studio 和 HarmonyOS SDK 26.0.0（含 Native 工具）、Node.js 20+、Python 3.11+。在仓库根目录执行以下命令。输出目录必须是新目录，避免覆盖已有签名配置。

```bash
npm ci
npm run build
python scripts/harmony/prepare.py --output D:/Campus --abi arm64-v8a
```

不传 `--abi` 同时生成两种架构。脚本用项目的 `build-mobile.mjs` 打包界面和本地服务，按 SHA-256 核对 [libnode v24.20.0 的 OpenHarmony 构建](https://github.com/lakutata/libnode/releases/tag/v24.20.0)。可传 `--cache` 指定存有相应原始压缩包的目录。生成工程已包含运行库和资源，可离线保留。只对生成目录设置签名，不要修改源码模板中的签名项。

使用 IDE 的 **Build Hap(s)**，或在已配置 DevEco 命令行工具的 Git Bash 中执行以下命令。示例假定工程位于 `D:/Campus`。

```bash
(
  cd D:/Campus
  ohpm install
  hvigorw --mode module -p product=default -p module=entry@default -p buildMode=release assembleHap --no-daemon
)
python scripts/harmony/verify.py D:/Campus/entry/build/default/outputs/default/entry-default-unsigned.hap --abi arm64-v8a
```

校验时采用与生成工程时相同的架构选项。校验脚本检查包名、版本、启动入口、SDK、权限、原生库架构、运行文件和偏好页，输出 SHA-256。它不检查开发者授权或代替设备运行验证。

## 验证范围

- 应用使用 ArkUI、ArkWeb 和本机 Node 服务，共用校园首页、课程、考试、成绩、日程、校园问答及六类偏好设置。浏览器只加载本机服务，应用启动不依赖电脑。查询在线数据仍需网络及本人授权。
- 导入和导出通过系统文件选择器。本机保管问答密钥依赖系统 Asset Store，设备不支持时关闭持久保存。应用仅声明联网权限。
- 已构建 HAP 并在隔离的桌面环境验证包内运行服务、登录入口、偏好切换与布局。鸿蒙真机登录、教务同步、系统文件选择和密钥保管待设备验证。尚未接入鸿蒙桌面卡片、系统通知、后台刷新和专用教务网页读取。系统要求额外验证时可使用校方正常流程及手动导入。
- 此版本独立于 Android 应用，安装 HAP 不会自动迁移原 APK 的登录和本地记录。请先备份重要数据。
