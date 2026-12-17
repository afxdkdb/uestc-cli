# UESTC 2026 现网协议参考（PROTOCOL.md）

本文档记录 `uestc-cli` 实现所依据的电子科技大学（UESTC）现网接口与协议规范，每条接口均核对自 2025–2026 年现网可运行开源参考或实测响应，并标注现网验证状态。

## 1. 统一身份认证（IDAS / CAS）

来源：`kasuha07/uestc-client`（2026-08 现网实测）、`H3CoF6/uestc-login`（2025-12）、本机 2026-12-14 连通性实测。

- 根地址：`https://idas.uestc.edu.cn/authserver`
- 登录页：`GET https://idas.uestc.edu.cn/authserver/login`（带或不带 `?service=...`）
- 注销：`GET https://idas.uestc.edu.cn/authserver/logout`
- 会话活性探测：
  - 方式 A：`GET https://idas.uestc.edu.cn/authserver/login` 跟随跳转后落到 `https://idas.uestc.edu.cn/personalInfo/personCenter/index.html` 即有效。
  - 方式 B：`POST https://idas.uestc.edu.cn/personalInfo/common/getUserConf`（JSON `{"n":"<rand>"}`），未重定向到登录页且返回合法 JSON 即有效。

### 1.1 密码加密（金智教育 CAS AES-CBC）
- 从登录页 `div#pwdLoginDiv input` 提取隐藏字段（含 `execution`、`lt`、`_eventId`、`cllt`、`dllt` 等）及 `id="pwdEncryptSalt"`（兼容 `pwdDefaultEncryptSalt`）。
- 加密字符表：`ABCDEFGHJKMNPQRSTWXYZabcdefhijkmnprstwxyz2345678`
- 算法：生成 64 位随机前缀 `prefix` 与 16 位随机 `iv`，拼接 `prefix + password`，使用 `salt.trim()` 的 UTF-8 字节作为密钥（支持 16/24/32 字节对应 AES-128/192/256-CBC，PKCS7 填充），输出标准 Base64。

### 1.2 可信设备指纹（BFP）
- 生成 32 位大写十六进制随机指纹，请求 `GET https://idas.uestc.edu.cn/authserver/bfp/info?bfp=<32HEX>`，服务端种下 HttpOnly 持久 Cookie `MULTIFACTOR_BROWSER_FINGERPRINT`。
- 退出登录默认保留该设备指纹 Cookie（`--forget-device` 时一并清除），避免下次重复触发 MFA。

### 1.3 登录提交与结果判定
- `POST https://idas.uestc.edu.cn/authserver/login`（`application/x-www-form-urlencoded`），包含页面提取的所有隐藏字段及 `username`、`password`（密文）。
- 判定分支：
  1. 最终 URL 含 `reAuthCheck` 或 `reAuthLoginView`：密码通过但 TGT 被多因子锁定，进入 MFA reauth 流程。
  2. 状态为 2xx/3xx 且最终 URL 不含 `/authserver/login`：登录成功。
  3. 仍停在登录页：提取 `span#showErrorTip` 文本；若包含「图形」「验证码」归类为 `captcha`，否则归类为 `login`。

### 1.4 多因子二次认证（MFA Reauth）
来源：`kasuha07/uestc-client/src/core/reauth.rs`（2026-08-06 现网验证）。

- Referer 固定：`https://idas.uestc.edu.cn/authserver/reAuthCheck/reAuthLoginView.do?isMultifactor=true`
- 页面解析：匹配全部 `var reAuthParams = {...};` 块，选命中目标键（`service`、`reAuthType`、`isMultifactor`、`reAuthUserId`、`pwdEncryptSalt`）最多的块，正则键值提取（禁止 `JSON.parse` 盲解，因值中可能含未转义 HTML）。
- 可用方式 Tab：合并去重 `reauth-tab-item`（`data-type` / `data-name`）与 `reauth-tab-more-item`（`id` / `data-name`），`reauth-tab-active` 为当前默认方式。
  - 方式分类：`2`=密码（用 reauth 页自有 salt 加密）；`3/4/5/11/12/13/15`=动态码（短信/企微/今日校园/邮箱/钉钉/WeLink/微信服务号）；`8/16`=微信扫码。
- 切换方式：`POST /authserver/reAuthCheck/changeReAuthType.do`（头 `X-Requested-With: XMLHttpRequest`），表单 `isMultifactor`、`reAuthType`、`service`；响应 JSON `code == 1` 或 `"1"` 成功。
- 发送动态码：`POST /authserver/dynamicCode/getDynamicCodeByReauth.do`，表单 `userName`、`authCodeTypeName`（映射：3→`reAuthDynamicCodeType`, 4→`reAuthWChatDynamicCodeType`, 5→`reAuthCpdailyDynamicCodeType`, 11→`reAuthEmailDynamicCodeType`, 12→`reAuthDingTalkDynamicCodeType`, 13→`reAuthWeLinkDynamicCodeType`, 15→`reAuthWeChatServiceDynamicCodeType`）；响应 `res` 在 `["success","wechat_success","cpdaily_success","other_success"]` 中即成功。
- 提交校验：`POST /authserver/reAuthCheck/reAuthSubmit.do`（头 `X-Requested-With: XMLHttpRequest`），10 键全量表单：`service`, `reAuthType`, `isMultifactor`, `password`, `dynamicCode`, `uuid`, `answer1`, `answer2`, `otpCode`, `skipTmpReAuth`（`"true"` 表示信任此设备）。响应 `code` 非 `reAuth_failed`/`reAuth_unauthorized` 即通过。
- 换取 ST：`GET /authserver/login[?service=...]`；若停在渲染页则提取隐藏 `execution` 并 POST 近空表单（`username=""`, `password=""`, `captcha=""`, `_eventId=submit`, `cllt=userNameLogin`, `dllt=generalLogin`, `lt=""`, `execution`）。

### 1.5 微信扫码登录与微信扫码 Reauth
来源：`kasuha07/uestc-client/src/core/wechat.rs`。

- 入口：
  - 普通登录：`GET https://idas.uestc.edu.cn/authserver/combinedLogin.do?type=weixin`
  - Reauth 扫码：`GET https://idas.uestc.edu.cn/authserver/combinedLogin.do?type=weixin&reAuth=2&success=<enc(service)>&skipTmpReAuth=<bool>`
- 302 跳转至 `https://open.weixin.qq.com/...`，解析 query 中 `appid`、`redirect_uri`、`state`（敏感，不落日志）。
- 取 UUID：`GET https://open.weixin.qq.com/connect/qrconnect?...&f=xml&stylelite=1&fast_login=1` 解析 `<uuid>`，失败回退去 `f=xml` 的 HTML 正则 `/connect/qrcode/([0-9A-Za-z_-]{8,})`。
- 二维码内容：`https://open.weixin.qq.com/connect/confirm?uuid=<uuid>`（不落日志）。
- 长轮询：`GET https://lp.open.weixin.qq.com/connect/l/qrconnect?uuid=<uuid>&_=<ts>[&last=404]`（单次 30s 超时，总上限 300s），解析 `window.wx_errcode=(\d+)`：408 等待、404 已扫待确认、405 确认成功并提取 `window.wx_code=['"](.+?)['"]`、402 过期。
- 回调完成：`GET <redirect_uri>[?|&]code=<wx_code>&state=<state>`。
- **跨源隔离铁律**：微信域名仅允许在微信扫码/Reauth 链路访问，严禁向 `*.weixin.qq.com` 发送任何 UESTC Cookie。

## 2. 融合门户与宿舍电费（online.uestc.edu.cn）

来源：`kasuha07/uestc-power-monitor/src/api.rs`、`uestc-client/tests/bedroom_query_integration.rs`（2026 现网验证）。

- 门户 SSO 初始化：`GET https://online.uestc.edu.cn/common/actionCasLogin?redirect_url=https://online.uestc.edu.cn/page/`
- 用户信息与门户会话校验：`GET https://online.uestc.edu.cn/site/user_info`（响应 JSON `e === 0` 有效）
- 宿舍电费查询：`GET https://online.uestc.edu.cn/site/bedroom`（头 `Referer: https://online.uestc.edu.cn/page/`、`Accept: application/json, text/plain, */*`）
  - 成功载荷：`{ e: 0, m: "...", d: { retcode, msg, sydl, syje, dffjbh, roomName, roomId, buiId, areaid, fjh } }`
  - 网关直连重试：当门户业务失败且 `d` 为字符串（可能带 `"失败"` 前缀）内含 JSON `{"url":"http://222.197.164.98:7000/zxapi/services/query/findeletric?sign=...&data=..."}` 时：
    - **SSRF 硬校验**：必须精确匹配 `http` + host `222.197.164.98` + port `7000` + path `/zxapi/services/query/findeletric` + 无 userinfo + 无 fragment + 非空 `sign` 与 `data` query。
    - 用独立无 Cookie、禁止重定向客户端跟随一次；日志中必须剥离 `sign`/`data`。
- 本地用电趋势：在配置目录保存 `power_history.json`（按 `roomName` 归集、保留 365 天，按北京时间自然日聚合，自动跳过充值增幅段，估算日均耗电/费用与预计可用天数）。

## 3. 本科教务系统（EAMS: eams.uestc.edu.cn）

来源：`auto.uestc.edu.cn`（2026-11-24 入口）、`Vizards/uestc-api`、`Saafo/uestc-coursetable-parser`、`uestc-login`（需用户真机账号二次确认现网字段）。

- SSO 入口：`https://idas.uestc.edu.cn/authserver/login?service=https://eams.uestc.edu.cn/eams/login.action`（及 `home.action` / `home!submenus.action?menu.id=`）
- 学籍/个人信息：`GET https://eams.uestc.edu.cn/eams/stdDetail.action`
- 学期列表发现：`POST https://eams.uestc.edu.cn/eams/dataQuery.action`
  - 表单：`tagId=semesterBar00000000000Semester`, `dataType=semesterCalendar`, `value=<seed>`, `empty=false`
  - 响应为非标准 JS 对象字面量（键未加引号），**严禁 `eval()`**，使用纯词法安全解析器提取 `semesters`。
- 课表：
  1. `GET https://eams.uestc.edu.cn/eams/courseTableForStd.action` 提取学生 `ids`（匹配 `bg.form.addInput(form,"ids","...")` 或 `ids` 数值）。
  2. `POST https://eams.uestc.edu.cn/eams/courseTableForStd!courseTable.action`（带 Cookie `semester.id=<id>`），表单：`ignoreHead=1`, `setting.kind=std`, `startWeek=1`, `semester.id=<id>`, `ids=<ids>`。
  3. 解析页面中的 `new TaskActivity(...)` 与 `index = day*unitCount + unit` 位图周次字符串（0/1 位串，索引 1 起为第 1 周），同时兼容 HTML 表格 `TD{i}_0` 的 `title` 属性解析。
  4. 作息时间（12 节）：08:30-09:15, 09:20-10:05, 10:20-11:05, 11:10-11:55, 14:30-15:15, 15:20-16:05, 16:20-17:05, 17:10-17:55, 19:30-20:15, 20:20-21:05, 21:10-21:55, 22:00-22:45，支持标准 RFC 5545 `.ics` 导出。
- 成绩与 GPA：
  - 按学期：`GET https://eams.uestc.edu.cn/eams/teach/grade/course/person!search.action?semesterId=<id>&projectType=`
  - 历史全部成绩与总 GPA 汇总：`GET https://eams.uestc.edu.cn/eams/teach/grade/course/person!historyCourseGrade.action?projectType=MAJOR`
  - 平时成绩：`POST https://eams.uestc.edu.cn/eams/teach/grade/usual/usual-grade-std!search.action`（`semester.id=<id>`）
- 考试安排：
  - `GET https://eams.uestc.edu.cn/eams/stdExamTable!examTable.action?examType.id=<1..4>&semester.id=<id>`（1 期末 / 2 期中 / 3 补考 / 4 缓考），支持导出 `.ics`。
- 培养方案完成度、全校开课检索、教学评教与教材清单：
  - 培养方案完成情况：`GET https://eams.uestc.edu.cn/eams/myPlanCompl.action`（解析概览表 `要求学分/实修学分`、美育与审核状态、各课程群缺口与明细）。
  - 全校开课检索：`GET /eams/publicSearch.action` + `POST /eams/publicSearch!search.action`（按 `lesson.semester.id`、`lesson.course.name`、`teacher.name`、`lesson.campus.id`、`fake.time.weekday` 分页检索全校本科开课表）。
  - 学期教学评教检测：`POST https://eams.uestc.edu.cn/eams/evaluate!search.action?language=zh`（`semester.id=<id>`，只读识别是否处于评教窗口及待评课程）。
  - 教材订购清单：`GET https://eams.uestc.edu.cn/eams/stdTextbookOrderLine.action`（只读识别教材选购开放状态与课程教材表）。
  - 选课日志、重修申请与缴费：`POST /eams/stdElectLog!search.action`（脱敏跳过 IP/账号列）、`POST /eams/stdRestudyApplySearch!search.action`、`POST /eams/myPayment!search.action`。
- 自习室查询
  - 默认读取 `GET publicSearch.action` 中与校历匹配的学期，再通过 `POST publicSearch!search.action` 按星期分页查询该学期的本科开课表。逐行配对时间、周次和地点，仅保留当日对应星期有排课记录的普通教学楼教室。同一账号最近一次查询在内存复用 5 分钟。
  - 开课表分页不完整时不生成候选列表。用当前账号的考表缓存核对考试时间与地点，同类考表取最新版本。按实际起止时间判断重叠，相邻时段不冲突。
  - 只读分页查询 `POST classroom/apply/student-activity!search.action`（「我已申请」）。只使用教务处审核通过的借用时间、日期和教室，内存中按账号复用 60 秒。最多读取 5 页，缺页或拒绝访问时保留已核实的排除项，并提示个人借用未完全核实。不会提交借用申请。
  - `src/modules/roomOccupancy.ts` 收录有明确日期、时段和楼区的考试公告。按公布的范围保守排除，结果附学校原文链接。未覆盖全校实时占用。页面手动标记按浏览器和账号保存，仅影响所选日期和节次。
  - 仅显式指定楼栋编号时使用 `POST classroom/apply/free!search.action`，此查询需要相应权限。收到 403 后停止，不自动换线路、重放请求或忽略楼栋限制。

## 4. 研究生培养系统（yjsjy.uestc.edu.cn / GMIS）

来源：`auto.uestc.edu.cn`（2026-11-24 入口链接）、信息中心服务手册。

- SSO 入口：`https://idas.uestc.edu.cn/authserver/login?service=http://yjsjy.uestc.edu.cn/pyxx/jzsso/login`（支持 HTTPS 回退与 WebVPN 代理）
- 典型子路径（需研究生真账号校准确认）：
  - 个人信息与培养计划：`/pyxx/grgl/xsjbxx.aspx` 或 GMIS REST JSON 端
  - 课表查询：`/pyxx/pygl/kbcx_xs.aspx`
  - 成绩查询：`/pyxx/pygl/xscjcx.aspx`
  - 考试安排：`/pyxx/pygl/ksapcx.aspx`
- 设计原则：提供与本科 `eams` 语义一致的 `uestc grad ...` 子命令与通用 HTML 表格/JSON 自适应解析器，若页面结构与已知版本不符时清晰返回 `schema_changed` / `service` 诊断，绝不编造空数据或静默吞错。

## 5. 校园网 Portal 认证（深澜 SRUN）

来源：`fumiama/go-nd-portal`（2025-12 更新）、`duanyll` 2026-12 上网指南。

- 网关与类型映射：
  - `qsh-edu`：`10.253.0.237`，后缀 `@dx-uestc`，`ac_id=1`
  - `qsh-dx`：`10.253.0.237`，后缀 `@dx`，`ac_id=1`
  - `qshd-dx`：`10.253.0.235`，后缀 `@dx`，`ac_id=3`
  - `qshd-cmcc`：`10.253.0.235`，后缀 `@cmcc`，`ac_id=3`
  - `sh-edu`：`192.168.9.8`，后缀 `@uestc`，`ac_id=6`
  - `sh-dx`：`192.168.9.8`，后缀 `@dx`，`ac_id=6`
  - `sh-cmcc`：`192.168.9.8`，后缀 `@cmccgx`，`ac_id=6`
- 流程：
  1. `GET http://<sip>/cgi-bin/get_challenge?callback=uestccli&username=<u+domain>&ip=<cip>&_=<ts>` 取 JSONP 里的 `challenge` 与 `client_ip`。
  2. `hmd5 = HMAC-MD5(key=challenge, data=password).hex()`。
  3. `infoJson = JSON.stringify({ username: u+domain, password, ip: cip, acid, enc_ver: "srun_bx1" })`，做深澜 XXTEA（delta `0x9E3779B9` = `0x86014019|0x183639A0`）+ 自定义 Base64 表 `LVoJPiCN2R8G90yg+hmFHuacZ1OWMnrsSTXkYpUq/3dlbfKwv6xztjI7DeBE45QA`。
  4. `chksum = SHA1(challenge + u+domain + challenge + hmd5 + challenge + acid + challenge + cip + challenge + "200" + challenge + "1" + challenge + "{SRBX1}" + info)`。
  5. `GET http://<sip>/cgi-bin/srun_portal?callback=uestccli&action=login&...`（支持状态查询 `rad_user_info` 与注销 `action=logout`；登录/注销均为写操作，支持 `--dry-run`）。

## 6. WebVPN（校外访问透明代理）

来源：`uestc-login`、本机 2026-12-14 实测 + Node AES-128-CFB 逐字节验算。

- 入口：`https://webvpn.uestc.edu.cn/login?cas_login=true`
- WrdVPN URL 编码：AES-128-CFB，key=`"wrdvpnisthebest!"`，iv=`"wrdvpnisthebest!"`；编码 host 为 `ivHex + aes128CfbHex(host)`；映射为 `https://webvpn.uestc.edu.cn/<proto>[-<port>]/<encodedHost><path><query>`。
- 严格白名单：仅允许对 `*.uestc.edu.cn`、`*.uestc.cn` 及固定电费网关 `222.197.164.98:7000` 生成 WebVPN URL。

## 7. 融合大厅、一卡通、图书馆、MOOC、成电 Seek、智慧学工

- **融合门户（`online.uestc.edu.cn`）**：`GET /site/user_info`、`GET /site/bedroom`、动态校历 `GET /site/schedule/get_schedule_term?year=<YYYY-YYYY>`、节假日/校历标注 `GET /site/schedule/get_schedule_calendar`、校内资源 `GET /site/Resource/getList`、办事大厅流程进度 `GET /site/get_officeflow_inst?page=<p>&size=<n>`、新闻中心 `GET /site/NewsCenter/getNewsList` 与 `getNewsDetail`、校园七日热文 `GET /site/media-7days-rewen-list`、全校服务应用目录 `GET /site/app_all_lists`。
- **一卡通（`ecard.uestc.edu.cn`）**：SSO `https://idas.uestc.edu.cn/authserver/login?service=https://ecard.uestc.edu.cn/caslogin.jsp`（校外自动走 WebVPN），余额与流水查询；挂失等高危操作默认仅提供 `--dry-run` + 强制 `--confirm`。
- **图书馆（`lib.uestc.edu.cn` / `reservelib.uestc.edu.cn`）**：免认证馆藏检索与开馆信息，融合门户借阅统计，以及 `reservelib.uestc.edu.cn` 3 跳 IDAS CAS 认证后的只读 `/ic-web/seatMenu`（各校区/楼层/分区实时空位）与 `/ic-web/roomMenu`（研修室类型目录，校外走 WebVPN）。
- **成电学堂 MOOC（`mooc2.uestc.edu.cn`）**：SSO 链 `mooc2.uestc.edu.cn` → `mooc.uestc.edu.cn/home/index/gologin.html` → OIDC `mooc2.uestc.edu.cn:8643/auth/realms/uestc/...`；引导 `GET /user/index` 后可只读请求 `/api/my-semesters`、`/api/my-courses`、`/api/todos?no-intercept=true` 及 `/api/courses/<id>/{homework-activities,exams,bulletins}`。
- **成电 Seek（`chat.uestc.edu.cn`）** 与 **智慧学工（`jzsz.uestc.edu.cn`）**：对应 IDAS `service=` 回调建链，支持 SSO 会话探测。
- **校外免认证公告与资讯（隔离无 Cookie 客户端只读抓取）**：
  - 本科教务处 `www.jwc.uestc.edu.cn`（学生/教师事务公告、学科竞赛、大创）、学工部 `xgb.uestc.edu.cn`
  - 研究生院官网 `gr.uestc.edu.cn`（`/tongzhi/133` 重要公告、`/tongzhi/119` 教学管理、`/tongzhi/130` 招生信息及详情页）
  - 成电新闻网 `news.uestc.edu.cn`（`/xxgg/gg.htm` 信息公告、`/kyxs.htm` 科研学术讲座及 `#vsb_content` 详情页）
- **校历与班车（`uestc.edu.cn` / `jwc.uestc.edu.cn` / 内置可更新数据源）**：支持免认证查询当前教学周与清水河/沙河班车时刻表，或通过融合门户 `calendar --sync` 同步最新学年起止日。
