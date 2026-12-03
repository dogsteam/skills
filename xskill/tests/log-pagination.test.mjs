import assert from 'node:assert/strict';
import { test } from 'node:test';
import { logPage } from '../ui/war-room-log.js';

test('bounds each page to 30 and navigates all records in both directions', () => {
  const events = Array.from({ length: 95 }, (_, id) => ({ id: String(id) }));
  const first = logPage(events);
  assert.equal(first.entries.length, 30);
  assert.equal(first.first, 1);
  assert.equal(first.last, 30);
  const second = logPage(events, first.older);
  assert.equal(second.entries[0].id, '64');
  assert.equal(second.last, 60);
  assert.deepEqual(logPage(events, second.newer).entries, first.entries);
  const third = logPage(events, second.older);
  const last = logPage(events, third.older);
  assert.equal(last.entries.length, 5);
  assert.equal(last.hasOlder, false);
  assert.equal(new Set([...first.entries, ...second.entries, ...third.entries, ...last.entries].map(x => x.id)).size, 95);
});

test('new arrivals do not move the anchored history page', () => {
  const events = Array.from({ length: 95 }, (_, id) => ({ id: String(id) }));
  const cursor = logPage(events).older;
  const old = logPage(events, cursor);
  const grown = logPage([...events, { id: '95' }, { id: '96' }], cursor);
  assert.deepEqual(grown.entries, old.entries);
  assert.equal(grown.first, old.first + 2);
  assert.equal(logPage([]).total, 0);
  assert.equal(logPage([{ id: 'only' }]).hasOlder, false);
});
