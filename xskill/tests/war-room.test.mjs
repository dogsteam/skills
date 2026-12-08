import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { once } from 'node:events';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import { appendEvent, computeWarRoomSignature, createEvent, createStore, demoState } from '../scripts/war-room-state.mjs';

const shaA = 'a'.repeat(40);
const shaB = 'b'.repeat(40);
function project(t) {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'xskill-test-'));
  t.after(() => fs.rmSync(directory, { recursive: true, force: true }));
  return directory;
}

test('separates repo and revisions and requires evidence', t => {
  const directory = project(t);
  const store = createStore(directory, 'Kiểm thử');
  const crm = { repo: 'crm-cto', ticket: 'CTO-001' };
  const portal = { repo: 'portal-cto', ticket: 'CTO-001' };
  const gate = { gate: 'test', gateStatus: 'pass' };
  const evidence = { source: 'CI', evidence: 'https://example.test/run/14' };
  assert.throws(() => createEvent({ ...crm, sha: shaA, ...gate }), /Nguồn kiểm chứng/);
  assert.throws(() => createEvent({ ...crm, sha: shaA, ...gate, ...evidence, evidence: 'javascript:bad' }), /đường dẫn tuyệt đối/);
  const entries = [
    { ...crm, sha: shaA, ...gate, ...evidence },
    { ...crm, sha: shaB, role: 'git-ci', status: 'blocked', task: 'Chờ fixture' },
    { ...portal, sha: shaB, role: 'git-ci', status: 'working', task: 'Kiểm thử Portal' }
  ].map(createEvent);
  for (const event of entries) appendEvent(directory, event);
  const { runs } = store.read();
  assert.equal(runs.length, 3);
  assert.equal(runs.find(run => run.sha === shaA).gates.test.evidence, evidence.evidence);
  assert.equal(runs.find(run => run.repo === crm.repo && run.sha === shaB).gates.test, undefined);
  assert.equal(runs.find(run => run.repo === portal.repo).roles.find(role => role.id === 'git-ci').task, 'Kiểm thử Portal');
});

test('keeps history offline and requires explicit actor and approval evidence', t => {
  const directory = project(t);
  const scope = { repo: 'crm-cto', ticket: 'CTO-001', run: 'test-session', sha: shaA };
  const add = (details, index) => {
    const event = createEvent({ ...scope, ...details });
    event.ts = new Date(1760000000000 + index).toISOString();
    appendEvent(directory, event);
  };
  const owner = { actor: 'dev-A', actorKind: 'agent' };
  add({ ...owner, responsibility: 'owner', role: 'be-dev', loadedSkills: ['bmad-agent-dev'] }, 0);
  add({ ...owner, responsibility: 'reviewer', role: 'reviewer' }, 1);
  add({ actor: 'Owner', actorKind: 'human', responsibility: 'approver' }, 2);
  const proof = { approval: 'approved', source: 'PR review', evidence: 'https://example.test/pr/2' };
  add({ ...proof, actor: 'Another', actorKind: 'human' }, 3);
  add({ ...proof, sha: shaB, actor: 'Owner', actorKind: 'human' }, 4);
  add({ ...proof, actor: 'Owner', actorKind: 'human' }, 5);
  for (let index = 0; index < 81; index++) {
    add({ from: 'be-dev', to: 'qa', handoff: `Bàn giao ${index + 1}` }, index + 6);
  }
  const cli = fileURLToPath(new URL('../scripts/xskill-emit.mjs', import.meta.url));
  execFileSync(process.execPath, [cli, '--project', directory, '--repo', scope.repo, '--ticket', scope.ticket,
    '--run', scope.run, '--role', 'git-ci', '--status', 'waiting', '--task', 'Ghi khi daemon tắt']);
  const [run] = createStore(directory, '').read().runs;
  assert.equal(run.responsibilities.owner.id, run.responsibilities.reviewer.id);
  assert.deepEqual(run.roles.find(role => role.id === 'be-dev').loadedSkills, ['bmad-agent-dev']);
  assert.equal(run.approval.actor.id, 'Owner');
  assert.equal(run.events.filter(event => event.ignored).length, 2);
  assert.equal(run.handoffs.length, 81);
  assert.equal(run.handoffs[0].handoff, 'Bàn giao 1');
  assert.equal(run.handoffs.at(-1).handoff, 'Bàn giao 81');
  assert.equal(run.events.at(-1).task, 'Ghi khi daemon tắt');
  assert.equal(new Set(run.events.map(event => event.id)).size, run.events.length);
});

test('preserves old log and keeps legacy gates unverified', t => {
  const directory = project(t);
  fs.mkdirSync(path.join(directory, 'output'));
  const legacy = { mission: 'Phiên trước', events: [{ type: 'work', message: 'Ghi chú cũ' }], gates: { test: { status: 'pass' } } };
  const filename = path.join(directory, 'output', 'xskill-state.json');
  fs.writeFileSync(filename, JSON.stringify(legacy));
  const store = createStore(directory, '');
  assert.equal(store.read().runs[0].events[0].task, 'Ghi chú cũ');
  assert.equal(store.read().runs[0].gates.test.status, 'unverified');
  assert.notDeepEqual(demoState(), store.read());
  assert.deepEqual(JSON.parse(fs.readFileSync(filename, 'utf8')), legacy);
});

test('serves isolated demo, rejects evidence-free PASS and keeps live history', { timeout: 12000 }, async t => {
  const directory = project(t);
  const socket = net.createServer().listen(0, '127.0.0.1');
  await once(socket, 'listening');
  const { port } = socket.address();
  await new Promise(resolve => socket.close(resolve));
  const entry = fileURLToPath(new URL('../scripts/war-room.mjs', import.meta.url));
  const proc = spawn(process.execPath, [entry, '--project', directory, '--port', String(port)], { stdio: ['ignore', 'pipe', 'inherit'] });
  const stopped = once(proc, 'exit');
  try {
    const [ready] = await Promise.race([once(proc.stdout, 'data'), stopped.then(() => { throw new Error('Server exited'); })]);
    assert.match(String(ready), /War Room running/);
    const base = fs.readFileSync(path.join(directory, 'output', 'xskill-war-room.url'), 'utf8');
    const post = (route, body) => fetch(base + route, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body)
    });
    const get = route => fetch(base + route).then(response => response.json());
    const valid = await post('/api/event', { repo: 'crm-cto', ticket: 'CTO-001', role: 'git-ci', status: 'blocked', task: 'Thiếu fixture' });
    assert.equal(valid.status, 201);
    const before = await get('/api/state');
    assert.equal((await post('/api/event', { repo: 'crm-cto', ticket: 'CTO-001', sha: shaA, gate: 'test', gateStatus: 'pass' })).status, 400);
    const demo = await get('/api/demo');
    assert.equal(demo.mission, 'Mô phỏng');
    assert.equal(demo.frames.length, 10);
    assert.deepEqual(demo.frames.map(frame => frame.runs[0].handoffs.length), [1, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
    assert.equal((await post('/api/reset', {})).status, 404);
    assert.deepEqual(await get('/api/state'), before);
    const health = await get('/api/health');
    assert.equal(health.ok, true);
    assert.equal(health.pid, proc.pid);
    assert.equal(health.signature, computeWarRoomSignature(path.dirname(entry)));
    const asset = await fetch(base + '/war-room.js');
    assert.equal(asset.status, 200);
    assert.match(await asset.text(), /startMonitor/);
    const map = await fetch(base + '/war-room-map.js');
    assert.equal(map.status, 200);
    assert.match(await map.text(), /drawHandoffs/);
  } finally {
    proc.kill();
    await stopped;
  }
});
