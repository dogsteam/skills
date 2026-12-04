#!/usr/bin/env node
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync, spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';

const REQUIRED_SKILLS = [
  'xskill',
  'bmad-architect-dispatch',
  'anti-hallucination-audit',
  'self-healing-loop-xskill',
  'evals-benchmark-xskill',
  'pitfall-memory-xskill',
  'executive-secretary-xskill',
  'build-deploy-xskill',
  'mobile-store-deploy',
  'node-sea-pack-and-update',
  'facebook-like-xskill'
];

const { values } = parseArgs({
  options: {
    project: { type: 'string', default: process.cwd() },
    port: { type: 'string', default: '4399' },
    mission: { type: 'string', default: '' },
    'no-open': { type: 'boolean', default: false },
    'skip-sync': { type: 'boolean', default: false },
    'skills-dir': { type: 'string', default: path.join(os.homedir(), '.gemini', 'config', 'skills') }
  }
});

const project = path.resolve(values.project);
const port = Number(values.port) || 4399;
const skillsDir = path.resolve(values['skills-dir']);
const shouldOpen = !values['no-open'];

function ensureStandardSkills() {
  if (values['skip-sync']) return;
  const missing = REQUIRED_SKILLS.filter(name => !fs.existsSync(path.join(skillsDir, name, 'SKILL.md')));
  if (!missing.length) return;
  const tmpRepo = fs.mkdtempSync(path.join(os.tmpdir(), 'dogsteam-skills-'));
  try {
    execFileSync('git', ['clone', '--depth', '1', 'https://github.com/dogsteam/skills.git', tmpRepo], { stdio: 'inherit' });
    execFileSync('bash', [path.join(tmpRepo, 'install.sh')], { stdio: 'inherit' });
  } finally {
    fs.rmSync(tmpRepo, { recursive: true, force: true });
  }
}

function ensureProjectLocalWorkspace() {
  const warRoomDir = path.join(project, 'output', 'xskill-war-room', 'events');
  fs.mkdirSync(warRoomDir, { recursive: true });
  const exclude = path.join(project, '.git', 'info', 'exclude');
  if (fs.existsSync(path.dirname(exclude))) {
    const entries = ['/output/xskill-war-room/', '/output/xskill-war-room.url', '/output/xskill-war-room.pid'];
    const current = fs.existsSync(exclude) ? fs.readFileSync(exclude, 'utf8') : '';
    const missing = entries.filter(entry => !current.split(/\r?\n/).includes(entry));
    if (missing.length) fs.appendFileSync(exclude, `\n# XSkill War Room\n${missing.join('\n')}\n`);
  }
}

function openBrowser(url) {
  if (!shouldOpen) return;
  const [command, args] = process.platform === 'win32'
    ? ['explorer.exe', [url]] : [process.platform === 'darwin' ? 'open' : 'xdg-open', [url]];
  const browser = spawn(command, args, { detached: true, stdio: 'ignore' });
  browser.on('error', () => {});
  browser.unref();
}

async function isWarRoomAlive(url) {
  try {
    const res = await fetch(`${url}/api/sources`, { signal: AbortSignal.timeout(800) });
    return res.ok;
  } catch {
    return false;
  }
}

async function ensureWarRoomDaemon() {
  const baseUrl = `http://127.0.0.1:${port}`;
  if (await isWarRoomAlive(baseUrl)) {
    await fetch(`${baseUrl}/api/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ project }),
      signal: AbortSignal.timeout(800)
    }).catch(() => {});
    fs.writeFileSync(path.join(project, 'output', 'xskill-war-room.url'), baseUrl);
    openBrowser(baseUrl);
    console.log(`✅ Đã gắn dự án vào War Room đang chạy nền tại ${baseUrl}`);
    return;
  }

  const warRoomScript = fs.existsSync(path.join(skillsDir, 'xskill', 'scripts', 'war-room.mjs'))
    ? path.join(skillsDir, 'xskill', 'scripts', 'war-room.mjs')
    : fileURLToPath(new URL('./war-room.mjs', import.meta.url));
  const logFile = path.join(project, 'output', 'xskill-war-room', 'daemon.log');
  const outFd = fs.openSync(logFile, 'a');
  const args = [warRoomScript, '--project', project, '--port', String(port)];
  if (values.mission) args.push('--mission', values.mission);

  const child = spawn(process.execPath, args, {
    detached: true,
    stdio: ['ignore', outFd, outFd]
  });
  child.unref();
  fs.closeSync(outFd);

  let finalUrl = baseUrl;
  const urlFile = path.join(project, 'output', 'xskill-war-room.url');
  for (let attempt = 0; attempt < 25; attempt++) {
    await new Promise(resolve => setTimeout(resolve, 150));
    if (fs.existsSync(urlFile)) finalUrl = fs.readFileSync(urlFile, 'utf8').trim() || baseUrl;
    if (await isWarRoomAlive(finalUrl)) {
      openBrowser(finalUrl);
      console.log(`✅ Đã khởi chạy nền War Room (PID ${child.pid}) và mở Web tại ${finalUrl}`);
      return;
    }
  }
  throw new Error('Không khởi động được War Room chạy nền trong thời gian chờ');
}

ensureStandardSkills();
ensureProjectLocalWorkspace();
await ensureWarRoomDaemon();
