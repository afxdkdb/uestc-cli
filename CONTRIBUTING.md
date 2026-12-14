# Contributing to UESTC-CLI

欢迎电子科技大学师生与开源社区伙伴一起维护和完善 `uestc-cli`！

## 开发环境

- Node.js >= 20
- 保持**零外部运行时依赖**（`package.json` 中的 `dependencies` 必须保持为空 `{}`）

```bash
npm install
npm run typecheck
npm test
```

## 提交代码前必检清单

1. **严禁提交任何个人敏感信息**：切勿把真实学号、姓名、校园卡号、宿舍房间号、Cookie、令牌或 `~/.config/uestc-cli` 中的文件写入代码、测试样例或文档。
2. **遵守安全与合规边界**：
   - 不引入 `eval` / `new Function` 解析上游数据，不向浏览器 DOM 写入未转义 `innerHTML`。
   - 新增网络请求必须通过 `SafeHttpClient` 并声明正确的安全通道，不得放宽主机白名单或跨通道发送 Cookie。
   - 不添加任何绕过验证码、人机校验、HTTP 202 安全挑战或高频抢课的功能。
3. **验证通过**：提交前运行 `npm run typecheck && npm test` 与 `npm pack --dry-run`，确保全量测试通过且打包文件干净。

## 协助校准校园系统字段

学校教务系统或融合门户升级后，若命令行返回 `schema_changed`，欢迎在 Issue 中附上：

- 触发命令及 `uestc version` 输出
- 脱敏后的 HTML 表头结构或 JSON 键名（请务必删除所有个人学号、姓名、成绩和 Cookie）
