import assert from 'node:assert/strict';
import { test } from 'node:test';
import { consumeRecord, initialActivity, publicActivity } from '../scripts/codex-activity.mjs';

const ts = '2026-12-03T08:00:00.000Z';
const record = (type, payload) => ({ timestamp: ts, type, payload });

test('tracks actual lifecycle and tools without copying private content', () => {
  let state = consumeRecord(initialActivity(), record('event_msg', { type: 'task_started', turn_id: 'turn' }));
  state = consumeRecord(state, record('response_item', { type: 'reasoning', encrypted_content: 'PRIVATE_REASONING' }));
  assert.equal(publicActivity(state, Date.parse(ts)).mode, 'processing');
  state = consumeRecord(state, record('response_item', { type: 'custom_tool_call', call_id: 'call', name: 'exec', input: 'PRIVATE_ARGUMENT' }));
  assert.equal(publicActivity(state, Date.parse(ts)).mode, 'tool');
  state = consumeRecord(state, record('response_item', { type: 'custom_tool_call_output', call_id: 'call', output: 'PRIVATE_RESULT' }));
  assert.equal(publicActivity(state, Date.parse(ts)).pendingTools, 0);
  assert.equal(publicActivity(state, Date.parse(ts) + 121000).mode, 'waiting');
  state = consumeRecord(state, record('event_msg', { type: 'task_complete' }));
  assert.equal(publicActivity(state).mode, 'idle');
  assert.equal(publicActivity(state).active, false);
  state = consumeRecord(state, record('response_item', { type: 'custom_tool_call_output', call_id: 'late', output: 'PRIVATE_LATE_RESULT' }));
  assert.equal(state.active, false);
  assert.ok(!JSON.stringify(state).includes('PRIVATE'));
});

test('does not turn token accounting or metadata into fake agent activity', () => {
  const original = initialActivity();
  assert.equal(consumeRecord(original, record('event_msg', { type: 'token_count' })), original);
  const state = consumeRecord(original, record('response_item', { type: 'message', role: 'user', content: ['PRIVATE_USER'] }));
  assert.equal(state.active, true);
  const stopped = consumeRecord(state, record('event_msg', { type: 'turn_aborted' }));
  assert.equal(stopped.active, false);
  assert.ok(!JSON.stringify(stopped).includes('PRIVATE'));
});
