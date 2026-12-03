import assert from 'node:assert/strict';
import { test } from 'node:test';
import { workflowOf } from '../ui/war-room-flow.js';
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
