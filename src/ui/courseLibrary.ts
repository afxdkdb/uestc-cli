import { createHash, randomUUID } from 'node:crypto';
import type { ConfigStore } from '../core/config.js';
import { AppError } from '../core/errors.js';
import type { Passage, StudyMark } from '../modules/learning.js';

type Material = { id: string; name: string; passages: Passage[] };
type Book = { files: Material[]; marks: Record<string, StudyMark> };
type Shelf = { rev: string; courses: Record<string, Book> };
type Change = {
  action: string;
  course?: string;
  rev?: string;
  add?: Material;
  remove?: string;
  marks?: Book['marks'];
  confirm?: boolean;
};
const hash = /^[A-Za-z0-9+/]{43}=$/;
function check(ok: unknown): asserts ok {
  if (!ok) throw new AppError('input', '课程资料格式无效，请核实后重试。');
}
export function material(item: Material) {
  check(typeof item?.name === 'string' && item.name.length > 0 && item.name.length <= 300 &&
    Array.isArray(item.passages) && item.passages.length && item.passages.length <= 6000);
  const passages: Passage[] = [];
  let length = 0;
  for (const p of item.passages) {
    check(typeof p?.ref === 'string' && p.ref.length <= 64 && typeof p.text === 'string' && p.text.trim());
    length += p.text.length;
    check(length <= 300000);
    passages.push({ ref: p.ref, text: p.text });
  }
  const id = createHash('sha256').update(passages.map(p => p.text).join('\n')).digest('base64');
  check(item.id === id);
  return { id, name: item.name, passages };
}
function grades(book: Book, updates?: Book['marks']) {
  check(updates && !Array.isArray(updates) && typeof updates === 'object');
  const entries = Object.entries(updates);
  check(entries.length > 0 && entries.length <= 10);
  for (const [k, v] of entries) {
    const [id, index] = k.split('-');
    check(k === id + '-' + index && book.files.some(f => f.id === id) && index != null && /^(0|[1-9]\d{0,2})$/.test(index) && Number(index) < 300);
    check(typeof v?.due === 'string' && /^\d{4}-\d\d-\d\d$/.test(v.due) && typeof v.last === 'boolean' &&
      [v.attempts, v.wrong, v.streak].every(n => Number.isSafeInteger(n) && n >= 0) &&
      v.attempts >= v.streak + v.wrong && v.attempts === (book.marks[k]?.attempts || 0) + 1);
    book.marks[k] = { due: v.due, attempts: v.attempts, streak: v.streak, wrong: v.wrong, last: v.last };
  }
}

// Authenticated by desktopChannel.vault. The library is separate from preferences
// and only included in an explicitly selected device archive. Each write uses a revision
// and sends one file or one quiz delta, independent of the size of other courses.
export function courseLibrary(store: ConfigStore, principal: string, req: Change, deviceKey?: string) {
  const purpose = deviceKey ? 'courseVault' : 'courseLibrary';
  const shelf: Shelf = store.desktopRecord(principal, purpose, undefined, deviceKey) || { rev: '', courses: {} };
  const commit = () => {
    shelf.rev = randomUUID();
    if (Buffer.byteLength(JSON.stringify(shelf)) > 12 * 1024 * 1024)
      throw new AppError('input', '本账号课程资料已达到本机 12 MB 上限，请先移除部分资料。');
    store.desktopRecord(principal, purpose, shelf, deviceKey);
    return { rev: shelf.rev, history: [], at: Date.now() };
  };
  if (req.action === 'clear') {
    check(req.confirm === true);
    shelf.courses = {};
    // Retain a fresh revision so stale windows cannot restore a cleared shelf.
    return commit();
  }
  const course = req.course;
  check(typeof course === 'string' && hash.test(course));
  const book = shelf.courses[course] || { files: [], marks: {} };
  if (req.action === 'read') return { rev: shelf.rev, history: [], at: Date.now(), book };
  if (req.rev !== shelf.rev) throw new AppError('input', '另一个窗口已修改资料库，请重新打开。');
  if (req.action === 'add') {
    check(req.add && book.files.length < 24);
    const next = material(req.add);
    check(!book.files.some(f => f.id === next.id));
    book.files.push(next);
  } else if (req.action === 'remove') {
    check(req.remove && book.files.some(f => f.id === req.remove));
    book.files = book.files.filter(f => f.id !== req.remove);
    for (const id of Object.keys(book.marks)) if (id.startsWith(req.remove + '-')) delete book.marks[id];
  } else if (req.action === 'grade') grades(book, req.marks);
  else throw new AppError('input', '不支持该资料库操作。');
  if (book.files.length) shelf.courses[course] = book;
  else delete shelf.courses[course];
  return commit();
}
