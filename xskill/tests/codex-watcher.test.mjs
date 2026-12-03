import assert from 'node:assert/strict';
import { test } from 'node:test';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { once } from 'node:events';

test('watcher follows a real append-only file, recovers missing source, and stops at completion', async t => {
  const project = fs.mkdtempSync(path.join(os.tmpdir(), 'xskill-watcher-'));
  const session = path.join(project, 'session.jsonl');
  const activity = path.join(project, 'output/xskill-war-room/codex-activity.json');
  const append = payload => fs.appendFileSync(session, JSON.stringify({ timestamp: new Date().toISOString(), ...payload }) + '\n');
  append({ type: 'event_msg', payload: { type: 'task_started', turn_id: 'test' } });
  const child = spawn(process.execPath, [new URL('../scripts/watch-codex.mjs', import.meta.url).pathname, '--project', project, '--session', session], { stdio: 'ignore' });
  t.after(async () => {
    if (child.exitCode === null) { child.kill('SIGTERM'); await once(child, 'exit'); }
    fs.rmSync(project, { recursive: true, force: true });
  });
  async function until(predicate) {
    const end = Date.now() + 6000;
    while (Date.now() < end) {
      try { const value = JSON.parse(fs.readFileSync(activity, 'utf8')); if (predicate(value)) return value; } catch {}
      await new Promise(resolve => setTimeout(resolve, 60));
    }
    throw Error('Activity did not reach expected lifecycle state');
  }
  await until(value => value.mode === 'processing');
  append({ type: 'response_item', payload: { type: 'function_call', name: 'tool', call_id: 'c', arguments: 'SENSITIVE_NOT_FOR_UI' } });
  await until(value => value.mode === 'tool' && value.pendingTools === 1);
  fs.renameSync(session, session + '.held');
  await until(value => value.mode === 'offline' && !value.active);
  fs.renameSync(session + '.held', session);
  await until(value => value.mode === 'tool');
  append({ type: 'response_item', payload: { type: 'function_call_output', call_id: 'c', output: 'SENSITIVE_NOT_FOR_UI' } });
  append({ type: 'event_msg', payload: { type: 'task_complete' } });
  const idle = await until(value => value.mode === 'idle');
  assert.equal(idle.active, false);
  assert.ok(!JSON.stringify(idle).includes('SENSITIVE'));
  child.kill('SIGTERM');
  await once(child, 'exit');
  assert.equal(JSON.parse(fs.readFileSync(activity, 'utf8')).mode, 'offline');
});
