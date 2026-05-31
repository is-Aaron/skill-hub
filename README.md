# Skill Hub

Skill Hub is a TypeScript implementation of the Skill workspace described in `specs/001-skill-workspace/spec.md`.

It is organized as a small monorepo:

- `.codex`: project-level Codex hook configuration and stop-hook smoke tests.
- `apps/web`: React + Vite desktop workspace UI.
- `apps/api`: NestJS API with draft, validation, publish, rollback, resource, assistant, and published agent read endpoints.
- `packages/shared`: shared Skill types, validation, Agent View, and diff helpers.
- `specs/001-skill-workspace`: product specification and UI prototypes.
- `scripts`: local structure, contract, and dev-server smoke checks.
- `self_docs`: delivery notes, architecture summaries, runbooks, and follow-up checklists.
- `docker-compose.yml`, `Dockerfile.api`, `Dockerfile.web`: Docker quick deploy entry points.

## Product Boundary

This project is a file-package workspace for developing and publishing Skills. It should not drift into a generic CRUD admin.

Product decisions should be checked against `specs/001-skill-workspace/spec.md` first. UI layout and interaction decisions should then use `specs/001-skill-workspace/ui/interactive-prototype.html` as the UI source of truth.

Current UI scope is intentionally simplified to two primary entries: Skill Center and File Workspace. Version comparison, rollback, assistant changes, resource operations, and Agent View are contextual Workspace capabilities unless `specs/001-skill-workspace/spec.md` says otherwise. Multi-user administration, Sharing Center, Access Policy, token management, and deployment guidance are not first-level MVP UI. The concise current feature boundary is tracked in `self_docs/current-feature-scope.md`, and the delivery closure is tracked in `self_docs/ui-simplification-delivery-closure.md`.

The core object is a Skill package:

```text
skill-name/
├── SKILL.md
├── agents/
│   └── openai.yaml
├── scripts/
├── references/
└── assets/
```

`SKILL.md` is the source of truth for the Skill name, description, and loaded instructions. UI summaries and API responses may derive from it, but they should not become separate long-lived copies.

The main workflow is:

1. Human edits and assistant changes write to draft files.
2. The user reviews draft vs published Diff.
3. The user runs validation.
4. Publishing creates an immutable version and moves the current published pointer.
5. Agents only read the published Agent View and resources unless a future explicit preview permission is added.

The desktop web workspace is the primary experience: file tree on the left, editor / preview / Diff / Agent View in the center, and validation / version / assistant context on the right. The current editor and Diff surfaces use Monaco Editor / DiffEditor. A full VS Code Web or code-server style workbench can be considered later only as an optional advanced IDE entry, not as a replacement for the draft, Diff, validation, publish, rollback, and agent-read boundary workflow.

## Current Capabilities

- Two primary UI entries: Skill Center and File Workspace.
- Draft-first editing for `SKILL.md`, `agents/openai.yaml`, scripts, references, and asset metadata.
- Platform-generated `SKILL.md` frontmatter and `agents/openai.yaml` metadata use shared YAML serialization, so names and descriptions with colons, hash markers, or newlines do not break generated Skill package drafts.
- Parsed `SKILL.md` frontmatter only projects scalar metadata values; non-object frontmatter or non-scalar `name` / `description` blocks validation and agent readability instead of leaking coerced values into summaries.
- Assistant updates to `SKILL.md` metadata use a shared structured frontmatter helper instead of line-based string replacement, so YAML-sensitive descriptions remain editable without drifting from the `SKILL.md` source of truth.
- Parsed `SKILL.md` frontmatter uses the named shared `SkillMarkdownMeta` type, so metadata parsing and assistant metadata updates no longer fall back to repeated raw record types.
- Skill Center page actions expose both new Skill and package import entry points. JSON package import accepts `SKILL.md`, `agents/openai.yaml`, and resources under `scripts/`, `references/`, or `assets/`, rejects out-of-bound or duplicate normalized paths before draft creation, then opens the draft Diff instead of bypassing the workspace.
- Skill Center filters include an empty state that guides users to adjust draft / agent-readable filters or create/import a Skill package.
- Skill Center table rows only change the selected Skill summary; entering File Workspace remains an explicit action so list scanning does not become an implicit detail-page jump.
- Skill Center selected-skill actions point directly to File Workspace edit, draft Diff, version context, assistant context, and Agent View, so users move from scanning results into the core workflow without reviving standalone detail pages.
- Skill Center selected-skill transitions save the active Workspace draft before loading the target Skill or action, so row selection, workspace edit, Diff, version context, assistant context, and Agent View entries do not discard unsaved editor changes.
- Skill Center selected-skill Agent summary shows the published read-only name, version, description, access, and source when loaded, so users can distinguish agent-visible metadata from draft-only table context.
- Skill-dependent views show a workspace empty state when no Skill is selected, with direct paths back to Skill Center or new/import flow.
- Skill Center selected summaries expose draft status, Agent-visible metadata, and a direct path to File Workspace, so release, rollback, and published agent-boundary checks stay inside the single Workspace workflow.
- Skill Center selected summaries carry the folded Detail capability as a compact Draft / Diff / Validation / Gate / Agent status strip, and the contextual assistant entry opens the Workspace assistant panel instead of a standalone page.
- Draft vs published Diff review, validation, publish confirmation, immutable version snapshots, and rollback target comparison.
- Draft-vs-published Diff is exposed through the shared `DraftDiffResponse` contract, and the Web workspace consumes that API response before writing user-reviewed evidence, so future Monaco or optional IDE integration does not own publish-gate semantics.
- Draft Diff review targets are constrained to files with real draft changes; the API rejects clean explicit files, and the Web workspace submits the actually compared file before recording review evidence.
- Draft Diff target selection uses the shared `NonEmptyArray` guard plus one Workspace resolver, so package import, resource deletion, Skill Center Diff entry, and assistant draft changes do not fall back to a clean or missing file when opening review.
- Workspace Diff review renders a single scoped review note across the two panes, keeping the comparison surface compact while still explaining whether the user is reviewing draft-vs-published or version-to-version changes.
- Version comparison and rollback require a real historical target version, so the current published version and unknown version strings cannot be used as no-op or synthetic rollback targets.
- Historical rollback target detection is centralized in `packages/shared`, so Web disables invalid rollback actions and API rejects current or nonexistent targets with the same domain rule.
- Version target state is intentionally limited to version identifiers in `packages/shared`, and API DTOs preserve the historical version the user just compared as `rollbackTarget`.
- Requested publish versions are normalized from optional `v` prefixes through shared version helpers and must use `major.minor.patch`, so arbitrary labels cannot enter immutable version snapshots.
- The publish confirmation modal uses the same shared version helpers before calling the API, so invalid version labels are blocked locally and successful requests send the normalized version.
- Rollback preserves any pre-existing user draft, but files that were clean before rollback are synced to the target published snapshot so rollback itself does not create synthetic draft changes.
- Default next patch version calculation is centralized in `packages/shared`, so Web publish defaults and API publish fallback use the same version increment rule.
- Skill version status values are centralized as `SKILL_VERSION_STATUSES` and `SkillVersionStatus`, so current, rollback, and deprecated version states stay inside the shared DTO contract.
- `SkillVersion` intentionally excludes publisher, owner, tenant, and role metadata in the single-user MVP; versions expose only version id, status, agent label, release note, and published time until a future identity system is designed.
- Resource draft operations for add, edit, move/rename, and delete are available from the File Workspace file tree, so resources stay in the same draft, Diff, validation, and publish gate as `SKILL.md`.
- Resource files under `scripts/`, `references/`, and `assets/` stay in the File Workspace and use the same Diff, validation, and publish gate flow as `SKILL.md` edits.
- `SKILL.md` resource references are validated against the draft Skill package, so mentions of `scripts/`, `references/`, or `assets/` files block publishing when the resource is missing or deleted.
- Published version snapshots are created after resource deletion cleanup, so newly published snapshots do not keep empty paths for resources that have been removed from the package.
- Agent read endpoints for published Skill discovery, summary, Agent View, and resources.
- Agent discovery, summary, Agent View, and resource responses derive from the published `SKILL.md` and published file package, so draft descriptions or draft-only resources do not leak through agent-readable lists.
- Agent readability uses the shared `hasAgentReadableSkillMarkdown` contract: a published `SKILL.md` must be parseable and include name, description, and body; malformed legacy published content is treated as not agent-readable until repaired and republished.
- Agent summary timestamps also use the current published version time, so saving drafts or assistant suggestions does not leak draft activity through agent-readable summary metadata.
- Agent discovery uses the named shared `AgentSkillDiscovery` DTO, and API route return types explicitly expose shared DTOs for discovery, summary, Agent View, and resources.
- Agent token and Access Policy APIs are outside the minimal single-user backend surface; agent readability remains visible through Workspace Agent View and published read endpoints.
- Workspace Agent View shows the published read-only vs draft boundary snapshot, so the user can compare the current agent-readable surface with user-only draft work before publishing.
- Agent controller boundaries are covered by contract tests: agent routes expose published discovery, summary, Agent View, and resources, but do not expose Skill creation, draft writes, Diff review, validation, publish, resource mutation, version compare, rollback, token generation, or Access Policy saves.
- Published Agent View and resource endpoints share the API service's published agent projection, so `agent-view`, `resources`, and Web DTO projection use the same published resource list.
- Skill Center Agent state uses visual badges and tooltips to show whether agents can read the published surface, are restricted, or are disabled while drafts remain user-only.
- Runtime guards validate write-side request payloads and fields before state changes, so malformed request bodies, booleans, paths, content, messages, versions, notes, tags, or rollback targets return controlled Bad Request responses instead of being treated as empty writes.
- Plain record narrowing is centralized as shared `isRecord`, so YAML parsing, API controller body guards, SkillsService write-side record guards, legacy store normalization, and Web error payload parsing reuse the same object boundary instead of keeping duplicate local type guards.
- API controllers share request-body object and boolean guards, keeping controller parsing consistent while leaving domain validation inside the Skill service.
- Web package-import file parsing binds its file map to the shared `ImportSkillPackageFiles` type, so frontend JSON parsing reuses the shared request contract instead of a duplicate raw record type.
- The JSON demo store is normalized at load time, so older local data missing newer Skill record fields still supports DTO projection and published agent reads without changing Skill draft, publish, Diff, validation, or audit state.
- Legacy store normalization clears stale `draftSource` on files whose draft already matches published content, so old local data cannot make clean files look like assistant or manual drafts.
- Publish and rollback requests share a `UserConfirmationRequest` contract for `confirmed?: boolean`, and controller guards reject non-boolean confirmation values before state changes.
- The Web API client centralizes JSON request serialization behind a typed `json` option and narrows unknown error payloads before surfacing messages, so call sites keep shared request DTOs instead of repeating low-level fetch details.
- Shared domain value constants cover file kinds, draft sources, lifecycle statuses, validation severities, agent access modes, agent version labels, and version statuses, so API legacy-store normalization and contract tests do not re-declare separate literal unions.
- Assistant focus is an embedded Workspace action that uses typed service options, returns release-note style guidance, and exits before any draft write or publish-gate evidence reset.
- Assistant no-op replies preserve existing manual draft ownership plus Diff / validation evidence, so informational assistant responses cannot relabel a user draft or weaken the publish gate.
- Unchanged manual saves are treated as no-ops, so saving an assistant-created draft without content changes does not relabel the draft source or invalidate existing Diff / validation evidence.
- Draft source is cleared when file content is saved back to the published content, so clean files do not keep stale manual or assistant ownership markers in API DTOs or local Web state.
- The workspace routes assistant interactions into Diff review only when draft file content actually changes; informational replies and release-note suggestions keep existing Diff and validation evidence intact.
- Draft-only Skills are not agent-readable; summaries report them as agent disabled until a published `SKILL.md` exists.
- Workspace Agent View compares the draft preview against the published read-only baseline, so users can see what is still user-only and what agents can actually consume.
- Workspace workflow bar surfaces draft, Diff, validation, publish gate, and Agent visibility states as always-visible editor context.
- Workspace top actions include a direct draft-vs-published Diff review button before validation and publish, so the publish gate order remains visible in the IDE header.
- Workspace top actions include a direct Agent View entry, so users can inspect the published read-only agent surface from the core workbench before publishing.
- Workspace file tree shows folder-level package counts, draft counts, and draft-source badges for `agents/`, `scripts/`, `references/`, and `assets/`, so package scope, pending resource edits, and manual / assistant / imported ownership stay visible while editing.
- Workspace file-tree draft badges and folder draft counts derive from `SkillDto.changedFiles`, so the UI reuses the typed DTO boundary instead of re-computing draft-vs-published state independently.
- Workspace selected-file context surfaces the current path, package file kind, draft state, draft source, and whether that file can be visible to agents after publish.
- Workspace validation inspector shows an explicit validation summary for passed, failed, or not-run states before listing issues and publish gates, so validation status is visible inside the right pane as well as the workflow bar.
- Workspace validation context shows the next required step and Agent visibility boundary, so users can see whether they need draft edits, Diff review, validation, blocking fixes, or publish confirmation.
- Workspace version context shows the published pointer, draft baseline, rollback target, agent version label, and in-place version comparison / rollback actions.
- Workspace assistant context lists assistant draft impact paths and exposes a direct Diff review action without leaving the three-column IDE workflow.
- Workspace assistant chat shows draft-only assistant context beside the input, keeping conversational edits tied to Diff review and publish gates.
- Workspace entry points reset historical version comparison state before returning to draft editing, Agent View, or publish confirmation, so stale version diffs cannot bleed into draft-scoped gates.
- Workspace and Skill Center status styling uses a constrained `UiTone` union, so lifecycle, agent access, resource, gate, and step states cannot accidentally pass arbitrary CSS state values through component props.
- Lifecycle and Agent access labels are backed by typed `Record` maps keyed by shared union types, so new domain states fail typecheck until the UI labels and tones are updated.
- Workspace workflow bar and publish gate checklist share a `ToneStatusItem` shape, so visible status rows keep the same label, value, and tone contract instead of re-declaring inline item types.
- Standalone sharing capability previews, token management, and Access Policy controls are intentionally outside the MVP; agent readability remains visible through typed Agent access labels and Workspace Agent View.
- Draft source badges, resource draft-state labels and tones, and Diff source labels are centralized as typed `Record` maps keyed by shared `DraftSource`, `ResourceDraftState`, and `DiffSource` unions, so package-state copy does not drift across workspace widgets.
- Workspace draft Diff source labels, file-tree source badges, and selected-file context source labels derive from `SkillFileState.draftSource`, so manual / assistant / imported ownership follows the API DTO instead of hard-coded `SKILL.md` demo line heuristics or duplicate UI fallback logic.
- Shared DTO, `SkillFileMap`, path-boundary rules, validation, `DraftSource`, `DiffSource`, `ResourceDraftState`, `AgentViewSource`, agent-facing resource label constants, and domain contracts in `packages/shared`.
- `SkillFileMap` intentionally remains string-keyed at the file-map boundary, so legacy or invalid package paths survive loading and can be reported by validation before narrowed helpers decide editable, resource, or agent-visible paths.
- Resource path and kind contracts are narrowed with `EditableSkillPackagePath`, `ResourcePackagePath`, and `ResourceFileKind`, so API-normalized editable paths keep Skill package semantics and Agent View resources cannot be typed as `skill` / `yaml`.
- Agent resource access and default execution values are centralized in `packages/shared`, so Agent View output and File Workspace displays use the same `script` / `reference` / `asset` rules.
- Agent resource display lines are centralized in the Web app around the shared `AgentResourceView` DTO, so Workspace Agent View renders path, access, and default execution consistently.
- Workspace Agent View shows an explicit empty Available Resources state when the draft or published Agent View has no resources, and long resource lines keep their full value available through the resource tag title while wrapping inside the panel.
- Web consumes the API-projected `SkillDto.agentViewDraft` and `SkillDto.agentViewPublished` surfaces instead of rebuilding Agent View locally, and Workspace Agent View props require both DTOs, so draft preview and published read-only boundaries stay under the API/service contract. Workspace toolbar and stage-tab Agent View entry points save the active draft first, then open the API-derived draft Agent View, so the preview does not lag behind the editor buffer.
- `SkillDto.fileOrder` and `SkillDto.changedFiles` use `EditableSkillPackagePath[]`, so Web file selection and draft-save flows cannot treat arbitrary strings as editable package files.
- Write-side request DTOs also use package path types: `SaveDraftFileRequest.path`, `MarkDiffReviewedRequest.filePath`, and `CompareVersionsRequest.filePath` are `EditableSkillPackagePath`, while add / move / delete resource requests use `ResourcePackagePath`.
- Version comparison responses preserve the same editable path boundary through `VersionDiffResponse.filePath`, so clients do not widen compared package paths back to arbitrary strings.
- Backend `VersionSnapshot` is keyed by `EditableSkillPackagePath`, so historical Diff and rollback snapshots cannot introduce paths outside the editable Skill package.
- Workspace file context, preview, issue-count, and Diff-source helpers also use `EditableSkillPackagePath`, while resource screens narrow empty selections before preview or edit calls so UI empty state does not become a package path.
- API service DTO projection clones Skill file maps, assistant messages, and audit log entries before returning them, so callers cannot mutate the in-memory demo store through returned DTO references.
- API audit severity uses the shared `ValidationSeverity` type, so audit records and validation issues stay on the same good / warn / bad domain vocabulary.
- Publish gate evidence is invalidated when draft files, resources, or the published baseline change, so stale Diff review or validation results cannot be reused.
- Agent access is computed as an effective boundary from published `SKILL.md` existence, lifecycle restriction, and the stored Skill read state; user summaries, Skill Center filters, version labels, and agent read guards use that same effective state.
- Contract smoke tests cover that Agent controller reads stay on the published `SKILL.md` and published resources even after a new draft file or draft-only resource is created.
- Contract smoke tests cover that `agents/openai.yaml` metadata cannot replace the `SKILL.md` summary source for user or agent published summaries.
- Contract smoke tests also cover that rollback changes only the published pointer/content and keeps the user's current draft intact for later review.

Only `SKILL.md`, `agents/openai.yaml`, and resources under `scripts/`, `references/`, or `assets/` are editable Skill package files. Resource lists and Agent View resource output are also limited to those resource directories, so legacy or invalid paths do not become agent-visible resources.

## Local Development

```bash
npm install
npm run dev
```

The default local URLs are:

- Web: http://localhost:5173
- API: http://localhost:3101/api

After `npm run dev` is running, check both local services from another terminal:

```bash
npm run smoke:local
```

Override the checked URLs when needed:

```bash
WEB_URL=http://127.0.0.1:5174/ API_HEALTH_URL=http://127.0.0.1:3102/api/health npm run smoke:local
```

## Build

```bash
npm run build
```

## Verification

```bash
npm run verify
```

Individual checks are also available:

```bash
npm run lint
npm run typecheck
npm run build
npm run test:structure
npm run test:contracts
npm run test:hooks
npm run smoke:local
npm test
npm run docker:config
```

Package-scoped lint aliases are available for narrower checks:

```bash
npm run lint -w @skill-hub/shared
npm run lint -w @skill-hub/api
npm run lint -w @skill-hub/web
```

`npm run verify` is the main local delivery check: it runs type-oriented lint, the full build, structure smoke, contract smoke, Codex stop hook tests, and compose graph validation. `npm run lint` and the package-scoped lint scripts currently alias TypeScript typecheck. `npm run test:structure` verifies the required project paths, Skill Hub package names, Docker data file naming, Codex hook wiring, product-boundary phrases from the system spec, UI prototype source-of-truth and obsolete standalone-surface checks, and shared type boundaries such as `SkillMarkdownMeta`, `SkillFileMap`, `VersionSnapshotMap`, `AgentViewSource`, shared `isRecord`, shared `NonEmptyArray`, shared Agent access predicates, agent-facing resource label constants, and the Workspace changed-file DTO usage. `npm test` runs structure, contract smoke, and Codex stop hook tests.

`npm run smoke:local` is intentionally separate from `verify` because it expects `npm run dev` to already be serving the local Web and API ports. In sandboxed environments, starting local servers or checking localhost may require explicit permission to bind and connect to those ports.

Direct `build` and `typecheck` commands in `apps/api` or `apps/web` rebuild `packages/shared` first, so workspace-level checks use the latest shared Skill contracts instead of stale compiled output.

Contract smoke tests cover agent read isolation, user-vs-agent draft/published separation, assistant-created draft resource isolation, publish gate behavior, rollback pointer switching, clean rollback draft sync, explicit boolean request guards, resource draft lifecycle, and path-boundary validation.
They also cover assistant focus semantics, so a focus request cannot turn a draft-changing intent into a draft write or reset Diff / validation evidence.
They also cover the Agent controller boundary, so agent-facing routes remain read-oriented and do not expose draft, publish, rollback, token, or policy mutation methods.
They assert that unpublished, disabled, and restricted Skills reject all agent read endpoints that fetch a specific Skill: summary, Agent View, and resources.
They also assert that user-side `agentViewPublished` remains tied to the published package when assistant-created draft resources exist, while `agentViewDraft` can reflect user-only draft preview changes.
They also assert that draft Diff requests can only target files with real draft changes, so a clean file cannot be used as publish-gate review evidence for unrelated changes.
They also cover service DTO projection isolation, so mutating a returned `SkillDto` cannot change internal service state.
They also cover missing `SKILL.md` resource references, so a Skill cannot publish instructions that point agents to unavailable package resources.
They also cover generated YAML escaping for `SKILL.md` frontmatter and `agents/openai.yaml` metadata, so platform-created drafts keep `SKILL.md` parseable even when user input contains YAML-sensitive characters.
They also cover assistant updates to YAML-sensitive `SKILL.md` frontmatter, so a description with colons or newlines can still be changed through the assistant while preserving the body.
They also cover that after rollback, the former current version remains available through public version comparison, so rollback cannot rewrite historical snapshots while switching the published pointer.
Structure smoke tests also cover workspace draft-scope resets, local draft source cleanup, and version target state shape, so frontend entry points and shared rollback target contracts stay aligned with the product boundary.

`npm run docker:config` validates the local compose graph, including container healthcheck wiring. Building and running containers uses `docker compose up --build`, which may need network access for image and dependency downloads.

## Docker

```bash
docker compose up --build
```

Docker runs the API and web UI. The API stores demo data in a mounted volume at `/data/skill-hub.json`.

The Dockerfiles copy all workspace package manifests before install and use targeted `npm ci` commands, so clean image builds stay aligned with the root `apps/*` and `packages/*` workspace graph.

Compose defines healthchecks for the API `/api/health` endpoint and the Web root path. The Web container waits for the API container to become healthy.

Default Docker ports are Web `5173` and API `3000`. If either port is occupied, override them without changing the compose file:

```bash
API_PORT=3102 WEB_PORT=5174 docker compose up --build
```

Check runtime health with:

```bash
docker compose ps
```

For a container-level smoke check, point the local smoke script at the published host ports:

```bash
WEB_URL=http://127.0.0.1:5174/ API_HEALTH_URL=http://127.0.0.1:3102/api/health npm run smoke:local
```

`npm run verify` validates the compose graph with `docker compose config`; it does not start long-running containers. Use the Docker runbook for the full build, health, smoke, and cleanup sequence.

## Known Limits

- Persistence is a JSON demo store, not a production database.
- Auth, real access tokens, and organization-level permissions are not implemented.
- Monaco Editor / DiffEditor is implemented for text editing and Diff review, but the production build still emits a non-blocking Monaco chunk-size warning.
- Docker image builds currently surface npm audit vulnerability warnings from `npm ci`; dependency upgrade and vulnerability triage are still pending.
- Full VS Code Web / code-server integration is not part of the primary workflow; if added later, it should remain an optional advanced IDE entry that still routes publishing through platform draft, Diff, validation, and confirmation gates.
- JSON Skill package import is implemented as a draft-first flow; archive upload and real binary asset upload remain future work.
- The assistant is deterministic example logic, not a full LLM-backed editing agent.
- Script resources are managed and displayed, but never executed by default.

## Project Notes

- Delivery and architecture summary: `self_docs/implementation-summary.md`
- Docker deployment runbook: `self_docs/docker-runbook.md`
- Follow-up delivery checklist: `self_docs/next-steps.md`

## Glossary / 术语表

- Agent View: The published or draft view an agent consumes, split into trigger metadata, loaded instructions, and available resources.
- Agent View DTO Boundary: `SkillDto.agentViewDraft` and `SkillDto.agentViewPublished`, the required user-side DTO surfaces that separate user-only draft preview from the published read-only view agents can consume.
- AgentViewSource: The shared domain type for whether an Agent View is built from the draft workspace or the published surface.
- Agent Access Mode: The read state exposed to users and agents after platform rules are applied.
- Agent Access Mapping: The shared exhaustive map that converts effective agent access into version labels without scattering `readable` / `restricted` / `disabled` conditionals.
- Agent Read Capability: A shared read-only capability exposed to agents, such as discover, read-summary, read-agent-view, or read-resources.
- AgentSkillDiscovery: The shared read-only DTO returned by agent discovery, containing only published Skill identity, description, version, tags, lifecycle status, and `readable: true`.
- Agent Controller Boundary: The route-level boundary that keeps agent endpoints on discovery, published reads, and resource reads without exposing Skill creation or user workflow mutations.
- Agent View Boundary Snapshot: The Workspace Agent View section that compares the published read-only agent surface with the user-only draft preview.
- Skill Center Selection Boundary: Table-row clicks select the Skill and update the right-side summary; entering File Workspace requires an explicit workspace action.
- Skill Center Active Draft Save Boundary: Skill Center selected-skill transitions save the current Workspace draft before loading a target Skill or target action.
- Skill Center Workspace Entry: The Skill Center selected summary action that opens File Workspace for edit, Diff, version context, assistant, and Agent View review.
- Workspace Agent View Entry: The Workspace header and stage-tab action that saves the active draft, clears draft compare state, and opens Agent View for published read-only boundary review.
- Agent-visible Skill Center Summary: The selected Skill summary in Skill Center that shows the currently loaded published Agent metadata, including description and source, so list scanning does not blur draft-only and agent-readable context.
- Agent Published Summary Timestamp: The agent-readable summary timestamp derived from the current published version, not from draft-side `SkillRecord.updatedAt`, so draft and assistant activity timing remains user-only.
- API Client Helper: The Web fetch wrapper that accepts typed `json` request bodies, serializes them once, and safely narrows unknown error responses before displaying messages.
- MaybePromise Callback: A small Web UI callback type for handlers that may finish synchronously or return a Promise, used where the caller intentionally triggers local async work without treating it as a route transition.
- Shared Record Guard: The shared `isRecord` runtime helper used before treating unknown input as a plain object in YAML parsing, API request parsing, local store normalization, and Web API error handling.
- Import JSON Request Guard: The Web package-import boundary that parses JSON as `unknown`, narrows it with `isRecord`, validates request fields, and only then creates an `ImportSkillPackageRequest`.
- ImportSkillPackageFiles: The shared file-map type used by `ImportSkillPackageRequest.files` and Web package-import parsing so imported package file maps keep one request contract.
- Assistant Draft Impact: The set of draft package files changed by assistant actions and shown in the Workspace assistant context for review.
- Assistant No-op Reply: An assistant response that does not change draft file content; it keeps existing draft source, Diff review state, and validation evidence intact.
- Structured Skill Metadata Update: The shared helper that rewrites parseable `SKILL.md` YAML frontmatter while preserving the Markdown body, used when assistant draft changes update name or description metadata.
- SkillMarkdownMeta: The shared metadata map for parsed `SKILL.md` frontmatter, used by `ParsedSkillMarkdown` and structured metadata updates.
- Clean Draft Source Reset: The rule that removes draft ownership metadata when draft content equals published content, keeping clean files from showing stale manual or assistant source labels.
- Clean Rollback Sync: The rollback rule that keeps existing user drafts intact while syncing previously clean files to the target published snapshot, avoiding synthetic draft changes after pointer rollback.
- DraftSource: The shared domain type for draft ownership, currently manual, assistant, or imported.
- DiffSource: The shared domain type for Diff line ownership, reusing `DraftSource` plus snapshot and empty states.
- DraftDiffResponse: The shared DTO for draft-vs-published Diff responses, carrying the current Skill DTO, Diff lines, baseline published version, draft target, and compared file path.
- Draft Diff Review Target: The changed file selected for draft-vs-published review; clean files are rejected by the API and skipped by the Web review flow before publish-gate evidence is recorded.
- NonEmptyArray: The shared type guard boundary used before taking the first changed file, so Diff review target selection only proceeds when a real draft-change list exists.
- Draft Diff Source Projection: Workspace draft Diff labels, file-tree badges, and selected-file context source labels are projected from `SkillFileState.draftSource`, with `manual` as the local fallback and `snapshot` reserved for historical version comparisons.
- Effective Agent Access: The final agent read boundary derived from published `SKILL.md` existence, lifecycle restriction, and stored Skill read state.
- Exhaustive Status Map: Frontend `Record` maps keyed by shared lifecycle, Agent access, draft source, resource draft state, and Diff source unions, used to force label and tone updates when domain states change.
- File Context Bar: The workspace strip that shows the selected package path, file kind, draft state, draft source, and post-publish agent visibility.
- Folder Draft Count: The workspace file-tree count showing how many files inside a package folder currently have draft changes.
- Draft: Editable Skill package content that is not visible to agents until published.
- Published Version: Immutable Skill package snapshot referenced by the current published pointer.
- Minimal SkillVersion: The single-user version DTO that carries version id, status, agent label, release note, and published time, without publisher or ownership metadata.
- Snapshot Pruning: The publish-time cleanup that excludes deleted empty resource paths from new immutable version snapshots.
- Publish Gate: Required checks before publishing, including draft changes, Diff review, validation, and user confirmation.
- Publish Gate Evidence: The reusable Diff review and validation state required by the publish gate; it is reset when the draft or published baseline changes.
- Referenced Resource Gate: Validation that keeps resource paths mentioned by `SKILL.md` aligned with actual draft package files before publish.
- Resource: A file under `scripts/`, `references/`, or `assets/` managed as part of the Skill package.
- Resource Gate Actions: File Workspace actions that route resource edits through Diff review, validation, and the same publish gate as other package files.
- ResourceDraftState: The shared resource lifecycle state derived from `RESOURCE_DRAFT_STATES`, currently clean, draft, new, or deleted.
- EditableSkillPackagePath: The shared path type for editable Skill package files: `SKILL.md`, `agents/openai.yaml`, or a `ResourcePackagePath`.
- Editable DTO File List: `SkillDto.fileOrder` and `SkillDto.changedFiles`, both narrowed to `EditableSkillPackagePath[]` so UI file selection stays inside the Skill package boundary.
- Editable Request Path: Request DTO path fields narrowed to `EditableSkillPackagePath` or `ResourcePackagePath`, so frontend calls and API service guards share the same Skill package boundary.
- Editable Response Path: Response DTO path fields such as `VersionDiffResponse.filePath` that stay narrowed to `EditableSkillPackagePath`, so version comparison results keep the same package boundary as the request.
- VersionSnapshot Path Boundary: The API internal historical snapshot map is keyed by `EditableSkillPackagePath`, keeping version Diff and rollback paths inside the editable Skill package.
- Workspace Helper Path Boundary: Workspace helper props and functions that render file context, previews, issue counts, and Diff source use `EditableSkillPackagePath`; resource screens narrow empty selections before calling them.
- Workspace Changed File Set: The Workspace file-tree helper derived from `SkillDto.changedFiles`, used to render draft badges and folder draft counts without duplicating draft-vs-published comparison logic.
- ResourceFileKind: The shared resource-only file kind, currently script, reference, or asset; Agent View resources use this narrower type instead of the full package `FileKind`.
- AgentResourceAccess: The shared resource access label for agent-facing resources; scripts are restricted, references are read on demand, and assets expose metadata preview.
- AgentResourceDefaultExecution: The shared default execution label for agent-facing resources; scripts default to `no`, while references and assets use `-`.
- Published Agent Projection: The API service helper that builds the published Agent View used by both agent-view and resources endpoints.
- Agent Resource Display Line: The Web helper that renders an `AgentResourceView` path, access label, and default execution consistently across Agent View surfaces.
- Agent View Empty Resource State: The Workspace Agent View empty row shown when draft or published Available Resources is empty, keeping no-resource Skills explicit instead of hiding the section.
- ResourcePackagePath: The shared path type for files under `scripts/`, `references/`, or `assets/`; resource lists and Agent View resource output are narrowed to this package boundary.
- Runtime Input Guard: Controller and service validation that treats external request payloads and fields as unknown until they are checked and normalized.
- Domain Value Constant: A shared runtime array backing a TypeScript union, used when API guards need to validate legacy or external values without duplicating domain literals.
- ValidationSeverity: Shared good / warn / bad severity type used by validation issues and API audit records.
- Legacy Store Normalization: The API load boundary that fills missing local JSON demo store fields such as assistant messages, audit logs, version compare state, and published snapshots while preserving draft and published Skill package content; it also clears stale draft source labels when files are clean.
- Request Body Guard: The controller-level helper that rejects non-object request bodies before route handlers pass typed request DTOs to the service layer.
- Boolean Body Guard: The controller-level helper that rejects non-boolean request fields such as publish confirmation, rollback confirmation, or assistant focus mode.
- User Confirmation Helper: The shared API helper path that parses confirmation fields in controllers and rejects unconfirmed write-side actions in the Skill service without each route reimplementing the same check.
- Service DTO Projection: The API service boundary that returns cloned Skill file maps, summary tags, assistant messages, and audit log entries instead of internal mutable store references.
- Historical Version Target: A shared version compare / rollback rule implemented in `packages/shared` through `hasHistoricalVersionTarget`, `isHistoricalVersionTarget`, `isExistingVersionTarget`, and `isCurrentPublishedVersionTarget`; current-version and nonexistent rollback targets are rejected.
- Next Available Patch Version: The shared helper that derives the default next patch version for Web publish defaults and API publish fallback behavior while skipping existing historical versions after rollback.
- Rollback Pointer Switch: A rollback operation that updates the published pointer/content to a compared historical version without overwriting the user's current draft.
- Former Current Snapshot Compare: A regression check that, after rollback, the version that used to be current remains available through public version comparison instead of being rewritten.
- Version Target State: The minimal shared state used for version compare and rollback gating; it carries the current published version, selected rollback target, and version identifiers only.
- Validation Summary: The Workspace right-pane status block that exposes whether validation has passed, failed, or not run before showing detailed issues and publish gates.
- Agent View Boundary: The MVP UI boundary that keeps agent readability visible without adding a standalone Sharing Center, token-management page, or Access Policy controls.
- User Confirmation Request: The shared request contract for actions that require explicit user confirmation, currently publish and rollback.
- Skill Required Empty State: The UI state shown when a Skill-dependent view is opened without a selected Skill package.
- SkillFileMap: The shared string-keyed domain type for the Skill package file map used by DTOs, API state, validation, Diff, and Agent View helpers; legacy or invalid paths stay visible to validation instead of being dropped during loading.
- Skill Package: A file package centered on `SKILL.md`, with optional agent metadata, scripts, references, and assets.
- SkillVersionStatus: The shared version status contract backed by `SKILL_VERSION_STATUSES`, currently current, rollback, or deprecated.
- UI Source of Truth: The interactive prototype that anchors page shape, interaction priority, and workspace layout after the product spec defines the boundary.
- ToneStatusItem: The frontend status item shape for label, value, and `UiTone`, shared by the workspace workflow bar and publish gate checklist.
- UiTone: The frontend union for reusable visual state classes, currently `ok`, `warn`, `bad`, and `info`.
- Type-only Shared Import: A TypeScript import style that marks pure shared domain types with `type`, keeping runtime helpers and type-only contracts clear at the source boundary.
- Docker Workspace Manifest: The set of package manifests copied before Docker install so npm can resolve the monorepo workspace graph in a clean image build.
- Package-scoped Lint: Workspace `lint` scripts for `@skill-hub/shared`, `@skill-hub/api`, and `@skill-hub/web`; they currently run the matching TypeScript typecheck and keep targeted verification explicit.
- Workspace Guidance: The right-pane validation hint that turns draft, Diff, validation, publish gate, and Agent visibility states into the next required user action.
- Workspace Draft Scope Reset: The shared UI reset that clears historical version comparison state when opening draft editing, Agent View, publish confirmation, or another Skill package.
- Workspace Workflow Bar: The top editor status strip that keeps current view, draft changes, Diff review, validation, publish gate, and Agent visibility visible while editing.

## References / 参考文献

- `AGENTS.md`
- `specs/001-skill-workspace/spec.md`
- `specs/001-skill-workspace/ui/interactive-prototype.html`
- `self_docs/implementation-summary.md`
- `self_docs/docker-runbook.md`
- `self_docs/next-steps.md`
- `apps/api/src/controllers/skills.controller.ts`
- `apps/api/src/controllers/request-body.ts`
- `apps/api/src/skills.service.ts`
- `apps/web/src/App.tsx`
- `apps/web/src/MonacoWorkbench.tsx`
- `packages/shared/src/index.ts`
- `scripts/contract-smoke.cjs`
- `scripts/structure-smoke.cjs`
