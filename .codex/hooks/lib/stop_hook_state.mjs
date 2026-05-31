import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import process from 'node:process';

const STATE_VERSION = 1;
const STATE_DIR = join(tmpdir(), 'codex-stop-hook');

const EXPLICIT_STOP_PATTERN = /^\s*(?:stop|\/stop)\s*$/;
const CONTINUATION_PROMPT_PATTERN = /^codex-stop-hook:\s*continue-round\s+\d+\b/i;

export const readStdin = async () => {
  let input = '';
  for await (const chunk of process.stdin) {
    input += chunk;
  }
  return input;
};

export const readStdinJson = async () => JSON.parse((await readStdin()) || '{}');

export const asString = value => (typeof value === 'string' ? value : '');

export const isExplicitStopPrompt = prompt => EXPLICIT_STOP_PATTERN.test(asString(prompt));

export const isHookContinuationPrompt = prompt =>
  CONTINUATION_PROMPT_PATTERN.test(asString(prompt));

export const hashString = value => createHash('sha256').update(asString(value)).digest('hex');

export const statePathFor = payload => {
  const key = hashString(
    `${asString(payload?.session_id) || 'unknown'}:${asString(payload?.cwd) || process.cwd()}`
  ).slice(0, 32);
  return join(STATE_DIR, `${key}.json`);
};

export const readState = payload => {
  try {
    return JSON.parse(readFileSync(statePathFor(payload), 'utf8'));
  } catch {
    return null;
  }
};

export const writeState = (payload, state) => {
  mkdirSync(STATE_DIR, { mode: 0o700, recursive: true });

  const targetPath = statePathFor(payload);
  const tempPath = `${targetPath}.${process.pid}.${Date.now()}.tmp`;
  const nextState = {
    ...state,
    state_version: STATE_VERSION,
    updated_at: new Date().toISOString(),
  };

  writeFileSync(tempPath, `${JSON.stringify(nextState)}\n`, {
    encoding: 'utf8',
    mode: 0o600,
  });
  renameSync(tempPath, targetPath);
};
