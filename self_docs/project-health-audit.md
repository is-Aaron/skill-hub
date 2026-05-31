# Skill Hub Project Health Audit

## 检查日期

2026-05-27

## 检查目标

本次检查围绕 `specs/001-skill-workspace/spec.md` 的最终系统描述展开，重点确认项目是否仍保持 Skill 文件包工作区边界，以及工程、API、前端、持久化和部署验证是否存在会影响后续迭代的问题。

```mermaid
flowchart LR
  Spec[系统最终描述] --> Shared[packages/shared 契约]
  Shared --> API[NestJS API]
  Shared --> Web[React Workspace]
  API --> Repo[SkillsRepository]
  Repo --> Store[(JSON demo store)]
  API --> Agent[Agent read endpoints]
  Web --> User[Skill Center / Workspace]
  Store --> Publish[Draft / Diff / Validate / Publish]
```

## 已验证结果

- `npm run verify` 已通过，覆盖 typecheck、build、structure smoke、contract smoke、Codex hook smoke 和 `docker compose config`。
- 当前实现仍保持两个主入口：Skill 中心和文件工作区，没有恢复独立版本管理、共享中心、Access Policy 或 token 管理页面。
- API 的 agent 接入口仍是只读发现、摘要、Agent View 和资源读取，没有暴露草稿写入、发布、回滚或资源变更方法。
- shared 契约集中管理路径边界、版本判断、Agent View、资源状态、发布门禁和 `SKILL.md` frontmatter 解析，整体方向正确。
- Docker 快速部署配置可被 compose 正常解析，API 和 Web healthcheck 都有定义。

## 本次已修复

- API JSON demo store 持久化改为临时文件写入后原子 rename，降低进程中断导致数据文件半写入的风险。
- API 在读取损坏 JSON store 时会先备份为 `.corrupt-*` 文件，再回退 seed 数据，避免静默覆盖本地数据而没有恢复线索。
- API 新增 `SkillsRepository`，将 JSON 文件路径、读取、归一化入口、原子保存和损坏备份隔离在 repository 边界内，`SkillsService` 只保留领域流程和 store 迁移归一化逻辑。
- contract smoke 增加损坏 JSON store 备份校验，防止后续重构把该保护移除。
- 前端在进入新建 Skill、导入文件包或 sidebar 页面切换前，会先保存当前选中文件草稿，降低未保存编辑被新工作流覆盖的风险。
- 前端本地草稿内容未变化时不再重置 Diff / validation 证据，避免重复触发无意义的本地门禁失效。
- 前端拆出 `SkillCenterPage`、`domain-ui` 和通用 `ui` primitives，`App.tsx` 从约 2800 行降到约 2400 行，Skill 中心的表格、筛选、状态摘要和入口动作有了独立组件边界。
- Monaco 从完整 editor API 入口切换到 `edcore.main`，仅保留基础语言 tokenizer，并在 Vite 中拆出 `monaco-languages`、`monaco-editor`、`monaco-core` chunk，移除了构建产物中的 TypeScript、CSS、HTML、JSON language worker 输出。
- Vite dev server 对 `monaco-editor` 关闭依赖预优化，修复首次进入 Workspace 时懒加载 Monaco 子路径可能出现 `504 Outdated Optimize Dep` 并导致页面回到 Skill 中心的问题。
- structure smoke 增加 repository 边界、前端拆分文件、Monaco worker 回退和 Vite chunk 切分断言，避免后续重构把本次优化回退。

## 主要剩余问题

1. 持久层仍是本地 JSON store。

   当前已经有 repository 边界、原子写和损坏备份，但底层仍是单机本地 JSON 文件，不适合作为长期生产存储。后续应在 `SkillsRepository` 后面替换为 SQLite/Postgres 等真实存储，并补显式迁移、并发写保护和数据恢复测试。

2. Web `App.tsx`、Workspace 组件和 `styles.css` 仍偏大。

   Skill 中心已经拆出，但 `App.tsx` 仍约 2400 行，`styles.css` 约 2100 行。下一步应优先拆 Workspace、Agent View、Version Inspector、Assistant Inspector 和资源工具组件，并把 CSS 按页面或组件边界分层。

3. Monaco 核心 editor chunk 仍偏大。

   大型语言 worker 已移除，但 `monaco-editor` / `monaco-core` chunk 仍属于首次进入编辑器时的主要成本。后续应继续观测首屏、首次打开 Workspace 编辑器和首次打开 Diff 的耗时，再决定是否进一步替换编辑器模式或拆分加载点。

4. 后端业务服务职责过重。

   `SkillsService` 已移除 JSON 文件 IO，但仍承担迁移归一化、领域流程、DTO 投影和 agent 读取投影。下一阶段应拆出 projection helper、validation helper 或 workflow command 层，但不要改变现有 shared 契约边界。

5. 真实浏览器自动化回归仍不完整。

   本次已用 Playwright 抽查 Skill 中心、Workspace 编辑器和 Monaco Diff，截图保存在 `output/playwright/skill-hub-workspace-diff.png`。但这仍是手工驱动抽查，后续应沉淀为可重复的 Playwright 脚本，覆盖创建 Skill、编辑草稿、发布确认、Agent View 和资源操作。

## 建议优先级

1. 沿着现有 `SkillsRepository` 接口补迁移测试、并发写策略和真实数据库适配计划，保持当前 API DTO 不变。
2. 继续拆 Workspace 大组件，把页面状态流、Agent View、版本上下文、助手上下文和资源操作分离。
3. 拆分 `styles.css`，至少按 App shell、Skill Center、Workspace、Modal、Monaco/Agent View 分层。
4. 补浏览器级关键路径测试：创建 Skill、编辑草稿、审查 Diff、运行校验、发布、打开 Agent View。
5. 继续观测 Monaco 懒加载成本，重点看首屏和首次进入编辑器的耗时。

## 术语表

- Agent View: Agent 实际读取的已发布只读视图。
- Draft: 用户或助手修改后的待发布文件包内容。
- Publish Gate: 发布前必须满足的 Diff 审查、校验和用户确认门禁。
- JSON demo store: 当前 API 使用的本地 JSON 文件存储，适合演示和本地验证，不适合长期生产。
- Repository: 后续建议引入的数据访问抽象，用于隔离领域流程和具体存储。
- Monaco worker: Monaco Editor 的语言服务后台脚本，功能完整但可能显著增加构建产物和首次加载成本。

## 参考文献

- `specs/001-skill-workspace/spec.md`
- `specs/001-skill-workspace/ui/interactive-prototype.html`
- `README.md`
- `apps/api/src/skills.repository.ts`
- `apps/api/src/skills.service.ts`
- `apps/web/src/App.tsx`
- `apps/web/src/SkillCenterPage.tsx`
- `apps/web/src/MonacoWorkbench.tsx`
- `apps/web/vite.config.ts`
- `packages/shared/src/index.ts`
- `scripts/contract-smoke.cjs`
- `scripts/structure-smoke.cjs`
- `docker-compose.yml`
