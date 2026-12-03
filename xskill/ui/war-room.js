import { drawHandoffs } from './war-room-map.js';
import { logPage } from './war-room-log.js';
import { workflowOf } from './war-room-flow.js';
import { activityStatus, startMonitor } from './war-room-monitor.js';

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
let monitored;
let nativeSnapshot;
let mapMode = 'agents';
let recentSession;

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
  get('hud-summary').replaceChildren(
    ...(run.nativeTeam ? [] : [outcome]),
    ...(run.nativeTeam && run.roles.length === 1 ? [] : [el('span', run.nativeTeam ?
      (run.roles.length - 1) + ' agent phụ' : 'Bàn giao ' + run.handoffs.length)])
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
      const update = run.events.filter(event => !event.ignored && event.role === role.id).at(-1);
      if (update) button.dataset.updatedAt = update.ts;
      button.setAttribute('aria-pressed', String(role.id === selectedRole));
      const inactive = role.status === 'unassigned' && run.requiredRoles.length > 0 && !run.requiredRoles.includes(role.id);
      const avatar = el('span', undefined, 'avatar');
      avatar.setAttribute('aria-hidden', 'true');
      const identity = el('span', undefined, 'role-identity');
      identity.append(el('strong', role.name), inactive ? el('span', 'Không áp dụng', 'status') : status(role.status));
      button.append(avatar, identity);
      const activity = role.task || (!run.nativeTeam && (role.actor?.id || role.loadedSkills[0] || role.suggestedSkills[0]));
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
  const detail = get('handoff-detail');
  detail.hidden = !latest;
  detail.replaceChildren();
  if (latest) {
    const header = el('div', undefined, 'handoff-heading');
    header.append(el('strong', `${roleName(run, latest.from)} → ${roleName(run, latest.to)}`), when(latest.ts));
    detail.append(el('h2', latest.delegation ? 'Phân công agent' : 'Bàn giao mới nhất'), header, el('p', latest.handoff, 'handoff-message'));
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
  if (!run.nativeTeam) {
    skills.append(el('strong', 'Skill đã nạp được ghi nhận'), el('p', role.loadedSkills.join(', ') || 'Chưa ghi nhận', 'muted'));
    skills.append(el('p', `Gợi ý theo vai trò · ${role.suggestedSkills.join(', ')}`, 'muted'));
  }
  const files = el('div', undefined, 'detail-group');
  if (role.files.length) files.append(el('strong', 'Tệp liên quan'), ...role.files.map(file => el('code', file)));
  get('role-detail').replaceChildren(detail, skills, files);
}

function latestRunning(snapshot) {
  const scope = snapshot?.activity?.scope;
  const scoped = scope && snapshot.runs.find(run => run.repo === scope.repo && run.ticket === scope.ticket && run.run === scope.run);
  if (scoped) return scoped;
  return snapshot?.runs.find(run => run.roles.some(role => role.status === 'working')) ?? snapshot?.runs[0];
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
  get('monitor').dataset.mapMode = mapMode;
  get('skip-to-work').href = showDemo ? '#workspace' : '#monitor';
  get('team-layout').hidden = !showDemo && !run;
  get('team-layout').dataset.nativeTeam = String(Boolean(run?.nativeTeam));
  get('team-layout').dataset.solo = String(Boolean(run?.nativeTeam && run.roles.length === 1));
  get('map-toolbar').hidden = showDemo || !monitored;
  get('map-views').hidden = !monitored?.runs.length;
  get('map-agents').setAttribute('aria-pressed', String(mapMode === 'agents'));
  get('map-workflow').setAttribute('aria-pressed', String(mapMode === 'workflow'));
  get('map-heading').textContent = mapMode === 'agents' ? 'Bản đồ agent' : 'Luồng công việc XSkill';
  get('map-context').textContent = mapMode === 'workflow' ? 'Vai trò và bàn giao đã ghi trong nhật ký XSkill.'
    : monitored?.members.length > 1 ? `Kiến trúc sư trưởng và ${monitored.members.length - 1} agent phụ`
    : 'Kiến trúc sư trưởng · Chưa ghi nhận agent phụ trong phiên';
  get('team-layout').querySelector('.runs').hidden = Boolean(run?.nativeTeam);
  get('team-layout').querySelector('.run-header').hidden = Boolean(run?.nativeTeam);
  get('follow-live').hidden = showDemo || (live.snapshot?.runs.length ?? 0) < 2;
  get('workflow').hidden = Boolean(run?.nativeTeam);
  get('radar-tab').hidden = Boolean(run?.nativeTeam);
  if (run?.nativeTeam && selectedTab === 'radar') {
    if (run.roles.length === 1) {
      selectedRole = 'architect';
      changesTab('role');
    } else changesTab('log');
  }
  get('demo-notice').hidden = !showDemo;
  paintSourceActivity();
  get('empty').hidden = Boolean(run);
  get('run-content').hidden = !run;
  paintRuns(run);
  paintSessionNotice(run);
  if (!run) {
    get('hud-summary').replaceChildren();
    const loaded = Boolean(live.snapshot);
    get('empty-title').textContent = loaded ? 'Chưa có phiên làm việc' : 'Đang tải War Room';
    get('empty-message').textContent = loaded ? 'Phiên mới sẽ hiện ở đây khi XSkill ghi sự kiện đầu tiên.' : 'Đang chờ dữ liệu từ máy này.';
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
  if (run.nativeTeam && monitored) {
    const [root, ...children] = monitored.members;
    for (const member of [root, ...children]) {
      if (member.mode === 'processing' || member.mode === 'tool') {
        events.push({ role: member === root ? 'architect' : member.id, status: 'working', ts: new Date().toISOString() });
      }
    }
  }
  drawHandoffs(run.handoffs, freshHandoff, events);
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
    const fresh = run.nativeTeam || now - Date.parse(node.dataset.updatedAt) < 15000;
    node.dataset.active = String(node.dataset.status === 'working' && fresh && !document.hidden);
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

startMonitor({
  onConnection(connected) {
    connection(connected ? 'live' : 'offline', connected ? 'War Room kết nối' : 'Mất kết nối · Đang thử lại');
  },
  onUpdate(detail, snapshot) {
    if (detail?.members[0]?.id !== monitored?.members[0]?.id || !detail?.runs.length) mapMode = 'agents';
    monitored = detail;
    nativeSnapshot = snapshot;
    updateMap();
  }
});

function updateMap() {
  const snapshot = mapMode === 'workflow' && monitored
    ? { project: monitored.project.name, runs: monitored.runs }
    : nativeSnapshot;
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

for (const [id, mode] of [['map-agents', 'agents'], ['map-workflow', 'workflow']]) {
  get(id).addEventListener('click', () => {
    if (mapMode === mode) return;
    mapMode = mode;
    followLive = true;
    updateMap();
  });
}
