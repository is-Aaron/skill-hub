#!/usr/bin/env node

import process from 'node:process';
import {
  asString,
  isExplicitStopPrompt,
  readState,
  readStdinJson,
  writeState,
} from './lib/stop_hook_state.mjs';

const pass = systemMessage => {
  const output = { continue: true };
  if (systemMessage) {
    output.systemMessage = systemMessage;
  }
  process.stdout.write(`${JSON.stringify(output)}\n`);
};

const continueWork = reason => {
  process.stdout.write(
    `${JSON.stringify({
      decision: 'block',
      reason,
    })}\n`
  );
};

const focusRounds = [
  {
    name: '目录结构与产品边界',
    guidance: [
      '用 `rg --files` 或同等方式重新观察当前目录结构。',
      '对照目标结构判断下一步是否应先补齐工程骨架：`apps/web`、`apps/api`、`packages/shared`、`specs`、`self_docs`、`docker-compose.yml`。',
      '再次阅读 `specs/001-skill-workspace/spec.md`，确保实现仍围绕 Skill 文件包工作区，而不是普通 CRUD 后台。',
      '只创建当前任务真正需要的目录和文件，不做空目录或无意义占位。',
    ],
  },
  {
    name: '前端工作台体验',
    guidance: [
      '从 React + Vite + TypeScript 的角度检查 Skill Registry、Detail、Workspace、Assistant Focus 等页面是否有清晰入口。',
      '优先推进桌面 Web IDE 三栏工作区：文件树、中间编辑/预览/Diff/Agent View、右侧校验/版本/助手上下文。',
      '检查 UI 状态是否覆盖草稿、Diff 已查看、校验通过/失败、发布门禁和 Agent 只读可见性。',
      '保持信息密度和工程工具感，避免把核心体验做成营销页或普通表单页。',
    ],
  },
  {
    name: '后端边界与数据流',
    guidance: [
      '从 NestJS + TypeScript 的角度检查模块边界：Skill 包、草稿、发布版本、资源、Agent 只读访问、助手修改建议。',
      '优先把 `SKILL.md` 作为事实来源，避免表单字段和文件内容长期分叉。',
      '检查 API 语义是否支持草稿流转、Diff 审查、校验、发布确认和回滚。',
      '不要让 agent 写草稿、发布或回滚绕过用户授权和平台控制。',
    ],
  },
  {
    name: '代码质量与类型设计',
    guidance: [
      '检查 TypeScript 类型、领域模型、命名和模块职责是否清晰。',
      '消除重复逻辑，但只在能降低真实复杂度时抽象。',
      '优先使用项目既有模式；没有既有模式时选择简单、可测试、低耦合的实现。',
      '避免 unrelated refactor、生成文件噪音和大范围格式 churn。',
    ],
  },
  {
    name: '验证、测试与可运行性',
    guidance: [
      '补齐与本轮改动风险匹配的测试或验证命令。',
      '至少检查类型、lint、单测、构建或关键脚本中的一类；如果无法运行，说明具体原因。',
      '如果新增前后端骨架，确认本地启动路径和 Docker 快速部署路径是否清晰。',
      '最终回复必须写明验证做了什么，或为什么没有运行。',
    ],
  },
  {
    name: '文档与交付闭环',
    guidance: [
      '检查 README、self_docs 或相关说明是否需要记录架构决策、目录结构、运行方式或后续 TODO。',
      '整理类文档放到 `self_docs/`，并按项目规则补充“术语表”和“参考文献”。',
      '确保最终输出包含变更摘要、验证结果和剩余风险。',
      '即使确认没有更多低风险改进，也不要自行结束；继续等待下一轮 hook 指令，直到用户明确输入 `stop` 或 `/stop`。',
    ],
  },
];

const buildContinuationReason = (roundNumber, focusRound) =>
  [
    `codex-stop-hook: continue-round ${roundNumber}`,
    '',
    '你还不能结束。除非用户最新输入明确就是 `stop` 或 `/stop`，否则请基于当前目标继续自检并推进。',
    `停止规则：当前是第 ${roundNumber} 轮；只有用户最新输入明确为 \`stop\` 或 \`/stop\` 时，Stop hook 才会放行。`,
    '',
    `本轮侧重点：${focusRound.name}`,
    ...focusRound.guidance.map((item, index) => `${index + 1}. ${item}`),
    '',
    '通用工作协议：',
    '1. 先重新阅读用户最新需求、项目约定、相关文件和当前 git diff。',
    '2. 从本轮侧重点判断是否还有明确、低风险、符合任务范围的缺口或可完善点。',
    '3. 如果有，直接实现下一批改进，并运行合适的验证。',
    '4. 如果没有，说明已检查过哪些角度和为什么暂时没有低风险改进；不要自行结束，hook 会继续进入下一轮侧重点。',
    '',
    '项目目录结构参考：',
    '- `AGENTS.md`：项目级 Codex 规则。',
    '- `specs/001-skill-workspace/spec.md`：系统最终描述，任何实现前必须阅读。',
    '- `specs/001-skill-workspace/ui/interactive-prototype.html`：主 UI 原型和 UI source of truth。',
    '- `apps/web/`：推荐的 React + Vite + TypeScript 前端工作区。',
    '- `apps/api/`：推荐的 NestJS + TypeScript 后端工作区。',
    '- `packages/shared/`：推荐放置前后端共享类型、常量和契约。',
    '- `self_docs/`：整理、复盘、说明类文档默认目录。',
    '- `.codex/`：Codex 项目级配置与 hooks。',
    '- `docker-compose.yml`：推荐的本地快速部署入口。',
  ].join('\n');

let payload;

try {
  payload = await readStdinJson();
} catch {
  continueWork(
    [
      'codex-stop-hook: continue-round unknown',
      '',
      'Stop hook 没有收到有效 JSON，无法确认用户最新输入是否为 `stop` 或 `/stop`。',
      '根据当前项目规则：不能确认用户明确要求停止时，必须继续调用 Codex 进行开发。',
    ].join('\n')
  );
  process.exit(0);
}

if (payload.hook_event_name !== 'Stop') {
  pass();
  process.exit(0);
}

const promptState = readState(payload);
const latestPrompt = asString(promptState?.prompt);

if (promptState?.explicit_stop || isExplicitStopPrompt(latestPrompt)) {
  pass('Stop hook honored explicit user stop.');
  process.exit(0);
}

const nextRoundNumber = Number.isFinite(Number(promptState?.continuation_round))
  ? Number(promptState.continuation_round) + 1
  : 1;

const focusRound = focusRounds[(nextRoundNumber - 1) % focusRounds.length];

try {
  writeState(payload, {
    ...(promptState || {}),
    session_id: asString(payload.session_id) || promptState?.session_id || null,
    turn_id: asString(payload.turn_id) || promptState?.turn_id || null,
    cwd: asString(payload.cwd) || promptState?.cwd || process.cwd(),
    explicit_stop: false,
    continuation_round: nextRoundNumber,
    last_focus_round: focusRound.name,
  });
} catch {
  // The continuation prompt is still useful even if state cannot be persisted.
}

continueWork(buildContinuationReason(nextRoundNumber, focusRound));
