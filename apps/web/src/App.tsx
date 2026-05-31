import {
  type AddResourceRequest,
  agentAccessToVersionLabel,
  type AgentResourceView,
  type AgentView,
  type AssistantMessageRequest,
  type CompareVersionsRequest,
  CORE_FILE,
  type CreateSkillRequest,
  type DeleteResourceRequest,
  type DiffLine,
  type DiffSource,
  diffText,
  type DraftDiffResponse,
  type DraftSource,
  type EditableSkillPackagePath,
  getChangedFiles,
  getResourceDraftState,
  hasBlockingIssues,
  hasDraftChanges,
  hasHistoricalVersionTarget,
  type ImportSkillPackageFiles,
  type ImportSkillPackageRequest,
  isExistingVersionTarget,
  isNonEmptyArray,
  isRecord,
  isResourcePackagePath,
  isSkillVersion,
  type MarkDiffReviewedRequest,
  type MoveResourceRequest,
  nextAvailablePatchVersion,
  normalizeSkillVersionInput,
  OPENAI_AGENT_FILE,
  parseSkillMarkdown,
  type PublishSkillRequest,
  type ResourceDraftState,
  type ResourcePackagePath,
  type RollbackSkillRequest,
  type SaveDraftFileRequest,
  type SkillDto,
  type SkillFileState,
  type SkillSummary,
  type ValidationIssue,
  type VersionDiffResponse,
} from '@skill-hub/shared';
import {
  AlertTriangle,
  BookOpen,
  Bot,
  Box,
  CheckCircle2,
  Code2,
  Eye,
  FileCode2,
  FilePlus2,
  FileText,
  FolderTree,
  GitCompare,
  History,
  Image,
  LockKeyhole,
  type LucideIcon,
  Package,
  Plus,
  RefreshCw,
  Rocket,
  Save,
  Send,
  Trash2,
  Undo2,
  Wrench,
} from 'lucide-react';
import { lazy, Suspense, useCallback, useEffect, useMemo, useState } from 'react';

import { apiRequest } from './api';
import {
  agentAccessClass,
  draftSourceBadgeLabel,
  draftStateClass,
  formatAgentAccess,
  formatAgentAccessCn,
  isAgentReadable,
  isAgentRestricted,
  resourceDraftStateLabel,
  type ToneStatusItem,
  type UiTone,
} from './domain-ui';
import { SkillCenterPage } from './SkillCenterPage';
import { EmptyState, IssueList, ModalShell, PageHead, Tags } from './ui';

const MonacoTextEditor = lazy(() =>
  import('./MonacoWorkbench').then(module => ({ default: module.MonacoTextEditor }))
);
const MonacoDiffEditor = lazy(() =>
  import('./MonacoWorkbench').then(module => ({ default: module.MonacoDiffEditor }))
);

type PrimaryPage = 'skillCenter' | 'workspace';
type Page = PrimaryPage;
type SkillIndependentPage = 'skillCenter';
type SkillRequiredPage = Exclude<Page, SkillIndependentPage>;
type Stage = 'editor' | 'preview' | 'diff' | 'agentview';
type Inspect = 'validation' | 'versions' | 'assistant';
type Modal = 'new-skill' | 'import-package' | 'publish' | 'rollback' | null;
type CompareMode = 'draft' | 'versions';
type MaybePromise<T> = T | Promise<T>;
type TabConfig<T extends string> = readonly [value: T, label: string, icon: LucideIcon];
type NavGroup = Readonly<{
  label: string;
  items: ReadonlyArray<Readonly<{ page: PrimaryPage; label: string; icon: LucideIcon }>>;
}>;
type RollbackTargetUiState = { usable: boolean; label: string; reason: string };
type PublishGateBlocker = 'ready' | 'draft' | 'diff' | 'validation' | 'blocking' | 'unknown';
type DraftReviewState = 'reviewed' | 'required' | 'clean';

const navGroups: ReadonlyArray<NavGroup> = [
  {
    label: 'Core',
    items: [
      { page: 'skillCenter', label: 'Skill 中心', icon: Box },
      { page: 'workspace', label: '文件工作区', icon: FolderTree },
    ],
  },
];

const stageTabs: ReadonlyArray<TabConfig<Stage>> = [
  ['editor', '编辑', FileText],
  ['preview', '预览', Eye],
  ['diff', 'Diff', GitCompare],
  ['agentview', 'Agent View', Bot],
];

const inspectTabs: ReadonlyArray<TabConfig<Inspect>> = [
  ['validation', '校验', CheckCircle2],
  ['versions', '版本', History],
  ['assistant', '助手', Bot],
];

const defaultImportPackageText = JSON.stringify(
  {
    name: 'imported-skill',
    description: 'Describe when the imported skill should be used.',
    tags: ['imported'],
    files: {
      [CORE_FILE]:
        '---\nname: imported-skill\ndescription: Describe when the imported skill should be used.\n---\n\n# Imported Skill\n\nUse this skill when the task matches the imported package description.',
      [OPENAI_AGENT_FILE]:
        'interface:\n  display_name: Imported Skill\n  short_description: Imported skill package\n  default_prompt: Use this imported skill when appropriate.',
      'references/import-notes.md':
        '# Import Notes\n\nKeep references focused and load them only when needed.',
    },
  },
  null,
  2
);

const skillRequiredPageLabels = {
  workspace: '文件工作区',
} as const satisfies Record<SkillRequiredPage, string>;

type WorkspacePageProps = {
  skill: SkillDto;
  selectedFile: EditableSkillPackagePath;
  selectedFileState?: SkillFileState;
  stage: Stage;
  inspect: Inspect;
  compareMode: CompareMode;
  versionDiff: VersionDiffResponse | null;
  activeDiff: DiffLine[];
  agentView: AgentView;
  onSelectFile: (path: EditableSkillPackagePath) => MaybePromise<void>;
  onDraftChange: (content: string) => void;
  onSwitchStage: (stage: Stage) => void;
  onSwitchInspect: (inspect: Inspect) => void;
  onSave: () => MaybePromise<void>;
  onValidate: () => void;
  onPublish: () => void;
  onOpenDiff: () => void;
  onCompareVersions: () => void;
  onRollback: () => void;
  onOpenAgentView: () => MaybePromise<void>;
  onAddResource: (path: ResourcePackagePath) => Promise<void>;
  onMoveResource: (fromPath: ResourcePackagePath, toPath: ResourcePackagePath) => Promise<void>;
  onDeleteResource: (path: ResourcePackagePath) => Promise<void>;
  assistantInput: string;
  setAssistantInput: (value: string) => void;
  onAssistantSend: () => void;
  onAssistantFocus: () => void;
};

function isSkillRequiredPage(page: Page): page is SkillRequiredPage {
  return page !== 'skillCenter';
}

function getRollbackTargetState(skill: SkillDto): RollbackTargetUiState {
  const targetLabel = `v${skill.rollbackTarget}`;
  if (hasHistoricalVersionTarget(skill)) {
    return {
      usable: true,
      label: targetLabel,
      reason: '可比较并回滚；仍需先查看版本 Diff 和用户确认。',
    };
  }

  const hasHistoricalSnapshot = skill.versions.some(
    version => version.version !== skill.publishedVersion
  );
  if (!hasHistoricalSnapshot) {
    return {
      usable: false,
      label: '暂无历史版本',
      reason: '暂无历史快照；发布新版本后才可比较或回滚。',
    };
  }

  if (skill.rollbackTarget === skill.publishedVersion) {
    return {
      usable: false,
      label: targetLabel,
      reason: '当前发布版本不能作为回滚目标；请选择历史版本快照。',
    };
  }

  if (!isExistingVersionTarget({ targetVersion: skill.rollbackTarget, versions: skill.versions })) {
    return {
      usable: false,
      label: targetLabel,
      reason: '目标版本不在历史版本列表中，请重新选择一个已存在的历史快照。',
    };
  }

  return {
    usable: false,
    label: targetLabel,
    reason: '请选择一个不同于当前发布版本的历史快照。',
  };
}

function parseImportPackageJson(value: string): ImportSkillPackageRequest {
  const parsed: unknown = JSON.parse(value);
  if (!isRecord(parsed)) {
    throw new Error('导入 JSON 必须是对象。');
  }

  const request: ImportSkillPackageRequest = {};
  const name = readOptionalImportString(parsed.name, 'name');
  const description = readOptionalImportString(parsed.description, 'description');
  const tags = readOptionalImportTags(parsed.tags);
  const files = readOptionalImportFiles(parsed.files);

  if (name !== undefined) request.name = name;
  if (description !== undefined) request.description = description;
  if (tags !== undefined) request.tags = tags;
  if (files !== undefined) request.files = files;
  return request;
}

function readOptionalImportString(value: unknown, label: string): string | undefined {
  if (value === undefined) return undefined;
  if (typeof value !== 'string') {
    throw new Error(`导入 JSON 的 ${label} 必须是字符串。`);
  }
  return value;
}

function readOptionalImportTags(value: unknown): string[] | undefined {
  if (value === undefined) return undefined;
  if (!Array.isArray(value) || value.some(item => typeof item !== 'string')) {
    throw new Error('导入 JSON 的 tags 必须是字符串数组。');
  }
  return value;
}

function readOptionalImportFiles(value: unknown): ImportSkillPackageFiles | undefined {
  if (value === undefined) return undefined;
  if (!isRecord(value)) {
    throw new Error('导入 JSON 的 files 必须是对象。');
  }

  const files: ImportSkillPackageFiles = {};
  for (const [path, content] of Object.entries(value)) {
    if (typeof content !== 'string') {
      throw new Error(`导入 JSON 的 files.${path} 必须是字符串。`);
    }
    files[path] = content;
  }
  return files;
}

function fileIcon(path: EditableSkillPackagePath) {
  if (path.startsWith('scripts/')) return <FileCode2 size={15} />;
  if (path.startsWith('assets/')) return <Image size={15} />;
  if (path.startsWith('references/')) return <BookOpen size={15} />;
  if (path.endsWith('.yaml') || path.endsWith('.yml')) return <Code2 size={15} />;
  return <FileText size={15} />;
}

function sourceForLine(
  file: SkillFileState | undefined,
  mode: CompareMode,
  changed: boolean
): DiffSource {
  if (mode === 'versions' && changed) return 'snapshot';
  return sourceForDraftChange(file, changed);
}

/* eslint-disable no-redeclare */
function sourceForDraftChange(file: SkillFileState | undefined, changed: true): DraftSource;
function sourceForDraftChange(file: SkillFileState | undefined, changed: false): '';
function sourceForDraftChange(file: SkillFileState | undefined, changed: boolean): DraftSource | '';
function sourceForDraftChange(
  file: SkillFileState | undefined,
  changed: boolean
): DraftSource | '' {
  /* eslint-enable no-redeclare */
  if (!changed) return '';
  return file?.draftSource ?? 'manual';
}

function sourceForFileContext(file: SkillFileState): DraftSource | 'published' {
  return sourceForDraftChange(file, file.draft !== file.published) || 'published';
}

function applyLocalDraftChange(
  current: SkillDto,
  path: EditableSkillPackagePath,
  content: string
): SkillDto {
  const existing = current.files[path];
  if (!existing) return current;
  if (existing.draft === content) return current;

  const draftSource: DraftSource | undefined =
    content === existing.published ? undefined : 'manual';
  const files = {
    ...current.files,
    [path]: {
      ...existing,
      draft: content,
      draftSource,
    },
  };
  const changedFiles = getChangedFiles(files);
  const status =
    current.summary.status === 'restricted' || current.summary.status === 'deprecated'
      ? current.summary.status
      : changedFiles.length
        ? 'draft'
        : 'published';

  return {
    ...current,
    files,
    changedFiles,
    validationRun: false,
    diffViewed: false,
    canPublish: false,
    summary: {
      ...current.summary,
      changedFiles: changedFiles.length,
      status,
    },
  };
}

function didDraftContentChange(previous: SkillDto, next: SkillDto): boolean {
  const paths = new Set([...previous.fileOrder, ...next.fileOrder]);

  for (const path of paths) {
    if (previous.files[path]?.draft !== next.files[path]?.draft) return true;
  }

  return false;
}

function resolveDraftDiffReviewFile(
  skill: Pick<SkillDto, 'changedFiles'>,
  preferredFile: EditableSkillPackagePath
): EditableSkillPackagePath | undefined {
  if (!isNonEmptyArray(skill.changedFiles)) return undefined;
  return skill.changedFiles.includes(preferredFile) ? preferredFile : skill.changedFiles[0];
}

export function App() {
  const [skills, setSkills] = useState<SkillSummary[]>([]);
  const [skill, setSkill] = useState<SkillDto | null>(null);
  const [page, setPage] = useState<Page>('skillCenter');
  const [stage, setStage] = useState<Stage>('editor');
  const [inspect, setInspect] = useState<Inspect>('validation');
  const [modal, setModal] = useState<Modal>(null);
  const [selectedFile, setSelectedFile] = useState<EditableSkillPackagePath>(CORE_FILE);
  const [draftOnly, setDraftOnly] = useState(false);
  const [agentReadableOnly, setAgentReadableOnly] = useState(false);
  const [compareMode, setCompareMode] = useState<CompareMode>('draft');
  const [draftDiff, setDraftDiff] = useState<DraftDiffResponse | null>(null);
  const [versionDiff, setVersionDiff] = useState<VersionDiffResponse | null>(null);
  const [toast, setToast] = useState('');
  const [error, setError] = useState('');
  const [newSkillName, setNewSkillName] = useState('spark-optimization');
  const [newSkillDescription, setNewSkillDescription] = useState(
    'Diagnose and optimize Spark jobs with shuffle, cache, and memory guidance.'
  );
  const [importPackageText, setImportPackageText] = useState(defaultImportPackageText);
  const [publishVersion, setPublishVersion] = useState('1.5.0');
  const [publishNote, setPublishNote] = useState('收窄触发范围，补充 Spark 慢任务诊断步骤。');
  const [assistantInput, setAssistantInput] = useState('根据校验错误补充 references 引用');
  const normalizedPublishVersion = useMemo(
    () => normalizeSkillVersionInput(publishVersion),
    [publishVersion]
  );
  const publishVersionValid = isSkillVersion(normalizedPublishVersion);
  const publishVersionIssues: ValidationIssue[] = publishVersionValid
    ? []
    : [
        {
          type: 'bad',
          title: '版本号格式错误',
          desc: '版本号必须使用 major.minor.patch；可输入 v1.2.3，发布时会归一化为 1.2.3。',
        },
      ];

  const showToast = (message: string) => {
    setToast(message);
    window.setTimeout(() => setToast(''), 2600);
  };

  const syncSkill = useCallback((next: SkillDto) => {
    setSkill(next);
    setSkills(current => {
      const without = current.filter(item => item.id !== next.summary.id);
      return [next.summary, ...without].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    });
    setSelectedFile(current => (next.files[current] ? current : (next.fileOrder[0] ?? CORE_FILE)));
  }, []);

  const resetDraftCompare = useCallback(() => {
    setCompareMode('draft');
    setDraftDiff(null);
    setVersionDiff(null);
  }, []);

  const openDraftWorkspace = (nextStage: Stage = 'editor') => {
    resetDraftCompare();
    setStage(nextStage);
    setPage('workspace');
  };

  const loadSkill = useCallback(
    async (id: string) => {
      const next = await apiRequest<SkillDto>(`/skills/${id}`);
      syncSkill(next);
      resetDraftCompare();
      setSelectedFile(next.files[CORE_FILE] ? CORE_FILE : (next.fileOrder[0] ?? CORE_FILE));
      return next;
    },
    [resetDraftCompare, syncSkill]
  );

  const hasLoadedSkill = Boolean(skill);

  const loadSkills = useCallback(async () => {
    const params = new URLSearchParams();
    if (draftOnly) params.set('draftOnly', 'true');
    if (agentReadableOnly) params.set('agentReadable', 'true');
    const list = await apiRequest<SkillSummary[]>(`/skills?${params.toString()}`);
    setSkills(list);
    if (!hasLoadedSkill && list[0]) await loadSkill(list[0].id);
  }, [agentReadableOnly, draftOnly, hasLoadedSkill, loadSkill]);

  useEffect(() => {
    let cancelled = false;

    const loadWithRetry = async () => {
      for (let attempt = 0; attempt < 5; attempt += 1) {
        try {
          await loadSkills();
          if (!cancelled) setError('');
          return;
        } catch (reason) {
          if (attempt === 4) {
            if (!cancelled) setError(reason instanceof Error ? reason.message : String(reason));
            return;
          }
          await new Promise(resolve => window.setTimeout(resolve, 350 * (attempt + 1)));
        }
      }
    };

    void loadWithRetry();
    return () => {
      cancelled = true;
    };
  }, [loadSkills]);

  const selectedFileState = skill?.files[selectedFile];

  const activeDiff = useMemo(() => {
    if (!skill) return [];
    if (compareMode === 'versions' && versionDiff) return versionDiff.diff;
    const hasSelectedDraftDiff =
      compareMode === 'draft' &&
      draftDiff?.skill.summary.id === skill.summary.id &&
      draftDiff.filePath === selectedFile;
    if (hasSelectedDraftDiff) {
      return draftDiff.diff;
    }
    const file = skill.files[selectedFile];
    if (!file) return [];
    return diffText(file.published, file.draft, (_lineIndex, changed) =>
      sourceForLine(file, compareMode, changed)
    );
  }, [compareMode, draftDiff, selectedFile, skill, versionDiff]);

  const visibleSkills = skills;
  const rollbackTargetState = skill ? getRollbackTargetState(skill) : null;
  const canUseRollbackTarget = rollbackTargetState?.usable ?? false;

  const saveCurrentFile = async () => {
    if (!skill || !selectedFileState) return skill;
    const body: SaveDraftFileRequest = { path: selectedFile, content: selectedFileState.draft };
    const next = await apiRequest<SkillDto>(`/skills/${skill.summary.id}/draft-file`, {
      method: 'POST',
      json: body,
    });
    syncSkill(next);
    return next;
  };

  const saveActiveDraftForTransition = async () => {
    try {
      await saveCurrentFile();
      return true;
    } catch (reason) {
      showToast(reason instanceof Error ? reason.message : String(reason));
      return false;
    }
  };

  const openModalAfterSaving = async (nextModal: Exclude<Modal, null>) => {
    if (!(await saveActiveDraftForTransition())) return;
    setModal(nextModal);
  };

  const loadSkillAfterSavingActiveDraft = async (id: string) => {
    await saveCurrentFile();
    return loadSkill(id);
  };

  const fetchDraftDiff = (current: SkillDto, filePath: EditableSkillPackagePath) => {
    const params = new URLSearchParams({ filePath });
    return apiRequest<DraftDiffResponse>(
      `/skills/${current.summary.id}/draft-diff?${params.toString()}`
    );
  };

  const reviewDraftDiff = async (current: SkillDto, filePath: EditableSkillPackagePath) => {
    const reviewFile = resolveDraftDiffReviewFile(current, filePath);
    if (!reviewFile) throw new Error('No draft changes available for diff review.');
    const diff = await fetchDraftDiff(current, reviewFile);
    const body: MarkDiffReviewedRequest = { filePath: diff.filePath };
    const reviewed = await apiRequest<SkillDto>(`/skills/${current.summary.id}/diff-reviewed`, {
      method: 'POST',
      json: body,
    });
    syncSkill(reviewed);
    setSelectedFile(diff.filePath);
    setCompareMode('draft');
    setDraftDiff({ ...diff, skill: reviewed });
    setVersionDiff(null);
    return reviewed;
  };

  const updateDraftContent = (content: string) => {
    resetDraftCompare();
    setSkill(current =>
      current ? applyLocalDraftChange(current, selectedFile, content) : current
    );
  };

  const switchPage = (next: Page) => {
    if (next === 'workspace') {
      openDraftWorkspace('editor');
      return;
    }
    setPage(next);
  };

  const switchPageAfterSaving = async (next: Page) => {
    if (!(await saveActiveDraftForTransition())) return;
    switchPage(next);
  };

  const switchStage = async (next: Stage) => {
    if (!skill) return;
    if (next === 'diff') {
      const saved = await saveCurrentFile();
      if (!saved) return;
      if (!hasDraftChanges(saved)) {
        resetDraftCompare();
        setStage(next);
        showToast('当前没有草稿变更可审查。');
        return;
      }
      await reviewDraftDiff(saved, selectedFile);
    } else if (next === 'agentview') {
      const saved = await saveCurrentFile();
      if (!saved) return;
      resetDraftCompare();
    } else {
      resetDraftCompare();
    }
    setStage(next);
  };

  const openDraftDiffReview = () => {
    setPage('workspace');
    void switchStage('diff');
  };

  const showDraftAgentView = () => {
    resetDraftCompare();
    setPage('workspace');
    setStage('agentview');
  };

  const openDraftAgentView = async () => {
    const saved = await saveCurrentFile();
    if (!saved) return;
    showDraftAgentView();
  };

  const runValidation = async () => {
    if (!skill) return;
    const saved = await saveCurrentFile();
    if (!saved) return;
    const next = await apiRequest<SkillDto>(`/skills/${saved.summary.id}/validate`, {
      method: 'POST',
    });
    syncSkill(next);
    setInspect('validation');
    showToast(
      hasBlockingIssues(next.validationIssues) ? '校验存在阻断错误。' : '校验通过，可准备发布。'
    );
  };

  const openPublish = async () => {
    if (!skill) return;
    const saved = await saveCurrentFile();
    if (!saved) return;
    resetDraftCompare();
    setPublishVersion(nextAvailablePatchVersion(saved.publishedVersion, saved.versions));
    setPublishNote('收窄触发范围，补充 Spark 慢任务诊断步骤。');
    setModal('publish');
  };

  const confirmPublish = async () => {
    if (!skill) return;
    if (!publishVersionValid) {
      showToast('版本号必须使用 major.minor.patch 格式。');
      return;
    }
    try {
      const saved = await saveCurrentFile();
      if (!saved) return;
      const body: PublishSkillRequest = {
        version: normalizedPublishVersion,
        note: publishNote,
        confirmed: true,
      };
      const next = await apiRequest<SkillDto>(`/skills/${saved.summary.id}/publish`, {
        method: 'POST',
        json: body,
      });
      syncSkill(next);
      setModal(null);
      setStage('editor');
      resetDraftCompare();
      showToast(`已发布 v${next.publishedVersion}，历史版本保持不可变。`);
    } catch (reason) {
      showToast(reason instanceof Error ? reason.message : String(reason));
    }
  };

  const sendAssistantMessage = async (
    message: string,
    options: { focus?: boolean; stayInAssistantFocus?: boolean } = {}
  ) => {
    if (!skill || !message.trim()) return;
    const focus = options.focus ?? false;
    const previous = skill;
    await saveCurrentFile();
    const body: AssistantMessageRequest = { message, focus };
    const next = await apiRequest<SkillDto>(`/skills/${skill.summary.id}/assistant/messages`, {
      method: 'POST',
      json: body,
    });
    if (!didDraftContentChange(previous, next)) {
      syncSkill(next);
      setInspect('assistant');
      if (!focus && !options.stayInAssistantFocus) setPage('workspace');
      showToast('助手已回复，未产生新的草稿改动。');
      return;
    }
    const diffFile = resolveDraftDiffReviewFile(next, selectedFile);
    if (!diffFile) {
      syncSkill(next);
      resetDraftCompare();
      setPage('workspace');
      setStage('editor');
      setInspect('assistant');
      showToast('助手已更新草稿内容，但当前没有待审查差异。');
      return;
    }
    setSelectedFile(diffFile);
    await reviewDraftDiff(next, diffFile);
    setPage('workspace');
    setStage('diff');
    showToast('助手修改已进入草稿，可在 Diff 中审查。');
  };

  const compareVersions = async () => {
    if (!skill) return;
    const targetState = getRollbackTargetState(skill);
    if (!targetState.usable) {
      showToast(targetState.reason);
      return;
    }
    const body: CompareVersionsRequest = {
      targetVersion: skill.rollbackTarget,
      filePath: CORE_FILE,
    };
    const response = await apiRequest<VersionDiffResponse>(
      `/skills/${skill.summary.id}/compare-versions`,
      {
        method: 'POST',
        json: body,
      }
    );
    syncSkill(response.skill);
    setVersionDiff(response);
    setCompareMode('versions');
    setSelectedFile(CORE_FILE);
    setModal(null);
    setPage('workspace');
    setStage('diff');
    showToast(`已打开版本对比：v${response.baseVersion} vs v${response.targetVersion}。`);
  };

  const confirmRollback = async () => {
    if (!skill) return;
    const targetState = getRollbackTargetState(skill);
    if (!targetState.usable) {
      showToast(targetState.reason);
      return;
    }
    const body: RollbackSkillRequest = { targetVersion: skill.rollbackTarget, confirmed: true };
    const next = await apiRequest<SkillDto>(`/skills/${skill.summary.id}/rollback`, {
      method: 'POST',
      json: body,
    });
    syncSkill(next);
    setModal(null);
    resetDraftCompare();
    showToast('已回滚当前发布指针，历史版本快照未被修改。');
  };

  const createSkill = async () => {
    if (!(await saveActiveDraftForTransition())) return;
    const body: CreateSkillRequest = { name: newSkillName, description: newSkillDescription };
    const next = await apiRequest<SkillDto>('/skills', {
      method: 'POST',
      json: body,
    });
    syncSkill(next);
    setSelectedFile(CORE_FILE);
    setModal(null);
    openDraftWorkspace('editor');
    showToast('已创建 Skill 草稿，并打开工作区。');
  };

  const importPackage = async () => {
    try {
      if (!(await saveActiveDraftForTransition())) return;
      const body = parseImportPackageJson(importPackageText);
      const next = await apiRequest<SkillDto>('/skills/import-package', {
        method: 'POST',
        json: body,
      });
      syncSkill(next);
      const initialFile = next.files[CORE_FILE] ? CORE_FILE : (next.fileOrder[0] ?? CORE_FILE);
      setSelectedFile(initialFile);
      setModal(null);
      setPage('workspace');
      const diffFile = resolveDraftDiffReviewFile(next, initialFile);
      if (diffFile) {
        setStage('diff');
        await reviewDraftDiff(next, diffFile);
        showToast('文件包已导入草稿，请先审查 Diff 并运行校验。');
      } else {
        resetDraftCompare();
        setStage('editor');
        showToast('文件包已导入，但没有草稿变更可审查。');
      }
    } catch (reason) {
      showToast(reason instanceof Error ? reason.message : String(reason));
    }
  };

  const addResource = async (path: ResourcePackagePath) => {
    if (!skill) return;
    try {
      const saved = await saveCurrentFile();
      if (!saved) return;
      const body: AddResourceRequest = { path };
      const next = await apiRequest<SkillDto>(`/skills/${saved.summary.id}/resources`, {
        method: 'POST',
        json: body,
      });
      syncSkill(next);
      setSelectedFile(path);
      resetDraftCompare();
      setStage('editor');
      setInspect('validation');
      showToast(`${path} 已加入草稿文件包，发布前需要 Diff 和校验。`);
    } catch (reason) {
      showToast(reason instanceof Error ? reason.message : String(reason));
    }
  };

  const moveResource = async (fromPath: ResourcePackagePath, toPath: ResourcePackagePath) => {
    if (!skill) return;
    try {
      const saved = await saveCurrentFile();
      if (!saved) return;
      const body: MoveResourceRequest = { fromPath, toPath };
      const next = await apiRequest<SkillDto>(`/skills/${saved.summary.id}/resources/move`, {
        method: 'POST',
        json: body,
      });
      syncSkill(next);
      setSelectedFile(toPath);
      resetDraftCompare();
      setStage('editor');
      setInspect('validation');
      showToast(`${fromPath} 已移动到 ${toPath}，发布后才会进入 agent 可读面。`);
    } catch (reason) {
      showToast(reason instanceof Error ? reason.message : String(reason));
    }
  };

  const deleteResource = async (path: ResourcePackagePath) => {
    if (!skill) return;
    try {
      const saved = await saveCurrentFile();
      if (!saved) return;
      const body: DeleteResourceRequest = { path };
      const next = await apiRequest<SkillDto>(`/skills/${saved.summary.id}/resources/delete`, {
        method: 'POST',
        json: body,
      });
      const nextDiffFile = resolveDraftDiffReviewFile(next, next.files[path] ? path : CORE_FILE);
      const nextSelection = next.files[path] ? path : (nextDiffFile ?? CORE_FILE);
      syncSkill(next);
      setSelectedFile(nextSelection);
      if (nextDiffFile) {
        await reviewDraftDiff(next, nextDiffFile);
        setStage('diff');
      } else {
        resetDraftCompare();
        setStage('editor');
      }
      setInspect('validation');
      showToast(`${path} 已进入删除草稿，请在 Diff 中审查。`);
    } catch (reason) {
      showToast(reason instanceof Error ? reason.message : String(reason));
    }
  };

  if (error) {
    return (
      <main className="boot-error">
        <AlertTriangle />
        <h1>API 连接失败</h1>
        <p>{error}</p>
        <button className="btn primary" onClick={() => window.location.reload()}>
          <RefreshCw size={16} /> 重新加载
        </button>
      </main>
    );
  }

  return (
    <div className="app">
      <aside className="sidebar">
        <div className="brand">
          <div className="brand-mark">SH</div>
          <div>
            <strong>Skill Hub</strong>
            <span>单用户 Skill 文件包工作台</span>
          </div>
        </div>

        <nav className="nav">
          {navGroups.map(group => (
            <div className="nav-group" key={group.label}>
              <div className="nav-label">{group.label}</div>
              {group.items.map(item => {
                const Icon = item.icon;
                return (
                  <button
                    className={`nav-btn ${page === item.page ? 'active' : ''}`}
                    key={item.page}
                    onClick={() => void switchPageAfterSaving(item.page)}
                  >
                    <Icon size={17} />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </div>
          ))}
        </nav>

        <div className="sidebar-footer">
          核心路径：选择 Skill，编辑文件包草稿，发布不可变版本，发布后 Agent View 只读可见。
        </div>
      </aside>

      <main className="main">
        <header className="topbar">
          <div className="search" aria-label="当前工作区上下文">
            <FolderTree size={16} />
            <span>Skill 文件包工作区：草稿、Diff、校验、发布、Agent View</span>
          </div>
          <div className="top-actions">
            <button className="btn" onClick={() => void openModalAfterSaving('import-package')}>
              <FilePlus2 size={16} /> 导入文件包
            </button>
            <button className="btn primary" onClick={() => void openModalAfterSaving('new-skill')}>
              <Plus size={16} /> 新建 Skill
            </button>
          </div>
        </header>

        <section className="content">
          {page === 'skillCenter' && (
            <SkillCenterPage
              skills={visibleSkills}
              selectedSkill={skill ?? undefined}
              draftOnly={draftOnly}
              agentReadableOnly={agentReadableOnly}
              onToggleDraft={() => setDraftOnly(value => !value)}
              onToggleReadable={() => setAgentReadableOnly(value => !value)}
              onCreate={() => void openModalAfterSaving('new-skill')}
              onImport={() => void openModalAfterSaving('import-package')}
              onSelectSkill={async id => {
                await loadSkillAfterSavingActiveDraft(id);
                setPage('skillCenter');
              }}
              onOpenWorkspace={async id => {
                await loadSkillAfterSavingActiveDraft(id);
                openDraftWorkspace('editor');
              }}
              onOpenAssistant={async id => {
                await loadSkillAfterSavingActiveDraft(id);
                openDraftWorkspace('editor');
                setInspect('assistant');
              }}
              onOpenDiff={async id => {
                const next = await loadSkillAfterSavingActiveDraft(id);
                setPage('workspace');
                setInspect('validation');
                if (!hasDraftChanges(next)) {
                  resetDraftCompare();
                  setStage('diff');
                  showToast('当前没有草稿变更可审查。');
                  return;
                }
                const diffFile = resolveDraftDiffReviewFile(next, CORE_FILE);
                if (!diffFile) {
                  resetDraftCompare();
                  setStage('diff');
                  showToast('当前没有草稿变更可审查。');
                  return;
                }
                await reviewDraftDiff(next, diffFile);
                setStage('diff');
                showToast('已从 Skill 中心打开草稿 Diff 审查。');
              }}
              onOpenVersions={async id => {
                await loadSkillAfterSavingActiveDraft(id);
                resetDraftCompare();
                setPage('workspace');
                setStage('editor');
                setInspect('versions');
              }}
              onOpenAgentView={async id => {
                await loadSkillAfterSavingActiveDraft(id);
                showDraftAgentView();
              }}
              getDraftDiffStatus={getDraftDiffStatus}
              selectedId={skill?.summary.id}
            />
          )}

          {page === 'workspace' && skill && (
            <WorkspacePage
              skill={skill}
              selectedFile={selectedFile}
              selectedFileState={selectedFileState}
              stage={stage}
              inspect={inspect}
              compareMode={compareMode}
              versionDiff={versionDiff}
              activeDiff={activeDiff}
              agentView={skill.agentViewDraft}
              onSelectFile={async path => {
                await saveCurrentFile();
                setSelectedFile(path);
                resetDraftCompare();
              }}
              onDraftChange={updateDraftContent}
              onSwitchStage={next => void switchStage(next)}
              onSwitchInspect={setInspect}
              onSave={async () => {
                await saveCurrentFile();
                showToast('草稿已保存。');
              }}
              onValidate={() => void runValidation()}
              onPublish={() => void openPublish()}
              onOpenDiff={openDraftDiffReview}
              onCompareVersions={() => void compareVersions()}
              onRollback={() => setModal('rollback')}
              onOpenAgentView={openDraftAgentView}
              onAddResource={addResource}
              onMoveResource={moveResource}
              onDeleteResource={deleteResource}
              assistantInput={assistantInput}
              setAssistantInput={setAssistantInput}
              onAssistantSend={() => {
                const text = assistantInput;
                setAssistantInput('');
                void sendAssistantMessage(text);
              }}
              onAssistantFocus={() => {
                setInspect('assistant');
                void sendAssistantMessage('发布说明', { focus: true, stayInAssistantFocus: true });
              }}
            />
          )}

          {!skill && isSkillRequiredPage(page) && (
            <SkillRequiredEmpty
              page={page}
              onOpenSkillCenter={() => setPage('skillCenter')}
              onCreate={() => setModal('new-skill')}
            />
          )}
        </section>
      </main>

      {modal === 'new-skill' && (
        <ModalShell title="新建 Skill" onClose={() => setModal(null)}>
          <div className="field">
            <label>Skill name</label>
            <input value={newSkillName} onChange={event => setNewSkillName(event.target.value)} />
          </div>
          <div className="field">
            <label>description</label>
            <textarea
              value={newSkillDescription}
              onChange={event => setNewSkillDescription(event.target.value)}
            />
          </div>
          <div className="field">
            <label>初始化内容</label>
            <Tags values={[CORE_FILE, OPENAI_AGENT_FILE, '草稿工作区']} />
          </div>
          <IssueList
            issues={[
              {
                type: 'warn',
                title: '创建后进入草稿',
                desc: '不会自动发布，必须先校验。',
              },
            ]}
          />
          <div className="modal-foot">
            <button className="btn" onClick={() => setModal(null)}>
              取消
            </button>
            <button
              className="btn"
              onClick={() => {
                setNewSkillName('new-skill');
                setNewSkillDescription('Describe when this skill should be used.');
              }}
            >
              <FilePlus2 size={16} /> 生成模板
            </button>
            <button className="btn primary" onClick={() => void createSkill()}>
              <Plus size={16} /> 创建并打开工作区
            </button>
          </div>
        </ModalShell>
      )}

      {modal === 'import-package' && (
        <ModalShell title="导入 Skill 文件包" badge="files -> draft" onClose={() => setModal(null)}>
          <div className="field">
            <label>文件包 JSON</label>
            <textarea
              className="code-input"
              value={importPackageText}
              onChange={event => setImportPackageText(event.target.value)}
            />
          </div>
          <IssueList
            issues={[
              {
                type: 'warn',
                title: '导入动作',
                desc: '导入内容只进入草稿；发布前仍必须审查 Diff、运行校验并由用户确认。',
              },
              {
                type: 'good',
                title: '文件边界',
                desc: `支持 ${CORE_FILE}、${OPENAI_AGENT_FILE}、scripts/、references/ 和 assets/ 下的资源。`,
              },
            ]}
          />
          <div className="modal-foot">
            <button className="btn" onClick={() => setModal(null)}>
              取消
            </button>
            <button className="btn" onClick={() => setImportPackageText(defaultImportPackageText)}>
              <FilePlus2 size={16} /> 填入示例
            </button>
            <button className="btn primary" onClick={() => void importPackage()}>
              <FolderTree size={16} /> 导入并审查 Diff
            </button>
          </div>
        </ModalShell>
      )}

      {modal === 'publish' && skill && (
        <ModalShell
          title="发布 Skill 版本"
          badge={`draft -> v${normalizedPublishVersion || publishVersion}`}
          onClose={() => setModal(null)}
        >
          <div className="field">
            <label>版本号</label>
            <input
              value={publishVersion}
              onChange={event => setPublishVersion(event.target.value)}
            />
          </div>
          <div className="field">
            <label>发布说明</label>
            <textarea value={publishNote} onChange={event => setPublishNote(event.target.value)} />
          </div>
          <h3 className="section-heading">发布门禁</h3>
          <GateChecklist skill={skill} />
          <IssueList
            issues={[
              {
                type: 'warn',
                title: '发布动作',
                desc: `基于 v${skill.publishedVersion} 的草稿将生成新的不可变版本；当前有 ${skill.changedFiles.length} 个文件存在草稿差异。`,
              },
              ...publishVersionIssues,
              ...skill.gateIssues,
            ]}
          />
          <div className="modal-foot">
            <button className="btn" onClick={() => setModal(null)}>
              取消
            </button>
            <button
              className="btn"
              onClick={() => {
                setModal(null);
                openDraftDiffReview();
              }}
            >
              <GitCompare size={16} /> 查看 Diff
            </button>
            <button
              className="btn primary"
              disabled={!skill.canPublish || !publishVersionValid}
              onClick={() => void confirmPublish()}
            >
              <Rocket size={16} /> 确认发布
            </button>
          </div>
        </ModalShell>
      )}

      {modal === 'rollback' && skill && (
        <ModalShell title="回滚发布指针" badge="current -> target" onClose={() => setModal(null)}>
          <IssueList
            issues={[
              {
                type: 'warn',
                title: '当前发布指针',
                desc: `当前对 agent 生效的是 v${skill.publishedVersion}。`,
              },
              {
                type: !canUseRollbackTarget ? 'warn' : skill.versionCompareViewed ? 'good' : 'bad',
                title: '版本比较',
                desc: !canUseRollbackTarget
                  ? (rollbackTargetState?.reason ??
                    '当前没有历史版本目标；发布新版本后才能比较并回滚。')
                  : skill.versionCompareViewed
                    ? `已比较 v${skill.publishedVersion} 和 v${skill.rollbackTarget}。`
                    : '回滚前必须先比较当前版本和目标版本。',
              },
              {
                type: canUseRollbackTarget ? 'bad' : 'warn',
                title: '回滚目标',
                desc: canUseRollbackTarget
                  ? `确认后只把发布指针切换到 v${skill.rollbackTarget}，不会改写任何历史快照。`
                  : (rollbackTargetState?.reason ??
                    '当前发布版本不能作为回滚目标；请选择历史版本快照。'),
              },
            ]}
          />
          <div className="modal-foot">
            <button className="btn" onClick={() => setModal(null)}>
              取消
            </button>
            <button
              className="btn"
              disabled={!canUseRollbackTarget}
              onClick={() => void compareVersions()}
            >
              <GitCompare size={16} /> 先比较版本
            </button>
            <button
              className="btn danger"
              disabled={!canUseRollbackTarget || !skill.versionCompareViewed}
              onClick={() => void confirmRollback()}
            >
              <Undo2 size={16} /> 确认切换指针
            </button>
          </div>
        </ModalShell>
      )}

      <div className={`toast ${toast ? 'show' : ''}`}>{toast}</div>
    </div>
  );
}

function SkillRequiredEmpty({
  page,
  onOpenSkillCenter,
  onCreate,
}: {
  page: SkillRequiredPage;
  onOpenSkillCenter: () => void;
  onCreate: () => void;
}) {
  const pageLabel = skillRequiredPageLabels[page];

  return (
    <div className="page-stack">
      <PageHead
        title={`${pageLabel} 需要 Skill 文件包`}
        description="选择文件包后显示草稿、Diff、版本和 Agent View。"
        actions={
          <>
            <button className="btn" onClick={onOpenSkillCenter}>
              <Box size={16} /> 返回 Skill 中心
            </button>
            <button className="btn primary" onClick={onCreate}>
              <Package size={16} /> 新建或导入
            </button>
          </>
        }
      />
      <section className="panel skill-required-empty">
        <EmptyState title="未选择 Skill" description="当前没有活动文件包。" />
        <Tags values={[CORE_FILE, 'agents/openai.yaml', 'scripts/', 'references/', 'assets/']} />
        <IssueList
          issues={[
            {
              type: 'good',
              title: '文件包工作区',
              desc: '编辑入口会围绕文件树、草稿、Diff、校验和发布门禁组织。',
            },
            {
              type: 'warn',
              title: '草稿优先',
              desc: '新建或导入后先进入草稿，发布前需要 Diff、校验和用户确认。',
            },
            {
              type: 'good',
              title: 'Agent 默认只读',
              desc: 'Agent 只能读取已发布 Agent View 和资源清单。',
            },
          ]}
        />
      </section>
    </div>
  );
}

function WorkspacePage({
  skill,
  selectedFile,
  selectedFileState,
  stage,
  inspect,
  compareMode,
  versionDiff,
  activeDiff,
  agentView,
  onSelectFile,
  onDraftChange,
  onSwitchStage,
  onSwitchInspect,
  onSave,
  onValidate,
  onPublish,
  onOpenDiff,
  onCompareVersions,
  onRollback,
  onOpenAgentView,
  onAddResource,
  onMoveResource,
  onDeleteResource,
  assistantInput,
  setAssistantInput,
  onAssistantSend,
  onAssistantFocus,
}: WorkspacePageProps) {
  const changedFileSet = new Set(skill.changedFiles);
  const hasDraftChangeFiles = hasDraftChanges(skill);
  const getTreeGroupChangedCount = (paths: EditableSkillPackagePath[]) =>
    paths.filter(path => changedFileSet.has(path)).length;
  const treeGroups = [
    { label: 'root', paths: skill.fileOrder.filter(path => !path.includes('/')) },
    { label: 'agents', paths: skill.fileOrder.filter(path => path.startsWith('agents/')) },
    { label: 'scripts', paths: skill.fileOrder.filter(path => path.startsWith('scripts/')) },
    { label: 'references', paths: skill.fileOrder.filter(path => path.startsWith('references/')) },
    { label: 'assets', paths: skill.fileOrder.filter(path => path.startsWith('assets/')) },
  ].map(group => ({ ...group, changedCount: getTreeGroupChangedCount(group.paths) }));

  const baseLabel =
    compareMode === 'versions' && versionDiff
      ? `v${versionDiff.baseVersion}`
      : `published v${skill.publishedVersion}`;
  const targetLabel =
    compareMode === 'versions' && versionDiff ? `v${versionDiff.targetVersion}` : 'draft';
  const workingScope =
    compareMode === 'versions' && versionDiff
      ? `history compare · v${versionDiff.baseVersion} -> v${versionDiff.targetVersion}`
      : stage === 'agentview'
        ? 'draft Agent View preview · not visible to agent until publish'
        : stage === 'diff'
          ? `draft vs published · ${selectedFile}`
          : `draft editor · ${selectedFile}`;
  const agentBoundaryLabel = isAgentReadable(skill.summary.agentAccess)
    ? 'agent reads published only'
    : `${formatAgentAccess(skill.summary.agentAccess)} · draft hidden from agent`;
  const selectedFileIssueCount = getFileIssueCount(skill, selectedFile);
  const stageStatus = getStageStatus(skill, selectedFile, selectedFileIssueCount);
  const diffReviewStatus: ToneStatusItem =
    compareMode === 'versions' && versionDiff
      ? { label: 'Review', value: 'history compare only', state: 'info' }
      : skill.diffViewed
        ? { label: 'Review', value: 'evidence recorded', state: 'ok' }
        : hasDraftChangeFiles
          ? { label: 'Review', value: 'required before publish', state: 'bad' }
          : { label: 'Review', value: 'clean package', state: 'warn' };
  const diffNote =
    compareMode === 'versions'
      ? '当前展示两个不可变版本快照之间的差异，用于回滚前判断行为变化。'
      : hasDraftChangeFiles
        ? '当前草稿差异包含人工编辑和助手建议；来源列用于提示变更来自手动编辑还是助手建议。'
        : '当前没有草稿差异；先编辑草稿、导入文件包或调整资源后再进行发布前 Diff 审查。';
  const inspectorStatus = getInspectorStatus(skill);
  const diffOriginal =
    compareMode === 'versions' && versionDiff
      ? diffLinesToText(activeDiff, 'base')
      : (selectedFileState?.published ?? '');
  const diffModified =
    compareMode === 'versions' && versionDiff
      ? diffLinesToText(activeDiff, 'target')
      : (selectedFileState?.draft ?? '');
  const selectedResourcePath = isResourcePackagePath(selectedFile) ? selectedFile : null;

  return (
    <div className="workspace-shell">
      <aside className="file-pane">
        <div className="pane-title">
          <strong>文件包</strong>
          <span>draft · {skill.changedFiles.length} changes</span>
        </div>
        <div className="file-tree">
          {treeGroups.map(group => (
            <div key={group.label}>
              {group.label !== 'root' && (
                <div className="tree-folder">
                  <FolderTree size={14} />
                  <span>{group.label}</span>
                  <em>
                    {group.paths.length}
                    {group.changedCount ? ` / ${group.changedCount} draft` : ''}
                  </em>
                </div>
              )}
              {group.paths.map(path => {
                const label = group.label === 'root' ? path : path.slice(group.label.length + 1);
                const file = skill.files[path];
                const changed = changedFileSet.has(path);
                const draftSource = sourceForDraftChange(file, changed);
                const fileIssueCount = getFileIssueCount(skill, path);
                return (
                  <button
                    className={`tree-item ${group.label !== 'root' ? 'indent' : ''} ${selectedFile === path ? 'active' : ''}`}
                    key={path}
                    onClick={() => void onSelectFile(path)}
                  >
                    {fileIcon(path)}
                    <span>{label}</span>
                    {(changed || fileIssueCount > 0) && (
                      <span className="tree-meta">
                        {changed && draftSource && (
                          <em
                            className={`tree-source ${draftSource}`}
                            title={`draft source: ${draftSource}`}
                          >
                            {formatDraftSourceBadge(draftSource)}
                          </em>
                        )}
                        {fileIssueCount > 0 && (
                          <em
                            className="file-issue-badge"
                            title={`${fileIssueCount} validation or gate issues`}
                          >
                            {fileIssueCount}
                          </em>
                        )}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          ))}
          <ResourceTools
            skill={skill}
            selectedResourcePath={selectedResourcePath}
            onAddResource={onAddResource}
            onMoveResource={onMoveResource}
            onDeleteResource={onDeleteResource}
          />
        </div>
      </aside>

      <section className="work-pane">
        <header className="work-head">
          <div className="work-title">
            <strong>{skill.summary.name}</strong>
            <span>
              base v{skill.publishedVersion} · draft{' '}
              {skill.changedFiles.length ? 'has changes' : 'clean'} · {agentBoundaryLabel}
            </span>
          </div>
          <div className="top-actions">
            <button
              className="btn"
              title="切换到 Agent View，检查发布后 agent 可读取的内容"
              onClick={() => void onOpenAgentView()}
            >
              <Bot size={16} /> Agent View
            </button>
            <button className="btn" onClick={() => void onSave()}>
              <Save size={16} /> 保存草稿
            </button>
            <button
              className="btn"
              disabled={skill.changedFiles.length === 0}
              title={
                skill.changedFiles.length
                  ? '查看 draft vs published Diff'
                  : '当前没有草稿变更可审查'
              }
              onClick={onOpenDiff}
            >
              <GitCompare size={16} /> 审查 Diff
            </button>
            <button className="btn" onClick={onValidate}>
              <CheckCircle2 size={16} /> 运行校验
            </button>
            <button
              className="btn primary"
              disabled={!skill.canPublish}
              title={
                skill.canPublish
                  ? '发布新的不可变版本'
                  : '发布前必须查看 Diff、运行校验并修复阻断问题'
              }
              onClick={onPublish}
            >
              <Rocket size={16} /> 发布
            </button>
          </div>
        </header>

        <WorkspaceStatusBar skill={skill} workingScope={workingScope} />

        <nav className="tabs">
          {stageTabs.map(([value, label, Icon]) => {
            const status = stageStatus[value];
            return (
              <button
                className={`tab ${stage === value ? 'active' : ''}`}
                key={value}
                onClick={() => onSwitchStage(value)}
              >
                <Icon size={15} />
                <span className="tab-label">{label}</span>
                <em
                  className={`tab-badge ${status.state}`}
                  title={`${status.label}: ${status.value}`}
                >
                  {status.value}
                </em>
              </button>
            );
          })}
        </nav>

        <FileContextBar
          filePath={selectedFile}
          file={selectedFileState}
          agentAccess={skill.summary.agentAccess}
          fileIssueCount={selectedFileIssueCount}
        />

        {stage === 'editor' && (
          <Suspense fallback={<EditorLoading label="加载编辑器" />}>
            <MonacoTextEditor
              path={selectedFile}
              value={selectedFileState?.draft ?? ''}
              onChange={onDraftChange}
            />
          </Suspense>
        )}

        {stage === 'preview' && <Preview filePath={selectedFile} file={selectedFileState} />}

        {stage === 'diff' && (
          <Suspense fallback={<EditorLoading label="加载 Diff 视图" />}>
            <DiffView
              diff={activeDiff}
              baseLabel={`${baseLabel} / ${selectedFile}`}
              targetLabel={`${targetLabel} / ${selectedFile}`}
              originalPath={selectedFile}
              modifiedPath={selectedFile}
              original={diffOriginal}
              modified={diffModified}
              reviewStatus={diffReviewStatus}
              note={diffNote}
            />
          </Suspense>
        )}

        {stage === 'agentview' && (
          <AgentViewPanel
            view={agentView}
            publishedView={skill.agentViewPublished}
            agentAccess={skill.summary.agentAccess}
          />
        )}
      </section>

      <aside className="right-pane">
        <div className="inspect-tabs">
          {inspectTabs.map(([value, label, Icon]) => (
            <button
              className={`inspect-tab ${inspect === value ? 'active' : ''}`}
              key={value}
              onClick={() => onSwitchInspect(value)}
            >
              <Icon size={14} />
              <span>{label}</span>
              <em className={`inspect-tab-badge ${inspectorStatus[value].state}`}>
                {inspectorStatus[value].value}
              </em>
            </button>
          ))}
        </div>
        <div className="inspector">
          {inspect === 'validation' && (
            <>
              <h3>校验结果</h3>
              <ValidationSummary skill={skill} />
              <IssueList issues={skill.validationIssues} />
              <h3 className="section-heading">发布门禁</h3>
              <GateChecklist skill={skill} />
              <WorkspaceGuidance skill={skill} />
              <IssueList issues={skill.gateIssues.filter(issue => !issue.file)} />
              <div className="gate-summary">
                <LockKeyhole size={15} />
                <span>{skill.canPublish ? '发布门禁通过' : '发布门禁阻断'}</span>
              </div>
            </>
          )}
          {inspect === 'versions' && (
            <WorkspaceVersionInspector
              skill={skill}
              onCompareVersions={onCompareVersions}
              onRollback={onRollback}
            />
          )}
          {inspect === 'assistant' && (
            <WorkspaceAssistantInspector
              skill={skill}
              onOpenDiff={onOpenDiff}
              onAssistantFocus={onAssistantFocus}
            />
          )}
        </div>

        <div className="assistant">
          <div className="assistant-head">
            <div className="assistant-head-copy">
              <strong>对话式修改</strong>
              <span>修改进入草稿 · 发布前必须审查 Diff</span>
            </div>
            <button
              className="assistant-focus-mini"
              title="生成发布说明建议，不写草稿、不发布"
              aria-label="生成发布说明建议"
              onClick={onAssistantFocus}
            >
              <Bot size={14} />
              <span>发布说明</span>
            </button>
          </div>
          <div className="assistant-log">
            {skill.assistantMessages.map(message => (
              <div
                className={`msg ${message.role === 'user' ? 'user' : ''}`}
                key={`${message.at}-${message.text}`}
              >
                {message.text}
              </div>
            ))}
          </div>
          <div className="assistant-input">
            <input
              value={assistantInput}
              placeholder="描述要修改的 Skill 草稿"
              onChange={event => setAssistantInput(event.target.value)}
              onKeyDown={event => {
                if (event.key === 'Enter') onAssistantSend();
              }}
            />
            <button onClick={onAssistantSend} aria-label="发送助手消息">
              <Send size={16} />
            </button>
          </div>
        </div>
      </aside>
    </div>
  );
}

function ResourceTools({
  skill,
  selectedResourcePath,
  onAddResource,
  onMoveResource,
  onDeleteResource,
}: {
  skill: SkillDto;
  selectedResourcePath: ResourcePackagePath | null;
  onAddResource: (path: ResourcePackagePath) => Promise<void>;
  onMoveResource: (fromPath: ResourcePackagePath, toPath: ResourcePackagePath) => Promise<void>;
  onDeleteResource: (path: ResourcePackagePath) => Promise<void>;
}) {
  const [newResourcePath, setNewResourcePath] = useState('references/new-diagnosis-note.md');
  const [renamePath, setRenamePath] = useState(selectedResourcePath ?? '');
  const addPath = isResourcePackagePath(newResourcePath) ? newResourcePath : null;
  const renameTargetPath = isResourcePackagePath(renamePath) ? renamePath : null;
  const selectedResource = selectedResourcePath ? skill.files[selectedResourcePath] : undefined;
  const selectedResourceChanged = selectedResource
    ? selectedResource.draft !== selectedResource.published
    : false;
  const selectedResourceSource = selectedResource
    ? sourceForDraftChange(selectedResource, selectedResourceChanged)
    : '';
  const canAdd = Boolean(addPath && !skill.files[addPath]);
  const canMove = Boolean(
    selectedResourcePath &&
    renameTargetPath &&
    selectedResourcePath !== renameTargetPath &&
    !skill.files[renameTargetPath]
  );

  useEffect(() => {
    setRenamePath(selectedResourcePath ?? '');
  }, [selectedResourcePath]);

  return (
    <section className="resource-tools" aria-label="资源文件操作">
      <div className="resource-tools-head">
        <strong>资源操作</strong>
        <span>进入草稿 · 发布前审查</span>
      </div>
      <div className="resource-tools-row">
        <input
          value={newResourcePath}
          onChange={event => setNewResourcePath(event.target.value)}
          placeholder="references/new-note.md"
          aria-label="新增资源路径"
        />
        <button
          className="btn"
          disabled={!canAdd}
          title={
            canAdd ? '新增资源草稿' : '路径必须在 scripts/、references/ 或 assets/ 下且不能重复'
          }
          onClick={() => {
            if (addPath) void onAddResource(addPath);
          }}
        >
          <FilePlus2 size={15} /> 新增
        </button>
      </div>

      <div className="resource-selection">
        <span>{selectedResourcePath ? selectedResourcePath : '选择资源文件后可移动或删除'}</span>
        {selectedResourceSource ? (
          <em className={`tree-source ${selectedResourceSource}`}>
            {formatDraftSourceBadge(selectedResourceSource)}
          </em>
        ) : (
          selectedResource && <em className="resource-clean">clean</em>
        )}
      </div>

      <div className="resource-tools-row">
        <input
          value={renamePath}
          disabled={!selectedResourcePath}
          onChange={event => setRenamePath(event.target.value)}
          placeholder="references/renamed-note.md"
          aria-label="移动资源目标路径"
        />
        <button
          className="btn"
          disabled={!canMove}
          title={canMove ? '移动资源草稿' : '选择资源，并输入不重复的合法目标路径'}
          onClick={() => {
            if (selectedResourcePath && renameTargetPath)
              void onMoveResource(selectedResourcePath, renameTargetPath);
          }}
        >
          <Wrench size={15} /> 移动
        </button>
      </div>

      <button
        className="btn danger resource-delete"
        disabled={!selectedResourcePath}
        title={
          selectedResourcePath ? '删除会进入草稿，发布前可在 Diff 中审查' : '先选择一个资源文件'
        }
        onClick={() => {
          if (selectedResourcePath) void onDeleteResource(selectedResourcePath);
        }}
      >
        <Trash2 size={15} /> 删除选中资源
      </button>
    </section>
  );
}

function formatDraftSourceBadge(source: DraftSource): string {
  return draftSourceBadgeLabel[source];
}

function FileContextBar({
  filePath,
  file,
  agentAccess,
  fileIssueCount,
}: {
  filePath: EditableSkillPackagePath;
  file?: SkillFileState;
  agentAccess: SkillDto['summary']['agentAccess'];
  fileIssueCount: number;
}) {
  if (!file) {
    return (
      <div className="file-context-bar">
        <div className="file-context-main">
          <FileText size={15} />
          <strong>未选择文件</strong>
        </div>
      </div>
    );
  }

  const draftState = getResourceDraftState(file);
  const changed = file.draft !== file.published;
  const source = sourceForFileContext(file);
  const agentVisibility = changed
    ? 'draft hidden from agent'
    : isAgentReadable(agentAccess)
      ? 'published readable'
      : formatAgentAccess(agentAccess);

  return (
    <div className="file-context-bar">
      <div className="file-context-main">
        {fileIcon(filePath)}
        <strong>{filePath}</strong>
      </div>
      <div className="file-context-meta">
        <span className={`status ${draftStateClass(draftState)}`}>
          {formatDraftState(draftState)}
        </span>
        <span className={`status ${fileIssueCount ? 'bad' : 'ok'}`}>
          {fileIssueCount ? `${fileIssueCount} file issues` : 'no file issues'}
        </span>
        <span>{file.kind}</span>
        <span>source: {source}</span>
        <span>agent: {agentVisibility}</span>
      </div>
    </div>
  );
}

function getFileIssueCount(
  skill: Pick<SkillDto, 'validationIssues' | 'gateIssues'>,
  path: EditableSkillPackagePath
): number {
  return [...skill.validationIssues, ...skill.gateIssues].filter(issue => issue.file === path)
    .length;
}

function formatDraftState(state: ResourceDraftState): string {
  return resourceDraftStateLabel[state];
}

const publishGateStatusValue = {
  ready: 'ready for confirmation',
  draft: 'waiting for draft',
  diff: 'needs diff review',
  validation: 'needs validation',
  blocking: 'fix blockers',
  unknown: 'blocked',
} as const satisfies Record<PublishGateBlocker, string>;

const draftDiffStatusValue = {
  reviewed: 'reviewed',
  required: 'required',
  clean: 'clean',
} as const satisfies Record<DraftReviewState, string>;

const draftDiffGateStatusValue = {
  reviewed: '已审查',
  required: '未查看',
  clean: 'clean',
} as const satisfies Record<DraftReviewState, string>;

const assistantReviewPathValue = {
  reviewed: 'Diff reviewed',
  required: 'Diff required',
  clean: 'clean package',
} as const satisfies Record<DraftReviewState, string>;

function getDraftReviewState(
  diffViewed: boolean | undefined,
  hasDraftChangeFiles: boolean
): DraftReviewState {
  if (diffViewed) return 'reviewed';
  return hasDraftChangeFiles ? 'required' : 'clean';
}

function getDraftDiffStatus(
  diffViewed: boolean | undefined,
  hasDraftChangeFiles: boolean
): ToneStatusItem {
  const reviewState = getDraftReviewState(diffViewed, hasDraftChangeFiles);
  return {
    label: 'Diff',
    value: draftDiffStatusValue[reviewState],
    state: reviewState === 'reviewed' ? 'ok' : reviewState === 'required' ? 'bad' : 'warn',
  };
}

function getDraftDiffGateStatus(
  diffViewed: boolean | undefined,
  hasDraftChangeFiles: boolean
): ToneStatusItem {
  const reviewState = getDraftReviewState(diffViewed, hasDraftChangeFiles);
  return {
    label: 'Diff',
    value: draftDiffGateStatusValue[reviewState],
    state: reviewState === 'reviewed' ? 'ok' : reviewState === 'required' ? 'bad' : 'warn',
  };
}

function getAssistantReviewPath(
  diffViewed: boolean | undefined,
  hasDraftChangeFiles: boolean
): string {
  return assistantReviewPathValue[getDraftReviewState(diffViewed, hasDraftChangeFiles)];
}

function getPublishGateBlocker(
  skill: Pick<
    SkillDto,
    'canPublish' | 'changedFiles' | 'diffViewed' | 'validationRun' | 'validationIssues'
  >
): PublishGateBlocker {
  if (skill.canPublish) return 'ready';
  if (!hasDraftChanges(skill)) return 'draft';
  if (!skill.diffViewed) return 'diff';
  if (!skill.validationRun) return 'validation';
  if (hasBlockingIssues(skill.validationIssues)) return 'blocking';
  return 'unknown';
}

function getPublishGateStatus(skill: SkillDto): ToneStatusItem {
  const blocker = getPublishGateBlocker(skill);
  return {
    label: 'Publish gate',
    value: publishGateStatusValue[blocker],
    state: blocker === 'ready' ? 'ok' : 'bad',
  };
}

function WorkspaceStatusBar({ skill, workingScope }: { skill: SkillDto; workingScope: string }) {
  const hasBlocking = hasBlockingIssues(skill.validationIssues);
  const hasDraftChangeFiles = hasDraftChanges(skill);
  const diffStatus = getDraftDiffStatus(skill.diffViewed, hasDraftChangeFiles);
  const items: ToneStatusItem[] = [
    {
      label: 'Current view',
      value: workingScope,
      state: 'info',
    },
    {
      label: 'Draft',
      value: hasDraftChangeFiles ? `${skill.changedFiles.length} changed files` : 'clean',
      state: hasDraftChangeFiles ? 'ok' : 'warn',
    },
    diffStatus,
    {
      label: 'Validation',
      value: skill.validationRun ? (hasBlocking ? 'blocking issues' : 'passed') : 'not run',
      state: skill.validationRun ? (hasBlocking ? 'bad' : 'ok') : 'warn',
    },
    getPublishGateStatus(skill),
    {
      label: 'Agent',
      value: isAgentReadable(skill.summary.agentAccess)
        ? 'published read-only'
        : formatAgentAccess(skill.summary.agentAccess),
      state: agentAccessClass(skill.summary.agentAccess),
    },
  ];

  return (
    <div className="workflow-bar">
      {items.map(item => (
        <div className={`workflow-item ${item.state}`} key={item.label}>
          <span>{item.label}</span>
          <strong>{item.value}</strong>
        </div>
      ))}
    </div>
  );
}

function ValidationSummary({ skill }: { skill: SkillDto }) {
  const hasBlocking = hasBlockingIssues(skill.validationIssues);
  const issueCount = skill.validationIssues.filter(issue => issue.type !== 'good').length;
  const state: UiTone = skill.validationRun ? (hasBlocking ? 'bad' : 'ok') : 'warn';
  const title = skill.validationRun ? (hasBlocking ? '校验失败' : '校验通过') : '校验未运行';
  const desc = skill.validationRun
    ? hasBlocking
      ? '存在阻断错误；修复后需要重新查看 Diff 并运行校验。'
      : '当前草稿没有阻断错误；发布仍需要草稿、Diff 和用户确认同时满足。'
    : '运行校验会刷新发布门禁、文件问题和助手上下文。';

  return (
    <div className={`validation-summary ${state}`}>
      <div>
        <strong>{title}</strong>
        <span>{desc}</span>
      </div>
      <em>{skill.validationRun ? `${issueCount} issues` : 'pending'}</em>
    </div>
  );
}

function GateChecklist({ skill }: { skill: SkillDto }) {
  const hasBlocking = hasBlockingIssues(skill.validationIssues);
  const hasDraftChangeFiles = hasDraftChanges(skill);
  const diffStatus = getDraftDiffGateStatus(skill.diffViewed, hasDraftChangeFiles);
  const items: ToneStatusItem[] = [
    {
      label: '草稿',
      value: hasDraftChangeFiles ? `${skill.changedFiles.length} files` : 'clean',
      state: hasDraftChangeFiles ? 'ok' : 'bad',
    },
    diffStatus,
    {
      label: '校验',
      value: skill.validationRun ? (hasBlocking ? '失败' : '通过') : '未运行',
      state: skill.validationRun ? (hasBlocking ? 'bad' : 'ok') : 'warn',
    },
    {
      label: '阻断',
      value: hasBlocking ? '存在' : '无',
      state: hasBlocking ? 'bad' : 'ok',
    },
    {
      label: 'Agent',
      value: isAgentReadable(skill.summary.agentAccess)
        ? 'published read-only'
        : formatAgentAccessCn(skill.summary.agentAccess),
      state: agentAccessClass(skill.summary.agentAccess),
    },
  ];

  return (
    <div className="gate-checklist">
      {items.map(item => (
        <div className={`gate-check ${item.state}`} key={item.label}>
          <span>{item.label}</span>
          <strong>{item.value}</strong>
        </div>
      ))}
    </div>
  );
}

function getStageStatus(
  skill: SkillDto,
  selectedFile: EditableSkillPackagePath,
  selectedFileIssueCount: number
): Record<Stage, ToneStatusItem> {
  const selectedFileChanged = skill.changedFiles.includes(selectedFile);
  const hasDraftChangeFiles = hasDraftChanges(skill);
  const diffState = getDraftDiffStatus(skill.diffViewed, hasDraftChangeFiles);

  return {
    editor: {
      label: '编辑',
      value: selectedFileChanged ? 'draft' : 'clean',
      state: selectedFileChanged ? 'ok' : 'warn',
    },
    preview: {
      label: '预览',
      value: selectedFileIssueCount ? `${selectedFileIssueCount} issues` : 'ready',
      state: selectedFileIssueCount ? 'bad' : 'ok',
    },
    diff: diffState,
    agentview: {
      label: 'Agent View',
      value: isAgentReadable(skill.summary.agentAccess)
        ? 'read-only'
        : formatAgentAccess(skill.summary.agentAccess),
      state: agentAccessClass(skill.summary.agentAccess),
    },
  };
}

function getInspectorStatus(skill: SkillDto): Record<Inspect, ToneStatusItem> {
  const hasBlocking = hasBlockingIssues(skill.validationIssues);
  const rollbackTargetState = getRollbackTargetState(skill);
  const assistantDraftFiles = getAssistantDraftFiles(skill);
  return {
    validation: {
      label: '校验',
      value: skill.validationRun ? (hasBlocking ? 'failed' : 'passed') : 'pending',
      state: skill.validationRun ? (hasBlocking ? 'bad' : 'ok') : 'warn',
    },
    versions: {
      label: '版本',
      value: !rollbackTargetState.usable
        ? 'none'
        : skill.versionCompareViewed
          ? 'compared'
          : 'review',
      state: !rollbackTargetState.usable ? 'warn' : skill.versionCompareViewed ? 'ok' : 'warn',
    },
    assistant: {
      label: '助手',
      value: assistantDraftFiles.length ? `${assistantDraftFiles.length} drafts` : 'idle',
      state: assistantDraftFiles.length ? 'warn' : 'ok',
    },
  };
}

function WorkspaceVersionInspector({
  skill,
  onCompareVersions,
  onRollback,
}: {
  skill: SkillDto;
  onCompareVersions: () => void;
  onRollback: () => void;
}) {
  const currentVersion =
    skill.versions.find(version => version.status === 'Current') ?? skill.versions[0];
  const historicalVersions = skill.versions.filter(
    version => version.version !== currentVersion?.version
  );
  const rollbackTargetState = getRollbackTargetState(skill);
  const canUseRollbackTarget = rollbackTargetState.usable;
  const draftBaseline = skill.changedFiles.length
    ? `${skill.changedFiles.length} draft files vs v${skill.publishedVersion}`
    : `clean against v${skill.publishedVersion}`;

  return (
    <>
      <h3>版本上下文</h3>
      <div className="detail-section compact">
        <div className="kv">
          <div className="kv-row">
            <span>published pointer</span>
            <strong>v{skill.publishedVersion}</strong>
          </div>
          <div className="kv-row">
            <span>draft baseline</span>
            <strong>{draftBaseline}</strong>
          </div>
          <div className="kv-row">
            <span>rollback target</span>
            <strong>{rollbackTargetState.label}</strong>
          </div>
          <div className="kv-row">
            <span>agent version label</span>
            <strong>
              {currentVersion?.agent ?? agentAccessToVersionLabel(skill.summary.agentAccess)}
            </strong>
          </div>
        </div>
      </div>
      <IssueList
        issues={[
          {
            type: 'good',
            title: currentVersion ? `当前发布：v${currentVersion.version}` : '当前发布指针',
            desc: currentVersion
              ? `${currentVersion.status} · ${currentVersion.note}`
              : '当前发布指针用于生成 agent 可读取的 published Agent View。',
          },
          {
            type: historicalVersions.length ? 'warn' : 'good',
            title: `历史版本：${historicalVersions.length}`,
            desc: historicalVersions.length
              ? '版本比较和回滚确认留在当前工作区上下文中处理，不覆盖当前草稿。'
              : '暂无历史回滚目标；发布新版本后会形成不可变快照。',
          },
          {
            type: !canUseRollbackTarget ? 'warn' : skill.versionCompareViewed ? 'good' : 'warn',
            title: !canUseRollbackTarget
              ? '暂无可回滚历史版本'
              : skill.versionCompareViewed
                ? '回滚比较已查看'
                : '回滚前需要比较',
            desc: !canUseRollbackTarget
              ? rollbackTargetState.reason
              : skill.versionCompareViewed
                ? `已比较当前版本与 v${skill.rollbackTarget}，仍需用户确认才会切换发布指针。`
                : '先比较当前发布版本和回滚目标，再确认是否切换发布指针。',
          },
        ]}
      />
      <div className="inspector-actions">
        <button
          className="btn primary"
          disabled={!canUseRollbackTarget}
          onClick={onCompareVersions}
        >
          <History size={16} /> 比较回滚目标
        </button>
        <button
          className="btn danger"
          disabled={!canUseRollbackTarget || !skill.versionCompareViewed}
          title={
            skill.versionCompareViewed
              ? '打开回滚确认，切换当前发布指针'
              : '回滚前必须先比较版本 Diff'
          }
          onClick={onRollback}
        >
          <Undo2 size={16} /> 回滚指针
        </button>
      </div>
    </>
  );
}

function WorkspaceAssistantInspector({
  skill,
  onOpenDiff,
  onAssistantFocus,
}: {
  skill: SkillDto;
  onOpenDiff: () => void;
  onAssistantFocus: () => void;
}) {
  const assistantDraftFiles = getAssistantDraftFiles(skill);
  const assistantImpact = assistantDraftFiles.length
    ? assistantDraftFiles.slice(0, 4).join(', ')
    : 'no assistant draft';
  const hiddenImpactCount = Math.max(assistantDraftFiles.length - 4, 0);
  const reviewPath = getAssistantReviewPath(skill.diffViewed, hasDraftChanges(skill));

  return (
    <>
      <h3>助手上下文</h3>
      <div className="detail-section compact">
        <div className="kv">
          <div className="kv-row">
            <span>assistant scope</span>
            <strong>draft only</strong>
          </div>
          <div className="kv-row">
            <span>助手影响文件</span>
            <strong>{assistantDraftFiles.length}</strong>
          </div>
          <div className="kv-row">
            <span>review path</span>
            <strong>{reviewPath}</strong>
          </div>
        </div>
      </div>
      <IssueList
        issues={[
          {
            type: 'good',
            title: '助手修改进入草稿',
            desc: '助手可以辅助改写文件包草稿，但不会发布、回滚或跳过 Diff 与校验。',
          },
          {
            type: assistantDraftFiles.length ? 'warn' : 'good',
            title: assistantDraftFiles.length ? '助手草稿待审查' : '暂无助手草稿',
            desc: hiddenImpactCount
              ? `${assistantImpact} +${hiddenImpactCount} more`
              : assistantImpact,
          },
          {
            type: 'bad',
            title: '发布边界',
            desc: '助手不能直接发布、回滚或绕过用户确认；发布前必须审查 Diff 并运行校验。',
          },
        ]}
      />
      <div className="assistant-impact-list" aria-label="助手影响文件路径">
        {assistantDraftFiles.length ? (
          assistantDraftFiles.map(path => (
            <span key={path}>
              {fileIcon(path)}
              {path}
            </span>
          ))
        ) : (
          <span>
            <FileText size={14} />
            暂无助手草稿
          </span>
        )}
      </div>
      <div className="inspector-actions">
        <button
          className="btn"
          title="让助手聚焦当前草稿生成发布说明建议，不直接写草稿或发布"
          onClick={onAssistantFocus}
        >
          <Bot size={16} /> 生成发布说明
        </button>
        <button
          className="btn primary"
          disabled={!assistantDraftFiles.length}
          title={
            assistantDraftFiles.length
              ? '在当前文件工作区审查助手写入的草稿 Diff'
              : '当前没有助手写入的草稿'
          }
          onClick={onOpenDiff}
        >
          <GitCompare size={16} /> 审查助手草稿
        </button>
      </div>
    </>
  );
}

function getAssistantDraftFiles(skill: SkillDto): EditableSkillPackagePath[] {
  return skill.changedFiles
    .filter(path => skill.files[path]?.draftSource === 'assistant')
    .sort((left, right) => left.localeCompare(right));
}

function getWorkspaceNextActionIssue(skill: SkillDto): ValidationIssue {
  switch (getPublishGateBlocker(skill)) {
    case 'draft':
      return {
        type: 'warn',
        title: '下一步：编辑草稿',
        desc: '当前没有待发布差异；先在左侧文件包中编辑 SKILL.md、metadata 或资源文件。',
      };
    case 'diff':
      return {
        type: 'bad',
        title: '下一步：审查 Diff',
        desc: '草稿已有变更，发布前必须查看 draft vs published Diff。',
      };
    case 'validation':
      return {
        type: 'bad',
        title: '下一步：运行校验',
        desc: 'Diff 已查看，但校验结果尚未刷新，确认发布仍会被门禁阻断。',
      };
    case 'blocking':
      return {
        type: 'bad',
        title: '下一步：修复阻断',
        desc: '校验存在阻断错误；修复后需要重新查看 Diff 并运行校验。',
      };
    case 'ready':
      return {
        type: 'good',
        title: '下一步：用户确认发布',
        desc: '草稿、Diff 和校验已满足门禁，可以生成新的不可变版本。',
      };
    case 'unknown':
      return {
        type: 'warn',
        title: '下一步：重新检查门禁',
        desc: '门禁状态未通过；请确认草稿、Diff、校验和阻断项是否全部满足。',
      };
  }
}

function getWorkspaceAgentVisibilityIssue(skill: SkillDto): ValidationIssue {
  if (isAgentReadable(skill.summary.agentAccess)) {
    return {
      type: 'good',
      title: 'Agent 可见性：仅发布版',
      desc: 'agent 只读取当前 published Agent View；这里的草稿预览发布前只对用户可见。',
    };
  }

  return {
    type: 'warn',
    title: `Agent 可见性：${formatAgentAccessCn(skill.summary.agentAccess)}`,
    desc: '发布不会改变 agent 的只读边界；受限或禁用状态下 agent 读取入口仍会拒绝读取。',
  };
}

function WorkspaceGuidance({ skill }: { skill: SkillDto }) {
  return (
    <>
      <h3 className="section-heading">下一步 / Agent 可见性</h3>
      <IssueList
        issues={[getWorkspaceNextActionIssue(skill), getWorkspaceAgentVisibilityIssue(skill)]}
      />
    </>
  );
}

function EditorLoading({ label }: { label: string }) {
  return (
    <div className="editor-loading">
      <Code2 size={18} />
      <strong>{label}</strong>
      <span>正在准备 Monaco 编辑器。</span>
    </div>
  );
}

function Preview({
  filePath,
  file,
}: {
  filePath: EditableSkillPackagePath;
  file?: SkillFileState;
}) {
  if (!file)
    return <EmptyState title="未选择文件" description="从文件树选择一个文件进行编辑或预览。" />;
  if (filePath === CORE_FILE) {
    const parsed = parseSkillMarkdown(file.draft);
    return (
      <div className="preview">
        <div className="preview-head">
          <strong>{parsed.meta.name || 'Missing name'}</strong>
          <span>{parsed.meta.description || 'Missing description'}</span>
        </div>
        <pre>{parsed.body || '(empty body)'}</pre>
      </div>
    );
  }
  if (file.kind === 'asset') {
    return (
      <div className="preview">
        <div className="asset-preview">
          <Image size={42} />
          <h3>{filePath}</h3>
          <p>二进制资源以元数据和预览方式展示，不进行文本 Diff。</p>
          <Tags values={['size 42KB', 'checksum sha256:8a42...', 'preview available']} />
        </div>
      </div>
    );
  }
  return (
    <div className="preview">
      <div className="preview-head">
        <strong>{filePath}</strong>
        <span>
          {file.kind === 'script' ? '脚本默认只管理和编辑，不直接执行。' : '文本资源预览'}
        </span>
      </div>
      <pre>{file.draft}</pre>
    </div>
  );
}

function DiffView({
  diff,
  baseLabel,
  targetLabel,
  originalPath,
  modifiedPath,
  original,
  modified,
  reviewStatus,
  note,
}: {
  diff: DiffLine[];
  baseLabel: string;
  targetLabel: string;
  originalPath: string;
  modifiedPath: string;
  original: string;
  modified: string;
  reviewStatus: ToneStatusItem;
  note: string;
}) {
  const changes = diff.filter(line => line.changed).length;
  return (
    <MonacoDiffEditor
      originalPath={originalPath}
      modifiedPath={modifiedPath}
      original={original}
      modified={modified}
      title={`${baseLabel} -> ${targetLabel}`}
      reviewLabel={`${reviewStatus.label}: ${reviewStatus.value} · ${changes} changes`}
      reviewState={reviewStatus.state}
      note={note}
    />
  );
}

function diffLinesToText(diff: DiffLine[], side: 'base' | 'target') {
  return diff
    .filter(line => (side === 'base' ? line.baseLine !== undefined : line.targetLine !== undefined))
    .map(line => (side === 'base' ? line.base : line.target))
    .join('\n');
}

function AgentViewPanel({
  view,
  publishedView,
  agentAccess,
}: {
  view: AgentView;
  publishedView: AgentView;
  agentAccess: SkillSummary['agentAccess'];
}) {
  const isDraft = view.source === 'draft';
  const accessIssue: ValidationIssue = isAgentReadable(agentAccess)
    ? {
        type: isDraft ? 'warn' : 'good',
        title: isDraft ? '草稿 Agent View 仅用户可见' : 'Agent 可读取已发布视图',
        desc: isDraft
          ? '当前面板展示 draft Agent View 预览；agent 仍只读取当前 published Agent View。'
          : 'agent 只读读取已发布 Agent View 和资源元数据。',
      }
    : {
        type: isAgentRestricted(agentAccess) ? 'warn' : 'bad',
        title: `Agent 可见性：${formatAgentAccessCn(agentAccess)}`,
        desc: isAgentRestricted(agentAccess)
          ? '发布不会改变受限状态；普通 agent 读取入口仍会拒绝读取。'
          : '当前状态禁止 agent 发现或读取该 Skill，用户仍可维护草稿和版本。',
      };

  return (
    <div className="agent-view">
      <IssueList issues={[accessIssue]} />
      {isDraft && (
        <div className="agent-boundary-grid">
          <div className="agent-boundary-cell draft">
            <span>Draft preview</span>
            <strong>{view.metadata.name || 'Missing name'}</strong>
            <em>
              v{view.metadata.version} · {view.resources.length} resources
            </em>
          </div>
          <div className="agent-boundary-cell published">
            <span>Published read-only</span>
            <strong>{publishedView.metadata.name || 'Missing name'}</strong>
            <em>
              v{publishedView.metadata.version} · {publishedView.resources.length} resources
            </em>
          </div>
        </div>
      )}
      <div className="agent-card">
        <h3>Always Visible Metadata</h3>
        <div className="agent-source-row">
          <span className={`status ${isDraft ? 'warn' : 'ok'}`}>
            {isDraft ? 'Draft preview' : 'Published read-only'}
          </span>
          <span>{isDraft ? '仅用户可见，发布后才对 agent 生效' : '当前 agent 只读入口可见'}</span>
        </div>
        <p>{view.note}</p>
        <pre>{`name: ${view.metadata.name}\ndescription: ${view.metadata.description}\nversion: ${view.metadata.version}`}</pre>
      </div>
      <div className="agent-card">
        <h3>Loaded On Trigger</h3>
        <p>Skill 触发后加载到上下文中的正文。</p>
        <pre>{view.loadedOnTrigger}</pre>
      </div>
      <div className="agent-card">
        <h3>Available Resources</h3>
        <p>按需读取，不默认全部进入上下文。</p>
        <div className="resource-tags">
          {view.resources.length ? (
            view.resources.map(resource => {
              const resourceLine = formatAgentResourceLine(resource);
              return (
                <span className="tag agent-resource-tag" key={resource.path} title={resourceLine}>
                  {resourceLine}
                </span>
              );
            })
          ) : (
            <span className="tag empty">No resources in this Agent View</span>
          )}
        </div>
      </div>
    </div>
  );
}

function formatAgentResourceLine(
  resource: Pick<AgentResourceView, 'path' | 'access' | 'defaultExecution'>
) {
  return `${resource.path} · ${resource.access} · default execute: ${resource.defaultExecution}`;
}
