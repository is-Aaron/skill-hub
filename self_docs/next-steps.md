# Skill Hub Next Steps

## 目标

本文档用于承接当前实现后的后续开发。范围仍以 `specs/001-skill-workspace/spec.md` 为准：平台是 Skill 文件包工作区，核心事实来源是 `SKILL.md`，发布必须经过草稿、Diff、校验和用户确认，agent 默认只读。

## 当前交付基线

- 工程骨架已覆盖 `.codex`、`apps/web`、`apps/api`、`packages/shared`、`specs`、`self_docs` 和 Docker 快速部署入口。
- 前端当前收敛为两个主入口：Skill 中心和文件工作区。
- Skill 中心页头已显式保留新建 Skill 与导入文件包入口；JSON 文件包导入会进入草稿初始化和发布门禁，后续扩展上传压缩包或二进制资产时也不能创建绕过 Workspace 的表单流。
- Skill 中心选中 Skill 后可直达文件工作区，列表扫描、草稿修改、版本复核和 agent 只读检查都回到同一个 Workspace。
- Skill 中心选中摘要已经承载折叠后的 Detail 能力，展示 Draft / Diff / Validation / Gate / Agent 状态条，并提供直达 Workspace 助手上下文的入口，不恢复独立助手页面。
- Skill 中心选中 Skill 的 Agent 可见摘要会展示 published read-only 的 name、version、description、access 和 source，避免列表草稿上下文与 agent 已读 surface 混淆。
- Skill 中心的选中摘要承载详情能力；助手修改、资源管理、版本上下文和 Agent View 都合并到文件工作区。
- 资源文件位于 `scripts/`、`references/`、`assets/`，后续资源上传、资产预览或脚本策略扩展时，应保持资源草稿走同一套发布门禁。
- Workspace 顶部动作区也已直达 draft-vs-published Diff，且该入口位于校验和发布动作之前；后续扩展顶部工具栏时应保持 Diff 审查是发布门禁里的显式动作。
- 后端已提供草稿、校验、Diff 审查、发布确认、版本回滚、资源管理、助手草稿修改和 agent 只读接口。
- token、Access Policy 或多用户权限能力都不属于当前最小必须功能；后续增强前必须先更新 spec，并保持 agent 不能写草稿、发布、回滚或执行脚本。
- AgentController 边界已通过契约测试和结构烟测固定为只读接入面，不暴露草稿写入、Diff 审查、校验、发布、资源修改、版本比较、回滚、token 或权限策略保存方法。
- Workspace Agent View 已展示 published read-only vs draft boundary，后续扩展 agent 接入时应继续让可见面、草稿面和发布门禁保持同屏可审查。
- Workspace 顶栏已提供直达 Agent View 的入口，中栏 stage tab 也能进入 Agent View；进入 Agent View 前会先保存当前草稿，再打开 API 返回的 draft / published DTO。后续调整工作台顶栏或中栏标签时，应保持用户能从三栏 Workspace 直接复核 published read-only agent surface，且不要在前端本地重建 Agent View。
- 契约测试已覆盖未发布、disabled 和 restricted Skill 的 agent summary、Agent View 与 resources 三个具体 Skill 读取入口都会被拒绝。
- published Agent View 与 published resources 当前复用同一个 API service 投影；后续扩展 agent resource 字段、过滤规则或默认执行策略时，应先更新该投影和 shared DTO，再同步 Agent View 与 resources 端点契约测试。
- Workspace Agent View 已直接消费必填的 `SkillDto.agentViewDraft` / `SkillDto.agentViewPublished`，并对照展示草稿预览与已发布只读基线；后续接入 Monaco 或可选完整 IDE 时，不应在前端绕过 API 投影自行重建 agent 可读面。
- Agent resource 展示行已在 Web 中围绕 `AgentResourceView` 集中格式化；后续在 Workspace、Agent Access 或其他只读预览中新增资源展示时，应复用同一个 path / access / defaultExecution 展示 helper。
- Workspace 已在右侧助手上下文展示助手草稿影响文件，并提供直接查看 Diff 的审查入口。后端契约测试覆盖助手生成资源草稿不会泄漏到 agent published 读取面。
- 前端通用视觉状态已收敛为 `UiTone`，Workspace、Skill 中心、资源状态、门禁和步骤组件复用有限状态值；生命周期、Agent 访问、草稿来源、资源草稿状态和 Diff 来源的展示映射也使用以共享联合类型为键的 `Record`，降低后续 UI 扩展时的 class 和文案漂移风险。
- Workspace workflow bar 和发布门禁 checklist 已共用 `ToneStatusItem`，后续新增状态行时应继续复用 label / value / `UiTone` 的同一形状，而不是重新声明 inline item 类型。
- Standalone sharing capability 预览、token 管理和 Access Policy 控件已退出 MVP；后续扩展 agent capability 或策略摘要时，应先更新 spec，并保持 Agent View 不泄露草稿。
- Workspace 草稿入口会清理历史版本比较上下文，避免版本快照 Diff 影响草稿编辑、Agent View 或发布确认。
- Draft-vs-published Diff 已收敛为后端 `DraftDiffResponse` 合约；前端通过 `fetchDraftDiff` / `reviewDraftDiff` 获取 Diff 并写入用户已审查证据。后续接入 Monaco DiffEditor 或可选完整 IDE 时，应继续从平台 API 读取 Diff 和发布门禁状态，不要让编辑器组件直接决定发布审查结果。
- Draft Diff 审查目标必须是真实存在草稿差异的文件；API 会拒绝显式请求 clean 文件，Web 会在写入审查证据前切到实际变更文件，并把实际比较过的文件路径提交给 `diff-reviewed`。后续如果把 Diff 审查升级为文件级/版本级证据，应继续复用服务层的草稿变更前置条件。
- 共享包已集中管理 Skill 类型、`SkillFileMap` 文件集合、`EditableSkillPackagePath` 可编辑包路径、`ResourcePackagePath` 资源路径、`ResourceFileKind` 资源类型、`ResourceDraftState` 资源草稿状态、`AgentViewSource` 来源状态、agent-facing 资源访问 / 默认执行标签常量、`SkillVersionStatus` 版本状态、路径边界、Agent View、Diff、发布门禁、历史回滚目标判断、版本目标存在性判断、版本目标状态和默认 patch 版本递增。
- `SKILL.md` frontmatter metadata 已命名为 shared `SkillMarkdownMeta`；后续扩展 frontmatter 字段、导入迁移或助手 metadata 更新时，应继续复用该类型，而不是在解析、DTO 或 helper 中重新声明裸 record。
- plain object 运行时收窄已集中为 shared `isRecord`；后续 YAML/frontmatter 解析、controller request body guard、SkillsService 写侧 record guard、legacy store normalize、Web error payload 解析或导入迁移不要重新声明局部 `isRecord` / 裸对象断言。
- `SkillFileMap` 当前保持字符串键，用于让 legacy 或非法包路径在加载后继续进入 shared validation；后续持久化迁移、导入或 repository 层不要把它提前收窄成只包含合法路径的 map，否则会静默丢失需要报告的问题文件。
- 共享包也已集中管理文件类型、草稿来源、生命周期状态、校验 severity、Agent 访问状态、Agent 版本标签和版本状态的运行时允许值；后续 API guard 或迁移逻辑需要校验外部值时，应复用这些 Domain Value Constant，不要在 service 或页面中复制领域字面量数组。
- 有效 Agent access 和版本标签之间的转换已集中为 shared exhaustive map；后续新增 agent 访问状态时，应同步更新 `AGENT_VERSION_LABEL_BY_ACCESS`，并保留结构烟测约束。
- API 审计记录也应继续使用 shared `ValidationSeverity`，不要在 service helper、repository 或迁移脚本里重新手写 good / warn / bad 联合类型。
- Agent resource access 和默认执行标签也已集中在共享包；后续资源 UI、Agent View 或 agent API 扩展应继续复用 shared helper，不要在页面或服务里重新硬编码脚本受限、参考资料按需读取、资产元数据预览等规则。
- Agent discovery list 已命名为共享 `AgentSkillDiscovery` DTO，API controller / service 公开返回类型也显式使用共享 DTO，后续扩展 agent 接入协议时应继续保持只读响应和用户写侧 DTO 分离。
- Agent summary 的 `updatedAt` 当前固定为发布版本时间；后续扩展 agent summary 字段时，不应把 draft-side `updatedAt`、草稿数量或助手活动时间带到 agent 只读 DTO。
- Agent-readable `SKILL.md` 判断已收敛为共享 `hasAgentReadableSkillMarkdown` helper；后续持久化迁移或 agent 协议扩展必须复用这个规则，让不可解析、缺失 name / description 或缺失正文的历史 published core 继续保持不可被 agent 读取，直到用户修复并重新发布。
- API DTO 的 `fileOrder` 和 `changedFiles` 已收窄为 `EditableSkillPackagePath[]`，前端选中文件、Diff 和草稿保存入口不再把任意字符串视为可编辑 Skill 包路径。
- Workspace 文件树的草稿 badge 和目录级草稿计数应继续从 `SkillDto.changedFiles` 派生，不要在页面内重新复制 draft-vs-published 判断；结构烟测已固定该边界。
- 写侧 request DTO 的路径字段也已收窄：草稿保存和版本比较使用 `EditableSkillPackagePath`，资源新增、移动和删除使用 `ResourcePackagePath`；后端仍保留运行时路径 guard。资源路径守卫不能只看目录前缀，还必须拒绝空资源名、空路径段、反斜杠和 `..`。
- 版本比较 response DTO 的 `filePath` 同样收窄为 `EditableSkillPackagePath`，前端接收 Diff 结果后仍保留 Skill 包路径边界。
- 后端 `VersionSnapshot` 已按 `EditableSkillPackagePath` 收窄键类型，快照集合命名为 `VersionSnapshotMap` 并由结构烟测固定；后续扩展版本 Diff 或回滚时不要把历史快照重新放宽为任意字符串路径。
- Workspace 文件上下文、预览、issue 计数和 Diff source helper 也已使用 `EditableSkillPackagePath`；资源页会先排除空选中态，再进入预览或编辑调用。
- API 服务层 DTO 投影已克隆文件集合、助手消息和审计记录，避免调用方通过返回对象污染内存 demo store。
- JSON demo store load 边界已归一化旧数据：缺失助手消息、审计记录、版本比较状态或 published snapshot 时会补安全默认值。后续持久化升级应把这类兼容逻辑迁到显式迁移或 repository 层，而不是让 controller 或 agent 读取端点直接接触不完整记录。
- 发布门禁证据失效已由契约测试覆盖：草稿在 Diff 已审查和校验已通过后再次变化时，旧 Diff/validation 证据必须清空，发布需要重新审查和校验。
- 自动生成的默认资源路径也会重新经过 `normalizeResourcePath`，后续资源命名或导入逻辑不能只靠类型断言绕过运行时资源路径 guard。
- API DTO 会保留用户刚比较过的合法历史回滚目标；回滚确认仍必须使用该目标且携带用户确认。
- 回滚会保留已有用户草稿；若回滚前文件没有草稿差异，则回滚后仍保持 clean，不会凭空生成草稿变更。
- 回滚后的原当前版本必须继续作为历史快照可比较；后续持久化或 repository 抽象不能在切换 published 指针时改写 former-current snapshot。
- `SKILL.md` 中声明的 package resource 路径会被发布前校验约束，缺失或已删除资源不能被发布成 agent 读取指令。
- Docker 快速部署已通过 build、端口覆盖启动、容器 health 状态、Web/API curl 和 compose 清理验证，运行手册见 `self_docs/docker-runbook.md`。
- 当前一键验证入口是 `npm run verify`。
- 可按 package 缩小 lint/typecheck 范围：`npm run lint -w @skill-hub/shared`、`npm run lint -w @skill-hub/api`、`npm run lint -w @skill-hub/web`。
- 本地开发服务启动后可用 `npm run smoke:local` 检查 Web 根路径和 API health 端点是否可访问。

## 下一步交付顺序

1. 持久化升级

将 JSON demo store 替换为可迁移的持久层。优先保证 Skill 文件包快照、草稿、发布版本、资源状态和审计线索能一致保存。

验收口径：重启 API 后草稿、发布版本、资源删除状态和 Diff/validation 门禁证据仍可恢复；契约测试覆盖迁移后的 repository 行为。

2. 认证、授权和审计

如确实需要，再引入用户身份、组织或空间边界，以及写草稿、发布、回滚等权限控制。Agent 后续读取令牌应只绑定只读能力，不允许写草稿、发布或回滚。

验收口径：当前 `SkillVersion` 不预留 publisher / owner 字段；只有进入身份增强后，才记录操作者、时间、目标版本和确认动作。未授权请求必须被拒绝，任何 agent token 只能访问 published Agent View 和 published resources。

3. 真实文件包导入和资源上传

JSON Skill 文件包导入已进入草稿初始化流程，并在创建草稿前拒绝非法路径、越界路径和归一化后的重复路径。后续重点是上传压缩包、文本资源批量编辑、二进制资产上传和预览。导入后仍必须以 `SKILL.md` 解析结果作为 Skill 摘要来源。

验收口径：非法路径、越界路径、重复路径、缺失 `SKILL.md`、过大文件和不支持的二进制编辑请求都会返回受控错误；导入内容进入草稿或新 Skill 初始化流程，不直接绕过发布门禁。

4. Monaco 编辑和 Diff 体验优化

当前文本编辑和 Diff 已接入 Monaco Editor / DiffEditor。后续重点是优化 bundle 切分、加载体验、语言能力和大文件表现。工作区仍维持左侧文件树、中间编辑/预览/Diff/Agent View、右侧校验/版本/助手上下文的三栏结构。这里复用的是 VS Code 的编辑器和 Diff 核心能力，不是把完整 VS Code Web / Workbench 作为主产品界面嵌入；完整 IDE 形态最多作为后续高级入口，并且仍必须把发布、回滚和 agent 读取边界交回平台控制。

验收口径：`SKILL.md`、YAML、脚本和参考资料继续具备基本语法高亮；Diff 可以清楚区分 draft 与 published；draft Diff source label 继续使用 `SkillFileState.draftSource`，不要在 Monaco 层按行号重新推断助手或人工来源；Vite build 的 Monaco chunk-size warning 被明确处理或文档化为可接受风险；发布仍必须经过平台的 Diff 审查、校验和用户确认；移动端允许降级浏览，不承载完整发布链路。

5. LLM-backed 平台助手

把规则化示例助手替换为真实对话式 Skill 修改链路。助手必须先产出建议和草稿变更，不能直接修改 published 内容，也不能绕过 Diff、校验和发布确认。

验收口径：助手输出先进入草稿或待确认建议；影响脚本或 agent 可读面时有风险提示；助手输出的文件修改可被撤销、审查 Diff 并重新校验。

6. Docker 环境配置扩展

当前 Docker 构建、可覆盖端口配置、容器级 healthcheck 和运行手册已经具备基础闭环。后续应补齐更完整的环境变量说明、生产环境数据存储选择和镜像发布策略。镜像构建应只依赖明确声明的 package scripts 和 Dockerfile。

验收口径：`docker compose up --build` 后 Docker health 状态可读；API 数据卷路径、端口覆盖方式和前端 API 代理配置写入 README 与 runbook；生产部署变量和持久化策略有明确示例。

## 后续开发边界

- 不把 Skill 实现成普通表单 CRUD；页面入口可以有表格，但主流程必须回到文件包工作区。
- 不让 `agents/openai.yaml` 或 UI 表单字段长期覆盖 `SKILL.md` 的名称、描述和正文事实来源。
- 不允许 agent 写草稿、发布、回滚或执行脚本，除非未来新增明确的用户授权、平台控制和审计机制。
- 不让助手修改直接进入 published 版本；所有助手建议先进入草稿并要求用户审查。
- 不把脚本资源默认执行；脚本执行需要独立沙箱、权限模型和审批链路。

## 验证要求

后续每个阶段至少运行：

```bash
npm run verify
git diff --check
```

`npm run verify` 覆盖类型、构建、结构/契约/hook 测试和 Docker Compose 配置校验；`git diff --check` 作为最终补丁空白检查，不替代功能验证。

需要缩小验证范围时，可补充 package 级 lint/typecheck：

```bash
npm run lint -w @skill-hub/shared
npm run lint -w @skill-hub/api
npm run lint -w @skill-hub/web
```

涉及本地前后端联调或 dev server 可运行性时，在另一个终端启动：

```bash
npm run dev
npm run smoke:local
```

涉及 Docker 运行能力时还需要补充：

```bash
API_PORT=3102 WEB_PORT=5174 docker compose up --build
docker compose ps
curl http://127.0.0.1:5174/
curl http://127.0.0.1:3102/api/health
docker compose down
```

涉及前端布局、三栏工作区或复杂交互时，应补充真实浏览器截图或 Playwright 流程验证，并检查桌面宽度下文件树、主编辑区和右侧上下文没有遮挡或溢出。

## 术语表

- Agent View: Agent 实际读取的已发布消费视图，包括触发元数据、加载说明和可用资源。
- Agent View DTO Boundary: `SkillDto.agentViewDraft` 与 `SkillDto.agentViewPublished` 形成的必填用户侧展示边界，用于对照草稿预览和已发布只读基线，同时防止 draft-only resource 混入 agent 可读面。
- AgentViewSource: Agent View 的共享来源类型，区分 draft workspace 预览和 published agent 读取面。
- AgentSkillDiscovery: Agent discovery list 的共享只读 DTO，后续扩展 agent 协议时应保持它只表达 published Skill 可发现信息，不承载草稿或写侧状态。
- AgentController Boundary: Agent controller 的路由级边界，限制为已发布发现、摘要、Agent View 和资源读取。
- Agent View Boundary Snapshot: Workspace Agent View 中对比 published read-only agent surface 与 user-only draft preview 的边界块，后续扩展 token 或能力配置时仍应保持只读边界清晰。
- Skill Center Workspace Entry: Skill 中心选中摘要中直达文件工作区的入口，用于进入完整 Workspace 后复核 published read-only agent surface。
- Workspace Agent View Entry: Workspace 顶栏和 stage tab 直达 Agent View 的入口；进入前保存当前草稿，并继续消费 API 返回的 `SkillDto.agentViewDraft` / `SkillDto.agentViewPublished`。
- Agent-visible Skill Center Summary: Skill 中心选中 Skill 后展示的 published read-only agent 可见摘要，用于区分 agent 已读 surface 与列表草稿上下文。
- Skill Center Page Actions: Skill 中心页头中的新建 Skill 和导入文件包入口，后续真实导入实现仍应进入草稿工作区和发布门禁。
- Agent Published Summary Timestamp: Agent summary 的更新时间来源，取当前发布版本时间，不取草稿侧记录更新时间，防止草稿活动时间进入 agent 只读 DTO。
- Agent-readable Skill Markdown: 可被 agent 读取的 `SKILL.md` 内容边界，必须可解析并包含 name、description 和正文；当前由共享 helper `hasAgentReadableSkillMarkdown` 表达。
- Boolean Body Guard: Controller 边界对布尔请求字段的运行时校验，防止 `"true"` / `"false"` 字符串触发发布、回滚或助手 Focus 语义。
- Shared Record Guard: shared `isRecord` 运行时 helper，用于在 YAML 解析、controller 请求体解析、legacy store 归一化和 Web API 错误处理前统一收窄 unknown plain object。
- Clean Rollback Sync: 回滚时保留已有用户草稿，并让回滚前 clean 的文件继续保持 draft/published 一致的规则。
- Assistant Draft Impact: 助手动作影响的草稿文件集合，发布前必须由用户通过 Diff 和校验审查。
- Audit Trail: 记录用户、时间、动作和目标版本的审计线索。
- Docker Healthcheck: Compose 定义的容器健康检查，当前要求 API 和 Web 的运行状态可通过 `docker compose ps` 读取。
- Domain Value Constant: `packages/shared` 中支撑 TypeScript union 的运行时允许值数组，用于让 API guard、legacy 数据归一化和契约测试复用同一套领域取值。
- Agent Access Mapping: `packages/shared` 中的 access/version-label 穷尽映射，用于让生效读取边界和版本展示标签一起演进。
- ValidationSeverity: shared good / warn / bad severity 类型，当前用于校验 issue 和 API audit 记录，后续扩展审计或验证状态时应从 shared 演进。
- Draft: 用户或助手修改后的待发布文件包内容，不直接对 agent 生效。
- Historical Version Target: 版本比较或回滚必须指向不同于当前发布版本且真实存在的历史版本；当前由 `packages/shared` 的 helper 同时约束 Web 入口和 API 校验。
- Former Current Snapshot Compare: 回滚后仍能通过公开 version compare API 比较原当前版本的契约检查，防止 repository 或持久化迁移改写历史快照。
- Local Dev Smoke: `npm run dev` 已运行时执行的本地 HTTP 冒烟检查，用于确认 Web 根路径和 API health 端点可访问。
- Legacy Store Normalization: API 启动读取旧 JSON demo store 时补齐缺失字段和清洗非法值的兼容边界；生产持久化升级后应被显式迁移机制替代。
- Publish Gate Evidence: 发布前可复用的 Diff 审查和校验状态；草稿、资源、发布基线或回滚指针变化后必须失效。
- Generated Resource Path Guard: 自动生成资源路径后仍执行资源包运行时 guard 的边界，防止默认命名绕过空段、路径穿越或目录范围校验。
- EditableSkillPackagePath: 可编辑 Skill 文件包路径类型，覆盖 `SKILL.md`、`agents/openai.yaml` 和资源包路径，用于约束 API 草稿保存、版本比较和资源工作流的路径边界。
- Exhaustive Status Map: 前端以共享生命周期、Agent 访问、草稿来源、资源草稿状态和 Diff 来源联合类型为键的 `Record` 映射，用于在领域状态新增时强制补齐 UI 标签与视觉 tone。
- Editable DTO File List: API DTO 中的 `fileOrder` 和 `changedFiles`，当前均为 `EditableSkillPackagePath[]`，用于让 Web 文件选择、Diff 和草稿保存继续保持 Skill 包路径边界。
- Workspace Changed File Set: Workspace 文件树从 `SkillDto.changedFiles` 派生出的 `Set`，用于渲染文件草稿 badge 和目录级草稿计数，避免 UI 重复定义 draft-vs-published 判断。
- Editable Request Path: 写侧 request DTO 的路径字段，当前按用途收窄为 `EditableSkillPackagePath` 或 `ResourcePackagePath`，用于让前端请求、共享契约和 API guard 保持同一 Skill 包边界。
- Editable Response Path: 响应 DTO 中保持收窄的路径字段，例如 `VersionDiffResponse.filePath`，用于让版本比较结果继续保持 Skill 包路径边界。
- VersionSnapshot Path Boundary: 后端历史版本快照 map 的键类型，当前为 `EditableSkillPackagePath`，用于让版本 Diff 和回滚路径保持在可编辑 Skill 文件包内。
- VersionSnapshotMap: 后端版本快照集合类型，按版本号映射到 `VersionSnapshot`；结构烟测固定该命名，避免 Skill 记录和 legacy store normalization 重新退回裸 `Record`。
- Draft Diff API Contract: 后端提供 draft-vs-published Diff 的读取合约，前端和未来 Monaco DiffEditor 应消费这个合约，而不是自行复制发布门禁语义。
- DraftDiffResponse: shared DTO，包含当前 Skill DTO、Diff 行、published 基线版本、草稿目标和文件路径，用于让 Diff 审查视图、后端审查证据和共享路径边界保持一致。
- Draft Diff Review Target: 用户审查 draft-vs-published Diff 时的目标变更文件；clean 文件不能作为其它草稿变更的审查证据。
- Draft Diff Source Projection: Workspace draft Diff source label、文件树草稿来源徽标与选中文件上下文来源从 `SkillFileState.draftSource` 投影 manual / assistant / imported 来源，后续接 Monaco / DiffEditor 时也不能退回示例行号启发式或复制 UI fallback。
- Monaco Editor: 面向代码编辑和 Diff 的成熟 Web 编辑器组件。
- VS Code Web / Workbench Boundary: 完整 IDE 工作台最多作为可选高级入口，不能替代 Skill Workspace 的草稿、Diff、校验、发布确认、回滚和 agent 只读边界。
- Next Available Patch Version: 共享 helper `nextAvailablePatchVersion`，用于统一 Web 发布弹窗默认版本和 API 发布 fallback 的 patch 递增规则，并在回滚后跳过已有历史版本号。
- Published Resources: 当前发布版本中允许 agent 读取的资源清单，只来自 `scripts/`、`references/`、`assets/`。
- Referenced Resource Gate: 发布前检查 `SKILL.md` 提到的 package resource 是否真实存在于草稿文件包中的校验约束。
- Resource Gate Actions: 文件工作区中让资源草稿进入 Diff、校验和统一发布门禁的动作集合。
- ResourceDraftState: 资源草稿生命周期的共享类型，由 `RESOURCE_DRAFT_STATES` 运行时常量派生，当前包含 `clean`、`draft`、`new`、`deleted`。
- ResourceFileKind: 资源专用文件类型，当前为 `script`、`reference`、`asset`，用于避免 Agent View resource list 出现非资源文件类型。
- AgentResourceAccess: Agent-facing 资源访问标签的共享类型，表达脚本受限、参考资料按需读取和资产元数据预览。
- AgentResourceDefaultExecution: Agent-facing 资源默认执行标签的共享类型，表达脚本默认不执行，非脚本资源无执行入口。
- Published Agent Projection: API service 中统一构造 published Agent View 的投影 helper，用于让 agent-view 与 resources 端点保持同一发布态资源清单。
- Agent Resource Display Line: Web 中围绕 `AgentResourceView` 的展示 helper，用于统一资源路径、访问标签和默认执行信息的显示。
- ResourcePackagePath: 资源包路径类型，限定在合法的 `scripts/`、`references/`、`assets/` 文件路径下，用于资源列表、类型推断和 Agent View 输出；空资源名、空路径段、反斜杠和 `..` 必须被运行时 guard 拒绝。
- Repository: 后端持久化抽象，用于隔离 API workflow 与具体数据库或存储介质。
- Service DTO Projection: API 服务层返回 DTO 时克隆文件集合、助手消息和审计记录的边界，避免返回对象持有内部 store 的可变引用。
- Skill Package: 以 `SKILL.md` 为中心，包含 agent metadata、脚本、参考资料和资产的文件包。
- SkillFileMap: Skill 文件包文件集合的字符串键共享领域类型，用于 DTO、API 状态、校验、Diff 和 Agent View helper；legacy 或非法路径应保留到校验层报告，不能在加载阶段静默丢弃。
- SkillMarkdownMeta: `SKILL.md` frontmatter metadata 的共享命名类型，用于 `ParsedSkillMarkdown` 和结构化 metadata 更新 helper；后续 frontmatter 扩展应复用它。
- SkillVersionStatus: 共享版本状态类型，由 `SKILL_VERSION_STATUSES` 支撑，当前表达 `Current`、`Rollback` 和 `Deprecated`。
- ToneStatusItem: 前端状态项形状，包含 label、value 和 `UiTone`，用于 Workspace workflow bar 与发布门禁 checklist。
- UiTone: 前端复用的视觉状态联合类型，当前包含 `ok`、`warn`、`bad`、`info`。
- Agent View Boundary: 首版 UI 中表达 agent 只读能力的边界，不再通过独立共享中心、token 管理或 Access Policy 控件承载。
- Agent Policy Summary Capability Set: 后续增强项；当前首版 UI 和后端 API 不提供独立策略摘要展示行。
- Package-scoped Lint: 按 workspace 执行的 lint/typecheck 入口，用于只验证 shared、API 或 Web 中一个 package 的类型边界。
- User Confirmation Helper: Controller 层的 `readUserConfirmation` 和 service 层的 `requireUserConfirmation`，用于统一确认字段解析和未确认写操作拒绝。
- User Confirmation Request: 共享请求契约，集中表达发布和回滚这类需要用户显式确认的动作。
- Version Target State: 版本比较和回滚门禁使用的最小共享状态，只包含发布版本、回滚目标和历史版本标识。
- Workspace Draft Scope Reset: 从其他视图回到草稿工作区时清理历史版本比较状态的前端边界。
- Workspace Helper Path Boundary: Workspace 文件上下文、预览、issue 计数和 Diff source helper 的路径边界，使用 `EditableSkillPackagePath` 并在资源页先排除空选中态。

## 参考文献

- `AGENTS.md`
- `README.md`
- `self_docs/implementation-summary.md`
- `self_docs/docker-runbook.md`
- `specs/001-skill-workspace/spec.md`
- `specs/001-skill-workspace/ui/interactive-prototype.html`
- `apps/api/src/controllers/skills.controller.ts`
- `apps/api/src/controllers/request-body.ts`
- `apps/api/src/skills.service.ts`
- `apps/web/src/App.tsx`
- `apps/web/src/MonacoWorkbench.tsx`
- `packages/shared/src/index.ts`
- `scripts/contract-smoke.cjs`
- `scripts/structure-smoke.cjs`
- `scripts/local-dev-smoke.cjs`
