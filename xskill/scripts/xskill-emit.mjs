#!/usr/bin/env node
import path from 'node:path';
import { parseArgs } from 'node:util';
import { appendEvent, createEvent } from './war-room-state.mjs';

const flags = [
  'phase', 'repo', 'ticket', 'run', 'sha', 'mission', 'role', 'status', 'task', 'files', 'actor', 'actor-kind',
  'responsibility', 'required-roles', 'loaded-skills', 'from', 'to', 'handoff', 'gate', 'gateStatus',
  'evidence', 'source', 'note', 'approval', 'platform', 'session'
];

try {
  const options = Object.fromEntries(flags.map(flag => [flag, { type: 'string' }]));
  options.project = { type: 'string', default: process.cwd() };
  const { values } = parseArgs({ options });
  const { project, 'actor-kind': actorKind, 'required-roles': required, 'loaded-skills': skills, files, ...input } = values;
  const list = value => value === undefined ? undefined : value.split(',').map(item => item.trim()).filter(Boolean);
  const event = createEvent({ ...input, actorKind, requiredRoles: list(required), loadedSkills: list(skills), files: list(files) });
  appendEvent(path.resolve(project), event);
  console.log(`Đã ghi sự kiện War Room ${event.id}`);
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
