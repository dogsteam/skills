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
  if (member.mode === 'idle' && member.turnStatus === 'failed') return ['blocked', 'Lượt dừng lỗi'];
  if (member.mode === 'idle' && member.turnStatus === 'completed') return ['done', 'Hoàn tất lượt'];
  return modes[member.mode] ?? modes.unknown;
}

function inferSeatId(member) {
  const hint = [member.roleHint, member.name].filter(Boolean).join(' ').toLowerCase();
  if (!hint) return null;
  if (/\bqa[-_ ]?vitest\b|\bvitest\b/.test(hint)) return 'qa-vitest';
  if (/\bqa[-_ ]?playwright\b|\bplaywright\b/.test(hint)) return 'qa-playwright';
  if (/\breview(er)?\b|code[-_ ]?review/.test(hint)) return 'reviewer';
  if (/\b(fe|frontend)[-_ ]?dev\b|\bfrontend\b/.test(hint)) return 'fe-dev';
  if (/\b(be|backend)[-_ ]?dev\b|\bbackend\b/.test(hint)) return 'be-dev';
  if (/\bgit[-_ ]?ci\b|\bci[-_ ]?cd\b/.test(hint)) return 'git-ci';
  if (/\bdeploy\b|\brelease\b/.test(hint)) return 'deploy';
  if (/\b(ux|ui[-_ ]?ux|designer)\b/.test(hint)) return 'ux';
  if (/\b(pm|product[-_ ]?manager)\b/.test(hint)) return 'pm';
  if (/\b(po|product[-_ ]?owner)\b/.test(hint)) return 'po';
  if (/\b(audit|secretary|pitfall)\b/.test(hint)) return 'secretary';
  return null;
}

function inferRoom(member) {
  const hint = [member.roleHint, member.name].filter(Boolean).join(' ').toLowerCase();
  if (!hint) return 'unassigned';
  if (/\b(qa|vitest|playwright|test|tester|review|reviewer)\b|_qa\b|qa_/.test(hint)) return 'quality';
  if (/\b(dev|backend|frontend|coder|engineer)\b|_dev\b|dev_/.test(hint)) return 'development';
  if (/\b(git|ci|deploy|release|devops|ops)\b|_ops\b/.test(hint)) return 'operations';
  if (/\b(pm|po|ux|ui|design|plan|audit|secretary)\b/.test(hint)) return 'planning';
  return 'unassigned';
}

function liveDisplayName(member, indexByName) {
  const base = member.roleHint && member.roleHint.toLowerCase() !== member.name.toLowerCase()
    ? `${member.name} · ${member.roleHint}`
    : member.name;
  const count = (indexByName.get(base) ?? 0) + 1;
  indexByName.set(base, count);
  return count > 1 ? `${base} (${count})` : base;
}

function latestToolSummary(member) {
  const item = member.recent?.[0];
  if (!item) return '';
  return item.file ? `${item.label} ${item.file}` : item.label;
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

const staleSubagentMs = 6 * 3600_000;

export function computeTruthDiagnostics(detail, run) {
  if (!detail?.members?.length) return { alerts: [], signals: [] };
  const [root, ...children] = detail.members;
  const now = Date.now();
  const alerts = [];

  let lastEditAt = null;
  let lastTestPassAt = null;
  let lastTestFailAt = null;
  const editedFiles = new Set();
  for (const m of detail.members) {
    if (m.lastEditAt && (!lastEditAt || m.lastEditAt > lastEditAt)) lastEditAt = m.lastEditAt;
    if (m.lastTestPassAt && (!lastTestPassAt || m.lastTestPassAt > lastTestPassAt)) lastTestPassAt = m.lastTestPassAt;
    if (m.lastTestFailAt && (!lastTestFailAt || m.lastTestFailAt > lastTestFailAt)) lastTestFailAt = m.lastTestFailAt;
    for (const f of m.files ?? []) editedFiles.add(f.split(/[\\/]/).at(-1));
  }

  const qaOrReviewRanAfterEdit = lastEditAt
    ? children.some(c => {
        const seat = inferSeatId(c) || inferRoom(c);
        return (seat === 'reviewer' || seat === 'qa-vitest' || seat === 'qa-playwright' || seat === 'quality') &&
          c.updatedAt && c.updatedAt >= lastEditAt;
      })
    : children.some(c => inferRoom(c) === 'quality');

  for (const m of detail.members) {
    if (m.quotaExhausted || m.turnStatus === 'failed') {
      alerts.push({
        level: 'crit',
        text: `${m.name}: Bị dừng giữa chừng (hết quota hoặc lỗi thực thi công cụ).`
      });
    } else if (m.mode === 'waiting' || (m.hasRunningBgTask && m.updatedAt && now - Date.parse(m.updatedAt) > 10 * 60_000)) {
      alerts.push({
        level: 'warn',
        text: `${m.name}: Đang chạy nền / chờ tín hiệu quá 10 phút chưa có bước mới.`
      });
    }
  }

  const anyWorking = detail.members.some(m => m.mode === 'processing' || m.mode === 'tool');
  if (lastEditAt && !anyWorking && (!lastTestPassAt || lastTestPassAt < lastEditAt)) {
    alerts.push({
      level: 'crit',
      text: 'Đã sửa mã nguồn nhưng chưa thấy lệnh kiểm thử / kiểm tra cú pháp nào PASS sau lần sửa cuối!'
    });
  }
  if (lastTestFailAt && (!lastTestPassAt || lastTestFailAt > lastTestPassAt)) {
    alerts.push({
      level: 'crit',
      text: 'Lệnh kiểm thử / kiểm tra gần nhất trong phiên trả về mã lỗi (FAIL)!'
    });
  }
  const claimsDone = /\b(pass|đã xong|hoàn tất|đã push|ready for review)\b/i.test(root.update || '');
  if (lastEditAt && claimsDone && !qaOrReviewRanAfterEdit) {
    alerts.push({
      level: 'warn',
      text: 'Báo hoàn tất sau khi sửa tệp nhưng chưa thấy subagent Reviewer / QA độc lập chạy sau thời điểm sửa.'
    });
  }
  const allGatesPending = run && !run.nativeTeam && Object.values(run.gates ?? {}).length === 0;
  if (allGatesPending && (lastTestPassAt || claimsDone)) {
    alerts.push({
      level: 'info',
      text: 'Agent chưa ghi cổng kiểm chứng XSkill bằng lệnh — đối chiếu trực tiếp bằng bảng Tín hiệu thực tế bên dưới.'
    });
  }

  const gitClean = (detail.workingTree?.length ?? 0) === 0;
  const signals = [
    {
      label: 'Thư mục Git',
      status: gitClean ? 'pass' : 'waiting',
      note: gitClean ? 'Sạch (0 tệp dở dang)' : `${detail.workingTree.length} tệp đang thay đổi chưa commit`
    },
    {
      label: 'Tệp sửa trong phiên',
      status: editedFiles.size ? 'working' : 'idle',
      note: editedFiles.size ? [...editedFiles].slice(0, 4).join(', ') : 'Chưa sửa tệp ở lượt gần đây'
    },
    {
      label: 'Lệnh Test / Check thật',
      status: lastTestFailAt && (!lastTestPassAt || lastTestFailAt > lastTestPassAt) ? 'fail'
        : lastTestPassAt ? 'pass' : 'pending',
      note: lastTestFailAt && (!lastTestPassAt || lastTestFailAt > lastTestPassAt) ? `Lỗi lúc ${time(lastTestFailAt)}`
        : lastTestPassAt ? `Exit 0 lúc ${time(lastTestPassAt)}` : 'Chưa bắt gặp lệnh test ở đuôi phiên'
    },
    {
      label: 'Review / QA độc lập',
      status: qaOrReviewRanAfterEdit ? 'pass' : lastEditAt ? 'waiting' : 'idle',
      note: qaOrReviewRanAfterEdit ? 'Đã có subagent QA/Reviewer kiểm tra'
        : lastEditAt ? 'Chưa chạy sau lần sửa tệp cuối' : 'Chưa phát sinh sửa tệp'
    }
  ];

  return { alerts, signals };
}

export function teamSnapshot(detail, { includeStale = false, now = Date.now() } = {}) {
  const [root, ...allChildren] = detail.members;
  let staleCount = 0;
  const activeChildren = allChildren.filter(member => {
    if (includeStale) return true;
    const [liveState] = activityStatus(member);
    if (liveState === 'working' || liveState === 'waiting' || liveState === 'blocked') return true;
    const age = member.updatedAt ? now - Date.parse(member.updatedAt) : 0;
    if (Number.isFinite(age) && age > staleSubagentMs) {
      staleCount++;
      return false;
    }
    return true;
  });
  const visibleMembers = [root, ...activeChildren];

  const emptyRun = {
    id: root.id, repo: detail.project.name, ticket: root.title || 'Phiên đang theo dõi',
    mission: '', updatedAt: root.updatedAt ?? null, roles: [
      { id: 'cto', name: 'CTO', status: 'unassigned', files: [], suggestedSkills: [], loadedSkills: [] },
      { id: 'architect', name: 'KTS trưởng', status: 'unassigned', files: [], suggestedSkills: [], loadedSkills: [] }
    ],
    handoffs: [], events: [], requiredRoles: [], gates: {}, responsibilities: {}, approval: null, nativeTeam: true
  };
  const runs = (detail.runs.length ? detail.runs : [emptyRun]).map(run => {
    const roles = run.roles.map(role => ({ ...role }));
    const seatByAgent = new Map();
    const runtimeRoles = [];
    const nameCounts = new Map();
    const inferredCounts = new Map();
    const inferredSeatByMember = new Map();
    for (const member of visibleMembers.slice(1)) {
      const candidate = (member.roleHint && roles.some(r => r.id === member.roleHint && r.id !== 'cto'))
        ? member.roleHint : inferSeatId(member);
      if (candidate) {
        inferredSeatByMember.set(member.id, candidate);
        inferredCounts.set(candidate, (inferredCounts.get(candidate) ?? 0) + 1);
      }
    }
    for (const member of visibleMembers) {
      // Priority 1: root -> architect. Priority 2: exact actor ID match. Priority 3: unique inferred seat ID.
      const idMatches = roles.filter(role => !role.live && role.id !== 'cto' &&
        role.actor?.kind === 'agent' && role.actor.id === member.id);
      const inferred = inferredSeatByMember.get(member.id);
      const hintMatch = inferred && inferredCounts.get(inferred) === 1
        ? roles.find(role => !role.live && role.id !== 'cto' && role.id === inferred)
        : null;
      const seat = member === root ? roles.find(role => role.id === 'architect')
        : idMatches.length === 1 ? idMatches[0]
        : hintMatch ?? null;
      if (seat) {
        seat.live = member;
        seatByAgent.set(member.id, seat.id);
      } else {
        seatByAgent.set(member.id, member.id);
        const [liveState] = activityStatus(member);
        runtimeRoles.push({
          id: member.id,
          name: liveDisplayName(member, nameCounts),
          room: inferRoom(member),
          status: liveState,
          task: member.operation || member.update || member.title || latestToolSummary(member),
          live: member,
          actor: { id: member.id, kind: 'agent' },
          files: member.files ?? [],
          loadedSkills: [],
          suggestedSkills: []
        });
      }
    }
    const nativeHandoffs = visibleMembers.filter(member => member.parent && seatByAgent.has(member.parent)).flatMap(member => {
      const from = seatByAgent.get(member.parent);
      const to = seatByAgent.get(member.id);
      if (from === to || run.handoffs.some(event => event.from === from && event.to === to)) return [];
      const summary = member.brief || member.roleTitle || member.title ||
        (member.roleHint ? `Giao ${member.name} phụ trách ${member.roleHint}.` : `Đã khởi tạo agent phụ ${member.name}.`);
      return [{
        id: 'agent-' + member.id, from, to,
        ts: member.updateAt || member.updatedAt || root.updatedAt,
        actor: { id: root.name, kind: 'agent' },
        handoff: summary, delegation: true
      }];
    });
    const mergedHandoffs = [...run.handoffs, ...nativeHandoffs]
      .sort((a, b) => (a.ts ?? '').localeCompare(b.ts ?? ''));
    const nativeEvents = run.nativeTeam ? [
      ...visibleMembers.flatMap(member => {
        const seatId = seatByAgent.get(member.id);
        const [liveState, label] = activityStatus(member);
        const rows = [];
        const ts = member.updateAt || member.updatedAt;
        if (ts) {
          rows.push({
            id: 'live-' + member.id, ts, role: seatId, status: liveState,
            actor: { id: member.name, kind: 'agent' },
            task: member.update || member.operation || member.title || label
          });
        }
        for (const [idx, item] of (member.recent ?? []).entries()) {
          if (!item.ts) continue;
          rows.push({
            id: `tool-${member.id}-${idx}`, ts: item.ts, role: seatId,
            status: item.failed ? 'blocked' : 'done',
            actor: { id: member.name, kind: 'agent' },
            task: item.file ? `${item.label}: ${item.file}` : item.label
          });
        }
        return rows;
      }),
      ...nativeHandoffs
    ].sort((a, b) => (a.ts ?? '').localeCompare(b.ts ?? '')) : run.events;
    return {
      ...run,
      roles: [...roles, ...runtimeRoles],
      handoffs: mergedHandoffs,
      events: nativeEvents,
      staleSubagentCount: staleCount
    };
  });
  return { project: detail.project.name, staleSubagentCount: staleCount, runs };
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
  const projectButtons = get('monitor-projects');
  const session = get('monitor-session');
  const sourceButtons = [...document.querySelectorAll('[data-source]')];
  const sourceSummary = get('source-summary');
  const projectsLegend = get('projects-legend');
  const sourceSwitcher = get('source-switcher');
  let saved = {};
  try { saved = JSON.parse(localStorage.getItem('xskill-monitor-v2')) || {}; } catch {}
  let source = sourceButtons.some(button => button.dataset.source === saved.source) ? saved.source : 'antigravity';
  let project = typeof saved.project === 'string' ? saved.project : '';
  let openFirstProject = !project;
  let includeStale = false;
  let lastDetail = null;
  let inventory = [];
  let request;
  let pollTimer = null;
  let pollToken = 0;
  let consecutiveFailures = 0;
  let signature;

  function empty(heading, copy) {
    const placeholder = get('monitor-empty');
    placeholder.querySelector('h1').textContent = heading;
    placeholder.querySelector('p').textContent = copy;
    placeholder.hidden = false;
    get('monitor-detail').hidden = true;
  }

  function clearScheduledPoll() {
    if (!pollTimer) return;
    clearTimeout(pollTimer);
    pollTimer = null;
  }

  function scheduleNext(delayMs = 2500) {
    clearScheduledPoll();
    pollTimer = setTimeout(() => {
      pollTimer = null;
      refresh();
    }, delayMs);
  }

  function paintProjects() {
    const current = inventory.find(item => item.id === source);
    const projects = current?.available ? current.projects : [];
    const sourceLabel = current?.name || (source === 'antigravity' ? 'Antigravity' : 'Codex');
    if (sourceSummary) sourceSummary.textContent = 'Nguồn: ' + sourceLabel;
    if (projectsLegend) projectsLegend.textContent = `Dự án đang hoạt động (${sourceLabel})`;
    for (const button of sourceButtons) button.setAttribute('aria-pressed', String(button.dataset.source === source));
    if (projects.length && openFirstProject) {
      project = projects[0].id;
      openFirstProject = false;
    }
    if (current?.available && project && !projects.some(item => item.id === project)) {
      project = projects[0]?.id ?? '';
    }
    const options = projects.map(item => ({
      id: item.id, label: projects.filter(other => other.name === item.name).length > 1 ? item.directory : item.name,
      hint: item.directory
    }));
    const key = JSON.stringify(options);
    if (projectButtons.dataset.options !== key) {
      const focusedProject = document.activeElement?.dataset.project;
      projectButtons.replaceChildren(...options.map(item => {
        const button = node('button', item.label, 'button');
        button.type = 'button';
        button.dataset.project = item.id;
        button.title = item.hint ?? item.label;
        button.addEventListener('click', () => {
          if (project === item.id) return;
          project = item.id;
          session.value = '';
          get('monitor-session-field').hidden = true;
          paintProjects();
          changed();
        });
        return button;
      }));
      projectButtons.dataset.options = key;
      [...projectButtons.children].find(button => button.dataset.project === focusedProject)?.focus({ preventScroll: true });
    }
    for (const button of projectButtons.children) button.setAttribute('aria-pressed', String(button.dataset.project === project));
    if (project && current?.available) return;
    get('monitor-session-field').hidden = true;
    if (!source) empty('Chọn dự án', 'Chọn dự án Antigravity để theo dõi hoạt động thời gian thực.');
    else if (!current?.available) empty('Chưa đọc được nguồn', 'War Room sẽ tự thử lại khi dữ liệu trên máy sẵn sàng.');
    else if (!projects.length) empty('Chưa có dự án', 'Mở một dự án trong Antigravity để bắt đầu theo dõi.');
    else empty('Chọn dự án để xem hoạt động', 'War Room sẽ mở phiên mới nhất của dự án.');
  }

  async function requestJson(url, signal) {
    const combinedSignal = typeof AbortSignal.any === 'function' && typeof AbortSignal.timeout === 'function'
      ? AbortSignal.any([signal, AbortSignal.timeout(8000)])
      : signal;
    const response = await fetch(url, { signal: combinedSignal });
    if (!response.ok) {
      const error = new Error('HTTP ' + response.status);
      error.status = response.status;
      throw error;
    }
    return response.json();
  }

  async function fetchDetailWithSessionFallback(signal) {
    const query = new URLSearchParams({ source, project });
    if (session.value) query.set('session', session.value);
    try {
      return await requestJson('/api/monitor?' + query, signal);
    } catch (error) {
      if (error.status === 404 && session.value && !signal.aborted) {
        session.value = '';
        const retryQuery = new URLSearchParams({ source, project });
        return requestJson('/api/monitor?' + retryQuery, signal);
      }
      throw error;
    }
  }

  async function refresh(forceAbort = false) {
    clearScheduledPoll();
    if (request && !forceAbort) return;
    if (forceAbort) request?.abort();
    const controller = new AbortController();
    const token = ++pollToken;
    request = controller;
    let nextDelay = 2500;
    try {
      const nextInventory = await requestJson('/api/sources', controller.signal);
      if (controller.signal.aborted || token !== pollToken) return;
      inventory = nextInventory;
      paintProjects();
      if (!project || !inventory.find(item => item.id === source)?.available) {
        consecutiveFailures = 0;
        onConnection(true);
        signature = undefined;
        lastDetail = null;
        onUpdate(null, null);
        return;
      }
      const detail = await fetchDetailWithSessionFallback(controller.signal);
      if (controller.signal.aborted || token !== pollToken) return;
      consecutiveFailures = 0;
      onConnection(true);
      try {
        detail.sourceName = inventory.find(item => item.id === source)?.name;
        detail.sourceId = source;
        updateOptions(session, 'Phiên mới nhất', detail.sessions.map(item => ({
          id: item.id, label: item.title || 'Phiên chưa có tiêu đề', hint: time(item.updatedAt)
        })));
        get('monitor-session-field').hidden = detail.sessions.length < 2;
        get('monitor-empty').hidden = true;
        get('monitor-detail').hidden = false;
        try { localStorage.setItem('xskill-monitor-v2', JSON.stringify({ source, project })); } catch {}
        const serialized = JSON.stringify({ detail, includeStale });
        if (serialized === signature) return;
        signature = serialized;
        lastDetail = detail;
        renderDetail(detail);
        onUpdate(detail, teamSnapshot(detail, { includeStale }));
      } catch (renderError) {
        console.error('War Room render:', renderError);
      }
    } catch (error) {
      if (controller.signal.aborted || token !== pollToken) return;
      consecutiveFailures += 1;
      nextDelay = consecutiveFailures === 1 ? 1000 : 2500;
      if (error.status === 404 && session.value) session.value = '';
      if (consecutiveFailures >= 2) {
        onConnection(false);
        if (!lastDetail && source) {
          signature = undefined;
          onUpdate(null, null);
          empty('Chưa tải được hoạt động', 'War Room đang thử kết nối lại.');
        }
      }
    } finally {
      if (request === controller) request = null;
      if (token === pollToken) scheduleNext(nextDelay);
    }
  }

  function changed() {
    signature = undefined;
    lastDetail = null;
    consecutiveFailures = 0;
    onUpdate(null, null);
    if (project) empty('Đang tải phiên làm việc', 'Đang đọc cập nhật của dự án đã chọn.');
    refresh(true);
  }

  for (const button of sourceButtons) {
    button.addEventListener('click', () => {
      if (sourceSwitcher) sourceSwitcher.open = false;
      if (source === button.dataset.source) return;
      source = button.dataset.source;
      project = '';
      openFirstProject = true;
      session.value = '';
      paintProjects();
      changed();
    });
  }
  session.addEventListener('change', changed);
  refresh(true);

  return {
    getSelection: () => ({ source, projectId: project }),
    refreshNow: () => { signature = undefined; return refresh(true); },
    setIncludeStale: value => {
      includeStale = Boolean(value);
      if (lastDetail) {
        signature = JSON.stringify({ detail: lastDetail, includeStale });
        onUpdate(lastDetail, teamSnapshot(lastDetail, { includeStale }));
      }
    },
    getIncludeStale: () => includeStale
  };
}
