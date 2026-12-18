# 成电校园 Android 预览版

社区应用，非学校官方发布。支持安装 Android APK 的设备可试用，最低 API 26，建议使用更新的系统 WebView。安装包包含 arm64-v8a、armeabi-v7a 和 x86_64。首版在 Android 14 x86_64 模拟器验证，华为 HarmonyOS 4.2 真机兼容性仍待确认。仅支持原生鸿蒙应用的设备无法直接安装。

## 安装与使用

1. 从[项目发布页](https://github.com/itknow666/uestc-cli/releases)选择 Android 预览版。核对 APK 和同名 `.sha256` 文件。首版签名证书的 SHA-256 指纹为 `4b204919d76aa8398b7d522c1545e6ffd068328d915137a5d17efc02d4194ae8`。
2. 在手机上打开 APK，按系统提示安装。点击「成电校园」图标即可启动。若系统拒绝安装，请先核对安装来源、系统兼容性和签名。
3. 点击「账号登录」，输入本人的学号或工号和统一身份认证密码，按学校要求完成二次验证。也可以改用微信扫码。未登录时可浏览公开信息。
4. 登录后点「同步课表」。在「偏好」里可选择教务连接方式。学校的权限和验证要求仍然适用。应用被系统终止时同步暂停，重新打开即可启动。暂不提供系统后台通知或桌面小组件。
5. 导入和导出使用系统文件选择器，单次导出上限 8 MB。手机和电脑各自保存数据，卸载或清除数据前请先导出重要的草稿和偏好。

## 运行方式与隐私

应用只声明网络权限。内置的 [nodejs-mobile 24.22.1-0](https://github.com/fogtape/nodejs-mobile/releases/tag/v24.22.1-0) 来自社区维护的预发布构建，构建脚本校验下载摘要，并将许可文本一并装入 APK。进程启动时，应用从 APK 提取 JS 到应用私有目录，启动只监听本机回环地址的服务。程序用一次性启动链接建立会话，WebView 只加载当前本机来源，外部 HTTPS 链接交给系统浏览器。账号密码登录表单仅对 APK 开启，复用项目现有认证流程，不启用记住密码。

登录会话和教务缓存保存在应用私有目录。安装包不包含开发者账号、会话、草稿或签名私钥。请妥善保管导出的文件。

## 从源码构建

需要 Python 3.10+、Node.js 20+、npm、JDK 17+、Android SDK Platform 35、Build Tools 35.0.1 和 NDK r28c。使用 JDK 24 和 Windows x64 验证。先设置 `JAVA_HOME`、`ANDROID_HOME`。如 SDK 不在默认位置，可以设置 `ANDROID_JAR`、`ANDROID_BUILD_TOOLS` 和 `ANDROID_NDK_HOME`。

请在仓库外准备自己的 PKCS12 签名文件，别名为 `campus`。将 `CAMPUS_KEYSTORE` 指向密钥库文件，`CAMPUS_PASS_FILE` 指向只有当前用户可读的口令文件。不要提交密钥或口令。自行签名的安装包无法覆盖项目签名版。

在干净的项目根目录执行以下命令。

```bash
npm ci --ignore-scripts
npm run build
python scripts/android/build.py
```

脚本直接调用 Android SDK 工具。可用 `--abi arm64-v8a` 单独构建 ARM64 版本。输出位于 `scripts/android/build/`，可用 `ANDROID_BUILD_DIR` 指向独立目录。使用 `NODE_MOBILE_SDK` 指定已下载的 Node 移动版 ZIP 文件，脚本仍会核对 SHA-256。

发布前运行 `npm run typecheck` 和 `npm test`。用 `apksigner verify --verbose --print-certs` 检查签名。在测试设备上安装并验证首页、登录与取消、导出文件、后台恢复、关闭进程后重开及同签名覆盖安装。
