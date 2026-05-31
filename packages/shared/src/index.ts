import YAML from 'yaml';

export const FILE_KINDS = ['skill', 'yaml', 'script', 'reference', 'asset'] as const;
export type FileKind = (typeof FILE_KINDS)[number];
export const RESOURCE_FILE_KINDS = ['script', 'reference', 'asset'] as const;
export type ResourceFileKind = (typeof RESOURCE_FILE_KINDS)[number];
export const AGENT_RESOURCE_ACCESS_LABELS = ['按需读取', '预览元数据', '受限'] as const;
export type AgentResourceAccess = (typeof AGENT_RESOURCE_ACCESS_LABELS)[number];
export const AGENT_RESOURCE_DEFAULT_EXECUTIONS = ['no', '-'] as const;
export type AgentResourceDefaultExecution = (typeof AGENT_RESOURCE_DEFAULT_EXECUTIONS)[number];
export const DRAFT_SOURCES = ['manual', 'assistant', 'imported'] as const;
export type DraftSource = (typeof DRAFT_SOURCES)[number];
export const ASSISTANT_MESSAGE_ROLES = ['user', 'assistant'] as const;
export type AssistantMessageRole = (typeof ASSISTANT_MESSAGE_ROLES)[number];
export const SKILL_LIFECYCLE_STATUSES = [
  'published',
  'draft',
  'blocked',
  'restricted',
  'deprecated',
] as const;
export type SkillLifecycleStatus = (typeof SKILL_LIFECYCLE_STATUSES)[number];
export const VALIDATION_SEVERITIES = ['good', 'warn', 'bad'] as const;
export type ValidationSeverity = (typeof VALIDATION_SEVERITIES)[number];
export const AGENT_ACCESS_MODES = ['readable', 'restricted', 'disabled'] as const;
export type AgentAccessMode = (typeof AGENT_ACCESS_MODES)[number];
export type DiffSource = DraftSource | 'snapshot' | '';
export const DIFF_LINE_KINDS = ['context', 'add', 'delete', 'modify'] as const;
export type DiffLineKind = (typeof DIFF_LINE_KINDS)[number];
export const AGENT_VERSION_LABELS = ['可读', '受限', '不可读'] as const;
export type AgentVersionLabel = (typeof AGENT_VERSION_LABELS)[number];
export const SKILL_VERSION_STATUSES = ['Current', 'Rollback', 'Deprecated'] as const;
export type SkillVersionStatus = (typeof SKILL_VERSION_STATUSES)[number];

export const AGENT_VERSION_LABEL_BY_ACCESS = {
  readable: '可读',
  restricted: '受限',
  disabled: '不可读',
} as const satisfies Record<AgentAccessMode, AgentVersionLabel>;

export function agentAccessToVersionLabel(access: AgentAccessMode): AgentVersionLabel {
  return AGENT_VERSION_LABEL_BY_ACCESS[access];
}

export function isAgentReadableAccess(access: AgentAccessMode): boolean {
  return access === 'readable';
}

export function isAgentRestrictedAccess(access: AgentAccessMode): boolean {
  return access === 'restricted';
}

export interface AgentSkillDiscovery {
  id: string;
  name: string;
  description: string;
  version: string;
  tags: string[];
  status: SkillLifecycleStatus;
  readable: true;
}

export interface UserConfirmationRequest {
  confirmed?: boolean;
}

export interface SkillFileState {
  kind: FileKind;
  published: string;
  draft: string;
  updatedAt: string;
  draftSource?: DraftSource;
}

// Keep file maps string-keyed so legacy or invalid package paths survive loading and validation can report them.
export type SkillFileMap = Record<string, SkillFileState>;

export interface SkillVersion {
  version: string;
  status: SkillVersionStatus;
  agent: AgentVersionLabel;
  note: string;
  publishedAt: string;
}

export interface ValidationIssue {
  type: ValidationSeverity;
  title: string;
  desc: string;
  file?: string;
}

export interface SkillSummary {
  id: string;
  name: string;
  description: string;
  tags: string[];
  status: SkillLifecycleStatus;
  publishedVersion: string;
  changedFiles: number;
  agentAccess: AgentAccessMode;
  updatedAt: string;
}

export interface AssistantMessage {
  role: AssistantMessageRole;
  text: string;
  at: string;
}

export interface AuditItem {
  type: ValidationSeverity;
  title: string;
  desc: string;
  at: string;
}

export interface SkillDto {
  summary: SkillSummary;
  files: SkillFileMap;
  fileOrder: EditableSkillPackagePath[];
  changedFiles: EditableSkillPackagePath[];
  resources: ResourcePackagePath[];
  versions: SkillVersion[];
  publishedVersion: string;
  rollbackTarget: string;
  validationRun: boolean;
  diffViewed: boolean;
  versionCompareViewed: boolean;
  validationIssues: ValidationIssue[];
  gateIssues: ValidationIssue[];
  canPublish: boolean;
  agentViewDraft: AgentView;
  agentViewPublished: AgentView;
  assistantMessages: AssistantMessage[];
  auditLog: AuditItem[];
}

export function hasDraftChanges(input: Pick<SkillDto, 'changedFiles'>): boolean {
  return input.changedFiles.length > 0;
}

export interface VersionTargetState {
  publishedVersion: string;
  rollbackTarget: string;
  versions: ReadonlyArray<Pick<SkillVersion, 'version'>>;
}

export interface VersionTargetLookup {
  targetVersion: string;
  versions: ReadonlyArray<Pick<SkillVersion, 'version'>>;
}

export interface HistoricalVersionTargetLookup extends VersionTargetLookup {
  publishedVersion: string;
}

export function isCurrentPublishedVersionTarget(input: {
  publishedVersion: string;
  targetVersion: string;
}): boolean {
  return input.targetVersion === input.publishedVersion;
}

export function isExistingVersionTarget(input: VersionTargetLookup): boolean {
  return input.versions.some(version => version.version === input.targetVersion);
}

export function isHistoricalVersionTarget(input: HistoricalVersionTargetLookup): boolean {
  return !isCurrentPublishedVersionTarget(input) && isExistingVersionTarget(input);
}

export function hasHistoricalVersionTarget(input: VersionTargetState): boolean {
  return isHistoricalVersionTarget({
    publishedVersion: input.publishedVersion,
    targetVersion: input.rollbackTarget,
    versions: input.versions,
  });
}

const SKILL_VERSION_PATTERN = /^\d+\.\d+\.\d+$/;

export function normalizeSkillVersionInput(version: string): string {
  return version.trim().replace(/^v/i, '');
}

export function isSkillVersion(version: string): boolean {
  return SKILL_VERSION_PATTERN.test(version);
}

export function nextPatchVersion(version: string): string {
  const [major = 0, minor = 0, patch = 0] = version.split('.').map(item => Number(item) || 0);
  return `${major}.${minor}.${patch + 1}`;
}

export function nextAvailablePatchVersion(
  version: string,
  existingVersions: ReadonlyArray<Pick<SkillVersion, 'version'>>
): string {
  const usedVersions = new Set(existingVersions.map(existing => existing.version));
  let candidate = nextPatchVersion(version);
  while (usedVersions.has(candidate)) {
    candidate = nextPatchVersion(candidate);
  }
  return candidate;
}

export interface VersionDiffResponse {
  skill: SkillDto;
  diff: DiffLine[];
  baseVersion: string;
  targetVersion: string;
  filePath: EditableSkillPackagePath;
}

export type NonEmptyArray<T> = [T, ...T[]];

export function isNonEmptyArray<T>(items: T[]): items is NonEmptyArray<T> {
  return items.length > 0;
}

export interface DraftDiffResponse {
  skill: SkillDto;
  diff: DiffLine[];
  baseVersion: string;
  targetVersion: 'draft';
  filePath: EditableSkillPackagePath;
}

export interface CreateSkillRequest {
  name?: string;
  description?: string;
  tags?: string[];
}

export type ImportSkillPackageFiles = Record<string, string>;

export interface ImportSkillPackageRequest {
  name?: string;
  description?: string;
  tags?: string[];
  files?: ImportSkillPackageFiles;
}

export interface SaveDraftFileRequest {
  path: EditableSkillPackagePath;
  content: string;
}

export interface MarkDiffReviewedRequest {
  filePath?: EditableSkillPackagePath;
}

export interface PublishSkillRequest extends UserConfirmationRequest {
  version?: string;
  note?: string;
}

export interface AssistantMessageRequest {
  message: string;
  focus?: boolean;
}

export interface AddResourceRequest {
  path?: ResourcePackagePath;
  content?: string;
}

export interface MoveResourceRequest {
  fromPath: ResourcePackagePath;
  toPath: ResourcePackagePath;
}

export interface DeleteResourceRequest {
  path: ResourcePackagePath;
}

export interface CompareVersionsRequest {
  targetVersion?: string;
  filePath?: EditableSkillPackagePath;
}

export interface RollbackSkillRequest extends UserConfirmationRequest {
  targetVersion?: string;
}

export const RESOURCE_DRAFT_STATES = ['clean', 'draft', 'new', 'deleted'] as const;
export type ResourceDraftState = (typeof RESOURCE_DRAFT_STATES)[number];

export interface AgentResourceView {
  path: ResourcePackagePath;
  kind: ResourceFileKind;
  access: AgentResourceAccess;
  defaultExecution: AgentResourceDefaultExecution;
  state: ResourceDraftState;
}

export const AGENT_VIEW_SOURCES = ['draft', 'published'] as const;
export type AgentViewSource = (typeof AGENT_VIEW_SOURCES)[number];

export interface AgentView {
  metadata: {
    name: string;
    description: string;
    version: string;
  };
  loadedOnTrigger: string;
  resources: AgentResourceView[];
  source: AgentViewSource;
  note: string;
}

export interface DiffLine {
  line: number;
  kind: DiffLineKind;
  baseLine?: number;
  targetLine?: number;
  base: string;
  target: string;
  changed: boolean;
  source: DiffSource;
}

export interface ParsedSkillMarkdown {
  valid: boolean;
  meta: SkillMarkdownMeta;
  body: string;
  errors: string[];
}

export type SkillMarkdownMeta = Record<string, string>;

export const CORE_FILE = 'SKILL.md';
export const OPENAI_AGENT_FILE = 'agents/openai.yaml';
export const RESOURCE_PACKAGE_DIRS = ['scripts/', 'references/', 'assets/'] as const;
export type ResourcePackageDir = (typeof RESOURCE_PACKAGE_DIRS)[number];
export type ResourcePackagePath = `${ResourcePackageDir}${string}`;
export type EditableSkillPackagePath =
  | typeof CORE_FILE
  | typeof OPENAI_AGENT_FILE
  | ResourcePackagePath;
export const RESOURCE_PACKAGE_KIND_BY_DIR = {
  'scripts/': 'script',
  'references/': 'reference',
  'assets/': 'asset',
} as const satisfies Record<ResourcePackageDir, ResourceFileKind>;
export const AGENT_RESOURCE_ACCESS_BY_KIND = {
  script: '受限',
  reference: '按需读取',
  asset: '预览元数据',
} as const satisfies Record<ResourceFileKind, AgentResourceAccess>;
export const AGENT_RESOURCE_DEFAULT_EXECUTION_BY_KIND = {
  script: 'no',
  reference: '-',
  asset: '-',
} as const satisfies Record<ResourceFileKind, AgentResourceDefaultExecution>;
export const RESOURCE_PACKAGE_DIR_LABEL = 'scripts/、references/ 或 assets/';
export const EDITABLE_PACKAGE_PATH_LABEL = `${CORE_FILE}、${OPENAI_AGENT_FILE}，或 ${RESOURCE_PACKAGE_DIR_LABEL} 下的资源`;
const RESOURCE_PATH_SEGMENT_PATTERN = '[A-Za-z0-9._~@+-]+';
const RESOURCE_PATH_DIR_PATTERN = RESOURCE_PACKAGE_DIRS.map(prefix =>
  escapeRegExp(prefix.slice(0, -1))
).join('|');
const MENTIONED_RESOURCE_PATH_PATTERN = new RegExp(
  `\\b(?:${RESOURCE_PATH_DIR_PATTERN})/${RESOURCE_PATH_SEGMENT_PATTERN}(?:/${RESOURCE_PATH_SEGMENT_PATTERN})*`,
  'g'
);
const TRAILING_RESOURCE_PUNCTUATION_PATTERN = /[.,;:!?]+$/;

export function isResourcePackagePath(path: string): path is ResourcePackagePath {
  return (
    !isIllegalPackagePath(path) && RESOURCE_PACKAGE_DIRS.some(prefix => path.startsWith(prefix))
  );
}

export function isEditableSkillPackagePath(path: string): path is EditableSkillPackagePath {
  return path === CORE_FILE || path === OPENAI_AGENT_FILE || isResourcePackagePath(path);
}

export function extractMentionedPackageResourcePaths(content: string): ResourcePackagePath[] {
  const matches = content.match(MENTIONED_RESOURCE_PATH_PATTERN);
  return Array.from(new Set((matches ?? []).map(normalizeMentionedResourcePath))).sort((a, b) =>
    a.localeCompare(b)
  );
}

function normalizeMentionedResourcePath(path: string): ResourcePackagePath {
  const normalized = path.replace(TRAILING_RESOURCE_PUNCTUATION_PATTERN, '');
  if (isResourcePackagePath(normalized)) return normalized;
  throw new Error(`Mentioned resource path ${path} is not in a resource package directory.`);
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function inferResourceFileKind(path: ResourcePackagePath): ResourceFileKind {
  const resourceDir = RESOURCE_PACKAGE_DIRS.find(prefix => path.startsWith(prefix));
  if (resourceDir) return RESOURCE_PACKAGE_KIND_BY_DIR[resourceDir];
  throw new Error(`Resource path ${path} is not in a resource package directory.`);
}

export function getAgentResourceAccess(kind: ResourceFileKind): AgentResourceAccess {
  return AGENT_RESOURCE_ACCESS_BY_KIND[kind];
}

export function getAgentResourceDefaultExecution(
  kind: ResourceFileKind
): AgentResourceDefaultExecution {
  return AGENT_RESOURCE_DEFAULT_EXECUTION_BY_KIND[kind];
}

export function inferFileKind(path: string): FileKind {
  if (path === CORE_FILE) return 'skill';
  if (isResourcePackagePath(path)) return inferResourceFileKind(path);
  if (path.endsWith('.yaml') || path.endsWith('.yml')) return 'yaml';
  return 'reference';
}

export function createSkillMarkdown(name: string, description: string): string {
  const frontmatter = stringifyYamlBlock({ name, description });
  return `---\n${frontmatter}\n---\n\n# ${name}\n\nUse this skill when the task matches the description above.\n\n## Workflow\n1. Identify whether this skill should be used.\n2. Read references only when needed.\n3. Produce a concise and verifiable result.`;
}

export function createOpenAiMetadata(name: string, description: string): string {
  return stringifyYamlBlock({
    interface: {
      display_name: name,
      short_description: description,
      default_prompt: `Use ${name} when appropriate.`,
    },
  });
}

function stringifyYamlBlock(value: unknown): string {
  return YAML.stringify(value).trimEnd();
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

export function parseSkillMarkdown(content: string): ParsedSkillMarkdown {
  const match = content.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/);
  if (!match) {
    return {
      valid: false,
      meta: {},
      body: content.trim(),
      errors: ['SKILL.md must start with YAML frontmatter wrapped by ---'],
    };
  }

  try {
    const parsed = YAML.parse(match[1]);
    const meta: SkillMarkdownMeta = {};
    const errors: string[] = [];
    if (!isRecord(parsed)) {
      errors.push('SKILL.md frontmatter must be a YAML object');
    } else {
      for (const [key, value] of Object.entries(parsed)) {
        const normalized = normalizeSkillMarkdownMetaValue(value);
        if (normalized !== undefined) {
          meta[key] = normalized;
          continue;
        }
        if (isCoreSkillMarkdownMetaKey(key)) {
          errors.push(`SKILL.md frontmatter field ${key} must be a scalar value`);
        }
      }
    }

    return {
      valid: errors.length === 0,
      meta,
      body: match[2].trim(),
      errors,
    };
  } catch (error) {
    return {
      valid: false,
      meta: {},
      body: match[2].trim(),
      errors: [error instanceof Error ? error.message : 'Invalid YAML frontmatter'],
    };
  }
}

function isCoreSkillMarkdownMetaKey(key: string): key is 'name' | 'description' {
  return key === 'name' || key === 'description';
}

function normalizeSkillMarkdownMetaValue(value: unknown): string | undefined {
  if (value === undefined || value === null) return '';
  if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') {
    return String(value).trim();
  }
  return undefined;
}

export function hasAgentReadableSkillMarkdown(content: string): boolean {
  const parsed = parseSkillMarkdown(content);
  return parsed.valid && Boolean(parsed.meta.name && parsed.meta.description && parsed.body);
}

export function updateSkillMarkdownMeta(content: string, updates: SkillMarkdownMeta): string {
  const match = content.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/);
  if (!match) return content;

  try {
    const parsed = YAML.parse(match[1]);
    if (!isRecord(parsed)) return content;

    const body = match[2] ?? '';
    const separator = body.startsWith('\n') ? '' : '\n';
    const nextMeta = {
      ...parsed,
      ...updates,
    };
    return `---\n${stringifyYamlBlock(nextMeta)}\n---\n${separator}${body}`;
  } catch {
    return content;
  }
}

export function isIllegalPackagePath(path: string): boolean {
  return (
    !path ||
    path.startsWith('/') ||
    path.includes('\\') ||
    path.includes('..') ||
    path.split('/').some(segment => segment.trim() === '')
  );
}

export function getChangedFiles(files: SkillFileMap): EditableSkillPackagePath[] {
  return Object.keys(files)
    .sort()
    .filter(
      (path): path is EditableSkillPackagePath =>
        isEditableSkillPackagePath(path) && files[path].draft !== files[path].published
    );
}

export function hasDraftFileChanges(files: SkillFileMap): boolean {
  return getChangedFiles(files).length > 0;
}

export function getResourceFiles(files: SkillFileMap): ResourcePackagePath[] {
  return Object.keys(files).sort().filter(isResourcePackagePath);
}

export function getResourceDraftState(file: SkillFileState): ResourceDraftState {
  const hasPublished = file.published.trim() !== '';
  const hasDraft = file.draft.trim() !== '';
  if (!hasPublished && hasDraft) return 'new';
  if (hasPublished && !hasDraft) return 'deleted';
  if (file.draft !== file.published) return 'draft';
  return 'clean';
}

export function validateSkillPackage(files: SkillFileMap): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  const paths = Object.keys(files);

  for (const path of paths) {
    if (isIllegalPackagePath(path)) {
      issues.push({
        type: 'bad',
        title: '非法文件路径',
        desc: `${path} 不能包含空段、反斜杠、绝对路径或 ..。`,
        file: path,
      });
    } else if (!isEditableSkillPackagePath(path)) {
      issues.push({
        type: 'bad',
        title: '文件不在 Skill 包边界',
        desc: `${path} 不属于 ${EDITABLE_PACKAGE_PATH_LABEL}。`,
        file: path,
      });
    }
  }

  if (!files[CORE_FILE]) {
    issues.push({
      type: 'bad',
      title: '缺少 SKILL.md',
      desc: 'Skill 文件包必须包含核心事实来源 SKILL.md。',
      file: CORE_FILE,
    });
    return issues;
  }

  const skill = parseSkillMarkdown(files[CORE_FILE].draft);
  if (!skill.valid) {
    issues.push({
      type: 'bad',
      title: 'frontmatter 格式错误',
      desc: '`SKILL.md` 必须使用 --- 包裹合法 YAML frontmatter。',
      file: CORE_FILE,
    });
  } else {
    issues.push({
      type: 'good',
      title: 'frontmatter 合法',
      desc: '`SKILL.md` 的 YAML frontmatter 可解析。',
      file: CORE_FILE,
    });
  }

  if (!skill.meta.name) {
    issues.push({
      type: 'bad',
      title: '缺少 name',
      desc: 'Always Visible Metadata 不完整，agent 无法稳定判断 Skill 身份。',
      file: CORE_FILE,
    });
  }

  if (!skill.meta.description) {
    issues.push({
      type: 'bad',
      title: '缺少 description',
      desc: 'agent 无法判断触发范围，发布必须阻断。',
      file: CORE_FILE,
    });
  }

  if (!skill.body) {
    issues.push({
      type: 'bad',
      title: '正文为空',
      desc: 'Loaded On Trigger 没有内容，Skill 触发后无法加载有效说明。',
      file: CORE_FILE,
    });
  }

  for (const path of extractMentionedPackageResourcePaths(files[CORE_FILE].draft)) {
    if (!files[path]?.draft.trim()) {
      issues.push({
        type: 'bad',
        title: '引用资源不存在',
        desc: `SKILL.md 提到了 ${path}，但该资源不在草稿文件包中或已被删除。`,
        file: CORE_FILE,
      });
    }
  }

  const resourcePaths = getResourceFiles(files);
  for (const path of resourcePaths) {
    if (inferResourceFileKind(path) === 'script') {
      issues.push({
        type: 'warn',
        title: '脚本默认不执行',
        desc: `${path} 只作为文件包资源管理，执行需要额外授权。`,
        file: path,
      });
    }
  }

  if (resourcePaths.some(path => path.startsWith('references/'))) {
    const referenced = resourcePaths
      .filter(path => path.startsWith('references/'))
      .some(path => files[CORE_FILE].draft.includes(path));
    issues.push(
      referenced
        ? {
            type: 'good',
            title: '参考资料读取边界已声明',
            desc: '`SKILL.md` 中包含参考资料读取提示。',
            file: CORE_FILE,
          }
        : {
            type: 'warn',
            title: '参考资料未在正文声明读取条件',
            desc: '建议说明 agent 何时按需读取 references/ 下的资料。',
            file: CORE_FILE,
          }
    );
  }

  return issues;
}

export function hasBlockingIssues(issues: ValidationIssue[]): boolean {
  return issues.some(issue => issue.type === 'bad');
}

export function buildAgentView(
  files: SkillFileMap,
  version: string,
  source: AgentViewSource
): AgentView {
  const content = files[CORE_FILE]?.[source] ?? '';
  const parsed = parseSkillMarkdown(content);
  const resources = getResourceFiles(files)
    .filter(path => source === 'draft' || files[path].published.trim() !== '')
    .map<AgentResourceView>(path => {
      const file = files[path];
      const kind = inferResourceFileKind(path);
      const changed = file.draft !== file.published;
      return {
        path,
        kind,
        access: getAgentResourceAccess(kind),
        defaultExecution: getAgentResourceDefaultExecution(kind),
        state: source === 'draft' && changed ? getResourceDraftState(file) : 'clean',
      };
    });

  return {
    metadata: {
      name: parsed.meta.name ?? '',
      description: parsed.meta.description ?? '',
      version,
    },
    loadedOnTrigger: parsed.body,
    resources,
    source,
    note:
      source === 'draft'
        ? '草稿预览用于发布前审查，发布后才对 agent 生效。'
        : '这是当前发布指针对 agent 生效的只读视图。',
  };
}

export function diffText(
  base: string,
  target: string,
  sourceResolver?: (lineIndex: number, changed: boolean) => DiffSource
): DiffLine[] {
  const baseLines = splitDiffLines(base);
  const targetLines = splitDiffLines(target);
  const ops = buildLineDiffOps(baseLines, targetLines);
  const rows: DiffLine[] = [];

  for (let index = 0; index < ops.length; index += 1) {
    const op = ops[index];
    if (op.kind === 'context') {
      rows.push({
        line: rows.length + 1,
        kind: 'context',
        baseLine: op.baseLine,
        targetLine: op.targetLine,
        base: op.text,
        target: op.text,
        changed: false,
        source: sourceResolver?.(op.targetLine - 1, false) ?? '',
      });
      continue;
    }

    const deletes: Array<Extract<DiffOp, { kind: 'delete' }>> = [];
    const adds: Array<Extract<DiffOp, { kind: 'add' }>> = [];
    while (index < ops.length && ops[index].kind !== 'context') {
      const changedOp = ops[index];
      if (changedOp.kind === 'delete') deletes.push(changedOp);
      if (changedOp.kind === 'add') adds.push(changedOp);
      index += 1;
    }
    index -= 1;

    const rowCount = Math.max(deletes.length, adds.length);
    for (let rowIndex = 0; rowIndex < rowCount; rowIndex += 1) {
      const deleted = deletes[rowIndex];
      const added = adds[rowIndex];
      const sourceLine = added?.targetLine ?? deleted?.baseLine ?? 1;
      rows.push({
        line: rows.length + 1,
        kind: deleted && added ? 'modify' : deleted ? 'delete' : 'add',
        baseLine: deleted?.baseLine,
        targetLine: added?.targetLine,
        base: deleted?.text ?? '',
        target: added?.text ?? '',
        changed: true,
        source: sourceResolver?.(sourceLine - 1, true) ?? '',
      });
    }
  }

  return rows;
}

type DiffOp =
  | { kind: 'context'; text: string; baseLine: number; targetLine: number }
  | { kind: 'delete'; text: string; baseLine: number }
  | { kind: 'add'; text: string; targetLine: number };

function splitDiffLines(text: string): string[] {
  return text === '' ? [] : text.split('\n');
}

function buildLineDiffOps(baseLines: string[], targetLines: string[]): DiffOp[] {
  const lcs = buildLcsTable(baseLines, targetLines);
  const ops: DiffOp[] = [];
  let baseIndex = 0;
  let targetIndex = 0;

  while (baseIndex < baseLines.length && targetIndex < targetLines.length) {
    if (baseLines[baseIndex] === targetLines[targetIndex]) {
      ops.push({
        kind: 'context',
        text: baseLines[baseIndex],
        baseLine: baseIndex + 1,
        targetLine: targetIndex + 1,
      });
      baseIndex += 1;
      targetIndex += 1;
    } else if (lcs[baseIndex + 1][targetIndex] >= lcs[baseIndex][targetIndex + 1]) {
      ops.push({ kind: 'delete', text: baseLines[baseIndex], baseLine: baseIndex + 1 });
      baseIndex += 1;
    } else {
      ops.push({ kind: 'add', text: targetLines[targetIndex], targetLine: targetIndex + 1 });
      targetIndex += 1;
    }
  }

  while (baseIndex < baseLines.length) {
    ops.push({ kind: 'delete', text: baseLines[baseIndex], baseLine: baseIndex + 1 });
    baseIndex += 1;
  }

  while (targetIndex < targetLines.length) {
    ops.push({ kind: 'add', text: targetLines[targetIndex], targetLine: targetIndex + 1 });
    targetIndex += 1;
  }

  return ops;
}

function buildLcsTable(baseLines: string[], targetLines: string[]): number[][] {
  const table = Array.from({ length: baseLines.length + 1 }, () =>
    Array<number>(targetLines.length + 1).fill(0)
  );

  for (let baseIndex = baseLines.length - 1; baseIndex >= 0; baseIndex -= 1) {
    for (let targetIndex = targetLines.length - 1; targetIndex >= 0; targetIndex -= 1) {
      table[baseIndex][targetIndex] =
        baseLines[baseIndex] === targetLines[targetIndex]
          ? table[baseIndex + 1][targetIndex + 1] + 1
          : Math.max(table[baseIndex + 1][targetIndex], table[baseIndex][targetIndex + 1]);
    }
  }

  return table;
}
