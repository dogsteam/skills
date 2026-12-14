import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { readAntigravitySubagentMetadata, readAntigravityTranscript, readArchitectQueues } from './war-room-antigravity.mjs';

const require = createRequire(import.meta.url);
const sources = { antigravity: 'Antigravity', codex: 'Codex' };
const activeWindow = 10 * 60_000;
const clean = (value, max = 320) => String(value ?? '').replace(/\s+/g, ' ').trim().slice(0, max);

function iso(value) {
  if (typeof value === 'string' && /^000[01]-/.test(value)) return null;
  const date = new Date(value ?? NaN);
  if (!Number.isFinite(+date) || date.getUTCFullYear() < 1970) return null;
  return date.toISOString();
}

function readDatabase(file, read) {
  if (!fs.existsSync(file)) return null;
  const { DatabaseSync } = require('node:sqlite');
  const database = new DatabaseSync(file, { readOnly: true, timeout: 1500 });
  try {
    database.exec('PRAGMA query_only = ON');
    return read(database);
  } finally {
    database.close();
  }
}

function workspaces(value) {
  try {
    return JSON.parse(value).flatMap(uri => {
      try { return [fileURLToPath(uri)]; } catch { return []; }
    });
  } catch { return []; }
}

function scopePath(directory) {
  if (!path.isAbsolute(directory ?? '')) return null;
  try { return fs.realpathSync(directory); } catch { return path.normalize(directory); }
}

function codexCatalog(file) {
  return readDatabase(file, db => {
    const columns = new Set(db.prepare('PRAGMA table_info(threads)').all().map(col => col.name));
    const agentPathSql = columns.has('agent_path') ? 't.agent_path AS agentPath,' : 'NULL AS agentPath,';
    const threads = db.prepare(`
      SELECT t.id, t.cwd, t.name, t.title, t.updated_at_ms AS updated, t.rollout_path AS rollout,
             t.agent_nickname AS agent, t.agent_role AS role, ${agentPathSql} t.source AS origin,
             COALESCE((SELECT r.path FROM project_roots r WHERE r.project_id = p.id
               AND (t.cwd = r.path OR substr(t.cwd,1,length(r.path)+1) = r.path || '/')
               ORDER BY length(r.path) DESC LIMIT 1), t.cwd) AS root,
             p.name AS project
      FROM threads t LEFT JOIN projects p ON t.project_id = p.id
      WHERE t.archived = 0
      ORDER BY t.updated_at_ms DESC
    `).all();
    const nativeParents = new Map(db.prepare(
      'SELECT child_thread_id, parent_thread_id FROM thread_spawn_edges'
    ).all().map(edge => [edge.child_thread_id, edge.parent_thread_id]));
    return threads.flatMap(t => {
      let spawn;
      try {
        const subagent = JSON.parse(t.origin)?.subagent;
        if (subagent && !subagent.thread_spawn && !nativeParents.has(t.id)) return [];
        spawn = subagent?.thread_spawn;
      } catch { /* Built-in sources use plain names. */ }
      const pathSlug = typeof t.agentPath === 'string'
        ? t.agentPath.split('/').filter(Boolean).filter(part => part !== 'root').at(-1)
        : '';
      return [{
        id: t.id, directories: [t.root], cwd: t.cwd, project: t.project,
        title: clean(t.name || t.title), updatedAt: iso(t.updated), rollout: t.rollout,
        parent: nativeParents.get(t.id) || spawn?.parent_thread_id,
        agent: clean(t.agent || spawn?.agent_nickname || pathSlug || t.role || spawn?.agent_role),
        roleHint: clean(pathSlug || t.role || spawn?.agent_role, 80)
      }];
    });
  });
}

function antigravityCatalog(files, geminiHome) {
  const rows = new Map();
  let available = false;
  for (const file of files) {
    try {
      const entries = readDatabase(file, db => db.prepare(`
        SELECT conversation_id AS id, title, workspace_uris AS directories,
               parent_conversation_id AS parent, agent_name AS agent,
               status, not_fully_idle AS busy, killed, last_modified_time AS updated
        FROM conversation_summaries
      `).all());
      if (!entries) continue;
      available = true;
      for (const item of entries) {
        const updatedAt = iso(item.updated);
        const existing = rows.get(item.id);
        if (existing && (existing.updatedAt ?? '') >= (updatedAt ?? '')) continue;
        rows.set(item.id, {
          ...item, directories: workspaces(item.directories), updatedAt,
          title: clean(item.title), agent: clean(item.agent), parent: item.parent || null
        });
      }
    } catch (error) {
      console.error('War Room Antigravity:', error.message);
    }
  }
  if (available && geminiHome) {
    const parentMeta = readAntigravitySubagentMetadata(geminiHome, [...rows.keys()]);
    for (const [childId, meta] of parentMeta) {
      const parentRow = rows.get(meta.parentId);
      if (rows.has(childId)) {
        const item = rows.get(childId);
        if (!item.parent && meta.parentId && meta.parentId !== childId) item.parent = meta.parentId;
        if (!item.directories?.length && parentRow?.directories?.length) item.directories = parentRow.directories;
        if (meta.typeName && !item.agent) item.agent = meta.typeName;
        if (meta.role) item.roleHint = meta.role;
        if (meta.kind === 'workflow') {
          item.workflowState = meta.state;
          if (!item.updatedAt || (meta.updatedAt && meta.updatedAt > item.updatedAt)) item.updatedAt = meta.updatedAt;
        }
      } else if (meta.kind === 'workflow' && parentRow) {
        rows.set(childId, {
          id: childId,
          directories: parentRow.directories,
          parent: meta.parentId,
          agent: meta.typeName || 'Agent workflow',
          roleHint: meta.role,
          workflowState: meta.state,
          status: meta.state === 'running' ? 'CASCADE_RUN_STATUS_RUNNING' : 'CASCADE_RUN_STATUS_IDLE',
          busy: meta.state === 'running' ? 1 : 0,
          killed: meta.state === 'cancelled' ? 1 : 0,
          updatedAt: meta.updatedAt,
          title: meta.role
        });
      }
    }
  }
  return available ? [...rows.values()] : null;
}

function codexPendingTool(rollout, startedAt) {
  if (!rollout || !startedAt) return null;
  try {
    const fd = fs.openSync(rollout, 'r');
    try {
      const size = fs.fstatSync(fd).size;
      const buffer = Buffer.alloc(Math.min(size, 256 * 1024));
      const bytes = fs.readSync(fd, buffer, 0, buffer.length, size - buffer.length);
      const lines = buffer.toString('utf8', 0, bytes).split('\n');
      if (size > buffer.length) lines.shift();
      const calls = new Map();
      for (const line of lines) {
        let record;
        try { record = JSON.parse(line); } catch { continue; }
        if (record.type !== 'response_item' || !(Date.parse(record.timestamp) >= startedAt)) continue;
        const payload = record.payload;
        if (!payload?.call_id) continue;
        if (['function_call', 'custom_tool_call'].includes(payload.type)) {
          calls.set(payload.call_id, { name: payload.name, ts: record.timestamp });
        } else if (['function_call_output', 'custom_tool_call_output'].includes(payload.type)) {
          calls.delete(payload.call_id);
        }
      }
      return [...calls.values()].at(-1) ?? null;
    } finally { fs.closeSync(fd); }
  } catch { return null; }
}

function codexDetails(db, session) {
  const turn = db?.prepare(`
    SELECT turn_id, status, started_at, completed_at FROM thread_turns
    WHERE thread_id = ? ORDER BY rollout_ordinal DESC LIMIT 1
  `).get(session.id);
  if (!turn) return { mode: 'unknown', files: [] };
  const records = db.prepare(`
    SELECT item_type AS kind, created_at_ms AS created, started_at_ms AS started, completed_at_ms AS completed,
      CASE WHEN item_type IN ('fileChange','commandExecution','mcpToolCall')
           THEN json_extract(item_json, '$.status') END AS status
    FROM thread_items WHERE thread_id = ? AND turn_id = ?
      AND item_type IN ('fileChange','commandExecution','mcpToolCall','userMessage','reasoning','sleep','webSearch','agentMessage')
    ORDER BY rollout_ordinal DESC LIMIT 30
  `).all(session.id, turn.turn_id);
  const latestMessage = db.prepare(`
    SELECT substr(json_extract(item_json, '$.text'), 1, 700) AS text, created_at_ms AS created
    FROM thread_items WHERE thread_id = ? AND turn_id = ? AND item_type = 'agentMessage'
      AND length(trim(COALESCE(json_extract(item_json, '$.text'), ''))) > 0
    ORDER BY rollout_ordinal DESC LIMIT 1
  `).get(session.id, turn.turn_id) ?? db.prepare(`
    SELECT substr(json_extract(item_json, '$.text'), 1, 700) AS text, created_at_ms AS created
    FROM thread_items WHERE thread_id = ? AND item_type = 'agentMessage'
      AND length(trim(COALESCE(json_extract(item_json, '$.text'), ''))) > 0
    ORDER BY rollout_ordinal DESC LIMIT 1
  `).get(session.id);
  const recent = db.prepare(`
    SELECT item_type AS kind, completed_at_ms AS completed,
      CASE WHEN item_type IN ('commandExecution','fileChange','mcpToolCall')
           THEN json_extract(item_json, '$.status') END AS status,
      CASE WHEN item_type = 'commandExecution'
           THEN json_extract(item_json, '$.commandActions[0].type') END AS action,
      CASE WHEN item_type = 'commandExecution' AND json_extract(item_json, '$.commandActions[0].type') = 'read'
           THEN json_extract(item_json, '$.commandActions[0].path') END AS file
    FROM thread_items WHERE thread_id = ? AND turn_id = ? AND completed_at_ms IS NOT NULL
      AND item_type IN ('commandExecution','fileChange','mcpToolCall','sleep','webSearch')
    ORDER BY completed_at_ms DESC, rollout_ordinal DESC LIMIT 5
  `).all(session.id, turn.turn_id).map(({ kind, completed, status, action, file }) => {
    const commands = new Map([
      ['read', 'Đọc tệp'], ['search', 'Tìm trong mã'], ['listFiles', 'Liệt kê tệp']
    ]);
    const labels = {
      fileChange: 'Thao tác sửa tệp', mcpToolCall: 'Gọi công cụ',
      sleep: 'Kết thúc lượt tạm chờ', webSearch: 'Tìm kiếm trên web'
    };
    return {
      ts: iso(completed),
      label: kind === 'commandExecution' ? commands.get(action) || 'Chạy lệnh' : labels[kind],
      file: typeof file === 'string' ? clean(path.basename(file), 120) : null,
      failed: status === 'failed'
    };
  });
  const files = db.prepare(`
    SELECT DISTINCT json_extract(change.value, '$.path') AS path
    FROM (SELECT item_json FROM thread_items WHERE thread_id = ? AND turn_id = ? AND item_type = 'fileChange'
      ORDER BY rollout_ordinal DESC LIMIT 30) item, json_each(item.item_json, '$.changes') change
    WHERE json_type(change.value, '$.path') = 'text' LIMIT 20
  `).all(session.id, turn.turn_id).map(row => row.path);
  const running = turn.status === 'inProgress';
  const pending = running ? codexPendingTool(session.rollout, turn.started_at * 1000) : null;
  const recordedTool = records.find(record => record.status === 'inProgress');
  const updatedAt = iso(Math.max((turn.completed_at || turn.started_at) * 1000 || 0,
    Date.parse(pending?.ts) || 0,
    ...records.map(row => row.completed || row.started || row.created)));
  let mode = 'idle';
  if (running) {
    if (Date.now() - Date.parse(updatedAt) > activeWindow) mode = 'waiting';
    else if (pending?.name === 'sleep') mode = 'sleeping';
    else mode = pending || recordedTool ? 'tool' : 'processing';
  }
  const tool = { fileChange: 'Đang sửa tệp', commandExecution: 'Đang chạy lệnh', mcpToolCall: 'Đang dùng công cụ' };
  const rolloutTool = new Map([['exec_command', 'Đang chạy lệnh'], ['apply_patch', 'Đang sửa tệp']]);
  const operation = mode === 'tool'
    ? rolloutTool.get(pending?.name) || tool[recordedTool?.kind] || 'Đang dùng công cụ'
    : null;
  return {
    mode, turnStatus: turn.status, updatedAt, files, operation, recent,
    update: clean(latestMessage?.text, 700), updateAt: iso(latestMessage?.created)
  };
}

function antigravityDetails(geminiHome, session, spawnInfo) {
  const tr = readAntigravityTranscript(geminiHome, session.id);
  const busy = !session.killed && session.workflowState !== 'done' && (
    session.busy || session.status === 'CASCADE_RUN_STATUS_RUNNING' ||
    session.status === 'CASCADE_RUN_STATUS_PENDING' || session.workflowState === 'running'
  );
  const lastSignal = tr?.lastStepAt && (!session.updatedAt || tr.lastStepAt > session.updatedAt)
    ? tr.lastStepAt : session.updatedAt;
  const signalAge = lastSignal ? Date.now() - Date.parse(lastSignal) : Infinity;
  let mode = session.status === 'CASCADE_RUN_STATUS_IDLE' || session.killed || session.workflowState === 'done' ? 'idle' : 'unknown';
  let turnStatus;
  let operation = null;

  if (session.workflowState === 'failed' || session.workflowState === 'error') {
    mode = 'idle';
    turnStatus = 'failed';
    operation = 'Workflow dừng lỗi';
  } else if (!session.killed && tr?.hasRunningBgTask && signalAge <= 30 * 60_000) {
    mode = 'tool';
    turnStatus = 'inProgress';
    operation = 'Đang chạy tác vụ nền';
  } else if (busy) {
    if (signalAge > activeWindow) {
      mode = 'waiting';
      turnStatus = 'inProgress';
    } else if (tr?.pendingTool) {
      mode = 'tool';
      turnStatus = 'inProgress';
      operation = tr.pendingTool;
    } else {
      mode = 'processing';
      turnStatus = 'inProgress';
    }
  } else if (tr?.quotaExhausted) {
    mode = 'idle';
    turnStatus = 'failed';
    operation = 'Hết quota / Dừng lỗi';
  } else if (tr?.update || tr?.recent?.length) {
    mode = 'idle';
    turnStatus = 'completed';
  }

  return {
    mode,
    turnStatus,
    updatedAt: lastSignal,
    operation,
    currentTopic: tr?.currentTopic || '',
    roleTitle: spawnInfo?.role || '',
    brief: spawnInfo?.brief || tr?.initialBrief || '',
    update: tr?.update || '',
    updateAt: tr?.updateAt || null,
    files: tr?.files ?? [],
    recent: tr?.recent ?? [],
    lastEditAt: tr?.lastEditAt || null,
    lastTestPassAt: tr?.lastTestPassAt || null,
    lastTestFailAt: tr?.lastTestFailAt || null,
    quotaExhausted: Boolean(tr?.quotaExhausted),
    hasRunningBgTask: Boolean(tr?.hasRunningBgTask)
  };
}

function createAntigravityWorkspaceResolver() {
  const journals = new Map();

  function journalSessions(directory) {
    const events = path.join(directory, 'output', 'xskill-war-room', 'events');
    try {
      const mtime = fs.statSync(events).mtimeMs;
      const cached = journals.get(directory);
      if (cached?.mtime === mtime) return cached.sessions;
      const sessions = new Set();
      const recent = fs.readdirSync(events).filter(name => name.endsWith('.json')).sort().slice(-96);
      for (const name of recent) {
        try {
          const file = path.join(events, name);
          if (fs.statSync(file).size > 64 * 1024) continue;
          const event = JSON.parse(fs.readFileSync(file, 'utf8'));
          if (event.platform === 'antigravity' && typeof event.session === 'string') sessions.add(event.session);
        } catch { /* Ignore a missing or malformed journal record. */ }
      }
      journals.set(directory, { mtime, sessions });
      return sessions;
    } catch {
      journals.delete(directory);
      return [];
    }
  }

  return (sessions, extraWorkspaces = []) => {
    if (!sessions?.some(session => !session.parent && !session.directories.length)) return sessions;
    const workspaces = new Set(sessions.flatMap(session => session.directories.map(scopePath)).filter(Boolean));
    for (const dir of extraWorkspaces) {
      const scoped = scopePath(dir);
      if (scoped) workspaces.add(scoped);
    }
    const matches = new Map();
    for (const directory of workspaces) {
      for (const session of journalSessions(directory)) {
        if (!matches.has(session)) matches.set(session, []);
        matches.get(session).push(directory);
      }
    }
    return sessions.map(session => {
      const directories = matches.get(session.id);
      return !session.parent && !session.directories.length && directories?.length === 1
        ? { ...session, directories }
        : session;
    });
  };
}

function gitChanges(directory) {
  const result = spawnSync('git', ['--no-optional-locks', '-c', 'core.fsmonitor=false', 'status', '--porcelain=v1', '-z', '--untracked-files=normal', '--', '.'], {
    cwd: directory, timeout: 650, maxBuffer: 256 * 1024, encoding: 'utf8'
  });
  if (result.status !== 0) return [];
  const files = [];
  let skip = false;
  for (const entry of result.stdout.split('\0')) {
    if (skip) { skip = false; continue; }
    if (!entry) continue;
    const status = entry.slice(0, 2);
    if (/[RC]/.test(status)) skip = true;
    files.push(entry.slice(3));
    if (files.length === 20) break;
  }
  return files;
}

export function createSourceMonitor({ codex, antigravity, journalProject } = {}) {
  const codexHome = codex ?? process.env.CODEX_HOME ?? path.join(os.homedir(), '.codex');
  const geminiHome = antigravity ?? path.join(os.homedir(), '.gemini');
  const codexFile = path.join(codexHome, 'state_5.sqlite');
  const history = path.join(codexHome, 'thread_history_1.sqlite');
  const agFiles = ['antigravity', 'antigravity-cli'].map(name => path.join(geminiHome, name, 'conversation_summaries.db'));
  const resolveAntigravityWorkspaces = createAntigravityWorkspaceResolver();
  const journalRoots = new Set(journalProject ? [scopePath(journalProject)].filter(Boolean) : []);
  let catalog = {
    codex: { projects: new Map(), children: new Map(), available: false },
    antigravity: { projects: new Map(), children: new Map(), available: false }
  };
  let nextRefresh = 0;
  let codexNextRefresh = 0;
  const changes = new Map();

  function addJournalProject(directory) {
    const scoped = scopePath(directory);
    if (scoped) {
      journalRoots.add(scoped);
      nextRefresh = 0;
      codexNextRefresh = 0;
    }
  }

  function refresh() {
    const now = Date.now();
    if (now < nextRefresh) return;
    nextRefresh = now + 3000;
    const tasks = [];
    if (now >= codexNextRefresh) {
      codexNextRefresh = now + 15000;
      tasks.push(['codex', () => codexCatalog(codexFile)]);
    }
    tasks.push(['antigravity', () => {
      const extraWorkspaces = [...journalRoots];
      for (const proj of catalog.codex?.projects?.values() ?? []) extraWorkspaces.push(proj.directory);
      return resolveAntigravityWorkspaces(antigravityCatalog(agFiles, geminiHome), extraWorkspaces);
    }]);
    for (const [source, read] of tasks) {
      try {
        const sessions = read();
        const projects = new Map();
        const children = new Map();
        for (const session of sessions ?? []) {
          if (session.parent) {
            if (!children.has(session.parent)) children.set(session.parent, []);
            children.get(session.parent).push(session);
            continue;
          }
          for (const directory of new Set(session.directories.map(scopePath).filter(Boolean))) {
            const id = createHash('sha256').update(directory).digest('hex').slice(0, 24);
            if (!projects.has(id)) projects.set(id, { id, directory, name: session.project || path.basename(directory), sessions: [] });
            projects.get(id).sessions.push(session);
          }
        }
        catalog[source] = { projects, children, available: Boolean(sessions) };
      } catch (error) {
        console.error('War Room', sources[source] + ':', error.message);
        if (!catalog[source]?.available) {
          catalog[source] = { projects: new Map(), children: new Map(), available: false };
        }
      }
    }
  }

  function list() {
    refresh();
    return Object.entries(sources).map(([id, name]) => ({
      id, name, available: catalog[id].available,
      projects: [...catalog[id].projects.values()].map(({ id, name, directory, sessions }) => ({
        id, name, directory, updatedAt: sessions.map(session => session.updatedAt).sort().at(-1)
      })).sort((a, b) => (b.updatedAt ?? '').localeCompare(a.updatedAt ?? ''))
    }));
  }

  function inspect(source, projectId, sessionId) {
    refresh();
    const entry = Object.hasOwn(sources, source) && catalog[source];
    const project = entry?.projects?.get(projectId);
    if (!project) return null;
    const sessions = project.sessions.toSorted((a, b) => (b.updatedAt ?? '').localeCompare(a.updatedAt ?? ''));
    const root = sessionId ? sessions.find(session => session.id === sessionId) : sessions[0];
    if (!root) return null;
    const members = [];
    const queue = [root];
    const visited = new Set([root.id]);
    const isSessionActive = item => !item.killed && item.workflowState !== 'done' && (
      item.busy || item.status === 'CASCADE_RUN_STATUS_RUNNING' ||
      item.status === 'CASCADE_RUN_STATUS_PENDING' || item.workflowState === 'running'
    );
    for (const parent of queue) {
      const children = [...(entry.children.get(parent.id) ?? [])].sort((a, b) => {
        const activeDiff = Number(isSessionActive(b)) - Number(isSessionActive(a));
        if (activeDiff !== 0) return activeDiff;
        return (b.updatedAt ?? '').localeCompare(a.updatedAt ?? '');
      });
      for (const child of children) {
        if (visited.has(child.id) || queue.length >= 120) continue;
        visited.add(child.id);
        queue.push(child);
      }
    }
    const spawnedMap = new Map();
    const read = database => {
      for (const session of queue) {
        if (source === 'codex') {
          const detail = codexDetails(database, session);
          members.push({
            id: session.id, title: session.title, name: session === root ? 'Kiến trúc sư trưởng' : session.agent || 'Agent phụ',
            roleHint: session === root ? 'architect' : (session.roleHint || null),
            parent: session.parent ?? null, updatedAt: session.updatedAt, ...detail
          });
        } else {
          const tr = readAntigravityTranscript(geminiHome, session.id);
          if (tr?.spawnedRoles) {
            for (const [cid, info] of tr.spawnedRoles) spawnedMap.set(cid, info);
          }
          const spawnInfo = spawnedMap.get(session.id);
          const detail = antigravityDetails(geminiHome, session, spawnInfo);
          members.push({
            id: session.id,
            title: detail.currentTopic || spawnInfo?.role || session.title,
            sessionTitle: session.title,
            name: session === root ? 'Kiến trúc sư trưởng' : session.agent || spawnInfo?.role || 'Agent phụ',
            roleHint: session === root ? 'architect' : (session.roleHint || spawnInfo?.role || null),
            parent: session.parent ?? null,
            ...detail
          });
        }
      }
    };
    if (source === 'codex') {
      if (!fs.existsSync(history)) read(null);
      else readDatabase(history, read);
    } else read();
    const directory = root.cwd || project.directory;
    if (!changes.has(directory) || changes.get(directory).expires < Date.now()) {
      if (changes.size >= 80) changes.clear();
      changes.set(directory, { files: gitChanges(directory), expires: Date.now() + 5000 });
    }
    return {
      project: { id: project.id, name: project.name, directory: project.directory },
      sessions: sessions.map(({ id, title, updatedAt }) => ({ id, title, updatedAt })),
      members,
      workingTree: changes.get(directory).files,
      queues: readArchitectQueues(directory)
    };
  }

  return { list, inspect, addJournalProject };
}
