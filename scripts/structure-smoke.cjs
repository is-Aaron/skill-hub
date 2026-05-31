#!/usr/bin/env node

const assert = require('node:assert/strict');
const { existsSync, readdirSync, readFileSync, statSync } = require('node:fs');
const { join } = require('node:path');

const root = join(__dirname, '..');

// Helper to match patterns with either single or double quotes
function matchQuotes(pattern) {
  return pattern.replace(/["']/g, '[\'"]');
}

const requiredDirectories = [
  '.codex',
  '.codex/hooks',
  '.codex/hooks/lib',
  'apps',
  'apps/web',
  'apps/web/public',
  'apps/web/src',
  'apps/api',
  'apps/api/src',
  'apps/api/src/controllers',
  'packages',
  'packages/shared',
  'packages/shared/src',
  'specs',
  'specs/001-skill-workspace',
  'specs/001-skill-workspace/ui',
  'self_docs',
  'scripts',
];

const requiredFiles = [
  'AGENTS.md',
  'package.json',
  'package-lock.json',
  '.dockerignore',
  '.gitignore',
  '.codex/hooks.json',
  '.codex/hooks/lib/stop_hook_state.mjs',
  '.codex/hooks/record_user_prompt.mjs',
  '.codex/hooks/stop_continue_until_done.mjs',
  '.codex/hooks/test_stop_hook.mjs',
  'README.md',
  'tsconfig.base.json',
  'apps/web/package.json',
  'apps/web/tsconfig.json',
  'apps/web/vite.config.ts',
  'apps/web/nginx.conf',
  'apps/web/index.html',
  'apps/web/src/App.tsx',
  'apps/web/src/SkillCenterPage.tsx',
  'apps/web/src/MonacoWorkbench.tsx',
  'apps/web/src/api.ts',
  'apps/web/src/domain-ui.ts',
  'apps/web/src/main.tsx',
  'apps/web/src/monaco-edcore.d.ts',
  'apps/web/src/styles.css',
  'apps/web/src/ui.tsx',
  'apps/web/public/favicon.svg',
  'apps/api/package.json',
  'apps/api/tsconfig.json',
  'apps/api/src/app.module.ts',
  'apps/api/src/main.ts',
  'apps/api/src/skills.repository.ts',
  'apps/api/src/skills.service.ts',
  'apps/api/src/controllers/agent.controller.ts',
  'apps/api/src/controllers/health.controller.ts',
  'apps/api/src/controllers/request-body.ts',
  'apps/api/src/controllers/skills.controller.ts',
  'packages/shared/package.json',
  'packages/shared/tsconfig.json',
  'packages/shared/src/index.ts',
  'specs/001-skill-workspace/spec.md',
  'specs/001-skill-workspace/ui/interactive-prototype.html',
  'self_docs/current-feature-scope.md',
  'self_docs/implementation-summary.md',
  'self_docs/docker-runbook.md',
  'self_docs/next-steps.md',
  'self_docs/ui-simplification-boundary.md',
  'self_docs/ui-simplification-delivery-closure.md',
  'docker-compose.yml',
  'Dockerfile.api',
  'Dockerfile.web',
  'scripts/structure-smoke.cjs',
  'scripts/contract-smoke.cjs',
  'scripts/local-dev-smoke.cjs',
];

const ignoredGeneratedDirectories = new Set(['.data', '.vite', 'coverage', 'dist', 'node_modules']);

function assertOrderedFragments(source, expectations) {
  for (const [earlier, later, message] of expectations) {
    assert.ok(
      source.indexOf(earlier) >= 0 && source.indexOf(earlier) < source.indexOf(later),
      message
    );
  }
}

function findEmptyDirectories(relativePath) {
  const fullPath = join(root, relativePath);
  const entries = readdirSync(fullPath).filter(entry => !ignoredGeneratedDirectories.has(entry));
  const emptyDirectories = [];
  if (entries.length === 0) {
    emptyDirectories.push(relativePath);
  }
  for (const entry of entries) {
    const childRelativePath = `${relativePath}/${entry}`;
    const childFullPath = join(root, childRelativePath);
    if (statSync(childFullPath).isDirectory()) {
      emptyDirectories.push(...findEmptyDirectories(childRelativePath));
    }
  }
  return emptyDirectories;
}

for (const relativePath of requiredDirectories) {
  const fullPath = join(root, relativePath);
  assert.ok(existsSync(fullPath), `Missing required project directory: ${relativePath}`);
  assert.ok(statSync(fullPath).isDirectory(), `Required path must be a directory: ${relativePath}`);
}

for (const relativePath of requiredFiles) {
  const fullPath = join(root, relativePath);
  assert.ok(existsSync(fullPath), `Missing required project path: ${relativePath}`);
  assert.ok(statSync(fullPath).isFile(), `Required path must be a file: ${relativePath}`);
}

const emptyProjectDirectories = requiredDirectories.flatMap(relativePath =>
  findEmptyDirectories(relativePath)
);
assert.deepEqual(
  emptyProjectDirectories,
  [],
  `Project skeleton must not keep empty placeholder directories: ${emptyProjectDirectories.join(', ')}`
);

function readLineSet(relativePath) {
  return new Set(
    readFileSync(join(root, relativePath), 'utf8')
      .split(/\r?\n/)
      .map(line => line.trim())
      .filter(line => line && !line.startsWith('#'))
  );
}

const gitIgnoreLines = readLineSet('.gitignore');
for (const ignoredPath of [
  'node_modules',
  'dist',
  '.data',
  'apps/web/dist',
  'apps/api/dist',
  'packages/shared/dist',
  'output/playwright',
  '.playwright-cli',
]) {
  assert.ok(
    gitIgnoreLines.has(ignoredPath),
    `.gitignore must exclude generated path: ${ignoredPath}`
  );
}

const dockerIgnoreLines = readLineSet('.dockerignore');
for (const ignoredPath of [
  'node_modules',
  'npm-debug.log',
  '.data',
  '.env',
  'coverage',
  'apps/web/dist',
  'apps/api/dist',
  'packages/shared/dist',
  'output/playwright',
  '.playwright-cli',
  '.git',
  '.codex',
]) {
  assert.ok(
    dockerIgnoreLines.has(ignoredPath),
    `.dockerignore must exclude local-only or generated path: ${ignoredPath}`
  );
}

const legacyNameScanIgnoredDirectories = new Set([
  ...ignoredGeneratedDirectories,
  '.git',
  '.playwright-cli',
  'output',
]);
const legacyNamePatterns = [
  {
    pattern: new RegExp(`@skill-${'platform'}`, 'i'),
    label: 'legacy npm workspace scope',
  },
  {
    pattern: new RegExp(`skill[-_ ]${'platform'}`, 'i'),
    label: 'legacy English project name',
  },
  {
    pattern: new RegExp(`skill${'platform'}`, 'i'),
    label: 'legacy compact English project name',
  },
  {
    pattern: new RegExp(`Skill\\s+${'管理平台'}`),
    label: 'legacy Chinese project name',
  },
  {
    pattern: new RegExp(`Skill\\s+${'平台'}`),
    label: 'legacy Chinese shorthand project name',
  },
];

function collectTextProjectFiles(relativePath = '.') {
  const fullPath = join(root, relativePath);
  const entries = readdirSync(fullPath).filter(
    entry => !legacyNameScanIgnoredDirectories.has(entry)
  );
  const files = [];

  for (const entry of entries) {
    const childRelativePath = relativePath === '.' ? entry : `${relativePath}/${entry}`;
    const childFullPath = join(root, childRelativePath);
    const stats = statSync(childFullPath);

    if (stats.isDirectory()) {
      files.push(...collectTextProjectFiles(childRelativePath));
    } else if (stats.isFile()) {
      files.push(childRelativePath);
    }
  }

  return files;
}

for (const relativePath of collectTextProjectFiles()) {
  for (const { pattern, label } of legacyNamePatterns) {
    assert.ok(
      !pattern.test(relativePath),
      `Project file path must not use ${label}: ${relativePath}`
    );
  }

  const content = readFileSync(join(root, relativePath), 'utf8');
  for (const { pattern, label } of legacyNamePatterns) {
    assert.ok(
      !pattern.test(content),
      `Project file content must not use ${label}: ${relativePath}`
    );
  }
}

const readJson = relativePath => JSON.parse(readFileSync(join(root, relativePath), 'utf8'));

const rootPackage = readJson('package.json');
assert.equal(rootPackage.name, 'skill-hub', 'Root package must keep the Skill Hub project name.');
assert.deepEqual(
  rootPackage.workspaces,
  ['apps/*', 'packages/*'],
  'Root package must keep apps/* and packages/* workspaces.'
);
assert.match(
  rootPackage.scripts.dev,
  /PORT=3101/,
  'Root dev script must start the API on the documented local port.'
);
assert.match(
  rootPackage.scripts.dev,
  /API_PROXY_TARGET=http:\/\/localhost:3101/,
  'Root dev script must wire the web proxy to the local API.'
);
assert.ok(
  rootPackage.scripts.lint.includes('eslint') && rootPackage.scripts.lint.includes('prettier'),
  'Root lint script must run ESLint and Prettier.'
);
assert.ok(
  rootPackage.scripts.typecheck,
  'Root must have a separate typecheck script for TypeScript type checking.'
);
assert.match(
  rootPackage.scripts.verify,
  /npm run lint && npm run build && npm test && npm run docker:config/,
  'Root verify script must keep type, build, test, and compose checks.'
);
assert.match(
  rootPackage.scripts.test,
  /test:structure.*test:contracts.*test:hooks/,
  'Root test script must keep structure, contract, and hook checks.'
);
assert.equal(
  rootPackage.scripts['test:hooks'],
  'node .codex/hooks/test_stop_hook.mjs',
  'Root test:hooks script must run the Codex hook smoke test.'
);
assert.equal(
  rootPackage.scripts['smoke:local'],
  'node scripts/local-dev-smoke.cjs',
  'Root smoke:local script must run the local dev smoke check.'
);
assert.equal(
  rootPackage.scripts['docker:config'],
  'docker compose config',
  'Root docker:config script must validate the compose graph.'
);

const hooksConfig = readJson('.codex/hooks.json');
const userPromptHook = hooksConfig.hooks?.UserPromptSubmit?.[0]?.hooks?.[0];
assert.equal(userPromptHook?.type, 'command', 'UserPromptSubmit hook must run as a command hook.');
assert.equal(
  userPromptHook?.command,
  'node "$(git rev-parse --show-toplevel)/.codex/hooks/record_user_prompt.mjs"',
  'UserPromptSubmit hook must record the latest user prompt with the project hook script.'
);
assert.equal(userPromptHook?.timeout, 5, 'UserPromptSubmit hook must keep a short timeout.');

const stopHook = hooksConfig.hooks?.Stop?.[0]?.hooks?.[0];
assert.equal(stopHook?.type, 'command', 'Stop hook must run as a command hook.');
assert.equal(
  stopHook?.command,
  'node "$(git rev-parse --show-toplevel)/.codex/hooks/stop_continue_until_done.mjs"',
  'Stop hook must use the project continue-until-done script.'
);
assert.equal(stopHook?.timeout, 10, 'Stop hook must keep a bounded timeout.');
assert.equal(
  stopHook?.statusMessage,
  'Checking whether more work remains',
  'Stop hook must keep a clear status message while checking continuation state.'
);

const webPackage = readJson('apps/web/package.json');
assert.equal(
  webPackage.name,
  '@skill-hub/web',
  'Web workspace package name must keep the Skill Hub scope.'
);
assert.equal(webPackage.dependencies.react, '18.3.1', 'Web workspace must keep React.');
assert.ok(webPackage.dependencies.vite, 'Web workspace must keep Vite.');
assert.ok(webPackage.devDependencies.typescript, 'Web workspace must keep TypeScript.');
assert.match(
  webPackage.scripts.dev,
  /vite --host 0\.0\.0\.0/,
  'Web dev script must expose Vite for local workspace use.'
);
assert.equal(
  webPackage.scripts.prebuild,
  'npm run build -w @skill-hub/shared',
  'Web build must refresh shared contracts when run directly.'
);
assert.match(
  webPackage.scripts.build,
  /tsc -p tsconfig\.json && vite build/,
  'Web build script must typecheck before Vite build.'
);
assert.equal(
  webPackage.scripts.pretypecheck,
  'npm run build -w @skill-hub/shared',
  'Web typecheck must refresh shared contracts when run directly.'
);
assert.equal(
  webPackage.scripts.lint,
  'npm run typecheck',
  'Web lint script must stay aligned with the workspace typecheck.'
);

const apiPackage = readJson('apps/api/package.json');
assert.equal(
  apiPackage.name,
  '@skill-hub/api',
  'API workspace package name must keep the Skill Hub scope.'
);
assert.ok(apiPackage.dependencies['@nestjs/common'], 'API workspace must keep NestJS.');
assert.ok(apiPackage.dependencies['@nestjs/core'], 'API workspace must keep NestJS core.');
assert.ok(apiPackage.devDependencies.typescript, 'API workspace must keep TypeScript.');
assert.match(
  apiPackage.scripts.dev,
  /npm run build && node dist\/main\.js/,
  'API dev script must build before starting Nest.'
);
assert.equal(
  apiPackage.scripts.prebuild,
  'npm run build -w @skill-hub/shared',
  'API build must refresh shared contracts when run directly.'
);
assert.equal(
  apiPackage.scripts.pretypecheck,
  'npm run build -w @skill-hub/shared',
  'API typecheck must refresh shared contracts when run directly.'
);
assert.equal(
  apiPackage.scripts.start,
  'node dist/main.js',
  'API start script must run the compiled Nest entrypoint.'
);
assert.equal(
  apiPackage.scripts.lint,
  'npm run typecheck',
  'API lint script must stay aligned with the workspace typecheck.'
);

const sharedPackage = readJson('packages/shared/package.json');
assert.equal(
  sharedPackage.name,
  '@skill-hub/shared',
  'Shared package must keep the shared contract workspace name.'
);
assert.equal(
  sharedPackage.scripts.build,
  'tsc -p tsconfig.json',
  'Shared package must keep a TypeScript build script.'
);
assert.equal(
  sharedPackage.scripts.lint,
  'npm run typecheck',
  'Shared lint script must stay aligned with the workspace typecheck.'
);
const dockerCompose = readFileSync(join(root, 'docker-compose.yml'), 'utf8');
assert.match(
  dockerCompose,
  /SKILL_DATA_FILE: \/data\/skill-hub\.json/,
  'Docker Compose must keep the Skill Hub data file name.'
);
assert.match(
  dockerCompose,
  /skill-hub-data:/,
  'Docker Compose must keep the Skill Hub data volume name.'
);
const dockerfileApi = readFileSync(join(root, 'Dockerfile.api'), 'utf8');
assert.match(
  dockerfileApi,
  /COPY apps\/api\/package\.json apps\/api\/package\.json[\s\S]*COPY apps\/web\/package\.json apps\/web\/package\.json[\s\S]*COPY packages\/shared\/package\.json packages\/shared\/package\.json[\s\S]*RUN npm ci --workspace @skill-hub\/api --workspace @skill-hub\/shared/,
  'API Docker build must copy all workspace manifests before a targeted workspace install.'
);
assert.match(
  dockerfileApi,
  /RUN npm ci --omit=dev --workspace @skill-hub\/api --workspace @skill-hub\/shared/,
  'API Docker runner install must use the lockfile and target only API runtime workspaces.'
);
const dockerfileWeb = readFileSync(join(root, 'Dockerfile.web'), 'utf8');
assert.match(
  dockerfileWeb,
  /COPY apps\/api\/package\.json apps\/api\/package\.json[\s\S]*COPY apps\/web\/package\.json apps\/web\/package\.json[\s\S]*COPY packages\/shared\/package\.json packages\/shared\/package\.json[\s\S]*RUN npm ci --workspace @skill-hub\/web --workspace @skill-hub\/shared/,
  'Web Docker build must copy all workspace manifests before a targeted workspace install.'
);
const sharedContracts = readFileSync(join(root, 'packages/shared/src/index.ts'), 'utf8');
assert.match(
  sharedContracts,
  /legacy or invalid package paths survive loading[\s\S]*export type SkillFileMap = Record<string, SkillFileState>/,
  'Shared contracts must keep SkillFileMap string-keyed so invalid package paths can be reported by validation.'
);
assert.match(
  sharedContracts,
  /export function hasDraftChanges\(input: Pick<SkillDto, 'changedFiles'>\): boolean \{[\s\S]*return input\.changedFiles\.length > 0;/,
  'Shared contracts must centralize DTO draft-change checks.'
);
assert.match(
  sharedContracts,
  /export function hasDraftFileChanges\(files: SkillFileMap\): boolean \{[\s\S]*return getChangedFiles\(files\)\.length > 0;/,
  'Shared contracts must centralize file-package draft-change checks.'
);
assert.match(
  sharedContracts,
  /export const RESOURCE_FILE_KINDS = \['script', 'reference', 'asset'\] as const;/,
  'Shared contracts must centralize resource file kind runtime values.'
);
assert.match(
  sharedContracts,
  /export type ResourceFileKind = \(typeof RESOURCE_FILE_KINDS\)\[number\]/,
  'Shared resource file kind type must derive from the runtime domain values.'
);
assert.match(
  sharedContracts,
  /export const AGENT_RESOURCE_ACCESS_LABELS = \['按需读取', '预览元数据', '受限'\] as const;/,
  'Shared contracts must centralize agent-facing resource access label values.'
);
assert.match(
  sharedContracts,
  /export type AgentResourceAccess = \(typeof AGENT_RESOURCE_ACCESS_LABELS\)\[number\]/,
  'Shared resource access type must derive from runtime labels.'
);
assert.match(
  sharedContracts,
  /export const AGENT_RESOURCE_DEFAULT_EXECUTIONS = \['no', '-'\] as const;/,
  'Shared contracts must centralize agent-facing default execution values.'
);
assert.match(
  sharedContracts,
  /export type AgentResourceDefaultExecution = \(typeof AGENT_RESOURCE_DEFAULT_EXECUTIONS\)\[number\]/,
  'Shared resource default execution type must derive from runtime labels.'
);
assert.match(
  sharedContracts,
  /export function isAgentReadableAccess\(access: AgentAccessMode\): boolean \{[\s\S]*return access === 'readable';[\s\S]*\}/,
  'Shared contracts must expose the readable Agent access domain predicate.'
);
assert.match(
  sharedContracts,
  /export function isAgentRestrictedAccess\(access: AgentAccessMode\): boolean \{[\s\S]*return access === 'restricted';[\s\S]*\}/,
  'Shared contracts must expose the restricted Agent access domain predicate.'
);
assert.match(
  sharedContracts,
  /export const RESOURCE_DRAFT_STATES = \['clean', 'draft', 'new', 'deleted'\] as const;/,
  'Shared contracts must centralize resource draft state runtime values.'
);
assert.match(
  sharedContracts,
  /export type ResourceDraftState = \(typeof RESOURCE_DRAFT_STATES\)\[number\]/,
  'Shared resource draft state type must derive from the runtime domain values.'
);
assert.match(
  sharedContracts,
  /export type EditableSkillPackagePath =[\s\S]*typeof CORE_FILE[\s\S]*typeof OPENAI_AGENT_FILE[\s\S]*ResourcePackagePath/,
  'Shared contracts must name editable Skill package paths.'
);
assert.match(
  sharedContracts,
  /interface SkillDto[\s\S]*fileOrder: EditableSkillPackagePath\[\]/,
  'Skill DTO file order must expose editable package paths.'
);
assert.match(
  sharedContracts,
  /interface SkillDto[\s\S]*changedFiles: EditableSkillPackagePath\[\]/,
  'Skill DTO changed files must expose editable package paths.'
);
assert.match(
  sharedContracts,
  /interface SkillDto[\s\S]*resources: ResourcePackagePath\[\]/,
  'Skill DTO resources must expose only package resource paths.'
);
assert.match(
  sharedContracts,
  /interface SaveDraftFileRequest[\s\S]*path: EditableSkillPackagePath/,
  'Save draft requests must target editable Skill package paths.'
);
assert.match(
  sharedContracts,
  /interface MarkDiffReviewedRequest[\s\S]*filePath\?: EditableSkillPackagePath/,
  'Diff review requests must preserve the reviewed editable package path.'
);
assert.match(
  sharedContracts,
  /interface AddResourceRequest[\s\S]*path\?: ResourcePackagePath/,
  'Add resource requests must target package resource paths.'
);
assert.match(
  sharedContracts,
  /interface MoveResourceRequest[\s\S]*fromPath: ResourcePackagePath[\s\S]*toPath: ResourcePackagePath/,
  'Move resource requests must stay inside resource package paths.'
);
assert.match(
  sharedContracts,
  /interface DeleteResourceRequest[\s\S]*path: ResourcePackagePath/,
  'Delete resource requests must stay inside resource package paths.'
);
assert.match(
  sharedContracts,
  /interface CompareVersionsRequest[\s\S]*filePath\?: EditableSkillPackagePath/,
  'Version compare requests must target editable Skill package paths.'
);
assert.match(
  sharedContracts,
  /interface VersionDiffResponse[\s\S]*filePath: EditableSkillPackagePath/,
  'Version compare responses must preserve editable Skill package path types.'
);
assert.match(
  sharedContracts,
  /interface AgentSkillDiscovery[\s\S]*version: string[\s\S]*readable: true/,
  'Agent discovery responses must use a named shared read-only DTO.'
);
assert.match(
  sharedContracts,
  /interface AgentResourceView[\s\S]*path: ResourcePackagePath/,
  'Agent resource views must expose only package resource paths.'
);
assert.match(
  sharedContracts,
  /kind: ResourceFileKind/,
  'Agent resource views must not allow non-resource file kinds.'
);
assert.match(
  sharedContracts,
  /function isResourcePackagePath\(path: string\): path is ResourcePackagePath/,
  'Resource package path detection must narrow path types.'
);
assert.match(
  sharedContracts,
  /export function isResourcePackagePath[\s\S]*return[\s\S]*!isIllegalPackagePath\(path\)[\s\S]*RESOURCE_PACKAGE_DIRS\.some[\s\S]*prefix => path\.startsWith\(prefix\)/,
  'Resource package path detection must not narrow empty or illegal resource paths.'
);
assert.match(
  sharedContracts,
  /function isEditableSkillPackagePath\(path: string\): path is EditableSkillPackagePath/,
  'Editable package path detection must narrow path types.'
);
assert.match(
  sharedContracts,
  /function extractMentionedPackageResourcePaths\(content: string\): ResourcePackagePath\[\]/,
  'Mentioned resource extraction must expose resource package path types.'
);
assert.match(
  sharedContracts,
  /function getChangedFiles\(files: SkillFileMap\): EditableSkillPackagePath\[\]/,
  'Changed file lists must expose editable package path types.'
);
assert.match(
  sharedContracts,
  /function getResourceFiles\(files: SkillFileMap\): ResourcePackagePath\[\]/,
  'Resource file lists must expose resource package path types.'
);
assert.match(
  sharedContracts,
  /state: ResourceDraftState/,
  'Agent resource views must use the shared resource draft state.'
);
assert.match(
  sharedContracts,
  /export const AGENT_VIEW_SOURCES = \['draft', 'published'\] as const;/,
  'Shared contracts must centralize Agent View source runtime values.'
);
assert.match(
  sharedContracts,
  /export const ASSISTANT_MESSAGE_ROLES = \['user', 'assistant'\] as const;/,
  'Shared contracts must centralize assistant message role runtime values.'
);
assert.match(
  sharedContracts,
  /export type AssistantMessageRole = \(typeof ASSISTANT_MESSAGE_ROLES\)\[number\]/,
  'Shared assistant message role type must derive from runtime values.'
);
assert.match(
  sharedContracts,
  /interface AssistantMessage[\s\S]*role: AssistantMessageRole;/,
  'Assistant messages must use the named shared role type.'
);
assert.match(
  sharedContracts,
  /export type AgentViewSource = \(typeof AGENT_VIEW_SOURCES\)\[number\]/,
  'Shared Agent View source type must derive from runtime values.'
);
assert.match(
  sharedContracts,
  /source: AgentViewSource/,
  'Agent View DTOs must use the shared source state.'
);
assert.match(
  sharedContracts,
  /export type SkillMarkdownMeta = Record<string, string>;/,
  'Shared contracts must name SKILL.md frontmatter metadata instead of repeating raw record types.'
);
assert.match(
  sharedContracts,
  /export function isRecord\(value: unknown\): value is Record<string, unknown>/,
  'Shared contracts must centralize plain record runtime narrowing.'
);
assert.match(
  sharedContracts,
  /export type NonEmptyArray<T> = \[T, \.\.\.T\[\]\][\s\S]*export function isNonEmptyArray<T>\(items: T\[\]\): items is NonEmptyArray<T>/,
  'Shared contracts must centralize non-empty array narrowing for guarded first-item access.'
);
assert.match(
  sharedContracts,
  /interface ParsedSkillMarkdown[\s\S]*meta: SkillMarkdownMeta/,
  'Parsed SKILL.md DTOs must use the named metadata type.'
);
assert.match(
  sharedContracts,
  /function normalizeSkillMarkdownMetaValue\(value: unknown\): string \| undefined \{[\s\S]*typeof value === 'string'[\s\S]*typeof value === 'number'[\s\S]*typeof value === 'boolean'[\s\S]*return undefined;/,
  'SKILL.md metadata parsing must only project scalar frontmatter values into the source-of-truth metadata map.'
);
assert.match(
  sharedContracts,
  /export function validateSkillPackage\(files: SkillFileMap\): ValidationIssue\[\] \{[\s\S]*for \(const path of paths\)[\s\S]*if \(!files\[CORE_FILE\]\)/,
  'Shared validation must report package path issues even when SKILL.md is missing.'
);
assert.match(
  sharedContracts,
  /export function hasAgentReadableSkillMarkdown\(content: string\): boolean \{[\s\S]*parseSkillMarkdown\(content\)[\s\S]*parsed\.valid[\s\S]*parsed\.meta\.name[\s\S]*parsed\.meta\.description[\s\S]*parsed\.body/,
  'Shared contracts must centralize the agent-readable SKILL.md surface check.'
);
assert.match(
  sharedContracts,
  /const kind = inferResourceFileKind\(path\)/,
  'Agent resource views must derive resource kind from package path.'
);
assert.match(
  sharedContracts,
  /export const AGENT_RESOURCE_ACCESS_BY_KIND[\s\S]*satisfies Record<ResourceFileKind, AgentResourceAccess>/,
  'Shared contracts must centralize agent-facing resource access by resource kind.'
);
assert.match(
  sharedContracts,
  /export const AGENT_RESOURCE_DEFAULT_EXECUTION_BY_KIND[\s\S]*satisfies Record<ResourceFileKind, AgentResourceDefaultExecution>/,
  'Shared contracts must centralize agent-facing default execution by resource kind.'
);
assert.match(
  sharedContracts,
  /function getAgentResourceAccess\([\s\S]*kind: ResourceFileKind[\s\S]*\): AgentResourceAccess/,
  'Shared contracts must expose a helper for agent-facing resource access.'
);
assert.match(
  sharedContracts,
  /function getAgentResourceDefaultExecution\([\s\S]*kind: ResourceFileKind[\s\S]*\): AgentResourceDefaultExecution/,
  'Shared contracts must expose a helper for agent-facing default execution.'
);
assert.match(
  sharedContracts,
  /export const DIFF_LINE_KINDS = \['context', 'add', 'delete', 'modify'\] as const;/,
  'Shared contracts must centralize Diff line kind values.'
);
assert.match(
  sharedContracts,
  /export type DiffLineKind = \(typeof DIFF_LINE_KINDS\)\[number\];/,
  'Shared contracts must expose the Diff line kind union from its value list.'
);
assert.match(
  sharedContracts,
  /interface DiffLine[\s\S]*kind: DiffLineKind;/,
  'Diff line DTOs must use the named DiffLineKind union.'
);
assert.match(
  sharedContracts,
  /interface UserConfirmationRequest[\s\S]*confirmed\?: boolean/,
  'Shared contracts must centralize user confirmation fields.'
);
assert.match(
  sharedContracts,
  /interface PublishSkillRequest extends UserConfirmationRequest/,
  'Publish requests must use the shared user confirmation contract.'
);
assert.match(
  sharedContracts,
  /interface RollbackSkillRequest extends UserConfirmationRequest/,
  'Rollback requests must use the shared user confirmation contract.'
);
assert.match(
  sharedContracts,
  /function hasHistoricalVersionTarget/,
  'Shared contracts must centralize historical rollback target detection.'
);
assert.match(
  sharedContracts,
  /function isExistingVersionTarget/,
  'Shared contracts must centralize version target existence checks.'
);
assert.match(
  sharedContracts,
  /function isHistoricalVersionTarget/,
  'Shared contracts must centralize historical version target checks.'
);
assert.match(
  sharedContracts,
  /function normalizeSkillVersionInput\(version: string\): string/,
  'Shared contracts must centralize user-entered Skill version normalization.'
);
assert.match(
  sharedContracts,
  /function isSkillVersion\(version: string\): boolean/,
  'Shared contracts must centralize Skill version format checks.'
);
assert.match(
  sharedContracts,
  /function nextAvailablePatchVersion\([\s\S]*existingVersions: ReadonlyArray<Pick<SkillVersion, 'version'>>[\s\S]*\): string/,
  'Shared contracts must centralize duplicate-safe default patch version selection over typed Skill versions.'
);
assert.match(
  sharedContracts,
  /export const FILE_KINDS = \['skill', 'yaml', 'script', 'reference', 'asset'\] as const/,
  'Shared contracts must centralize Skill file kinds.'
);
assert.match(
  sharedContracts,
  /export const DRAFT_SOURCES = \['manual', 'assistant', 'imported'\] as const/,
  'Shared contracts must centralize draft source values.'
);
assert.match(
  sharedContracts,
  /export const SKILL_LIFECYCLE_STATUSES = \[[\s\S]*'published'[\s\S]*'draft'[\s\S]*'blocked'[\s\S]*'restricted'[\s\S]*'deprecated'[\s\S]*\] as const;/,
  'Shared contracts must centralize Skill lifecycle statuses.'
);
assert.match(
  sharedContracts,
  /export const VALIDATION_SEVERITIES = \['good', 'warn', 'bad'\] as const/,
  'Shared contracts must centralize validation severity values.'
);
assert.match(
  sharedContracts,
  /export const AGENT_ACCESS_MODES = \['readable', 'restricted', 'disabled'\] as const/,
  'Shared contracts must centralize effective agent access modes.'
);
assert.match(
  sharedContracts,
  /export const AGENT_VERSION_LABEL_BY_ACCESS[\s\S]*satisfies Record<AgentAccessMode, AgentVersionLabel>/,
  'Shared agent access-to-version label conversion must stay exhaustive over agent access modes.'
);
assert.equal(
  sharedContracts.includes('AgentPolicyMode'),
  false,
  'Shared contracts must not keep non-MVP agent policy input modes.'
);
assert.equal(
  sharedContracts.includes('AgentTokenResponse'),
  false,
  'Shared contracts must not keep non-MVP agent token DTOs.'
);
assert.match(
  sharedContracts,
  /export const SKILL_VERSION_STATUSES = \['Current', 'Rollback', 'Deprecated'\] as const/,
  'Shared contracts must centralize version lifecycle statuses.'
);
assert.match(
  sharedContracts,
  /status: SkillVersionStatus/,
  'SkillVersion must use the shared version status type.'
);
assert.equal(
  sharedContracts.includes('publisher'),
  false,
  'SkillVersion must not expose multi-user publisher metadata in the single-user MVP.'
);
assert.match(
  sharedContracts,
  /interface VersionTargetState[\s\S]*versions: ReadonlyArray<Pick<SkillVersion, 'version'>>/,
  'Shared rollback target state must depend only on version identifiers.'
);
assert.equal(
  sharedContracts.includes('type VersionTargetState = Pick<SkillDto'),
  false,
  'Shared rollback target state must not depend on full SkillDto shape.'
);

const webApp = readFileSync(join(root, 'apps/web/src/App.tsx'), 'utf8');
const skillCenterPage = readFileSync(join(root, 'apps/web/src/SkillCenterPage.tsx'), 'utf8');
const domainUi = readFileSync(join(root, 'apps/web/src/domain-ui.ts'), 'utf8');
const webUi = readFileSync(join(root, 'apps/web/src/ui.tsx'), 'utf8');
const webProductSource = [webApp, skillCenterPage, domainUi, webUi].join('\n');
const webStyles = readFileSync(join(root, 'apps/web/src/styles.css'), 'utf8');
const webViteConfig = readFileSync(join(root, 'apps/web/vite.config.ts'), 'utf8');
const monacoWorkbench = readFileSync(join(root, 'apps/web/src/MonacoWorkbench.tsx'), 'utf8');
const sharedContract = readFileSync(join(root, 'packages/shared/src/index.ts'), 'utf8');
assert.match(
  webApp,
  /<div className="brand-mark">SH<\/div>/,
  'Web sidebar brand mark must match the Skill Hub name.'
);
assert.match(
  webApp,
  /<span>单用户 Skill 文件包工作台<\/span>/,
  'Web sidebar tagline must frame the product as a single-user Skill package workspace.'
);
assert.match(
  webApp,
  /type PrimaryPage = 'skillCenter' \| 'workspace';/,
  'Web app must keep the minimal two-entry primary page union.'
);
assert.match(
  webApp,
  /type NavGroup = Readonly<\{[\s\S]*items: ReadonlyArray<Readonly<\{ page: PrimaryPage; label: string; icon: LucideIcon \}>>;/,
  'Primary navigation groups must not accept contextual standalone pages.'
);
assert.match(
  webApp,
  /onSelectSkill=\{async id => \{[\s\S]*await loadSkillAfterSavingActiveDraft\(id\);[\s\S]*setPage\('skillCenter'\);[\s\S]*\}\}[\s\S]*onOpenWorkspace=\{async id => \{[\s\S]*await loadSkillAfterSavingActiveDraft\(id\);[\s\S]*openDraftWorkspace\('editor'\);[\s\S]*\}\}/,
  'Skill Center must separate row selection from the explicit file workspace entry while preserving active draft edits.'
);
assert.match(
  webApp,
  /type SkillIndependentPage = 'skillCenter';[\s\S]*type SkillRequiredPage = Exclude<Page, SkillIndependentPage>;/,
  'Web page typing must name the Skill-independent entry separately from Skill-required workspace pages.'
);
assert.match(
  webApp,
  /!skill && isSkillRequiredPage\(page\)[\s\S]*<SkillRequiredEmpty[\s\S]*onOpenSkillCenter=\{\(\) => setPage\('skillCenter'\)\}[\s\S]*onCreate=\{\(\) => setModal\('new-skill'\)\}/,
  'Skill-bound pages must route empty state back to Skill Center or Skill package creation.'
);
assert.equal(
  webApp.includes('返回 Registry'),
  false,
  'User-facing empty state must not expose the internal Registry name.'
);
assert.equal(
  webApp.includes('先从 Registry'),
  false,
  'User-facing empty state must call the entry Skill Center.'
);
for (const routeBranch of ["page === 'skillCenter'", "page === 'workspace'"]) {
  assert.ok(
    webApp.includes(routeBranch),
    `Web app must render the minimal ${routeBranch} product view branch.`
  );
}
for (const requiredPage of ['Skill 中心', '文件工作区']) {
  assert.match(
    webApp,
    new RegExp(requiredPage),
    `Web app must expose the minimal ${requiredPage} entry.`
  );
}
for (const requiredRoute of ["page: 'skillCenter'", "page: 'workspace'"]) {
  assert.ok(
    webApp.includes(requiredRoute),
    `Web app must keep the minimal ${requiredRoute} navigation entry.`
  );
}
assert.match(
  webApp,
  /page: 'skillCenter', label: 'Skill 中心'/,
  'Sidebar must expose the simplified Skill center entry.'
);
assert.match(
  webApp,
  /page: 'workspace', label: '文件工作区'/,
  'Sidebar must expose the file workspace entry.'
);
assert.equal(
  webApp.includes("page: 'versions', label: '版本管理'"),
  false,
  'Sidebar must not expose Version Management as a first-level MVP entry.'
);
assert.equal(
  webApp.includes("page: 'agent', label: '共享中心'"),
  false,
  'Sidebar must not expose Sharing Center as a first-level MVP entry.'
);
assert.match(
  webApp,
  /type EditableSkillPackagePath/,
  'Web workspace must import the editable package path type.'
);
assert.match(
  webApp,
  /type MaybePromise<T> = T \| Promise<T>;/,
  'Web app must name async-capable local callback results instead of hiding Promise-returning handlers behind void-only types.'
);
assert.match(
  webApp,
  /const skillRequiredPageLabels = \{[\s\S]*workspace: '文件工作区'[\s\S]*\} as const satisfies Record<SkillRequiredPage, string>;/,
  'Skill-required page labels must stay exhaustive over the typed page union.'
);
assert.doesNotMatch(
  webApp,
  /type ContextualPage|page === '(detail|assistant|resources|access|deploy|agent|versions)'/,
  'Web app must not keep old standalone contextual page routes.'
);
assert.match(
  webApp,
  /function formatAgentResourceLine\(\s*resource: Pick<AgentResourceView, 'path' \| 'access' \| 'defaultExecution'>/,
  'Web resource displays must use the shared AgentResourceView DTO.'
);
assert.match(
  webApp,
  /const \[selectedFile, setSelectedFile\] = useState<EditableSkillPackagePath>\(CORE_FILE\)/,
  'Web selected file state must stay inside editable package paths.'
);
assert.match(
  skillCenterPage,
  /onSelectSkill: \(id: string\) => Promise<void>;[\s\S]*onOpenWorkspace: \(id: string\) => Promise<void>;/,
  'Skill Center props must separate local selection from the explicit Workspace transition.'
);
assert.match(
  skillCenterPage,
  /const selected = skills\.find\(item => item\.id === selectedId\) \?\? skills\[0\];[\s\S]*const selectedListId = selected\?\.id;[\s\S]*className=\{`clickable \$\{item\.id === selectedListId \? 'selected' : ''\}`\}/,
  'Skill Center row highlight must follow the actually displayed selected summary, including filtered or initially loading states.'
);
assert.match(
  webApp,
  /onSelectFile: \(path: EditableSkillPackagePath\) => MaybePromise<void>;/,
  'Workspace file selection callbacks must stay inside editable package paths while allowing draft-save async work.'
);
assert.match(
  webApp,
  /onSave: \(\) => MaybePromise<void>;/,
  'Workspace save callback typing must make async draft persistence explicit.'
);
assert.match(
  webApp,
  /function sourceForLine\(\s*file: SkillFileState \| undefined,\s*mode: CompareMode,\s*changed: boolean/s,
  'Workspace diff source resolver must derive draft sources from typed Skill file state.'
);
assert.match(
  webApp,
  /function sourceForDraftChange[\s\S]*if \(!changed\) return '';[\s\S]*return file\?\.draftSource \?\? 'manual';/,
  'Workspace must centralize draft-source fallback logic in a typed helper.'
);
assert.match(
  webApp,
  /function sourceForFileContext\(file: SkillFileState\): DraftSource \| 'published' \{[\s\S]*return sourceForDraftChange\(file, file\.draft !== file\.published\) \|\| 'published';/,
  'Workspace file context must reuse the draft-source helper while showing published for clean files.'
);
assert.match(
  webApp,
  /return file\?\.draftSource \?\? 'manual';/,
  'Workspace draft Diff source labels must use the backend-provided draftSource DTO instead of line heuristics.'
);
assert.match(
  webApp,
  /function fileIcon\(path: EditableSkillPackagePath\)/,
  'Workspace file icon helper must stay typed to editable Skill package paths instead of arbitrary strings.'
);
assert.equal(
  webApp.includes('[2, 7, 11, 12, 13]'),
  false,
  'Workspace draft Diff source labels must not depend on hard-coded SKILL.md demo line numbers.'
);
assert.match(
  webApp,
  /function Preview\(\{[\s\S]*filePath: EditableSkillPackagePath;[\s\S]*file\?: SkillFileState/,
  'Workspace preview helpers must stay inside editable package paths.'
);
assert.match(
  webApp,
  /function getFileIssueCount\([\s\S]*skill: Pick<SkillDto, 'validationIssues' \| 'gateIssues'>,[\s\S]*path: EditableSkillPackagePath/,
  'Workspace file issue helpers must stay inside editable package paths.'
);
assert.match(
  monacoWorkbench,
  /monaco\.editor\.createDiffEditor/,
  'Diff view must use Monaco DiffEditor.'
);
assert.equal(
  (monacoWorkbench.match(/className="monaco-diff-note"/g) ?? []).length,
  1,
  'Diff view must render the review note once.'
);
assert.match(
  monacoWorkbench,
  /monaco-editor\/esm\/vs\/editor\/edcore\.main/,
  'Monaco must load the editor core entry instead of pulling full language services into the lazy editor chunk.'
);
assert.doesNotMatch(
  monacoWorkbench,
  /monaco-editor\/esm\/vs\/language\/(?:typescript|css|html|json)/,
  'Monaco workbench must not import heavyweight language workers for the Skill package editor.'
);
assert.match(
  webViteConfig,
  /monaco-editor\/esm\/vs\/basic-languages[\s\S]*monaco-languages[\s\S]*monaco-editor\/esm\/vs\/editor[\s\S]*monaco-editor/,
  'Vite must split Monaco language tokenizers from editor core and keep the audited warning threshold explicit.'
);
assert.match(
  webViteConfig,
  /chunkSizeWarningLimit: 3000/,
  'Vite must keep the audited Monaco editor chunk warning threshold explicit.'
);
assert.match(
  webViteConfig,
  /optimizeDeps:\s*\{[\s\S]*exclude: \['monaco-editor'\]/,
  'Vite dev server must not pre-optimize Monaco subpaths used by the lazy workbench.'
);
assert.match(
  webApp,
  /const diffReviewStatus: ToneStatusItem =[\s\S]*history compare only[\s\S]*evidence recorded[\s\S]*required before publish[\s\S]*clean package/,
  'Workspace Diff view must distinguish history comparison, reviewed draft evidence, required draft review, and clean package states.'
);
assert.match(
  webApp,
  /const diffNote =[\s\S]*当前展示两个不可变版本快照之间的差异[\s\S]*当前草稿差异包含人工编辑和助手建议[\s\S]*当前没有草稿差异/,
  'Workspace Diff note must explain history compare, draft compare, and clean package states.'
);
assert.match(
  webApp,
  /reviewState=\{reviewStatus\.state\}/,
  'Diff review state must pass the shared tone state into Monaco Diff.'
);
assert.match(
  monacoWorkbench,
  /className=\{`monaco-diff-state \$\{reviewState\}`\}/,
  'Monaco Diff review state must use the shared tone state.'
);
assert.match(
  webApp,
  /function getAssistantDraftFiles\(skill: SkillDto\): EditableSkillPackagePath\[\]/,
  'Assistant draft impact files must preserve editable package path types.'
);
assert.match(
  webApp,
  /return skill\.changedFiles[\s\S]*draftSource === 'assistant'/,
  'Assistant draft impact files must derive from the typed changedFiles DTO contract.'
);
assert.match(
  webApp,
  /onAssistantFocus: \(\) => void;/,
  'Workspace assistant focus actions must stay explicit in the typed Workspace props.'
);
assert.match(
  webApp,
  /sendAssistantMessage\('发布说明', \{ focus: true, stayInAssistantFocus: true \}\)/,
  'Assistant focus must remain an embedded Workspace action that requests a non-publishing release-note suggestion.'
);
assert.match(
  webApp,
  /生成发布说明/,
  'Workspace assistant context must expose a visible assistant focus action.'
);
assert.match(
  webApp,
  /file tree|文件树|FolderTree/s,
  'Workspace UI must keep a file-tree oriented entry point.'
);
assert.match(
  webApp,
  /const stageTabs[\s\S]*\['editor', '编辑'[\s\S]*\['preview', '预览'[\s\S]*\['diff', 'Diff'[\s\S]*\['agentview', 'Agent View'/,
  'Workspace center pane must keep editor, preview, Diff, and Agent View tabs.'
);
assert.match(
  webApp,
  /function getStageStatus[\s\S]*selectedFile: EditableSkillPackagePath[\s\S]*selectedFileIssueCount: number[\s\S]*Record<Stage, ToneStatusItem>[\s\S]*editor:[\s\S]*preview:[\s\S]*diff: diffState,[\s\S]*agentview:/,
  'Workspace center tabs must expose draft, issue, Diff review, and agent read state badges.'
);
assert.match(
  webApp,
  /const stageStatus = getStageStatus\(skill, selectedFile, selectedFileIssueCount\);[\s\S]*className=\{`tab-badge \$\{status\.state\}`\}/,
  'Workspace stage tabs must render the typed status badges next to editor, preview, Diff, and Agent View entries.'
);
assert.match(
  webApp,
  /const inspectTabs[\s\S]*\['validation', '校验'[\s\S]*\['versions', '版本'[\s\S]*\['assistant', '助手'/,
  'Workspace right pane must keep validation, version, and assistant context tabs.'
);
assert.match(
  webStyles,
  /\.workspace-shell\s*\{[\s\S]*grid-template-columns: 250px minmax\(0, 1fr\) 330px;/,
  'Desktop Workspace must keep the file tree, main work pane, and right context pane.'
);
assert.match(
  webStyles,
  /\.right-pane\s*\{[\s\S]*grid-template-rows: auto minmax\(0, 1fr\) 250px;/,
  'Workspace right pane must keep inspector and assistant context regions.'
);
assert.match(
  webStyles,
  /\.work-pane\s*\{[\s\S]*grid-template-rows: auto auto auto auto minmax\(0, 1fr\);/,
  'Workspace main pane must reserve stable rows for header, workflow, tabs, file context, and editor.'
);
assert.match(
  webStyles,
  /\.tab-badge[\s\S]*\.tab-badge\.ok[\s\S]*\.tab-badge\.warn[\s\S]*\.tab-badge\.bad[\s\S]*\.tab-badge\.info/,
  'Workspace stage tab badges must have stable tone styles.'
);
assert.match(
  webStyles,
  /@media \(max-width: 1180px\)[\s\S]*\.workspace-shell\s*\{[\s\S]*grid-template-columns: 220px minmax\(0, 1fr\);[\s\S]*\.right-pane\s*\{[\s\S]*display: none;/,
  'Medium-width Workspace must preserve file tree plus work pane while collapsing the right inspector.'
);
assert.match(
  webStyles,
  /@media \(max-width: 900px\)[\s\S]*\.workspace-shell\s*\{[\s\S]*height: auto;[\s\S]*min-height: 0;[\s\S]*grid-template-columns: 1fr;[\s\S]*\.workflow-bar\s*\{[\s\S]*grid-template-columns: repeat\(2, minmax\(0, 1fr\)\);[\s\S]*\.file-pane\s*\{[\s\S]*max-height: 260px;/,
  'Narrow Workspace must degrade to a scrollable single-column workbench without losing workflow or file-tree access.'
);
for (const obsoleteWorkbenchCss of [
  '.metrics',
  '.metric',
  '.two-col',
  '.summary-grid',
  '.summary-item',
  '.focus-layout',
  '.focus-chat',
  '.focus-head',
  '.proposal',
  '.resource-grid',
  '.resource-preview',
  '.resource-empty',
  '.deploy-note',
  '.policy-options',
  '.policy-option',
  '.capability-list',
  '.capability-item',
  '.capability-block',
  '.agent-capability-preview',
  '.token-box',
]) {
  assert.equal(
    webStyles.includes(obsoleteWorkbenchCss),
    false,
    `Web stylesheet must not keep obsolete dashboard or standalone-page CSS selector ${obsoleteWorkbenchCss}.`
  );
}
assert.equal(
  webApp.includes('title="共享中心"'),
  false,
  'Web app must not expose agent sharing as a standalone primary product entry.'
);
assert.match(
  skillCenterPage,
  /<th>草稿<\/th>/,
  'Skill Center table must keep row-level draft status visible.'
);
assert.match(
  skillCenterPage,
  /agentAccessClass/,
  'Skill Center table must keep visual agent access state badges.'
);
assert.match(
  webApp,
  /published read-only/,
  'Workspace UI must label published Agent visibility as read-only.'
);
assert.match(
  webApp,
  /agent reads published only/,
  'Workspace header must keep the agent published-only read boundary visible.'
);
assert.match(
  webApp,
  /draft hidden from agent/,
  'Workspace header must keep non-readable agent states separated from draft visibility.'
);
assert.match(
  webApp,
  /tree-source/,
  'Workspace file tree must expose changed-file draft source badges.'
);
assert.match(
  webApp,
  /const draftSource = sourceForDraftChange\(file, changed\);/,
  'Workspace file tree source badges must reuse the typed draft-source helper.'
);
assert.match(
  webApp,
  /file-issue-badge/,
  'Workspace file tree must expose file-level validation and gate issue badges.'
);
assert.match(
  webApp,
  /const changedFileSet = new Set\(skill\.changedFiles\);[\s\S]*changedFileSet\.has\(path\)/,
  'Workspace file tree draft state must derive from the typed changedFiles DTO contract.'
);
assert.match(
  webApp,
  /getFileIssueCount\(skill, path\)/,
  'Workspace file tree must derive issue badges from validation and gate issues.'
);
assert.match(
  webApp,
  /hasDraftChanges,[\s\S]*hasHistoricalVersionTarget/,
  'Web app must import the shared DTO draft-change helper.'
);
assert.match(
  domainUi,
  /type ToneStatusItem = \{ label: string; value: string; state: UiTone \};/,
  'Web app must name the reusable tone status item shape.'
);
assert.match(
  domainUi,
  /type SummaryAgentAccess = SkillSummary\['agentAccess'\];/,
  'Web app must keep agent-access UI helpers bound to the shared SkillSummary contract.'
);
assert.equal(
  webApp.includes('CapabilityPolicyDecision'),
  false,
  'Standalone sharing capability policy UI must not remain in the minimal single-user workspace.'
);
assert.match(
  domainUi,
  /const resourceDraftStateTone = \{[\s\S]*\} as const satisfies Record<ResourceDraftState, UiTone>;/,
  'Resource draft-state tones must stay exhaustive over the shared ResourceDraftState union.'
);
assert.match(
  webApp,
  /function formatAgentResourceLine\(\s*resource: Pick<AgentResourceView, 'path' \| 'access' \| 'defaultExecution'>/,
  'Web app must centralize agent resource display lines around the shared AgentResourceView DTO.'
);
assert.match(
  webApp,
  /const draftSource: DraftSource \| undefined =[\s\S]*content === existing\.published \? undefined : 'manual';[\s\S]*draftSource,/,
  'Workspace local draft state must clear draft source when content matches the published file.'
);
assert.match(
  webApp,
  /const navGroups[\s\S]*label: 'Core'[\s\S]*page: 'skillCenter', label: 'Skill 中心'[\s\S]*page: 'workspace', label: '文件工作区'/,
  'Primary navigation must stay focused on Skill center and the file workspace.'
);
assert.match(
  webApp,
  /const stageTabs: ReadonlyArray<TabConfig<Stage>> = \[[\s\S]*\['editor', '编辑', FileText\][\s\S]*\['preview', '预览', Eye\][\s\S]*\['diff', 'Diff', GitCompare\][\s\S]*\['agentview', 'Agent View', Bot\][\s\S]*\];/,
  'Workspace center pane must keep editor, preview, Diff, and Agent View tabs.'
);
assert.match(
  webApp,
  /const inspectTabs: ReadonlyArray<TabConfig<Inspect>> = \[[\s\S]*\['validation', '校验', CheckCircle2\][\s\S]*\['versions', '版本', History\][\s\S]*\['assistant', '助手', Bot\][\s\S]*\];/,
  'Workspace right pane must keep validation, version, and assistant context tabs.'
);
assert.match(
  webApp,
  /draft Agent View preview.*not visible to agent until publish/s,
  'Workspace UI must keep draft Agent View visibility boundaries.'
);
assert.equal(
  webApp.includes('buildAgentView('),
  false,
  'Web app must use Agent View DTOs instead of rebuilding Agent View locally.'
);
assert.match(
  webApp,
  /else if \(next === 'agentview'\) \{[\s\S]*const saved = await saveCurrentFile\(\);[\s\S]*if \(!saved\) return;[\s\S]*resetDraftCompare\(\);[\s\S]*\}/,
  'Stage-tab Agent View navigation must persist the active draft first so the draft Agent View DTO is current.'
);
assert.match(
  webApp,
  /const openDraftAgentView = async \(\) => \{[\s\S]*const saved = await saveCurrentFile\(\);[\s\S]*if \(!saved\) return;[\s\S]*showDraftAgentView\(\);[\s\S]*\}/,
  'Toolbar Agent View navigation must save the active draft before opening the backend-derived draft Agent View.'
);
assert.match(
  webApp,
  /agentView: AgentView;/,
  'Workspace Agent View preview prop must require the typed draft Agent View DTO.'
);
assert.match(
  webApp,
  /agentView=\{skill\.agentViewDraft\}/,
  'Workspace Agent View preview must use the typed draft Agent View DTO.'
);
assert.match(
  webApp,
  /publishedView=\{skill\.agentViewPublished\}/,
  'Workspace Agent View must include the published read-only baseline alongside draft preview.'
);
assert.match(
  webApp,
  /publishedView: AgentView;/,
  'Workspace Agent View published baseline prop must stay required.'
);
assert.match(
  webApp,
  /agent-boundary-grid/,
  'Workspace Agent View must visually separate draft preview from the published read-only baseline.'
);
assert.match(
  webApp,
  /view\.resources\.map[\s\S]*formatAgentResourceLine\(resource\)/,
  'Workspace Agent View must expose resource default execution from the shared DTO.'
);
assert.match(
  webApp,
  /title=\{resourceLine\}/,
  'Workspace Agent View resource lines must expose full long paths through a title.'
);
assert.match(
  webApp,
  /No resources in this Agent View/,
  'Workspace Agent View must show an explicit empty resource state.'
);
assert.match(
  webApp,
  /FileContextBar/,
  'Workspace UI must show selected-file draft and agent visibility context.'
);
assert.match(
  webApp,
  /source: \{source\}/,
  "Workspace file context must expose the selected file's draft source."
);
assert.match(
  webApp,
  /const source = sourceForFileContext\(file\);/,
  'Workspace file context must show draft source only for changed files and published source for clean files.'
);
assert.match(
  domainUi,
  /function isAgentReadable\(access: SummaryAgentAccess\): boolean \{[\s\S]*return isAgentReadableAccess\(access\);[\s\S]*\}/,
  'Workspace must route readable Agent access checks through the shared domain predicate.'
);
assert.match(
  domainUi,
  /function isAgentRestricted\(access: SummaryAgentAccess\): boolean \{[\s\S]*return isAgentRestrictedAccess\(access\);[\s\S]*\}/,
  'Workspace must route restricted Agent access checks through the shared domain predicate.'
);
assert.match(
  webApp,
  /changed[\s\S]*\? 'draft hidden from agent'[\s\S]*: isAgentReadable\(agentAccess\)[\s\S]*\? 'published readable'/,
  'Workspace file context must state that changed drafts stay hidden from agents while clean files use published readability.'
);
assert.match(
  webApp,
  /fileIssueCount/,
  'Workspace file context must expose selected-file validation issue counts.'
);
assert.match(
  webApp,
  /function ValidationSummary/,
  'Workspace validation inspector must keep validation pass/fail summary.'
);
assert.match(
  webApp,
  /<ValidationSummary skill=\{skill\} \/>/,
  'Workspace validation inspector must render validation summary.'
);
assert.match(
  webApp,
  /<WorkspaceGuidance skill=\{skill\} \/>/,
  'Workspace validation inspector must render next-action and Agent visibility guidance.'
);
assert.match(
  webApp,
  /type PublishGateBlocker = 'ready' \| 'draft' \| 'diff' \| 'validation' \| 'blocking' \| 'unknown'/,
  'Workspace publish gate blocker states must stay typed instead of using loose strings.'
);
assert.match(
  webApp,
  /type DraftReviewState = 'reviewed' \| 'required' \| 'clean'/,
  'Draft Diff review states must stay typed instead of repeating loose string branches.'
);
assert.match(
  webApp,
  /function getDraftReviewState\([\s\S]*diffViewed: boolean \| undefined,[\s\S]*hasDraftChangeFiles: boolean[\s\S]*\): DraftReviewState/,
  'Draft Diff review state must be centralized before it is rendered in multiple workspace surfaces.'
);
assert.match(
  webApp,
  /function getWorkspaceNextActionIssue\(skill: SkillDto\): ValidationIssue[\s\S]*switch \(getPublishGateBlocker\(skill\)\)[\s\S]*case 'draft'[\s\S]*case 'diff'[\s\S]*case 'validation'[\s\S]*case 'blocking'[\s\S]*case 'ready'[\s\S]*case 'unknown'/,
  'Workspace next-action guidance must use the shared publish gate blocker helper.'
);
assert.match(
  webApp,
  /function getWorkspaceAgentVisibilityIssue\(skill: SkillDto\): ValidationIssue[\s\S]*Agent 可见性：仅发布版[\s\S]*published Agent View[\s\S]*草稿预览发布前只对用户可见/,
  'Workspace Agent visibility guidance must state that agents read only the published Agent View while drafts remain hidden.'
);
assert.match(
  webApp,
  /function WorkspaceStatusBar[\s\S]*const diffStatus = getDraftDiffStatus\(skill\.diffViewed, hasDraftChangeFiles\)[\s\S]*label: 'Draft'[\s\S]*diffStatus[\s\S]*label: 'Validation'[\s\S]*getPublishGateStatus\(skill\)[\s\S]*label: 'Agent'/,
  'Workspace status bar must expose draft, Diff, validation, publish gate, and Agent visibility states.'
);
assert.match(
  webApp,
  /function getDraftDiffStatus\([\s\S]*diffViewed: boolean \| undefined,[\s\S]*hasDraftChangeFiles: boolean[\s\S]*\): ToneStatusItem[\s\S]*const reviewState = getDraftReviewState\(diffViewed, hasDraftChangeFiles\)[\s\S]*state: reviewState === 'reviewed' \? 'ok' : reviewState === 'required' \? 'bad' : 'warn'/,
  'Workspace Diff surfaces must not show Diff as required when there is no draft change.'
);
assert.match(
  webApp,
  /function getDraftDiffGateStatus\([\s\S]*diffViewed: boolean \| undefined,[\s\S]*hasDraftChangeFiles: boolean[\s\S]*\): ToneStatusItem[\s\S]*const reviewState = getDraftReviewState\(diffViewed, hasDraftChangeFiles\)[\s\S]*value: draftDiffGateStatusValue\[reviewState\][\s\S]*state: reviewState === 'reviewed' \? 'ok' : reviewState === 'required' \? 'bad' : 'warn'/,
  'Workspace gate checklist must reuse the same Diff review state and keep clean packages out of the bad Diff state.'
);
assert.match(
  webApp,
  /const publishGateStatusValue = \{[\s\S]*ready: 'ready for confirmation'[\s\S]*draft: 'waiting for draft'[\s\S]*diff: 'needs diff review'[\s\S]*validation: 'needs validation'[\s\S]*blocking: 'fix blockers'/,
  'Workspace publish gate status must expose the current blocking reason.'
);
assert.match(
  webApp,
  /function getPublishGateStatus\(skill: SkillDto\): ToneStatusItem[\s\S]*const blocker = getPublishGateBlocker\(skill\)[\s\S]*value: publishGateStatusValue\[blocker\]/,
  'Workspace publish gate status must derive from the shared blocker helper.'
);
assert.match(
  webApp,
  /function getInspectorStatus\(skill: SkillDto\): Record<Inspect, ToneStatusItem>/,
  'Workspace right inspector tabs must derive typed status badges from the current Skill DTO.'
);
assert.match(
  webApp,
  /inspectorStatus\[value\]\.state[\s\S]*inspectorStatus\[value\]\.value/,
  'Workspace right inspector tabs must show validation, version, and assistant status without switching tabs.'
);
assert.match(
  webStyles,
  /\.inspect-tab-badge/,
  'Workspace right inspector tab status badges must have stable styling.'
);
assert.match(
  webApp,
  /function WorkspaceStatusBar[\s\S]*const items: ToneStatusItem\[\] = \[/,
  'Workspace status bar must use the shared tone status item type.'
);
assert.match(
  webStyles,
  /\.top-actions,[\s\S]*\.row-actions\s*\{[\s\S]*flex-wrap: wrap;/,
  'Generic top actions must wrap commands instead of overflowing on narrow workbench widths.'
);
assert.match(
  webStyles,
  /\.work-head \.top-actions\s*\{[\s\S]*grid-template-columns: repeat\(auto-fit, minmax\(118px, 1fr\)\);/,
  'Workspace header actions must use a stable responsive grid instead of mixing duplicated status pills with commands.'
);
assert.equal(
  webApp.includes('headerStatusPills'),
  false,
  'Workspace header must not duplicate workflow status pills.'
);
assert.equal(
  webStyles.includes('.gate-pill'),
  false,
  'Workspace CSS must not keep unused duplicated header status pill styles.'
);
assert.match(
  webApp,
  /label: 'Validation'[\s\S]*value: skill\.validationRun \? \(hasBlocking \? 'blocking issues' : 'passed'\) : 'not run'[\s\S]*state: skill\.validationRun \? \(hasBlocking \? 'bad' : 'ok'\) : 'warn'/,
  'Workspace status bar must show not-run validation as pending while keeping publish gate blocking separate.'
);
assert.match(
  webApp,
  /label: '校验'[\s\S]*value: skill\.validationRun \? \(hasBlocking \? '失败' : '通过'\) : '未运行'[\s\S]*state: skill\.validationRun \? \(hasBlocking \? 'bad' : 'ok'\) : 'warn'/,
  'Workspace gate checklist must show not-run validation as pending instead of failed.'
);
assert.match(
  webApp,
  /const title = skill\.validationRun \? \(hasBlocking \? '校验失败' : '校验通过'\) : '校验未运行';/,
  'Workspace validation summary must explicitly cover failed, passed, and not-run states.'
);
assert.match(
  webApp,
  /className="btn primary"[\s\S]*disabled=\{!skill\.canPublish\}[\s\S]*发布前必须查看 Diff、运行校验并修复阻断问题[\s\S]*<Rocket size=\{16\} \/> 发布/,
  'Workspace publish action must be disabled by the publish gate and explain the gate requirements.'
);
assert.match(
  webApp,
  /function WorkspacePage[\s\S]*className="top-actions"[\s\S]*disabled=\{skill\.changedFiles\.length === 0\}[\s\S]*查看 draft vs published Diff[\s\S]*<GitCompare size=\{16\} \/> 审查 Diff[\s\S]*<CheckCircle2 size=\{16\} \/> 运行校验/,
  'Workspace top actions must expose a direct Diff review entry before validation and publishing.'
);
assert.match(
  webApp,
  /<WorkspacePage[\s\S]*onOpenAgentView=\{openDraftAgentView\}/,
  'Workspace must wire a direct Agent View transition from the core workbench.'
);
assert.match(
  webApp,
  /function WorkspacePage[\s\S]*onOpenAgentView[\s\S]*切换到 Agent View，检查发布后 agent 可读取的内容[\s\S]*<Bot size=\{16\} \/> Agent View/,
  'Workspace header must expose Agent View for published read-only boundary review.'
);
assert.match(
  webApp,
  /<GateChecklist skill=\{skill\} \/>/,
  'Workspace must render the shared publish gate checklist.'
);
assert.match(
  webApp,
  /function GateChecklist[\s\S]*const items: ToneStatusItem\[\] = \[/,
  'Workspace gate checklist must use the shared tone status item type.'
);
assert.match(
  webApp,
  /function GateChecklist[\s\S]*const hasDraftChangeFiles = hasDraftChanges\(skill\);[\s\S]*const diffStatus = getDraftDiffGateStatus\(skill\.diffViewed, hasDraftChangeFiles\);[\s\S]*label: '草稿'[\s\S]*diffStatus[\s\S]*label: '校验'/,
  'Workspace gate checklist must show Diff clean when there is no draft change instead of a false failed review.'
);
assert.match(
  webApp,
  /label: 'Agent'[\s\S]*published read-only[\s\S]*formatAgentAccess/,
  'Workspace gate checklist must explicitly mark readable agent access as published read-only.'
);
for (const gateCheckTone of ['ok', 'warn', 'bad', 'info']) {
  assert.match(
    webStyles,
    new RegExp(`\\.gate-check\\.${gateCheckTone}\\s*\\{[\\s\\S]*border-color:`),
    `Workspace gate checklist must style the ${gateCheckTone} tone state.`
  );
}
assert.match(
  webApp,
  /WorkspaceVersionInspector/,
  'Workspace UI must keep right-pane version context.'
);
assert.match(
  webApp,
  /比较回滚目标/,
  'Workspace version context must keep version comparison in the workspace.'
);
assert.match(
  webApp,
  /hasHistoricalVersionTarget/,
  'Web UI must guard version compare and rollback against current-version targets.'
);
assert.match(
  webApp,
  /isExistingVersionTarget/,
  'Web UI must guard version compare and rollback against nonexistent version targets.'
);
assert.match(
  webApp,
  /当前发布版本不能作为回滚目标/,
  'Web UI must explain why current-version rollback targets are disabled.'
);
assert.match(
  webApp,
  /目标版本不在历史版本列表中/,
  'Web UI must explain why stale rollback targets are disabled.'
);
assert.match(
  webApp,
  /const resetDraftCompare = (?:useCallback\()?(\(\) => \{\s*setCompareMode\('draft'\);\s*setDraftDiff\(null\);\s*setVersionDiff\(null\);\s*\})(?:, \[\]\))?;/,
  'Workspace entry points must share draft compare reset logic and clear cached Diff payloads.'
);
assert.match(
  webApp,
  /else \{\s*resetDraftCompare\(\);\s*\}/,
  'Workspace must use the shared draft compare reset when leaving Diff mode.'
);
assert.match(
  webApp,
  /if \(!hasDraftChanges\(saved\)\) \{[\s\S]*当前没有草稿变更可审查/,
  'Workspace Diff transition must not write reviewed evidence when the saved draft is clean.'
);
assert.match(
  webApp,
  /function resolveDraftDiffReviewFile[\s\S]*skill: Pick<SkillDto, 'changedFiles'>[\s\S]*preferredFile: EditableSkillPackagePath[\s\S]*skill\.changedFiles\.includes\(preferredFile\) \? preferredFile : skill\.changedFiles\[0\]/,
  'Workspace must centralize draft Diff review target selection instead of inlining changed-file fallback logic.'
);
assert.match(
  webApp,
  /const body: MarkDiffReviewedRequest = \{ filePath: diff\.filePath \};[\s\S]*json: body/,
  'Workspace must submit the actually compared draft Diff file through the shared diff-reviewed request type.'
);
assert.match(
  webApp,
  /const diffFile = resolveDraftDiffReviewFile\(next, selectedFile\);[\s\S]*if \(!diffFile\) \{[\s\S]*当前没有待审查差异/,
  'Assistant draft changes must reuse the same draft Diff review target resolver and handle clean results.'
);
assert.match(
  webApp,
  /const openDraftWorkspace = \(nextStage: Stage = 'editor'\) => \{\s*resetDraftCompare\(\);\s*setStage\(nextStage\);\s*setPage\('workspace'\);\s*\}/,
  'Workspace entry points must open a draft-scoped workspace view.'
);
assert.match(
  webApp,
  /const openDraftDiffReview = \(\) => \{\s*setPage\('workspace'\);\s*void switchStage\('diff'\);\s*\}/,
  'Diff review entry points must share the gate-updating workspace transition.'
);
assert.match(
  webApp,
  /const loadSkill = useCallback\([\s\S]*async \(id: string\) => \{[\s\S]*resetDraftCompare\(\);[\s\S]*setSelectedFile\(next\.files\[CORE_FILE\] \? CORE_FILE : \(next\.fileOrder\[0\] \?\? CORE_FILE\)\);[\s\S]*return next;[\s\S]*\}/,
  'Loading another Skill must not retain stale version compare state.'
);
assert.match(
  webApp,
  /const loadSkillAfterSavingActiveDraft = async \(id: string\) => \{[\s\S]*await saveCurrentFile\(\);[\s\S]*return loadSkill\(id\);[\s\S]*\};/,
  'Skill Center transitions must persist the active Workspace draft before loading another Skill.'
);
assert.match(
  webApp,
  /const switchPage = \(next: Page\) => \{\s*if \(next === 'workspace'\) \{\s*openDraftWorkspace\('editor'\);\s*return;\s*\}/,
  'Global Workspace navigation must clear stale compare context without a false async boundary.'
);
assert.match(
  webApp,
  /onOpenWorkspace=\{async id => \{[\s\S]*await loadSkillAfterSavingActiveDraft\(id\);[\s\S]*openDraftWorkspace\('editor'\);[\s\S]*\}\}/,
  'Skill Center workspace entry must save active draft and clear stale compare context.'
);
assert.match(
  webApp,
  /openDraftWorkspace\('editor'\)/,
  'Workspace transitions must clear stale compare context.'
);
assert.match(
  webApp,
  /setSelectedFile\(current => \(next\.files\[current\] \? current : \(next\.fileOrder\[0\] \?\? CORE_FILE\)\)\)/,
  'Skill sync must clear stale file selection when a package changes.'
);
assert.match(
  webApp,
  /const openPublish = async \(\) => \{[\s\S]*resetDraftCompare\(\);[\s\S]*setModal\('publish'\);[\s\S]*\}/,
  'Publish confirmation must clear stale history compare context before using draft gates.'
);
assert.match(
  webApp,
  /setPublishVersion\(nextAvailablePatchVersion\(saved\.publishedVersion, saved\.versions\)\);/,
  'Publish confirmation default version must use typed Skill versions and skip existing historical versions after rollback.'
);
assert.match(
  webApp,
  /WorkspaceAssistantInspector/,
  'Workspace UI must keep right-pane assistant context.'
);
assert.match(
  webApp,
  /助手影响文件/,
  'Workspace assistant context must show assistant draft impact files.'
);
assert.match(
  webApp,
  /助手影响文件路径/,
  'Workspace assistant context must expose assistant draft file paths.'
);
assert.match(
  webApp,
  /const assistantReviewPathValue = \{[\s\S]*reviewed: 'Diff reviewed'[\s\S]*required: 'Diff required'[\s\S]*clean: 'clean package'/,
  'Workspace assistant context must centralize review path labels.'
);
assert.match(
  webApp,
  /const reviewPath = getAssistantReviewPath\(skill\.diffViewed, hasDraftChanges\(skill\)\);/,
  'Workspace assistant context must not show Diff as required when the package has no draft changes.'
);
assert.match(
  webApp,
  /<WorkspacePage[\s\S]*onOpenDiff=\{openDraftDiffReview\}[\s\S]*WorkspaceAssistantInspector[\s\S]*onOpenDiff=\{onOpenDiff\}/,
  'Workspace assistant context must expose a direct Diff review entry that uses the gate-updating stage transition.'
);
assert.match(
  webApp,
  /onOpenDiff=\{openDraftDiffReview\}/,
  'Direct Diff entries must use the workspace Diff transition so the diff-reviewed gate updates.'
);
assert.match(
  webApp,
  /ModalShell[\s\S]*title="发布 Skill 版本"[\s\S]*<GateChecklist skill=\{skill\} \/>/,
  'Publish confirmation must expose the same publish gate checklist as the workspace.'
);
assert.match(
  webApp,
  /const normalizedPublishVersion = useMemo\([\s\S]*\(\) => normalizeSkillVersionInput\(publishVersion\)[\s\S]*\[publishVersion\][\s\S]*\);[\s\S]*const publishVersionValid = isSkillVersion\(normalizedPublishVersion\)/,
  'Publish confirmation must use the shared version helpers for local version gate state.'
);
assert.match(
  webApp,
  /const body: PublishSkillRequest = \{[\s\S]*version: normalizedPublishVersion,[\s\S]*note: publishNote,[\s\S]*confirmed: true,[\s\S]*\}/,
  'Publish confirmation must send the normalized version to the API.'
);
assert.match(
  webApp,
  /disabled=\{!skill\.canPublish \|\| !publishVersionValid\}/,
  'Publish confirmation must be blocked by both the publish gate and shared version-format gate.'
);
assert.equal(
  webApp.includes('onOpenSkill(selected.id, "detail")'),
  false,
  'Skill center selected panel must not expose a standalone Detail entry.'
);
assert.match(
  skillCenterPage,
  /export type SkillCenterPageProps[\s\S]*onImport: \(\) => void;[\s\S]*function SkillCenterPage[\s\S]*<FilePlus2 size=\{16\} \/> 导入文件包/,
  'Skill Center must expose an import package entry that starts the draft initialization flow.'
);
assert.match(
  skillCenterPage,
  /export type SkillCenterPageProps[\s\S]*onCreate: \(\) => void;[\s\S]*onImport: \(\) => void;[\s\S]*function SkillCenterPage[\s\S]*<Plus size=\{16\} \/> 新建 Skill[\s\S]*<FilePlus2 size=\{16\} \/> 导入文件包/,
  'Skill Center must expose both create and import entries in its page actions.'
);
assert.match(
  skillCenterPage,
  /const selectedStatusItems: ToneStatusItem\[\][\s\S]*Draft[\s\S]*Diff[\s\S]*Validation[\s\S]*Gate[\s\S]*Agent[\s\S]*当前 Skill[\s\S]*skill-center-status-strip/,
  'Skill center selected panel must carry the Detail capability as a compact status and gate summary.'
);
assert.match(
  skillCenterPage,
  /getDraftDiffStatus\(selectedSkillDetail\?\.diffViewed, selected\.changedFiles > 0\)/,
  'Skill center Diff summary must treat a clean package as informational, not as completed review evidence.'
);
assert.match(
  skillCenterPage,
  /label: 'Gate'[\s\S]*value: selectedSkillDetail[\s\S]*canPublish[\s\S]*'ready'[\s\S*'blocked'][\s\S]*'load detail'[\s\S]*state: selectedSkillDetail[\s\S]*canPublish[\s\S]*'ok'[\s\S]*'bad'[\s\S]*'warn'/,
  'Skill center gate summary must show pending detail loading instead of a false blocked state.'
);
assert.match(
  skillCenterPage,
  /function SkillCenterPage[\s\S]*onOpenWorkspace\(selected\.id\)[\s\S]*<FolderTree size=\{16\} \/> 打开工作区/,
  'Skill Center selected panel must expose a direct Workspace entry.'
);
assert.match(
  skillCenterPage,
  /onOpenAssistant\(selected\.id\)[\s\S]*<Wrench size=\{16\} \/> 助手上下文/,
  'Skill center assistant entry must open the Workspace assistant context instead of a standalone Assistant Focus page.'
);
assert.match(
  skillCenterPage,
  /onOpenDiff\(selected\.id\)[\s\S]*<GitCompare size=\{16\} \/> 审查 Diff/,
  'Skill center selected panel must expose a direct Workspace Diff review entry.'
);
assert.match(
  skillCenterPage,
  /onOpenVersions\(selected\.id\)[\s\S]*<History size=\{16\} \/> 版本上下文/,
  'Skill center selected panel must expose a direct Workspace version context entry.'
);
assert.match(
  skillCenterPage,
  /onOpenAgentView\(selected\.id\)[\s\S]*<Bot size=\{16\} \/> Agent View/,
  'Skill center selected panel must expose a direct Workspace Agent View entry without adding a sharing page.'
);
assert.match(
  webApp,
  /function ResourceTools[\s\S]*onAddResource[\s\S]*onMoveResource[\s\S]*onDeleteResource/,
  'Resource file operations must stay embedded in the Workspace file package instead of a standalone resource page.'
);
assert.match(
  webApp,
  /isResourcePackagePath\(newResourcePath\)[\s\S]*isResourcePackagePath\(renamePath\)/,
  'Workspace resource operations must validate package resource paths before calling typed API requests.'
);
assert.match(
  webApp,
  /const body: AddResourceRequest = \{ path \}[\s\S]*\/resources`[\s\S]*const body: MoveResourceRequest = \{ fromPath, toPath \}[\s\S]*\/resources\/move`[\s\S]*const body: DeleteResourceRequest = \{ path \}[\s\S]*\/resources\/delete`/,
  'Web resource actions must call the existing draft resource API contracts from inside Workspace.'
);
assert.match(
  skillCenterPage,
  /selectedAgentMetadata\?\.description \|\| selected\.description/,
  'Skill Center selected panel must show the Agent-visible description.'
);
assert.match(
  skillCenterPage,
  /function SkillCenterPage[\s\S]*当前 Skill[\s\S]*草稿差异[\s\S]*Agent 状态/,
  'Skill center selected panel must expose the selected Skill version and Agent snapshot.'
);
assert.doesNotMatch(
  webApp,
  /function WorkspaceAssistantInspector[\s\S]*onOpenAssistantFocus/,
  'Workspace assistant inspector must keep assistant review inside the minimal workbench instead of opening the old Assistant Focus page.'
);
assert.match(
  webApp,
  /function WorkspaceAssistantInspector[\s\S]*<GitCompare size=\{16\} \/> 审查助手草稿/,
  'Workspace assistant inspector must review assistant drafts through the Workspace Diff flow.'
);
assert.match(
  webApp,
  /className="assistant-head"[\s\S]*对话式修改[\s\S]*修改进入草稿 · 发布前必须审查 Diff[\s\S]*placeholder="描述要修改的 Skill 草稿"/,
  'Workspace assistant chat must show draft-boundary context next to the input without non-MVP policy controls.'
);
assert.equal(
  webApp.includes('function AgentPage'),
  false,
  'Agent sharing controls must not remain as a standalone MVP page.'
);
assert.equal(
  webApp.includes('function VersionsPage'),
  false,
  'Version history controls must not remain as a standalone MVP page.'
);
assert.match(
  webApp,
  /AgentViewPanel/,
  'Agent read preview must stay inside the Workspace Agent View panel.'
);
assert.match(
  webApp,
  /WorkspaceVersionInspector[\s\S]*onCompareVersions[\s\S]*onRollback/,
  'Version compare and rollback confirmation must stay inside the Workspace version context.'
);

const agentController = readFileSync(
  join(root, 'apps/api/src/controllers/agent.controller.ts'),
  'utf8'
);
const skillsController = readFileSync(
  join(root, 'apps/api/src/controllers/skills.controller.ts'),
  'utf8'
);
const skillsRepository = readFileSync(join(root, 'apps/api/src/skills.repository.ts'), 'utf8');
const skillsService = readFileSync(join(root, 'apps/api/src/skills.service.ts'), 'utf8');
const requestBodyHelper = readFileSync(
  join(root, 'apps/api/src/controllers/request-body.ts'),
  'utf8'
);
for (const readEndpoint of [
  'listAgentReadableSkills',
  'getAgentSkillSummary',
  'getPublishedAgentView',
  'getPublishedResources',
]) {
  assert.match(
    agentController,
    new RegExp(readEndpoint),
    `Agent controller must keep the read-only ${readEndpoint} endpoint.`
  );
}
assert.match(
  skillsService,
  /listAgentReadableSkills\(\): AgentSkillDiscovery\[\]/,
  'Skills service must type the agent discovery list with the shared read-only DTO.'
);
assert.match(
  skillsService,
  /listAgentReadableSkills\(\): AgentSkillDiscovery\[\] \{[\s\S]*\.filter\(skill => this\.isAgentReadableSkill\(skill\)\)/,
  'Agent discovery must use the shared published-and-readable helper.'
);
assert.match(
  agentController,
  /listReadableSkills\(\): AgentSkillDiscovery\[\]/,
  'Agent controller must expose the shared discovery DTO at the route boundary.'
);
assert.match(
  agentController,
  /getAgentView\(@Param\('id'\) id: string\): AgentView/,
  'Agent controller must expose the shared Agent View DTO at the route boundary.'
);
assert.match(
  agentController,
  /getResources\(@Param\('id'\) id: string\): AgentResourceView\[\]/,
  'Agent controller must expose the shared resource DTO at the route boundary.'
);
for (const readRoute of [
  "@Controller('agent')",
  "@Get('skills')",
  "@Get('skills/:id')",
  "@Get('skills/:id/agent-view')",
  "@Get('skills/:id/resources')",
]) {
  assert.match(
    agentController,
    new RegExp(readRoute.replace(/[()/:"]/g, '\\$&')),
    `Agent controller must expose only the expected read route ${readRoute}.`
  );
}
const routeDecorators = source =>
  [...source.matchAll(/@(Get|Post|Put|Patch|Delete|All)\((?:["']([^"']*)["'])?\)/g)]
    .map(([, method, route = '']) => `${method}:${route}`)
    .sort();
assert.deepEqual(
  routeDecorators(agentController),
  ['Get:skills', 'Get:skills/:id', 'Get:skills/:id/agent-view', 'Get:skills/:id/resources'].sort(),
  'Agent controller route surface must stay limited to published read-only reads.'
);
for (const writeDecorator of ['Put', 'Patch', 'Delete', 'All']) {
  assert.equal(
    agentController.includes(`@${writeDecorator}(`),
    false,
    `Agent controller must not expose @${writeDecorator} routes because agent access is read-only.`
  );
}
assert.deepEqual(
  routeDecorators(skillsController),
  [
    'Get:',
    'Get::id',
    'Get::id/draft-diff',
    'Post:',
    'Post:import-package',
    'Post::id/assistant/messages',
    'Post::id/compare-versions',
    'Post::id/diff-reviewed',
    'Post::id/draft-file',
    'Post::id/publish',
    'Post::id/resources',
    'Post::id/resources/delete',
    'Post::id/resources/move',
    'Post::id/rollback',
    'Post::id/validate',
  ].sort(),
  'Skills controller route surface must stay limited to the user-authorized create/import, draft, Diff, validation, publish, rollback, resource, and assistant workflows.'
);
assert.match(
  requestBodyHelper,
  /optionalBodyRecord/,
  'API controllers must share the request-body object guard.'
);
assert.match(
  requestBodyHelper,
  /optionalBodyBoolean/,
  'API controllers must share explicit boolean body validation.'
);
assert.match(
  requestBodyHelper,
  /readUserConfirmation/,
  'API controllers must share user confirmation parsing.'
);
assert.equal(
  agentController.includes('@Post('),
  false,
  'Agent controller must not expose token or write routes in the minimal single-user product.'
);
assert.match(
  sharedContract,
  /export type ImportSkillPackageFiles = Record<string, string>;/,
  'Shared contracts must name the package import file map.'
);
assert.match(
  sharedContract,
  /export interface ImportSkillPackageRequest[\s\S]*files\?: ImportSkillPackageFiles;/,
  'Shared contracts must expose a draft-first package import request.'
);
assert.match(
  skillsController,
  /@Post\('import-package'\)[\s\S]*optionalBodyRecord<ImportSkillPackageRequest>\(body, 'Skill 文件包导入请求'\)/,
  'Skills controller must expose a user-side package import route guarded by the shared request DTO.'
);
assert.match(
  skillsService,
  /importSkillPackage\(input: unknown = \{\}\): SkillDto[\s\S]*draftSource: 'imported'/,
  'Package import must write imported files into draft state instead of published versions.'
);
assert.match(
  skillsService,
  /importSkillPackage\(input: unknown = \{\}\): SkillDto[\s\S]*normalizeEditableFilePath\(trimmedPath\)[\s\S]*导入文件 \$\{normalizedPath\} 重复/,
  'Package import must validate normalized Skill package paths and reject duplicate import paths before draft creation.'
);
assert.match(
  webApp,
  /modal === 'import-package'[\s\S]*导入并审查 Diff/,
  'Web import flow must keep package import tied to draft Diff review.'
);
assert.match(
  webApp,
  /function parseImportPackageJson\(value: string\): ImportSkillPackageRequest[\s\S]*const parsed: unknown = JSON\.parse\(value\);[\s\S]*isRecord\(parsed\)/,
  'Web import flow must narrow parsed JSON through the shared record guard before creating the request DTO.'
);
assert.match(
  webApp,
  /type ImportSkillPackageFiles,[\s\S]*function readOptionalImportFiles\(value: unknown\): ImportSkillPackageFiles \| undefined[\s\S]*const files: ImportSkillPackageFiles = \{\};/,
  'Web import file parsing must stay bound to the named shared import package file map contract.'
);
assert.equal(
  webApp.includes('JSON.parse(importPackageText) as ImportSkillPackageRequest'),
  false,
  'Web import flow must not use a bare JSON.parse type assertion for package import requests.'
);
assert.match(
  skillsService,
  /private isAgentReadableSkill\(skill: SkillRecord\): boolean \{[\s\S]*return this\.hasPublishedSkill\(skill\) && isAgentReadableAccess\(this\.effectiveAgentAccess\(skill\)\);[\s\S]*\}/,
  'Skills service must centralize the agent published-and-readable check through the shared domain predicate.'
);
assert.match(
  skillsService,
  /private hasPublishedSkill\(skill: SkillRecord\): boolean \{[\s\S]*return this\.hasPublishedAgentSurface\(skill\.files\);[\s\S]*\}/,
  'Agent-readable published checks must require a valid published SKILL.md surface.'
);
assert.match(
  skillsService,
  /private hasPublishedAgentSurface\(files: SkillFileMap\): boolean \{[\s\S]*return hasAgentReadableSkillMarkdown\(files\[CORE_FILE\]\?\.published \?\? ''\);[\s\S]*\}/,
  'Agent-readable published surfaces must reuse the shared SKILL.md surface check.'
);
assert.match(
  skillsService,
  /private requireReadableSkill\(id: string\)[\s\S]*if \(!this\.hasPublishedSkill\(skill\)\)[\s\S]*if \(!this\.isAgentReadableSkill\(skill\)\)/,
  'Specific agent reads must reuse the shared agent-readable helper after preserving the unpublished error.'
);
assert.match(
  skillsService,
  /private requireSkill\(id: string\): SkillRecord/,
  'Skills service must type the required user-side Skill lookup boundary.'
);
assert.match(
  skillsService,
  /private requireReadableSkill\(id: string\): SkillRecord/,
  'Skills service must type the required agent-readable Skill lookup boundary.'
);
assert.match(
  skillsService,
  /getPublishedAgentView\(id: string\): AgentView \{[\s\S]*return this\.toPublishedAgentView\(skill\);[\s\S]*\}/,
  'Published Agent View reads must use the centralized published agent projection.'
);
assert.match(
  skillsService,
  /getPublishedResources\(id: string\): AgentResourceView\[\] \{[\s\S]*return this\.toPublishedAgentView\(skill\)\.resources;[\s\S]*\}/,
  'Published resource reads must come from the same published agent projection as Agent View.'
);
assert.match(
  skillsService,
  /private toSummary\(skill: SkillRecord\): SkillSummary \{[\s\S]*?parseSkillMarkdown\(skill\.files\[CORE_FILE\][\s\S]*?\)[\s\S]*?name: parsed\.meta\.name \|\| skill\.id[\s\S]*?description: parsed\.meta\.description \|\| 'Missing description'/,
  'User-facing Skill summaries must derive name and description from draft SKILL.md first.'
);
assert.match(
  skillsService,
  /private toPublishedSummary\(skill: SkillRecord\): SkillSummary \{[\s\S]*parseSkillMarkdown\(skill\.files\[CORE_FILE\]\?\.published \?\? ''\)[\s\S]*description: parsed\.meta\.description \|\| 'Missing published description'[\s\S]*changedFiles: 0/,
  'Agent-facing Skill summaries must derive from published SKILL.md and hide draft changes.'
);
assert.match(
  skillsService,
  /getAgentSkillSummary\(id: string\): SkillSummary \{[\s\S]*return this\.toPublishedSummary\(skill\);[\s\S]*\}/,
  'Agent summary reads must use the published SKILL.md projection.'
);
assert.match(
  skillsService,
  /private toPublishedAgentView\(skill: SkillRecord\): AgentView \{[\s\S]*return buildAgentView\(skill\.files, skill\.publishedVersion, 'published'\);[\s\S]*\}/,
  'Skills service must centralize published Agent View construction.'
);
assert.match(
  skillsController,
  /optionalBodyBoolean\(request\?\.focus/,
  'Assistant focus must validate focus as a boolean before draft changes.'
);
assert.match(
  skillsController,
  /const focus = optionalBodyBoolean\(request\?\.focus, '助手 focus'\) \?\? false;[\s\S]*return this\.skills\.assistantMessage\(id, request\?\.message, \{ focus \}\);/,
  'Assistant controller must pass validated focus state into the service boundary.'
);
assert.match(
  skillsController,
  /@Post\(':id\/draft-file'\)[\s\S]*optionalBodyRecord<SaveDraftFileRequest>\(body, '保存草稿请求'\)[\s\S]*return this\.skills\.saveDraftFile\(id, request\?\.path, request\?\.content\);/,
  'Draft file route must keep user edits inside the draft workflow.'
);
assert.match(
  skillsController,
  /@Post\(':id\/diff-reviewed'\)[\s\S]*optionalBodyRecord<MarkDiffReviewedRequest>\(body, 'Diff 审查请求'\)[\s\S]*return this\.skills\.markDiffReviewed\(id, request\?\.filePath\);/,
  'Diff review route must keep explicit user review tied to the reviewed draft file.'
);
assert.match(
  skillsController,
  /@Get\(":id\/draft-diff"\)[\s\S]*return this\.skills\.compareDraft\(id, filePath\);/,
  'Draft Diff read route must not mark review evidence; it must only return the draft comparison payload.'
);
assert.match(
  skillsController,
  /@Post\(":id\/validate"\)[\s\S]*return this\.skills\.validateDraft\(id\);/,
  'Validation route must validate the current draft before publish.'
);
assert.match(
  skillsController,
  /@Post\(":id\/publish"\)[\s\S]*const confirmed = readUserConfirmation\(request\?\.confirmed, "发布确认"\);[\s\S]*return this\.skills\.publish\(id, request\?\.version, request\?\.note, confirmed\);/,
  'Publish route must pass explicit user confirmation into the service publish gate.'
);
assert.match(
  skillsController,
  /@Post\(":id\/compare-versions"\)[\s\S]*optionalBodyRecord<CompareVersionsRequest>\(body, "版本比较请求"\)[\s\S]*return this\.skills\.compareVersions\(id, request\?\.targetVersion, request\?\.filePath\);/,
  'Version comparison route must keep rollback review as an explicit user workflow action.'
);
assert.match(
  skillsController,
  /@Post\(":id\/rollback"\)[\s\S]*const confirmed = readUserConfirmation\(request\?\.confirmed, "回滚确认"\);[\s\S]*return this\.skills\.rollback\(id, request\?\.targetVersion, confirmed\);/,
  'Rollback route must pass explicit user confirmation into the service rollback gate.'
);
const publishMethod =
  skillsService.match(
    /publish\(id: string, requestedVersion\?: unknown, note\?: unknown, confirmed = false\): SkillDto \{[\s\S]*?\n  \}\n\n  assistantMessage/
  )?.[0] ?? '';
assert.ok(publishMethod, 'Structure smoke must isolate the publish method body.');
assertOrderedFragments(publishMethod, [
  [
    'this.requireUserConfirmation(confirmed, "发布");',
    'const validationIssues = validateSkillPackage(skill.files);',
    'Publish must require explicit user confirmation before evaluating the draft gate.',
  ],
  [
    'const gateIssues = this.getGateIssues(skill, validationIssues);',
    'for (const path of this.fileOrder(skill))',
    'Publish must evaluate draft gate issues before copying draft files to the published surface.',
  ],
  [
    'if (hasBlockingIssues(gateIssues))',
    'for (const path of this.fileOrder(skill))',
    'Publish must reject blocking gate issues before mutating published file content.',
  ],
  [
    'for (const path of this.fileOrder(skill))',
    'skill.versionSnapshots[version] = this.snapshotPublished(skill.files);',
    'Publish must snapshot the newly published file package after draft files become the published baseline.',
  ],
]);
assert.match(
  skillsService,
  /private getGateIssues\(skill: SkillRecord, validationIssues: ValidationIssue\[\]\): ValidationIssue\[\] \{[\s\S]*const hasDraftChangeFiles = hasDraftFileChanges\(skill\.files\);[\s\S]*if \(!hasDraftChangeFiles\)[\s\S]*title: "没有草稿变更"[\s\S]*skill\.diffViewed && hasDraftChangeFiles[\s\S]*: hasDraftChangeFiles[\s\S]*title: "尚未查看 Diff"[\s\S]*title: "Diff 无需审查"/,
  'Publish gate issues must not report missing Diff review as a bad issue when the package is clean.'
);
const rollbackMethod =
  skillsService.match(
    /rollback\(id: string, targetVersion\?: unknown, confirmed = false\): SkillDto \{[\s\S]*?\n  \}\n\n  listAgentReadableSkills/
  )?.[0] ?? '';
assert.ok(rollbackMethod, 'Structure smoke must isolate the rollback method body.');
assertOrderedFragments(rollbackMethod, [
  [
    'this.requireHistoricalVersionTarget(skill, target, "回滚目标");',
    'if (!skill.versionCompareViewed || target !== skill.rollbackTarget)',
    'Rollback must verify the target is a historical version before checking comparison evidence.',
  ],
  [
    'if (!skill.versionCompareViewed || target !== skill.rollbackTarget)',
    'this.requireUserConfirmation(confirmed, "回滚");',
    'Rollback must require version comparison evidence before user confirmation can mutate the published pointer.',
  ],
  [
    'this.requireUserConfirmation(confirmed, "回滚");',
    'const snapshot = skill.versionSnapshots[target];',
    'Rollback must require explicit user confirmation before loading and applying the target snapshot.',
  ],
  [
    'const snapshot = skill.versionSnapshots[target];',
    'for (const path of rollbackPaths)',
    'Rollback must load the immutable snapshot before applying published file content.',
  ],
  [
    'for (const path of rollbackPaths)',
    'skill.publishedVersion = target;',
    'Rollback must apply snapshot content before switching the published pointer.',
  ],
]);
assert.equal(
  skillsService.includes('saveAccessPolicy'),
  false,
  'Skills service must not keep non-MVP access policy mutation.'
);
assert.equal(
  skillsService.includes('generateAgentToken'),
  false,
  'Skills service must not keep non-MVP token generation.'
);
assert.equal(
  agentController.includes('private optionalBodyRecord'),
  false,
  'Agent controller must use the shared request-body guard.'
);
assert.equal(
  skillsController.includes('private optionalBodyRecord'),
  false,
  'Skills controller must use the shared request-body guard.'
);
assert.match(
  skillsController,
  /optionalBodyRecord/,
  'Skills controller must keep request body validation at controller boundary.'
);
assert.match(
  skillsService,
  /SkillFileMap/,
  'Skills service must use the shared Skill file map domain type.'
);
assert.match(
  skillsRepository,
  /type VersionSnapshot = Partial<Record<EditableSkillPackagePath, string>>;/,
  'Skills repository version snapshots must stay keyed by editable Skill package paths.'
);
assert.match(
  skillsRepository,
  /class SkillsRepository[\s\S]*loadStore[\s\S]*saveStore[\s\S]*backupUnreadableStore/,
  'JSON store file IO, atomic persistence, and corrupt-store backup must live behind the repository boundary.'
);
assert.match(
  skillsService,
  /constructor\(repository\?: SkillsRepository\)[\s\S]*this\.repository = repository \?\? new SkillsRepository\(\);[\s\S]*this\.store = this\.repository\.loadStore/,
  'Skills service must depend on the repository while remaining directly constructible for contract tests.'
);
for (const duplicatedDomainValues of [
  '["skill", "yaml", "script", "reference", "asset"] as const',
  '["manual", "assistant", "imported"] as const',
  '["published", "draft", "blocked", "restricted", "deprecated"] as const',
  '["Current", "Rollback", "Deprecated"] as const',
  '["good", "warn", "bad"] as const',
]) {
  assert.equal(
    skillsService.includes(duplicatedDomainValues),
    false,
    `Skills service must reuse shared domain value constants instead of duplicating ${duplicatedDomainValues}.`
  );
}
const assistantMessageMethod =
  skillsService.match(
    /assistantMessage\(id: string, message: unknown, options: AssistantMessageOptions = \{\}\): SkillDto \{[\s\S]*?\n  \}\n\n  addResource/
  )?.[0] ?? '';
assert.ok(assistantMessageMethod, 'Structure smoke must isolate the assistantMessage method body.');
assertOrderedFragments(assistantMessageMethod, [
  [
    'const assistantOptions = this.requireRecord<AssistantMessageOptions>(options, "助手选项");',
    'const focusMode = this.optionalBoolean(assistantOptions.focus, "助手 focus") ?? false;',
    'Assistant options must be runtime-validated before focus parsing.',
  ],
  [
    'const focusMode = this.optionalBoolean(assistantOptions.focus, "助手 focus") ?? false;',
    'skill.assistantMessages.push(this.message("user", text));',
    'Assistant focus must be runtime-validated before recording the user message.',
  ],
  [
    'if (focusMode)',
    `const skillFile = skill.files[CORE_FILE];`,
    'Assistant focus suggestions must not need SKILL.md draft mutation.',
  ],
  [
    'if (focusMode)',
    'this.audit("good", "助手聚焦建议"',
    'Assistant focus suggestions must audit as non-draft guidance.',
  ],
]);
assert.match(
  assistantMessageMethod,
  /if \(focusMode\) \{[\s\S]*未修改草稿[\s\S]*this\.persist\(\);[\s\S]*return this\.toDto\(skill\);[\s\S]*\}/,
  'Assistant focus must return before any draft file mutation or publish gate invalidation.'
);
assert.match(
  skillsService,
  /isExistingVersionTarget/,
  'Skills service must use the shared version target lookup helper.'
);
assert.match(
  skillsService,
  /markDiffReviewed\(id: string, filePath\?: unknown\)[\s\S]*const reviewedFile = filePath === undefined \? changedFiles\[0\] : this\.normalizeEditableFilePath\(filePath\);[\s\S]*Diff 审查文件/,
  'Skills service must not mark Diff reviewed when no draft changes exist.'
);
assert.match(
  skillsService,
  /compareDraft\(id: string, filePath\?: unknown\): DraftDiffResponse \{[\s\S]*return \{[\s\S]*targetVersion: "draft"[\s\S]*filePath: path,[\s\S]*\};[\s\S]*\n  \}\n\n  validateDraft/,
  'Draft Diff comparison must remain a read-only payload path before validation.'
);
const compareDraftMethod =
  skillsService.match(
    /compareDraft\(id: string, filePath\?: unknown\): DraftDiffResponse \{[\s\S]*?\n  \}\n\n  validateDraft/
  )?.[0] ?? '';
assert.ok(compareDraftMethod, 'Structure smoke must isolate the compareDraft method body.');
assert.equal(
  compareDraftMethod.includes('skill.diffViewed'),
  false,
  'Draft Diff comparison must not set diffViewed; only the explicit diff-reviewed action can record evidence.'
);
assert.equal(
  compareDraftMethod.includes('this.persist()'),
  false,
  'Draft Diff comparison must not persist state; review evidence is recorded by diff-reviewed.'
);
assert.match(
  skillsService,
  /type ChangedDraftFiles = NonEmptyArray<EditableSkillPackagePath>[\s\S]*private requireChangedDraftFiles\(skill: SkillRecord, action: "审查" \| "比较"\): ChangedDraftFiles[\s\S]*getChangedFiles\(skill\.files\)[\s\S]*isNonEmptyArray\(changedFiles\)[\s\S]*没有草稿变更可/,
  'Skills service must keep draft-change preconditions in one typed non-empty domain helper.'
);
assert.match(
  skillsService,
  /private invalidatePublishGateEvidence\(skill: SkillRecord\): void/,
  'Publish gate evidence invalidation must be typed as a state mutation boundary.'
);
for (const [methodPattern, nextMethodPattern, message] of [
  [
    'saveDraftFile\\(id: string',
    'markDiffReviewed\\(',
    'Manual draft saves must reset stale Diff and validation evidence.',
  ],
  [
    'assistantMessage\\(id: string',
    'addResource\\(',
    'Assistant draft writes must reset stale Diff and validation evidence.',
  ],
  [
    'addResource\\(id: string',
    'moveResource\\(',
    'Resource creation must reset stale Diff and validation evidence.',
  ],
  [
    'moveResource\\(id: string',
    'deleteResource\\(',
    'Resource moves must reset stale Diff and validation evidence.',
  ],
  [
    'deleteResource\\(id: string',
    'compareVersions\\(',
    'Resource deletion must reset stale Diff and validation evidence.',
  ],
  [
    'publish\\(id: string',
    'assistantMessage\\(',
    'Publishing must clear draft publish-gate evidence for the new baseline.',
  ],
  [
    'rollback\\(id: string',
    'listAgentReadableSkills\\(',
    'Rollback must clear stale publish-gate evidence after changing the published pointer.',
  ],
]) {
  assert.match(
    skillsService,
    new RegExp(
      `${methodPattern}[\\s\\S]*this\\.invalidatePublishGateEvidence\\(skill\\);[\\s\\S]*${nextMethodPattern}`
    ),
    message
  );
}
assert.match(
  skillsService,
  /private requireUserConfirmation\(confirmed: unknown, action: string\): void \{[\s\S]*confirmed !== true/,
  'User confirmation guard must require literal true at the service boundary.'
);
assert.match(
  sharedContracts,
  /const SKILL_VERSION_PATTERN = \/\^\\d\+\\\.\\d\+\\\.\\d\+\$\//,
  'Shared contracts must keep a semantic major.minor.patch runtime guard.'
);
assert.match(
  skillsService,
  /private nextVersion\(skill: SkillRecord, requested\?: unknown\): string \{[\s\S]*normalizeSkillVersionInput\(requestedVersion\)[\s\S]*isSkillVersion\(normalized\)[\s\S]*版本号必须使用 major\.minor\.patch 格式/,
  'Publish version normalization must reuse the shared helper and reject non-semantic requested versions.'
);
assert.match(
  skillsService,
  /nextAvailablePatchVersion\(skill\.publishedVersion, skill\.versions\)/,
  'API publish fallback must use typed Skill versions and skip existing historical versions after rollback.'
);
assert.match(
  skillsService,
  /private audit\(type: ValidationSeverity, title: string, desc: string\): AuditItem/,
  'Audit helper must use the shared validation severity and return the shared audit item DTO type.'
);
assert.equal(
  skillsService.includes('Record<string, SkillFileState>'),
  false,
  'Skills service must not duplicate the shared Skill file map type.'
);
assert.equal(
  `${skillsService}\n${skillsRepository}`.includes('type VersionSnapshot = Record<string, string>'),
  false,
  'Skills service version snapshots must not widen back to arbitrary string paths.'
);
assert.match(
  skillsRepository,
  /type VersionSnapshotMap = Record<string, VersionSnapshot>/,
  'Skills repository must name the version snapshot collection type.'
);
assert.match(
  skillsRepository,
  /versionSnapshots: VersionSnapshotMap/,
  'Skill records must use the named version snapshot map type.'
);
assert.match(
  skillsService,
  /private normalizeVersionSnapshots\(value: unknown\): VersionSnapshotMap/,
  'Legacy store snapshot normalization must return the named version snapshot map type.'
);
assert.match(
  skillsService,
  /private fileOrder\(skill: Pick<SkillRecord, "files">\): EditableSkillPackagePath\[\]/,
  'Skills service file ordering must depend only on the typed Skill file package.'
);
assert.match(
  skillsService,
  /private normalizeStore\(value: unknown\): DataStore \| undefined \{[\s\S]*if \(!isRecord\(value\) \|\| !Array\.isArray\(value\.skills\)\) return undefined;/,
  'Legacy store normalization must reuse the shared record type guard before reading store fields.'
);
assert.match(
  skillsService,
  /private normalizeAssistantMessages\(value: unknown, now: string\): AssistantMessage\[\] \{/,
  'Skills service must keep legacy assistant message normalization explicit.'
);
assert.match(
  skillsService,
  /this\.isAllowedString\(role, ASSISTANT_MESSAGE_ROLES\)/,
  'Legacy assistant message normalization must reuse shared assistant role values.'
);
assert.equal(
  skillsService.includes('message.role === "user" || message.role === "assistant"'),
  false,
  'Skills service must not duplicate assistant message role literals.'
);
assert.match(
  skillsService,
  /draftSource: draft === published \? undefined : this\.normalizeDraftSource\(file\.draftSource\)/,
  'Legacy store normalization must clear stale draft source on clean files.'
);
assert.match(
  skillsService,
  /private requireRecord<TRecord extends object = Record<string, unknown>>\([\s\S]*if \(!isRecord\(value\)\) \{[\s\S]*throw new BadRequestException\(`\$\{label\}必须是对象。`\);/,
  'Write-side service record guards must reuse the shared record type guard before domain mutations.'
);
assert.match(
  skillsService,
  /private uniqueResourcePath\(skill: SkillRecord, requested: ResourcePackagePath\): ResourcePackagePath \{[\s\S]*return this\.normalizeResourcePath\(candidate\);[\s\S]*return this\.normalizeResourcePath\(`/,
  'Generated resource paths must still pass through the resource package runtime guard.'
);
assert.match(
  skillsService,
  /private hasSnapshotPath\(snapshot: VersionSnapshot, path: EditableSkillPackagePath\): boolean/,
  'Version snapshot path checks must use editable Skill package paths.'
);
assert.match(
  skillsService,
  /private snapshotPaths\(snapshot: VersionSnapshot\): EditableSkillPackagePath\[\]/,
  'Version snapshot keys must narrow back to editable Skill package paths.'
);
assert.match(
  skillsService,
  /files: this\.cloneSkillFiles\(skill\.files\)/,
  'Skills service DTOs must clone file maps at the service boundary.'
);
assert.match(
  skillsService,
  /assistantMessages: skill\.assistantMessages\.map/,
  'Skills service DTOs must clone assistant messages at the service boundary.'
);
assert.match(
  skillsService,
  /auditLog: skill\.auditLog\.map/,
  'Skills service DTOs must clone audit log entries at the service boundary.'
);
for (const forbiddenAgentWrite of [
  'create(',
  'createSkill',
  'saveDraftFile',
  'markDiffReviewed',
  'validateDraft',
  'publish(',
  'compareVersions',
  'rollback(',
  'assistantMessage',
  'generateToken',
  'addResource',
  'moveResource',
  'deleteResource',
]) {
  assert.equal(
    agentController.includes(forbiddenAgentWrite),
    false,
    `Agent controller must not expose write workflow method ${forbiddenAgentWrite}.`
  );
}
for (const forbiddenAgentWriteRoute of [
  '@Post("skills")',
  '@Post("skills/:id/draft-file")',
  '@Post("skills/:id/diff-reviewed")',
  '@Post("skills/:id/validate")',
  '@Post("skills/:id/publish")',
  '@Post("skills/:id/assistant/messages")',
  '@Post("skills/:id/resources")',
  '@Post("skills/:id/resources/move")',
  '@Post("skills/:id/resources/delete")',
  '@Post("skills/:id/compare-versions")',
  '@Post("skills/:id/rollback")',
]) {
  assert.equal(
    agentController.includes(forbiddenAgentWriteRoute),
    false,
    `Agent controller must not expose write route ${forbiddenAgentWriteRoute}.`
  );
}

const spec = readFileSync(join(root, 'specs/001-skill-workspace/spec.md'), 'utf8');
assert.match(
  spec,
  /文件包工作区/,
  'Spec must keep the product framed as a Skill file-package workspace.'
);
assert.match(
  spec,
  /不是普通 CRUD 后台/,
  'Spec must explicitly reject a generic CRUD admin boundary.'
);
assert.match(spec, /SKILL\.md.*事实来源/s, 'Spec must keep SKILL.md as the source of truth.');
assert.match(spec, /Agent 默认只读/, 'Spec must keep agent access read-only by default.');

const interactivePrototype = readFileSync(
  join(root, 'specs/001-skill-workspace/ui/interactive-prototype.html'),
  'utf8'
);
assert.match(
  interactivePrototype,
  /Skill 中心/,
  'Interactive prototype must keep the Skill center product entry.'
);
assert.match(
  interactivePrototype,
  /文件工作区/,
  'Interactive prototype must keep the file workspace product entry.'
);
assert.match(
  interactivePrototype,
  /data-page="skillCenter"/,
  'Interactive prototype must use the Skill Center route key.'
);
assert.equal(
  interactivePrototype.includes('data-page="registry"'),
  false,
  'Interactive prototype must not keep the old Registry route key.'
);
assert.equal(
  interactivePrototype.includes('data-page="versions"'),
  false,
  'Interactive prototype must not expose Version Management as a first-level entry.'
);
assert.equal(
  interactivePrototype.includes('data-page="sharing"'),
  false,
  'Interactive prototype must not expose Sharing Center as a first-level entry.'
);
assert.match(
  interactivePrototype,
  /SKILL\.md/,
  'Interactive prototype must keep SKILL.md visible as the core package file.'
);
assert.match(
  interactivePrototype,
  /发布不可变版本/,
  'Interactive prototype must keep the publish gate boundary visible.'
);
assert.match(
  interactivePrototype,
  /Published read-only baseline/,
  'Interactive prototype must keep the agent read-only boundary visible inside Agent View.'
);
assert.equal(
  interactivePrototype.includes('data-page="deploy"'),
  false,
  'Interactive prototype must not expose Docker deploy as a core UI page.'
);
const obsoleteStandaloneUiFragments = [
  'id="page-detail"',
  'id="page-assistant"',
  'id="page-resources"',
  'id="page-access"',
  'id="page-deploy"',
  'Skill Detail',
  'Assistant Focus',
  'Resource Management',
  'Agent Access Console',
  'Access Policy',
  'Docker Deploy',
];
for (const obsoletePrototypeFragment of obsoleteStandaloneUiFragments) {
  assert.equal(
    interactivePrototype.includes(obsoletePrototypeFragment),
    false,
    `Interactive prototype must not revive obsolete standalone UI surface: ${obsoletePrototypeFragment}`
  );
}
for (const referencePrototype of ['prototype.html', 'wireframes.html', 'detailed-series.html']) {
  const referencePrototypeSource = readFileSync(
    join(root, `specs/001-skill-workspace/ui/${referencePrototype}`),
    'utf8'
  );
  assert.match(
    referencePrototypeSource,
    /interactive-prototype\.html 为准/,
    `${referencePrototype} must state that interactive-prototype.html remains the UI source of truth.`
  );
  for (const obsoletePrototypeFragment of obsoleteStandaloneUiFragments) {
    assert.equal(
      referencePrototypeSource.includes(obsoletePrototypeFragment),
      false,
      `${referencePrototype} must not revive obsolete standalone UI surface: ${obsoletePrototypeFragment}`
    );
  }
}

const readme = readFileSync(join(root, 'README.md'), 'utf8');
assert.match(
  readme,
  /`\.codex`: project-level Codex hook configuration and stop-hook smoke tests/,
  'README must document the project-level Codex hook directory.'
);
assert.match(
  readme,
  /file-package workspace/,
  'README must present the product as a Skill file-package workspace.'
);
assert.match(readme, /generic CRUD admin/, 'README must reject the generic CRUD admin boundary.');
assert.match(
  readme,
  /interactive-prototype\.html.*UI source of truth/s,
  'README must document the interactive prototype as the UI source of truth.'
);
assert.match(
  readme,
  /Monaco Editor \/ DiffEditor[\s\S]*full VS Code Web[\s\S]*optional advanced IDE/,
  'README must keep full VS Code Web as an optional advanced IDE, not the primary workflow.'
);
assert.match(
  readme,
  /SKILL\.md.*source of truth/s,
  'README must keep SKILL.md as the source of truth.'
);
assert.match(
  readme,
  /SKILL\.md.*resource references.*block publishing/s,
  'README must document that SKILL.md resource references are validated before publish.'
);
assert.match(
  readme,
  /Resource files under `scripts\/`, `references\/`, and `assets\/` stay in the File Workspace and use the same Diff, validation, and publish gate/s,
  'README must document that resource edits stay in the File Workspace publish gate flow.'
);
assert.match(
  readme,
  /Draft Diff review targets are constrained to files with real draft changes/s,
  'README must document that draft Diff review targets are constrained to real changed files.'
);
assert.match(readme, /npm run verify/, 'README must document the main verification command.');
assert.match(readme, /npm run test:contracts/, 'README must document the contract smoke command.');
assert.match(readme, /npm run test:hooks/, 'README must document the Codex hook smoke command.');
assert.match(readme, /npm run smoke:local/, 'README must document the local dev smoke command.');
assert.match(
  readme,
  /Package-scoped lint aliases[\s\S]*npm run lint -w @skill-hub\/shared[\s\S]*npm run lint -w @skill-hub\/api[\s\S]*npm run lint -w @skill-hub\/web/,
  'README must document package-scoped lint aliases.'
);
assert.match(
  readme,
  /expects `npm run dev` to already be serving/s,
  'README must keep smoke:local separate from verify and tied to a running dev server.'
);
assert.match(
  readme,
  /Direct `build` and `typecheck` commands.*rebuild `packages\/shared` first/s,
  'README must document direct workspace build/typecheck shared contract refresh.'
);
assert.match(
  readme,
  /`SkillDto\.fileOrder` and `SkillDto\.changedFiles` use `EditableSkillPackagePath\[\]`/s,
  'README must document editable DTO file list path narrowing.'
);
assert.match(
  readme,
  /`SkillFileMap` intentionally remains string-keyed[\s\S]*legacy or invalid package paths[\s\S]*reported by validation/s,
  'README must document why SkillFileMap remains string-keyed at the loading boundary.'
);
assert.match(
  readme,
  /Write-side request DTOs also use package path types/s,
  'README must document write-side request DTO path narrowing.'
);
assert.match(
  readme,
  /Version comparison responses.*`VersionDiffResponse\.filePath`/s,
  'README must document version comparison response path narrowing.'
);
assert.match(
  readme,
  /Backend `VersionSnapshot` is keyed by `EditableSkillPackagePath`/s,
  'README must document backend version snapshot path narrowing.'
);
assert.match(
  readme,
  /`SkillVersion` intentionally excludes publisher, owner, tenant, and role metadata in the single-user MVP/s,
  'README must document that SkillVersion omits multi-user identity metadata in the single-user MVP.'
);
assert.match(
  readme,
  /Agent token and Access Policy APIs are outside the minimal single-user backend surface/s,
  'README must document that token and Access Policy APIs are outside the minimal backend surface.'
);
assert.match(
  readme,
  /`AgentSkillDiscovery` DTO/s,
  'README must document the named agent discovery DTO boundary.'
);
assert.match(
  readme,
  /Agent summary timestamps.*current published version time.*draft activity/s,
  'README must document that agent summary timestamps do not expose draft activity time.'
);
assert.match(
  readme,
  /Legacy store normalization clears stale `draftSource` on files whose draft already matches published content/s,
  'README must document that legacy store normalization clears stale draft source on clean files.'
);
assert.match(
  readme,
  /Workspace Agent View shows the published read-only vs draft boundary snapshot/s,
  'README must document the Workspace Agent View published-vs-draft boundary.'
);
assert.match(
  readme,
  /Workspace top actions include a direct Agent View entry.*published read-only agent surface/s,
  'README must document the Workspace Agent View entry.'
);
assert.match(
  readme,
  /Skill Center selected-skill actions point directly to File Workspace edit, draft Diff, version context, assistant context, and Agent View/s,
  'README must document direct Skill Center entries into Workspace contextual views.'
);
assert.equal(
  readme.includes('Registry page actions'),
  false,
  'README must use Skill Center for the current page action name.'
);
assert.equal(
  readme.includes('Registry filters'),
  false,
  'README must use Skill Center for the current filter name.'
);
assert.equal(
  readme.includes('Registry Agent state'),
  false,
  'README must use Skill Center for the current agent state name.'
);
assert.match(
  readme,
  /Agent resource access and default execution values are centralized in `packages\/shared`/s,
  'README must document the shared agent resource access and default execution boundary.'
);
assert.match(
  readme,
  /Published Agent View and resource endpoints share the API service's published agent projection/s,
  'README must document the shared published agent projection boundary.'
);
assert.match(
  readme,
  /Agent resource display lines are centralized in the Web app around the shared `AgentResourceView` DTO/s,
  'README must document the shared agent resource display helper.'
);
assert.match(
  readme,
  /Workspace assistant context.*direct Diff review action/s,
  'README must document the assistant context Diff review entry.'
);
assert.match(
  readme,
  /former current version remains available through public version comparison/s,
  'README must document rollback former-current snapshot comparison.'
);
assert.match(
  readme,
  /`ToneStatusItem`.*workflow bar.*publish gate checklist/s,
  'README must document the shared tone status item shape.'
);
assert.match(
  readme,
  /Standalone sharing capability previews, token management, and Access Policy controls are intentionally outside the MVP/s,
  'README must document that sharing capability previews, token management, and Access Policy controls are outside the MVP.'
);
assert.match(
  readme,
  /docker compose up --build/,
  'README must document the Docker quick-start command.'
);
assert.match(readme, /self_docs\/docker-runbook\.md/, 'README must link the Docker runbook.');
assert.match(
  readme,
  /self_docs\/current-feature-scope\.md/,
  'README must link the current simplified feature scope.'
);
assert.match(
  readme,
  /self_docs\/ui-simplification-delivery-closure\.md/,
  'README must link the UI simplification delivery closure.'
);
assert.match(readme, /## Known Limits/, 'README must document known delivery limits.');
assert.match(readme, /## Project Notes/, 'README must link project delivery notes.');
assert.match(readme, /## Glossary/, 'README must include a glossary.');
assert.match(readme, /## References/, 'README must include references.');

const selfDocPaths = [
  'self_docs/current-feature-scope.md',
  'self_docs/implementation-summary.md',
  'self_docs/docker-runbook.md',
  'self_docs/next-steps.md',
  'self_docs/ui-simplification-boundary.md',
  'self_docs/ui-simplification-delivery-closure.md',
];

const selfDocs = Object.fromEntries(
  selfDocPaths.map(relativePath => [relativePath, readFileSync(join(root, relativePath), 'utf8')])
);

for (const [relativePath, content] of Object.entries(selfDocs)) {
  assert.match(content, /术语表/, `${relativePath} must include a glossary.`);
  assert.match(content, /参考文献/, `${relativePath} must include references.`);
}

const deliveryClosure = selfDocs['self_docs/ui-simplification-delivery-closure.md'];
for (const requiredDeliverySection of [
  '## 变更摘要',
  '## 验证结果',
  '## 剩余风险',
  '## 后续 TODO',
  '## 术语表',
  '## 参考文献',
]) {
  assert.match(
    deliveryClosure,
    new RegExp(requiredDeliverySection.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')),
    `UI simplification delivery closure must include ${requiredDeliverySection}.`
  );
}
assert.match(
  deliveryClosure,
  /两个主入口[\s\S]*Skill 中心[\s\S]*文件工作区/,
  'UI simplification delivery closure must document the two-entry product boundary.'
);
assert.match(
  deliveryClosure,
  /npm run typecheck -w @skill-hub\/web[\s\S]*npm run test:structure[\s\S]*git diff --check[\s\S]*npm run verify/s,
  'UI simplification delivery closure must record the verification commands.'
);

const implementationSummary = selfDocs['self_docs/implementation-summary.md'];
assert.match(
  implementationSummary,
  /\.codex\/\s+# Codex hook configuration and stop-hook smoke tests/,
  'Implementation summary must include the Codex hook directory in the project structure.'
);
assert.match(
  implementationSummary,
  /Skill 文件包工作区.*不是普通 CRUD 后台/s,
  'Implementation summary must preserve the Skill file-package, non-CRUD product boundary.'
);
assert.match(
  implementationSummary,
  /`SKILL\.md`.*事实来源/s,
  'Implementation summary must keep SKILL.md as the source of truth.'
);
assert.match(
  implementationSummary,
  /Agent.*只.*读/s,
  'Implementation summary must keep the agent read-only boundary visible.'
);
assert.match(
  implementationSummary,
  /Monaco Editor \/ DiffEditor[\s\S]*完整 VS Code Web \/ Workbench 不应替代 Skill Workspace 主流程/s,
  'Implementation summary must keep the editor workbench boundary visible.'
);
assert.match(
  implementationSummary,
  /draft-vs-published Diff 审查目标必须是真实变更文件[\s\S]*requireChangedDraftFiles/s,
  'Implementation summary must document the changed-file draft Diff review target boundary.'
);
assert.match(
  implementationSummary,
  /API.*Web workspace.*`build` \/ `typecheck`.*`packages\/shared`/s,
  'Implementation summary must document workspace build/typecheck shared contract refresh.'
);
assert.match(
  implementationSummary,
  /workspace `lint` 入口.*TypeScript typecheck/s,
  'Implementation summary must document package-scoped lint behavior.'
);
assert.match(
  implementationSummary,
  /`SKILL\.md`.*`scripts\/`.*`references\/`.*`assets\/`.*发布阻断/s,
  'Implementation summary must document the referenced resource publish gate.'
);
assert.match(
  implementationSummary,
  /`SkillDto\.fileOrder` 和 `SkillDto\.changedFiles`.*`EditableSkillPackagePath\[\]`/s,
  'Implementation summary must document editable DTO file list path narrowing.'
);
assert.match(
  implementationSummary,
  /`SkillFileMap` 保持字符串键[\s\S]*legacy 或非法包路径[\s\S]*shared validation/,
  'Implementation summary must document the string-keyed SkillFileMap loading boundary.'
);
assert.match(
  implementationSummary,
  /写侧请求 DTO.*`SaveDraftFileRequest\.path`.*`MarkDiffReviewedRequest\.filePath`.*`CompareVersionsRequest\.filePath`.*`ResourcePackagePath`/s,
  'Implementation summary must document write-side request DTO path narrowing.'
);
assert.match(
  implementationSummary,
  /资源路径守卫.*空段.*反斜杠.*`\.\.`.*空资源名/s,
  'Implementation summary must document illegal resource path guard narrowing.'
);
assert.match(
  implementationSummary,
  /版本比较响应 DTO.*`VersionDiffResponse\.filePath`.*`EditableSkillPackagePath`/s,
  'Implementation summary must document version comparison response path narrowing.'
);
assert.match(
  implementationSummary,
  /后端历史版本快照 `VersionSnapshot`.*`EditableSkillPackagePath`/s,
  'Implementation summary must document backend version snapshot path narrowing.'
);
assert.match(
  implementationSummary,
  /agent token 与 Access Policy API 已退出首版最小后端边界/s,
  'Implementation summary must document that token and Access Policy APIs are outside the minimal backend boundary.'
);
assert.match(
  implementationSummary,
  /Registry 旧命名，均为历史上下文[\s\S]*当前首屏入口统一称为 Skill 中心/,
  'Implementation summary must mark older Registry records as historical context.'
);
assert.match(
  implementationSummary,
  /`AgentSkillDiscovery` DTO/s,
  'Implementation summary must document the named agent discovery DTO boundary.'
);
assert.match(
  implementationSummary,
  /Agent 侧摘要的 `updatedAt`.*当前发布版本时间.*草稿活动时间/s,
  'Implementation summary must document that agent summary timestamps use published version time.'
);
assert.match(
  implementationSummary,
  /版本比较、回滚确认、资源操作、助手上下文和 Agent View 都是文件工作区内的上下文能力/s,
  'Implementation summary must document the current Workspace-contained product boundary.'
);
assert.match(
  implementationSummary,
  /直达草稿编辑、Diff 审查、版本上下文、助手上下文和 Agent View/s,
  'Implementation summary must document direct Skill Center entries into Workspace contextual views.'
);
assert.match(
  implementationSummary,
  /不再作为独立版本管理页、共享中心或多用户管理面暴露/s,
  'Implementation summary must document that standalone version and sharing pages are out of MVP scope.'
);
assert.match(
  implementationSummary,
  /Agent resource access 与默认执行值集中在 `packages\/shared`/s,
  'Implementation summary must document the shared agent resource access and default execution boundary.'
);
assert.match(
  implementationSummary,
  /published Agent View 和 published resource list 通过 `SkillsService\.toPublishedAgentView` 统一投影/s,
  'Implementation summary must document the shared published agent projection boundary.'
);
assert.match(
  implementationSummary,
  /Agent resource 展示行通过 `formatAgentResourceLine` 统一渲染 `AgentResourceView`/s,
  'Implementation summary must document the shared agent resource display helper.'
);
assert.match(
  implementationSummary,
  /Workspace 右侧助手上下文.*直接查看 Diff/s,
  'Implementation summary must document the workspace assistant direct Diff review entry.'
);
assert.match(
  implementationSummary,
  /回滚后的原当前版本仍必须作为历史快照保留[\s\S]*former-current snapshot compare/s,
  'Implementation summary must document rollback former-current snapshot comparison.'
);
assert.match(
  implementationSummary,
  /`ToneStatusItem`.*Workspace workflow bar.*发布门禁 checklist/s,
  'Implementation summary must document the shared tone status item shape.'
);
assert.match(
  implementationSummary,
  /两个主入口：Skill 中心和文件工作区[\s\S]*不再作为独立版本管理页、共享中心或多用户管理面暴露/s,
  'Implementation summary must document the current two-entry UI boundary.'
);
assert.doesNotMatch(
  implementationSummary,
  /链接到 Version History|links to Version History/s,
  'Implementation summary must not imply a standalone Version History page from the Workspace version context.'
);

const nextSteps = selfDocs['self_docs/next-steps.md'];
assert.match(
  nextSteps,
  /工程骨架已覆盖 `\.codex`、`apps\/web`、`apps\/api`、`packages\/shared`、`specs`、`self_docs` 和 Docker 快速部署入口/,
  'Next steps must keep the complete project skeleton baseline visible.'
);
assert.match(
  nextSteps,
  /不把 Skill 实现成普通表单 CRUD/,
  'Next steps must preserve the non-CRUD product boundary.'
);
assert.match(
  nextSteps,
  /`SKILL\.md`.*事实来源/s,
  'Next steps must keep SKILL.md source-of-truth guidance visible.'
);
assert.match(
  nextSteps,
  /不允许 agent 写草稿、发布、回滚/,
  'Next steps must keep the agent write boundary visible.'
);
assert.match(
  nextSteps,
  /Monaco Editor \/ DiffEditor[\s\S]*完整 VS Code Web \/ Workbench[\s\S]*发布、回滚和 agent 读取边界交回平台控制/s,
  'Next steps must keep VS Code Web optional and platform-gated.'
);
assert.match(
  nextSteps,
  /Draft Diff 审查目标必须是真实存在草稿差异的文件[\s\S]*文件级\/版本级证据/s,
  'Next steps must keep draft Diff changed-file review target guidance visible.'
);
assert.match(
  nextSteps,
  /`SKILL\.md`.*package resource.*发布前校验/s,
  'Next steps must document referenced resource validation.'
);
assert.match(
  nextSteps,
  /npm run lint -w @skill-hub\/shared.*npm run lint -w @skill-hub\/api.*npm run lint -w @skill-hub\/web/s,
  'Next steps must document package-scoped lint verification.'
);
assert.match(
  nextSteps,
  /资源.*同一套发布门禁/s,
  'Next steps must keep resource edits inside the same publish gate.'
);
assert.match(
  nextSteps,
  /`fileOrder` 和 `changedFiles` 已收窄为 `EditableSkillPackagePath\[\]`/s,
  'Next steps must keep editable DTO file list path narrowing visible.'
);
assert.match(
  nextSteps,
  /`SkillFileMap` 当前保持字符串键[\s\S]*legacy 或非法包路径[\s\S]*shared validation/,
  'Next steps must keep the string-keyed SkillFileMap migration boundary visible.'
);
assert.match(
  nextSteps,
  /写侧 request DTO.*`EditableSkillPackagePath`.*`ResourcePackagePath`/s,
  'Next steps must keep write-side request DTO path narrowing visible.'
);
assert.match(
  nextSteps,
  /资源路径守卫.*空资源名.*空路径段.*反斜杠.*`\.\.`/s,
  'Next steps must keep illegal resource path guard guidance visible.'
);
assert.match(
  nextSteps,
  /版本比较 response DTO.*`filePath`.*`EditableSkillPackagePath`/s,
  'Next steps must keep version comparison response path narrowing visible.'
);
assert.match(
  nextSteps,
  /后端 `VersionSnapshot` 已按 `EditableSkillPackagePath` 收窄键类型/s,
  'Next steps must keep backend version snapshot path narrowing visible.'
);
assert.match(
  nextSteps,
  /token、Access Policy 或多用户权限能力.*后续增强/s,
  'Next steps must keep token and Access Policy capability outside the minimal backend visible.'
);
assert.match(
  nextSteps,
  /Agent summary 的 `updatedAt`.*发布版本时间.*agent 只读 DTO/s,
  'Next steps must keep the agent summary timestamp boundary visible.'
);
assert.match(
  nextSteps,
  /Agent-readable `SKILL\.md`.*`hasAgentReadableSkillMarkdown`[\s\S]*不可解析、缺失 name \/ description 或缺失正文/s,
  'Next steps must keep the agent-readable SKILL.md shared helper boundary visible.'
);
assert.match(
  nextSteps,
  /Workspace Agent View 已展示 published read-only vs draft boundary/s,
  'Next steps must keep the published-vs-draft agent boundary visible.'
);
assert.match(
  nextSteps,
  /Workspace 顶栏已提供直达 Agent View 的入口[\s\S]*published read-only agent surface/s,
  'Next steps must keep the Workspace Agent View entry visible.'
);
assert.match(
  nextSteps,
  /Agent resource access 和默认执行标签也已集中在共享包/s,
  'Next steps must keep the shared agent resource access and default execution boundary visible.'
);
assert.match(
  nextSteps,
  /published Agent View 与 published resources 当前复用同一个 API service 投影/s,
  'Next steps must keep the shared published agent projection guidance visible.'
);
assert.match(
  nextSteps,
  /Skill 中心页头已显式保留新建 Skill 与导入文件包入口/s,
  'Next steps must keep the Skill Center create/import entry guidance visible.'
);
assert.equal(
  nextSteps.includes('Registry 页头'),
  false,
  'Next steps must not use Registry for the current Skill Center header.'
);
assert.equal(
  nextSteps.includes('Registry 选中'),
  false,
  'Next steps must not use Registry for the current selected Skill summary.'
);
assert.match(
  nextSteps,
  /回滚后的原当前版本必须继续作为历史快照可比较/s,
  'Next steps must keep rollback former-current snapshot guidance visible.'
);
assert.match(
  nextSteps,
  /Agent resource 展示行已在 Web 中围绕 `AgentResourceView` 集中格式化/s,
  'Next steps must keep the shared agent resource display helper guidance visible.'
);
assert.match(
  nextSteps,
  /`ToneStatusItem`.*Workspace workflow bar.*发布门禁 checklist/s,
  'Next steps must keep the shared tone status item shape visible.'
);
assert.match(
  nextSteps,
  /Standalone sharing capability 预览、token 管理和 Access Policy 控件已退出 MVP/s,
  'Next steps must keep standalone sharing capability previews, token management, and Access Policy controls outside MVP.'
);
assert.match(
  nextSteps,
  /npm run verify/,
  'Next steps must keep the delivery verification path visible.'
);
assert.match(
  nextSteps,
  /npm run smoke:local/,
  'Next steps must keep the local dev smoke verification path visible.'
);

const dockerRunbook = selfDocs['self_docs/docker-runbook.md'];
assert.match(
  dockerRunbook,
  /API_PORT=3102 WEB_PORT=5174 docker compose up/,
  'Docker runbook must document host port override usage.'
);
assert.match(
  dockerRunbook,
  /docker compose ps/,
  'Docker runbook must document container health visibility.'
);
assert.match(
  dockerRunbook,
  /agent 只读读取.*\/api\/agent\/skills/s,
  'Docker runbook must keep the agent read-only verification visible.'
);

const compose = readFileSync(join(root, 'docker-compose.yml'), 'utf8');
assert.match(compose, /^\s*api:/m, 'Docker compose must define the API service.');
assert.match(compose, /^\s*web:/m, 'Docker compose must define the web service.');
assert.match(
  compose,
  /\$\{API_PORT:-3000\}:3000/,
  'Docker compose must allow overriding the API host port.'
);
assert.match(
  compose,
  /\$\{WEB_PORT:-5173\}:80/,
  'Docker compose must allow overriding the web host port.'
);
assert.match(compose, /healthcheck:/, 'Docker compose must define container healthchecks.');
assert.match(compose, /api\/health/, 'API healthcheck must call the API health endpoint.');
assert.match(
  compose,
  /condition:\s*service_healthy/,
  'Web service must wait for the API healthcheck.'
);

const dockerIgnore = readFileSync(join(root, '.dockerignore'), 'utf8');
for (const ignoredBuildContextPath of [
  'node_modules',
  'apps/web/dist',
  'apps/api/dist',
  'packages/shared/dist',
  '.data',
  '.codex',
  '.playwright-cli',
  'output/playwright',
]) {
  assert.match(
    dockerIgnore,
    new RegExp(`(^|\\n)${ignoredBuildContextPath.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(\\n|$)`),
    `Docker build context must ignore ${ignoredBuildContextPath}.`
  );
}

console.log('structure smoke tests passed');
