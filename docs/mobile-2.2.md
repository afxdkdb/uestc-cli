# 手机端功能与验证

打开「偏好 → 提醒与通知 → 手机提醒与隐私」。首次使用时，各项新增的隐私、密钥保存和后台提醒开关均为关闭。日历写入需要你单独确认。移动端应用无需另装 Node.js 或 Termux。

## 本机保护

- **回到应用时验证设备身份** 使用系统解锁方式。开启和关闭时都要验证。Android 10 及以上可用系统生物识别或设备凭据，较老的兼容版本使用设备凭据。iPhone 使用面容 ID、触控 ID 或设备密码。先设置锁屏密码，再启用本功能。更改或移除系统密码前请先关闭应用锁。
- **屏幕保护** 在 Android 应用窗口启用 [FLAG_SECURE](https://developer.android.com/reference/android/view/WindowManager.LayoutParams#FLAG_SECURE)。在 iPhone 检测到录屏或屏幕共享时遮挡应用。iOS 单次截屏无法拦截。此开关对这台设备上的所有校园账号生效，无法保护其他应用已保存的日历、系统通知或手机桌面。
- **在手机加密保存 DeepSeek 设置** 只对当前校园账号生效。打开后在「校园问答 → 设置」重新填写密钥并保存。关闭时确认删除本机的密文和配置。未开启时仍可使用临时问答。应用使用 [Android Keystore](https://developer.android.com/privacy-and-security/keystore) 或 [iOS Keychain](https://developer.apple.com/documentation/security/ksecattraccessiblewhenunlockedthisdeviceonly) 保护设备封装密钥。密文保存在应用私有目录，独立于偏好、跨设备同步和导出。设备启动后，内置服务在本机进程内接收封装密钥，随即清理进程环境变量。问答服务按原有流程向 DeepSeek 鉴权，接口不会把已保存的 API 密钥返回给网页。
- 清除应用数据、卸载或更换手机后可能需要重新配置密钥。设备保护不能防止已经控制设备或应用进程的人读取运行时数据。

## 课程、考试和提醒

1. 在应用内先确认课表和考表的学期、地点与日期完整。
2. 选择「更新系统日历」。应用按北京时间从今天起更新 30 天内时间完整的课程和考试，一次最多 250 项。仅写入标题、起止时间、地点及去重标记，不包含座位号、教师、学号或私人的待办正文。
3. 允许读写日历后，应用使用专属「成电校园」日历，按当前账号和来源标记更新，清除已替换的安排。Android 创建本地日历。iPhone 优先使用本地来源，不可用时使用默认日历的来源，可能同步到 iCloud 等服务。不希望外部保存时请取消操作。
4. 选择「前台自动更新系统日历」后，首次确认时会写入当前安排。应用在前台、登录有效且数据可用时才继续检查。相同内容不重复写入，未收到数据或原有课程或考试整类缺失时保留原日历。写入失败会暂停，请检查权限后再开启。
5. 「清除此范围」只处理该账号在这 30 天内由此功能写入的安排。手动移动到其他日历或改动来源标记可能导致无法去重。退出账号、开启隐私模式或卸载应用不会替你删除系统日历里的记录。
5. 启用「系统定时提醒」并授予通知权限。点「重新检查」查看通知权限和已安排的数量，点「发送测试通知」检查通知栏。提醒按北京时间和免打扰设置滚动安排未来 7 天内最早 60 个不同提醒时点。
6. 可选「后台补充本地提醒」将已有计划扩至最多 30 天、360 个提醒时点，只保留时间和类型。Android 利用非精确闹钟重排，iOS 向系统提交 [后台刷新请求](https://developer.apple.com/documentation/backgroundtasks/bgapprefreshtask)。关闭提醒或应用识别到账号退出时清理预约和储备。后台任务不会登录学校或自动读取教务数据。

提醒送达和后台补充受系统调度、后台刷新权限、省电限制、强制停止等影响。处理调课或考试变更后请打开应用同步，未开启前台自动更新时请手动更新系统日历。已有的前台教务同步仍需学校授权。

## 桌面和快捷入口

- Android 长按启动图标可打开校园日程、考试安排、自习室查询。支持自定义快捷设置的系统可在控制中心编辑磁贴，添加「校园日程」。华为 HarmonyOS 4.2 需设备仍支持安卓应用，系统可能限制第三方磁贴或后台唤醒。
- iPhone 在「快捷指令」中还可打开课程知识库、待办和学业规划。授权组件详情后，可查询下一节课和考试时间。启用桌面组件详情后，可添加圆形、行内或矩形锁屏组件。主应用和扩展都需要有效签名与同一 App Group，详见 [iPhone 签名说明](../scripts/ios/README.md)。
- iPhone 另可选择「允许课程和考试实时活动」。应用在前台更新快照时，为两小时内最近的一节课或一场考试请求本地 [实时活动](https://developer.apple.com/documentation/activitykit/displaying-live-data-with-live-activities)。锁屏和灵动岛仅显示类型与时间。系统可能拒绝或延迟显示，到点后会标记为过期，下次更新时清理。关闭详情、退出账号或开启隐私模式会请求清理组件详情和实时活动。

## 开发验证

通过 `npm test` 执行 `test/mobileNative.test.ts`、`test/mobileWidgets.test.ts` 和 `test/mobileVaultServer.test.ts`。这些测试使用合成账号、课程和临时目录，不需要真实登录或 DeepSeek 密钥。

**Android 原生测试** 使用单独包名和一次性测试签名，不会打入发行 APK。依 [Android 构建说明](../scripts/android/README.md) 设置 SDK 与 JDK。仅在新建的空白 Android Studio 模拟器上执行，先把 `ANDROID_SERIAL` 指向该测试机。以下命令使用 Git Bash，测试 APK 的目标文件必须不存在且位于仓库外。

```bash
python scripts/android/tests/build-smoke.py ../campus-emulator-test.apk
adb -s "${ANDROID_SERIAL:?请指定空白模拟器}" install -g ../campus-emulator-test.apk
adb -s "$ANDROID_SERIAL" shell am start -W -n io.github.uestccli.campus.smoketest/io.github.uestccli.campus.NativeSmoke
adb -s "$ANDROID_SERIAL" logcat -d -s CampusNativeSmoke:I '*:S'
```

确认日志末尾有 `SUCCESS`，再移除空白测试机和临时测试包。测试涵盖设备密钥、通知、日历增删改、重复更新、账号隔离、快捷入口、提醒储备及屏幕保护。生物识别和真实通知送达需在已设置系统锁的设备上人工核验。

**iOS 原生测试** 在 Mac 执行 `bash scripts/ios/build.sh`。Swift 用例验证时间边界及隐私清除。构建脚本核对扩展和运行权限声明，在一次性 iPhone 模拟器上检查本地消息来源、设备状态查询及无效请求。真机仍需检查授权弹窗、锁屏与灵动岛显示、系统日历以及后台唤醒。
