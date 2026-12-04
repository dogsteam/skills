#!/usr/bin/env node
// Runs a real command and emits its lifecycle. Output stays in a local log.
import { parseArgs } from 'node:util';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { appendEvent, createEvent } from './war-room-state.mjs';

const split = process.argv.indexOf('--');
if (split < 0 || !process.argv[split + 1]) throw new Error('Cần -- <lệnh> [tham số]');
const { values } = parseArgs({ args: process.argv.slice(2, split), options: { 'progress-json': { type: 'boolean' }, ...Object.fromEntries(
  ['project', 'cwd', 'repo', 'ticket', 'run', 'sha', 'role', 'task', 'gate', 'from', 'phase', 'platform', 'session'].map(k => [k, { type: 'string' }])
) } });
const project = path.resolve(values.project ?? process.cwd());
const role = values.role ?? 'qa';
const task = values.task ?? 'Chạy kiểm tra';
const scope = {
  phase: values.phase ?? (['qa', 'qa-vitest', 'qa-playwright', 'reviewer'].includes(role) ? 'verification' : 'execution'),
  repo: values.repo, ticket: values.ticket, run: values.run, sha: values.sha,
  platform: values.platform, session: values.session
};
const write = details => appendEvent(project, createEvent({ ...scope, ...details }));
// Validate before starting the child.
createEvent({ ...scope, role, status: 'working', task });
const logDir = path.join(project, 'output', 'xskill-war-room', 'logs');
fs.mkdirSync(logDir, { recursive: true });
const logPath = path.join(logDir, `${Date.now()}-${process.pid}.log`);
const log = fs.createWriteStream(logPath, { flags: 'wx' });
let bytes = 0;
let progress = '';
let pendingOutput = '';
const started = Date.now();
const actor = { actor: (values.platform ?? 'codex') + '-command-runner', actorKind: 'agent' };
if (values.from) write({ ...actor, from: values.from, to: role, handoff: task });
write({ ...actor, role, status: 'working', task: `${task} · Bắt đầu`, note: `Log: ${logPath}` });
const child = spawn(process.argv[split + 1], process.argv.slice(split + 2), {
  cwd: path.resolve(values.cwd ?? process.cwd()), stdio: ['ignore', 'pipe', 'pipe'], shell: false
});
for (const stream of [child.stdout, child.stderr]) stream.on('data', chunk => {
  bytes += chunk.length;
  log.write(chunk);
  process.stdout.write(chunk);
  if (values['progress-json'] && stream === child.stdout) {
    pendingOutput = (pendingOutput + chunk.toString('utf8')).slice(-8192);
    const lines = pendingOutput.split('\n');
    pendingOutput = lines.pop();
    for (const line of lines) {
      try {
        const item = JSON.parse(line);
        if (typeof item.feature !== 'string' || !Number.isFinite(item.request) || !Number.isFinite(item.of) || !Number.isFinite(item.elapsedMs)) continue;
        progress = `${item.feature.slice(0, 120)}: ${item.request}/${item.of} request · ${item.elapsedMs} ms · HTTP ${Number(item.status)}`;
        write({ ...actor, role, status: 'working', task: `${task} · ${progress}` });
      } catch { /* Non-progress output remains in the local log only. */ }
    }
  }
});
const pulse = setInterval(() => write({ ...actor, role, status: 'working',
  task: `${task} · ${progress || `${Math.floor((Date.now() - started) / 1000)} giây · ${bytes} byte đầu ra`}`,
  note: `Tiến trình PID ${child.pid}; log: ${logPath}`
}), 3000);
let spawnError;
child.once('error', error => { spawnError = error; log.write(error.message); });
for (const signal of ['SIGINT', 'SIGTERM']) process.once(signal, () => child.kill(signal));
child.once('close', (code, signal) => {
  clearInterval(pulse);
  log.end();
  const ok = code === 0 && !spawnError;
  const elapsed = ((Date.now() - started) / 1000).toFixed(1);
  write({ ...actor, role, status: ok ? 'done' : 'blocked',
    task: `${task} · ${ok ? 'Đạt' : 'Không đạt'} · ${elapsed} giây`,
    note: `Exit ${code}; signal ${signal ?? 'none'}; ${bytes} byte; log: ${logPath}` });
  if (values.gate) write({ gate: values.gate, gateStatus: ok ? 'pass' : 'fail',
    source: 'XSkill command runner', evidence: logPath,
    note: `${task}; exit ${code}; ${elapsed} giây. Chỉ xác nhận lệnh này.` });
  console.log(`\nLog: ${logPath}`);
  process.exitCode = ok ? 0 : 1;
});
