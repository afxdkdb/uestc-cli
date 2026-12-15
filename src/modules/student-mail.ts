import type { Duplex } from 'node:stream';
import { AppError } from '../core/errors.js';
import { mailHeader, mailText } from './mail-text.js';

const MAX_MAIL = 4 * 1024 * 1024;
const invalid = () => new AppError('service', '邮箱连接已中断或响应异常，请重新连接');
const isUid = (s: string) => /^[1-9]\d{0,9}$/.test(s) && Number(s) <= 0xffffffff;
type Reply = { line: string; literal?: Buffer };
const uidOf = (r: Reply) => /\bUID (\d+)\b/i.exec(r.line)?.[1];
const seen = (r: Reply) => /\bFLAGS \([^)]*\\Seen\b/i.test(r.line);

// Only a selected INBOX, fixed commands and the UIDs shown in this view are accessible.
export class StudentMailbox {
  private readonly reader: AsyncIterator<Buffer>;
  private rest: Buffer = Buffer.alloc(0);
  private counter = 0;
  private pageIds = new Set<string>();
  private opened = '';
  constructor(private readonly socket: Duplex) {
    socket.on('error', () => socket.destroy());
    this.reader = socket[Symbol.asyncIterator]();
  }
  get closed() {
    return this.socket.destroyed;
  }
  close() {
    this.socket.destroy();
    this.pageIds.clear();
    this.opened = '';
  }
  private async read(size?: number) {
    const chunks: Buffer[] = [];
    let length = 0;
    while (true) {
      if (!this.rest.length) {
        const next = await this.reader.next();
        if (next.done) throw invalid();
        this.rest = next.value;
      }
      const n = size === undefined ? this.rest.indexOf(10) + 1 : Math.min(size - length, this.rest.length);
      const take = n || this.rest.length;
      chunks.push(this.rest.subarray(0, take));
      this.rest = this.rest.subarray(take);
      length += take;
      if (length > MAX_MAIL) throw invalid();
      if (size === undefined ? n > 0 : length === size) return Buffer.concat(chunks, length);
    }
  }
  private async line() {
    return (await this.read()).toString('latin1').replace(/\r?\n$/, '');
  }
  private async command(request: string) {
    if (this.closed) throw invalid();
    const tag = 'C' + ++this.counter;
    this.socket.write(tag + ' ' + request + '\r\n');
    const out: Reply[] = [];
    let bytes = 0;
    while (out.length < 10000) {
      let line = await this.line();
      bytes += line.length;
      if (line.startsWith(tag + ' ')) {
        if (!/^OK\b/i.test(line.slice(tag.length + 1)))
          throw new AppError('service', '邮箱未接受请求，请检查 IMAP 是否开启及客户端专用密码是否有效');
        return out;
      }
      if (!line.startsWith('* ') || /^\* BYE\b/i.test(line) || bytes > MAX_MAIL * 2) throw invalid();
      const m = /\{(\d+)\}$/.exec(line);
      if (!m) {
        out.push({ line });
        continue;
      }
      const size = Number(m[1]);
      if (size > MAX_MAIL || bytes + size > MAX_MAIL * 2) throw invalid();
      bytes += size;
      const literal = size ? await this.read(size) : Buffer.alloc(0);
      // Treat literal content as bytes even if it contains apparent IMAP responses.
      line += ' ' + (await this.line());
      out.push({ line, literal });
    }
    throw invalid();
  }
  async connect(account: string, secret: string) {
    if (
      !/^[a-z0-9_.-]{1,64}@std\.uestc\.edu\.cn$/i.test(account) ||
      !/^[\x20-\x7e]{1,256}$/.test(secret) ||
      !secret.trim()
    )
      throw new AppError('input', '请核对学生邮箱地址和客户端专用密码');
    if (!/^\* OK\b/i.test(await this.line())) throw invalid();
    await this.command('LOGIN "' + account + '" "' + secret.replace(/["\\]/g, '\\$&') + '"');
    await this.command('SELECT INBOX');
  }
  async list(page: number, limit: number) {
    if (!Number.isSafeInteger(page) || page < 1 || ![5, 6, 10, 20].includes(limit))
      throw new AppError('input', '邮件页码或条数无效');
    const result = await this.command('UID SEARCH UNSEEN');
    const found = result.find((r) => /^\* SEARCH\b/i.test(r.line));
    if (!found) throw invalid();
    const ids = found.line
      .split(/\s+/)
      .slice(2)
      .filter(isUid)
      .sort((a, b) => +b - +a);
    page = Math.min(page, Math.ceil(ids.length / limit) || 1);
    const selected = ids.slice((page - 1) * limit, page * limit);
    const rows = selected.length
      ? await this.command(
          'UID FETCH ' + selected.join(',') + ' (UID FLAGS BODY.PEEK[HEADER.FIELDS (FROM SUBJECT DATE)])'
        )
      : [];
    const items = selected.flatMap((uid) => {
      const r = rows.find((row) => uidOf(row) === uid && row.literal);
      if (!r?.literal || seen(r)) return [];
      return [{ uid, ...mailHeader(r.literal) }];
    });
    this.pageIds = new Set(items.map((i) => i.uid));
    this.opened = '';
    return { items, page, total: ids.length };
  }
  async preview(uid: string) {
    if (!this.pageIds.has(uid)) throw new AppError('input', '请刷新未读列表后打开邮件');
    this.opened = '';
    const rows = await this.command('UID FETCH ' + uid + ' (UID RFC822.SIZE BODY.PEEK[]<0.' + MAX_MAIL + '>)');
    const r = rows.find((row) => uidOf(row) === uid && row.literal);
    const size = Number(/\bRFC822\.SIZE (\d+)/i.exec(r?.line ?? '')?.[1]);
    if (!r?.literal || !size || size !== r.literal.length)
      throw new AppError('input', '邮件过大或内容不完整，请在学校邮箱中查看。未同步已读。');
    const text = mailText(r.literal);
    if (!text || text.length > 200000)
      throw new AppError('input', '此邮件无可显示正文或正文过长，请在学校邮箱中查看。未同步已读。');
    this.opened = uid;
    return { text };
  }
  async mark(uid: string) {
    if (!uid || this.opened !== uid || !this.pageIds.has(uid)) throw new AppError('input', '请先打开该邮件');
    await this.command('UID STORE ' + uid + ' +FLAGS.SILENT (\\Seen)');
    const flags = await this.command('UID FETCH ' + uid + ' (UID FLAGS)');
    if (!flags.some((r) => uidOf(r) === uid && seen(r)))
      throw new AppError('input', '未能确认已读状态，请刷新邮箱核对');
    this.opened = '';
    this.pageIds.delete(uid);
    return { marked: true };
  }
}
