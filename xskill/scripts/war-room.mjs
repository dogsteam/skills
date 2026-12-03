#!/usr/bin/env node
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawn } from 'node:child_process';
import { parseArgs } from 'node:util';
import { appendEvent, createEvent, createStore, demoState } from './war-room-state.mjs';

const { values } = parseArgs({ options: {
  project: { type: 'string', default: process.cwd() },
  port: { type: 'string', default: '4399' },
  mission: { type: 'string', default: '' },
  open: { type: 'boolean' }
} });
const project = path.resolve(values.project);
const port = Number(values.port);
if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('Cổng War Room không hợp lệ');

const uiDirectory = fileURLToPath(new URL('../ui/', import.meta.url));
const assets = new Map([
  ['/', ['index.html', 'text/html; charset=utf-8']],
  ['/war-room.css', ['war-room.css', 'text/css; charset=utf-8']],
  ['/war-room.js', ['war-room.js', 'text/javascript; charset=utf-8']],
  ['/war-room-map.js', ['war-room-map.js', 'text/javascript; charset=utf-8']]
]);
const store = createStore(project, values.mission);
const output = path.join(project, 'output');
const clients = new Set();
let published;

function ignoreLocalFiles() {
  const exclude = path.join(project, '.git', 'info', 'exclude');
  if (!fs.existsSync(path.dirname(exclude))) return;
  const entries = ['/output/xskill-war-room/', '/output/xskill-war-room.url', '/output/xskill-war-room.pid'];
  const current = fs.existsSync(exclude) ? fs.readFileSync(exclude, 'utf8') : '';
  const missing = entries.filter(entry => !current.split(/\r?\n/).includes(entry));
  if (missing.length) fs.appendFileSync(exclude, `\n# XSkill War Room\n${missing.join('\n')}\n`);
}

function frame(state) {
  return `data: ${JSON.stringify(state)}\n\n`;
}

function publish() {
  const state = store.read();
  if (state !== published) {
    published = state;
    const message = frame(state);
    for (const client of clients) client.write(message);
  }
  return state;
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
    const route = new URL(request.url, origin).pathname;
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
    if (request.method === 'GET' && route === '/api/state') return json(response, 200, publish());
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
function listen(actualPort, retries) {
  const onError = error => {
    server.removeListener('listening', onListening);
    if (error.code === 'EADDRINUSE' && retries > 0 && actualPort < 65535) return listen(actualPort + 1, retries - 1);
    throw error;
  };
  function onListening() {
    server.removeListener('error', onError);
    const url = `http://127.0.0.1:${server.address().port}`;
    ignoreLocalFiles();
    fs.writeFileSync(path.join(output, 'xskill-war-room.url'), url);
    fs.writeFileSync(path.join(output, 'xskill-war-room.pid'), String(process.pid));
    poll = setInterval(() => {
      try { publish(); } catch (error) { console.error('War Room:', error.message); }
    }, 750).unref();
    heartbeat = setInterval(() => {
      for (const client of clients) client.write(': War Room\n\n');
    }, 15000).unref();
    console.log(`XSKILL War Room running at ${url} (project: ${project})`);
    if (values.open) {
      const [command, args] = process.platform === 'win32'
        ? ['explorer.exe', [url]] : [process.platform === 'darwin' ? 'open' : 'xdg-open', [url]];
      const browser = spawn(command, args, { stdio: 'ignore' });
      browser.on('error', error => console.error('Không mở được trình duyệt:', error.message));
      browser.unref();
    }
  }
  server.once('error', onError);
  server.once('listening', onListening);
  server.listen(actualPort, '127.0.0.1');
}

function stop() {
  clearInterval(poll);
  clearInterval(heartbeat);
  for (const client of clients) client.end();
  server.close();
}
process.once('SIGINT', stop);
process.once('SIGTERM', stop);
listen(port, 15);
