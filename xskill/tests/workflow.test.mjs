import assert from 'node:assert/strict';
import { test } from 'node:test';
import { activeEdgeIds, edgeAnchors, edgeControls, effectiveRoleStatus, isRoleVisibleInMode, workflowOf } from '../ui/war-room-flow.js';
import { createEvent } from '../scripts/war-room-state.mjs';

test('requires the architect at intake and assignment', () => {
  assert.throws(() => createEvent({ phase: 'intake', role: 'fe-dev' }), /architect/);
  assert.throws(() => createEvent({ phase: 'assignment', from: 'qa', to: 'fe-dev', handoff: 'Fix' }), /architect/);
  assert.equal(workflowOf({ events: [], responsibilities: {} }).missingIntake, true);
});

test('shows real phases and waits for human acceptance', () => {
  const events = [
    { phase: 'intake', role: 'architect', status: 'done' },
    { phase: 'analysis', role: 'architect', status: 'done' },
    { phase: 'assignment', from: 'architect', to: 'fe-dev', handoff: 'UI scope and criteria' },
    { phase: 'execution', role: 'fe-dev', status: 'done' },
    { phase: 'verification', role: 'qa', status: 'done' },
    { phase: 'verification', role: 'reviewer', status: 'working' }
  ];
  const result = workflowOf({ events, responsibilities: {} });
  assert.equal(result.missingIntake, false);
  assert.equal(result.steps.find(x => x.id === 'assignment').status, 'done');
  assert.equal(result.active.id, 'verification');
  assert.equal(result.steps.at(-1).status, 'pending');
  assert.equal(result.independentReview, false);
  const approved = workflowOf({ events, approval: { status: 'approved' }, responsibilities: { owner: { id: 'dev' }, reviewer: { id: 'reviewer' } } });
  assert.equal(approved.steps.at(-1).status, 'done');
  assert.equal(approved.independentReview, true);
});

test('failed verification stays blocked until the same role records a new result', () => {
  const events = [
    { phase: 'verification', role: 'qa', status: 'blocked' },
    { phase: 'verification', role: 'reviewer', status: 'done' }
  ];
  assert.equal(workflowOf({ events }).active.status, 'blocked');
  events.push({ phase: 'verification', role: 'qa', status: 'done' });
  assert.equal(workflowOf({ events }).steps.find(x => x.id === 'verification').status, 'done');
});


test('QA alone cannot complete verification when independent reviewer is required', () => {
  const result = workflowOf({ requiredRoles: ['qa', 'reviewer'], events: [
    { phase: 'verification', role: 'qa', status: 'done' }
  ] });
  assert.equal(result.steps.find(step => step.id === 'verification').status, 'waiting');
});

test('the work badge distinguishes handover, approval, and work reopened after handover', () => {
  const summary = { phase: 'summary', role: 'architect', status: 'done', ts: '2026-12-03T08:00:00Z' };
  const run = { events: [summary], roles: [{ status: 'done' }] };
  assert.equal(workflowOf(run).result.label, 'Đã bàn giao · Chờ anh nghiệm thu');
  const approval = { status: 'approved', ts: '2026-12-03T08:01:00Z' };
  assert.equal(workflowOf({ ...run, approval }).result.label, 'Đã nghiệm thu');
  assert.equal(workflowOf({ ...run, approval: { ...approval, ts: '2026-12-03T07:59:00Z' } }).result.label, 'Đã bàn giao · Chờ anh nghiệm thu');
  assert.equal(workflowOf({ ...run, events: [summary, { phase: 'execution', role: 'fe-dev', status: 'done' }] }).result.label, 'Việc chưa bàn giao');
  assert.equal(workflowOf({ ...run, roles: [{ status: 'working' }] }).result.label, 'Việc đang làm');
  assert.equal(workflowOf({ ...run, gates: { test: { status: 'fail' } } }).result.label, 'Việc đang kẹt');
});

test('activeEdgeIds stops animating completed return-to-architect and superseded handoff edges', () => {
  const now = Date.parse('2026-12-07T03:03:15Z');
  const handoffs = [
    { id: 'h-dev-arch', from: 'be-dev', to: 'architect', ts: '2026-12-07T02:45:18Z' },
    { id: 'h-qa-arch', from: 'qa', to: 'architect', ts: '2026-12-07T02:48:39Z' },
    { id: 'h-rev-arch', from: 'reviewer', to: 'architect', ts: '2026-12-07T02:58:37Z' },
    { id: 'h-sec-arch', from: 'secretary', to: 'architect', ts: '2026-12-07T03:01:39Z' },
    { id: 'h-cto-arch', from: 'cto', to: 'architect', ts: '2026-12-07T03:02:58Z' },
    { id: 'h-arch-git', from: 'architect', to: 'git-ci', ts: '2026-12-07T03:02:59Z' },
    { id: 'h-arch-dep', from: 'architect', to: 'deploy', ts: '2026-12-07T03:03:00Z' },
    { id: 'h-git-dep', from: 'git-ci', to: 'deploy', ts: '2026-12-07T03:03:10Z' }
  ];
  const roleEvents = [
    { role: 'architect', status: 'working', ts: '2026-12-07T03:03:13Z' },
    { role: 'be-dev', status: 'done', ts: '2026-12-07T02:45:18Z' },
    { role: 'qa', status: 'done', ts: '2026-12-07T02:48:39Z' },
    { role: 'reviewer', status: 'done', ts: '2026-12-07T02:58:37Z' },
    { role: 'secretary', status: 'done', ts: '2026-12-07T03:01:39Z' },
    { role: 'git-ci', status: 'done', ts: '2026-12-07T03:03:10Z' },
    { role: 'deploy', status: 'working', ts: '2026-12-07T03:03:12Z' }
  ];

  const active = activeEdgeIds(handoffs, roleEvents, now);
  assert.deepEqual([...active], ['h-git-dep']);
});

test('working desk mode shows only actively working roles and hides done/idle/unassigned roles', () => {
  const run = {
    requiredRoles: ['architect', 'be-dev', 'qa'],
    handoffs: [{ from: 'architect', to: 'be-dev', handoff: 'Code fix' }],
    events: [
      { role: 'be-dev', status: 'done', ts: '2026-12-07T03:00:00Z' },
      { role: 'deploy', status: 'done', ts: '2026-12-07T03:05:00Z' }
    ]
  };
  const arch = { id: 'architect', status: 'done', live: { updatedAt: '2026-12-07T03:04:00Z' } };
  const beDev = { id: 'be-dev', status: 'done', live: { updatedAt: '2026-12-07T02:59:00Z' } };
  const deploy = { id: 'deploy', status: 'done', live: { updatedAt: '2026-12-07T03:04:00Z' } };
  const ux = { id: 'ux', status: 'unassigned' };

  assert.equal(effectiveRoleStatus(run, arch, 'working'), 'working');
  assert.equal(effectiveRoleStatus(run, deploy, 'working'), 'done');

  assert.equal(isRoleVisibleInMode(run, arch, 'working', { liveState: 'working' }), true);
  assert.equal(isRoleVisibleInMode(run, beDev, 'working', { liveState: 'done' }), false);
  assert.equal(isRoleVisibleInMode(run, deploy, 'working', { liveState: 'working' }), false);
  assert.equal(isRoleVisibleInMode(run, ux, 'working', {}), false);

  assert.equal(isRoleVisibleInMode(run, beDev, 'participating', { liveState: 'done' }), true);
  assert.equal(isRoleVisibleInMode(run, ux, 'participating', {}), false);
  assert.equal(isRoleVisibleInMode(run, ux, 'all', {}), true);
});

test('edgeAnchors targets top-center for downward flows and side-edges only for horizontal same-row flows', () => {
  const kts = { x: 140, y: 260, width: 150, height: 110 };
  const childRight = { x: 640, y: 500, width: 150, height: 110 };
  const down = edgeAnchors(kts, childRight);
  assert.equal(down.horizontal, false);
  assert.deepEqual(down.a, { x: 140, y: 260 + 58 });
  assert.deepEqual(down.b, { x: 640, y: 500 - 58 });
  const downCtrl = edgeControls(down.a, down.b, down.horizontal);
  assert.equal(downCtrl[0].x, down.a.x);
  assert.equal(downCtrl[1].x, down.b.x);

  const neighborSameRow = { x: 360, y: 268, width: 150, height: 110 };
  const side = edgeAnchors(kts, neighborSameRow);
  assert.equal(side.horizontal, true);
  assert.deepEqual(side.a, { x: 140 + 78, y: 260 });
  assert.deepEqual(side.b, { x: 360 - 78, y: 268 });
});
