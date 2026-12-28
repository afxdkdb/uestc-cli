# 成电校园 · HarmonyOS 7 开发版

使用 [HarmonyOS 7 配套的 API 26](https://developer.huawei.com/consumer/cn/doc/doccenter-release-notes/upgrade-adaptation) 构建 Stage 模型应用。支持生成 ARM64 手机包和 x86_64 模拟器包。v2.2.2 支持手机和平板，使用相同的校园界面，允许全屏、分屏和悬浮窗。多窗功能由设备和系统决定。

## 在手机上运行

1. 已有打包好的 DevEco 工程时，解压到不含中文和空格的短路径，例如 `D:\Campus`。在 DevEco Studio 中打开包含 `AppScope` 和 `build-profile.json5` 的工程目录。直接使用仓库源码时先执行下方构建步骤。
2. 在鸿蒙 7 手机打开开发者选项和 USB 调试，连接电脑并在手机上确认授权。在 DevEco Studio 的设备列表选择这台手机。
3. 打开 **File → Project Structure → Project → Signing Configs**，在本机登录华为开发者账号，为调试版本选择 **Automatically generate signature**。若账号无该包名的权限，在生成工程的 `AppScope/app.json5` 中使用自己已登记的包名，之后更新继续沿用同一包名和签名。
4. 选择 `entry` 并点 **Run**。安装完成后可拔掉数据线，点击「成电校园」图标。首次登录按校方页面完成本人验证。

未签名 HAP 无法直接安装到普通真机。自动签名生成的调试包受设备和证书有效期限制。公开分发需使用相应的发布签名。参阅[华为调试和签名说明](https://developer.huawei.com/consumer/cn/doc/app/agc-help-debug-overview-0000001955332054/)。请勿上传签名配置、证书、私钥或账号数据。

## 在模拟器上运行

在 DevEco Studio 的 Device Manager 创建 HarmonyOS 7 手机模拟器，选择配套系统镜像。Windows x86_64 模拟器需要下方的双架构工程或 `--abi x86_64` 工程。仅含 ARM64 的手机工程不能在 x86_64 模拟器上运行。

模拟器开机后，在 SDK 的 `hdc` 所在目录或已配置 PATH 的终端中执行以下命令。将目标地址换成第一条命令列出的模拟器地址，文件路径换成自己的调试包。请先确认选中的是模拟器。

```bash
hdc list targets
hdc -t 127.0.0.1:5555 install -r entry-default-unsigned.hap
hdc -t 127.0.0.1:5555 shell aa start -b io.github.uestccli.campus -a EntryAbility
```

安装后可从桌面图标启动。长按应用图标可从[快捷方式](https://developer.huawei.com/consumer/en/doc/HarmonyOS-Guides/module-configuration-file/)直接进入校园日程、考试安排或自习室查询。系统返回键先收起弹窗或菜单，再回到上一页，首页返回会将应用移入后台。打开账号登录时可直接选择微信扫码，点学号输入框后再使用软键盘。若首次请求 45 秒内未返回，应用会提示超时。刷新核实登录状态后再决定是否重试。这个时限不包含本人操作二次验证的时间。

## 教务连接

在「偏好 → 教务与校历」可选择连接方式。鸿蒙版的「自动选择」优先使用学校 WebVPN，已有的手动选择按账号保留。若提示学校 WebVPN 二次验证，请按提示本人完成，成功后会继续同步。校园账号已登录不代表 WebVPN 验证也已完成。

如果收到 HTTP 202 且未取得完整安排，应用会停止本次读取，保留已有记录。可在「同步设置」核对连接方式，也可稍后重试或手动导入。学校要求验证时请按官方提示操作。

### 从电脑恢复课表和考表

如果电脑已保存同一学期的课表和全部类型考表，可在已构建的仓库根目录用交互式终端执行以下命令。文件请保存在仓库外，导入码只在本机使用。

```bash
node scripts/harmony/export-academic.mjs "$HOME/CampusSchedule.json"
```

1. 将加密文件复制到手机。在 HTTP 202 提示中点「导入电脑备份」，也可在「课表 → 导入课表」的导入内容中选择「电脑备份」。
2. 选择文件，输入终端显示的 32 位导入码，点「预览备份」。核对账号、学期、保存时间及两表条数后再确认。完成后可删除临时文件。
3. 此操作只写入本机两张表。保留电脑上的原保存时间，登录信息和同步设置不随文件迁移。校方之后的变动需要重新同步。账号不符、学期不符或本机已有较新记录时会停止导入。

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

校验时采用与生成工程时相同的架构选项。校验脚本检查包名、版本、启动入口、SDK、权限清单、服务卡片、后台扩展、原生库架构、运行文件和偏好页，输出 SHA-256。它不检查开发者授权或代替设备运行验证。

## 桌面卡片与本机提醒

在「偏好 → 提醒与通知 → 手机提醒与隐私」按需开启以下功能。卡片详情和定时提醒默认关闭，按当前校园账号单独设置。

- **桌面服务卡片**　开启「允许桌面小组件显示详情」后，在系统桌面添加成电校园的「下一项安排」。提供 2×2 和 2×4 版式。点击卡片进入日程。卡片按北京时间显示下一节课或考试的时间、名称、地点及今日未完成任务数。任务名称、座位和余额不进入卡片。隐私模式、退出或切换账号会请求清空卡片，系统延迟刷新时请先从桌面移除卡片。
- **系统通知**　启用「系统定时提醒」时，请按系统提示允许通知。可点「发送测试通知」核对通知栏。未来 7 天最多安排最早 30 条课程、考试及待办提醒，遵守提前量和免打扰时段。提醒只显示类型。测试通知通过后仍需设备和应用具备[华为代理提醒能力](https://developer.huawei.com/consumer/cn/doc/harmonyOS-guides/agent-powered-reminder)。系统拒绝时可改用日历。
- **后台补充**　开启后，仅缓存未来 30 天最多 360 条提醒时间和类型。应用向系统申请每小时检查本地提醒队列，卡片按系统调度从本机缓存刷新。应用不在后台登录教务或访问校方数据。系统可能延后或停止后台任务，设备重启后请重新打开应用。超过 7 天未更新的卡片会提示打开应用。
- **系统日历**　点「更新系统日历」，核对条数并确认后授予日历读写权限。仅写入合并日程中未来 30 天内有起止时间的课程、考试，单次最多 250 项。「清除此范围」按应用、账号及日期筛选，不影响个人日程。系统可能把日历同步至云端。退出账号、关闭卡片或开启隐私模式不会自动删除系统日历中的记录。
- **设备隐私**　应用锁和屏幕保护适用于本设备所有账号。应用锁在启动、回到前台时请求系统身份验证。可另行开启阻止截屏、录屏和共享画面。请先为设备设置锁屏密码并保持可用。

## 验证范围

- 应用使用 ArkUI、ArkWeb 和本机 Node 服务，共用校园首页、课程、考试、成绩、日程、校园问答及六类偏好设置。浏览器只加载本机服务，应用启动不依赖电脑。查询在线数据仍需网络及本人授权。
- 导入和导出通过系统文件选择器，支持复习资料 Markdown 与 Word 文件。本机保管问答密钥依赖系统 Asset Store，设备不支持时关闭持久保存。仅声明联网、发布代理提醒、设备认证、屏幕隐私及日历读写权限。
- 已在 Mate 90 Pro 模拟器（HarmonyOS 7.0.0，API 26，x86_64）验证覆盖安装、桌面冷启动、主题保留、系统返回、校园账号登录、微信扫码入口和课表图片保存。登录结果由使用者在模拟器中手动确认。ARM64 真机登录、教务同步及密钥保管仍需真机验证。尚未接入鸿蒙专用教务网页读取。系统要求额外验证时可使用校方正常流程及手动导入。
- v2.2.2 已在上述模拟器从 2.2.1 覆盖安装，确认能启动并进入首页。卡片显示、提醒清理和日历隔离通过模拟数据测试。卡片添加、通知送达、后台调度、日历写入、系统身份验证与截屏防护仍需在已授权设备上逐项验证。鸿蒙[实况窗](https://developer.huawei.com/consumer/cn/doc/HarmonyOS-Guides/liveview-formal-authority/)需要单独申请业务权限，当前包未提供实况窗。
- 此版本独立于 Android 应用，安装 HAP 不会自动迁移原 APK 的登录和本地记录。请先备份重要数据。
