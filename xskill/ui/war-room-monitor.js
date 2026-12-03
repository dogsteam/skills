const get = id => document.getElementById(id);
const modes = {
  processing: ['working', 'Đang xử lý'], tool: ['working', 'Đang dùng công cụ'],
  sleeping: ['waiting', 'Đang tạm chờ'],
  waiting: ['waiting', 'Đang chờ tín hiệu'], idle: ['idle', 'Không có lượt đang chạy'],
  unknown: ['unassigned', 'Chưa có tín hiệu hoạt động']
};

function node(tag, text, className) {
  const element = document.createElement(tag);
  if (text) element.textContent = text;
  if (className) element.className = className;
  return element;
}

export function activityStatus(member) {
  return modes[member.mode] ?? modes.unknown;
}

function time(ts) {
  return ts ? new Date(ts).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' }) : 'Chưa có cập nhật';
}

function renderFiles(parent, title, files) {
  if (!files.length) return;
  const group = node('details', '', 'monitor-files');
  group.append(node('summary', title + ' (' + files.length + ')'));
  const list = node('ul');
  for (const file of files) {
    const row = node('li');
    row.append(node('code', file));
    list.append(row);
  }
  group.append(list);
  parent.append(group);
}

function renderDetail(detail) {
  const panel = get('monitor-detail');
  const openGroups = [...panel.querySelectorAll('details')].map(group => group.open);
  const [root, ...children] = detail.members;
  const [state, label] = activityStatus(root);
  const heading = node('div', '', 'monitor-heading');
  const completion = node('span', label, 'status');
  completion.dataset.status = state;
  heading.append(node('h1', children.length ? detail.project.name : root.name), completion);
  const summary = node('div', '', 'monitor-summary');
  const latestRole = detail.runs.flatMap(run => run.events).filter(event =>
    !event.ignored && event.role && event.task
  ).toSorted((a, b) => b.ts.localeCompare(a.ts))[0];
  summary.append(node('h2', root.title || 'Phiên chưa có tiêu đề'));
  summary.append(node('p', 'Cập nhật ' + time(root.updatedAt), 'muted'));
  if (!children.length && latestRole && latestRole.task !== root.update) {
    const journal = node('section', '', 'monitor-journal');
    journal.append(node('h3', 'Cập nhật gần nhất từ XSkill'), node('p', latestRole.task, 'monitor-update'),
      node('p', time(latestRole.ts), 'muted'));
    summary.append(journal);
  }
  const files = [...new Set(detail.members.flatMap(member => member.files))];
  renderFiles(summary, 'Tệp phiên đã ghi nhận', files);
  renderFiles(summary, 'Thay đổi trong thư mục Git (mọi nguồn)', detail.workingTree);
  panel.replaceChildren(heading, summary);
  [...panel.querySelectorAll('details')].forEach((group, index) => { group.open = Boolean(openGroups[index]); });
}

function teamSnapshot(detail) {
  const [root] = detail.members;
  const roleId = id => id === root.id ? 'architect' : id;
  const names = new Map();
  const roles = detail.members.map((member, index) => {
    const count = (names.get(member.name) ?? 0) + 1;
    names.set(member.name, count);
    return {
      id: roleId(member.id), name: count > 1 ? member.name + ' (' + count + ')' : member.name,
      group: index ? 'Agent phụ' : 'Điều phối', status: activityStatus(member)[0],
      task: member.operation || member.update || member.title || '',
      actor: { id: member.name, kind: 'agent' }, files: member.files, suggestedSkills: [], loadedSkills: []
    };
  });
  const events = detail.members.flatMap((member, index) => {
    const role = roles[index];
    return member.updatedAt ? [{ id: member.id, ts: member.updatedAt, role: role.id, status: role.status, task: role.task }] : [];
  });
  const handoffs = detail.members.filter(member => member.parent && member.updatedAt).map(member => ({
    id: 'agent-' + member.id, from: roleId(member.parent), to: roleId(member.id), ts: member.updatedAt,
    handoff: member.title || 'Đã khởi tạo agent phụ', delegation: true
  }));
  events.push(...handoffs);
  events.sort((a, b) => a.ts.localeCompare(b.ts));
  return { project: detail.project.name, runs: [{
    id: root.id, repo: detail.project.name, ticket: root.title || 'Phiên đang theo dõi',
    mission: '', updatedAt: root.updatedAt, roles, handoffs, events, requiredRoles: [],
    gates: {}, responsibilities: {}, approval: null, nativeTeam: true
  }] };
}

function updateOptions(select, placeholder, options) {
  const signature = JSON.stringify([placeholder, options]);
  if (select.dataset.options === signature) return;
  const selected = select.value;
  select.replaceChildren(new Option(placeholder, ''), ...options.map(option => {
    const item = new Option(option.label, option.id);
    if (option.hint) item.title = option.hint;
    return item;
  }));
  select.value = options.some(option => option.id === selected) ? selected : '';
  select.dataset.options = signature;
}

export function startMonitor({ onUpdate, onConnection }) {
  const project = get('monitor-project');
  const session = get('monitor-session');
  const sourceButtons = [...document.querySelectorAll('[data-source]')];
  let source = null;
  let inventory = [];
  let request;
  let signature;

  function empty(heading, copy) {
    const placeholder = get('monitor-empty');
    placeholder.querySelector('h1').textContent = heading;
    placeholder.querySelector('p').textContent = copy;
    placeholder.hidden = false;
    get('monitor-detail').hidden = true;
  }

  function paintProjects() {
    const current = inventory.find(item => item.id === source);
    const projects = current?.projects ?? [];
    updateOptions(project, source ? 'Chọn dự án' : 'Chọn nguồn trước', projects.map(item => ({
      id: item.id, label: projects.filter(other => other.name === item.name).length > 1 ? item.directory : item.name,
      hint: item.directory
    })));
    project.disabled = !projects.length;
    if (project.value && current?.available) return;
    get('monitor-session-field').hidden = true;
    if (!source) empty('Chọn nguồn theo dõi', 'Chọn Codex hoặc Antigravity để xem các dự án có phiên trên máy này.');
    else if (!current?.available) empty('Chưa đọc được nguồn', 'War Room sẽ tự thử lại khi dữ liệu trên máy sẵn sàng.');
    else if (!projects.length) empty('Chưa có dự án', 'Mở một dự án và bắt đầu phiên làm việc trong nguồn đã chọn.');
    else empty('Chọn dự án để xem hoạt động', 'War Room sẽ mở phiên mới nhất của dự án.');
  }

  async function requestJson(url, signal) {
    const response = await fetch(url, { signal });
    if (!response.ok) throw new Error('HTTP ' + response.status);
    return response.json();
  }

  async function refresh() {
    request?.abort();
    const controller = new AbortController();
    request = controller;
    try {
      inventory = await requestJson('/api/sources', controller.signal);
      if (controller.signal.aborted) return;
      onConnection(true);
      paintProjects();
      if (!project.value) {
        signature = undefined;
        onUpdate(null, null);
        return;
      }
      const query = new URLSearchParams({ source, project: project.value });
      if (session.value) query.set('session', session.value);
      const detail = await requestJson('/api/monitor?' + query, controller.signal);
      if (controller.signal.aborted) return;
      detail.sourceName = inventory.find(item => item.id === source)?.name;
      updateOptions(session, 'Phiên mới nhất', detail.sessions.map(item => ({
        id: item.id, label: item.title || 'Phiên chưa có tiêu đề', hint: time(item.updatedAt)
      })));
      get('monitor-session-field').hidden = detail.sessions.length < 2;
      get('monitor-empty').hidden = true;
      get('monitor-detail').hidden = false;
      const serialized = JSON.stringify(detail);
      if (serialized === signature) return;
      signature = serialized;
      renderDetail(detail);
      onUpdate(detail, teamSnapshot(detail));
    } catch (error) {
      if (controller.signal.aborted) return;
      onConnection(false);
      signature = undefined;
      onUpdate(null, null);
      if (error.message === 'HTTP 404' && session.value) session.value = '';
      if (source) empty('Chưa tải được hoạt động', 'War Room đang thử kết nối lại.');
    }
  }

  function changed() {
    signature = undefined;
    onUpdate(null, null);
    if (project.value) empty('Đang tải phiên làm việc', 'Đang đọc cập nhật của dự án đã chọn.');
    refresh();
  }

  for (const button of sourceButtons) {
    button.addEventListener('click', () => {
      if (source === button.dataset.source) return;
      source = button.dataset.source;
      for (const option of sourceButtons) option.setAttribute('aria-pressed', String(option === button));
      project.value = '';
      session.value = '';
      paintProjects();
      changed();
    });
  }
  project.addEventListener('change', () => {
    session.value = '';
    get('monitor-session-field').hidden = true;
    changed();
  });
  session.addEventListener('change', changed);
  refresh();
  setInterval(refresh, 3000);
}
