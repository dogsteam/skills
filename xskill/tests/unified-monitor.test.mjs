import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { once } from 'node:events';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { readAntigravitySubagentMetadata, readAntigravityTranscript, readArchitectQueues } from '../scripts/war-room-antigravity.mjs';
import { createSourceMonitor } from '../scripts/war-room-sources.mjs';
import { REQUIRED_SKILLS, ensureGlobalMcpConfig } from '../scripts/xskill-apply.mjs';
import { activityStatus, computeTruthDiagnostics, teamSnapshot } from '../ui/war-room-monitor.js';

test('activityStatus distinguishes working, completed, failed, and idle turns', () => {
  assert.deepEqual(activityStatus({ mode: 'tool' }), ['working', 'Đang dùng công cụ']);
  assert.deepEqual(activityStatus({ mode: 'idle', turnStatus: 'completed' }), ['done', 'Hoàn tất lượt']);
  assert.deepEqual(activityStatus({ mode: 'idle', turnStatus: 'failed' }), ['blocked', 'Lượt dừng lỗi']);
  assert.deepEqual(activityStatus({ mode: 'idle' }), ['idle', 'Không có lượt đang chạy']);
});

test('teamSnapshot merges live subagents into XSkill office rooms and preserves journal seats', () => {
  const detail = {
    project: { id: 'p1', name: 'crm-cto', directory: '/tmp/crm-cto' },
    sessions: [],
    workingTree: [],
    members: [
      { id: 'root-1', name: 'Kiến trúc sư trưởng', roleHint: 'architect', parent: null, mode: 'processing', updatedAt: '2026-12-04T01:00:00Z', title: 'Điều phối CRM', update: 'Đang gom kết quả QA' },
      { id: 'sub-dev', name: 'Pauli', roleHint: 'portal_speed_dev', parent: 'root-1', mode: 'tool', operation: 'Đang sửa tệp', updatedAt: '2026-12-04T01:01:00Z', update: 'Tối ưu truy vấn Portal', files: ['src/portal.ts'] },
      { id: 'sub-qa', name: 'Einstein', roleHint: 'mutation_qa', parent: 'root-1', mode: 'idle', turnStatus: 'completed', updatedAt: '2026-12-04T01:02:00Z', update: 'Portal A đạt rà soát phạm vi' },
      { id: 'sub-vitest', name: 'Curie', roleHint: 'qa-vitest', parent: 'root-1', mode: 'tool', updatedAt: '2026-12-04T01:03:00Z', update: 'Chạy Vitest' }
    ],
    runs: [{
      id: 'run-1', repo: 'crm-cto', ticket: 'CTO-005', run: 'r1', mission: 'Tối ưu Portal', updatedAt: '2026-12-04T00:59:00Z',
      roles: [
        { id: 'cto', name: 'CTO', status: 'unassigned', files: [], loadedSkills: [], suggestedSkills: [] },
        { id: 'architect', name: 'KTS trưởng', status: 'done', task: 'Giao việc', files: [], loadedSkills: [], suggestedSkills: [] },
        { id: 'qa-vitest', name: 'QA Vitest', status: 'working', task: 'Kiểm unit', files: [], loadedSkills: [], suggestedSkills: [] }
      ],
      handoffs: [{ id: 'h1', from: 'cto', to: 'architect', ts: '2026-12-04T00:50:00Z', handoff: 'Tối ưu tốc độ Portal' }],
      events: [], requiredRoles: ['architect', 'qa-vitest'], gates: {}, responsibilities: {}, approval: null
    }]
  };

  const snap = teamSnapshot(detail, { now: Date.parse('2026-12-04T01:10:00Z') });
  const [run] = snap.runs;
  const arch = run.roles.find(r => r.id === 'architect');
  const vitest = run.roles.find(r => r.id === 'qa-vitest');
  const pauli = run.roles.find(r => r.id === 'sub-dev');
  const einstein = run.roles.find(r => r.id === 'sub-qa');

  assert.equal(arch.live.id, 'root-1');
  assert.equal(vitest.live.id, 'sub-vitest');
  assert.equal(pauli.name, 'Pauli · portal_speed_dev');
  assert.equal(pauli.room, 'development');
  assert.equal(einstein.name, 'Einstein · mutation_qa');
  assert.equal(einstein.room, 'quality');
  assert.equal(einstein.status, 'done');
  assert.equal(run.handoffs.length, 4);
  assert.ok(run.handoffs.some(h => h.from === 'architect' && h.to === 'sub-dev' && h.ts === '2026-12-04T01:01:00Z'));
  assert.ok(run.handoffs.some(h => h.from === 'architect' && h.to === 'qa-vitest'));
});

test('teamSnapshot disambiguates duplicate unassigned subagents and populates native events', () => {
  const detail = {
    project: { id: 'p2', name: 'BaoHiemOto', directory: '/tmp/bho' },
    sessions: [],
    workingTree: [],
    members: [
      { id: 'r1', name: 'Kiến trúc sư trưởng', roleHint: 'architect', parent: null, mode: 'processing', updatedAt: '2026-12-04T02:00:00Z', title: 'Phân tích repo' },
      { id: 'c1', name: 'research', roleHint: null, parent: 'r1', mode: 'idle', updatedAt: '2026-12-04T02:01:00Z', title: '' },
      { id: 'c2', name: 'research', roleHint: null, parent: 'r1', mode: 'idle', updatedAt: '2026-12-04T02:02:00Z', title: '' }
    ],
    runs: []
  };

  const [run] = teamSnapshot(detail, { now: Date.parse('2026-12-04T02:10:00Z') }).runs;
  assert.equal(run.nativeTeam, true);
  assert.equal(run.updatedAt, '2026-12-04T02:00:00Z');
  assert.deepEqual(run.roles.filter(r => r.room === 'unassigned').map(r => r.name), ['research', 'research (2)']);
  assert.equal(run.handoffs.length, 2);
  assert.ok(run.events.length >= 5);
});

test('teamSnapshot binds prefixed subagent names (independent-reviewer, portal-qa-vitest) onto standard seats without duplicating desks', () => {
  const detail = {
    project: { id: 'p3', name: 'BaoHiemOto', directory: '/tmp/bho' },
    sessions: [],
    workingTree: [],
    members: [
      { id: 'r1', name: 'Kiến trúc sư trưởng', roleHint: 'architect', parent: null, mode: 'processing', updatedAt: '2026-12-04T04:00:00Z' },
      { id: 'm1', name: 'independent-reviewer', roleHint: null, parent: 'r1', mode: 'idle', updatedAt: '2026-12-04T04:07:00Z' },
      { id: 'm2', name: 'portal-qa-vitest', roleHint: null, parent: 'r1', mode: 'idle', updatedAt: '2026-12-04T03:43:00Z' },
      { id: 'm3', name: 'portal-qa-playwright', roleHint: null, parent: 'r1', mode: 'idle', updatedAt: '2026-12-04T03:37:00Z' }
    ],
    runs: [{
      id: 'run-bho', repo: 'crm-cto', ticket: 'CTO-001', run: 'sha1', mission: '', updatedAt: '2026-12-04T04:07:00Z',
      roles: [
        { id: 'cto', name: 'CTO', status: 'unassigned', files: [], loadedSkills: [], suggestedSkills: [] },
        { id: 'architect', name: 'KTS trưởng', status: 'working', files: [], loadedSkills: [], suggestedSkills: [] },
        { id: 'reviewer', name: 'Rà soát', status: 'working', task: 'Review diff', files: [], loadedSkills: [], suggestedSkills: [] },
        { id: 'qa-vitest', name: 'QA Vitest', status: 'unassigned', files: [], loadedSkills: [], suggestedSkills: [] },
        { id: 'qa-playwright', name: 'QA Playwright', status: 'unassigned', files: [], loadedSkills: [], suggestedSkills: [] }
      ],
      handoffs: [], events: [], requiredRoles: [], gates: {}, responsibilities: {}, approval: null
    }]
  };

  const [run] = teamSnapshot(detail, { now: Date.parse('2026-12-04T02:10:00Z') }).runs;
  assert.equal(run.roles.length, 5);
  assert.equal(run.roles.find(r => r.id === 'reviewer').live.name, 'independent-reviewer');
  assert.equal(run.roles.find(r => r.id === 'qa-vitest').live.name, 'portal-qa-vitest');
  assert.equal(run.roles.find(r => r.id === 'qa-playwright').live.name, 'portal-qa-playwright');
});

test('teamSnapshot hides stale idle subagents (>6h) by default and exposes staleSubagentCount', () => {
  const now = Date.parse('2026-12-04T12:00:00Z');
  const detail = {
    project: { id: 'p4', name: 'BaoHiemOto', directory: '/tmp/bho' },
    sessions: [],
    workingTree: [],
    members: [
      { id: 'r1', name: 'Kiến trúc sư trưởng', roleHint: 'architect', parent: null, mode: 'processing', updatedAt: '2026-12-04T11:59:00Z' },
      { id: 'old-1', name: 'research', roleHint: null, parent: 'r1', mode: 'idle', updatedAt: '2026-12-02T08:00:00Z' },
      { id: 'fresh-1', name: 'cto-worker-dev', roleHint: null, parent: 'r1', mode: 'idle', updatedAt: '2026-12-04T11:30:00Z' }
    ],
    runs: []
  };

  const hidden = teamSnapshot(detail, { includeStale: false, now });
  assert.equal(hidden.staleSubagentCount, 1);
  assert.ok(!hidden.runs[0].roles.some(r => r.id === 'old-1'));
  assert.ok(hidden.runs[0].roles.some(r => r.id === 'fresh-1'));

  const shown = teamSnapshot(detail, { includeStale: true, now });
  assert.ok(shown.runs[0].roles.some(r => r.id === 'old-1'));
});

test('readAntigravityTranscript extracts topic, tool summaries, test pass/fail, and hides raw command secrets', t => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ag-tr-'));
  t.after(() => fs.rmSync(tmp, { recursive: true, force: true }));
  const sid = '11111111-2222-3333-4444-555555555555';
  const logDir = path.join(tmp, 'antigravity', 'brain', sid, '.system_generated', 'logs');
  fs.mkdirSync(logDir, { recursive: true });
  const lines = [
    { step_index: 1, type: 'USER_INPUT', status: 'DONE', created_at: '2026-12-04T05:00:00Z', content: '<USER_REQUEST>\nSửa lỗi thanh toán PR #9\n</USER_REQUEST>' },
    { step_index: 2, type: 'PLANNER_RESPONSE', status: 'DONE', created_at: '2026-12-04T05:01:00Z', content: '', tool_calls: [
      { name: 'edit_file', args: { Path: '"/repo/src/pay.ts"' } },
      { name: 'run_command', args: { CommandLine: '"SECRET_TOKEN=xyz123 npm test"', toolSummary: '"Run unit tests"' } },
      { name: 'invoke_subagent', args: { Role: '"QA Reviewer"', Prompt: '"Kiểm tra PR #9"' } }
    ] },
    { step_index: 3, type: 'GENERIC', status: 'DONE', created_at: '2026-12-04T05:01:02Z', content: 'Made 1 replacement' },
    { step_index: 4, type: 'GENERIC', status: 'DONE', created_at: '2026-12-04T05:01:10Z', content: 'Command exited with code 0.' },
    { step_index: 5, type: 'GENERIC', status: 'DONE', created_at: '2026-12-04T05:01:12Z', content: '{"conversationId": "aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee"}' },
    { step_index: 6, type: 'PLANNER_RESPONSE', status: 'DONE', created_at: '2026-12-04T05:01:20Z', content: 'Đã chạy test PASS 100%.' }
  ];
  fs.writeFileSync(path.join(logDir, 'transcript.jsonl'), lines.map(l => JSON.stringify(l)).join('\n'));

  const tr = readAntigravityTranscript(tmp, sid);
  assert.equal(tr.currentTopic, 'Sửa lỗi thanh toán PR #9');
  assert.equal(tr.update, 'Đã chạy test PASS 100%.');
  assert.equal(tr.lastEditAt, '2026-12-04T05:01:00Z');
  assert.equal(tr.lastTestPassAt, '2026-12-04T05:01:10Z');
  assert.deepEqual(tr.files, ['/repo/src/pay.ts']);
  assert.equal(tr.spawnedRoles.get('aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee').role, 'QA Reviewer');
  assert.ok(!JSON.stringify(tr).includes('xyz123'));
});

test('computeTruthDiagnostics flags untested edits andreadArchitectQueues parses queue.md', t => {
  const diagBad = computeTruthDiagnostics({
    workingTree: ['src/pay.ts'],
    members: [
      { id: 'r1', name: 'Kiến trúc sư trưởng', mode: 'idle', lastEditAt: '2026-12-04T05:10:00Z', lastTestPassAt: '2026-12-04T05:01:00Z', update: 'Đã xong và PASS', files: ['src/pay.ts'] }
    ]
  }, null);
  assert.ok(diagBad.alerts.some(a => a.level === 'crit' && a.text.includes('chưa thấy lệnh kiểm thử')));
  assert.ok(diagBad.alerts.some(a => a.level === 'warn' && a.text.includes('Reviewer / QA độc lập')));

  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ag-q-'));
  t.after(() => fs.rmSync(tmp, { recursive: true, force: true }));
  const qDir = path.join(tmp, 'proj-1');
  fs.mkdirSync(qDir, { recursive: true });
  fs.writeFileSync(path.join(qDir, 'queue.md'), '# Hàng đợi · Demo\nGốc: `/my/proj`\n\n| Ticket | Trạng thái | Người nhận | Ghi chú |\n| --- | --- | --- | --- |\n| T-01 | chờ CI | dev-1 | Đã sửa |\n');
  const queues = readArchitectQueues('/my/proj', tmp);
  assert.equal(queues.length, 1);
  assert.equal(queues[0].items[0].ticket, 'T-01');
});

test('xskill-apply starts background War Room daemon, updates git exclude, and reuses single port across projects', { timeout: 12000 }, async t => {
  const projA = fs.mkdtempSync(path.join(os.tmpdir(), 'xapply-a-'));
  const projB = fs.mkdtempSync(path.join(os.tmpdir(), 'xapply-b-'));
  fs.mkdirSync(path.join(projA, '.git', 'info'), { recursive: true });
  t.after(() => {
    try {
      const pid = Number(fs.readFileSync(path.join(projA, 'output', 'xskill-war-room.pid'), 'utf8'));
      if (pid) process.kill(pid, 'SIGTERM');
    } catch {}
    fs.rmSync(projA, { recursive: true, force: true });
    fs.rmSync(projB, { recursive: true, force: true });
  });

  const sock = net.createServer().listen(0, '127.0.0.1');
  await once(sock, 'listening');
  const { port } = sock.address();
  await new Promise(resolve => sock.close(resolve));

  const applyScript = fileURLToPath(new URL('../scripts/xskill-apply.mjs', import.meta.url));
  const emptySkills = fs.mkdtempSync(path.join(os.tmpdir(), 'xapply-skills-'));
  t.after(() => fs.rmSync(emptySkills, { recursive: true, force: true }));

  const out1 = execFileSync(process.execPath, [applyScript, '--project', projA, '--port', String(port), '--no-open', '--skip-sync', '--skills-dir', emptySkills], { encoding: 'utf8' });
  assert.match(out1, /khởi chạy nền War Room/);
  assert.match(fs.readFileSync(path.join(projA, '.git', 'info', 'exclude'), 'utf8'), /xskill-war-room/);

  const out2 = execFileSync(process.execPath, [applyScript, '--project', projB, '--port', String(port), '--no-open', '--skip-sync', '--skills-dir', emptySkills], { encoding: 'utf8' });
  assert.match(out2, /gắn dự án vào War Room đang chạy nền/);
  assert.equal(fs.readFileSync(path.join(projB, 'output', 'xskill-war-room.url'), 'utf8'), `http://127.0.0.1:${port}`);
});

test('ensureGlobalMcpConfig adds context7 safely without removing existing MCP servers', t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'xskill-mcp-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const mcpFile = path.join(dir, 'mcp_config.json');
  fs.writeFileSync(mcpFile, JSON.stringify({ mcpServers: { custom: { command: 'echo' } } }));

  assert.equal(ensureGlobalMcpConfig(mcpFile), true);
  const updated = JSON.parse(fs.readFileSync(mcpFile, 'utf8'));
  assert.equal(updated.mcpServers.custom.command, 'echo');
  assert.equal(updated.mcpServers.context7.url, 'https://mcp.context7.com/mcp');
  assert.equal(ensureGlobalMcpConfig(mcpFile), false);
});

test('readAntigravitySubagentMetadata and createSourceMonitor attach run_workflow workers missing parent_conversation_id', t => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'ag-wf-'));
  const projDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ag-wf-proj-'));
  t.after(() => {
    fs.rmSync(home, { recursive: true, force: true });
    fs.rmSync(projDir, { recursive: true, force: true });
  });

  const rootId = 'root-1111-2222-3333-444444444444';
  const filler0 = 'f0000000-1111-2222-3333-444444444440';
  const filler1 = 'f1111111-1111-2222-3333-444444444441';
  const checker0 = 'c0000000-1111-2222-3333-444444444442';

  const agDir = path.join(home, 'antigravity');
  const brainDir = path.join(agDir, 'brain');
  const rootSys = path.join(brainDir, rootId, '.system_generated');
  fs.mkdirSync(path.join(rootSys, 'tasks'), { recursive: true });
  fs.mkdirSync(path.join(rootSys, 'subagents'), { recursive: true });
  const taskLog = path.join(rootSys, 'tasks', 'task-456.log');
  fs.writeFileSync(taskLog, [
    '- [phase] Parallel Shards',
    `- [agent:clinical-kb-filler] Filler-0: running (${filler0})`,
    `- [agent:clinical-kb-filler] Filler-1: done (${filler1}): {"ok":true}`,
    `- [agent:clinical-kb-qa] Checker-0: running (${checker0})`
  ].join('\n'));

  const db = new DatabaseSync(path.join(agDir, 'conversation_summaries.db'));
  db.exec(`CREATE TABLE conversation_summaries (
    conversation_id TEXT PRIMARY KEY,
    title TEXT,
    workspace_uris TEXT,
    parent_conversation_id TEXT,
    agent_name TEXT,
    status TEXT,
    not_fully_idle INTEGER,
    killed INTEGER,
    last_modified_time TEXT
  )`);
  const uriJson = JSON.stringify([pathToFileURL(projDir).href]);
  const insert = db.prepare(`INSERT INTO conversation_summaries VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`);
  insert.run(rootId, 'Chủ đề 12 luồng', uriJson, '', '', 'CASCADE_RUN_STATUS_IDLE', 1, 0, '2026-12-14 09:12:34+00:00');
  insert.run(filler0, '', uriJson, '', 'clinical-kb-filler', 'CASCADE_RUN_STATUS_RUNNING', 1, 0, '0001-01-01 00:00:00+00:00');
  insert.run(filler1, '', uriJson, '', 'clinical-kb-filler', 'CASCADE_RUN_STATUS_IDLE', 0, 0, '2026-12-14 09:15:00+00:00');
  // Deliberately omit checker0 from SQLite to also test pre-flush workflow visibility.
  db.close();

  const meta = readAntigravitySubagentMetadata(home, [rootId]);
  assert.equal(meta.get(filler0)?.role, 'Filler-0');
  assert.equal(meta.get(filler1)?.state, 'done');
  assert.equal(meta.get(checker0)?.typeName, 'clinical-kb-qa');

  const monitor = createSourceMonitor({ codex: path.join(home, 'codex-missing'), antigravity: home });
  const sources = monitor.list();
  const agSource = sources.find(s => s.id === 'antigravity');
  assert.equal(agSource.projects.length, 1);

  const detail = monitor.inspect('antigravity', agSource.projects[0].id);
  assert.equal(detail.sessions.length, 1);
  assert.equal(detail.members.length, 4);
  assert.equal(detail.members.find(m => m.id === filler0)?.roleHint, 'Filler-0');
  assert.equal(detail.members.find(m => m.id === filler0)?.mode, 'processing');
  assert.equal(detail.members.find(m => m.id === filler1)?.mode, 'idle');
  assert.equal(detail.members.find(m => m.id === checker0)?.roleHint, 'Checker-0');
});

test('every skill listed in REQUIRED_SKILLS exists in repo with valid SKILL.md frontmatter', () => {
  const repoRoot = fileURLToPath(new URL('../..', import.meta.url));
  assert.ok(REQUIRED_SKILLS.includes('overnight-experiment-xskill'));
  assert.ok(REQUIRED_SKILLS.includes('project-wiki-xskill'));
  assert.ok(REQUIRED_SKILLS.includes('security-and-skill-audit-xskill'));
  assert.ok(REQUIRED_SKILLS.includes('ui-fidelity-craft-xskill'));
  for (const name of REQUIRED_SKILLS) {
    const file = path.join(repoRoot, name, 'SKILL.md');
    assert.ok(fs.existsSync(file), `Missing SKILL.md for ${name}`);
    const content = fs.readFileSync(file, 'utf8');
    assert.match(content, new RegExp(`^---[\\s\\S]*?\\bname:\\s*${name}\\b[\\s\\S]*?\\bdescription:\\s*\\S[\\s\\S]*?---`), `Invalid frontmatter for ${name}`);
  }
});
