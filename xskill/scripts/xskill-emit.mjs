#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';

function parseArgs(argv) {
  const out = { project: process.cwd(), files: undefined };
  for (let i = 2; i < argv.length; i++) {
    const k = argv[i];
    if (k.startsWith('--')) {
      const key = k.slice(2);
      const val = argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[++i] : 'true';
      if (key === 'files') out.files = val.split(',').map(s => s.trim()).filter(Boolean);
      else out[key] = val;
    }
  }
  return out;
}

const args = parseArgs(process.argv);
const outputDir = path.join(path.resolve(args.project), 'output');
const urlFile = path.join(outputDir, 'xskill-war-room.url');
const stateFile = path.join(outputDir, 'xskill-state.json');

const payload = {};
if (args.mission) payload.mission = args.mission;
if (args.role) {
  payload.role = args.role;
  payload.status = args.status || 'working';
  if (args.task) payload.task = args.task;
  if (args.files) payload.files = args.files;
  if (args.task) payload.message = args.task;
}
if (args.from && args.to && args.handoff) {
  payload.from = args.from;
  payload.to = args.to;
  payload.handoff = args.handoff;
}
if (args.gate && args.gateStatus) {
  payload.gate = args.gate;
  payload.gateStatus = args.gateStatus;
  if (args.note) payload.note = args.note;
}

async function emit() {
  if (fs.existsSync(urlFile)) {
    const baseUrl = fs.readFileSync(urlFile, 'utf8').trim();
    try {
      const res = await fetch(`${baseUrl}/api/event`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      if (res.ok) {
        console.log(`Emitted event to ${baseUrl}`);
        return;
      }
    } catch { /* fallback to direct file update below */ }
  }

  // Fallback: update state file directly if War Room server isn't running
  if (fs.existsSync(stateFile)) {
    const st = JSON.parse(fs.readFileSync(stateFile, 'utf8'));
    if (payload.mission) st.mission = payload.mission;
    if (payload.role) {
      const r = st.roles?.find(x => x.id === payload.role);
      if (r) {
        r.status = payload.status;
        if (payload.task) r.task = payload.task;
        if (payload.files) r.files = payload.files;
      }
    }
    if (payload.from && payload.to && payload.handoff) {
      st.handoffs = st.handoffs || [];
      st.handoffs.push({ ts: new Date().toISOString(), from: payload.from, to: payload.to, message: payload.handoff });
      st.events = st.events || [];
      st.events.push({ ts: new Date().toISOString(), type: 'handoff', from: payload.from, to: payload.to, message: payload.handoff });
    }
    if (payload.gate && payload.gateStatus) {
      st.gates = st.gates || {};
      st.gates[payload.gate] = { status: payload.gateStatus, note: payload.note || '' };
    }
    st.updatedAt = new Date().toISOString();
    fs.writeFileSync(stateFile, JSON.stringify(st, null, 2));
    console.log(`Updated state file directly: ${stateFile}`);
  } else {
    console.error('War Room not running and xskill-state.json not found.');
    process.exitCode = 1;
  }
}

emit();
