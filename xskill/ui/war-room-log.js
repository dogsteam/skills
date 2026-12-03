// An event ID anchors history, so new arrivals cannot shift the page being read.
export function logPage(events, cursor = null, size = 30) {
  const found = cursor ? events.findIndex(event => event.id === cursor) : -1;
  const end = found < 0 ? events.length : found + 1;
  const start = Math.max(0, end - size);
  const newerEnd = Math.min(events.length, end + size);
  return {
    entries: events.slice(start, end).reverse(),
    first: events.length ? events.length - end + 1 : 0,
    last: events.length - start,
    total: events.length,
    hasOlder: start > 0,
    hasNewer: end < events.length,
    older: events[start - 1]?.id ?? null,
    newer: newerEnd === events.length ? null : events[newerEnd - 1]?.id
  };
}
