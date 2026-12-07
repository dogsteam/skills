export const phases = [
  ['intake', 'Nhận yêu cầu', 'Kiến trúc sư trưởng'],
  ['analysis', 'Phân tích', 'Kiến trúc sư · PM/PO khi cần'],
  ['assignment', 'Giao đúng vai', 'Kiến trúc sư phân công'],
  ['execution', 'Thực hiện', 'Dev / UX / Git / Deploy'],
  ['verification', 'Rà soát & kiểm thử', 'Reviewer · QA'],
  ['summary', 'Tổng hợp bàn giao', 'Kiến trúc sư trưởng'],
  ['acceptance', 'Anh nghiệm thu', 'Chủ dự án / CTO']
];

export function workflowOf(run) {
  const events = run.events.filter(event => !event.ignored);
  const steps = phases.map(([id, name, owner]) => {
    if (id === 'acceptance') return { id, name, owner, status: run.approval?.status === 'approved' ? 'done' : run.approval?.status === 'changes-requested' ? 'blocked' : 'pending' };
    const phaseEvents = events.filter(event => event.phase === id);
    const last = phaseEvents.at(-1);
    // All participating roles must finish; a single green role cannot finish a phase.
    const latestByRole = new Map(phaseEvents.filter(event => event.role).map(event => [event.role, event]));
    const values = [...latestByRole.values()].map(event => event.status);
    const required = id === 'verification' ? (run.requiredRoles ?? []).filter(role => ['qa', 'qa-vitest', 'qa-playwright', 'reviewer'].includes(role)) : [];
    const missing = required.some(role => !latestByRole.has(role));
    const result = values.includes('blocked') ? 'blocked' : values.includes('working') ? 'working' :
      values.includes('waiting') || (missing && phaseEvents.length) ? 'waiting' : values.length && values.every(value => value === 'done') ? 'done' :
      last?.handoff ? 'done' : 'pending';
    return { id, name, owner, status: result, task: last?.handoff ?? last?.task, actor: last?.actor };
  });
  const active = steps.find(step => step.status === 'blocked') ?? steps.find(step => step.status === 'working') ?? steps.find(step => step.status === 'waiting');
  const unfinished = steps.find(step => step.status !== 'done');
  const next = active ? steps[steps.indexOf(active) + 1] : unfinished;
  const { owner, reviewer } = run.responsibilities ?? {};
  const independentReview = Boolean(owner && reviewer && owner.id !== reviewer.id);
  const result = runResult(run, events);
  return {
    steps, active, next, result,
    missingIntake: !events.some(event => event.phase === 'intake' && event.role === 'architect'),
    independentReview
  };
}

function runResult(run, events) {
  const roles = run.roles ?? [];
  if (run.approval?.status === 'changes-requested') {
    return { status: 'blocked', label: 'Cần sửa theo yêu cầu nghiệm thu' };
  }
  if (roles.some(role => role.status === 'blocked') || Object.values(run.gates ?? {}).some(gate => gate.status === 'fail')) {
    return { status: 'blocked', label: 'Việc đang kẹt' };
  }
  if (roles.some(role => role.status === 'working')) {
    return { status: 'working', label: 'Việc đang làm' };
  }
  // A new execution or verification step after handover needs a fresh summary.
  const lastWork = events.findLast(event => ['summary', 'execution', 'verification'].includes(event.phase));
  if (lastWork?.phase === 'summary' && lastWork.status === 'done') {
    return run.approval?.status === 'approved' && run.approval.ts >= lastWork.ts
      ? { status: 'approved', label: 'Đã nghiệm thu' }
      : { status: 'done', label: 'Đã bàn giao · Chờ anh nghiệm thu' };
  }
  if (roles.some(role => role.status === 'waiting') || events.some(event => event.role || event.handoff)) {
    return { status: 'waiting', label: 'Việc chưa bàn giao' };
  }
  return { status: 'pending', label: 'Chưa ghi nhận tiến độ' };
}

const HUB_ROLES = new Set(['cto', 'architect']);

export function activeEdgeIds(edges, roleEvents = [], now = Date.now()) {
  const activity = new Map(
    roleEvents.filter(event => event.role && !event.ignored).map(event => [event.role, event])
  );
  const active = new Set();

  for (const edge of edges) {
    const target = activity.get(edge.to);
    if (target?.status !== 'working') continue;
    const targetAge = now - Date.parse(target.ts);
    if (!Number.isFinite(targetAge) || targetAge >= 15000) continue;

    // Only the latest handoff pointing to `edge.to` can be actively flowing.
    const edgeTs = edge.ts ?? '';
    const supersededTo = edges.some(other =>
      other !== edge && other.to === edge.to && (other.ts ?? '') > edgeTs
    );
    if (supersededTo) continue;

    // For hub roles (architect/cto), stop animating once the hub has moved on
    // (sent a downstream handoff at/after this report) or once the report is >60s old.
    if (HUB_ROLES.has(edge.to)) {
      const hubMovedOn = edges.some(other =>
        other.from === edge.to && (other.ts ?? '') >= edgeTs
      );
      if (hubMovedOn) continue;
      const edgeAge = edgeTs ? now - Date.parse(edgeTs) : Infinity;
      if (!Number.isFinite(edgeAge) || edgeAge > 60_000) continue;
    }

    active.add(edge.id);
  }
  return active;
}

export function effectiveRoleStatus(run, role, liveState = null) {
  const events = run?.events ?? [];
  const update = events.filter(event => !event.ignored && event.role === role.id).at(-1);
  const journalNewerDone = Boolean(
    update && role.status !== 'working' && (!role.live?.updatedAt || update.ts > role.live.updatedAt)
  );
  if (journalNewerDone) return role.status;
  if (liveState === 'working') return 'working';
  const isRuntimeOnly = Boolean(role.live && role.id === role.live.id);
  if (liveState) return (isRuntimeOnly || role.status === 'unassigned') ? liveState : role.status;
  return role.status;
}

export function isRoleVisibleInMode(run, role, mode, { handoffIds = new Set(), liveState = null } = {}) {
  if (mode === 'all') return true;
  if (mode === 'working') {
    return effectiveRoleStatus(run, role, liveState) === 'working';
  }
  if (role.id === 'cto' || role.id === 'architect') return true;
  if (role.live) return true;
  if (role.status !== 'unassigned') return true;
  if (run.requiredRoles?.includes(role.id)) return true;
  if (handoffIds.has(role.id)) return true;
  return false;
}

export function isHorizontalEdge(from, to) {
  const rowTolerance = Math.max(from.height || 0, to.height || 0, 80) * 0.75;
  return Math.abs(from.y - to.y) < rowTolerance;
}

export function edgeAnchors(from, to) {
  const horizontal = isHorizontalEdge(from, to);
  if (horizontal) {
    const dir = Math.sign(to.x - from.x) || 1;
    return {
      horizontal: true,
      a: { x: from.x + (from.width / 2 + 3) * dir, y: from.y },
      b: { x: to.x - (to.width / 2 + 3) * dir, y: to.y }
    };
  }
  const dirY = Math.sign(to.y - from.y) || 1;
  return {
    horizontal: false,
    a: { x: from.x, y: from.y + (from.height / 2 + 3) * dirY },
    b: { x: to.x, y: to.y - (to.height / 2 + 3) * dirY }
  };
}

export function edgeControls(a, b, horizontal) {
  if (horizontal) {
    if (Math.abs(a.x - b.x) > 280) {
      const y = Math.min(a.y, b.y) - 72;
      return [{ x: a.x, y }, { x: b.x, y }];
    }
    const midX = (a.x + b.x) / 2;
    return [{ x: midX, y: a.y }, { x: midX, y: b.y }];
  }
  const midY = (a.y + b.y) / 2;
  return [{ x: a.x, y: midY }, { x: b.x, y: midY }];
}
