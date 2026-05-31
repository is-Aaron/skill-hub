import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  renameSync,
  writeFileSync,
} from 'node:fs';
import { dirname, join } from 'node:path';

import { Injectable } from '@nestjs/common';
import type {
  AgentAccessMode,
  AssistantMessage,
  AuditItem,
  EditableSkillPackagePath,
  SkillFileMap,
  SkillLifecycleStatus,
  SkillVersion,
} from '@skill-hub/shared';

export type SkillStatusOverride = Extract<
  SkillLifecycleStatus,
  'blocked' | 'restricted' | 'deprecated'
>;
export type VersionSnapshot = Partial<Record<EditableSkillPackagePath, string>>;
export type VersionSnapshotMap = Record<string, VersionSnapshot>;

export type SkillRecord = {
  id: string;
  tags: string[];
  agentAccess: AgentAccessMode;
  statusOverride?: SkillStatusOverride;
  updatedAt: string;
  publishedVersion: string;
  rollbackTarget: string;
  files: SkillFileMap;
  versions: SkillVersion[];
  versionSnapshots: VersionSnapshotMap;
  validationRun: boolean;
  diffViewed: boolean;
  versionCompareViewed: boolean;
  assistantMessages: AssistantMessage[];
  auditLog: AuditItem[];
};

export type DataStore = {
  skills: SkillRecord[];
};

@Injectable()
export class SkillsRepository {
  private readonly dataFile =
    process.env.SKILL_DATA_FILE ?? join(process.cwd(), '.data', 'skill-hub.json');

  loadStore(
    normalizeStore: (value: unknown) => DataStore | undefined,
    seedStore: () => DataStore
  ): DataStore {
    if (!existsSync(this.dataFile)) return seedStore();

    try {
      const rawStore = readFileSync(this.dataFile, 'utf8');
      return normalizeStore(JSON.parse(rawStore)) ?? seedStore();
    } catch (error) {
      this.backupUnreadableStore(error);
      return seedStore();
    }
  }

  saveStore(store: DataStore): void {
    mkdirSync(dirname(this.dataFile), { recursive: true });
    const temporaryFile = `${this.dataFile}.tmp-${process.pid}`;
    writeFileSync(temporaryFile, JSON.stringify(store, null, 2));
    renameSync(temporaryFile, this.dataFile);
  }

  private backupUnreadableStore(error: unknown): void {
    const backupFile = `${this.dataFile}.corrupt-${new Date().toISOString().replace(/[:.]/g, '-')}`;
    try {
      copyFileSync(this.dataFile, backupFile);
      console.warn(
        `Skill Hub data store could not be loaded. Backed up corrupt store to ${backupFile}.`,
        error
      );
    } catch (backupError) {
      console.warn(
        'Skill Hub data store could not be loaded, and corrupt-store backup failed.',
        backupError
      );
    }
  }
}
