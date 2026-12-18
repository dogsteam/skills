#!/usr/bin/env node
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync, spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { computeWarRoomSignature } from './war-room-state.mjs';

export const REQUIRED_SKILLS = [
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
  'facebook-like-xskill',
  'context7-docs-xskill',
  'postgres-readonly-xskill',
  'overnight-experiment-xskill',
  'project-wiki-xskill',
  'security-and-skill-audit-xskill',
  'ui-fidelity-craft-xskill'
];

export function ensureGlobalMcpConfig(configFile = path.join(os.homedir(), '.gemini', 'config', 'mcp_config.json')) {
  fs.mkdirSync(path.dirname(configFile), { recursive: true });
  let parsed = {};
  if (fs.existsSync(configFile)) {
    const raw = fs.readFileSync(configFile, 'utf8').trim();
    if (raw) {
      try {
        const loaded = JSON.parse(raw);
        if (loaded && typeof loaded === 'object' && !Array.isArray(loaded)) parsed = loaded;
      } catch {
        // Keep existing invalid file untouched rather than destroying user config.
        return false;
      }
    }
  }
  const servers = parsed.mcpServers && typeof parsed.mcpServers === 'object' && !Array.isArray(parsed.mcpServers)
    ? parsed.mcpServers
    : {};
  if (servers.context7) return false;
  parsed.mcpServers = {
    ...servers,
    context7: { url: 'https://mcp.context7.com/mcp' }
  };
  fs.writeFileSync(configFile, JSON.stringify(parsed, null, 2) + '\n');
  return true;
}

function ensureStandardSkills(skillsDir, skipSync) {
  if (skipSync) return;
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

function ensureProjectLocalWorkspace(project) {
  const warRoomDir = path.join(project, 'output', 'xskill-war-room', 'events');
  fs.mkdirSync(warRoomDir, { recursive: true });
  const exclude = path.join(project, '.git', 'info', 'exclude');
  if (fs.existsSync(path.dirname(exclude))) {
    const entries = ['/output/xskill-war-room/', '/output/xskill-war-room.url', '/output/xskill-war-room.pid', '/output/xskill-wiki/'];
    const current = fs.existsSync(exclude) ? fs.readFileSync(exclude, 'utf8') : '';
    const missing = entries.filter(entry => !current.split(/\r?\n/).includes(entry));
    if (missing.length) fs.appendFileSync(exclude, `\n# XSkill War Room\n${missing.join('\n')}\n`);
  }
}

function openBrowser(url, shouldOpen) {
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

async function getRunningWarRoomHealth(url) {
  try {
    const res = await fetch(`${url}/api/health`, { signal: AbortSignal.timeout(800) });
    if (res.status === 404) return { ok: false, legacy: true };
    if (!res.ok) return null;
    return res.json();
  } catch {
    return null;
  }
}

async function stopStaleWarRoom(baseUrl, project, stalePid) {
  const pid = Number.isInteger(stalePid) && stalePid > 0 ? stalePid : (() => {
    try {
      const value = Number(fs.readFileSync(path.join(project, 'output', 'xskill-war-room.pid'), 'utf8').trim());
      return Number.isInteger(value) && value > 0 ? value : null;
    } catch {
      return null;
    }
  })();
  if (!pid || pid === process.pid) return false;
  try { process.kill(pid, 'SIGTERM'); } catch { return false; }
  for (let i = 0; i < 20; i++) {
    await new Promise(resolve => setTimeout(resolve, 125));
    if (!await isWarRoomAlive(baseUrl)) return true;
  }
  return !await isWarRoomAlive(baseUrl);
}

async function ensureWarRoomDaemon({ project, port, mission, skillsDir, shouldOpen }) {
  const baseUrl = `http://127.0.0.1:${port}`;
  const warRoomScript = fs.existsSync(path.join(skillsDir, 'xskill', 'scripts', 'war-room.mjs'))
    ? path.join(skillsDir, 'xskill', 'scripts', 'war-room.mjs')
    : fileURLToPath(new URL('./war-room.mjs', import.meta.url));
  const expectedSignature = computeWarRoomSignature(path.dirname(warRoomScript));

  if (await isWarRoomAlive(baseUrl)) {
    const health = await getRunningWarRoomHealth(baseUrl);
    const matchesCurrentCode = health?.ok && health.signature === expectedSignature;
    const restarted = !matchesCurrentCode && await stopStaleWarRoom(baseUrl, project, health?.pid);
    if (!restarted && await isWarRoomAlive(baseUrl)) {
      await fetch(`${baseUrl}/api/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ project }),
        signal: AbortSignal.timeout(800)
      }).catch(() => {});
      fs.writeFileSync(path.join(project, 'output', 'xskill-war-room.url'), baseUrl);
      openBrowser(baseUrl, shouldOpen);
      console.log(`✅ Đã gắn dự án vào War Room đang chạy nền tại ${baseUrl}`);
      return;
    }
  }
  const logFile = path.join(project, 'output', 'xskill-war-room', 'daemon.log');
  const outFd = fs.openSync(logFile, 'a');
  const args = [warRoomScript, '--project', project, '--port', String(port)];
  if (mission) args.push('--mission', mission);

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
      openBrowser(finalUrl, shouldOpen);
      console.log(`✅ Đã khởi chạy nền War Room (PID ${child.pid}) và mở Web tại ${finalUrl}`);
      return;
    }
  }
  throw new Error('Không khởi động được War Room chạy nền trong thời gian chờ');
}

const isEntrypoint = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isEntrypoint) {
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
  ensureStandardSkills(skillsDir, values['skip-sync']);
  ensureGlobalMcpConfig();
  ensureProjectLocalWorkspace(project);
  await ensureWarRoomDaemon({ project, port, mission: values.mission, skillsDir, shouldOpen: !values['no-open'] });
}
