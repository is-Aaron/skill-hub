import { CORE_FILE, hasBlockingIssues, type SkillDto, type SkillSummary } from '@skill-hub/shared';
import {
  Bot,
  FilePlus2,
  FolderTree,
  GitCompare,
  History,
  ListFilter,
  Plus,
  Wrench,
} from 'lucide-react';

import {
  agentAccessClass,
  agentAccessTitle,
  formatAgentAccess,
  formatAgentAccessCn,
  formatStatus,
  formatTime,
  lifecycleStatusClass,
  type ToneStatusItem,
} from './domain-ui';
import { EmptyState, PageHead, Tags } from './ui';

export type SkillCenterPageProps = {
  skills: SkillSummary[];
  selectedSkill?: SkillDto;
  draftOnly: boolean;
  agentReadableOnly: boolean;
  selectedId?: string;
  onToggleDraft: () => void;
  onToggleReadable: () => void;
  onCreate: () => void;
  onImport: () => void;
  onSelectSkill: (id: string) => Promise<void>;
  onOpenWorkspace: (id: string) => Promise<void>;
  onOpenAssistant: (id: string) => Promise<void>;
  onOpenDiff: (id: string) => Promise<void>;
  onOpenVersions: (id: string) => Promise<void>;
  onOpenAgentView: (id: string) => Promise<void>;
  getDraftDiffStatus: (
    diffViewed: boolean | undefined,
    hasDraftChangeFiles: boolean
  ) => ToneStatusItem;
};

export function SkillCenterPage({
  skills,
  selectedSkill,
  draftOnly,
  agentReadableOnly,
  selectedId,
  onToggleDraft,
  onToggleReadable,
  onCreate,
  onImport,
  onSelectSkill,
  onOpenWorkspace,
  onOpenAssistant,
  onOpenDiff,
  onOpenVersions,
  onOpenAgentView,
  getDraftDiffStatus,
}: SkillCenterPageProps) {
  const selected = skills.find(item => item.id === selectedId) ?? skills[0];
  const selectedListId = selected?.id;
  const selectedSkillDetail =
    selected && selectedSkill?.summary.id === selected.id ? selectedSkill : null;
  const selectedAgentMetadata = selectedSkillDetail?.agentViewPublished.metadata ?? null;
  const selectedStatusItems: ToneStatusItem[] = selected
    ? [
        {
          label: 'Draft',
          value: selected.changedFiles ? `${selected.changedFiles} files` : 'clean',
          state: selected.changedFiles ? 'warn' : 'ok',
        },
        getDraftDiffStatus(selectedSkillDetail?.diffViewed, selected.changedFiles > 0),
        {
          label: 'Validation',
          value: selectedSkillDetail
            ? selectedSkillDetail.validationRun
              ? hasBlockingIssues(selectedSkillDetail.validationIssues)
                ? 'failed'
                : 'passed'
              : 'not run'
            : 'load detail',
          state: selectedSkillDetail?.validationRun
            ? hasBlockingIssues(selectedSkillDetail.validationIssues)
              ? 'bad'
              : 'ok'
            : 'warn',
        },
        {
          label: 'Gate',
          value: selectedSkillDetail
            ? selectedSkillDetail.canPublish
              ? 'ready'
              : 'blocked'
            : 'load detail',
          state: selectedSkillDetail ? (selectedSkillDetail.canPublish ? 'ok' : 'bad') : 'warn',
        },
        {
          label: 'Agent',
          value: formatAgentAccess(selected.agentAccess),
          state: agentAccessClass(selected.agentAccess),
        },
      ]
    : [];
  const emptyDescription =
    draftOnly || agentReadableOnly
      ? '当前过滤条件没有匹配的 Skill。可以调整草稿或 Agent 可读筛选，也可以新建或导入文件包。'
      : '创建或导入 Skill 文件包后，会先进入草稿工作区。';

  return (
    <div className="page-stack">
      <PageHead
        title="Skill 中心"
        description="本地 Skill 文件包、草稿差异、发布版本和 Agent 可见性。"
        actions={
          <>
            <button className="btn primary" onClick={onCreate}>
              <Plus size={16} /> 新建 Skill
            </button>
            <button className={`btn ${draftOnly ? 'active' : ''}`} onClick={onToggleDraft}>
              <ListFilter size={16} /> 只看草稿
            </button>
            <button
              className={`btn ${agentReadableOnly ? 'active' : ''}`}
              onClick={onToggleReadable}
            >
              <Bot size={16} /> Agent 可读
            </button>
            <button
              className="btn"
              title="通过 JSON 文件包导入 SKILL.md、agent metadata 和资源草稿。"
              onClick={onImport}
            >
              <FilePlus2 size={16} /> 导入文件包
            </button>
          </>
        }
      />

      <div className="grid-list">
        <section className="panel">
          <div className="panel-head">
            <strong>Skill 文件包</strong>
            <span>本地文件包清单</span>
          </div>
          <div className="table-scroll">
            <table>
              <thead>
                <tr>
                  <th>Skill</th>
                  <th>当前版本</th>
                  <th>草稿</th>
                  <th>Agent</th>
                  <th>状态</th>
                  <th>更新时间</th>
                </tr>
              </thead>
              <tbody>
                {skills.length ? (
                  skills.map(item => (
                    <tr
                      className={`clickable ${item.id === selectedListId ? 'selected' : ''}`}
                      key={item.id}
                      title="选择 Skill，右侧显示草稿、发布门禁和 Agent 摘要。"
                      onClick={() => void onSelectSkill(item.id)}
                    >
                      <td>
                        <div className="name-cell">
                          <span className="file-badge">SK</span>
                          <div>
                            <strong>{item.name}</strong>
                            <small>{item.description}</small>
                          </div>
                        </div>
                      </td>
                      <td>v{item.publishedVersion}</td>
                      <td>
                        <span className={`status ${item.changedFiles ? 'warn' : 'ok'}`}>
                          {item.changedFiles ? `${item.changedFiles} files` : 'clean'}
                        </span>
                      </td>
                      <td>
                        <span
                          className={`status ${agentAccessClass(item.agentAccess)}`}
                          title={agentAccessTitle(item.agentAccess)}
                        >
                          {formatAgentAccessCn(item.agentAccess)}
                        </span>
                      </td>
                      <td>
                        <span className={`status ${lifecycleStatusClass(item.status)}`}>
                          {formatStatus(item.status)}
                        </span>
                      </td>
                      <td>{formatTime(item.updatedAt)}</td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan={6}>
                      <EmptyState title="暂无匹配 Skill" description={emptyDescription} />
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>

        <aside className="panel">
          <div className="panel-head">
            <strong>当前 Skill</strong>
            <span>{selected?.changedFiles ? '有草稿' : '发布版同步'}</span>
          </div>
          {selected ? (
            <>
              <div className="detail-section">
                <h3>{selected.name}</h3>
                <div className="kv">
                  <div className="kv-row">
                    <span>当前版本</span>
                    <strong>v{selectedAgentMetadata?.version || selected.publishedVersion}</strong>
                  </div>
                  <div className="kv-row">
                    <span>草稿差异</span>
                    <strong>
                      {selected.changedFiles ? `${selected.changedFiles} files` : 'clean'}
                    </strong>
                  </div>
                  <div className="kv-row">
                    <span>Agent 状态</span>
                    <strong>{formatAgentAccessCn(selected.agentAccess)}</strong>
                  </div>
                  <div className="kv-row">
                    <span>资源数量</span>
                    <strong>{selectedSkillDetail?.resources.length ?? '-'}</strong>
                  </div>
                  <div className="kv-row">
                    <span>Agent 摘要</span>
                    <strong>{selectedAgentMetadata?.description || selected.description}</strong>
                  </div>
                </div>
                <div className="skill-center-status-strip">
                  {selectedStatusItems.map(item => (
                    <span className={`skill-center-status-item ${item.state}`} key={item.label}>
                      <em>{item.label}</em>
                      <strong>{item.value}</strong>
                    </span>
                  ))}
                </div>
              </div>
              <div className="detail-section">
                <h3>文件包</h3>
                <Tags
                  values={[CORE_FILE, 'agents/openai.yaml', 'scripts/', 'references/', 'assets/']}
                />
              </div>
              <div className="detail-section row-actions">
                <button className="btn primary" onClick={() => void onOpenWorkspace(selected.id)}>
                  <FolderTree size={16} /> 打开工作区
                </button>
                <button
                  className="btn"
                  title="打开文件工作区右侧助手上下文。"
                  onClick={() => void onOpenAssistant(selected.id)}
                >
                  <Wrench size={16} /> 助手上下文
                </button>
                <button
                  className="btn"
                  disabled={selected.changedFiles === 0}
                  title={
                    selected.changedFiles
                      ? '在文件工作区中打开草稿 Diff 审查。'
                      : '当前没有草稿变更可审查'
                  }
                  onClick={() => void onOpenDiff(selected.id)}
                >
                  <GitCompare size={16} /> 审查 Diff
                </button>
                <button
                  className="btn"
                  title="打开文件工作区右侧版本上下文。"
                  onClick={() => void onOpenVersions(selected.id)}
                >
                  <History size={16} /> 版本上下文
                </button>
                <button
                  className="btn"
                  title="在文件工作区中打开 Agent View，检查草稿预览和已发布只读基线。"
                  onClick={() => void onOpenAgentView(selected.id)}
                >
                  <Bot size={16} /> Agent View
                </button>
              </div>
            </>
          ) : (
            <EmptyState title="暂无 Skill" description="创建或导入文件包后会进入草稿工作区。" />
          )}
        </aside>
      </div>
    </div>
  );
}
