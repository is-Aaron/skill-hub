import {
  type DraftSource,
  isAgentReadableAccess,
  isAgentRestrictedAccess,
  type ResourceDraftState,
  type SkillSummary,
} from '@skill-hub/shared';

export type UiTone = 'ok' | 'warn' | 'bad' | 'info';
export type ToneStatusItem = { label: string; value: string; state: UiTone };
type SummaryStatus = SkillSummary['status'];
type SummaryAgentAccess = SkillSummary['agentAccess'];

const lifecycleStatusTone = {
  published: 'ok',
  draft: 'warn',
  blocked: 'bad',
  restricted: 'info',
  deprecated: 'info',
} as const satisfies Record<SummaryStatus, UiTone>;

const lifecycleStatusLabel = {
  published: 'Published',
  draft: 'Draft',
  blocked: 'Blocked',
  restricted: 'Restricted',
  deprecated: 'Deprecated',
} as const satisfies Record<SummaryStatus, string>;

const agentAccessLabel = {
  readable: 'agent readable',
  restricted: 'agent restricted',
  disabled: 'agent disabled',
} as const satisfies Record<SummaryAgentAccess, string>;

const agentAccessLabelCn = {
  readable: '可读',
  restricted: '受限',
  disabled: '禁用',
} as const satisfies Record<SummaryAgentAccess, string>;

const agentAccessTone = {
  readable: 'ok',
  restricted: 'info',
  disabled: 'bad',
} as const satisfies Record<SummaryAgentAccess, UiTone>;

const agentAccessTooltip = {
  readable: 'Agent can only read the published Agent View and resources.',
  restricted: 'Agent read access is restricted; drafts remain user-only.',
  disabled: 'Agent discovery and read access are disabled; drafts remain user-only.',
} as const satisfies Record<SummaryAgentAccess, string>;

export const draftSourceBadgeLabel = {
  manual: 'MAN',
  assistant: 'AI',
  imported: 'IMP',
} as const satisfies Record<DraftSource, string>;

export const resourceDraftStateLabel = {
  clean: 'clean',
  draft: 'draft',
  new: 'new',
  deleted: 'deleted',
} as const satisfies Record<ResourceDraftState, string>;

const resourceDraftStateTone = {
  clean: 'ok',
  draft: 'warn',
  new: 'warn',
  deleted: 'bad',
} as const satisfies Record<ResourceDraftState, UiTone>;

export function lifecycleStatusClass(status: SummaryStatus): UiTone {
  return lifecycleStatusTone[status];
}

export function formatStatus(status: SummaryStatus): string {
  return lifecycleStatusLabel[status];
}

export function formatAgentAccess(access: SummaryAgentAccess): string {
  return agentAccessLabel[access];
}

export function formatAgentAccessCn(access: SummaryAgentAccess): string {
  return agentAccessLabelCn[access];
}

export function agentAccessClass(access: SummaryAgentAccess): UiTone {
  return agentAccessTone[access];
}

export function agentAccessTitle(access: SummaryAgentAccess): string {
  return agentAccessTooltip[access];
}

export function isAgentReadable(access: SummaryAgentAccess): boolean {
  return isAgentReadableAccess(access);
}

export function isAgentRestricted(access: SummaryAgentAccess): boolean {
  return isAgentRestrictedAccess(access);
}

export function draftStateClass(state: ResourceDraftState): UiTone {
  return resourceDraftStateTone[state];
}

export function formatTime(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString('zh-CN', {
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}
