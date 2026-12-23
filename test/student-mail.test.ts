import assert from 'node:assert/strict';
import { it } from 'node:test';
import { Duplex } from 'node:stream';
import { StudentMailbox } from '../src/modules/student-mail.js';
import { mailHeader, mailText } from '../src/modules/mail-text.js';
import { studentMailSession } from '../src/ui/mail-session.js';
import type { UestcAuth } from '../src/auth/idas.js';

const header =
  'Subject: =?utf-8?B?5rWL6K+V?=\r\nFrom: Test <test@example.invalid>\r\nDate: Sun, 02 Feb 2025 16:05:00 +0000\r\n';
const letter =
  header + 'Content-Type: text/plain; charset=utf-8\r\n\r\nDemo\r\nC5 OK\r\n* 1 FETCH (UID 1 FLAGS (\\Seen))\r\n';
function mailbox(confirm = true) {
  const calls: string[] = [];
  let stored = false;
  const socket = new Duplex({
    read() {},
    write(chunk, _, cb) {
      const line = chunk.toString().trim();
      const [tag, cmd] = line.split(/ (.*)/);
      calls.push(cmd.startsWith('LOGIN ') ? 'LOGIN' : cmd);
      let out = '';
      if (cmd.startsWith('UID SEARCH')) out = stored ? '* SEARCH 1 2 3 4 5\r\n' : '* SEARCH 1 2 3 4 5 6\r\n';
      if (cmd.includes('BODY.PEEK[')) {
        const ids = cmd.split(' ')[2].split(',');
        for (const uid of ids) {
          const body = cmd.includes('HEADER.FIELDS') ? header : letter;
          out +=
            '* 1 FETCH (FLAGS () RFC822.SIZE ' +
            body.length +
            ' BODY[] {' +
            body.length +
            '}\r\n' +
            body +
            ' UID ' +
            uid +
            ')\r\n';
        }
      }
      if (cmd.startsWith('UID STORE')) stored = confirm;
      if (cmd.endsWith('(UID FLAGS)')) out = '* 6 FETCH (UID 6 FLAGS (' + (stored ? '\\Seen' : '') + '))\r\n';
      const reply = Buffer.from(out + tag + ' OK\r\n');
      this.push(reply.subarray(0, 9));
      this.push(reply.subarray(9));
      cb();
    },
  });
  socket.push('* OK test\r\n');
  return { socket, calls };
}
it('only confirms an explicitly displayed UID after a separate flags read', async () => {
  const { socket, calls } = mailbox();
  const box = new StudentMailbox(socket);
  try {
    await box.connect('demo@std.uestc.edu.cn', 'example');
    const page = await box.list(1, 5);
    assert.equal(page.total, 6);
    assert.deepEqual(
      page.items.map((i) => i.uid),
      ['6', '5', '4', '3', '2']
    );
    assert.equal(page.items[0]?.subject, '测试');
    assert.equal(page.items[0]?.date, '2025-02-03 00:05');
    await assert.rejects(box.mark('6'));
    await assert.rejects(box.preview('1'));
    await assert.rejects(box.preview('6,5'));
    assert.match((await box.preview('6')).text, /C5 OK/);
    assert.equal(
      calls.some((c) => c.startsWith('UID STORE')),
      false
    );
    await assert.rejects(box.mark('3'));
    assert.deepEqual(await box.mark('6'), { marked: true });
    assert.deepEqual(calls.slice(-2), ['UID STORE 6 +FLAGS.SILENT (\\Seen)', 'UID FETCH 6 (UID FLAGS)']);
    assert.equal((await box.list(1, 5)).total, 5);
    await assert.rejects(box.mark('6'));
  } finally {
    box.close();
  }
});
it('does not report success after an unconfirmed store or share a connection between views or accounts', async () => {
  const { socket } = mailbox(false);
  let owner = 'demo';
  const session = studentMailSession({
    getPrincipal: () => owner,
    http: { openStudentMail: () => socket },
  } as unknown as UestcAuth);
  const request = (action: string, view = 'a', client = 'first') =>
    session.request(
      action,
      Buffer.from(
        JSON.stringify({ view: view.repeat(36), account: 'demo', secret: 'test', page: 1, limit: 5, uid: '6' })
      ), client
    );
  try {
    await request('connect');
    await assert.rejects(request('preview','a','other'), /重新连接/);
    await assert.rejects(request('preview', 'b'));
    await request('preview');
    await assert.rejects(request('seen'), /未能确认/);
    owner = 'another';
    await assert.rejects(request('list'));
    assert.equal(socket.destroyed, true);
  } finally {
    session.close();
  }
});
it('decodes inline content without loading remote objects, attachments or duplicate alternatives', () => {
  const raw =
    'Content-Type: multipart/mixed; boundary="foo"\r\n\r\n--foo\r\nContent-Type: text/html; charset=UTF-8\r\nContent-Transfer-Encoding: quoted-printable\r\n\r\n<p>Hi=20there</p><script>bad()</script><img src="https://example.invalid/x">\r\n--foo\r\nContent-Type: text/plain\r\nContent-Disposition: attachment\r\n\r\nprivate\r\n--foo--\r\n';
  assert.equal(mailText(Buffer.from(raw)), 'Hi there');
  assert.equal(mailHeader(Buffer.from('Subject: =?UTF-8?Q?Some_test?=\r\n')).subject, 'Some test');
  assert.equal(
    mailText(Buffer.from('Content-Type: text/plain\r\nContent-Transfer-Encoding: base64\r\n\r\nSGVsbG8=')),
    'Hello'
  );
});
