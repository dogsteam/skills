import { drawHandoffs } from './war-room-map.js';
import { logPage } from './war-room-log.js';
import { effectiveRoleStatus, isRoleVisibleInMode, workflowOf } from './war-room-flow.js';
import { activityStatus, computeTruthDiagnostics, startMonitor } from './war-room-monitor.js';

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
let followLive = true;
let selectedRole;
let selectedTab = 'radar';
let logCursor = null;
let currentLogPage;
let renderedLogKey;
let demoTimer;
let freshHandoff;
let selectedHandoff;
let monitored;
let recentSession;
let deskMode = (() => {
  try {
    const saved = localStorage.getItem('xskill-desk-mode');
    return ['working', 'participating', 'all'].includes(saved) ? saved : 'participating';
  } catch { return 'participating'; }
})();
let monitorControl;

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
  logCursor = null;
  renderedLogKey = null;
  get('handoffs-only').checked = false;
  freshHandoff = undefined;
  selectedHandoff = undefined;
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
    if (item.roles.some(role => role.status === 'working')) button.append(status('working'));
    if (item.repo) button.append(el('small', `${item.repo}${item.sha && !showDemo ? ` · ${item.sha.slice(0, 7)}` : ''}`));
    if (item.run && item.run !== item.sha && item.run !== 'work' && !showDemo) button.append(el('small', item.run));
    button.addEventListener('click', () => {
      activeView().selected = item.id;
      if (!showDemo) followLive = false;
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

function paintWorkflow(run, flow) {
  get('workflow-steps').replaceChildren(...flow.steps.map((step, index) => {
    const item = el('li', undefined, 'workflow-step');
    item.dataset.status = step.status;
    if (flow.active?.id === step.id) item.setAttribute('aria-current', 'step');
    item.append(el('span', String(index + 1), 'workflow-number'), el('strong', step.name),
      el('small', step.owner), status(step.status));
    if (step.task) item.title = step.task;
    return item;
  }));
  const activeRoles = run.roles.filter(role => ['working', 'blocked', 'waiting'].includes(role.status));
  const owners = activeRoles.map(role => `${role.name}${role.actor ? ` (${role.actor.id})` : ''}: ${role.task || titles[role.status]}`);
  get('workflow-owner').textContent = owners.length ? `Đang giữ việc — ${owners.join(' · ')}` : flow.active?.status === 'waiting' ? `Đang chờ: ${flow.active.name}. Các vai trò chưa được phân công: ${run.requiredRoles.filter(id => run.roles.find(role => role.id === id)?.status === 'unassigned').map(id => roleName(run, id)).join(', ') || 'chờ kết quả tiếp theo'}.` : 'Hiện không có vai trò nào đang xử lý.';
  get('workflow-current').textContent = flow.active ? `${flow.active.name}: ${titles[flow.active.status]} · Xem người phụ trách và bước tiếp theo` : 'Xem phân công và bước tiếp theo';
  get('workflow-next').textContent = flow.next ? `Bước tiếp theo: ${flow.next.name} — ${flow.next.owner}. Nếu kiểm thử lỗi: trả về người thực hiện để sửa và kiểm tra lại.` : 'Đã ghi nhận nghiệm thu.';
  const warning = get('workflow-warning');
  warning.hidden = !flow.missingIntake && flow.independentReview;
  warning.textContent = [flow.missingIntake ? 'Phiên này chưa ghi nhận Kiến trúc sư trưởng tiếp nhận; không tự đánh dấu các bước cũ đã xong.' : '', !flow.independentReview ? 'Chưa ghi nhận người kiểm tra độc lập khác người thực hiện.' : ''].filter(Boolean).join(' ');
}

function paintHeader(run, result) {
  const blocked = run.roles.filter(role => role.status === 'blocked');
  const outcome = el('span', showDemo ? result.label : 'Nhật ký · ' + result.label, 'run-outcome');
  outcome.id = 'run-outcome';
  outcome.dataset.status = result.status;
  outcome.title = run.ticket ?? 'Trạng thái công việc';
  const subCount = !showDemo && monitored ? Math.max(0, monitored.members.length - 1) : 0;
  const hudItems = [];
  if (!run.nativeTeam) hudItems.push(outcome);
  if (!showDemo && monitored) {
    hudItems.push(el('span', subCount ? `KTS + ${subCount} agent phụ` : '1 agent (KTS trưởng)'));
  }
  if (run.handoffs.length || !run.nativeTeam) hudItems.push(el('span', 'Bàn giao ' + run.handoffs.length));
  get('hud-summary').replaceChildren(...hudItems);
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
  const activity = get('live-activity');
  const latest = run.events.filter(event => !event.ignored && event.role).at(-1);
  activity.hidden = Boolean(run.nativeTeam);
  activity.replaceChildren();
  activity.dataset.active = 'false';
  if (latest) {
    activity.dataset.ts = latest.ts;
    activity.dataset.status = latest.status;
    activity.append(status(latest.status), el('strong', latest.task || 'Cập nhật trong nhật ký'),
      el('span', '', 'activity-age'));
    if (latest.note) activity.title = latest.note;
  } else activity.append(el('span', 'Chưa có hoạt động được ghi nhận.'));
  updateActivityAge();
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
  currentLogPage = logPage(events, logCursor, limit);
  const page = currentLogPage;
  get('log-range').textContent = `${page.first}–${page.last} / ${page.total} sự kiện · tối đa ${limit} mỗi trang`;
  get('log-newer').disabled = !page.hasNewer;
  get('log-older').disabled = !page.hasOlder;
  get('log-latest').disabled = logCursor === null;
  const key = run.id + ':' + get('handoffs-only').checked + ':' + page.entries.map(event => event.id).join(',');
  if (key === renderedLogKey) return;
  renderedLogKey = key;
  const rows = page.entries.map(event => {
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

}

function chooseRole(id) {
  selectedRole = id;
  changesTab('role');
  render();
  if (matchMedia('(max-width: 900px)').matches) get('role-inspector').scrollIntoView({ block: 'nearest' });
}

function currentHandoff(run) {
  return run.handoffs.find(event => event.id === selectedHandoff) ?? run.handoffs.at(-1);
}

const officeRooms = [
  ['leadership', 'Phòng lãnh đạo', ['cto']],
  ['architecture', 'Trung tâm kiến trúc', ['architect']],
  ['operations', 'Phòng DevOps', ['git-ci', 'deploy']],
  ['development', 'Đội phát triển', ['fe-dev', 'be-dev']],
  ['quality', 'Phòng QA', ['reviewer', 'qa', 'qa-vitest', 'qa-playwright']],
  ['planning', 'Kế hoạch và thiết kế', ['pm', 'po', 'ux', 'secretary']]
];

function paintMap(run) {
  const shown = currentHandoff(run);
  const map = get('role-map');
  map.classList.add('office-map');
  const handoffIds = new Set(run.handoffs.flatMap(h => [h.from, h.to]));
  const activeMode = showDemo ? 'all' : deskMode;
  const counts = { working: 0, participating: 0, all: run.roles.length };
  for (const role of run.roles) {
    const liveState = role.live ? activityStatus(role.live)[0] : null;
    if (isRoleVisibleInMode(run, role, 'working', { handoffIds, liveState })) counts.working++;
    if (isRoleVisibleInMode(run, role, 'participating', { handoffIds, liveState })) counts.participating++;
  }
  const filterRoles = list => list.filter(role => {
    const liveState = role.live ? activityStatus(role.live)[0] : null;
    return isRoleVisibleInMode(run, role, activeMode, { handoffIds, liveState });
  });
  const assigned = new Set(officeRooms.flatMap(([, , ids]) => ids));
  const rooms = officeRooms.map(([room, label, ids]) => {
    const standard = ids.map(id => run.roles.find(role => role.id === id)).filter(Boolean);
    const runtimeInRoom = run.roles.filter(role => role.live && !assigned.has(role.id) && role.room === room);
    return [room, label, filterRoles([...standard, ...runtimeInRoom])];
  }).filter(([, , roles]) => roles.length);
  const roomIds = new Set(officeRooms.map(([room]) => room));
  const unassigned = filterRoles(run.roles.filter(role => role.live && !assigned.has(role.id) && !roomIds.has(role.room)));
  if (unassigned.length) rooms.push(['unassigned', 'Agent chưa gắn vai trò', unassigned]);

  const modeGroup = document.querySelector('.map-mode-group');
  if (modeGroup) modeGroup.hidden = showDemo;
  for (const btn of document.querySelectorAll('[data-desk-mode]')) {
    const m = btn.dataset.deskMode;
    btn.setAttribute('aria-pressed', String(m === deskMode));
    if (m === 'working') btn.textContent = `Đang làm việc (${counts.working})`;
    else if (m === 'participating') btn.textContent = `Vai tham gia (${counts.participating})`;
    else btn.textContent = `Tất cả bàn (${counts.all})`;
  }
  const staleBtn = get('stale-toggle');
  if (staleBtn) {
    const staleCount = run.staleSubagentCount ?? 0;
    const showingStale = monitorControl?.getIncludeStale?.() ?? false;
    staleBtn.hidden = showDemo || deskMode === 'working' || (!staleCount && !showingStale);
    staleBtn.setAttribute('aria-pressed', String(showingStale));
    staleBtn.textContent = showingStale ? 'Ẩn agent phiên cũ' : `+${staleCount} agent phiên cũ`;
  }
  const hasTopNeighbors = rooms.some(([r]) => r === 'leadership' || r === 'operations');
  const lanes = rooms.map(([room, label, roles], index) => {
    const lane = el('section', undefined, 'role-lane');
    lane.dataset.lane = String(index);
    if (room) lane.dataset.room = room;
    if (room === 'architecture' && !hasTopNeighbors) lane.dataset.centered = 'true';
    const list = el('ul');
    for (const role of roles) {
      const row = el('li');
      row.className = 'office-seat';
      if (shown?.from === role.id) {
        const bubble = el('div', undefined, 'speech-bubble');
        bubble.append(el('strong', `${role.name} → ${roleName(run, shown.to)}`),
          el('p', shown.handoff));
        row.append(bubble);
      } else if (!shown && role.id === 'architect' && role.live && (role.live.update || role.live.operation || role.live.title)) {
        const [, liveLabel] = activityStatus(role.live);
        const bubble = el('div', undefined, 'speech-bubble live-bubble');
        bubble.append(el('strong', `${role.name} · ${role.live.operation || liveLabel}`),
          el('p', role.live.update || role.live.title));
        row.append(bubble);
      }
      const button = el('button', undefined, 'role-button');
      button.type = 'button';
      button.dataset.focusKey = 'role-' + role.id;
      button.dataset.mapRole = role.id;
      const liveMeta = role.live ? activityStatus(role.live) : null;
      const update = run.events.filter(event => !event.ignored && event.role === role.id).at(-1);
      const journalNewerDone = Boolean(update && role.status !== 'working' && (!role.live?.updatedAt || update.ts > role.live.updatedAt));
      const isRuntimeOnly = Boolean(role.live && role.id === role.live.id);
      const effectiveStatus = effectiveRoleStatus(run, role, liveMeta?.[0] ?? null);
      button.dataset.status = effectiveStatus;
      if (liveMeta && !journalNewerDone) button.dataset.liveState = liveMeta[0];
      if (update) button.dataset.updatedAt = update.ts;
      button.setAttribute('aria-pressed', String(role.id === selectedRole));
      const inactive = !role.live && role.status === 'unassigned' && run.requiredRoles.length > 0 && !run.requiredRoles.includes(role.id);
      const avatar = el('span', undefined, 'avatar');
      avatar.setAttribute('aria-hidden', 'true');
      if (room) avatar.append(el('span', undefined, 'office-face'), el('span', undefined, 'office-desk'));
      const identity = el('span', undefined, 'role-identity');
      const state = role.id === 'cto' ? (run.approval ? 'Đã phản hồi' : run.handoffs.some(event => event.from === 'cto') ? 'Đã giao yêu cầu' : 'Chủ dự án') : null;
      if (liveMeta) {
        const badge = el('span', role.live.operation || liveMeta[1], 'status seat-live');
        badge.dataset.status = liveMeta[0];
        identity.append(el('strong', role.name), badge);
      } else {
        identity.append(el('strong', role.name), state ? el('span', state, 'status')
          : inactive ? el('span', 'Không áp dụng', 'status') : status(role.status));
      }
      button.append(avatar, identity);
      if (role.live) {
        if (!isRuntimeOnly && role.status !== 'unassigned') {
          const xtag = el('span', 'XSkill: ' + (titles[role.status] ?? role.status), 'seat-xskill-tag');
          xtag.dataset.status = role.status;
          button.append(xtag);
        }
        if (!isRuntimeOnly && role.live.name !== role.name && role.id !== 'architect') {
          const agentLabel = role.live.roleHint && role.live.roleHint !== role.live.name
            ? `${role.live.name} · ${role.live.roleHint}` : role.live.name;
          button.append(el('small', agentLabel, 'seat-agent'));
        }
        const recentTool = role.live.recent?.[0];
        const recentText = recentTool ? (recentTool.file ? `${recentTool.label} ${recentTool.file}` : recentTool.label) : '';
        const text = role.live.update || role.task || role.live.title || recentText;
        if (text) {
          const liveTask = el('span', text, 'seat-task');
          liveTask.title = text;
          button.append(liveTask);
        }
      } else {
        const activity = role.task || role.actor?.id;
        if (activity) {
          const hint = el('span', activity, 'role-activity');
          hint.title = activity;
          button.append(hint);
        }
      }
      button.addEventListener('click', () => chooseRole(role.id));
      row.append(button);
      list.append(row);
    }
    lane.append(el('h3', label), list);
    return lane;
  });
  if (!lanes.length && !showDemo && deskMode === 'working') {
    const emptyBox = el('div', undefined, 'working-empty');
    emptyBox.append(
      el('strong', 'Hiện không có agent nào đang làm việc.'),
      el('p', 'Các agent trong phiên đã hoàn tất lượt hoặc đang nghỉ.', 'muted')
    );
    const backBtn = el('button', 'Xem các vai đã tham gia', 'chip-toggle');
    backBtn.type = 'button';
    backBtn.addEventListener('click', () => {
      deskMode = 'participating';
      try { localStorage.setItem('xskill-desk-mode', deskMode); } catch {}
      render();
    });
    emptyBox.append(backBtn);
    map.replaceChildren(emptyBox);
  } else {
    map.replaceChildren(...lanes);
  }
  const picker = get('conversation-select');
  get('conversation-field').hidden = !run.handoffs.length;
  const pickerKey = JSON.stringify(run.handoffs.map(event => event.id));
  if (picker.dataset.key !== pickerKey) {
    picker.replaceChildren(new Option('Bàn giao mới nhất', ''), ...[...run.handoffs].reverse().map(event =>
      new Option(`${roleName(run, event.from)} → ${roleName(run, event.to)} · ${(event.handoff ?? '').slice(0, 72)}`, event.id)));
    picker.dataset.key = pickerKey;
  }
  picker.value = selectedHandoff ?? '';
  const latest = shown;
  const detail = get('handoff-detail');
  detail.hidden = !latest;
  detail.replaceChildren();
  if (latest) {
    const header = el('div', undefined, 'handoff-heading');
    header.append(el('strong', `${roleName(run, latest.from)} → ${roleName(run, latest.to)}`), when(latest.ts));
    detail.append(el('h2', latest.delegation ? 'Phân công agent' : 'Nội dung bàn giao'), header, el('p', latest.handoff, 'handoff-message'));
    if (latest.actor) detail.append(el('p', actorName(latest.actor), 'muted'));
    if (latest.note || latest.evidence) appendEvidence(detail, latest);
  }
  const button = get('latest-handoff');
  button.hidden = !latest;
  if (latest) {
    button.textContent = roleName(run, latest.from) + ' → ' + roleName(run, latest.to);
    button.title = latest.handoff;
    button.dataset.fresh = String(latest.id === freshHandoff);
  }
  drawLiveFlow(run);
}

function paintTruthAndQueues(run) {
  const alertsBox = get('truth-alerts');
  const autoWrap = get('auto-signals-wrap');
  const autoList = get('auto-signals');
  const ctoForm = get('cto-command-form');
  const gatesSection = get('gates').parentElement;
  const peopleSection = document.querySelector('#radar-panel .people');

  if (showDemo || !monitored) {
    alertsBox.hidden = true;
    autoWrap.hidden = true;
    ctoForm.hidden = true;
    gatesSection.hidden = false;
    peopleSection.hidden = false;
    get('queue-tab').hidden = true;
    return;
  }

  autoWrap.hidden = false;
  ctoForm.hidden = false;
  gatesSection.hidden = Boolean(run?.nativeTeam);
  peopleSection.hidden = Boolean(run?.nativeTeam);

  const ticketInput = get('cto-ticket');
  if (ticketInput && document.activeElement !== ticketInput && !ticketInput.dataset.touched) {
    ticketInput.value = !run?.nativeTeam && run?.ticket ? run.ticket : '';
  }

  const { alerts, signals } = computeTruthDiagnostics(monitored, run);
  alertsBox.hidden = !alerts.length;
  alertsBox.replaceChildren(...alerts.map(a => {
    const item = el('p', a.text, 'truth-alert');
    item.dataset.level = a.level;
    return item;
  }));

  autoList.replaceChildren(...signals.map(sig => {
    const row = el('li');
    const title = el('div', undefined, 'gate-title');
    title.append(el('strong', sig.label), status(sig.status));
    row.append(title, el('p', sig.note));
    return row;
  }));

  const queues = monitored.queues ?? [];
  const inbox = monitored.ctoInbox ?? [];
  const totalTickets = queues.reduce((sum, q) => sum + q.items.length, 0);
  const qTab = get('queue-tab');
  qTab.hidden = false;
  qTab.textContent = totalTickets ? `Hàng đợi (${totalTickets})` : 'Hàng đợi';

  const inboxBox = get('cto-inbox-list');
  inboxBox.replaceChildren();
  if (inbox.length) {
    const labels = { approve: 'Duyệt', changes: 'Yêu cầu sửa', queue: 'Hàng đợi' };
    const section = el('div', undefined, 'queue-block');
    section.append(el('h2', 'Chỉ đạo gần đây từ CTO'));
    for (const item of inbox.slice(0, 6)) {
      const card = el('div', undefined, 'queue-card');
      const head = el('div', undefined, 'queue-card-head');
      head.append(el('strong', `${labels[item.action] ?? item.action}${item.ticket ? ' · ' + item.ticket : ''}`), when(item.ts));
      card.append(head, el('p', item.note));
      section.append(card);
    }
    inboxBox.append(section);
  }

  const queuesBox = get('architect-queues');
  queuesBox.replaceChildren();
  if (!queues.length) {
    queuesBox.append(el('p', 'Dự án này chưa có tệp queue.md của Kiến trúc sư trưởng. Anh có thể gửi việc mới từ ô Chỉ đạo bên tab Radar.', 'muted'));
  } else {
    for (const q of queues) {
      const block = el('div', undefined, 'queue-block');
      block.append(el('h2', q.title));
      for (const item of q.items) {
        const card = el('div', undefined, 'queue-card');
        const head = el('div', undefined, 'queue-card-head');
        const stTone = /kẹt|lỗi|fail|block/i.test(item.status) ? 'blocked'
          : /duyệt|chờ|đang/i.test(item.status) ? 'waiting'
          : /đạt|xong|pass/i.test(item.status) ? 'done' : 'idle';
        const badge = el('span', item.status || 'Chờ xử lý', 'status');
        badge.dataset.status = stTone;
        head.append(el('strong', item.ticket || 'Ticket'), badge);
        card.append(head);
        if (item.assignee) card.append(el('p', 'Phụ trách: ' + item.assignee, 'muted'));
        if (item.detail) card.append(el('p', item.detail, 'queue-detail'));
        block.append(card);
      }
      queuesBox.append(block);
    }
  }
}

function paintDetails(run) {
  paintTruthAndQueues(run);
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
  if (role.live) {
    const live = role.live;
    const [liveState, liveLabel] = activityStatus(live);
    const activity = el('div', undefined, 'detail-group');
    const title = live.roleHint && live.roleHint !== live.name ? `${live.name} · ${live.roleHint}` : live.name;
    const liveBadge = el('span', live.operation || liveLabel, 'status');
    liveBadge.dataset.status = liveState;
    activity.append(el('strong', title), liveBadge);
    if (live.update || live.title) activity.append(el('p', live.update || live.title));
    if (live.updatedAt) activity.append(when(live.updatedAt));
    if (live.recent?.length) {
      const recentList = el('ol', undefined, 'role-recent-list');
      for (const item of live.recent) {
        const row = el('li');
        row.append(when(item.ts), el('span', item.label));
        if (item.file) row.append(el('code', item.file));
        if (item.failed) row.append(status('fail'));
        recentList.append(row);
      }
      activity.append(el('strong', 'Thao tác gần nhất của agent'), recentList);
    }
    detail.append(activity);
  }
  const skills = el('div', undefined, 'detail-group');
  if (!run.nativeTeam) {
    skills.append(el('strong', 'Skill đã nạp được ghi nhận'), el('p', role.loadedSkills.join(', ') || 'Chưa ghi nhận', 'muted'));
    skills.append(el('p', `Gợi ý theo vai trò · ${role.suggestedSkills.join(', ')}`, 'muted'));
  }
  const files = el('div', undefined, 'detail-group');
  const relatedFiles = [...new Set([...role.files, ...(role.live?.files ?? [])])];
  if (relatedFiles.length) files.append(el('strong', 'Tệp liên quan'), ...relatedFiles.map(file => el('code', file)));
  get('role-detail').replaceChildren(detail, skills, files);
}

function latestRunning(snapshot) {
  const scope = snapshot?.activity?.scope;
  const scoped = scope && snapshot.runs.find(run => run.repo === scope.repo && run.ticket === scope.ticket && run.run === scope.run);
  if (scoped) return scoped;
  const runs = snapshot?.runs ?? [];
  const newestByTicket = new Map();
  for (const run of runs) {
    const key = `${run.repo ?? ''}:${run.ticket ?? ''}`;
    if (!newestByTicket.has(key)) newestByTicket.set(key, run.id);
  }
  return runs.find(run => {
    const key = `${run.repo ?? ''}:${run.ticket ?? ''}`;
    if (run.ticket && newestByTicket.get(key) !== run.id) return false;
    return run.roles.some(role => role.status === 'working' && (!role.live || activityStatus(role.live)[0] === 'working'));
  }) ?? runs[0];
}

function paintSessionNotice(run) {
  const current = latestRunning(live.snapshot);
  const follow = get('follow-live');
  follow.setAttribute('aria-pressed', String(followLive));
  follow.textContent = followLive ? 'Đang theo dõi phiên chạy' : 'Theo dõi phiên đang chạy';
  const notice = get('session-notice');
  notice.hidden = showDemo || followLive || !run || run.nativeTeam;
  notice.dataset.history = String(!followLive);
  notice.textContent = !followLive && current?.id !== run?.id
    ? `Anh đang xem lịch sử ${run?.ticket ?? ''}. Công việc mới nhất: ${current?.ticket ?? ''} — bấm “Theo dõi phiên đang chạy” để chuyển tới.`
    : followLive ? `Tự theo dõi: ${run?.ticket ?? 'chờ công việc'}. Giao diện sẽ chuyển khi bắt đầu phiên khác.`
    : `Đang giữ phiên ${run?.ticket ?? ''} để anh đọc lịch sử. Bấm “Theo dõi phiên đang chạy” để bật tự chuyển.`;
}

function render() {
  const key = document.activeElement?.dataset.focusKey;
  const run = activeRun();
  if (run) activeView().selected = run.id;
  get('project-name').textContent = showDemo ? 'Mô phỏng' : monitored?.project.name ?? '';
  get('monitor').hidden = showDemo;
  get('skip-to-work').href = showDemo ? '#workspace' : '#monitor';
  get('team-layout').hidden = !showDemo && !monitored;
  get('map-toolbar').hidden = !showDemo && !monitored;
  get('map-context').textContent = run?.nativeTeam
    ? 'Phiên đang hiển thị hoạt động từ nguồn. Chưa có bàn giao hoặc kết quả kiểm chứng ghi vào nhật ký XSkill.'
    : 'Mỗi bàn hiển thị việc trong nhật ký và trạng thái trực tiếp của agent đã gắn với vai đó.';
  get('team-layout').querySelector('.runs').hidden = !run || Boolean(run.nativeTeam);
  get('team-layout').querySelector('.run-header').hidden = Boolean(run?.nativeTeam);
  get('follow-live').hidden = showDemo || (live.snapshot?.runs.length ?? 0) < 2;
  get('workflow').hidden = Boolean(run?.nativeTeam);
  get('radar-tab').hidden = false;
  if (showDemo && selectedTab === 'queue') changesTab('radar');
  get('demo-notice').hidden = !showDemo;
  paintSourceActivity();
  get('empty').hidden = Boolean(run);
  get('run-content').hidden = !run;
  paintRuns(run);
  paintSessionNotice(run);
  if (!run) {
    get('hud-summary').replaceChildren();
    const loaded = Boolean(live.snapshot);
    get('empty-title').textContent = loaded ? 'Chưa có nhật ký XSkill' : 'Đang tải War Room';
    get('empty-message').textContent = 'Đang chờ dữ liệu từ máy này.';
    return;
  }
  const flow = workflowOf(run);
  paintHeader(run, flow.result);
  get('agent-activity').hidden = true;
  if (!run.nativeTeam) paintWorkflow(run, flow);
  paintEvents(run);
  paintMap(run);
  paintDetails(run);
  changesTab(selectedTab);
  if (key) [...document.querySelectorAll('[data-focus-key]')].find(node => node.dataset.focusKey === key)?.focus({ preventScroll: true });
}

function paintSourceActivity() {
  const source = showDemo ? null : monitored;
  const root = source?.members[0];
  const chip = get('source-status');
  const panel = get('source-activity');
  chip.hidden = panel.hidden = !root;
  if (!root) return;
  const [state, label] = activityStatus(root);
  const name = source.sourceName || 'Nguồn';
  const current = root.operation || label;
  chip.textContent = `${name} · ${current}`;
  chip.dataset.state = state === 'working' ? 'live' : 'waiting';
  get('source-activity-title').textContent = `${name} · ${root.name}`;
  const status = get('source-activity-state');
  status.dataset.status = state;
  if (status.textContent !== current) status.textContent = current;
  const time = get('source-activity-time');
  time.hidden = !root.updatedAt;
  time.dateTime = root.updatedAt ?? '';
  time.textContent = root.updatedAt ? 'Tín hiệu lúc ' + formatter.format(new Date(root.updatedAt)) : '';
  const update = get('source-activity-update');
  update.hidden = !root.update;
  const prefix = root.updateAt ? 'Cập nhật lúc ' + formatter.format(new Date(root.updateAt)) : 'Cập nhật từ agent';
  update.replaceChildren(...(root.update ? [el('span', prefix, 'muted'), document.createTextNode(' · ' + root.update)] : []));
  const recent = get('source-recent');
  recent.hidden = !root.recent?.length;
  if (root.id !== recentSession) {
    recentSession = root.id;
    recent.open = true;
  }
  const list = get('source-recent-list');
  const items = root.recent ?? [];
  const key = JSON.stringify(items);
  if (list.dataset.key !== key) {
    list.dataset.key = key;
    list.replaceChildren(...items.map(item => {
      const row = el('li');
      row.append(when(item.ts), el('span', item.label));
      if (item.file) row.append(el('code', item.file));
      if (item.failed) row.append(status('fail'));
      return row;
    }));
  }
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
  demo.frameIndex = index;
  const frames = demo.frames;
  const previous = demo.snapshot?.runs[0]?.handoffs.at(-1)?.id;
  demo.snapshot = frames[index];
  const latest = demo.snapshot.runs[0]?.handoffs.at(-1)?.id;
  freshHandoff = latest !== previous ? latest : undefined;
  get('demo-progress').textContent = index === frames.length - 1 ? 'Đã chạy hết luồng' : 'Bước ' + (index + 1) + ' / ' + frames.length;
  render();
  if (index < frames.length - 1) demoTimer = setTimeout(() => demoFrame(index + 1), demo.interval);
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
      demo.interval = data.interval ?? 3400;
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

function moveLog(cursor) {
  logCursor = cursor;
  renderedLogKey = null;
  render();
  get('event-list').scrollTop = 0;
}
get('log-older').addEventListener('click', () => moveLog(currentLogPage.older));
get('log-newer').addEventListener('click', () => moveLog(currentLogPage.newer));
get('log-latest').addEventListener('click', () => moveLog(null));
get('handoffs-only').addEventListener('change', () => moveLog(null));
get('conversation-select').addEventListener('change', event => {
  selectedHandoff = event.target.value || undefined;
  const run = activeRun();
  freshHandoff = run ? currentHandoff(run)?.id : undefined;
  if (showDemo) clearTimeout(demoTimer);
  render();
  if (showDemo && !selectedHandoff && demo.frameIndex < demo.frames.length - 1) {
    demoTimer = setTimeout(() => demoFrame(demo.frameIndex + 1), demo.interval);
  }
});
get('latest-handoff').addEventListener('click', () => {
  get('handoffs-only').checked = true;
  logCursor = null;
  renderedLogKey = null;
  render();
  changesTab('log', true);
});
const tabs = [...document.querySelectorAll('[role="tab"]')];
tabs.forEach(button => {
  button.addEventListener('click', () => changesTab(button.dataset.tab));
  button.addEventListener('keydown', event => {
    const visible = tabs.filter(tab => !tab.hidden);
    const current = visible.indexOf(button);
    const target = { ArrowLeft: (current + visible.length - 1) % visible.length, ArrowRight: (current + 1) % visible.length, Home: 0, End: visible.length - 1 }[event.key];
    if (target === undefined) return;
    event.preventDefault();
    changesTab(visible[target].dataset.tab, true);
  });
});

function drawLiveFlow(run) {
  const events = [...run.events];
  for (const role of run.roles) {
    if (!role.live || activityStatus(role.live)[0] !== 'working') continue;
    const lastJournal = run.events.filter(e => !e.ignored && e.role === role.id).at(-1);
    const journalNewerFinished = Boolean(
      lastJournal && lastJournal.status !== 'working' &&
      (!role.live.updatedAt || lastJournal.ts > role.live.updatedAt)
    );
    if (!journalNewerFinished) {
      events.push({ role: role.id, status: 'working', ts: new Date().toISOString() });
    }
  }
  drawHandoffs(run.handoffs, freshHandoff, events, currentHandoff(run));
}

function updateActivityAge() {
  const now = Date.now();
  const run = activeRun();
  if (!run) return;
  const activity = get('live-activity');
  const seconds = Math.max(0, Math.floor((now - Date.parse(activity.dataset.ts)) / 1000));
  const recent = seconds < 15;
  activity.dataset.active = String(activity.dataset.status === 'working' && recent && !document.hidden);
  const age = activity.querySelector('.activity-age');
  if (age) age.textContent = seconds < 60 ? `Cập nhật ${seconds} giây trước` : `Cập nhật ${Math.floor(seconds / 60)} phút trước`;
  if (age && activity.dataset.status === 'working' && !recent) age.textContent += ' · Chưa nhận tín hiệu tiến trình mới';
  for (const node of document.querySelectorAll('.role-button')) {
    const active = node.dataset.liveState
      ? node.dataset.liveState === 'working'
      : node.dataset.status === 'working' && now - Date.parse(node.dataset.updatedAt) < 15000;
    node.dataset.active = String(active && !document.hidden);
  }
  drawLiveFlow(run);
}
setInterval(updateActivityAge, 1000);
document.addEventListener('visibilitychange', updateActivityAge);

get('follow-live').addEventListener('click', () => {
  showDemo = false;
  clearTimeout(demoTimer);
  get('demo-toggle').textContent = 'Chạy mô phỏng';
  followLive = true;
  live.selected = latestRunning(live.snapshot)?.id;
  resetSelection();
  changesTab('log');
  render();
});

monitorControl = startMonitor({
  onConnection(connected) {
    connection(connected ? 'live' : 'offline', connected ? 'War Room kết nối' : 'Mất kết nối · Đang thử lại');
  },
  onUpdate(detail, snapshot) {
    monitored = detail;
    updateMap(snapshot);
  }
});

for (const btn of document.querySelectorAll('[data-desk-mode]')) {
  btn.addEventListener('click', () => {
    const next = btn.dataset.deskMode;
    if (!['working', 'participating', 'all'].includes(next) || next === deskMode) return;
    deskMode = next;
    try { localStorage.setItem('xskill-desk-mode', deskMode); } catch {}
    render();
  });
}

get('stale-toggle')?.addEventListener('click', () => {
  if (!monitorControl) return;
  monitorControl.setIncludeStale(!monitorControl.getIncludeStale());
});

get('cto-ticket')?.addEventListener('input', event => {
  event.target.dataset.touched = event.target.value ? '1' : '';
});

get('cto-command-form')?.addEventListener('submit', async event => {
  event.preventDefault();
  if (!monitorControl) return;
  const { source, projectId } = monitorControl.getSelection();
  const action = get('cto-action').value;
  const ticket = get('cto-ticket').value.trim();
  const noteInput = get('cto-note');
  const feedback = get('cto-feedback');
  const note = noteInput.value.trim();
  if (!note || !projectId) return;
  feedback.textContent = 'Đang lưu chỉ đạo...';
  try {
    const response = await fetch('/api/cto-note', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ source, projectId, action, ticket, note })
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || 'Không gửi được chỉ đạo');
    noteInput.value = '';
    feedback.textContent = 'Đã ghi vào cto-inbox.md của dự án!';
    await monitorControl.refreshNow();
    setTimeout(() => { if (feedback.textContent.startsWith('Đã ghi')) feedback.textContent = ''; }, 3500);
  } catch (error) {
    feedback.textContent = error.message;
  }
});

function updateMap(snapshot) {
  const oldRun = live.snapshot?.runs.find(run => run.id === live.selected);
  const next = followLive ? latestRunning(snapshot) : snapshot?.runs.find(run => run.id === live.selected);
  if (!next || next.id !== oldRun?.id) {
    followLive = true;
    live.selected = (next ?? latestRunning(snapshot))?.id;
    if (!showDemo) {
      resetSelection();
      changesTab('radar');
    }
  }
  const handoff = next?.handoffs.at(-1)?.id;
  if (!showDemo && oldRun?.id === next?.id && handoff && handoff !== oldRun?.handoffs.at(-1)?.id) freshHandoff = handoff;
  live.snapshot = snapshot;
  if (!showDemo) render();
}

