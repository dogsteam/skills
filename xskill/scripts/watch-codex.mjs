#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { consumeRecord, initialActivity, publicActivity } from './codex-activity.mjs';

const { values } = parseArgs({ options: { project: { type: 'string' }, session: { type: 'string' } } });
if (!values.project || !values.session) throw Error('Cần --project và --session của đúng cuộc hội thoại');
const source = path.resolve(values.session);
if (!source.endsWith('.jsonl')) throw Error('Nguồn phải là session JSONL');
const directory = path.join(path.resolve(values.project), 'output', 'xskill-war-room');
fs.mkdirSync(directory, { recursive: true });
const destination = path.join(directory, 'codex-activity.json');
const lock = path.join(directory, 'codex-watcher.pid');
if (fs.existsSync(lock)) {
  const old = Number(fs.readFileSync(lock, 'utf8'));
  try { process.kill(old, 0); throw Error('Đã có bộ theo dõi Codex đang chạy'); }
  catch (error) { if (error.code !== 'ESRCH') throw error; }
}
fs.writeFileSync(lock, String(process.pid));
let position = 0;
let tail = '';
let state = initialActivity();

function write(extra = {}) {
  const temporary = destination + '.tmp';
  fs.writeFileSync(temporary, JSON.stringify({ ...publicActivity(state), ...extra }));
  fs.renameSync(temporary, destination);
}
function poll() {
  try {
    const size = fs.statSync(source).size;
    if (size < position) { position = 0; tail = ''; state = initialActivity(); }
    if (size > position) {
      const fd = fs.openSync(source, 'r');
      try {
        while (position < size) {
          const bytes = Buffer.alloc(Math.min(size - position, 256 * 1024));
          const n = fs.readSync(fd, bytes, 0, bytes.length, position);
          if (!n) break;
          position += n;
          tail += bytes.toString('utf8');
          const lines = tail.split('\n');
          tail = lines.pop();
          for (const line of lines) {
            try { state = consumeRecord(state, JSON.parse(line)); } catch { /* Ignore malformed records. */ }
          }
        }
      } finally { fs.closeSync(fd); }
    }
    write();
  } catch { write({ mode: 'offline', active: false }); }
}
poll();
const timer = setInterval(poll, 1500);
function stop() {
  clearInterval(timer);
  write({ mode: 'offline', active: false });
  fs.rmSync(lock, { force: true });
  process.exit(0);
}
process.once('SIGINT', stop);
process.once('SIGTERM', stop);
console.log('Đang theo dõi lifecycle cuộc hội thoại Codex; không sao chép nội dung.');
