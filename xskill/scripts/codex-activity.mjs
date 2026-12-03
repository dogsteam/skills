// Only lifecycle metadata is read. Never copy prompts, reasoning, arguments or tool output.
export function initialActivity() {
  return { active: false, lastEventAt: null, turnId: null, pending: {}, toolCount: 0 };
}

export function consumeRecord(state, record) {
  const p = record.payload ?? {};
  const ts = record.timestamp;
  if (!ts || !Number.isFinite(Date.parse(ts))) return state;
  const next = { ...state, pending: { ...state.pending } };
  if (record.type === 'event_msg' && p.type === 'task_started') {
    next.active = true;
    next.turnId = p.turn_id ?? null;
    next.pending = {};
    next.toolCount = 0;
  } else if (record.type === 'event_msg' && ['task_complete', 'turn_aborted', 'task_aborted'].includes(p.type)) {
    next.active = false;
    next.pending = {};
  } else if (record.type === 'response_item' && ['custom_tool_call', 'function_call'].includes(p.type)) {
    next.active = true;
    next.pending[p.call_id ?? p.id] = { name: typeof p.name === 'string' ? p.name.slice(0, 80) : 'tool', startedAt: ts };
    next.toolCount++;
  } else if (record.type === 'response_item' && ['custom_tool_call_output', 'function_call_output'].includes(p.type)) {
    if (!state.active || !next.pending[p.call_id]) return state;
    delete next.pending[p.call_id];
  } else if (record.type === 'response_item' && (p.type === 'reasoning' || (p.type === 'message' && p.role === 'user'))) {
    next.active = true;
  } else if (record.type === 'event_msg' && p.type === 'item_completed') {
    // Record completion is a real activity signal; its content is deliberately ignored.
  } else return state;
  next.lastEventAt = ts;
  return next;
}

export function publicActivity(state, now = Date.now()) {
  const pending = Object.values(state.pending);
  const age = state.lastEventAt ? now - Date.parse(state.lastEventAt) : Infinity;
  const mode = !state.active ? 'idle' : pending.length ? 'tool' : age > 120000 ? 'waiting' : 'processing';
  return {
    source: 'codex-session', active: state.active, mode,
    lastEventAt: state.lastEventAt, toolCount: state.toolCount,
    pendingTools: pending.length,
    toolStartedAt: pending[0]?.startedAt ?? null,
    adapterSeenAt: new Date(now).toISOString()
  };
}
