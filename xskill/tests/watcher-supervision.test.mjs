import assert from 'node:assert/strict';
import { test } from 'node:test';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import net from 'node:net';
import { once } from 'node:events';

test('server attaches the session and automatically restarts its watcher', async t => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'xskill-supervisor-'));
  const session = path.join(directory, 'session.jsonl');
  fs.writeFileSync(session, JSON.stringify({ timestamp: new Date().toISOString(), type: 'event_msg', payload: { type: 'task_started', turn_id: 'test' } }) + '\n');
  const socket = net.createServer().listen(0, '127.0.0.1');
  await once(socket, 'listening');
  const port = socket.address().port;
  await new Promise(resolve => socket.close(resolve));
  const child = spawn(process.execPath, [new URL('../scripts/war-room.mjs', import.meta.url).pathname,
    '--project', directory, '--port', String(port), '--codex-session', session], { stdio: 'ignore' });
  t.after(async () => {
    if (child.exitCode === null) { child.kill('SIGTERM'); await once(child, 'exit'); }
    await new Promise(resolve => setTimeout(resolve, 150));
    fs.rmSync(directory, { recursive: true, force: true });
  });
  const lock = path.join(directory, 'output/xskill-war-room/codex-watcher.pid');
  async function until(predicate) {
    const end = Date.now() + 7000;
    while (Date.now() < end) {
      try {
        const response = await fetch(`http://127.0.0.1:${port}/api/state`);
        const state = await response.json();
        const pid = Number(fs.readFileSync(lock, 'utf8'));
        if (predicate(state, pid)) return pid;
      } catch {}
      await new Promise(resolve => setTimeout(resolve, 80));
    }
    throw Error('Watcher did not attach or recover');
  }
  const first = await until(state => state.activity?.mode === 'processing');
  process.kill(first, 'SIGTERM');
  const second = await until((state, pid) => pid !== first && state.activity?.mode === 'processing');
  assert.notEqual(second, first);
});
