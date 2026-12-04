import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const clean = (value, max = 320) => String(value ?? '').replace(/\s+/g, ' ').trim().slice(0, max);
const tailBytes = 192 * 1024;
const headBytes = 16 * 1024;
const transcriptCache = new Map();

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
