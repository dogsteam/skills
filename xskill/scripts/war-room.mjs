#!/usr/bin/env node
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { exec } from 'node:child_process';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const UI_PATH = path.resolve(__dirname, '../ui/index.html');

function parseArgs(argv) {
  const args = { project: process.cwd(), port: 4399, open: false, mission: '' };
  for (let i = 2; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--project' && argv[i + 1]) args.project = path.resolve(argv[++i]);
    else if (a === '--port' && argv[i + 1]) args.port = Number(argv[++i]) || 4399;
    else if (a === '--mission' && argv[i + 1]) args.mission = argv[++i];
    else if (a === '--open') args.open = true;
  }
  return args;
}

export function createDefaultState(projectDir, mission = '') {
  return {
    project: path.basename(projectDir) || 'XSKILL Project',
    projectPath: projectDir,
    mission: mission || 'Áp dụng xskill — Giám sát team AI đa vai trò thời gian thực',
    updatedAt: new Date().toISOString(),
    gates: {
      diff: { status: 'pending', note: 'Chờ kiểm tra git diff' },
      build: { status: 'pending', note: 'Chờ biên dịch / RAM' },
      test: { status: 'pending', note: 'Chờ unit / E2E test' },
      security: { status: 'pending', note: 'Chờ quét secret & threat model' }
    },
    roles: [
      { id: 'pm', name: 'Product Manager', shortName: 'PM', status: 'unassigned', task: '', files: [], skills: ['bmad-agent-pm', 'bmad-prd'] },
      { id: 'po', name: 'Product Owner', shortName: 'PO', status: 'unassigned', task: '', files: [], skills: ['bmad-agent-po', 'bmad-party-mode'] },
      { id: 'architect', name: 'System Architect', shortName: 'Architect', status: 'unassigned', task: '', files: [], skills: ['bmad-architecture', 'security-threat-model'] },
      { id: 'ux', name: 'UI/UX Designer', shortName: 'UI/UX', status: 'unassigned', task: '', files: [], skills: ['ui-ux-pro-max', 'design-taste-frontend', 'impeccable'] },
      { id: 'be-dev', name: 'Backend / API Dev', shortName: 'Backend', status: 'unassigned', task: '', files: [], skills: ['bmad-build-auto', 'self-healing-loop-xskill'] },
      { id: 'fe-dev', name: 'Frontend / Mobile Dev', shortName: 'Frontend', status: 'unassigned', task: '', files: [], skills: ['ui-styling', 'facebook-like-xskill', 'expo'] },
      { id: 'reviewer', name: 'Security & Code Reviewer', shortName: 'Reviewer', status: 'unassigned', task: '', files: [], skills: ['bmad-code-review', 'security-best-practices'] },
      { id: 'qa', name: 'QA & E2E Benchmark', shortName: 'QA / E2E', status: 'unassigned', task: '', files: [], skills: ['evals-benchmark-xskill', 'playwright'] },
      { id: 'git-ci', name: 'Git & CI Engineer', shortName: 'Git / CI', status: 'unassigned', task: '', files: [], skills: ['git-professional-workflow', 'gh-fix-ci'] },
      { id: 'deploy', name: 'Build & Release', shortName: 'Deploy', status: 'unassigned', task: '', files: [], skills: ['build-deploy-xskill', 'mobile-store-deploy'] },
      { id: 'secretary', name: 'Thư ký Audit & Pitfall', shortName: 'Audit/Pitfall', status: 'unassigned', task: '', files: [], skills: ['anti-hallucination-audit', 'pitfall-memory-xskill'] }
    ],
    handoffs: [],
    events: []
  };
}

function ensureGitLocalExclude(projectDir) {
  const excludeFile = path.join(projectDir, '.git', 'info', 'exclude');
  if (!fs.existsSync(path.dirname(excludeFile))) return;
  const entries = ['output/xskill-state.json', 'output/xskill-war-room.url', 'output/xskill-war-room.pid'];
  const current = fs.existsSync(excludeFile) ? fs.readFileSync(excludeFile, 'utf8') : '';
  const missing = entries.filter(e => !current.includes(e));
  if (missing.length > 0) {
    const prefix = current.length && !current.endsWith('\n') ? '\n' : '';
    fs.appendFileSync(excludeFile, `${prefix}# xskill local war-room state (never committed)\n${missing.join('\n')}\n`);
  }
}

const args = parseArgs(process.argv);
const outputDir = path.join(args.project, 'output');
const stateFile = path.join(outputDir, 'xskill-state.json');
const urlFile = path.join(outputDir, 'xskill-war-room.url');
const pidFile = path.join(outputDir, 'xskill-war-room.pid');

fs.mkdirSync(outputDir, { recursive: true });
ensureGitLocalExclude(args.project);
if (!fs.existsSync(stateFile)) {
  fs.writeFileSync(stateFile, JSON.stringify(createDefaultState(args.project, args.mission), null, 2));
}

function readState() {
  try {
    return JSON.parse(fs.readFileSync(stateFile, 'utf8'));
  } catch {
    return createDefaultState(args.project, args.mission);
  }
}

function writeState(next) {
  next.updatedAt = new Date().toISOString();
  fs.writeFileSync(stateFile, JSON.stringify(next, null, 2));
  broadcastState(next);
}

const sseClients = new Set();
function broadcastState(st) {
  const payload = `data: ${JSON.stringify({ type: 'state', data: st })}\n\n`;
  for (const res of sseClients) {
    try { res.write(payload); } catch { sseClients.delete(res); }
  }
}

let watchTimer = null;
fs.watch(stateFile, () => {
  clearTimeout(watchTimer);
  watchTimer = setTimeout(() => broadcastState(readState()), 80);
});

let uiWatchTimer = null;
if (fs.existsSync(UI_PATH)) {
  fs.watch(UI_PATH, () => {
    clearTimeout(uiWatchTimer);
    uiWatchTimer = setTimeout(() => {
      const msg = `data: ${JSON.stringify({ type: 'reload' })}\n\n`;
      for (const res of sseClients) {
        try { res.write(msg); } catch { sseClients.delete(res); }
      }
    }, 100);
  });
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let raw = '';
    req.on('data', chunk => { raw += chunk; });
    req.on('end', () => {
      try { resolve(raw ? JSON.parse(raw) : {}); } catch (e) { reject(e); }
    });
    req.on('error', reject);
  });
}

let simTimers = [];
function runSimulation() {
  simTimers.forEach(clearTimeout);
  simTimers = [];
  const base = createDefaultState(args.project, 'Mô phỏng luồng phối hợp full-team xskill');
  writeState(base);

  const steps = [
    [200, st => { setRole(st, 'pm', 'working', 'Chốt PRD & phạm vi MVP'); logEv(st, 'work', 'pm', null, 'PM đang phân tích yêu cầu và viết PRD'); }],
    [1200, st => { setRole(st, 'pm', 'done', 'Đã chốt PRD'); handoff(st, 'pm', 'po', 'Giao PRD để chẻ Epic & Story'); setRole(st, 'po', 'working', 'Chia 5 ticket độc lập'); }],
    [2300, st => { setRole(st, 'po', 'done', 'Đã chia xong tickets'); handoff(st, 'po', 'architect', 'Chuyển ticket thiết kế DB & API'); handoff(st, 'po', 'ux', 'Chuyển ticket chốt Design System'); setRole(st, 'architect', 'working', 'Thiết kế schema & Threat Model'); setRole(st, 'ux', 'working', 'Dựng Design Tokens & UX flow'); }],
    [3600, st => { setRole(st, 'architect', 'done', 'Chốt API contract'); setRole(st, 'ux', 'done', 'Chốt DESIGN.md'); handoff(st, 'architect', 'be-dev', 'Giao API contract & DB migration'); handoff(st, 'ux', 'fe-dev', 'Giao DESIGN.md & components'); setRole(st, 'be-dev', 'working', 'Code API thật + DB PostgreSQL', ['src/api/auth.ts', 'src/db/schema.sql']); setRole(st, 'fe-dev', 'working', 'Code UI nối API thật', ['src/app/dashboard.tsx']); }],
    [5200, st => { setRole(st, 'be-dev', 'done', 'API hoàn tất, unit pass'); setRole(st, 'fe-dev', 'done', 'UI hoàn tất 4 states'); handoff(st, 'be-dev', 'reviewer', 'Gửi diff Backend review bảo mật'); handoff(st, 'fe-dev', 'qa', 'Gửi build sang QA chạy Playwright E2E'); setRole(st, 'reviewer', 'working', 'Soi diff + Security Best Practices'); setRole(st, 'qa', 'working', 'Chạy Playwright E2E & Benchmark'); }],
    [6800, st => { setRole(st, 'reviewer', 'done', 'Review PASS, 0 lỗ hổng'); setRole(st, 'qa', 'done', 'E2E PASS 100% (42ms)'); handoff(st, 'reviewer', 'git-ci', 'Duyệt merge nhánh feat/dashboard'); handoff(st, 'qa', 'secretary', 'Gửi log E2E để audit vật lý'); setRole(st, 'git-ci', 'working', 'Kiểm tra secret & Conventional Commit'); setRole(st, 'secretary', 'working', 'Đối chiếu stat, diff, dist & test'); }],
    [8200, st => { setRole(st, 'git-ci', 'done', 'PR & CI xanh 100%'); setRole(st, 'secretary', 'done', 'Nghiệm thu VERIFIED'); st.gates = { diff: { status: 'pass', note: '3 files verified' }, build: { status: 'pass', note: 'dist/ fresh + PID mới' }, test: { status: 'pass', note: 'E2E 100% PASS' }, security: { status: 'pass', note: '0 secrets, 0 vuln' } }; handoff(st, 'secretary', 'deploy', 'Đủ điều kiện đóng gói phát hành'); setRole(st, 'deploy', 'waiting', 'Sẵn sàng build/deploy theo lệnh CTO'); }]
  ];

  steps.forEach(([delay, fn]) => {
    simTimers.push(setTimeout(() => {
      const st = readState();
      fn(st);
      writeState(st);
    }, delay));
  });
}

function setRole(st, id, status, task, files) {
  const r = st.roles.find(x => x.id === id);
  if (!r) return;
  r.status = status;
  if (task !== undefined) r.task = task;
  if (files) r.files = files;
}
function logEv(st, type, from, to, message) {
  st.events.push({ ts: new Date().toISOString(), type, from, to, message });
  if (st.events.length > 100) st.events = st.events.slice(-100);
}
function handoff(st, from, to, message) {
  st.handoffs.push({ ts: new Date().toISOString(), from, to, message });
  if (st.handoffs.length > 80) st.handoffs = st.handoffs.slice(-80);
  logEv(st, 'handoff', from, to, message);
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://localhost:${args.port}`);
  if (req.method === 'GET' && url.pathname === '/') {
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    return res.end(fs.readFileSync(UI_PATH, 'utf8'));
  }
  if (req.method === 'GET' && url.pathname === '/api/state') {
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
    return res.end(JSON.stringify(readState()));
  }
  if (req.method === 'GET' && url.pathname === '/api/events') {
    res.writeHead(200, {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache',
      'Connection': 'keep-alive'
    });
    res.write(`data: ${JSON.stringify({ type: 'state', data: readState() })}\n\n`);
    sseClients.add(res);
    req.on('close', () => sseClients.delete(res));
    return;
  }
  if (req.method === 'POST' && url.pathname === '/api/event') {
    try {
      const body = await readBody(req);
      const st = readState();
      if (body.mission) st.mission = body.mission;
      if (body.role) setRole(st, body.role, body.status || 'working', body.task, body.files);
      if (body.from && body.to && body.handoff) handoff(st, body.from, body.to, body.handoff);
      else if (body.message) logEv(st, body.type || 'work', body.role || body.from || 'SYSTEM', body.to || null, body.message);
      if (body.gate && body.gateStatus) {
        st.gates[body.gate] = { status: body.gateStatus, note: body.note || '' };
      }
      writeState(st);
      res.writeHead(200, { 'Content-Type': 'application/json' });
      return res.end(JSON.stringify({ ok: true }));
    } catch (err) {
      res.writeHead(400, { 'Content-Type': 'application/json' });
      return res.end(JSON.stringify({ ok: false, error: err.message }));
    }
  }
  if (req.method === 'POST' && url.pathname === '/api/simulate') {
    runSimulation();
    res.writeHead(200, { 'Content-Type': 'application/json' });
    return res.end(JSON.stringify({ ok: true }));
  }
  if (req.method === 'POST' && url.pathname === '/api/reset') {
    simTimers.forEach(clearTimeout);
    writeState(createDefaultState(args.project, args.mission));
    res.writeHead(200, { 'Content-Type': 'application/json' });
    return res.end(JSON.stringify({ ok: true }));
  }
  res.writeHead(404);
  res.end('Not found');
});

function startListening(port, retries = 15) {
  server.once('error', err => {
    if (err.code === 'EADDRINUSE' && retries > 0) startListening(port + 1, retries - 1);
    else throw err;
  });
  server.listen(port, '127.0.0.1', () => {
    const actualPort = server.address().port;
    const url = `http://127.0.0.1:${actualPort}`;
    fs.writeFileSync(urlFile, url);
    fs.writeFileSync(pidFile, String(process.pid));
    console.log(`XSKILL War Room running at ${url} (project: ${args.project})`);
    if (args.open) {
      const cmd = process.platform === 'darwin' ? `open "${url}"` : process.platform === 'win32' ? `start "" "${url}"` : `xdg-open "${url}"`;
      exec(cmd);
    }
  });
}

startListening(args.port);
