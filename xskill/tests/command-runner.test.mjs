import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { createStore } from '../scripts/war-room-state.mjs';

const exec = promisify(execFile);
const runner = new URL('../scripts/xskill-run.mjs', import.meta.url).pathname;
for (const code of [0, 7]) test(`records real command exit ${code} with heartbeat and evidence`, async t => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'xskill-runner-'));
  t.after(() => fs.rmSync(directory, { recursive: true, force: true }));
  const args = [runner, '--project', directory, '--repo', 'fixture', '--ticket', 'CHECK',
    '--sha', 'a'.repeat(40), '--from', 'be-dev', '--progress-json', '--role', 'qa', '--task', 'Command lifecycle test', '--gate', 'test',
    '--', process.execPath, '-e', `console.log(JSON.stringify({feature:'Readiness',request:1,of:1,elapsedMs:12,status:200}));setTimeout(()=>process.exit(${code}),3200)`];
  let exit = 0;
  try { await exec(process.execPath, args); } catch (error) { exit = error.code; }
  assert.equal(exit, code ? 1 : 0);
  const [run] = createStore(directory, '').read().runs;
  assert.equal(run.roles.find(role => role.id === 'qa').status, code ? 'blocked' : 'done');
  assert.equal(run.handoffs.length, 1);
  assert.ok(run.events.some(event => event.task?.includes('1/1 request · 12 ms · HTTP 200')));
  assert.equal(run.gates.test.status, code ? 'fail' : 'pass');
  assert.ok(run.events.some(event => event.note?.includes('Tiến trình PID')));
  assert.match(fs.readFileSync(run.gates.test.evidence, 'utf8'), /Readiness/);
});
