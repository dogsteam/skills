import { drawHandoffs } from './war-room-map.js';

const get = id => document.getElementById(id);
const titles = {
  blocked: 'Đang kẹt', working: 'Đang làm', waiting: 'Đang chờ', done: 'Đã xong',
  idle: 'Tạm nghỉ', unassigned: 'Chưa phân công', pending: 'Chưa kiểm chứng',
  unverified: 'Bản ghi cũ', pass: 'Đạt', fail: 'Không đạt',
  approved: 'Đã ghi nhận duyệt', 'changes-requested': 'Yêu cầu sửa'
};
const gates = { diff: 'Đối chiếu thay đổi', build: 'Build', test: 'Kiểm thử / CI', security: 'Bảo mật' };
const kinds = { human: 'Người', agent: 'Agent', ci: 'CI' };
const limit = 30;
const formatter = new Intl.DateTimeFormat('vi-VN', {
  timeZone: 'Asia/Ho_Chi_Minh', dateStyle: 'short', timeStyle: 'medium'
});
const live = { snapshot: null, selected: null };
const demo = { snapshot: null, selected: null };
let showDemo = false;
let selectedRole;
let selectedTab = 'radar';
let visibleEvents = limit;
let demoTimer;
let freshHandoff;
let closed = false;

function el(tag, text, className) {
  const node = document.createElement(tag);
  if (text !== undefined && text !== null) node.textContent = text;
  if (className) node.className = className;
  return node;
}

function when(ts) {
  const date = new Date(ts);
  if (!ts || Number.isNaN(date.valueOf())) return el('span', 'Chưa có cập nhật');
  const time = el('time', formatter.format(date));
  time.dateTime = ts;
  return time;
}

function status(value) {
  const badge = el('span', titles[value] ?? titles.pending, 'status');
  badge.dataset.status = value;
  return badge;
}

function actorName(actor) {
  return actor ? `${actor.id} · ${kinds[actor.kind] ?? actor.kind}` : 'Chưa ghi nhận';
}

function activeView() {
  return showDemo ? demo : live;
}

function activeRun() {
  const view = activeView();
  const runs = view.snapshot?.runs ?? [];
  return runs.find(run => run.id === view.selected) ?? runs.find(run => run.repo) ?? runs[0];
}

function changesTab(tab, focus = false) {
  selectedTab = tab;
  for (const button of document.querySelectorAll('[role="tab"]')) {
    const chosen = tab === button.dataset.tab;
    button.setAttribute('aria-selected', String(chosen));
    button.tabIndex = chosen ? 0 : -1;
    get(button.getAttribute('aria-controls')).hidden = !chosen;
    if (chosen && focus) button.focus();
  }
}

function resetSelection() {
  selectedRole = undefined;
  visibleEvents = limit;
  get('handoffs-only').checked = false;
  freshHandoff = undefined;
}

function evidenceLink(evidence) {
  if (!evidence) return null;
  try {
    const url = new URL(evidence);
    if (['http:', 'https:'].includes(url.protocol)) {
      const link = el('a', 'Mở bằng chứng', 'detail-link');
      link.href = url.href;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      return link;
    }
  } catch { /* Local paths are displayed as text. */ }
  return el('code', evidence, 'inline-code');
}

function appendEvidence(parent, entry) {
  if (entry.note) parent.append(el('p', entry.note));
  if (entry.source) parent.append(el('p', entry.source));
  const reference = evidenceLink(entry.evidence);
  if (reference) parent.append(reference);
}

function paintRuns(run) {
  const items = (activeView().snapshot?.runs ?? []).map(item => {
    const row = el('li');
    const button = el('button', undefined, 'run-button');
    button.type = 'button';
    button.dataset.focusKey = 'run-' + item.id;
    if (item.id === run?.id) button.setAttribute('aria-current', 'true');
    button.append(el('strong', item.ticket ?? 'Lịch sử trước cập nhật'));
    if (item.repo) button.append(el('small', `${item.repo}${item.sha && !showDemo ? ` · ${item.sha.slice(0, 7)}` : ''}`));
    if (item.run && item.run !== item.sha && item.run !== 'work' && !showDemo) button.append(el('small', item.run));
    button.addEventListener('click', () => {
      activeView().selected = item.id;
      resetSelection();
      render();
    });
    row.append(button);
    return row;
  });
  if (!items.length) items.push(el('li', 'Chưa có phiên', 'muted'));
  get('run-list').replaceChildren(...items);
}

function roleName(run, id) {
  return run.roles.find(role => role.id === id)?.name ?? id;
}

function paintHeader(run) {
  const blocked = run.roles.filter(role => role.status === 'blocked');
  const working = run.roles.filter(role => role.status === 'working').length;
  get('hud-summary').replaceChildren(
    el('span', 'Đang làm ' + working),
    el('span', 'Bàn giao ' + run.handoffs.length),
    ...(blocked.length ? [status('blocked')] : [])
  );
  get('run-repo').textContent = run.repo ?? '';
  get('run-title').textContent = run.ticket ?? 'Lịch sử trước cập nhật';
  get('run-mission').textContent = run.mission ?? '';
  const summary = blocked.length ? 'blocked' :
    run.roles.some(role => role.status === 'working') ? 'working' :
    run.roles.some(role => role.status === 'waiting') ? 'waiting' : undefined;
  const metadata = [when(run.updatedAt)];
  if (summary) metadata.unshift(status(summary));
  if (run.sha && !showDemo) {
    const sha = el('code', run.sha.slice(0, 12));
    sha.title = run.sha;
    metadata.push(sha);
  }
  if (run.run && run.run !== 'work' && run.run !== run.sha && !showDemo) metadata.push(el('span', `Phiên ${run.run}`));
  get('run-meta').replaceChildren(...metadata);
  const blockers = get('blockers');
  blockers.hidden = !blocked.length;
  blockers.replaceChildren(el('h2', 'Cần xử lý'), ...blocked.map(role => {
    const row = el('p');
    row.append(el('strong', role.name), document.createTextNode(` · ${role.task || 'Chưa ghi lý do'}`));
    return row;
  }));
}

function eventTitle(run, event) {
  if (event.handoff) return `${roleName(run, event.from)} → ${roleName(run, event.to)}`;
  if (event.gate) return gates[event.gate];
  if (event.approval) return 'Phê duyệt';
  if (event.role) return roleName(run, event.role);
  if (event.responsibility) return 'Phân công';
  return 'Cập nhật phiên';
}

function paintEvents(run) {
  const events = get('handoffs-only').checked ? run.events.filter(event => event.handoff) : run.events;
  const rows = events.slice(-visibleEvents).reverse().map(event => {
    const item = el('li');
    const meta = el('div', undefined, 'event-meta');
    meta.append(when(event.ts), el('span', eventTitle(run, event), 'event-title'));
    if (event.actor) meta.append(el('span', actorName(event.actor)));
    const result = event.gateStatus ?? event.approval ?? event.status;
    if (event.ignored) meta.append(el('span', 'Không áp dụng', 'status'));
    else if (result) meta.append(status(result));
    item.append(meta);
    const text = event.handoff ?? event.task ?? event.mission;
    if (text) item.append(el('p', text));
    if (event.ignored) item.append(el('p', event.ignored, 'muted'));
    if (event.evidence || event.note) appendEvidence(item, event);
    return item;
  });
  if (!rows.length) rows.push(el('li', 'Chưa có sự kiện.', 'muted'));
  get('event-list').replaceChildren(...rows);
  get('more-events').hidden = events.length <= visibleEvents;
}

function chooseRole(id) {
  selectedRole = id;
  changesTab('role');
  render();
  if (matchMedia('(max-width: 900px)').matches) get('role-inspector').scrollIntoView({ block: 'nearest' });
}

function paintMap(run) {
  const groups = new Map();
  for (const role of run.roles) {
    if (!groups.has(role.group)) groups.set(role.group, []);
    groups.get(role.group).push(role);
  }
  const lanes = [...groups].map(([label, roles], index) => {
    const lane = el('section', undefined, 'role-lane');
    lane.dataset.lane = String(index);
    const list = el('ul');
    for (const role of roles) {
      const row = el('li');
      const button = el('button', undefined, 'role-button');
      button.type = 'button';
      button.dataset.focusKey = 'role-' + role.id;
      button.dataset.mapRole = role.id;
      button.dataset.status = role.status;
      button.setAttribute('aria-pressed', String(role.id === selectedRole));
      const inactive = role.status === 'unassigned' && run.requiredRoles.length > 0 && !run.requiredRoles.includes(role.id);
      const avatar = el('span', undefined, 'avatar');
      avatar.setAttribute('aria-hidden', 'true');
      const identity = el('span', undefined, 'role-identity');
      identity.append(el('strong', role.name), inactive ? el('span', 'Không áp dụng', 'status') : status(role.status));
      button.append(avatar, identity);
      const activity = role.task || role.actor?.id || role.loadedSkills[0] || role.suggestedSkills[0];
      if (activity) {
        const hint = el('span', activity, 'role-activity');
        hint.title = activity;
        button.append(hint);
      }
      button.addEventListener('click', () => chooseRole(role.id));
      row.append(button);
      list.append(row);
    }
    lane.append(el('h3', label), list);
    return lane;
  });
  get('role-map').replaceChildren(...lanes);
  const latest = run.handoffs.at(-1);
  const button = get('latest-handoff');
  button.hidden = !latest;
  if (latest) {
    button.textContent = roleName(run, latest.from) + ' → ' + roleName(run, latest.to);
    button.title = latest.handoff;
    button.dataset.fresh = String(latest.id === freshHandoff);
  }
  drawHandoffs(run.handoffs, freshHandoff);
}

function paintDetails(run) {
  get('gates').replaceChildren(...Object.entries(gates).map(([key, label]) => {
    const entry = run.gates[key];
    const row = el('li');
    const title = el('div', undefined, 'gate-title');
    title.append(el('strong', label), status(entry?.status ?? 'pending'));
    row.append(title);
    if (entry) appendEvidence(row, entry);
    return row;
  }));
  const people = { owner: 'Phụ trách', reviewer: 'Kiểm tra', approver: 'Quyền duyệt' };
  get('responsibilities').replaceChildren(...Object.entries(people).map(([key, label]) => {
    const entry = el('div');
    entry.append(el('dt', label), el('dd', actorName(run.responsibilities[key])));
    return entry;
  }));
  const { owner, reviewer } = run.responsibilities;
  const identity = owner && reviewer
    ? (owner.id === reviewer.id ? 'Kiểm tra kiêm nhiệm' : 'Người kiểm tra khác người thực hiện')
    : 'Chưa đủ thông tin về người kiểm tra';
  const missing = run.requiredRoles.filter(id => run.roles.find(role => role.id === id).status === 'unassigned');
  const coverage = run.requiredRoles.length
    ? (missing.length ? `Chưa phân công ${missing.map(id => roleName(run, id)).join(', ')}` : 'Đã phân công đủ vai trò của ticket')
    : 'Chưa khai vai trò bắt buộc';
  get('role-coverage').replaceChildren(el('span', identity), el('br'), el('span', coverage));
  const approval = get('approval');
  approval.replaceChildren(status(run.approval?.status ?? 'pending'));
  if (run.approval) appendEvidence(approval, run.approval);
  else approval.prepend(document.createTextNode('Duyệt · '));

  const role = run.roles.find(role => role.id === selectedRole);
  if (!role) {
    get('role-heading').textContent = 'Chi tiết vai trò';
    get('role-detail').replaceChildren(el('p', 'Chọn một nhân vật trên bản đồ.', 'muted'));
    return;
  }
  get('role-heading').textContent = role.name;
  const detail = el('div');
  detail.append(status(role.status));
  if (role.actor) detail.append(el('p', actorName(role.actor)));
  if (role.task) detail.append(el('p', role.task));
  const skills = el('div', undefined, 'detail-group');
  skills.append(el('strong', 'Skill đã nạp được ghi nhận'), el('p', role.loadedSkills.join(', ') || 'Chưa ghi nhận', 'muted'));
  skills.append(el('p', `Gợi ý theo vai trò · ${role.suggestedSkills.join(', ')}`, 'muted'));
  const files = el('div', undefined, 'detail-group');
  if (role.files.length) files.append(el('strong', 'Tệp liên quan'), ...role.files.map(file => el('code', file)));
  get('role-detail').replaceChildren(detail, skills, files);
}

function render() {
  const key = document.activeElement?.dataset.focusKey;
  const run = activeRun();
  if (run) activeView().selected = run.id;
  get('project-name').textContent = activeView().snapshot?.project ?? 'XSkill';
  get('demo-notice').hidden = !showDemo;
  get('empty').hidden = Boolean(run);
  get('run-content').hidden = !run;
  paintRuns(run);
  if (!run) {
    get('hud-summary').replaceChildren();
    const loaded = Boolean(live.snapshot);
    get('empty-title').textContent = loaded ? 'Chưa có phiên làm việc' : 'Đang tải War Room';
    get('empty-message').textContent = loaded ? 'Phiên mới sẽ hiện ở đây khi XSkill ghi sự kiện đầu tiên.' : 'Đang chờ dữ liệu từ máy này.';
    return;
  }
  paintHeader(run);
  paintEvents(run);
  paintMap(run);
  paintDetails(run);
  changesTab(selectedTab);
  if (key) [...document.querySelectorAll('[data-focus-key]')].find(node => node.dataset.focusKey === key)?.focus({ preventScroll: true });
}

function connection(mode, text) {
  get('connection').dataset.state = mode;
  get('connection').textContent = text;
}

function reportError(text) {
  get('error').textContent = text ?? '';
  get('error').hidden = !text;
}

function demoFrame(index) {
  const frames = demo.frames;
  const previous = demo.snapshot?.runs[0]?.handoffs.at(-1)?.id;
  demo.snapshot = frames[index];
  const latest = demo.snapshot.runs[0]?.handoffs.at(-1)?.id;
  freshHandoff = latest !== previous ? latest : undefined;
  get('demo-progress').textContent = index === frames.length - 1 ? 'Đã chạy hết luồng' : 'Bước ' + (index + 1) + ' / ' + frames.length;
  render();
  if (index < frames.length - 1) demoTimer = setTimeout(() => demoFrame(index + 1), 1450);
}

get('demo-toggle').addEventListener('click', async event => {
  const button = event.currentTarget;
  if (!showDemo && !demo.frames) {
    button.disabled = true;
    try {
      const response = await fetch('/api/demo');
      if (!response.ok) throw new Error('Không mở được mô phỏng. Anh thử lại sau.');
      const data = await response.json();
      demo.frames = data.frames?.length ? data.frames : [data];
      reportError();
    } catch (error) {
      reportError(error.message);
      return;
    } finally {
      button.disabled = false;
    }
  }
  showDemo = !showDemo;
  clearTimeout(demoTimer);
  resetSelection();
  changesTab('radar');
  button.textContent = showDemo ? 'Về phiên thật' : 'Chạy mô phỏng';
  if (showDemo) {
    demo.snapshot = null;
    demoFrame(0);
  } else {
    render();
  }
});

get('more-events').addEventListener('click', () => { visibleEvents += limit; render(); });
get('handoffs-only').addEventListener('change', () => { visibleEvents = limit; render(); });
get('latest-handoff').addEventListener('click', () => {
  get('handoffs-only').checked = true;
  render();
  changesTab('log', true);
});
const tabs = [...document.querySelectorAll('[role="tab"]')];
tabs.forEach((button, index) => {
  button.addEventListener('click', () => changesTab(button.dataset.tab));
  button.addEventListener('keydown', event => {
    const target = { ArrowLeft: (index + tabs.length - 1) % tabs.length, ArrowRight: (index + 1) % tabs.length, Home: 0, End: tabs.length - 1 }[event.key];
    if (target === undefined) return;
    event.preventDefault();
    changesTab(tabs[target].dataset.tab, true);
  });
});

const stream = new EventSource('/api/events');
stream.onopen = () => connection('live', 'Đã kết nối');
stream.onerror = () => {
  if (!closed) connection('offline', 'Mất kết nối · Đang thử lại');
};
stream.onmessage = event => {
  try {
    const snapshot = JSON.parse(event.data);
    if (!showDemo && live.snapshot) {
      const previous = activeRun()?.handoffs.at(-1)?.id;
      const latest = snapshot.runs.find(run => run.id === live.selected)?.handoffs.at(-1)?.id;
      freshHandoff = latest && previous !== latest ? latest : undefined;
    }
    live.snapshot = snapshot;
    if (!showDemo) render();
  } catch {
    reportError('Không đọc được cập nhật. Tải lại War Room để thử lại.');
  }
};
addEventListener('pagehide', event => {
  if (!event.persisted) {
    closed = true;
    stream.close();
  }
});
