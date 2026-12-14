import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const clean = (value, max = 320) => String(value ?? '').replace(/\s+/g, ' ').trim().slice(0, max);
const tailBytes = 192 * 1024;
const headBytes = 16 * 1024;
const transcriptCache = new Map();
const workflowMetaCache = new Map();
const workflowAgentLine = /^\s*-\s+\[agent:([^\]]+)\]\s+(.+?):\s+(running|done|failed|error|cancelled|timeout)\s+\(([a-f0-9-]{8,})\)(?::\s*(.*))?$/i;

function parseWorkflowLog(file, parentId, mtimeIso) {
  const entries = new Map();
  let content;
  try { content = fs.readFileSync(file, 'utf8'); } catch { return entries; }
  for (const line of content.split(/\r?\n/)) {
    const match = line.match(workflowAgentLine);
    if (!match) continue;
    const [, typeName, role, rawState, childId, result] = match;
    entries.set(childId, {
      parentId,
      kind: 'workflow',
      typeName: clean(typeName, 80),
      role: clean(role, 90),
      state: rawState.toLowerCase(),
      result: clean(result || '', 240),
      updatedAt: mtimeIso
    });
  }
  return entries;
}

export function readAntigravitySubagentMetadata(geminiHome, parentIds = []) {
  const combined = new Map();
  const maxWorkflowLogBytes = 512 * 1024;
  for (const parentId of parentIds) {
    if (!parentId) continue;
    const sysDir = path.join(geminiHome, 'antigravity', 'brain', parentId, '.system_generated');
    const subagentsDir = path.join(sysDir, 'subagents');
    const tasksDir = path.join(sysDir, 'tasks');
    let subStat = null;
    let tasksStat = null;
    try { subStat = fs.statSync(subagentsDir); } catch {}
    try { tasksStat = fs.statSync(tasksDir); } catch {}
    if (!subStat && !tasksStat) {
      workflowMetaCache.delete(parentId);
      continue;
    }

    let cached = workflowMetaCache.get(parentId);
    let dirty = !cached
      || cached.subagentsMtime !== (subStat?.mtimeMs ?? null)
      || cached.tasksMtime !== (tasksStat?.mtimeMs ?? null);

    let taskFiles = cached?.taskFiles;
    if (tasksStat && (!cached || cached.tasksMtime !== tasksStat.mtimeMs)) {
      try {
        taskFiles = fs.readdirSync(tasksDir).filter(name => /^task-.*\.log$/i.test(name));
      } catch {
        taskFiles = [];
      }
      dirty = true;
    }

    const nextTaskStats = new Map();
    if (tasksStat && taskFiles?.length) {
      for (const name of taskFiles) {
        const full = path.join(tasksDir, name);
        let st;
        try { st = fs.statSync(full); } catch { continue; }
        if (st.size > maxWorkflowLogBytes) continue;
        nextTaskStats.set(name, { size: st.size, mtimeMs: st.mtimeMs });
        const prev = cached?.taskFileStats?.get(name);
        if (!prev || prev.size !== st.size || prev.mtimeMs !== st.mtimeMs) dirty = true;
      }
    }

    if (dirty) {
      const entries = new Map();
      if (subStat) {
        let jsonFiles = [];
        try { jsonFiles = fs.readdirSync(subagentsDir).filter(name => name.endsWith('.json')); } catch {}
        for (const name of jsonFiles) {
          const full = path.join(subagentsDir, name);
          try {
            const st = fs.statSync(full);
            const raw = JSON.parse(fs.readFileSync(full, 'utf8'));
            const childId = raw.conversationId;
            if (!childId || childId === parentId) continue;
            entries.set(childId, {
              parentId,
              kind: 'subagent',
              typeName: clean(raw.subagentDescriptor?.typeName, 80),
              role: clean(raw.subagentDescriptor?.role, 90),
              state: raw.state === 'SUBAGENT_STATE_KILLED' ? 'killed' : 'alive',
              updatedAt: st.mtime.toISOString()
            });
          } catch {}
        }
      }
      if (tasksStat && taskFiles?.length) {
        for (const name of taskFiles) {
          const stInfo = nextTaskStats.get(name);
          if (!stInfo) continue;
          const mtimeIso = new Date(stInfo.mtimeMs).toISOString();
          for (const [childId, info] of parseWorkflowLog(path.join(tasksDir, name), parentId, mtimeIso)) {
            if (childId === parentId) continue;
            entries.set(childId, info);
          }
        }
      }
      cached = {
        subagentsMtime: subStat?.mtimeMs ?? null,
        tasksMtime: tasksStat?.mtimeMs ?? null,
        taskFiles: taskFiles ?? [],
        taskFileStats: nextTaskStats,
        entries
      };
      if (workflowMetaCache.size > 200) workflowMetaCache.clear();
      workflowMetaCache.set(parentId, cached);
    }

    for (const [childId, info] of cached.entries) {
      combined.set(childId, info);
    }
  }
  return combined;
}

function unquote(value) {
  if (typeof value !== 'string') return '';
  const trimmed = value.trim();
  if (trimmed.startsWith('"') && trimmed.endsWith('"')) {
    try { return String(JSON.parse(trimmed)); } catch { return trimmed.slice(1, -1); }
  }
  return trimmed;
}

function stripMarkdown(text) {
  return String(text ?? '')
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/^#+\s+/gm, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function extractUserRequest(content) {
  const match = String(content ?? '').match(/<USER_REQUEST>\s*([\s\S]*?)\s*<\/USER_REQUEST>/i);
  const raw = match ? match[1] : '';
  return clean(stripMarkdown(raw), 220);
}

function readSlice(fd, position, length) {
  if (length <= 0) return '';
  const buffer = Buffer.alloc(length);
  const bytes = fs.readSync(fd, buffer, 0, length, position);
  return buffer.toString('utf8', 0, bytes);
}

function parseJsonLines(chunk, dropFirst = false) {
  const lines = chunk.split('\n');
  if (dropFirst) lines.shift();
  const items = [];
  for (const line of lines) {
    if (!line.trim()) continue;
    try { items.push(JSON.parse(line)); } catch { /* Ignore truncated boundary line. */ }
  }
  return items;
}

function isTestLike(summary, file) {
  const text = `${summary ?? ''} ${file ?? ''}`.toLowerCase();
  return /\b(tests?|vitest|playwright|pytest|jest|mocha|checks?|syntax|typecheck|lint|audit|mut-|verify|verification|e2e)\b/.test(text);
}

export function readAntigravityTranscript(geminiHome, sessionId) {
  const file = path.join(geminiHome, 'antigravity', 'brain', sessionId, '.system_generated', 'logs', 'transcript.jsonl');
  let stat;
  try { stat = fs.statSync(file); } catch {
    transcriptCache.delete(sessionId);
    return null;
  }
  const cached = transcriptCache.get(sessionId);
  if (cached && cached.mtimeMs === stat.mtimeMs && cached.size === stat.size) return cached.data;

  const fd = fs.openSync(file, 'r');
  let headRecords = [];
  let tailRecords = [];
  try {
    headRecords = parseJsonLines(readSlice(fd, 0, Math.min(stat.size, headBytes)), false);
    const offset = Math.max(0, stat.size - tailBytes);
    tailRecords = parseJsonLines(readSlice(fd, offset, stat.size - offset), offset > 0);
  } finally {
    fs.closeSync(fd);
  }

  let initialBrief = '';
  const firstSys = headRecords.find(r => r.type === 'SYSTEM_MESSAGE' && typeof r.content === 'string');
  if (firstSys) {
    const contentMatch = firstSys.content.match(/content=([\s\S]*?)(?:<\/SYSTEM_MESSAGE>|$)/);
    if (contentMatch) initialBrief = clean(stripMarkdown(contentMatch[1]), 220);
  }

  let currentTopic = '';
  let latestUpdate = '';
  let latestUpdateAt = null;
  let lastStepAt = null;
  let lastEditAt = null;
  let lastTestPassAt = null;
  let lastTestFailAt = null;
  let quotaExhausted = false;
  let hasRunningBgTask = false;
  let pendingTool = null;
  const files = [];
  const recent = [];
  const spawnedRoles = new Map(); // childId -> { role, brief }

  for (let i = 0; i < tailRecords.length; i++) {
    const rec = tailRecords[i];
    const ts = rec.created_at || null;
    if (ts && (!lastStepAt || ts > lastStepAt)) lastStepAt = ts;

    if (rec.type === 'USER_INPUT') {
      const req = extractUserRequest(rec.content);
      if (req) currentTopic = req;
      hasRunningBgTask = false;
      quotaExhausted = false;
      pendingTool = null;
      continue;
    }

    if (rec.type === 'SYSTEM_MESSAGE' && typeof rec.content === 'string') {
      if (/RESOURCE_EXHAUSTED|quota reached|rate limit/i.test(rec.content)) quotaExhausted = true;
      if (/completed|exited|finished/i.test(rec.content)) hasRunningBgTask = false;
      continue;
    }

    if (rec.type === 'PLANNER_RESPONSE') {
      if (rec.status === 'ERROR') quotaExhausted = true;
      const text = clean(stripMarkdown(rec.content), 500);
      if (text) {
        latestUpdate = text;
        latestUpdateAt = ts;
      }
      const calls = Array.isArray(rec.tool_calls) ? rec.tool_calls : [];
      if (!calls.length) {
        pendingTool = null;
        continue;
      }
      // Collect corresponding GENERIC outputs right after this planner step
      const genericOutputs = [];
      for (let j = i + 1; j < tailRecords.length && tailRecords[j].type === 'GENERIC'; j++) {
        genericOutputs.push(tailRecords[j]);
      }

      calls.forEach((call, idx) => {
        const name = call.name || '';
        const args = call.args || {};
        const out = genericOutputs[idx];
        const outContent = String(out?.content ?? '');
        const isPending = !out || out.status === 'RUNNING';

        if (out?.status === 'RUNNING' || /Tool is running as a background task/i.test(outContent)) {
          hasRunningBgTask = true;
        }

        if (name === 'edit_file' || name === 'write_file') {
          const targetPath = unquote(args.Path);
          const base = targetPath ? path.basename(targetPath) : null;
          const isBookkeeping = /(?:^|[\\/])(queue|cto-inbox|pitfalls)\.(md|json|jsonl)$|[\\/]output[\\/]/i.test(targetPath);
          if (targetPath && !files.includes(targetPath) && files.length < 20) files.push(targetPath);
          if (ts && !isBookkeeping) lastEditAt = ts;
          recent.push({ ts, label: name === 'write_file' ? 'Tạo tệp' : 'Sửa tệp', file: base, failed: out?.status === 'ERROR' });
          if (isPending) pendingTool = 'Đang sửa tệp';
        } else if (name === 'read_file') {
          const base = path.basename(unquote(args.Path) || '');
          recent.push({ ts, label: 'Đọc tệp', file: base || null, failed: out?.status === 'ERROR' });
          if (isPending) pendingTool = 'Đang đọc tệp';
        } else if (name === 'run_command') {
          const summary = clean(unquote(args.toolSummary), 100) || 'Chạy lệnh';
          const exitMatch = outContent.match(/Command exited with code (\d+)/);
          const exitCode = exitMatch ? Number(exitMatch[1]) : null;
          const failed = out?.status === 'ERROR' || (exitCode !== null && exitCode !== 0);
          if (exitCode !== null && isTestLike(summary, '')) {
            if (exitCode === 0) lastTestPassAt = out?.created_at || ts;
            else lastTestFailAt = out?.created_at || ts;
          }
          recent.push({ ts: out?.created_at || ts, label: summary, file: null, failed });
          if (isPending) pendingTool = `Đang chạy: ${summary}`;
        } else if (name === 'invoke_subagent') {
          const role = clean(unquote(args.Role), 90);
          const brief = clean(stripMarkdown(unquote(args.Prompt)), 200);
          const idMatch = outContent.match(/"conversationId"\s*:\s*"([a-f0-9-]+)"/i);
          if (idMatch && (role || brief)) spawnedRoles.set(idMatch[1], { role, brief });
          recent.push({ ts, label: role ? `Giao subagent: ${role}` : 'Khởi tạo subagent', file: null, failed: out?.status === 'ERROR' });
          if (isPending) pendingTool = 'Đang giao subagent';
        } else if (name === 'send_message') {
          recent.push({ ts, label: 'Nhắn trao đổi agent', file: null, failed: out?.status === 'ERROR' });
        }
      });
    }
  }

  const data = {
    currentTopic,
    initialBrief,
    update: latestUpdate,
    updateAt: latestUpdateAt,
    lastStepAt,
    lastEditAt,
    lastTestPassAt,
    lastTestFailAt,
    quotaExhausted,
    hasRunningBgTask,
    pendingTool,
    files,
    recent: recent.slice(-6).reverse(),
    spawnedRoles
  };
  if (transcriptCache.size > 120) transcriptCache.clear();
  transcriptCache.set(sessionId, { mtimeMs: stat.mtimeMs, size: stat.size, data });
  return data;
}

export function readArchitectQueues(projectDirectory, stateHome = path.join(os.homedir(), '.local', 'state', 'bmad-architect-dispatch')) {
  const results = [];
  const normalizedProject = projectDirectory ? path.resolve(projectDirectory) : '';
  const candidates = [];

  if (fs.existsSync(stateHome)) {
    for (const entry of fs.readdirSync(stateHome, { withFileTypes: true })) {
      if (!entry.isDirectory()) continue;
      const qFile = path.join(stateHome, entry.name, 'queue.md');
      if (fs.existsSync(qFile)) candidates.push(qFile);
    }
  }
  if (normalizedProject) {
    const localQueue = path.join(normalizedProject, 'output', 'queue.md');
    if (fs.existsSync(localQueue)) candidates.push(localQueue);
  }

  for (const file of candidates) {
    let raw;
    try { raw = fs.readFileSync(file, 'utf8'); } catch { continue; }
    // Match if queue mentions projectDirectory or a child/parent directory of projectDirectory
    if (normalizedProject && file !== path.join(normalizedProject, 'output', 'queue.md')) {
      const pathMatch = raw.match(/`(\/[^`\n]+)`/);
      const queueRoot = pathMatch ? path.resolve(pathMatch[1]) : '';
      const related = queueRoot
        ? (queueRoot === normalizedProject || queueRoot.startsWith(normalizedProject + path.sep) || normalizedProject.startsWith(queueRoot + path.sep))
        : raw.includes(path.basename(normalizedProject));
      if (!related) continue;
    }

    const titleMatch = raw.match(/^#\s+(.+)$/m);
    const title = clean(titleMatch ? titleMatch[1] : path.basename(path.dirname(file)), 120);
    const items = [];
    const lines = raw.split(/\r?\n/);
    let headers = null;
    for (const line of lines) {
      if (!line.trim().startsWith('|')) { headers = null; continue; }
      const cells = line.split('|').slice(1, -1).map(c => c.trim());
      if (!cells.length) continue;
      if (cells.every(c => /^[-:]+$/.test(c))) continue;
      if (!headers) { headers = cells.map(h => h.toLowerCase()); continue; }
      const ticketIdx = headers.findIndex(h => h.includes('ticket') || h.includes('mã'));
      const statusIdx = headers.findIndex(h => h.includes('trạng thái') || h.includes('status'));
      const ownerIdx = headers.findIndex(h => h.includes('người nhận') || h.includes('phụ trách') || h.includes('owner'));
      const noteIdx = headers.length - 1;
      items.push({
        ticket: clean(stripMarkdown(cells[ticketIdx >= 0 ? ticketIdx : 0] ?? ''), 80),
        status: clean(stripMarkdown(cells[statusIdx >= 0 ? statusIdx : 1] ?? ''), 80),
        assignee: clean(stripMarkdown(cells[ownerIdx >= 0 ? ownerIdx : 2] ?? ''), 100),
        detail: clean(stripMarkdown(cells[noteIdx] ?? ''), 360)
      });
    }
    results.push({ title, updatedAt: fs.statSync(file).mtime.toISOString(), items });
  }
  return results;
}
