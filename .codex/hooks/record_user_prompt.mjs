#!/usr/bin/env node

import process from 'node:process';
import {
  asString,
  hashString,
  isExplicitStopPrompt,
  isHookContinuationPrompt,
  readState,
  readStdinJson,
  writeState,
} from './lib/stop_hook_state.mjs';

try {
  const payload = await readStdinJson();
  if (payload.hook_event_name !== 'UserPromptSubmit') {
    process.exit(0);
  }

  const prompt = asString(payload.prompt);
  const existingState = readState(payload);

  if (isHookContinuationPrompt(prompt) && existingState) {
    writeState(payload, {
      ...existingState,
      turn_id: asString(payload.turn_id) || existingState.turn_id || null,
      hook_continuation_prompt_seen_at: new Date().toISOString(),
    });
    process.exit(0);
  }

  writeState(payload, {
    session_id: asString(payload.session_id) || null,
    turn_id: asString(payload.turn_id) || null,
    cwd: asString(payload.cwd) || process.cwd(),
    prompt_hash: hashString(prompt),
    explicit_stop: isExplicitStopPrompt(prompt),
    continuation_round: 0,
    user_prompt_seen_at: new Date().toISOString(),
  });
} catch {
  process.exit(0);
}
