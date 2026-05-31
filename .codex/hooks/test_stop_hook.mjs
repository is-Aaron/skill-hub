#!/usr/bin/env node

import { spawnSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import process from 'node:process';

const cwd = process.cwd();

const runHook = (script, payload) => {
  const result = spawnSync(process.execPath, [script], {
    cwd,
    input: typeof payload === 'string' ? payload : JSON.stringify(payload),
    encoding: 'utf8',
  });

  if (result.status !== 0) {
    throw new Error(`${script} exited ${result.status}: ${result.stderr}`);
  }

  const stdout = result.stdout.trim();
  if (!stdout) return null;

  try {
    return JSON.parse(stdout);
  } catch {
    throw new Error(`${script} emitted non-JSON output: ${stdout}`);
  }
};

const submitPrompt = (sessionId, prompt) =>
  runHook('.codex/hooks/record_user_prompt.mjs', {
    hook_event_name: 'UserPromptSubmit',
    session_id: sessionId,
    turn_id: 't1',
    cwd,
    prompt,
  });

const stop = (sessionId, lastAssistantMessage = '') =>
  runHook('.codex/hooks/stop_continue_until_done.mjs', {
    hook_event_name: 'Stop',
    session_id: sessionId,
    turn_id: 't1',
    cwd,
    last_assistant_message: lastAssistantMessage,
  });

const assert = (condition, message) => {
  if (!condition) throw new Error(message);
};

const normalSession = `hook-test-normal-${randomUUID()}`;
submitPrompt(normalSession, '继续开发');
const normalStop = stop(
  normalSession,
  '旧版 done marker 不应再放行 <!-- codex-stop-hook: done -->'
);
assert(normalStop?.decision === 'block', 'normal prompt must block Stop');
assert(
  String(normalStop.reason || '').includes('只有用户最新输入明确为 `stop` 或 `/stop`'),
  'normal prompt block reason should explain explicit stop rule'
);

const punctuatedStopSession = `hook-test-punctuated-stop-${randomUUID()}`;
submitPrompt(punctuatedStopSession, 'stop!');
const punctuatedStop = stop(punctuatedStopSession, '任意助手输出');
assert(punctuatedStop?.decision === 'block', 'punctuated stop text must not pass Stop');

const embeddedStopSession = `hook-test-embedded-stop-${randomUUID()}`;
submitPrompt(embeddedStopSession, '请 stop');
const embeddedStop = stop(embeddedStopSession, '任意助手输出');
assert(embeddedStop?.decision === 'block', 'embedded stop text must not pass Stop');

const stopSession = `hook-test-stop-${randomUUID()}`;
submitPrompt(stopSession, 'stop');
const explicitStop = stop(stopSession, '任意助手输出');
assert(explicitStop?.continue === true, 'explicit stop must pass Stop');

const slashStopSession = `hook-test-slash-stop-${randomUUID()}`;
submitPrompt(slashStopSession, '/stop');
const slashStop = stop(slashStopSession, '任意助手输出');
assert(slashStop?.continue === true, 'explicit /stop must pass Stop');

const resetSession = `hook-test-reset-${randomUUID()}`;
submitPrompt(resetSession, 'stop');
submitPrompt(resetSession, '继续检查 hook');
const resetStop = stop(resetSession, '任意助手输出');
assert(resetStop?.decision === 'block', 'new non-stop prompt after stop must block Stop');

const invalidInput = runHook('.codex/hooks/stop_continue_until_done.mjs', 'not-json');
assert(invalidInput?.decision === 'block', 'invalid hook JSON must block Stop');

console.log('stop hook tests passed');
