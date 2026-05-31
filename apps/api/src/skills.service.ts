import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import {
  AGENT_ACCESS_MODES,
  AGENT_VERSION_LABELS,
  type AgentAccessMode,
  agentAccessToVersionLabel,
  type AgentResourceView,
  type AgentSkillDiscovery,
  type AgentView,
  ASSISTANT_MESSAGE_ROLES,
  type AssistantMessage,
  type AuditItem,
  buildAgentView,
  CORE_FILE,
  createOpenAiMetadata,
  createSkillMarkdown,
  type CreateSkillRequest,
  diffText,
  DRAFT_SOURCES,
  type DraftDiffResponse,
  type DraftSource,
  EDITABLE_PACKAGE_PATH_LABEL,
  type EditableSkillPackagePath,
  FILE_KINDS,
  getChangedFiles,
  getResourceFiles,
  hasAgentReadableSkillMarkdown,
  hasBlockingIssues,
  hasDraftChanges,
  hasDraftFileChanges,
  hasHistoricalVersionTarget,
  type ImportSkillPackageRequest,
  inferFileKind,
  isAgentReadableAccess,
  isCurrentPublishedVersionTarget,
  isEditableSkillPackagePath,
  isExistingVersionTarget,
  isIllegalPackagePath,
  isNonEmptyArray,
  isRecord,
  isResourcePackagePath,
  isSkillVersion,
  nextAvailablePatchVersion,
  type NonEmptyArray,
  normalizeSkillVersionInput,
  OPENAI_AGENT_FILE,
  parseSkillMarkdown,
  RESOURCE_PACKAGE_DIR_LABEL,
  type ResourcePackagePath,
  SKILL_VERSION_STATUSES,
  type SkillDto,
  type SkillFileMap,
  type SkillFileState,
  type SkillLifecycleStatus,
  type SkillSummary,
  type SkillVersion,
  updateSkillMarkdownMeta,
  validateSkillPackage,
  VALIDATION_SEVERITIES,
  type ValidationIssue,
  type ValidationSeverity,
  type VersionDiffResponse,
} from '@skill-hub/shared';

import {
  type DataStore,
  type SkillRecord,
  SkillsRepository,
  type SkillStatusOverride,
  type VersionSnapshot,
  type VersionSnapshotMap,
} from './skills.repository';

type ChangedDraftFiles = NonEmptyArray<EditableSkillPackagePath>;
type AssistantMessageOptions = Readonly<{
  focus?: unknown;
}>;

const SKILL_STATUS_OVERRIDES = [
  'blocked',
  'restricted',
  'deprecated',
] as const satisfies readonly SkillStatusOverride[];

const SHUFFLE_REFERENCE_PATH: ResourcePackagePath = 'references/shuffle.md';
const SHUFFLE_REFERENCE_TRIGGER_LINE = `Read ${SHUFFLE_REFERENCE_PATH} when shuffle size, spill, or skew is the main bottleneck.`;
const ASSISTANT_SHUFFLE_REFERENCE_DRAFT =
  '# Shuffle Reference\n\nUse this reference when shuffle size, spill, or skew is the main bottleneck.';

@Injectable()
export class SkillsService {
  private readonly repository: SkillsRepository;
  private store: DataStore;

  constructor(repository?: SkillsRepository) {
    this.repository = repository ?? new SkillsRepository();
    this.store = this.repository.loadStore(
      value => this.normalizeStore(value),
      () => this.seedStore()
    );
  }

  list(filters: { draftOnly?: boolean; agentReadable?: boolean }): SkillSummary[] {
    return this.store.skills
      .map(skill => this.toSummary(skill))
      .filter(summary => !filters.draftOnly || summary.changedFiles > 0)
      .filter(summary => !filters.agentReadable || isAgentReadableAccess(summary.agentAccess));
  }

  createSkill(input: unknown = {}): SkillDto {
    const body = this.requireRecord<CreateSkillRequest>(input, 'Skill 创建请求');
    const name = this.normalizeName(this.optionalString(body.name, 'Skill name') ?? 'new-skill');
    const description =
      this.optionalString(body.description, 'Skill description')?.trim() ||
      'Describe when this skill should be used.';
    const tags = this.optionalStringArray(body.tags, '标签');
    const id = this.uniqueId(name);
    const now = new Date().toISOString();
    const files: SkillFileMap = {
      [CORE_FILE]: {
        kind: 'skill',
        published: '',
        draft: createSkillMarkdown(name, description),
        updatedAt: now,
        draftSource: 'manual',
      },
      [OPENAI_AGENT_FILE]: {
        kind: 'yaml',
        published: '',
        draft: createOpenAiMetadata(name, description),
        updatedAt: now,
        draftSource: 'manual',
      },
    };

    const record: SkillRecord = {
      id,
      tags: tags?.length ? tags : ['draft'],
      agentAccess: 'readable',
      updatedAt: now,
      publishedVersion: '0.0.0',
      rollbackTarget: '0.0.0',
      files,
      versions: [],
      versionSnapshots: {},
      validationRun: false,
      diffViewed: false,
      versionCompareViewed: false,
      assistantMessages: [
        this.message('assistant', '已创建 Skill 草稿。发布前仍需查看 Diff、运行校验并由用户确认。'),
      ],
      auditLog: [this.audit('warn', '创建草稿', '用户创建了新的 Skill 草稿，尚未发布。')],
    };

    this.store.skills.unshift(record);
    this.persist();
    return this.toDto(record);
  }

  importSkillPackage(input: unknown = {}): SkillDto {
    const body = this.requireRecord<ImportSkillPackageRequest>(input, 'Skill 文件包导入请求');
    const rawFiles = this.requireRecord<Record<string, unknown>>(body.files, '导入文件列表');
    const importedEntries: Array<readonly [EditableSkillPackagePath, string]> = [];
    const importedPaths = new Set<EditableSkillPackagePath>();
    for (const [rawPath, content] of Object.entries(rawFiles)) {
      const trimmedPath = rawPath.trim();
      if (!trimmedPath) continue;
      const normalizedPath = this.normalizeEditableFilePath(trimmedPath);
      if (importedPaths.has(normalizedPath)) {
        throw new BadRequestException(`导入文件 ${normalizedPath} 重复。`);
      }
      importedPaths.add(normalizedPath);
      importedEntries.push([normalizedPath, this.requireString(content, `导入文件 ${rawPath}`)]);
    }

    if (importedEntries.length === 0) {
      throw new BadRequestException('导入文件包至少需要包含一个文件。');
    }

    const importedCore = importedEntries.find(([path]) => path === CORE_FILE)?.[1];
    const parsedCore = importedCore ? parseSkillMarkdown(importedCore) : undefined;
    const name = this.normalizeName(
      parsedCore?.meta.name || this.optionalString(body.name, 'Skill name') || 'imported-skill'
    );
    const description =
      parsedCore?.meta.description ||
      this.optionalString(body.description, 'Skill description')?.trim() ||
      'Imported Skill package needs a trigger description.';
    const tags = this.optionalStringArray(body.tags, '标签');
    const now = new Date().toISOString();
    const files: SkillFileMap = Object.fromEntries(
      importedEntries.map(([path, content]) => [
        path,
        {
          kind: inferFileKind(path),
          published: '',
          draft: content,
          updatedAt: now,
          draftSource: 'imported' as const,
        },
      ])
    );

    if (!files[CORE_FILE]) {
      files[CORE_FILE] = {
        kind: 'skill',
        published: '',
        draft: `# Imported package repair needed\n\nExpected trigger description: ${description}\n\nThis import did not include SKILL.md. Add YAML frontmatter with name and description before publishing.`,
        updatedAt: now,
        draftSource: 'imported',
      };
    }

    const record: SkillRecord = {
      id: this.uniqueId(name),
      tags: tags?.length ? tags : ['imported'],
      agentAccess: 'readable',
      updatedAt: now,
      publishedVersion: '0.0.0',
      rollbackTarget: '0.0.0',
      files,
      versions: [],
      versionSnapshots: {},
      validationRun: false,
      diffViewed: false,
      versionCompareViewed: false,
      assistantMessages: [
        this.message('assistant', '文件包已导入草稿。发布前仍需查看 Diff、运行校验并由用户确认。'),
      ],
      auditLog: [this.audit('warn', '导入文件包草稿', '导入内容只写入草稿，尚未创建已发布版本。')],
    };

    this.store.skills.unshift(record);
    this.persist();
    return this.toDto(record);
  }

  getSkill(id: string): SkillDto {
    return this.toDto(this.requireSkill(id));
  }

  saveDraftFile(id: string, path: unknown, content: unknown): SkillDto {
    const skill = this.requireSkill(id);
    const normalized = this.normalizeEditableFilePath(path);
    const draftContent = this.requireString(content, '文件内容');
    const existing = skill.files[normalized];
    if (existing?.draft === draftContent) {
      if (existing.draft === existing.published && existing.draftSource) {
        existing.draftSource = undefined;
        this.persist();
      }
      return this.toDto(skill);
    }
    const now = new Date().toISOString();
    const publishedContent = existing?.published ?? '';
    skill.files[normalized] = {
      kind: existing?.kind ?? inferFileKind(normalized),
      published: publishedContent,
      draft: draftContent,
      updatedAt: now,
      draftSource: draftContent === publishedContent ? undefined : 'manual',
    };
    skill.updatedAt = now;
    this.invalidatePublishGateEvidence(skill);
    skill.auditLog.unshift(this.audit('good', '保存草稿', `用户保存 ${normalized} 到草稿。`));
    this.persist();
    return this.toDto(skill);
  }

  markDiffReviewed(id: string, filePath?: unknown): SkillDto {
    const skill = this.requireSkill(id);
    const changedFiles = this.requireChangedDraftFiles(skill, '审查');
    const reviewedFile =
      filePath === undefined ? changedFiles[0] : this.normalizeEditableFilePath(filePath);
    if (!changedFiles.includes(reviewedFile)) {
      throw new BadRequestException(`Diff 审查文件 ${reviewedFile} 没有草稿变更。`);
    }
    skill.diffViewed = true;
    skill.auditLog.unshift(
      this.audit('good', '查看 Diff', `用户审查了 ${reviewedFile} 的 draft vs published 差异。`)
    );
    this.persist();
    return this.toDto(skill);
  }

  compareDraft(id: string, filePath?: unknown): DraftDiffResponse {
    const skill = this.requireSkill(id);
    const changedFiles = this.requireChangedDraftFiles(skill, '比较');

    const path =
      filePath === undefined ? changedFiles[0] : this.normalizeEditableFilePath(filePath);
    const file = skill.files[path];
    if (!file) {
      throw new BadRequestException(`草稿比较文件 ${path} 不存在于当前文件包。`);
    }
    if (!changedFiles.includes(path)) {
      throw new BadRequestException(`草稿比较文件 ${path} 没有草稿变更。`);
    }

    return {
      skill: this.toDto(skill),
      diff: diffText(file.published, file.draft, (_line, changed) =>
        changed ? (file.draftSource ?? 'manual') : ''
      ),
      baseVersion: skill.publishedVersion,
      targetVersion: 'draft',
      filePath: path,
    };
  }

  validateDraft(id: string): SkillDto {
    const skill = this.requireSkill(id);
    skill.validationRun = true;
    const issues = validateSkillPackage(skill.files);
    const hasBlocking = hasBlockingIssues(issues);
    skill.auditLog.unshift(
      this.audit(
        hasBlocking ? 'bad' : 'good',
        '运行校验',
        hasBlocking ? '校验存在发布阻断。' : '校验通过。'
      )
    );
    this.persist();
    return this.toDto(skill);
  }

  publish(id: string, requestedVersion?: unknown, note?: unknown, confirmed = false): SkillDto {
    const skill = this.requireSkill(id);
    this.requireUserConfirmation(confirmed, '发布');
    const validationIssues = validateSkillPackage(skill.files);
    const gateIssues = this.getGateIssues(skill, validationIssues);
    if (hasBlockingIssues(gateIssues)) {
      throw new BadRequestException({
        message: '发布门禁未通过，请先查看 Diff、运行校验并修复阻断错误。',
        issues: gateIssues,
      });
    }

    const version = this.nextVersion(skill, requestedVersion);
    const releaseNote = this.optionalString(note, '发布说明')?.trim() || '发布草稿';
    const now = new Date().toISOString();
    for (const path of this.fileOrder(skill)) {
      skill.files[path].published = skill.files[path].draft;
      skill.files[path].updatedAt = now;
      skill.files[path].draftSource = undefined;
    }
    this.pruneEmptyResources(skill);

    skill.versionSnapshots[version] = this.snapshotPublished(skill.files);
    skill.versions.forEach(item => {
      if (item.status === 'Current') item.status = 'Rollback';
    });
    skill.versions.unshift({
      version,
      status: 'Current',
      agent: agentAccessToVersionLabel(this.effectiveAgentAccess(skill)),
      note: releaseNote,
      publishedAt: now,
    });
    skill.publishedVersion = version;
    skill.rollbackTarget = this.findRollbackTarget(skill);
    this.invalidatePublishGateEvidence(skill);
    skill.versionCompareViewed = false;
    skill.updatedAt = now;
    skill.auditLog.unshift(
      this.audit('good', `发布 v${version}`, '发布创建新的不可变版本并更新当前发布指针。')
    );
    this.persist();
    return this.toDto(skill);
  }

  assistantMessage(id: string, message: unknown, options: AssistantMessageOptions = {}): SkillDto {
    const skill = this.requireSkill(id);
    const text = this.requireString(message, '助手消息').trim();
    if (!text) return this.toDto(skill);
    const assistantOptions = this.requireRecord<AssistantMessageOptions>(options, '助手选项');
    const focusMode = this.optionalBoolean(assistantOptions.focus, '助手 focus') ?? false;

    skill.assistantMessages.push(this.message('user', text));
    if (focusMode) {
      skill.assistantMessages.push(
        this.message(
          'assistant',
          `聚焦建议：可以把本次草稿整理为发布说明，但我不会写入草稿、发布版本或重置 Diff / 校验证据。`
        )
      );
      skill.updatedAt = new Date().toISOString();
      skill.auditLog.unshift(
        this.audit('good', '助手聚焦建议', '助手聚焦只生成建议，未修改草稿。')
      );
      this.persist();
      return this.toDto(skill);
    }

    const skillFile = skill.files[CORE_FILE];
    if (!skillFile) throw new BadRequestException('SKILL.md does not exist');

    const originalDraft = skillFile.draft;
    let assistantChangedPackage = false;
    const lowerText = text.toLowerCase();
    if (text.includes('慢任务') || lowerText.includes('slow')) {
      const nextDraft = updateSkillMarkdownMeta(skillFile.draft, {
        description:
          'Diagnose Spark slow jobs with shuffle, spill, skew, cache, and memory guidance.',
      });
      if (nextDraft !== skillFile.draft) {
        skillFile.draft = nextDraft;
        skillFile.draftSource = 'assistant';
        assistantChangedPackage = true;
        skill.assistantMessages.push(
          this.message('assistant', '已把触发范围收窄到 Spark 慢任务性能排查，变更已写入草稿。')
        );
      } else {
        skill.assistantMessages.push(
          this.message(
            'assistant',
            '当前触发范围已经覆盖 Spark 慢任务性能排查，未产生新的草稿改动。'
          )
        );
      }
    } else if (text.includes('引用') || lowerText.includes('shuffle') || text.includes('校验')) {
      let coreFileChanged = false;
      if (!skillFile.draft.includes(SHUFFLE_REFERENCE_PATH)) {
        skillFile.draft += `\n\n${SHUFFLE_REFERENCE_TRIGGER_LINE}`;
        skillFile.draftSource = 'assistant';
        assistantChangedPackage = true;
        coreFileChanged = true;
      }
      const resourceChanged = this.ensureAssistantShuffleReferenceResource(skill);
      assistantChangedPackage = resourceChanged || assistantChangedPackage;
      skill.assistantMessages.push(
        this.message(
          'assistant',
          coreFileChanged || resourceChanged
            ? `已把 ${SHUFFLE_REFERENCE_PATH} 的读取条件写入草稿。请查看 Diff 并重新运行校验。`
            : `${SHUFFLE_REFERENCE_PATH} 的读取条件和资源草稿已存在，未产生新的草稿改动。`
        )
      );
    } else if (text.includes('发布说明')) {
      skill.assistantMessages.push(
        this.message(
          'assistant',
          `建议发布说明：收窄触发范围，补充 Spark 慢任务诊断步骤，并明确 ${SHUFFLE_REFERENCE_PATH} 的按需读取条件。`
        )
      );
    } else {
      skill.assistantMessages.push(
        this.message(
          'assistant',
          '我会把修改建议写入草稿，不会影响已发布版本。发布前仍需要 Diff、校验和用户确认。'
        )
      );
    }

    skill.updatedAt = new Date().toISOString();
    const coreDraftChanged = skillFile.draft !== originalDraft;
    if (assistantChangedPackage || coreDraftChanged) {
      if (coreDraftChanged) {
        skillFile.updatedAt = skill.updatedAt;
      }
      this.invalidatePublishGateEvidence(skill);
      skill.auditLog.unshift(
        this.audit('warn', '助手建议修改', '平台助手修改了草稿，等待用户审查 Diff。')
      );
    } else {
      skill.auditLog.unshift(
        this.audit('good', '助手回复', '平台助手给出建议，尚未改变草稿内容。')
      );
    }
    this.persist();
    return this.toDto(skill);
  }

  addResource(id: string, path?: unknown, content?: unknown): SkillDto {
    const skill = this.requireSkill(id);
    const requestedPath =
      path === undefined
        ? this.uniqueResourcePath(skill, 'references/new-diagnosis-note.md')
        : path;
    const normalized = this.normalizeResourcePath(requestedPath);
    if (skill.files[normalized]) {
      throw new BadRequestException(`资源 ${normalized} 已存在。`);
    }

    const draftContent =
      content === undefined
        ? '# New Diagnosis Note\n\nUse this reference only when the user asks for deeper Skill-specific diagnosis details.'
        : this.requireString(content, '资源内容');
    const now = new Date().toISOString();
    skill.files[normalized] = {
      kind: inferFileKind(normalized),
      published: '',
      draft: draftContent,
      updatedAt: now,
      draftSource: 'manual',
    };
    skill.updatedAt = now;
    this.invalidatePublishGateEvidence(skill);
    skill.auditLog.unshift(
      this.audit('good', '新增资源草稿', `${normalized} 已加入 Skill 文件包草稿。`)
    );
    this.persist();
    return this.toDto(skill);
  }

  moveResource(id: string, fromPath: unknown, toPath: unknown): SkillDto {
    const skill = this.requireSkill(id);
    const from = this.normalizeResourcePath(fromPath);
    const to = this.normalizeResourcePath(toPath);
    if (from === to) return this.toDto(skill);

    const existing = skill.files[from];
    if (!existing) throw new BadRequestException(`资源 ${from} 不存在。`);
    if (skill.files[to]) throw new BadRequestException(`目标路径 ${to} 已存在。`);

    const now = new Date().toISOString();
    if (existing.published.trim()) {
      skill.files[from] = {
        ...existing,
        draft: '',
        updatedAt: now,
        draftSource: 'manual',
      };
      skill.files[to] = {
        kind: inferFileKind(to),
        published: '',
        draft: existing.draft,
        updatedAt: now,
        draftSource: 'manual',
      };
    } else {
      delete skill.files[from];
      skill.files[to] = {
        ...existing,
        kind: inferFileKind(to),
        updatedAt: now,
        draftSource: 'manual',
      };
    }

    skill.updatedAt = now;
    this.invalidatePublishGateEvidence(skill);
    skill.auditLog.unshift(
      this.audit('warn', '移动资源草稿', `${from} 将移动到 ${to}，发布后才对 agent 生效。`)
    );
    this.persist();
    return this.toDto(skill);
  }

  deleteResource(id: string, path: unknown): SkillDto {
    const skill = this.requireSkill(id);
    const normalized = this.normalizeResourcePath(path);
    const existing = skill.files[normalized];
    if (!existing) throw new BadRequestException(`资源 ${normalized} 不存在。`);

    const now = new Date().toISOString();
    if (existing.published.trim()) {
      skill.files[normalized] = {
        ...existing,
        draft: '',
        updatedAt: now,
        draftSource: 'manual',
      };
    } else {
      delete skill.files[normalized];
    }

    skill.updatedAt = now;
    this.invalidatePublishGateEvidence(skill);
    skill.auditLog.unshift(
      this.audit('warn', '删除资源草稿', `${normalized} 已进入删除草稿，发布前仍可在 Diff 中审查。`)
    );
    this.persist();
    return this.toDto(skill);
  }

  compareVersions(id: string, targetVersion?: unknown, filePath?: unknown): VersionDiffResponse {
    const skill = this.requireSkill(id);
    const target = this.optionalString(targetVersion, '目标版本') || this.findRollbackTarget(skill);
    this.requireHistoricalVersionTarget(skill, target, '版本比较目标');
    const path = filePath === undefined ? CORE_FILE : this.normalizeEditableFilePath(filePath);
    const currentSnapshot = skill.versionSnapshots[skill.publishedVersion] ?? {};
    const targetSnapshot = skill.versionSnapshots[target];
    if (!targetSnapshot) {
      throw new BadRequestException(`找不到目标版本 v${target}。`);
    }
    const pathExistsInPublishedVersion =
      this.hasSnapshotPath(currentSnapshot, path) || Boolean(skill.files[path]?.published.trim());
    const pathExistsInTargetVersion = this.hasSnapshotPath(targetSnapshot, path);
    if (!pathExistsInPublishedVersion && !pathExistsInTargetVersion) {
      throw new BadRequestException(`版本比较文件 ${path} 不存在于当前发布版本或目标版本。`);
    }

    const baseContent = this.hasSnapshotPath(currentSnapshot, path)
      ? (currentSnapshot[path] ?? '')
      : (skill.files[path]?.published ?? '');
    const targetContent = targetSnapshot[path] ?? '';
    skill.versionCompareViewed = true;
    skill.rollbackTarget = target;
    skill.auditLog.unshift(
      this.audit('good', '比较版本', `已比较 v${skill.publishedVersion} 和 v${target}。`)
    );
    this.persist();
    return {
      skill: this.toDto(skill),
      diff: diffText(baseContent, targetContent, (_line, changed) => (changed ? 'snapshot' : '')),
      baseVersion: skill.publishedVersion,
      targetVersion: target,
      filePath: path,
    };
  }

  rollback(id: string, targetVersion?: unknown, confirmed = false): SkillDto {
    const skill = this.requireSkill(id);
    const target =
      this.optionalString(targetVersion, '目标版本') ||
      skill.rollbackTarget ||
      this.findRollbackTarget(skill);
    this.requireHistoricalVersionTarget(skill, target, '回滚目标');
    if (!skill.versionCompareViewed || target !== skill.rollbackTarget) {
      throw new BadRequestException('回滚前必须先比较当前版本和目标版本。');
    }
    this.requireUserConfirmation(confirmed, '回滚');
    const snapshot = skill.versionSnapshots[target];
    if (!snapshot) throw new BadRequestException(`找不到目标版本 v${target}。`);

    const now = new Date().toISOString();
    const rollbackPaths = Array.from(
      new Set([...this.fileOrder(skill), ...this.snapshotPaths(snapshot)])
    ).sort((a, b) => a.localeCompare(b));
    for (const path of rollbackPaths) {
      const snapshotContent = snapshot[path] ?? '';
      if (!skill.files[path]) {
        skill.files[path] = {
          kind: inferFileKind(path),
          published: snapshotContent,
          draft: snapshotContent,
          updatedAt: now,
        };
        continue;
      }
      this.applyRollbackPublishedContent(skill.files[path], snapshotContent, now);
    }
    this.pruneEmptyResources(skill);

    skill.publishedVersion = target;
    skill.versions.forEach(version => {
      version.status = version.version === target ? 'Current' : 'Rollback';
    });
    skill.rollbackTarget = this.findRollbackTarget(skill);
    skill.versionCompareViewed = false;
    this.invalidatePublishGateEvidence(skill);
    skill.updatedAt = now;
    skill.auditLog.unshift(
      this.audit('warn', `回滚到 v${target}`, '只切换当前发布指针，历史版本快照保持不变。')
    );
    this.persist();
    return this.toDto(skill);
  }

  listAgentReadableSkills(): AgentSkillDiscovery[] {
    return this.store.skills
      .filter(skill => this.isAgentReadableSkill(skill))
      .map(skill => {
        const summary = this.toPublishedSummary(skill);
        return {
          id: summary.id,
          name: summary.name,
          description: summary.description,
          version: summary.publishedVersion,
          tags: summary.tags,
          status: summary.status,
          readable: true,
        };
      });
  }

  getAgentSkillSummary(id: string): SkillSummary {
    const skill = this.requireReadableSkill(id);
    return this.toPublishedSummary(skill);
  }

  getPublishedAgentView(id: string): AgentView {
    const skill = this.requireReadableSkill(id);
    return this.toPublishedAgentView(skill);
  }

  getPublishedResources(id: string): AgentResourceView[] {
    const skill = this.requireReadableSkill(id);
    return this.toPublishedAgentView(skill).resources;
  }

  private toDto(skill: SkillRecord): SkillDto {
    const validationIssues = validateSkillPackage(skill.files);
    const gateIssues = this.getGateIssues(skill, validationIssues);
    const changedFiles = getChangedFiles(skill.files);
    return {
      summary: this.toSummary(skill),
      files: this.cloneSkillFiles(skill.files),
      fileOrder: this.fileOrder(skill),
      changedFiles,
      resources: getResourceFiles(skill.files),
      versions: this.projectVersions(skill),
      publishedVersion: skill.publishedVersion,
      rollbackTarget: this.getRollbackTarget(skill),
      validationRun: skill.validationRun,
      diffViewed: skill.diffViewed,
      versionCompareViewed: skill.versionCompareViewed,
      validationIssues,
      gateIssues,
      canPublish: hasDraftChanges({ changedFiles }) && !hasBlockingIssues(gateIssues),
      agentViewDraft: buildAgentView(skill.files, skill.publishedVersion, 'draft'),
      agentViewPublished: this.toPublishedAgentView(skill),
      assistantMessages: skill.assistantMessages.map(message => ({ ...message })),
      auditLog: skill.auditLog.map(item => ({ ...item })),
    };
  }

  private toSummary(skill: SkillRecord): SkillSummary {
    const parsed = parseSkillMarkdown(
      skill.files[CORE_FILE]?.draft ?? skill.files[CORE_FILE]?.published ?? ''
    );
    const changed = getChangedFiles(skill.files);
    const validationIssues = validateSkillPackage(skill.files);
    const status: SkillLifecycleStatus =
      skill.statusOverride ??
      (skill.validationRun && hasBlockingIssues(validationIssues)
        ? 'blocked'
        : changed.length > 0
          ? 'draft'
          : 'published');
    return {
      id: skill.id,
      name: parsed.meta.name || skill.id,
      description: parsed.meta.description || 'Missing description',
      tags: [...skill.tags],
      status,
      publishedVersion: skill.publishedVersion,
      changedFiles: changed.length,
      agentAccess: this.effectiveAgentAccess(skill),
      updatedAt: skill.updatedAt,
    };
  }

  private toPublishedSummary(skill: SkillRecord): SkillSummary {
    const parsed = parseSkillMarkdown(skill.files[CORE_FILE]?.published ?? '');
    const currentVersion = skill.versions.find(version => version.status === 'Current');
    const status: SkillLifecycleStatus =
      skill.statusOverride === 'deprecated' || skill.statusOverride === 'restricted'
        ? skill.statusOverride
        : 'published';
    return {
      id: skill.id,
      name: parsed.meta.name || skill.id,
      description: parsed.meta.description || 'Missing published description',
      tags: [...skill.tags],
      status,
      publishedVersion: skill.publishedVersion,
      changedFiles: 0,
      agentAccess: this.effectiveAgentAccess(skill),
      updatedAt: currentVersion?.publishedAt ?? skill.updatedAt,
    };
  }

  private toPublishedAgentView(skill: SkillRecord): AgentView {
    return buildAgentView(skill.files, skill.publishedVersion, 'published');
  }

  private projectVersions(skill: SkillRecord): SkillVersion[] {
    const currentAgent = agentAccessToVersionLabel(this.effectiveAgentAccess(skill));
    return skill.versions.map(version =>
      version.status === 'Current' ? { ...version, agent: currentAgent } : { ...version }
    );
  }

  private getGateIssues(
    skill: SkillRecord,
    validationIssues: ValidationIssue[]
  ): ValidationIssue[] {
    const issues = [...validationIssues];
    const hasDraftChangeFiles = hasDraftFileChanges(skill.files);
    if (!hasDraftChangeFiles) {
      issues.push({
        type: 'bad',
        title: '没有草稿变更',
        desc: '发布必须基于草稿变更生成新的不可变版本。',
      });
    }
    issues.push(
      skill.diffViewed && hasDraftChangeFiles
        ? {
            type: 'good',
            title: 'Diff 已审查',
            desc: '用户已经进入 Diff 视图查看草稿差异。',
          }
        : hasDraftChangeFiles
          ? {
              type: 'bad',
              title: '尚未查看 Diff',
              desc: '发布前必须审查 draft vs published 差异。',
            }
          : {
              type: 'warn',
              title: 'Diff 无需审查',
              desc: '当前没有草稿差异；先编辑草稿后再进行发布前 Diff 审查。',
            }
    );
    issues.push(
      skill.validationRun
        ? {
            type: 'good',
            title: '校验已运行',
            desc: '当前草稿已运行发布前校验。',
          }
        : {
            type: 'bad',
            title: '尚未运行校验',
            desc: '发布前必须执行一次当前草稿校验。',
          }
    );
    return issues;
  }

  private normalizeStore(value: unknown): DataStore | undefined {
    if (!isRecord(value) || !Array.isArray(value.skills)) return undefined;
    return {
      skills: value.skills
        .map(skill => this.normalizeSkillRecord(skill))
        .filter((skill): skill is SkillRecord => Boolean(skill)),
    };
  }

  private normalizeSkillRecord(value: unknown): SkillRecord | undefined {
    if (!isRecord(value)) return undefined;
    const id = this.optionalNormalizedString(value.id);
    if (!id) return undefined;

    const files = this.normalizeSkillFiles(value.files);
    const publishedVersion = this.optionalNormalizedString(value.publishedVersion) ?? '0.0.0';
    const now = new Date().toISOString();
    const record: SkillRecord = {
      id,
      tags: this.normalizeStringArray(value.tags),
      agentAccess: this.normalizeAgentAccess(value.agentAccess),
      statusOverride: this.normalizeStatusOverride(value.statusOverride),
      updatedAt: this.optionalNormalizedString(value.updatedAt) ?? now,
      publishedVersion,
      rollbackTarget: this.optionalNormalizedString(value.rollbackTarget) ?? publishedVersion,
      files,
      versions: this.normalizeSkillVersions(value.versions, now),
      versionSnapshots: this.normalizeVersionSnapshots(value.versionSnapshots),
      validationRun: value.validationRun === true,
      diffViewed: value.diffViewed === true,
      versionCompareViewed: value.versionCompareViewed === true,
      assistantMessages: this.normalizeAssistantMessages(value.assistantMessages, now),
      auditLog: this.normalizeAuditLog(value.auditLog, now),
    };

    if (!record.versionSnapshots[record.publishedVersion] && this.hasPublishedCore(record.files)) {
      record.versionSnapshots[record.publishedVersion] = this.snapshotPublished(record.files);
    }

    return record;
  }

  private normalizeSkillFiles(value: unknown): SkillFileMap {
    if (!isRecord(value)) return {};
    const now = new Date().toISOString();
    return Object.fromEntries(
      Object.entries(value)
        .filter((entry): entry is [string, Record<string, unknown>] => isRecord(entry[1]))
        .map(([path, file]) => {
          const published = this.optionalStringValue(file.published) ?? '';
          const draft = this.optionalStringValue(file.draft) ?? published;
          const kind = this.optionalStringValue(file.kind);
          return [
            path,
            {
              kind: kind && this.isAllowedString(kind, FILE_KINDS) ? kind : inferFileKind(path),
              published,
              draft,
              updatedAt: this.optionalStringValue(file.updatedAt) ?? now,
              draftSource:
                draft === published ? undefined : this.normalizeDraftSource(file.draftSource),
            },
          ];
        })
    );
  }

  private normalizeSkillVersions(value: unknown, now: string): SkillVersion[] {
    if (!Array.isArray(value)) return [];
    return value
      .filter((version): version is Record<string, unknown> => isRecord(version))
      .map(version => {
        const status = this.optionalStringValue(version.status);
        const agent = this.optionalStringValue(version.agent);
        return {
          version: this.optionalNormalizedString(version.version) ?? '0.0.0',
          status:
            status && this.isAllowedString(status, SKILL_VERSION_STATUSES) ? status : 'Rollback',
          agent: agent && this.isAllowedString(agent, AGENT_VERSION_LABELS) ? agent : '不可读',
          note: this.optionalNormalizedString(version.note) ?? 'legacy imported version',
          publishedAt: this.optionalNormalizedString(version.publishedAt) ?? now,
        };
      });
  }

  private normalizeVersionSnapshots(value: unknown): VersionSnapshotMap {
    if (!isRecord(value)) return {};
    return Object.fromEntries(
      Object.entries(value)
        .filter((entry): entry is [string, Record<string, unknown>] => isRecord(entry[1]))
        .map(([version, snapshot]) => [
          version,
          Object.fromEntries(
            Object.entries(snapshot).filter(
              (entry): entry is [EditableSkillPackagePath, string] =>
                isEditableSkillPackagePath(entry[0]) && typeof entry[1] === 'string'
            )
          ),
        ])
    );
  }

  private normalizeAssistantMessages(value: unknown, now: string): AssistantMessage[] {
    if (!Array.isArray(value)) return [];
    return value
      .filter((message): message is Record<string, unknown> => isRecord(message))
      .flatMap(message => {
        const role = this.optionalStringValue(message.role);
        if (!role || !this.isAllowedString(role, ASSISTANT_MESSAGE_ROLES)) return [];
        return [
          {
            role,
            text: this.optionalStringValue(message.text) ?? '',
            at: this.optionalNormalizedString(message.at) ?? now,
          },
        ];
      });
  }

  private normalizeAuditLog(value: unknown, now: string): AuditItem[] {
    if (!Array.isArray(value)) return [];
    return value
      .filter((item): item is Record<string, unknown> => isRecord(item))
      .map(item => {
        const type = this.optionalStringValue(item.type);
        return {
          type: type && this.isAllowedString(type, VALIDATION_SEVERITIES) ? type : 'warn',
          title: this.optionalNormalizedString(item.title) ?? 'legacy store entry',
          desc:
            this.optionalNormalizedString(item.desc) ?? 'Loaded from an older local demo store.',
          at: this.optionalNormalizedString(item.at) ?? now,
        };
      });
  }

  private persist() {
    this.repository.saveStore(this.store);
  }

  private seedStore(): DataStore {
    const now = new Date().toISOString();
    const files: SkillFileMap = {
      [CORE_FILE]: {
        kind: 'skill',
        published:
          '---\nname: spark-optimization\ndescription: Optimize Apache Spark jobs with partitioning, caching, shuffle optimization, and memory tuning.\n---\n\n# Spark Optimization Skill\n\nUse when improving Spark performance.\n\n## Workflow\n1. Identify stage bottlenecks.\n2. Inspect partitions and shuffle size.\n3. Recommend a minimal change.',
        draft:
          '---\nname: spark-optimization\ndescription: Diagnose and optimize Spark jobs with shuffle, cache, and memory guidance.\n---\n\n# Spark Optimization Skill\n\nUse this skill when debugging slow Spark jobs or scaling data pipelines.\n\n## Workflow\n1. Identify stage bottlenecks.\n2. Inspect partitions, shuffle, spill, cache pressure, and skew.\n3. Recommend a minimal change and validation steps.\n\nFor detailed Spark patterns, read references/spark.md only when needed.',
        updatedAt: now,
        draftSource: 'assistant',
      },
      [OPENAI_AGENT_FILE]: {
        kind: 'yaml',
        published:
          'interface:\n  display_name: "Spark Optimization"\n  short_description: "Optimize Spark jobs"\n  default_prompt: "Help me improve this Spark job."',
        draft:
          'interface:\n  display_name: "Spark Optimization"\n  short_description: "Diagnose slow Spark jobs"\n  default_prompt: "Diagnose this Spark job and suggest a minimal safe change."',
        updatedAt: now,
        draftSource: 'assistant',
      },
      'scripts/diagnose.ts': {
        kind: 'script',
        published: 'export function summarizeSparkMetrics(metrics) {\n  return metrics;\n}',
        draft:
          'export function summarizeSparkMetrics(metrics) {\n  // Stored and edited by platform. Not executed by default.\n  return {\n    shuffleBytes: metrics.shuffleBytes,\n    spillBytes: metrics.spillBytes,\n    skewedPartitions: metrics.skewedPartitions,\n  };\n}',
        updatedAt: now,
        draftSource: 'manual',
      },
      'scripts/partition-check.ts': {
        kind: 'script',
        published: 'export const minPartitions = 100;',
        draft:
          'export const minPartitions = 100;\nexport const maxPartitionBytes = 256 * 1024 * 1024;',
        updatedAt: now,
        draftSource: 'manual',
      },
      'references/spark.md': {
        kind: 'reference',
        published: '# Spark Reference\n\nCheck partition count and executor memory.',
        draft:
          '# Spark Reference\n\nCheck partition count, shuffle size, executor memory, spill, and skew.\n\nUse this file only when the user asks for detailed Spark tuning guidance.',
        updatedAt: now,
        draftSource: 'assistant',
      },
      'references/shuffle.md': {
        kind: 'reference',
        published: '# Shuffle Reference\n\nShuffle can dominate Spark runtime.',
        draft:
          '# Shuffle Reference\n\nShuffle can dominate Spark runtime. Check shuffle read/write size, spill, skew, and join strategy.',
        updatedAt: now,
        draftSource: 'assistant',
      },
      'assets/checklist.png': {
        kind: 'asset',
        published: '[binary asset: checklist.png]',
        draft:
          '[binary asset: checklist.png]\nsize: 42 KB\nchecksum: sha256:8a42...fe19\npreview: available',
        updatedAt: now,
        draftSource: 'manual',
      },
    };

    return {
      skills: [
        {
          id: 'spark-optimization',
          tags: ['spark', 'performance'],
          agentAccess: 'readable',
          updatedAt: now,
          publishedVersion: '1.4.2',
          rollbackTarget: '1.3.0',
          files,
          versions: [
            {
              version: '1.4.2',
              status: 'Current',
              agent: '可读',
              note: '缓存策略补充',
              publishedAt: now,
            },
            {
              version: '1.3.0',
              status: 'Rollback',
              agent: '可读',
              note: '初始资源整理',
              publishedAt: now,
            },
          ],
          versionSnapshots: {
            '1.4.2': this.snapshotPublished(files),
            '1.3.0': {
              [CORE_FILE]:
                '---\nname: spark-optimization\ndescription: Optimize Apache Spark jobs with partitioning and shuffle tuning.\n---\n\n# Spark Optimization Skill\n\nUse this skill when improving Spark performance.\n\n## Workflow\n1. Check partition count.\n2. Review shuffle size.\n3. Suggest a conservative tuning change.',
              [OPENAI_AGENT_FILE]:
                'interface:\n  display_name: "Spark Optimization"\n  short_description: "Optimize Spark jobs"\n  default_prompt: "Help me improve this Spark job."',
              'scripts/diagnose.ts':
                'export function summarizeSparkMetrics(metrics) {\n  return metrics;\n}',
              'scripts/partition-check.ts': 'export const minPartitions = 100;',
              'references/spark.md':
                '# Spark Reference\n\nCheck partition count and executor memory.',
              'references/shuffle.md': '# Shuffle Reference\n\nShuffle can dominate Spark runtime.',
              'assets/checklist.png': '[binary asset: checklist.png]',
            },
          },
          validationRun: false,
          diffViewed: false,
          versionCompareViewed: false,
          assistantMessages: [
            this.message('user', '把触发描述写得更适合慢任务排查。'),
            this.message('assistant', '已修改 description，并建议补充 shuffle 诊断顺序。'),
            this.message('user', '解释这次改动影响。'),
            this.message(
              'assistant',
              '触发范围从泛化优化变成诊断与扩容场景。建议查看 Diff 后再发布。'
            ),
          ],
          auditLog: [
            this.audit('good', '保存草稿', '用户保存草稿。'),
            this.audit('warn', '助手建议修改', '助手建议修改 SKILL.md，等待 Diff 审查。'),
          ],
        },
        this.secondarySkill('openai-docs', '官方文档查询与工具使用', '2.0.0', ['docs'], 'readable'),
        this.secondarySkill(
          'pdf-workflow',
          'PDF 渲染、提取和验证',
          '0.8.1',
          ['pdf'],
          'restricted',
          'blocked'
        ),
      ],
    };
  }

  private secondarySkill(
    id: string,
    description: string,
    version: string,
    tags: string[],
    agentAccess: AgentAccessMode,
    statusOverride?: SkillStatusOverride
  ): SkillRecord {
    const now = new Date().toISOString();
    const files: SkillFileMap = {
      [CORE_FILE]: {
        kind: 'skill',
        published: createSkillMarkdown(id, description),
        draft: createSkillMarkdown(id, description),
        updatedAt: now,
      },
      [OPENAI_AGENT_FILE]: {
        kind: 'yaml',
        published: createOpenAiMetadata(id, description),
        draft: createOpenAiMetadata(id, description),
        updatedAt: now,
      },
    };
    return {
      id,
      tags,
      agentAccess,
      statusOverride,
      updatedAt: now,
      publishedVersion: version,
      rollbackTarget: version,
      files,
      versions: [
        {
          version,
          status: 'Current',
          agent: agentAccessToVersionLabel(
            this.effectiveAgentAccessForState(agentAccess, files, statusOverride)
          ),
          note: '初始发布',
          publishedAt: now,
        },
      ],
      versionSnapshots: {
        [version]: this.snapshotPublished(files),
      },
      validationRun: false,
      diffViewed: false,
      versionCompareViewed: false,
      assistantMessages: [],
      auditLog: [this.audit('good', '初始发布', `v${version} 已发布。`)],
    };
  }

  private snapshotPublished(files: SkillFileMap): VersionSnapshot {
    const snapshot: VersionSnapshot = {};
    for (const path of this.fileOrder({ files })) {
      const file = files[path];
      if (!file) continue;
      if (isResourcePackagePath(path) && !file.published.trim()) continue;
      snapshot[path] = file.published;
    }
    return snapshot;
  }

  private hasSnapshotPath(snapshot: VersionSnapshot, path: EditableSkillPackagePath): boolean {
    return Object.prototype.hasOwnProperty.call(snapshot, path);
  }

  private snapshotPaths(snapshot: VersionSnapshot): EditableSkillPackagePath[] {
    return Object.keys(snapshot).filter(isEditableSkillPackagePath);
  }

  private invalidatePublishGateEvidence(skill: SkillRecord): void {
    skill.validationRun = false;
    skill.diffViewed = false;
  }

  private requireSkill(id: string): SkillRecord {
    const skill = this.store.skills.find(item => item.id === id);
    if (!skill) throw new NotFoundException(`Skill ${id} not found`);
    return skill;
  }

  private requireReadableSkill(id: string): SkillRecord {
    const skill = this.requireSkill(id);
    if (!this.hasPublishedSkill(skill)) {
      throw new BadRequestException('Agent 只能读取已发布 Skill。');
    }
    if (!this.isAgentReadableSkill(skill)) {
      throw new BadRequestException('Agent 无权读取该 Skill。');
    }
    return skill;
  }

  private isAgentReadableSkill(skill: SkillRecord): boolean {
    return this.hasPublishedSkill(skill) && isAgentReadableAccess(this.effectiveAgentAccess(skill));
  }

  private hasPublishedSkill(skill: SkillRecord): boolean {
    return this.hasPublishedAgentSurface(skill.files);
  }

  private effectiveAgentAccess(skill: SkillRecord): AgentAccessMode {
    return this.effectiveAgentAccessForState(skill.agentAccess, skill.files, skill.statusOverride);
  }

  private effectiveAgentAccessForState(
    agentAccess: AgentAccessMode,
    files: SkillFileMap,
    statusOverride?: SkillStatusOverride
  ): AgentAccessMode {
    if (!this.hasPublishedAgentSurface(files)) return 'disabled';
    if (statusOverride === 'restricted') return 'restricted';
    return agentAccess;
  }

  private hasPublishedCore(files: SkillFileMap): boolean {
    return Boolean(files[CORE_FILE]?.published.trim());
  }

  private hasPublishedAgentSurface(files: SkillFileMap): boolean {
    return hasAgentReadableSkillMarkdown(files[CORE_FILE]?.published ?? '');
  }

  private fileOrder(skill: Pick<SkillRecord, 'files'>): EditableSkillPackagePath[] {
    const paths = Object.keys(skill.files);
    const order: EditableSkillPackagePath[] = [CORE_FILE, OPENAI_AGENT_FILE];
    const rest = paths
      .filter(
        (path): path is EditableSkillPackagePath =>
          isEditableSkillPackagePath(path) && !order.includes(path)
      )
      .sort((a, b) => a.localeCompare(b));
    return order.filter(path => paths.includes(path)).concat(rest);
  }

  private cloneSkillFiles(files: SkillFileMap): SkillFileMap {
    return Object.fromEntries(Object.entries(files).map(([path, file]) => [path, { ...file }]));
  }

  private normalizeName(name: string): string {
    return (
      name
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9-]+/g, '-')
        .replace(/^-+|-+$/g, '')
        .replace(/-{2,}/g, '-')
        .slice(0, 64) || 'new-skill'
    );
  }

  private uniqueId(base: string): string {
    if (!this.store.skills.some(skill => skill.id === base)) return base;
    return `${base}-${Date.now().toString(36)}`;
  }

  private normalizePath(path: unknown): string {
    const normalized = this.requireString(path, '文件路径').trim();
    if (isIllegalPackagePath(normalized)) {
      throw new BadRequestException('非法文件路径。');
    }
    return normalized;
  }

  private requireString(value: unknown, label: string): string {
    if (typeof value !== 'string') {
      throw new BadRequestException(`${label}必须是字符串。`);
    }
    return value;
  }

  private requireRecord<TRecord extends object = Record<string, unknown>>(
    value: unknown,
    label: string
  ): TRecord {
    if (!isRecord(value)) {
      throw new BadRequestException(`${label}必须是对象。`);
    }
    return value as TRecord;
  }

  private optionalString(value: unknown, label: string): string | undefined {
    if (value === undefined) return undefined;
    return this.requireString(value, label);
  }

  private optionalStringValue(value: unknown): string | undefined {
    return typeof value === 'string' ? value : undefined;
  }

  private optionalNormalizedString(value: unknown): string | undefined {
    return this.optionalStringValue(value)?.trim() || undefined;
  }

  private optionalStringArray(value: unknown, label: string): string[] | undefined {
    if (value === undefined) return undefined;
    if (!Array.isArray(value) || value.some(item => typeof item !== 'string')) {
      throw new BadRequestException(`${label}必须是字符串数组。`);
    }
    return value.map(item => item.trim()).filter(Boolean);
  }

  private optionalBoolean(value: unknown, label: string): boolean | undefined {
    if (value === undefined) return undefined;
    if (typeof value !== 'boolean') {
      throw new BadRequestException(`${label}必须是布尔值。`);
    }
    return value;
  }

  private normalizeStringArray(value: unknown): string[] {
    return Array.isArray(value)
      ? value
          .filter((item): item is string => typeof item === 'string')
          .map(item => item.trim())
          .filter(Boolean)
      : [];
  }

  private normalizeAgentAccess(value: unknown): AgentAccessMode {
    if (typeof value !== 'string') return 'disabled';
    if (this.isAllowedString(value, AGENT_ACCESS_MODES)) return value;
    if (value === 'read-only') return 'readable';
    return 'disabled';
  }

  private normalizeStatusOverride(value: unknown): SkillStatusOverride | undefined {
    return typeof value === 'string' && this.isAllowedString(value, SKILL_STATUS_OVERRIDES)
      ? value
      : undefined;
  }

  private normalizeDraftSource(value: unknown): DraftSource | undefined {
    return typeof value === 'string' && this.isAllowedString(value, DRAFT_SOURCES)
      ? value
      : undefined;
  }

  private isAllowedString<T extends string>(value: string, allowed: readonly T[]): value is T {
    return allowed.includes(value as T);
  }

  private normalizeEditableFilePath(path: unknown): EditableSkillPackagePath {
    const normalized = this.normalizePath(path);
    if (!isEditableSkillPackagePath(normalized)) {
      throw new BadRequestException(`文件必须是 ${EDITABLE_PACKAGE_PATH_LABEL}。`);
    }
    return normalized;
  }

  private normalizeResourcePath(path: unknown): ResourcePackagePath {
    const normalized = this.normalizePath(path);
    if (!isResourcePackagePath(normalized)) {
      throw new BadRequestException(`资源必须位于 ${RESOURCE_PACKAGE_DIR_LABEL} 下。`);
    }
    return normalized;
  }

  private uniqueResourcePath(
    skill: SkillRecord,
    requested: ResourcePackagePath
  ): ResourcePackagePath {
    if (!skill.files[requested]) return requested;
    const dot = requested.lastIndexOf('.');
    const base = dot > 0 ? requested.slice(0, dot) : requested;
    const ext = dot > 0 ? requested.slice(dot) : '';
    for (let index = 2; index < 100; index += 1) {
      const candidate = `${base}-${index}${ext}`;
      if (!skill.files[candidate]) return this.normalizeResourcePath(candidate);
    }
    return this.normalizeResourcePath(`${base}-${Date.now().toString(36)}${ext}`);
  }

  private ensureAssistantShuffleReferenceResource(skill: SkillRecord): boolean {
    const existing = skill.files[SHUFFLE_REFERENCE_PATH];
    if (existing?.draft.trim()) return false;

    const now = new Date().toISOString();
    skill.files[SHUFFLE_REFERENCE_PATH] = {
      kind: inferFileKind(SHUFFLE_REFERENCE_PATH),
      published: existing?.published ?? '',
      draft: ASSISTANT_SHUFFLE_REFERENCE_DRAFT,
      updatedAt: now,
      draftSource: 'assistant',
    };
    return true;
  }

  private pruneEmptyResources(skill: SkillRecord): void {
    for (const path of Object.keys(skill.files)) {
      const file = skill.files[path];
      if (isResourcePackagePath(path) && !file.published.trim() && !file.draft.trim()) {
        delete skill.files[path];
      }
    }
  }

  private applyRollbackPublishedContent(
    file: SkillFileState,
    publishedContent: string,
    updatedAt: string
  ): void {
    const hadDraftChange = file.draft !== file.published;
    file.published = publishedContent;
    file.updatedAt = updatedAt;
    if (!hadDraftChange) {
      file.draft = publishedContent;
      file.draftSource = undefined;
      return;
    }
    if (file.draft === publishedContent) {
      file.draftSource = undefined;
    }
  }

  private nextVersion(skill: SkillRecord, requested?: unknown): string {
    const requestedVersion = this.optionalString(requested, '版本号');
    const normalized =
      requestedVersion === undefined ? undefined : normalizeSkillVersionInput(requestedVersion);
    if (normalized) {
      if (!isSkillVersion(normalized)) {
        throw new BadRequestException('版本号必须使用 major.minor.patch 格式。');
      }
      if (skill.versions.some(version => version.version === normalized)) {
        throw new BadRequestException(`版本 v${normalized} 已存在。`);
      }
      return normalized;
    }
    return nextAvailablePatchVersion(skill.publishedVersion, skill.versions);
  }

  private findRollbackTarget(skill: SkillRecord): string {
    return (
      skill.versions.find(version => version.version !== skill.publishedVersion)?.version ??
      skill.publishedVersion
    );
  }

  private getRollbackTarget(skill: SkillRecord): string {
    return hasHistoricalVersionTarget(skill)
      ? skill.rollbackTarget
      : this.findRollbackTarget(skill);
  }

  private requireHistoricalVersionTarget(
    skill: SkillRecord,
    target: string,
    label: '版本比较目标' | '回滚目标'
  ): void {
    if (
      isCurrentPublishedVersionTarget({
        publishedVersion: skill.publishedVersion,
        targetVersion: target,
      })
    ) {
      throw new BadRequestException(`${label}必须不同于当前发布版本。`);
    }
    if (!isExistingVersionTarget({ targetVersion: target, versions: skill.versions })) {
      throw new BadRequestException(`${label}必须指向已存在的历史版本。`);
    }
  }

  private requireUserConfirmation(confirmed: unknown, action: string): void {
    if (confirmed !== true) {
      throw new BadRequestException(`${action}必须由用户确认。`);
    }
  }

  private requireChangedDraftFiles(skill: SkillRecord, action: '审查' | '比较'): ChangedDraftFiles {
    const changedFiles = getChangedFiles(skill.files);
    if (!isNonEmptyArray(changedFiles)) {
      throw new BadRequestException(`没有草稿变更可${action}。`);
    }
    return changedFiles;
  }

  private message(role: AssistantMessage['role'], text: string): AssistantMessage {
    return {
      role,
      text,
      at: new Date().toISOString(),
    };
  }

  private audit(type: ValidationSeverity, title: string, desc: string): AuditItem {
    return {
      type,
      title,
      desc,
      at: new Date().toISOString(),
    };
  }
}
