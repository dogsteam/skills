#!/usr/bin/env node
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawn } from 'node:child_process';
import { parseArgs } from 'node:util';
import { appendEvent, computeWarRoomSignature, createEvent, createStore, demoState } from './war-room-state.mjs';
import { createSourceMonitor } from './war-room-sources.mjs';

const { values } = parseArgs({ options: {
  project: { type: 'string', default: process.cwd() },
  port: { type: 'string', default: '4399' },
  mission: { type: 'string', default: '' },
  open: { type: 'boolean' },
  'codex-session': { type: 'string' }
} });
const project = path.resolve(values.project);
const port = Number(values.port);
if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('Cổng War Room không hợp lệ');

const scriptsDirectory = path.dirname(fileURLToPath(import.meta.url));
const serverSignature = computeWarRoomSignature(scriptsDirectory);
const uiDirectory = fileURLToPath(new URL('../ui/', import.meta.url));
const assets = new Map([
  ['/', ['index.html', 'text/html; charset=utf-8']],
  ['/war-room.css', ['war-room.css', 'text/css; charset=utf-8']],
  ['/war-room.js', ['war-room.js', 'text/javascript; charset=utf-8']],
  ['/war-room-flow.js', ['war-room-flow.js', 'text/javascript; charset=utf-8']],
  ['/war-room-log.js', ['war-room-log.js', 'text/javascript; charset=utf-8']],
  ['/war-room-map.js', ['war-room-map.js', 'text/javascript; charset=utf-8']],
  ['/war-room-monitor.js', ['war-room-monitor.js', 'text/javascript; charset=utf-8']]
]);
const store = createStore(project, values.mission);
const output = path.join(project, 'output');
const monitor = createSourceMonitor({ journalProject: project });
const projectStores = new Map();
const clients = new Set();
let published;
let publishedActivity;

function ignoreLocalFiles(targetProject = project) {
  const exclude = path.join(targetProject, '.git', 'info', 'exclude');
  if (!fs.existsSync(path.dirname(exclude))) return;
  const entries = ['/output/xskill-war-room/', '/output/xskill-war-room.url', '/output/xskill-war-room.pid', '/output/xskill-wiki/'];
  const current = fs.existsSync(exclude) ? fs.readFileSync(exclude, 'utf8') : '';
  const missing = entries.filter(entry => !current.split(/\r?\n/).includes(entry));
  if (missing.length) fs.appendFileSync(exclude, `\n# XSkill War Room\n${missing.join('\n')}\n`);
}

function readCtoInbox(directory) {
  const file = path.join(directory, 'output', 'xskill-war-room', 'cto-inbox.jsonl');
  try {
    return fs.readFileSync(file, 'utf8').split('\n').filter(Boolean)
      .map(line => JSON.parse(line)).slice(-15).reverse();
  } catch { return []; }
}

function appendCtoNote(directory, entry) {
  ignoreLocalFiles(directory);
  const dir = path.join(directory, 'output', 'xskill-war-room');
  fs.mkdirSync(dir, { recursive: true });
  fs.appendFileSync(path.join(dir, 'cto-inbox.jsonl'), JSON.stringify(entry) + '\n');
  const labels = { approve: 'DUYỆT NGHIỆM THU', changes: 'YÊU CẦU SỬA LẠI', queue: 'GIAO VÀO HÀNG ĐỢI' };
  const mdLine = `- [${entry.ts}] **${labels[entry.action] ?? entry.action}**${entry.ticket ? ` (${entry.ticket})` : ''}: ${entry.note}\n`;
  fs.appendFileSync(path.join(dir, 'cto-inbox.md'), mdLine);
}

function frame(state) {
  return `data: ${JSON.stringify(state)}\n\n`;
}

function readActivity() {
  const directory = path.join(output, 'xskill-war-room');
  try {
    const value = JSON.parse(fs.readFileSync(path.join(directory, 'codex-activity.json'), 'utf8'));
    const age = Date.now() - Date.parse(value.adapterSeenAt);
    if (!Number.isFinite(age) || age > 6500 || age < -5000) { value.active = false; value.mode = 'offline'; }
    try { value.scope = JSON.parse(fs.readFileSync(path.join(directory, 'current-context.json'), 'utf8')); } catch {}
    return value;
  } catch { return null; }
}

function readProjectRuns(directory) {
  if (directory === project) return store.read().runs;
  if (!projectStores.has(directory) &&
      fs.existsSync(path.join(directory, 'output', 'xskill-war-room', 'events'))) {
    projectStores.set(directory, createStore(directory, ''));
  }
  return projectStores.get(directory)?.read().runs ?? [];
}

function linkedRuns(source, detail) {
  const root = detail.members[0];
  const directory = detail.project.directory;
  const journals = new Set([directory, project]);
  const linked = [...journals].flatMap(readProjectRuns).filter(run => run.events.some(event =>
    !event.ignored && event.platform === source && event.session === root.id
  ));
  if (linked.length || source !== 'codex') return linked;
  // Older installations kept the Codex journal in the project that launched War Room.
  for (const source of monitor.list()) for (const workspace of source.projects) journals.add(workspace.directory);
  return [...journals].flatMap(journal => {
    const metadata = path.join(journal, 'output', 'xskill-war-room');
    try {
      const sessionFile = fs.readFileSync(path.join(metadata, 'codex-session.path'), 'utf8').trim();
      if (!path.basename(sessionFile).endsWith(`-${root.id}.jsonl`)) return [];
      const context = JSON.parse(fs.readFileSync(path.join(metadata, 'current-context.json'), 'utf8'));
      if (context.repo !== path.basename(directory)) return [];
      return readProjectRuns(journal).filter(run => run.repo === context.repo && run.ticket === context.ticket &&
        run.run === context.run && (!context.sha || run.sha === context.sha));
    } catch { return []; }
  });
}

function publish() {
  const state = store.read();
  const activity = readActivity();
  const signature = JSON.stringify(activity);
  if (state !== published) {
    published = state;
    const message = frame({ ...state, activity });
    for (const client of clients) client.write(message);
  } else if (signature !== publishedActivity) {
    for (const client of clients) client.write(`event: activity\ndata: ${signature}\n\n`);
  }
  publishedActivity = signature;
  return { ...state, activity };
}

function json(response, status, body) {
  response.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  response.end(JSON.stringify(body));
}

async function parseEvent(request) {
  const chunks = [];
  let size = 0;
  for await (const chunk of request) {
    size += chunk.length;
    if (size > 64 * 1024) throw new Error('Sự kiện vượt quá 64 KiB');
    chunks.push(chunk);
  }
  return createEvent(JSON.parse(Buffer.concat(chunks).toString('utf8')));
}

const server = http.createServer(async (request, response) => {
  try {
    const origin = `http://127.0.0.1:${server.address().port}`;
    const url = new URL(request.url, origin);
    const route = url.pathname;
    response.setHeader('X-Content-Type-Options', 'nosniff');
    response.setHeader('Content-Security-Policy', "default-src 'self'; object-src 'none'; frame-ancestors 'none'");
    const actualPort = server.address().port;
    if (![`127.0.0.1:${actualPort}`, `localhost:${actualPort}`].includes(request.headers.host)) {
      return json(response, 403, { error: 'Dùng địa chỉ loopback của War Room' });
    }
    if (request.method === 'GET' && assets.has(route)) {
      const [name, type] = assets.get(route);
      response.writeHead(200, { 'Content-Type': type, 'Cache-Control': 'no-cache' });
      return response.end(fs.readFileSync(path.join(uiDirectory, name)));
    }
    if (request.method === 'GET' && route === '/api/health') {
      return json(response, 200, { ok: true, pid: process.pid, signature: serverSignature });
    }
    if (request.method === 'GET' && route === '/api/state') return json(response, 200, publish());
    if (request.method === 'GET' && route === '/api/sources') return json(response, 200, monitor.list());
    if (request.method === 'GET' && route === '/api/monitor') {
      const source = url.searchParams.get('source');
      const detail = monitor.inspect(source, url.searchParams.get('project'), url.searchParams.get('session'));
      return detail
        ? json(response, 200, { ...detail, runs: linkedRuns(source, detail), ctoInbox: readCtoInbox(detail.project.directory) })
        : json(response, 404, { error: 'Dự án hoặc phiên đã rời nguồn theo dõi' });
    }
    if (request.method === 'GET' && route === '/api/demo') return json(response, 200, demoState());
    if (request.method === 'GET' && route === '/api/events') {
      response.writeHead(200, {
        'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', 'Connection': 'keep-alive'
      });
      response.write(frame(publish()));
      clients.add(response);
      response.on('close', () => clients.delete(response));
      return;
    }
    if (request.method === 'POST' && route === '/api/cto-note') {
      if (request.headers.origin && request.headers.origin !== origin) {
        return json(response, 403, { error: 'Nguồn gửi khác War Room' });
      }
      if (request.headers['content-type']?.split(';')[0] !== 'application/json') {
        return json(response, 415, { error: 'Cần Content-Type application/json' });
      }
      const chunks = [];
      let size = 0;
      for await (const chunk of request) {
        size += chunk.length;
        if (size > 16 * 1024) return json(response, 400, { error: 'Chỉ đạo vượt quá 16 KiB' });
        chunks.push(chunk);
      }
      let body;
      try { body = JSON.parse(Buffer.concat(chunks).toString('utf8')); } catch {
        return json(response, 400, { error: 'JSON không hợp lệ' });
      }
      const detail = monitor.inspect(body?.source || 'antigravity', body?.projectId);
      if (!detail) return json(response, 404, { error: 'Không tìm thấy dự án đang chọn' });
      const action = ['approve', 'changes', 'queue'].includes(body?.action) ? body.action : null;
      const note = typeof body?.note === 'string' ? body.note.trim().slice(0, 1000) : '';
      const ticket = typeof body?.ticket === 'string' ? body.ticket.trim().slice(0, 120) : '';
      if (!action || !note) return json(response, 400, { error: 'Cần chọn hành động và nhập nội dung chỉ đạo' });
      const entry = { ts: new Date().toISOString(), action, ticket, note };
      appendCtoNote(detail.project.directory, entry);
      if (ticket) {
        try {
          const handoffText = `${action === 'approve' ? '[DUYỆT]' : action === 'changes' ? '[YÊU CẦU SỬA]' : '[HÀNG ĐỢI]'} ${note}`;
          appendEvent(detail.project.directory, createEvent({
            repo: detail.project.name, ticket, actor: 'CTO', actorKind: 'human',
            from: 'cto', to: 'architect', handoff: handoffText
          }));
        } catch { /* Keep inbox entry even if ticket scope validation differs. */ }
      }
      publish();
      return json(response, 201, { ok: true, entry });
    }
    if (request.method === 'POST' && route === '/api/register') {
      if (request.headers.origin && request.headers.origin !== origin) {
        return json(response, 403, { error: 'Nguồn gửi khác War Room' });
      }
      if (request.headers['content-type']?.split(';')[0] !== 'application/json') {
        return json(response, 415, { error: 'Cần Content-Type application/json' });
      }
      const chunks = [];
      for await (const chunk of request) chunks.push(chunk);
      let body;
      try { body = JSON.parse(Buffer.concat(chunks).toString('utf8')); } catch {
        return json(response, 400, { error: 'JSON không hợp lệ' });
      }
      if (typeof body?.project !== 'string' || !path.isAbsolute(body.project)) {
        return json(response, 400, { error: 'Cần đường dẫn dự án tuyệt đối' });
      }
      monitor.addJournalProject(body.project);
      return json(response, 200, { ok: true, project: body.project });
    }
    if (request.method === 'POST' && route === '/api/event') {
      if (request.headers.origin && request.headers.origin !== origin) {
        return json(response, 403, { error: 'Nguồn gửi khác War Room' });
      }
      if (request.headers['content-type']?.split(';')[0] !== 'application/json') {
        return json(response, 415, { error: 'Cần Content-Type application/json' });
      }
      let event;
      try {
        event = await parseEvent(request);
      } catch (error) {
        return json(response, 400, { error: error.message });
      }
      appendEvent(project, event);
      publish();
      return json(response, 201, { id: event.id });
    }
    return json(response, 404, { error: 'Không tìm thấy' });
  } catch (error) {
    console.error('War Room:', error.message);
    if (!response.headersSent) json(response, 500, { error: 'Không đọc hoặc ghi được dữ liệu War Room' });
    else response.end();
  }
});

let poll;
let heartbeat;
let watcher;
let stopping = false;
function startWatcher() {
  const directory = path.join(output, 'xskill-war-room');
  const config = path.join(directory, 'codex-session.path');
  if (values['codex-session']) fs.writeFileSync(config, path.resolve(values['codex-session']));
  if (!fs.existsSync(config)) return;
  const source = fs.readFileSync(config, 'utf8').trim();
  if (!source || !fs.existsSync(source)) { console.error('Không tìm thấy session Codex đã chọn'); return; }
  const lock = path.join(directory, 'codex-watcher.pid');
  try { if (fs.existsSync(lock)) { process.kill(Number(fs.readFileSync(lock, 'utf8')), 0); return; } } catch {}
  watcher = spawn(process.execPath, [fileURLToPath(new URL('./watch-codex.mjs', import.meta.url)), '--project', project, '--session', source], { stdio: 'ignore' });
  watcher.on('error', error => console.error('Không khởi động được bộ theo dõi Codex:', error.message));
  watcher.once('exit', () => { watcher = null; if (!stopping) setTimeout(startWatcher, 2000).unref(); });
}

function openBrowser(url) {
  if (!values.open) return;
  const [command, args] = process.platform === 'win32'
    ? ['explorer.exe', [url]] : [process.platform === 'darwin' ? 'open' : 'xdg-open', [url]];
  const browser = spawn(command, args, { stdio: 'ignore' });
  browser.on('error', error => console.error('Không mở được trình duyệt:', error.message));
  browser.unref();
}

async function reuseRunningWarRoom(actualPort) {
  const url = `http://127.0.0.1:${actualPort}`;
  try {
    const check = await fetch(`${url}/api/sources`, { signal: AbortSignal.timeout(800) });
    if (!check.ok) return false;
    await fetch(`${url}/api/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ project }),
      signal: AbortSignal.timeout(800)
    }).catch(() => {});
    ignoreLocalFiles();
    fs.mkdirSync(output, { recursive: true });
    fs.writeFileSync(path.join(output, 'xskill-war-room.url'), url);
    console.log(`XSKILL War Room already running at ${url} (reused for project: ${project})`);
    openBrowser(url);
    return true;
  } catch {
    return false;
  }
}

function listen(actualPort, retries) {
  const onError = async error => {
    server.removeListener('listening', onListening);
    if (error.code === 'EADDRINUSE') {
      if (await reuseRunningWarRoom(actualPort)) return;
      if (retries > 0 && actualPort < 65535) return listen(actualPort + 1, retries - 1);
    }
    throw error;
  };
  function onListening() {
    server.removeListener('error', onError);
    const url = `http://127.0.0.1:${server.address().port}`;
    ignoreLocalFiles();
    startWatcher();
    fs.writeFileSync(path.join(output, 'xskill-war-room.url'), url);
    fs.writeFileSync(path.join(output, 'xskill-war-room.pid'), String(process.pid));
    poll = setInterval(() => {
      if (!clients.size) return;
      try { publish(); } catch (error) { console.error('War Room:', error.message); }
    }, 750).unref();
    heartbeat = setInterval(() => {
      for (const client of clients) client.write(': War Room\n\n');
    }, 15000).unref();
    console.log(`XSKILL War Room running at ${url} (project: ${project})`);
    openBrowser(url);
  }
  server.once('error', onError);
  server.once('listening', onListening);
  server.listen(actualPort, '127.0.0.1');
}

function stop() {
  stopping = true;
  if (watcher) watcher.kill('SIGTERM');
  clearInterval(poll);
  clearInterval(heartbeat);
  for (const client of clients) client.end();
  server.close();
}
process.once('SIGINT', stop);
process.once('SIGTERM', stop);
listen(port, 15);
