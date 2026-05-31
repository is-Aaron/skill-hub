import type { AuditItem, ValidationIssue } from '@skill-hub/shared';
import { Wrench } from 'lucide-react';
import type { ReactNode } from 'react';

export function IssueList({ issues }: { issues: ValidationIssue[] | AuditItem[] }) {
  return (
    <div className="issue-list">
      {issues.map((issue, index) => (
        <div className={`issue ${issue.type}`} key={`${issue.title}-${index}`}>
          <span className="dot" />
          <div>
            <strong>{issue.title}</strong>
            <span>{issue.desc}</span>
          </div>
        </div>
      ))}
    </div>
  );
}

export function Tags({ values }: { values: string[] }) {
  return (
    <div className="tag-row">
      {values.map(value => (
        <span className="tag" key={value}>
          {value}
        </span>
      ))}
    </div>
  );
}

export function PageHead({
  title,
  description,
  actions,
}: {
  title: string;
  description: string;
  actions?: ReactNode;
}) {
  return (
    <div className="page-head">
      <div className="page-title">
        <h1>{title}</h1>
        <p>{description}</p>
      </div>
      {actions && <div className="top-actions">{actions}</div>}
    </div>
  );
}

export function EmptyState({ title, description }: { title: string; description: string }) {
  return (
    <div className="empty-state">
      <Wrench size={28} />
      <h3>{title}</h3>
      <p>{description}</p>
    </div>
  );
}

export function ModalShell({
  title,
  badge,
  children,
  onClose,
}: {
  title: string;
  badge?: string;
  children: ReactNode;
  onClose: () => void;
}) {
  return (
    <div className="modal-backdrop">
      <div className="modal">
        <div className="modal-head">
          <strong>{title}</strong>
          {badge ? <span className="status warn">{badge}</span> : null}
          <button className="btn ghost" onClick={onClose}>
            关闭
          </button>
        </div>
        <div className="modal-body">{children}</div>
      </div>
    </div>
  );
}
