import fs from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';

const roleGroups = {
  'Kế hoạch và thiết kế': {
    pm: ['PM', 'bmad-agent-pm'],
    po: ['PO', 'bmad-agent-po'],
    architect: ['Kiến trúc', 'bmad-agent-architect'],
    ux: ['Thiết kế UX', 'bmad-agent-ux-designer']
  },
  'Thực hiện': {
    'be-dev': ['Backend', 'bmad-agent-dev', 'self-healing-loop-xskill'],
    'fe-dev': ['Frontend', 'bmad-agent-dev', 'impeccable']
  },
  'Bảo mật và QA': {
    reviewer: ['Rà soát', 'bmad-code-review'],
    qa: ['QA / E2E', 'bmad-qa-generate-e2e-tests']
  },
  'Git và phát hành': {
    'git-ci': ['Git / CI', 'gh-fix-ci'],
    deploy: ['Phát hành', 'build-deploy-xskill'],
    secretary: ['Nghiệm thu', 'anti-hallucination-audit']
  }
};

const roles = Object.entries(roleGroups).flatMap(([group, entries]) =>
  Object.entries(entries).map(([id, [name, ...suggestedSkills]]) => ({ id, name, group, suggestedSkills }))
);
const roleIds = roles.map(role => role.id);
const gateIds = ['diff', 'build', 'test', 'security'];
const roleStatuses = ['unassigned', 'idle', 'working', 'done', 'waiting', 'blocked'];

function choice(value, options, field) {
  if (!options.includes(value)) throw new Error(`${field} không hợp lệ`);
  return value;
}

function valueOf(value, field, { required = false, limit = 4000 } = {}) {
  if (value === undefined && !required) return undefined;
  if (typeof value !== 'string' || !value.trim() || value.length > limit) {
    throw new Error(`${field} phải là chuỗi từ 1 đến ${limit} ký tự`);
  }
  return value.trim();
}

function strings(values, field) {
  if (!Array.isArray(values) || values.length > 50) throw new Error(`${field} phải là danh sách tối đa 50 mục`);
  return [...new Set(values.map(value => valueOf(value, field, { required: true, limit: 1000 })))];
}

function label(value, field) {
  return valueOf(value, field, { limit: 160 });
}

export function createEvent(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new Error('Sự kiện phải là một object');
  const { repo, ticket, run, sha, role, status, actor, actorKind, responsibility, requiredRoles,
    loadedSkills, files, from, to, handoff, mission, task, gate, gateStatus, evidence, source, note, approval, phase,
    platform, session } = input;
  if (Boolean(repo) !== Boolean(ticket) || (run && !repo) || (sha && !repo)) {
    throw new Error('Cần --repo và --ticket khi khai phiên hoặc SHA');
  }
  if (sha !== undefined && (typeof sha !== 'string' || !/^[a-f\d]{40}$/i.test(sha))) {
    throw new Error('--sha phải là SHA Git đủ 40 ký tự');
  }
  if ((platform !== undefined || session !== undefined) && (!platform || !session || !repo)) {
    throw new Error('Cần --platform, --session, --repo và --ticket để gắn nhật ký với phiên');
  }

  const event = {
    id: randomUUID(),
    ts: new Date().toISOString(),
    repo: label(repo, 'Repo'),
    ticket: label(ticket, 'Ticket'),
    run: label(run, 'Phiên') ?? sha?.toLowerCase() ?? (repo ? 'work' : undefined),
    sha: sha?.toLowerCase(),
    platform: platform === undefined ? undefined : choice(platform, ['codex', 'antigravity'], 'Nền tảng'),
    session: label(session, 'ID phiên nguồn'),
    mission: valueOf(mission, 'Mục tiêu'),
    task: valueOf(task, 'Công việc'),
    phase: phase === undefined ? undefined : choice(phase, ['intake', 'analysis', 'assignment', 'execution', 'verification', 'summary'], 'Bước công việc'),
    note: valueOf(note, 'Ghi chú')
  };

  if (actor !== undefined || actorKind !== undefined) {
    event.actor = {
      id: valueOf(actor, 'Người thực hiện', { required: true, limit: 160 }),
      kind: choice(actorKind, ['agent', 'human', 'ci'], 'Loại người thực hiện')
    };
  }
  if (responsibility !== undefined) {
    if (!event.actor || !repo) throw new Error('Phân công cần repo, ticket và người thực hiện');
    event.responsibility = choice(responsibility, ['owner', 'reviewer', 'approver'], 'Trách nhiệm');
    if (responsibility === 'approver' && actorKind !== 'human') throw new Error('Người duyệt phải là người thật');
  }
  if (requiredRoles !== undefined) {
    if (!repo) throw new Error('Cần repo và ticket để khai vai trò bắt buộc');
    event.requiredRoles = strings(requiredRoles, 'Vai trò bắt buộc').map(id => choice(id, roleIds, 'Vai trò'));
  }
  if (role !== undefined) {
    event.role = choice(role, roleIds, 'Vai trò');
    event.status = choice(status ?? 'working', roleStatuses, 'Trạng thái');
    if (loadedSkills !== undefined) {
      if (!event.actor) throw new Error('Ghi kỹ năng đã nạp cần biết người thực hiện');
      event.loadedSkills = strings(loadedSkills, 'Kỹ năng đã nạp');
    }
    if (files !== undefined) event.files = strings(files, 'Tệp');
  } else if (status !== undefined || files !== undefined || loadedSkills !== undefined) {
    throw new Error('Trạng thái, tệp và kỹ năng cần --role');
  }
  if (from !== undefined || to !== undefined || handoff !== undefined) {
    event.from = choice(from, roleIds, 'Bên giao');
    event.to = choice(to, roleIds, 'Bên nhận');
    event.handoff = valueOf(handoff, 'Nội dung bàn giao', { required: true });
  }
  if (gate !== undefined || gateStatus !== undefined || approval !== undefined) {
    if (!event.repo || !event.ticket || !event.sha) throw new Error('Kiểm chứng và phê duyệt cần repo, ticket và SHA');
    event.source = valueOf(source, 'Nguồn kiểm chứng', { required: true, limit: 160 });
    event.evidence = valueOf(evidence, 'Đường dẫn bằng chứng', { required: true, limit: 2000 });
    if (/^https?:\/\//i.test(event.evidence)) {
      let url;
      try { url = new URL(event.evidence); } catch { throw new Error('URL bằng chứng không hợp lệ'); }
      if (url.username || url.password) throw new Error('URL bằng chứng không được chứa thông tin đăng nhập');
    } else if (!path.posix.isAbsolute(event.evidence) && !path.win32.isAbsolute(event.evidence)) {
      throw new Error('Bằng chứng phải là URL HTTP(S) hoặc đường dẫn tuyệt đối');
    }
    if (gate !== undefined || gateStatus !== undefined) {
      event.gate = choice(gate, gateIds, 'Cổng kiểm chứng');
      event.gateStatus = choice(gateStatus, ['pass', 'fail'], 'Kết quả kiểm chứng');
    }
    if (approval !== undefined) {
      if (actorKind !== 'human') throw new Error('Phê duyệt cần người thật');
      event.approval = choice(approval, ['approved', 'changes-requested'], 'Quyết định');
    }
  }
  if (['intake', 'analysis', 'summary'].includes(event.phase) && event.role !== 'architect') {
    throw new Error('Bước nhận việc, phân tích và tổng hợp cần vai trò architect');
  }
  if (event.phase === 'assignment' && (!event.handoff || event.from !== 'architect')) {
    throw new Error('Phân công cần bàn giao từ architect');
  }
  if (!event.role && !event.handoff && !event.gate && !event.mission && !event.approval && !event.responsibility &&
      !event.requiredRoles && !event.task) throw new Error('Chưa có nội dung cập nhật');
  return event;
}

function scopeId(event) {
  if (!event.repo) return 'legacy';
  const scope = [event.repo, event.ticket, event.run];
  if (event.platform && event.session) scope.push(event.platform, event.session);
  return JSON.stringify(scope);
}

function createRun({ id, repo = null, ticket = null, run = null, mission = '', ts = null }) {
  return {
    id, repo, ticket, run, mission, updatedAt: ts, sha: null, roles: roles.map(role => ({
      ...role, status: 'unassigned', task: '', files: [], loadedSkills: [], actor: null
    })),
    requiredRoles: [], responsibilities: {}, gates: {}, approval: null, events: [], handoffs: []
  };
}

function importLegacy(legacy) {
  if (!legacy || /^Mô phỏng luồng phối hợp full-team xskill/.test(legacy.mission ?? '')) return null;
  const run = createRun({ id: 'legacy', mission: legacy.mission, ts: legacy.updatedAt });
  for (const role of run.roles) {
    const old = legacy.roles?.find(item => item.id === role.id);
    if (old) Object.assign(role, { status: old.status, task: old.task, files: old.files ?? [] });
  }
  run.events = (legacy.events ?? []).map((event, index) => ({
    ...event, id: `legacy-event-${index}`, task: event.type === 'handoff' ? undefined : event.message,
    handoff: event.type === 'handoff' ? event.message : undefined, role: event.from
  }));
  run.handoffs = (legacy.handoffs ?? []).map((event, index) => ({
    ...event, id: `legacy-handoff-${index}`, handoff: event.message
  }));
  for (const gate of gateIds) {
    const old = legacy.gates?.[gate];
    if (old?.status === 'pass' || old?.status === 'fail') run.gates[gate] = { status: 'unverified', note: old.note };
  }
  return run;
}

function verification(event) {
  return { sha: event.sha, evidence: event.evidence, source: event.source, note: event.note, ts: event.ts };
}

function applyEvent(run, event) {
  if (event.sha && run.sha && event.sha !== run.sha) {
    return { ...event, ignored: 'Phiên đã gắn với SHA khác. Tạo phiên mới để kiểm chứng SHA mới.' };
  }
  if (event.sha) run.sha = event.sha;
  if (event.mission) run.mission = event.mission;
  if (event.requiredRoles) run.requiredRoles = event.requiredRoles;
  if (event.responsibility) {
    if (event.responsibility === 'approver' && run.responsibilities.approver?.id !== event.actor.id) run.approval = null;
    run.responsibilities[event.responsibility] = event.actor;
  }
  if (event.role) {
    const role = run.roles.find(({ id }) => id === event.role);
    if (event.actor && (role.actor?.id !== event.actor.id || role.actor?.kind !== event.actor.kind)) {
      role.loadedSkills = [];
      role.files = [];
      role.task = '';
    }
    role.status = event.status;
    if (event.actor) role.actor = event.actor;
    if (event.task) role.task = event.task;
    if (event.files) role.files = event.files;
    if (event.loadedSkills) role.loadedSkills = event.loadedSkills;
  }
  if (event.handoff) run.handoffs.push(event);
  if (event.gate) run.gates[event.gate] = { ...verification(event), status: event.gateStatus };
  if (event.approval) {
    if (run.responsibilities.approver?.id !== event.actor.id) {
      return { ...event, ignored: 'Người gửi chưa được phân công duyệt ticket này' };
    }
    run.approval = { ...verification(event), status: event.approval, actor: event.actor };
  }
  return event;
}

export function projectState({ project, mission, legacy, events }) {
  const old = importLegacy(legacy);
  const runs = new Map(old ? [[old.id, old]] : []);
  for (const event of events) {
    const id = scopeId(event);
    if (!runs.has(id)) runs.set(id, createRun({ ...event, id }));
    const run = runs.get(id);
    run.events.push(applyEvent(run, event));
    run.updatedAt = event.ts;
  }
  const ordered = [...runs.values()].sort((a, b) => (b.updatedAt ?? '').localeCompare(a.updatedAt ?? ''));
  return { project, mission, runs: ordered };
}

export function storePath(project) {
  return path.join(project, 'output', 'xskill-war-room', 'events');
}

export function appendEvent(project, event) {
  const directory = storePath(project);
  fs.mkdirSync(directory, { recursive: true });
  const filename = `${event.ts.replace(/[:.]/g, '-')}-${event.id}.json`;
  const temporary = path.join(directory, `.${filename}.tmp`);
  const target = path.join(directory, filename);
  fs.writeFileSync(temporary, JSON.stringify(event), { flag: 'wx' });
  fs.renameSync(temporary, target);
  if (event.phase === 'intake' && event.repo && event.ticket) {
    const context = path.join(project, 'output', 'xskill-war-room', 'current-context.json');
    const temp = context + '.tmp';
    fs.writeFileSync(temp, JSON.stringify({ repo: event.repo, ticket: event.ticket, run: event.run, sha: event.sha }));
    fs.renameSync(temp, context);
  }
  return event;
}

export function createStore(project, mission) {
  const directory = storePath(project);
  const legacyPath = path.join(project, 'output', 'xskill-state.json');
  const legacy = fs.existsSync(legacyPath) ? JSON.parse(fs.readFileSync(legacyPath, 'utf8')) : null;
  const loaded = new Map();
  let snapshot;
  function read() {
    const filenames = fs.readdirSync(directory).filter(name => name.endsWith('.json')).sort();
    if (!snapshot || filenames.length !== loaded.size || filenames.some(name => !loaded.has(name))) {
      for (const name of filenames) {
        if (!loaded.has(name)) loaded.set(name, JSON.parse(fs.readFileSync(path.join(directory, name), 'utf8')));
      }
      const present = new Set(filenames);
      for (const name of loaded.keys()) if (!present.has(name)) loaded.delete(name);
      snapshot = projectState({
        project: path.basename(project), mission, legacy, events: filenames.map(name => loaded.get(name))
      });
    }
    return snapshot;
  }
  fs.mkdirSync(directory, { recursive: true });
  return { read };
}

export function demoState() {
  const scope = { repo: 'XSkill', ticket: 'Phiên mẫu', run: 'demo', sha: 'a'.repeat(40) };
  const steps = [
    [{ mission: 'Rà soát bản sửa trước khi đưa vào CI', requiredRoles: ['po', 'architect', 'be-dev', 'reviewer', 'qa', 'git-ci'] },
     { role: 'po', status: 'working', task: 'Chốt tiêu chí nghiệm thu' }],
    [{ role: 'po', status: 'done', task: 'Đã chốt tiêu chí' },
     { from: 'po', to: 'architect', handoff: 'Chuyển yêu cầu để rà phạm vi kỹ thuật' },
     { role: 'architect', status: 'working', task: 'Rà phạm vi thay đổi' }],
    [{ role: 'architect', status: 'done' },
     { from: 'architect', to: 'be-dev', handoff: 'Giao bản sửa bộ chạy kiểm thử' },
     { role: 'be-dev', status: 'working', task: 'Cập nhật kịch bản kiểm thử' }],
    [{ role: 'be-dev', status: 'done', task: 'Đã có bản sửa mẫu' },
     { from: 'be-dev', to: 'reviewer', handoff: 'Kiểm tra điều kiện kiểm thử của bản sửa' },
     { role: 'reviewer', status: 'working' }],
    [{ role: 'reviewer', status: 'done' },
     { from: 'reviewer', to: 'qa', handoff: 'Bàn giao để chạy kiểm thử hồi quy' },
     { role: 'qa', status: 'working', task: 'Chạy kiểm thử hồi quy' }],
    [{ role: 'qa', status: 'done' },
     { from: 'qa', to: 'git-ci', handoff: 'Chuyển bản sửa sang máy chạy Windows' },
     { role: 'git-ci', status: 'blocked', task: 'Chờ máy chạy Windows' }]
  ];
  const events = [];
  const startedAt = Date.now();
  const frames = steps.map((step, index) => {
    events.push(...step.map((item, order) => ({
      ...createEvent({ ...scope, ...item }), ts: new Date(startedAt + index * 1450 + order).toISOString()
    })));
    return projectState({ project: 'XSkill', mission: 'Mô phỏng', events });
  });
  return { ...frames.at(-1), frames };
}
