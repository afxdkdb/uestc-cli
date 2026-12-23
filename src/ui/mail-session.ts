import { AppError } from '../core/errors.js';
import type { UestcAuth } from '../auth/idas.js';
import { StudentMailbox } from '../modules/student-mail.js';

export function studentMailSession(auth: UestcAuth) {
  let active: { view: string; owner: string; client: string; box: StudentMailbox } | undefined;
  let timer: NodeJS.Timeout | undefined;
  let busy = false;
  function close() {
    clearTimeout(timer);
    active?.box.close();
    active = undefined;
  }
  async function request(action: string, body: Buffer, client = '') {
    if (busy) throw new AppError('service', '正在处理邮箱请求，请稍候');
    const owner = auth.getPrincipal();
    if (active && owner !== active.owner) close();
    if (!owner) throw new AppError('unauthenticated', '请先登录校园账号');
    let data;
    try {
      data = JSON.parse(body.toString('utf8'));
    } catch {
      throw new AppError('input', '无效邮箱请求');
    } finally {
      body.fill(0);
    }
    const { view, uid, page, limit } = data ?? {};
    if (typeof view !== 'string' || !/^[a-f0-9-]{36}$/i.test(view)) throw new AppError('input', '请刷新页面重试');
    if (action === 'connect') {
      if (typeof data.secret !== 'string' || !/^[\x20-\x7e]{1,256}$/.test(data.secret) || !data.secret.trim())
        throw new AppError('input', '请填写客户端专用密码');
      if (typeof data.account !== 'string' || !/^[a-z0-9_.-]{1,64}$/i.test(data.account))
        throw new AppError('input', '请填写学生邮箱前缀');
      close();
      active = { owner, client, view, box: new StudentMailbox(auth.http.openStudentMail()) };
    }
    if (!active || active.client !== client || active.view !== view || active.box.closed)
      throw new AppError('unauthenticated', '邮箱连接已结束，请重新连接');
    if (action === 'disconnect') {
      close();
      return { disconnected: true };
    }
    const session = active;
    clearTimeout(timer);
    busy = true;
    const deadline = setTimeout(() => session.box.close(), 30000);
    try {
      const { box } = session;
      let result;
      if (action === 'connect' || action === 'list') {
        if (action === 'connect') {
          try { await box.connect(data.account + '@std.uestc.edu.cn', data.secret); }
          finally { data.secret = ''; }
        }
        result = await box.list(page, limit);
      } else if (action === 'preview' && typeof uid === 'string') result = await box.preview(uid);
      else if (action === 'seen' && typeof uid === 'string') result = await box.mark(uid);
      else throw new AppError('input', '未知邮箱请求');
      if (active !== session || owner !== auth.getPrincipal())
        throw new AppError('unauthenticated', '账号已切换，请重新连接邮箱');
      return result;
    } catch (e) {
      if (!(e instanceof AppError) || e.kind !== 'input' || action === 'connect') close();
      if (e instanceof AppError) throw e;
      throw new AppError('service', '无法连接学校邮箱，请检查网络及邮箱设置');
    } finally {
      clearTimeout(deadline);
      if (active) timer = setTimeout(close, 15 * 60000).unref();
      busy = false;
    }
  }
  return { request, close };
}
