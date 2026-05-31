#!/usr/bin/env node

const assert = require('node:assert/strict');
const { readdirSync, rmSync, writeFileSync } = require('node:fs');
const { basename, dirname, join } = require('node:path');
const { tmpdir } = require('node:os');

const dataFile = join(tmpdir(), `skill-hub-contract-${process.pid}.json`);
const legacyDataFile = join(tmpdir(), `skill-hub-contract-legacy-${process.pid}.json`);
const legacySkillDataFile = join(tmpdir(), `skill-hub-contract-legacy-skill-${process.pid}.json`);
const corruptDataFile = join(tmpdir(), `skill-hub-contract-corrupt-${process.pid}.json`);
process.env.SKILL_DATA_FILE = dataFile;

const SPARK_PUBLISHED_DESCRIPTION =
  'Optimize Apache Spark jobs with partitioning, caching, shuffle optimization, and memory tuning.';
const DRAFT_AGENT_LEAK_DESCRIPTION = 'Draft-only agent leak check.';
const DRAFT_AGENT_LEAK_RESOURCE_PATH = 'references/draft-agent-leak.md';
const SHUFFLE_REFERENCE_PATH = 'references/shuffle.md';
const VERSION_TARGET_FIXTURE = [{ version: '1.2.0' }, { version: '1.1.0' }];

const {
  CORE_FILE,
  OPENAI_AGENT_FILE,
  AGENT_ACCESS_MODES,
  AGENT_RESOURCE_ACCESS_LABELS,
  AGENT_RESOURCE_DEFAULT_EXECUTIONS,
  AGENT_VERSION_LABELS,
  AGENT_VIEW_SOURCES,
  ASSISTANT_MESSAGE_ROLES,
  DIFF_LINE_KINDS,
  DRAFT_SOURCES,
  EDITABLE_PACKAGE_PATH_LABEL,
  FILE_KINDS,
  RESOURCE_FILE_KINDS,
  RESOURCE_DRAFT_STATES,
  RESOURCE_PACKAGE_DIRS,
  RESOURCE_PACKAGE_KIND_BY_DIR,
  SKILL_LIFECYCLE_STATUSES,
  SKILL_VERSION_STATUSES,
  VALIDATION_SEVERITIES,
  agentAccessToVersionLabel,
  buildAgentView,
  createOpenAiMetadata,
  createSkillMarkdown,
  diffText,
  extractMentionedPackageResourcePaths,
  getAgentResourceAccess,
  getAgentResourceDefaultExecution,
  getResourceDraftState,
  getResourceFiles,
  hasAgentReadableSkillMarkdown,
  hasDraftChanges,
  hasDraftFileChanges,
  hasHistoricalVersionTarget,
  isAgentReadableAccess,
  inferFileKind,
  isCurrentPublishedVersionTarget,
  isExistingVersionTarget,
  isHistoricalVersionTarget,
  isAgentRestrictedAccess,
  isResourcePackagePath,
  isSkillVersion,
  nextAvailablePatchVersion,
  nextPatchVersion,
  normalizeSkillVersionInput,
  parseSkillMarkdown,
  validateSkillPackage,
} = require('../packages/shared/dist');
const { SkillsService } = require('../apps/api/dist/skills.service');
const { SkillsController } = require('../apps/api/dist/controllers/skills.controller');
const { AgentController } = require('../apps/api/dist/controllers/agent.controller');

const expectBadRequest = (fn, expectedMessage) => {
  try {
    fn();
  } catch (error) {
    assert.equal(error.getStatus?.(), 400);
    assert.match(String(error.message), new RegExp(expectedMessage));
    return;
  }
  throw new Error(`Expected BadRequestException: ${expectedMessage}`);
};

const waitForTimestampTick = () => {
  const startedAt = Date.now();
  while (Date.now() === startedAt) {
    // Keep contract timestamps distinct when asserting draft updates do not leak to agent summaries.
  }
};

try {
  rmSync(dataFile, { force: true });
  const service = new SkillsService();
  const controller = new SkillsController(service);
  const agentController = new AgentController(service);
  const agentHasSparkResource = path =>
    agentController.getResources('spark-optimization').some(resource => resource.path === path);
  const assertAgentSeesPublishedSparkOnly = () => {
    const agentSummary = agentController.getReadableSkill('spark-optimization');
    assert.equal(agentSummary.description, SPARK_PUBLISHED_DESCRIPTION);
    assert.equal(agentSummary.changedFiles, 0);
    const agentView = agentController.getAgentView('spark-optimization');
    assert.equal(agentView.metadata.description, SPARK_PUBLISHED_DESCRIPTION);
    assert.equal(agentView.loadedOnTrigger.includes(DRAFT_AGENT_LEAK_DESCRIPTION), false);
    assert.equal(agentHasSparkResource(DRAFT_AGENT_LEAK_RESOURCE_PATH), false);
    return agentSummary;
  };
  const assertAgentReadEndpointsReject = (id, expectedMessage) => {
    expectBadRequest(() => agentController.getReadableSkill(id), expectedMessage);
    expectBadRequest(() => agentController.getAgentView(id), expectedMessage);
    expectBadRequest(() => agentController.getResources(id), expectedMessage);
  };

  for (const methodName of [
    'create',
    'importPackage',
    'saveDraftFile',
    'markDiffReviewed',
    'getDraftDiff',
    'validate',
    'publish',
    'assistantMessage',
    'addResource',
    'moveResource',
    'deleteResource',
    'compareVersions',
    'rollback',
    'generateToken',
  ]) {
    assert.equal(
      agentController[methodName],
      undefined,
      `AgentController must not expose ${methodName}`
    );
  }

  assert.equal(agentAccessToVersionLabel('readable'), '可读');
  assert.equal(agentAccessToVersionLabel('restricted'), '受限');
  assert.equal(agentAccessToVersionLabel('disabled'), '不可读');
  assert.equal(isAgentReadableAccess('readable'), true);
  assert.equal(isAgentReadableAccess('restricted'), false);
  assert.equal(isAgentRestrictedAccess('restricted'), true);
  assert.equal(isAgentRestrictedAccess('disabled'), false);
  assert.deepEqual(Array.from(FILE_KINDS), ['skill', 'yaml', 'script', 'reference', 'asset']);
  assert.deepEqual(Array.from(RESOURCE_FILE_KINDS), ['script', 'reference', 'asset']);
  assert.deepEqual(Array.from(AGENT_RESOURCE_ACCESS_LABELS), ['按需读取', '预览元数据', '受限']);
  assert.deepEqual(Array.from(AGENT_RESOURCE_DEFAULT_EXECUTIONS), ['no', '-']);
  assert.deepEqual(Array.from(RESOURCE_DRAFT_STATES), ['clean', 'draft', 'new', 'deleted']);
  assert.deepEqual(Array.from(AGENT_VIEW_SOURCES), ['draft', 'published']);
  assert.deepEqual(Array.from(DRAFT_SOURCES), ['manual', 'assistant', 'imported']);
  assert.deepEqual(Array.from(ASSISTANT_MESSAGE_ROLES), ['user', 'assistant']);
  assert.deepEqual(Array.from(SKILL_LIFECYCLE_STATUSES), [
    'published',
    'draft',
    'blocked',
    'restricted',
    'deprecated',
  ]);
  assert.deepEqual(Array.from(VALIDATION_SEVERITIES), ['good', 'warn', 'bad']);
  assert.deepEqual(Array.from(AGENT_ACCESS_MODES), ['readable', 'restricted', 'disabled']);
  assert.deepEqual(Array.from(AGENT_VERSION_LABELS), ['可读', '受限', '不可读']);
  assert.deepEqual(Array.from(SKILL_VERSION_STATUSES), ['Current', 'Rollback', 'Deprecated']);
  assert.deepEqual(Array.from(DIFF_LINE_KINDS), ['context', 'add', 'delete', 'modify']);
  assert.equal(
    hasAgentReadableSkillMarkdown(
      createSkillMarkdown('agent-readable-contract', 'Published contract.')
    ),
    true
  );
  assert.equal(
    hasAgentReadableSkillMarkdown('Published content without SKILL.md frontmatter.'),
    false
  );
  assert.equal(
    hasAgentReadableSkillMarkdown('---\nname: missing-description\n---\n\n# Missing description'),
    false
  );
  assert.equal(hasDraftChanges({ changedFiles: [CORE_FILE] }), true);
  assert.equal(hasDraftChanges({ changedFiles: [] }), false);
  assert.equal(
    hasDraftFileChanges({
      [CORE_FILE]: {
        kind: 'skill',
        published: createSkillMarkdown('draft-change-contract', 'Published description.'),
        draft: createSkillMarkdown('draft-change-contract', 'Draft description.'),
        updatedAt: new Date().toISOString(),
      },
    }),
    true
  );
  assert.equal(
    hasDraftFileChanges({
      [CORE_FILE]: {
        kind: 'skill',
        published: createSkillMarkdown('draft-clean-contract', 'Clean description.'),
        draft: createSkillMarkdown('draft-clean-contract', 'Clean description.'),
        updatedAt: new Date().toISOString(),
      },
    }),
    false
  );
  const insertionDiff = diffText(
    'alpha\nbravo\ncharlie',
    'alpha\nadded\nbravo\ncharlie',
    (_line, changed) => (changed ? 'manual' : '')
  );
  assert.deepEqual(
    insertionDiff.map(line => line.kind),
    ['context', 'add', 'context', 'context']
  );
  assert.equal(insertionDiff[1].baseLine, undefined);
  assert.equal(insertionDiff[1].targetLine, 2);
  assert.equal(insertionDiff[1].target, 'added');
  assert.equal(insertionDiff[1].source, 'manual');
  const deletionDiff = diffText('alpha\nremoved\nbravo', 'alpha\nbravo');
  assert.deepEqual(
    deletionDiff.map(line => line.kind),
    ['context', 'delete', 'context']
  );
  assert.equal(deletionDiff[1].baseLine, 2);
  assert.equal(deletionDiff[1].targetLine, undefined);
  const modifyDiff = diffText('alpha\nold\ncharlie', 'alpha\nnew\ncharlie');
  assert.deepEqual(
    modifyDiff.map(line => line.kind),
    ['context', 'modify', 'context']
  );
  assert.equal(modifyDiff[1].base, 'old');
  assert.equal(modifyDiff[1].target, 'new');
  assert.equal(getAgentResourceAccess('script'), '受限');
  assert.equal(getAgentResourceAccess('reference'), '按需读取');
  assert.equal(getAgentResourceAccess('asset'), '预览元数据');
  assert.equal(getAgentResourceDefaultExecution('script'), 'no');
  assert.equal(getAgentResourceDefaultExecution('reference'), '-');
  assert.equal(getAgentResourceDefaultExecution('asset'), '-');
  assert.equal(normalizeSkillVersionInput(' v1.2.3 '), '1.2.3');
  assert.equal(normalizeSkillVersionInput('V2.0.1'), '2.0.1');
  assert.equal(isSkillVersion('1.2.3'), true);
  assert.equal(isSkillVersion('v1.2.3'), false);
  assert.equal(isSkillVersion('release-1'), false);
  assert.equal(isSkillVersion('1.2'), false);
  assert.equal(nextPatchVersion('1.2.3'), '1.2.4');
  assert.equal(nextPatchVersion('bad.version'), '0.0.1');
  assert.equal(
    nextAvailablePatchVersion('1.2.3', [{ version: '1.2.4' }, { version: '1.2.5' }]),
    '1.2.6'
  );
  assert.equal(nextAvailablePatchVersion('bad.version', [{ version: '0.0.1' }]), '0.0.2');
  const yamlEscapedSkill = createSkillMarkdown(
    'yaml-frontmatter-contract',
    'Use when a description contains colon: value, hash # marker, and newline\nfor generated Skill drafts.'
  );
  const parsedYamlEscapedSkill = parseSkillMarkdown(yamlEscapedSkill);
  assert.equal(parsedYamlEscapedSkill.valid, true);
  assert.equal(parsedYamlEscapedSkill.meta.name, 'yaml-frontmatter-contract');
  assert.equal(
    parsedYamlEscapedSkill.meta.description,
    'Use when a description contains colon: value, hash # marker, and newline\nfor generated Skill drafts.'
  );
  const nonScalarMetadataSkill =
    '---\nname:\n  nested: bad\ndescription:\n  - list-value\n---\n\n# Non scalar metadata';
  const parsedNonScalarMetadataSkill = parseSkillMarkdown(nonScalarMetadataSkill);
  assert.equal(parsedNonScalarMetadataSkill.valid, false);
  assert.equal(parsedNonScalarMetadataSkill.meta.name, undefined);
  assert.equal(parsedNonScalarMetadataSkill.meta.description, undefined);
  assert.equal(parsedNonScalarMetadataSkill.errors.length, 2);
  assert.equal(hasAgentReadableSkillMarkdown(nonScalarMetadataSkill), false);
  const nonScalarMetadataIssues = validateSkillPackage({
    [CORE_FILE]: {
      kind: 'skill',
      published: '',
      draft: nonScalarMetadataSkill,
      updatedAt: new Date().toISOString(),
    },
  });
  assert.equal(
    nonScalarMetadataIssues.some(issue => issue.title === 'frontmatter 格式错误'),
    true
  );
  assert.equal(
    nonScalarMetadataIssues.some(issue => issue.title === '缺少 name'),
    true
  );
  assert.equal(
    nonScalarMetadataIssues.some(issue => issue.title === '缺少 description'),
    true
  );
  const nonObjectMetadataSkill = '---\n- not\n- a\n- map\n---\n\n# Non object metadata';
  assert.equal(parseSkillMarkdown(nonObjectMetadataSkill).valid, false);
  assert.equal(hasAgentReadableSkillMarkdown(nonObjectMetadataSkill), false);
  const generatedMetadata = createOpenAiMetadata(
    'yaml-metadata-contract',
    'Display metadata may include colon: value and newline\nwithout breaking YAML.'
  );
  const parsedGeneratedMetadata = require('yaml').parse(generatedMetadata);
  assert.equal(parsedGeneratedMetadata.interface.display_name, 'yaml-metadata-contract');
  assert.equal(
    parsedGeneratedMetadata.interface.short_description,
    'Display metadata may include colon: value and newline\nwithout breaking YAML.'
  );
  const importedPackage = controller.importPackage({
    name: 'import-contract',
    description: 'Imported package remains draft-first.',
    tags: ['contract', 'imported'],
    files: {
      [CORE_FILE]: createSkillMarkdown('import-contract', 'Imported package remains draft-first.'),
      [OPENAI_AGENT_FILE]: createOpenAiMetadata(
        'import-contract',
        'Imported package remains draft-first.'
      ),
      'references/imported.md':
        '# Imported Reference\n\nOnly read when the imported Skill needs extra context.',
    },
  });
  assert.equal(importedPackage.summary.id, 'import-contract');
  assert.equal(importedPackage.summary.status, 'draft');
  assert.equal(importedPackage.files[CORE_FILE].draftSource, 'imported');
  assert.equal(importedPackage.files['references/imported.md'].draftSource, 'imported');
  assert.deepEqual(importedPackage.versions, []);
  assert.equal(importedPackage.publishedVersion, '0.0.0');
  assert.equal(importedPackage.agentViewDraft.metadata.name, 'import-contract');
  assert.equal(importedPackage.agentViewPublished.metadata.name, '');
  assertAgentReadEndpointsReject('import-contract', 'Agent 只能读取已发布 Skill');
  const importedConflictingMetadata = controller.importPackage({
    name: 'request-body-name',
    description: 'Request body description must not replace SKILL.md metadata.',
    files: {
      [CORE_FILE]: createSkillMarkdown(
        'skill-md-import-source',
        'SKILL.md metadata wins during import.'
      ),
      [OPENAI_AGENT_FILE]: createOpenAiMetadata(
        'request-body-name',
        'Display metadata remains secondary.'
      ),
    },
  });
  assert.equal(importedConflictingMetadata.summary.id, 'skill-md-import-source');
  assert.equal(importedConflictingMetadata.summary.name, 'skill-md-import-source');
  assert.equal(
    importedConflictingMetadata.summary.description,
    'SKILL.md metadata wins during import.'
  );
  assert.equal(importedConflictingMetadata.agentViewDraft.metadata.name, 'skill-md-import-source');
  assert.equal(
    importedConflictingMetadata.agentViewDraft.metadata.description,
    'SKILL.md metadata wins during import.'
  );
  const importedMissingCore = service.importSkillPackage({
    name: 'missing-core-import-contract',
    files: {
      'references/only.md': '# Only reference',
    },
  });
  assert.equal(importedMissingCore.files[CORE_FILE].draftSource, 'imported');
  assert.equal(
    validateSkillPackage(importedMissingCore.files).some(
      issue => issue.title === 'frontmatter 格式错误'
    ),
    true
  );
  expectBadRequest(
    () => controller.importPackage({ name: 'bad-import', files: { [CORE_FILE]: 42 } }),
    '导入文件 SKILL.md必须是字符串'
  );
  expectBadRequest(
    () =>
      controller.importPackage({
        name: 'bad-import-path',
        files: { 'tmp/outside.md': 'outside package' },
      }),
    '文件必须是 SKILL.md'
  );
  expectBadRequest(
    () =>
      controller.importPackage({
        name: 'bad-import-path',
        files: { 'references/../escape.md': 'escape' },
      }),
    '非法文件路径'
  );
  expectBadRequest(
    () =>
      controller.importPackage({
        name: 'duplicate-import-path',
        files: {
          [CORE_FILE]: createSkillMarkdown(
            'duplicate-import-path',
            'Duplicate normalized import paths.'
          ),
          [` ${CORE_FILE} `]: createSkillMarkdown(
            'duplicate-import-path',
            'Duplicate normalized import paths.'
          ),
        },
      }),
    '导入文件 SKILL.md 重复'
  );
  assert.equal(
    hasHistoricalVersionTarget({
      publishedVersion: '1.2.0',
      rollbackTarget: '1.1.0',
      versions: VERSION_TARGET_FIXTURE,
    }),
    true
  );
  assert.equal(
    hasHistoricalVersionTarget({
      publishedVersion: '1.2.0',
      rollbackTarget: '1.2.0',
      versions: VERSION_TARGET_FIXTURE,
    }),
    false
  );
  assert.equal(
    isExistingVersionTarget({ targetVersion: '1.1.0', versions: VERSION_TARGET_FIXTURE }),
    true
  );
  assert.equal(
    isExistingVersionTarget({ targetVersion: '9.9.9', versions: VERSION_TARGET_FIXTURE }),
    false
  );
  assert.equal(
    isHistoricalVersionTarget({
      publishedVersion: '1.2.0',
      targetVersion: '1.1.0',
      versions: VERSION_TARGET_FIXTURE,
    }),
    true
  );
  assert.equal(
    isHistoricalVersionTarget({
      publishedVersion: '1.2.0',
      targetVersion: '1.2.0',
      versions: VERSION_TARGET_FIXTURE,
    }),
    false
  );
  assert.equal(
    isHistoricalVersionTarget({
      publishedVersion: '1.2.0',
      targetVersion: '9.9.9',
      versions: VERSION_TARGET_FIXTURE,
    }),
    false
  );
  assert.equal(
    isCurrentPublishedVersionTarget({ publishedVersion: '1.2.0', targetVersion: '1.2.0' }),
    true
  );

  const currentDataFile = process.env.SKILL_DATA_FILE;
  writeFileSync(legacyDataFile, JSON.stringify({ skills: [] }), 'utf8');
  process.env.SKILL_DATA_FILE = legacyDataFile;
  const legacyStoreService = new SkillsService();
  assert.deepEqual(legacyStoreService.list({}), []);

  writeFileSync(corruptDataFile, '{not valid json', 'utf8');
  process.env.SKILL_DATA_FILE = corruptDataFile;
  const originalConsoleWarn = console.warn;
  console.warn = () => {};
  try {
    const corruptStoreService = new SkillsService();
    assert.ok(corruptStoreService.list({}).length > 0);
  } finally {
    console.warn = originalConsoleWarn;
  }
  assert.ok(
    readdirSync(dirname(corruptDataFile)).some(entry =>
      entry.startsWith(`${basename(corruptDataFile)}.corrupt-`)
    ),
    'Corrupt JSON demo stores must be backed up before falling back to seed data.'
  );

  writeFileSync(
    legacySkillDataFile,
    JSON.stringify({
      skills: [
        {
          id: 'legacy-skill-record',
          tags: ['legacy', ''],
          agentAccess: 'read-only',
          updatedAt: '2024-01-01T00:00:00.000Z',
          publishedVersion: '1.0.0',
          files: {
            [CORE_FILE]: {
              kind: 'skill',
              published: createSkillMarkdown(
                'legacy-skill-record',
                'Published legacy description.'
              ),
              draft: createSkillMarkdown('legacy-skill-record', 'Draft legacy description.'),
              updatedAt: '2024-01-01T00:00:00.000Z',
              draftSource: 'manual',
            },
            [OPENAI_AGENT_FILE]: {
              kind: 'yaml',
              published: createOpenAiMetadata(
                'legacy-skill-record',
                'Published legacy description.'
              ),
              draft: createOpenAiMetadata('legacy-skill-record', 'Draft legacy description.'),
              updatedAt: '2024-01-01T00:00:00.000Z',
            },
            'references/clean-legacy.md': {
              kind: 'reference',
              published: '# Clean legacy reference',
              draft: '# Clean legacy reference',
              updatedAt: '2024-01-01T00:00:00.000Z',
              draftSource: 'assistant',
            },
          },
          versions: [
            {
              version: '1.0.0',
              status: 'Current',
              agent: '可读',
              note: 'legacy publish',
              publishedAt: '2024-01-01T00:00:00.000Z',
            },
          ],
          validationRun: true,
          diffViewed: true,
        },
        {
          id: 'legacy-invalid-published',
          tags: ['legacy'],
          agentAccess: 'readable',
          updatedAt: '2024-01-02T00:00:00.000Z',
          publishedVersion: '1.0.0',
          files: {
            [CORE_FILE]: {
              kind: 'skill',
              published: 'Published content without SKILL.md frontmatter.',
              draft: createSkillMarkdown(
                'legacy-invalid-published',
                'Draft can repair invalid published data.'
              ),
              updatedAt: '2024-01-02T00:00:00.000Z',
            },
          },
          versions: [
            {
              version: '1.0.0',
              status: 'Current',
              agent: '可读',
              note: 'legacy invalid publish',
              publishedAt: '2024-01-02T00:00:00.000Z',
            },
          ],
          validationRun: true,
          diffViewed: true,
        },
      ],
    }),
    'utf8'
  );
  process.env.SKILL_DATA_FILE = legacySkillDataFile;
  const legacySkillService = new SkillsService();
  const legacySkill = legacySkillService.getSkill('legacy-skill-record');
  assert.deepEqual(legacySkill.assistantMessages, []);
  assert.deepEqual(legacySkill.auditLog, []);
  assert.equal(legacySkill.versionCompareViewed, false);
  assert.equal(legacySkill.summary.agentAccess, 'readable');
  assert.equal(legacySkill.summary.description, 'Draft legacy description.');
  assert.equal(legacySkill.files['references/clean-legacy.md'].draftSource, undefined);
  assert.equal(legacySkill.canPublish, true);
  assert.equal(
    legacySkillService.getAgentSkillSummary('legacy-skill-record').description,
    'Published legacy description.'
  );
  const legacyInvalidPublished = legacySkillService.getSkill('legacy-invalid-published');
  assert.equal(legacyInvalidPublished.summary.agentAccess, 'disabled');
  assert.equal(
    legacySkillService
      .list({ agentReadable: true })
      .some(skill => skill.id === 'legacy-invalid-published'),
    false
  );
  expectBadRequest(
    () => legacySkillService.getAgentSkillSummary('legacy-invalid-published'),
    'Agent 只能读取已发布 Skill'
  );
  process.env.SKILL_DATA_FILE = currentDataFile;

  const dtoProjectionBoundary = service.getSkill('spark-optimization');
  const originalProjectedDraft = dtoProjectionBoundary.files[CORE_FILE].draft;
  const originalProjectedTags = [...dtoProjectionBoundary.summary.tags];
  dtoProjectionBoundary.files[CORE_FILE].draft = 'mutated outside service boundary';
  dtoProjectionBoundary.summary.tags.push('external-tag-mutation');
  dtoProjectionBoundary.assistantMessages.push({
    role: 'user',
    text: 'external mutation',
    at: new Date().toISOString(),
  });
  dtoProjectionBoundary.auditLog.push({
    type: 'bad',
    title: 'external mutation',
    desc: 'DTO mutation must not change service state.',
    at: new Date().toISOString(),
  });
  const dtoProjectionAfterMutation = service.getSkill('spark-optimization');
  assert.equal(dtoProjectionAfterMutation.files[CORE_FILE].draft, originalProjectedDraft);
  assert.deepEqual(dtoProjectionAfterMutation.summary.tags, originalProjectedTags);
  assert.equal(
    dtoProjectionAfterMutation.assistantMessages.some(
      message => message.text === 'external mutation'
    ),
    false
  );
  assert.equal(
    dtoProjectionAfterMutation.auditLog.some(item => item.title === 'external mutation'),
    false
  );
  const listSummaryProjection = service.list({}).find(skill => skill.id === 'spark-optimization');
  assert.ok(listSummaryProjection);
  listSummaryProjection.tags.push('external-list-tag-mutation');
  assert.deepEqual(service.getSkill('spark-optimization').summary.tags, originalProjectedTags);

  const agentSummaryProjection = service.getAgentSkillSummary('spark-optimization');
  agentSummaryProjection.tags.push('external-agent-summary-tag-mutation');
  assert.deepEqual(service.getAgentSkillSummary('spark-optimization').tags, originalProjectedTags);
  const agentDiscoveryProjection = service
    .listAgentReadableSkills()
    .find(skill => skill.id === 'spark-optimization');
  assert.ok(agentDiscoveryProjection);
  agentDiscoveryProjection.tags.push('external-agent-discovery-tag-mutation');
  assert.deepEqual(
    service.listAgentReadableSkills().find(skill => skill.id === 'spark-optimization')?.tags,
    originalProjectedTags
  );

  const publishedAgentView = service.getPublishedAgentView('spark-optimization');
  assert.equal(publishedAgentView.source, 'published');
  assert.equal(publishedAgentView.metadata.description, SPARK_PUBLISHED_DESCRIPTION);
  assert.ok(publishedAgentView.resources.every(resource => resource.state === 'clean'));
  const publishedResources = service.getPublishedResources('spark-optimization');
  assert.deepEqual(publishedResources, publishedAgentView.resources);
  assert.equal(
    publishedResources.find(resource => resource.kind === 'script')?.defaultExecution,
    'no'
  );
  assert.equal(
    publishedResources.find(resource => resource.kind === 'reference')?.defaultExecution,
    '-'
  );
  assert.equal(
    publishedResources.find(resource => resource.kind === 'asset')?.defaultExecution,
    '-'
  );

  const resourceLessSkill = service.createSkill({
    name: 'resource-less-agent-view-contract',
    description: 'Published Skill without optional resources.',
  });
  service.markDiffReviewed(resourceLessSkill.summary.id);
  service.validateDraft(resourceLessSkill.summary.id);
  service.publish(
    resourceLessSkill.summary.id,
    '1.0.0',
    'publish without optional resources',
    true
  );
  const resourceLessAgentView = agentController.getAgentView(resourceLessSkill.summary.id);
  assert.equal(resourceLessAgentView.source, 'published');
  assert.deepEqual(resourceLessAgentView.resources, []);
  assert.deepEqual(agentController.getResources(resourceLessSkill.summary.id), []);

  const publishedSparkUpdatedAt = agentController.getReadableSkill('spark-optimization').updatedAt;
  waitForTimestampTick();
  service.saveDraftFile(
    'spark-optimization',
    CORE_FILE,
    createSkillMarkdown('spark-optimization', DRAFT_AGENT_LEAK_DESCRIPTION)
  );
  const draftDiff = controller.getDraftDiff('spark-optimization', CORE_FILE);
  assert.equal(draftDiff.baseVersion, '1.4.2');
  assert.equal(draftDiff.targetVersion, 'draft');
  assert.equal(draftDiff.filePath, CORE_FILE);
  assert.equal(draftDiff.skill.summary.description, DRAFT_AGENT_LEAK_DESCRIPTION);
  assert.equal(draftDiff.skill.diffViewed, false);
  assert.equal(service.getSkill('spark-optimization').diffViewed, false);
  assert.equal(
    draftDiff.diff.some(line => line.changed && line.target.includes(DRAFT_AGENT_LEAK_DESCRIPTION)),
    true
  );

  const singleChangedDiffSkill = service.createSkill({
    name: 'single-file-diff-contract',
    description: 'Draft diff review should target changed files.',
  });
  service.markDiffReviewed(singleChangedDiffSkill.summary.id);
  service.validateDraft(singleChangedDiffSkill.summary.id);
  service.publish(
    singleChangedDiffSkill.summary.id,
    '1.0.0',
    'initial publish for diff contract',
    true
  );
  service.saveDraftFile(
    singleChangedDiffSkill.summary.id,
    CORE_FILE,
    createSkillMarkdown('single-file-diff-contract', 'Only SKILL.md has draft changes.')
  );
  const singleChangedDraftDiff = controller.getDraftDiff(
    singleChangedDiffSkill.summary.id,
    CORE_FILE
  );
  assert.equal(singleChangedDraftDiff.filePath, CORE_FILE);
  assert.equal(singleChangedDraftDiff.skill.diffViewed, false);
  assert.equal(service.getSkill(singleChangedDiffSkill.summary.id).diffViewed, false);
  service.validateDraft(singleChangedDiffSkill.summary.id);
  expectBadRequest(
    () =>
      service.publish(
        singleChangedDiffSkill.summary.id,
        '1.0.1',
        'read-only diff must not publish',
        true
      ),
    '发布门禁未通过'
  );
  assert.equal(service.getSkill(singleChangedDiffSkill.summary.id).publishedVersion, '1.0.0');
  const singleChangedReviewed = controller.markDiffReviewed(singleChangedDiffSkill.summary.id, {
    filePath: singleChangedDraftDiff.filePath,
  });
  assert.equal(singleChangedReviewed.diffViewed, true);
  assert.equal(singleChangedReviewed.auditLog[0].desc.includes(CORE_FILE), true);
  expectBadRequest(
    () =>
      controller.markDiffReviewed(singleChangedDiffSkill.summary.id, {
        filePath: OPENAI_AGENT_FILE,
      }),
    `Diff 审查文件 ${OPENAI_AGENT_FILE} 没有草稿变更。`
  );
  expectBadRequest(
    () => controller.markDiffReviewed(singleChangedDiffSkill.summary.id, 'filePath=SKILL.md'),
    'Diff 审查请求必须是对象'
  );
  expectBadRequest(
    () => controller.getDraftDiff(singleChangedDiffSkill.summary.id, OPENAI_AGENT_FILE),
    `草稿比较文件 ${OPENAI_AGENT_FILE} 没有草稿变更。`
  );
  service.validateDraft(singleChangedDiffSkill.summary.id);
  service.publish(singleChangedDiffSkill.summary.id, '1.0.1', 'clean diff contract draft', true);

  service.addResource('spark-optimization', DRAFT_AGENT_LEAK_RESOURCE_PATH, 'draft-only reference');
  expectBadRequest(
    () => service.compareVersions('spark-optimization', '1.3.0', DRAFT_AGENT_LEAK_RESOURCE_PATH),
    `版本比较文件 ${DRAFT_AGENT_LEAK_RESOURCE_PATH} 不存在于当前发布版本或目标版本`
  );
  const userSummaryAfterDraft = controller.get('spark-optimization').summary;
  assert.equal(userSummaryAfterDraft.description, DRAFT_AGENT_LEAK_DESCRIPTION);
  assert.equal(userSummaryAfterDraft.changedFiles > 0, true);
  assert.notEqual(userSummaryAfterDraft.updatedAt, publishedSparkUpdatedAt);
  assert.equal(
    controller.list('true').some(skill => skill.id === 'spark-optimization'),
    true
  );
  const agentSummaryAfterDraft = assertAgentSeesPublishedSparkOnly();
  assert.equal(agentSummaryAfterDraft.updatedAt, publishedSparkUpdatedAt);
  const agentDiscoveryAfterDraft = agentController
    .listReadableSkills()
    .find(readableSkill => readableSkill.id === 'spark-optimization');
  assert.equal(agentDiscoveryAfterDraft?.description, SPARK_PUBLISHED_DESCRIPTION);
  assert.equal(agentDiscoveryAfterDraft?.version, agentSummaryAfterDraft.publishedVersion);
  assert.equal(agentDiscoveryAfterDraft?.readable, true);
  service.markDiffReviewed('spark-optimization');
  service.validateDraft('spark-optimization');
  assertAgentSeesPublishedSparkOnly();

  const controllerCreatedSkill = controller.create();
  assert.equal(controllerCreatedSkill.summary.name, 'new-skill');
  assert.equal(controllerCreatedSkill.summary.agentAccess, 'disabled');
  expectBadRequest(() => controller.saveDraftFile('spark-optimization'), '文件路径必须是字符串');
  expectBadRequest(() => controller.assistantMessage('spark-optimization'), '助手消息必须是字符串');
  expectBadRequest(() => controller.publish('spark-optimization'), '发布必须由用户确认');
  expectBadRequest(() => controller.create('invalid body'), 'Skill 创建请求必须是对象');
  expectBadRequest(
    () => controller.publish('spark-optimization', 'confirmed=true'),
    '发布请求必须是对象'
  );
  expectBadRequest(
    () => controller.publish('spark-optimization', { confirmed: 'true' }),
    '发布确认必须是布尔值'
  );
  expectBadRequest(
    () => controller.rollback('spark-optimization', { confirmed: 'true' }),
    '回滚确认必须是布尔值'
  );
  expectBadRequest(
    () => controller.assistantMessage('spark-optimization', { message: '慢任务', focus: 'true' }),
    '助手 focus必须是布尔值'
  );
  expectBadRequest(
    () => service.assistantMessage('spark-optimization', '慢任务', 'focus=true'),
    '助手选项必须是对象'
  );
  expectBadRequest(
    () => service.assistantMessage('spark-optimization', '慢任务', { focus: 'true' }),
    '助手 focus必须是布尔值'
  );
  expectBadRequest(
    () => service.publish('spark-optimization', undefined, undefined, 'true'),
    '发布必须由用户确认'
  );
  expectBadRequest(() => service.createSkill(null), 'Skill 创建请求必须是对象');
  expectBadRequest(
    () => service.createSkill({ name: 'bad-tags', tags: 'docs' }),
    '标签必须是字符串数组'
  );
  const taggedSkill = service.createSkill({
    name: 'tag-contract',
    description: 'Exercise create-time tag normalization.',
    tags: [' docs ', ''],
  });
  assert.deepEqual(taggedSkill.summary.tags, ['docs']);

  const yamlFrontmatterAssistantSkill = service.createSkill({
    name: 'yaml-frontmatter-assistant-contract',
    description:
      'Description with colon: value and newline\nthat must remain editable by assistant.',
  });
  const yamlFrontmatterAssistantDraft = service.assistantMessage(
    yamlFrontmatterAssistantSkill.summary.id,
    'slow job scope'
  );
  const yamlFrontmatterAssistantParsed = parseSkillMarkdown(
    yamlFrontmatterAssistantDraft.files[CORE_FILE].draft
  );
  assert.equal(
    yamlFrontmatterAssistantParsed.meta.description,
    'Diagnose Spark slow jobs with shuffle, spill, skew, cache, and memory guidance.'
  );
  assert.equal(
    yamlFrontmatterAssistantParsed.body.includes('# yaml-frontmatter-assistant-contract'),
    true
  );

  const metadataSourceSkill = service.createSkill({
    name: 'metadata-source-contract',
    description: 'SKILL.md remains the summary source.',
  });
  const metadataOnlyDraft = service.saveDraftFile(
    metadataSourceSkill.summary.id,
    OPENAI_AGENT_FILE,
    'interface:\n  display_name: "Metadata Override"\n  short_description: "This must not replace SKILL.md summary."\n  default_prompt: "Use metadata only as UI hints."'
  );
  assert.equal(metadataOnlyDraft.summary.name, 'metadata-source-contract');
  assert.equal(metadataOnlyDraft.summary.description, 'SKILL.md remains the summary source.');
  service.markDiffReviewed(metadataSourceSkill.summary.id);
  service.validateDraft(metadataSourceSkill.summary.id);
  service.publish(
    metadataSourceSkill.summary.id,
    '1.0.0',
    'publish metadata without summary drift',
    true
  );
  const metadataPublishedSummary = agentController.getReadableSkill(metadataSourceSkill.summary.id);
  assert.equal(metadataPublishedSummary.name, 'metadata-source-contract');
  assert.equal(metadataPublishedSummary.description, 'SKILL.md remains the summary source.');

  const agentDisabledSkill = service.createSkill({
    name: 'agent-disabled-contract',
    description: 'Published Skill can still be hidden from agent read endpoints.',
  });
  service.markDiffReviewed(agentDisabledSkill.summary.id);
  service.validateDraft(agentDisabledSkill.summary.id);
  service.publish(
    agentDisabledSkill.summary.id,
    '1.0.0',
    'publish before disabling agent reads',
    true
  );
  const agentDisabledRecord = service.store.skills.find(
    skill => skill.id === agentDisabledSkill.summary.id
  );
  agentDisabledRecord.agentAccess = 'disabled';
  const agentDisabledDto = service.getSkill(agentDisabledSkill.summary.id);
  assert.equal(agentDisabledDto.summary.agentAccess, 'disabled');
  assert.equal(
    agentDisabledDto.versions.find(version => version.status === 'Current').agent,
    '不可读'
  );
  assert.equal(
    service.listAgentReadableSkills().some(skill => skill.id === agentDisabledSkill.summary.id),
    false
  );
  assertAgentReadEndpointsReject(agentDisabledSkill.summary.id, 'Agent 无权读取该 Skill');

  const statusRestrictedSkill = service.createSkill({
    name: 'status-restricted-contract',
    description: 'Published but restricted by lifecycle state.',
  });
  const statusRestrictedRecord = service.store.skills.find(
    skill => skill.id === statusRestrictedSkill.summary.id
  );
  statusRestrictedRecord.statusOverride = 'restricted';
  statusRestrictedRecord.agentAccess = 'readable';
  service.markDiffReviewed(statusRestrictedSkill.summary.id);
  service.validateDraft(statusRestrictedSkill.summary.id);
  service.publish(
    statusRestrictedSkill.summary.id,
    '1.0.0',
    'publish before status restriction',
    true
  );
  const statusRestrictedDto = service.getSkill(statusRestrictedSkill.summary.id);
  assert.equal(statusRestrictedDto.summary.agentAccess, 'restricted');
  assert.equal(statusRestrictedDto.versions[0].agent, '受限');
  assert.equal(
    service.listAgentReadableSkills().some(skill => skill.id === statusRestrictedSkill.summary.id),
    false
  );
  assertAgentReadEndpointsReject(statusRestrictedSkill.summary.id, 'Agent 无权读取该 Skill');

  const assistantNoopSkill = service.createSkill({
    name: 'assistant-noop-contract',
    description: 'Diagnose Spark slow jobs with shuffle, spill, skew, cache, and memory guidance.',
  });
  service.markDiffReviewed(assistantNoopSkill.summary.id);
  service.validateDraft(assistantNoopSkill.summary.id);
  const assistantNoopDraft = service.assistantMessage(
    assistantNoopSkill.summary.id,
    '请继续关注慢任务'
  );
  assert.equal(assistantNoopDraft.files[CORE_FILE].draftSource, 'manual');
  assert.equal(assistantNoopDraft.diffViewed, true);
  assert.equal(assistantNoopDraft.validationRun, true);
  assert.equal(assistantNoopDraft.auditLog[0].title, '助手回复');

  const assistantFocusReleaseNoteSkill = service.createSkill({
    name: 'assistant-focus-release-note-contract',
    description: 'Release note suggestions should not edit draft content.',
  });
  service.markDiffReviewed(assistantFocusReleaseNoteSkill.summary.id);
  service.validateDraft(assistantFocusReleaseNoteSkill.summary.id);
  const assistantFocusReleaseNoteBefore = service.getSkill(
    assistantFocusReleaseNoteSkill.summary.id
  );
  const assistantFocusReleaseNote = service.assistantMessage(
    assistantFocusReleaseNoteSkill.summary.id,
    '发布说明'
  );
  assert.equal(
    assistantFocusReleaseNote.files[CORE_FILE].draft,
    assistantFocusReleaseNoteBefore.files[CORE_FILE].draft
  );
  assert.equal(assistantFocusReleaseNote.diffViewed, true);
  assert.equal(assistantFocusReleaseNote.validationRun, true);
  assert.equal(assistantFocusReleaseNote.auditLog[0].title, '助手回复');
  assert.equal(
    assistantFocusReleaseNote.assistantMessages.some(message =>
      message.text.includes('建议发布说明')
    ),
    true
  );

  const assistantFocusBoundarySkill = service.createSkill({
    name: 'assistant-focus-boundary-contract',
    description:
      'Focus mode should not edit drafts even when the message matches a draft-changing intent.',
  });
  service.markDiffReviewed(assistantFocusBoundarySkill.summary.id);
  service.validateDraft(assistantFocusBoundarySkill.summary.id);
  const assistantFocusBoundaryBefore = service.getSkill(assistantFocusBoundarySkill.summary.id);
  const assistantFocusBoundary = controller.assistantMessage(
    assistantFocusBoundarySkill.summary.id,
    {
      message: '请继续关注慢任务',
      focus: true,
    }
  );
  assert.equal(
    assistantFocusBoundary.files[CORE_FILE].draft,
    assistantFocusBoundaryBefore.files[CORE_FILE].draft
  );
  assert.equal(assistantFocusBoundary.diffViewed, true);
  assert.equal(assistantFocusBoundary.validationRun, true);
  assert.equal(assistantFocusBoundary.auditLog[0].title, '助手聚焦建议');
  assert.equal(
    assistantFocusBoundary.assistantMessages.some(message => message.text.includes('聚焦建议')),
    true
  );

  const manualNoopSaveSkill = service.createSkill({
    name: 'manual-noop-save-contract',
    description: 'Exercise unchanged manual save semantics.',
  });
  const assistantManualDraft = service.assistantMessage(
    manualNoopSaveSkill.summary.id,
    '请继续关注慢任务'
  );
  assert.equal(assistantManualDraft.files[CORE_FILE].draftSource, 'assistant');
  service.markDiffReviewed(manualNoopSaveSkill.summary.id);
  service.validateDraft(manualNoopSaveSkill.summary.id);
  const manualNoopSave = service.saveDraftFile(
    manualNoopSaveSkill.summary.id,
    CORE_FILE,
    assistantManualDraft.files[CORE_FILE].draft
  );
  assert.equal(manualNoopSave.files[CORE_FILE].draftSource, 'assistant');
  assert.equal(manualNoopSave.diffViewed, true);
  assert.equal(manualNoopSave.validationRun, true);
  assert.equal(manualNoopSave.auditLog[0].title, '运行校验');

  const manualGateInvalidationSkill = service.createSkill({
    name: 'manual-gate-invalidation-contract',
    description: 'Draft edits after review must reset publish gate evidence.',
  });
  service.markDiffReviewed(manualGateInvalidationSkill.summary.id);
  service.validateDraft(manualGateInvalidationSkill.summary.id);
  assert.equal(service.getSkill(manualGateInvalidationSkill.summary.id).canPublish, true);
  const manualGateInvalidated = service.saveDraftFile(
    manualGateInvalidationSkill.summary.id,
    CORE_FILE,
    createSkillMarkdown('manual-gate-invalidation-contract', 'Changed after review and validation.')
  );
  assert.equal(manualGateInvalidated.files[CORE_FILE].draftSource, 'manual');
  assert.equal(manualGateInvalidated.diffViewed, false);
  assert.equal(manualGateInvalidated.validationRun, false);
  assert.equal(manualGateInvalidated.canPublish, false);
  expectBadRequest(
    () =>
      service.publish(
        manualGateInvalidationSkill.summary.id,
        '1.0.0',
        'must re-review after edit',
        true
      ),
    '发布门禁未通过'
  );

  const manualCleanSourceSkill = service.createSkill({
    name: 'manual-clean-source-contract',
    description: 'Draft source should clear when content matches published.',
  });
  service.markDiffReviewed(manualCleanSourceSkill.summary.id);
  service.validateDraft(manualCleanSourceSkill.summary.id);
  const manualCleanPublished = service.publish(
    manualCleanSourceSkill.summary.id,
    '1.0.0',
    'publish clean source baseline',
    true
  );
  assert.equal(manualCleanPublished.diffViewed, false);
  assert.equal(
    manualCleanPublished.gateIssues.some(
      issue => issue.title === '尚未查看 Diff' && issue.type === 'bad'
    ),
    false
  );
  assert.equal(
    manualCleanPublished.gateIssues.some(
      issue => issue.title === 'Diff 无需审查' && issue.type === 'warn'
    ),
    true
  );
  expectBadRequest(
    () => service.markDiffReviewed(manualCleanSourceSkill.summary.id),
    '没有草稿变更可审查'
  );
  const manualCleanDraft = service.saveDraftFile(
    manualCleanSourceSkill.summary.id,
    CORE_FILE,
    createSkillMarkdown('manual-clean-source-contract', 'Manual draft source should be visible.')
  );
  assert.equal(manualCleanDraft.files[CORE_FILE].draftSource, 'manual');
  const manualCleanRevert = service.saveDraftFile(
    manualCleanSourceSkill.summary.id,
    CORE_FILE,
    manualCleanPublished.files[CORE_FILE].published
  );
  assert.equal(manualCleanRevert.files[CORE_FILE].draftSource, undefined);

  const assistantResourceSkill = service.createSkill({
    name: 'assistant-resource-contract',
    description: 'Exercise assistant-created reference resources.',
  });
  const assistantResourceDraft = service.assistantMessage(
    assistantResourceSkill.summary.id,
    '请补充 shuffle 引用和校验说明'
  );
  assert.equal(
    assistantResourceDraft.files[CORE_FILE].draft.includes(SHUFFLE_REFERENCE_PATH),
    true
  );
  assert.equal(
    assistantResourceDraft.files[SHUFFLE_REFERENCE_PATH].draft.includes('Shuffle Reference'),
    true
  );
  assert.equal(assistantResourceDraft.files[SHUFFLE_REFERENCE_PATH].draftSource, 'assistant');
  assert.equal(assistantResourceDraft.changedFiles.includes(SHUFFLE_REFERENCE_PATH), true);
  const assistantResourceValidation = service.validateDraft(assistantResourceSkill.summary.id);
  assert.equal(
    assistantResourceValidation.validationIssues.some(issue => issue.title === '引用资源不存在'),
    false
  );

  const assistantAgentIsolationSkill = service.createSkill({
    name: 'assistant-agent-isolation-contract',
    description: 'Assistant draft resources must not leak to agents.',
  });
  service.markDiffReviewed(assistantAgentIsolationSkill.summary.id);
  service.validateDraft(assistantAgentIsolationSkill.summary.id);
  service.publish(
    assistantAgentIsolationSkill.summary.id,
    '1.0.0',
    'publish before assistant draft',
    true
  );
  const assistantAgentDraft = service.assistantMessage(
    assistantAgentIsolationSkill.summary.id,
    '请补充 shuffle 引用和校验说明'
  );
  assert.equal(assistantAgentDraft.changedFiles.includes(SHUFFLE_REFERENCE_PATH), true);
  assert.equal(
    assistantAgentDraft.agentViewDraft.loadedOnTrigger.includes(SHUFFLE_REFERENCE_PATH),
    true
  );
  assert.equal(
    assistantAgentDraft.agentViewPublished.metadata.description,
    'Assistant draft resources must not leak to agents.'
  );
  assert.equal(
    assistantAgentDraft.agentViewPublished.loadedOnTrigger.includes(SHUFFLE_REFERENCE_PATH),
    false
  );
  assert.equal(
    assistantAgentDraft.agentViewPublished.resources.some(
      resource => resource.path === SHUFFLE_REFERENCE_PATH
    ),
    false
  );
  assert.equal(
    agentController.getReadableSkill(assistantAgentIsolationSkill.summary.id).description,
    'Assistant draft resources must not leak to agents.'
  );
  assert.equal(
    agentController
      .getAgentView(assistantAgentIsolationSkill.summary.id)
      .loadedOnTrigger.includes(SHUFFLE_REFERENCE_PATH),
    false
  );
  assert.equal(
    agentController
      .getResources(assistantAgentIsolationSkill.summary.id)
      .some(resource => resource.path === SHUFFLE_REFERENCE_PATH),
    false
  );

  const draftSkill = service.createSkill({
    name: 'draft-only-contract',
    description: 'Contract test draft should not be visible to agent.',
  });
  assert.equal(draftSkill.publishedVersion, '0.0.0');
  assert.equal(draftSkill.summary.agentAccess, 'disabled');
  assert.equal(
    service.listAgentReadableSkills().some(skill => skill.id === draftSkill.summary.id),
    false
  );
  assert.equal(
    service.list({ agentReadable: true }).some(skill => skill.id === draftSkill.summary.id),
    false
  );
  assertAgentReadEndpointsReject(draftSkill.summary.id, 'Agent 只能读取已发布 Skill');
  const draftRecord = service.store.skills.find(skill => skill.id === draftSkill.summary.id);
  draftRecord.agentAccess = 'readable';
  const draftOnlyReadableState = service.getSkill(draftSkill.summary.id);
  assert.equal(draftOnlyReadableState.summary.agentAccess, 'disabled');
  assert.equal(draftOnlyReadableState.publishedVersion, '0.0.0');
  assert.equal(draftOnlyReadableState.files[CORE_FILE].published, '');
  assert.equal(
    service.listAgentReadableSkills().some(skill => skill.id === draftSkill.summary.id),
    false
  );
  assert.equal(
    service.list({ agentReadable: true }).some(skill => skill.id === draftSkill.summary.id),
    false
  );
  assertAgentReadEndpointsReject(draftSkill.summary.id, 'Agent 只能读取已发布 Skill');

  const missingReferenceSkill = service.createSkill({
    name: 'missing-reference-contract',
    description: 'Contract test missing SKILL.md resource references.',
  });
  service.saveDraftFile(
    missingReferenceSkill.summary.id,
    CORE_FILE,
    `${createSkillMarkdown('missing-reference-contract', 'Reference must exist before publish.')}\n\nRead references/missing.md when deeper context is needed.`
  );
  service.markDiffReviewed(missingReferenceSkill.summary.id);
  const missingReferenceValidation = service.validateDraft(missingReferenceSkill.summary.id);
  assert.equal(
    missingReferenceValidation.validationIssues.some(issue => issue.title === '引用资源不存在'),
    true
  );
  assert.equal(missingReferenceValidation.canPublish, false);
  expectBadRequest(
    () =>
      service.publish(
        missingReferenceSkill.summary.id,
        '1.0.0',
        'should not publish missing reference',
        true
      ),
    '发布门禁未通过'
  );

  expectBadRequest(
    () => service.publish('spark-optimization', '9.9.9', 'missing confirmation'),
    '发布必须由用户确认'
  );
  expectBadRequest(
    () => service.saveDraftFile('spark-optimization', '/SKILL.md', 'invalid path'),
    '非法文件路径'
  );
  expectBadRequest(
    () => service.saveDraftFile('spark-optimization', undefined, 'invalid path'),
    '文件路径必须是字符串'
  );
  expectBadRequest(
    () => service.saveDraftFile('spark-optimization', CORE_FILE, undefined),
    '文件内容必须是字符串'
  );
  expectBadRequest(
    () => service.saveDraftFile('spark-optimization', 'tmp/outside.md', 'outside package'),
    '文件必须是 SKILL.md'
  );
  expectBadRequest(
    () => controller.getDraftDiff('spark-optimization', 'tmp/outside.md'),
    '文件必须是 SKILL.md'
  );
  expectBadRequest(
    () => service.compareVersions('spark-optimization', '1.3.0', 'tmp/outside.md'),
    '文件必须是 SKILL.md'
  );
  expectBadRequest(
    () => service.compareVersions('spark-optimization', { version: '1.3.0' }, CORE_FILE),
    '目标版本必须是字符串'
  );
  expectBadRequest(
    () => service.compareVersions('spark-optimization', '1.4.2', CORE_FILE),
    '版本比较目标必须不同于当前发布版本'
  );
  expectBadRequest(
    () => service.rollback('spark-optimization', { version: '1.3.0' }, true),
    '目标版本必须是字符串'
  );

  service.markDiffReviewed('spark-optimization');
  service.validateDraft('spark-optimization');
  expectBadRequest(
    () => service.assistantMessage('spark-optimization', undefined),
    '助手消息必须是字符串'
  );
  const assistantOnly = service.assistantMessage('spark-optimization', '发布说明');
  assert.equal(assistantOnly.diffViewed, true);
  assert.equal(assistantOnly.validationRun, true);
  assert.equal(assistantOnly.auditLog[0].title, '助手回复');

  service.compareVersions('spark-optimization', '1.3.0', CORE_FILE);
  expectBadRequest(
    () => controller.rollback('spark-optimization', { targetVersion: '1.3.0' }),
    '回滚必须由用户确认'
  );
  expectBadRequest(() => service.rollback('spark-optimization', '1.3.0'), '回滚必须由用户确认');

  const rollbackSkill = service.createSkill({
    name: 'rollback-contract',
    description: 'Exercise rollback target gates.',
  });
  service.markDiffReviewed(rollbackSkill.summary.id);
  service.validateDraft(rollbackSkill.summary.id);
  expectBadRequest(
    () =>
      service.publish(rollbackSkill.summary.id, { version: '1.0.0' }, 'bad version input', true),
    '版本号必须是字符串'
  );
  expectBadRequest(
    () => service.publish(rollbackSkill.summary.id, '1.0.0', { note: 'bad note input' }, true),
    '发布说明必须是字符串'
  );
  expectBadRequest(
    () => service.publish(rollbackSkill.summary.id, 'release-1', 'bad version format', true),
    '版本号必须使用 major.minor.patch 格式'
  );
  expectBadRequest(
    () => service.publish(rollbackSkill.summary.id, '1.0', 'bad version format', true),
    '版本号必须使用 major.minor.patch 格式'
  );
  const rollbackInitialPublish = service.publish(
    rollbackSkill.summary.id,
    'v1.0.0',
    'initial publish',
    true
  );
  assert.equal(rollbackInitialPublish.publishedVersion, '1.0.0');
  expectBadRequest(
    () => service.compareVersions(rollbackSkill.summary.id),
    '版本比较目标必须不同于当前发布版本'
  );
  expectBadRequest(
    () => service.rollback(rollbackSkill.summary.id, '1.0.0', true),
    '回滚目标必须不同于当前发布版本'
  );
  service.saveDraftFile(
    rollbackSkill.summary.id,
    CORE_FILE,
    createSkillMarkdown('rollback-contract', 'Second published version.')
  );
  service.markDiffReviewed(rollbackSkill.summary.id);
  service.validateDraft(rollbackSkill.summary.id);
  service.publish(rollbackSkill.summary.id, '1.1.0', 'second publish', true);
  service.saveDraftFile(
    rollbackSkill.summary.id,
    CORE_FILE,
    createSkillMarkdown('rollback-contract', 'Third published version.')
  );
  service.markDiffReviewed(rollbackSkill.summary.id);
  service.validateDraft(rollbackSkill.summary.id);
  service.publish(rollbackSkill.summary.id, '1.2.0', 'third publish', true);
  expectBadRequest(
    () => service.compareVersions(rollbackSkill.summary.id, '9.9.9', CORE_FILE),
    '版本比较目标必须指向已存在的历史版本'
  );
  expectBadRequest(
    () => service.rollback(rollbackSkill.summary.id, '9.9.9', true),
    '回滚目标必须指向已存在的历史版本'
  );
  service.compareVersions(rollbackSkill.summary.id, '1.1.0', CORE_FILE);
  expectBadRequest(
    () => service.rollback(rollbackSkill.summary.id, '1.0.0', true),
    '回滚前必须先比较当前版本和目标版本'
  );
  const explicitOlderCompare = service.compareVersions(
    rollbackSkill.summary.id,
    '1.0.0',
    CORE_FILE
  );
  assert.equal(explicitOlderCompare.skill.rollbackTarget, '1.0.0');
  expectBadRequest(
    () => service.rollback(rollbackSkill.summary.id, '1.1.0', true),
    '回滚前必须先比较当前版本和目标版本'
  );
  service.saveDraftFile(
    rollbackSkill.summary.id,
    CORE_FILE,
    createSkillMarkdown('rollback-contract', 'Draft after rollback baseline changes.')
  );
  service.markDiffReviewed(rollbackSkill.summary.id);
  service.validateDraft(rollbackSkill.summary.id);
  assert.equal(service.getSkill(rollbackSkill.summary.id).canPublish, true);
  service.compareVersions(rollbackSkill.summary.id, '1.1.0', CORE_FILE);
  const rolledBack = service.rollback(rollbackSkill.summary.id, '1.1.0', true);
  assert.equal(rolledBack.publishedVersion, '1.1.0');
  assert.match(rolledBack.files[CORE_FILE].published, /Second published version/);
  assert.match(rolledBack.files[CORE_FILE].draft, /Draft after rollback baseline changes/);
  assert.equal(rolledBack.diffViewed, false);
  assert.equal(rolledBack.validationRun, false);
  assert.equal(rolledBack.canPublish, false);
  const rolledBackAgentSummary = agentController.getReadableSkill(rollbackSkill.summary.id);
  assert.equal(rolledBackAgentSummary.publishedVersion, '1.1.0');
  assert.equal(rolledBackAgentSummary.description, 'Second published version.');
  assert.equal(rolledBackAgentSummary.changedFiles, 0);
  const rolledBackAgentView = agentController.getAgentView(rollbackSkill.summary.id);
  assert.equal(rolledBackAgentView.metadata.version, '1.1.0');
  assert.equal(rolledBackAgentView.metadata.description, 'Second published version.');
  assert.equal(
    rolledBackAgentView.loadedOnTrigger.includes('Draft after rollback baseline changes'),
    false
  );
  const formerCurrentSnapshotAfterRollback = service.compareVersions(
    rollbackSkill.summary.id,
    '1.2.0',
    CORE_FILE
  );
  assert.equal(formerCurrentSnapshotAfterRollback.baseVersion, '1.1.0');
  assert.equal(formerCurrentSnapshotAfterRollback.targetVersion, '1.2.0');
  assert.equal(
    formerCurrentSnapshotAfterRollback.diff.some(line =>
      line.base.includes('Second published version.')
    ),
    true
  );
  assert.equal(
    formerCurrentSnapshotAfterRollback.diff.some(line =>
      line.target.includes('Third published version.')
    ),
    true
  );

  const duplicateFallbackSkill = service.createSkill({
    name: 'duplicate-fallback-version-contract',
    description: 'Default version fallback must skip existing historical patches.',
  });
  service.markDiffReviewed(duplicateFallbackSkill.summary.id);
  service.validateDraft(duplicateFallbackSkill.summary.id);
  service.publish(duplicateFallbackSkill.summary.id, '1.0.0', 'initial publish', true);
  service.saveDraftFile(
    duplicateFallbackSkill.summary.id,
    CORE_FILE,
    createSkillMarkdown('duplicate-fallback-version-contract', 'Second published version.')
  );
  service.markDiffReviewed(duplicateFallbackSkill.summary.id);
  service.validateDraft(duplicateFallbackSkill.summary.id);
  service.publish(duplicateFallbackSkill.summary.id, '1.0.1', 'second publish', true);
  service.compareVersions(duplicateFallbackSkill.summary.id, '1.0.0', CORE_FILE);
  service.rollback(duplicateFallbackSkill.summary.id, '1.0.0', true);
  service.saveDraftFile(
    duplicateFallbackSkill.summary.id,
    CORE_FILE,
    createSkillMarkdown('duplicate-fallback-version-contract', 'Republish after rollback.')
  );
  service.markDiffReviewed(duplicateFallbackSkill.summary.id);
  service.validateDraft(duplicateFallbackSkill.summary.id);
  const duplicateFallbackPublish = service.publish(
    duplicateFallbackSkill.summary.id,
    undefined,
    'skip duplicate fallback',
    true
  );
  assert.equal(duplicateFallbackPublish.publishedVersion, '1.0.2');

  const cleanRollbackSkill = service.createSkill({
    name: 'clean-rollback-contract',
    description: 'Rollback without draft changes must stay clean.',
  });
  service.markDiffReviewed(cleanRollbackSkill.summary.id);
  service.validateDraft(cleanRollbackSkill.summary.id);
  service.publish(cleanRollbackSkill.summary.id, '1.0.0', 'initial clean rollback publish', true);
  service.saveDraftFile(
    cleanRollbackSkill.summary.id,
    CORE_FILE,
    createSkillMarkdown('clean-rollback-contract', 'Clean rollback second published version.')
  );
  service.markDiffReviewed(cleanRollbackSkill.summary.id);
  service.validateDraft(cleanRollbackSkill.summary.id);
  service.publish(cleanRollbackSkill.summary.id, '1.1.0', 'second clean rollback publish', true);
  service.compareVersions(cleanRollbackSkill.summary.id, '1.0.0', CORE_FILE);
  const cleanRollback = service.rollback(cleanRollbackSkill.summary.id, '1.0.0', true);
  assert.deepEqual(cleanRollback.changedFiles, []);
  assert.equal(cleanRollback.files[CORE_FILE].draft, cleanRollback.files[CORE_FILE].published);
  assert.equal(cleanRollback.files[CORE_FILE].draftSource, undefined);

  const now = new Date().toISOString();
  const files = {
    [CORE_FILE]: {
      kind: 'skill',
      published: createSkillMarkdown('contract-skill', 'Published contract description.'),
      draft: createSkillMarkdown('contract-skill', 'Draft contract description.'),
      updatedAt: now,
    },
    'references/clean.md': {
      kind: 'reference',
      published: 'clean',
      draft: 'clean',
      updatedAt: now,
    },
    'references/draft.md': {
      kind: 'reference',
      published: 'old',
      draft: 'new',
      updatedAt: now,
    },
    'references/new.md': {
      kind: 'reference',
      published: '',
      draft: 'new',
      updatedAt: now,
    },
    'references/deleted.md': {
      kind: 'reference',
      published: 'deleted',
      draft: '',
      updatedAt: now,
    },
    'scripts/misclassified.ts': {
      kind: 'reference',
      published: 'export const safe = true;',
      draft: 'export const safe = true;',
      updatedAt: now,
    },
    'tmp/outside.md': {
      kind: 'reference',
      published: 'legacy outside package',
      draft: 'legacy outside package draft',
      updatedAt: now,
    },
  };

  assert.equal(getResourceFiles(files).includes('tmp/outside.md'), false);
  assert.deepEqual(Array.from(RESOURCE_PACKAGE_DIRS), ['scripts/', 'references/', 'assets/']);
  assert.equal(RESOURCE_PACKAGE_KIND_BY_DIR['scripts/'], 'script');
  assert.equal(RESOURCE_PACKAGE_KIND_BY_DIR['references/'], 'reference');
  assert.equal(RESOURCE_PACKAGE_KIND_BY_DIR['assets/'], 'asset');
  assert.equal(isResourcePackagePath('scripts/diagnose.ts'), true);
  assert.equal(isResourcePackagePath('references/config.yaml'), true);
  assert.equal(isResourcePackagePath('assets/icon.yaml'), true);
  assert.equal(isResourcePackagePath('references/'), false);
  assert.equal(isResourcePackagePath('references//config.yaml'), false);
  assert.equal(isResourcePackagePath('references/../config.yaml'), false);
  assert.equal(isResourcePackagePath('tmp/outside.md'), false);
  assert.match(EDITABLE_PACKAGE_PATH_LABEL, /SKILL\.md/);
  assert.ok(
    validateSkillPackage(files).some(
      issue =>
        issue.type === 'bad' &&
        issue.title === '文件不在 Skill 包边界' &&
        issue.file === 'tmp/outside.md'
    )
  );
  assert.ok(
    validateSkillPackage(files).some(
      issue =>
        issue.type === 'warn' &&
        issue.title === '脚本默认不执行' &&
        issue.file === 'scripts/misclassified.ts'
    )
  );
  const incompleteImportedPackageIssues = validateSkillPackage({
    'tmp/outside.md': {
      kind: 'reference',
      published: '',
      draft: 'imported file outside package',
      updatedAt: now,
    },
  });
  assert.ok(
    incompleteImportedPackageIssues.some(
      issue => issue.type === 'bad' && issue.title === '缺少 SKILL.md' && issue.file === CORE_FILE
    )
  );
  assert.ok(
    incompleteImportedPackageIssues.some(
      issue =>
        issue.type === 'bad' &&
        issue.title === '文件不在 Skill 包边界' &&
        issue.file === 'tmp/outside.md'
    )
  );
  assert.equal(inferFileKind('agents/openai.yaml'), 'yaml');
  assert.equal(inferFileKind('scripts/diagnose.ts'), 'script');
  assert.equal(inferFileKind('references/config.yaml'), 'reference');
  assert.equal(inferFileKind('assets/icon.yaml'), 'asset');
  assert.equal(getResourceDraftState(files['references/clean.md']), 'clean');
  assert.equal(getResourceDraftState(files['references/draft.md']), 'draft');
  assert.equal(getResourceDraftState(files['references/new.md']), 'new');
  assert.equal(getResourceDraftState(files['references/deleted.md']), 'deleted');
  assert.deepEqual(
    extractMentionedPackageResourcePaths(
      'Read references/spark.md, then scripts/diagnose.ts. Asset preview: assets/checklist.png.'
    ),
    ['assets/checklist.png', 'references/spark.md', 'scripts/diagnose.ts']
  );
  assert.ok(
    validateSkillPackage({
      [CORE_FILE]: {
        kind: 'skill',
        published: '',
        draft: `${createSkillMarkdown('missing-resource', 'Mentioned resource must exist.')}\n\nRead references/missing.md when needed.`,
        updatedAt: now,
      },
    }).some(
      issue => issue.type === 'bad' && issue.title === '引用资源不存在' && issue.file === CORE_FILE
    )
  );

  const resourceSkill = service.createSkill({
    name: 'resource-contract',
    description: 'Exercise resource draft operations.',
  });
  const invalidResourcePaths = ['references/', 'references//notes.md', 'references/../notes.md'];
  for (const invalidPath of invalidResourcePaths) {
    expectBadRequest(
      () => service.addResource(resourceSkill.summary.id, invalidPath, 'invalid resource path'),
      '非法文件路径'
    );
  }
  expectBadRequest(
    () =>
      service.addResource(resourceSkill.summary.id, 'references/runtime-guard.md', {
        content: 'not a string',
      }),
    '资源内容必须是字符串'
  );
  service.addResource(resourceSkill.summary.id, 'references/notes.md', 'draft note');
  for (const invalidPath of invalidResourcePaths) {
    expectBadRequest(
      () => service.moveResource(resourceSkill.summary.id, 'references/notes.md', invalidPath),
      '非法文件路径'
    );
    expectBadRequest(
      () =>
        service.moveResource(resourceSkill.summary.id, invalidPath, 'references/renamed-notes.md'),
      '非法文件路径'
    );
    expectBadRequest(
      () => service.deleteResource(resourceSkill.summary.id, invalidPath),
      '非法文件路径'
    );
  }
  const movedResource = service.moveResource(
    resourceSkill.summary.id,
    'references/notes.md',
    'references/renamed-notes.md'
  );
  assert.equal(movedResource.files['references/notes.md'], undefined);
  assert.equal(movedResource.files['references/renamed-notes.md'].draft, 'draft note');
  const deletedNewResource = service.deleteResource(
    resourceSkill.summary.id,
    'references/renamed-notes.md'
  );
  assert.equal(deletedNewResource.files['references/renamed-notes.md'], undefined);

  const movedPublishedResource = service.moveResource(
    'spark-optimization',
    'references/spark.md',
    'references/spark-tuning.md'
  );
  assert.equal(
    getResourceDraftState(movedPublishedResource.files['references/spark.md']),
    'deleted'
  );
  assert.equal(
    getResourceDraftState(movedPublishedResource.files['references/spark-tuning.md']),
    'new'
  );
  assert.equal(agentHasSparkResource('references/spark.md'), true);
  assert.equal(agentHasSparkResource('references/spark-tuning.md'), false);
  const deletedPublishedResource = service.deleteResource(
    'spark-optimization',
    SHUFFLE_REFERENCE_PATH
  );
  assert.equal(
    getResourceDraftState(deletedPublishedResource.files[SHUFFLE_REFERENCE_PATH]),
    'deleted'
  );
  assert.equal(agentHasSparkResource(SHUFFLE_REFERENCE_PATH), true);
  service.markDiffReviewed('spark-optimization');
  service.validateDraft('spark-optimization');
  const publishedResourceDeletion = service.publish(
    'spark-optimization',
    '9.9.9',
    'publish resource deletion contract',
    true
  );
  assert.equal(publishedResourceDeletion.files[SHUFFLE_REFERENCE_PATH], undefined);
  assert.equal(agentHasSparkResource('references/spark.md'), false);
  assert.equal(agentHasSparkResource('references/spark-tuning.md'), true);
  assert.equal(agentHasSparkResource(SHUFFLE_REFERENCE_PATH), false);
  const resourceDeletionDiff = controller.compareVersions('spark-optimization', {
    targetVersion: '1.4.2',
    filePath: SHUFFLE_REFERENCE_PATH,
  });
  assert.equal(resourceDeletionDiff.baseVersion, '9.9.9');
  assert.equal(resourceDeletionDiff.targetVersion, '1.4.2');
  assert.equal(
    resourceDeletionDiff.diff.some(
      line => line.base === '' && line.target.includes('Shuffle Reference')
    ),
    true
  );
  service.saveDraftFile(
    'spark-optimization',
    CORE_FILE,
    createSkillMarkdown('spark-optimization', 'Publish after deleted resource snapshot pruning.')
  );
  service.markDiffReviewed('spark-optimization');
  service.validateDraft('spark-optimization');
  service.publish('spark-optimization', '10.0.0', 'publish after deleted resource pruning', true);
  expectBadRequest(
    () => service.compareVersions('spark-optimization', '9.9.9', SHUFFLE_REFERENCE_PATH),
    '版本比较文件 references/shuffle.md 不存在于当前发布版本或目标版本'
  );

  const draftView = buildAgentView(files, '0.1.0', 'draft');
  assert.equal(
    draftView.resources.find(resource => resource.path === 'references/new.md')?.state,
    'new'
  );
  assert.equal(
    draftView.resources.find(resource => resource.path === 'references/deleted.md')?.state,
    'deleted'
  );
  const misclassifiedScript = draftView.resources.find(
    resource => resource.path === 'scripts/misclassified.ts'
  );
  assert.equal(misclassifiedScript?.kind, 'script');
  assert.equal(misclassifiedScript?.access, '受限');
  assert.equal(misclassifiedScript?.defaultExecution, 'no');
  assert.equal(
    draftView.resources.some(resource => resource.path === 'tmp/outside.md'),
    false
  );

  const publishedView = buildAgentView(files, '0.1.0', 'published');
  assert.equal(
    publishedView.resources.some(resource => resource.path === 'references/new.md'),
    false
  );
  assert.equal(
    publishedView.resources.some(resource => resource.path === 'tmp/outside.md'),
    false
  );
  assert.ok(publishedView.resources.every(resource => resource.state === 'clean'));

  console.log('contract smoke tests passed');
} finally {
  rmSync(dataFile, { force: true });
  rmSync(legacyDataFile, { force: true });
  rmSync(legacySkillDataFile, { force: true });
  rmSync(corruptDataFile, { force: true });
  for (const entry of readdirSync(dirname(corruptDataFile))) {
    if (entry.startsWith(`${basename(corruptDataFile)}.corrupt-`)) {
      rmSync(join(dirname(corruptDataFile), entry), { force: true });
    }
  }
}
