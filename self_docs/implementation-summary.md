# Skill Hub Implementation Summary

## Scope

本项目已按 `specs/001-skill-workspace/spec.md` 实现为 Skill 文件包工作区，而不是普通 CRUD 后台。当前实现覆盖单个用户维护 Skill、平台助手草稿修改、发布门禁、版本回滚、资源管理、agent 只读读取和 Docker 快速部署入口。

当前首版 UI 已收敛为两个主入口：Skill 中心和文件工作区。版本比较、回滚确认、资源操作、助手上下文和 Agent View 都是文件工作区内的上下文能力，不再作为独立版本管理页、共享中心或多用户管理面暴露。

核心边界：

- `SKILL.md` 是 Skill 名称、描述和触发后正文的事实来源。
- 人工编辑和助手建议只写入草稿。
- 可编辑文件只允许 `SKILL.md`、`agents/openai.yaml`，以及 `scripts/`、`references/`、`assets/` 下的资源。
- 发布必须经过草稿变更、Diff 审查、校验运行和用户确认。
- 回滚只切换当前发布指针，不改写历史快照；已有用户草稿会保留，没有草稿差异的文件会随目标 published 快照保持 clean。
- Agent 只能读取已发布 Agent View 和已发布资源清单；资源清单仅来自合法资源目录。
- agent token 与 Access Policy API 已退出首版最小后端边界；后续若恢复 token、权限或多用户能力，必须先更新 spec，并保持 agent 不能写草稿、发布、回滚或执行脚本。

说明：下方较早日期的迭代记录中如果出现 Access Policy、Agent token、Sharing capability、助手策略切换、多用户能力或 Registry 旧命名，均为历史上下文，不是当前 Skill Hub 最小交付接口或 UI 范围。当前首屏入口统一称为 Skill 中心。

## Directory Structure

```text
skill_hub/
├── .codex/         # Codex hook configuration and stop-hook smoke tests
├── apps/
│   ├── api/          # NestJS API, Skill workflow and agent read endpoints
│   └── web/          # React + Vite desktop workspace UI
├── packages/
│   └── shared/       # Shared Skill types, validation, diff, Agent View contracts
├── scripts/          # Local verification scripts
├── self_docs/        # Delivery notes and architecture summaries
├── specs/            # Product specification and UI prototypes
├── docker-compose.yml
├── Dockerfile.api
└── Dockerfile.web
```

## Architecture

```mermaid
flowchart LR
  User[Human user] --> Web[React workspace]
  Web --> API[NestJS API]
  API --> Store[(JSON demo store)]
  API --> Shared[Shared contracts]
  Web --> Shared
  Agent[Agent] --> AgentAPI[Agent read endpoints]
  AgentAPI --> API
  API --> Published[Published Agent View]
  API --> Draft[Draft workspace]
```

主要模块职责：

- `apps/web`: 提供 Skill 中心和文件工作区两个主入口；详情摘要、助手建议、资源文件操作、版本上下文和 Agent View 都作为上下文能力内嵌到文件工作区工作流。
- `apps/api`: 管理 Skill 草稿、校验、Diff 审查、发布、版本快照、回滚、助手草稿修改和 agent 只读接口。
- `packages/shared`: 定义共享请求体、DTO 契约、领域类型、路径边界、`SKILL.md` 解析、资源状态、Diff 和 Agent View 构造逻辑。
- `scripts/contract-smoke.cjs`: 覆盖核心后端契约和 shared helper 行为。

## Key Decisions

- 路径边界集中在 `packages/shared`：API 和 Agent View 复用同一套 `isEditableSkillPackagePath` / `isResourcePackagePath` 语义，避免各模块分别判断资源目录；资源路径守卫同时拒绝空段、反斜杠、`..` 和空资源名，不能只凭 `scripts/`、`references/`、`assets/` 前缀完成类型收窄。
- 文件类型推断优先看 Skill 包目录，再看扩展名；例如 `references/config.yaml` 仍是参考资料资源，而不是 `agents/openai.yaml` 这类展示元数据。
- 资源输出采用白名单目录模型：只有 `scripts/`、`references/`、`assets/` 会进入资源管理和 Agent View，历史脏路径不会被提升为 agent 可见资源。
- Skill 中心筛选结果为空时保留工作流引导，提示用户调整草稿 / Agent 可读筛选，或新建、导入 Skill 文件包。
- Skill 中心页头显式提供新建 Skill 和导入文件包入口；JSON 文件包导入会解析 `SKILL.md`、`agents/openai.yaml` 与合法资源路径，在创建草稿前拒绝越界路径和归一化后的重复路径，并进入草稿 Diff，后续上传压缩包和二进制资产仍应复用同一条草稿发布门禁。
- `SKILL.md` frontmatter 只把字符串、数字和布尔这类标量值投影为共享 metadata；非对象 frontmatter 或非标量 `name` / `description` 会阻断校验，不会被隐式转换成 `[object Object]` 进入用户摘要或 agent 可读判定。
- Skill 中心的 Agent 列使用状态徽标和 tooltip 展示 published read-only、restricted 或 disabled 边界，避免用户把草稿可见性误认为 agent 可见性。
- Skill 中心表格行点击只更新选中 Skill 和右侧摘要；进入文件工作区保留为显式按钮动作，避免列表扫描重新变成隐式详情页。
- Skill 中心选中 Skill 的操作区直接提供文件工作区入口，并能直达草稿编辑、Diff 审查、版本上下文、助手上下文和 Agent View；用户可以从列表扫描结果进入核心工作流，不恢复独立详情、版本或共享页面。
- Skill 中心选中摘要承载折叠后的 Detail 能力，展示 Draft / Diff / Validation / Gate / Agent 状态条；助手入口直接打开 Workspace 右侧助手上下文，不恢复独立助手页面。
- Skill 中心选中 Skill 的 Agent 可见摘要会展示 published read-only 的 name、version、description、access 和 source；在详情尚未加载时则明确标识为列表摘要，避免用户把 draft-only 表格上下文误认为 agent 已读 surface。
- 依赖具体 Skill 的文件工作区在未选中 Skill 时展示统一空态，引导用户回到 Skill 中心或创建 / 导入文件包，避免工作台入口出现空白主区域。
- Skill 中心选中摘要直接连接工作区；发布、回滚和 published agent 只读边界复核都在 Workspace 的版本上下文、Diff 和 Agent View 内完成。
- 资源文件操作保留在文件树、资源预览和工作区 Diff 中；资源编辑、移动或删除不会形成独立表单流，而是回到同一套草稿发布门禁。
- 编辑和 Diff 主面已接入 Monaco Editor / DiffEditor 这类 VS Code 编辑器核心能力；完整 VS Code Web / Workbench 不应替代 Skill Workspace 主流程，最多作为高级 IDE 入口，并且发布、回滚和 agent 读取边界仍由平台控制。
- Agent resource access 与默认执行值集中在 `packages/shared`；Agent View resource list 和文件工作区复用同一套 `script` / `reference` / `asset` 映射，避免脚本受限、参考资料按需读取和资产元数据预览规则分叉。
- Workspace 顶部发布入口直接受 `canPublish` 门禁控制；门禁未通过时，用户必须先完成 Diff 审查、校验和阻断修复。
- Workspace 的 Agent View 以 `Draft preview` 对照 `Published read-only`，避免用户误以为草稿预览已经对 agent 生效，并让用户在同一工作区看到“仍需发布的草稿面”和“agent 当前可读面”。
- Workspace 顶部 workflow bar 固定展示当前视图、草稿、Diff、校验、发布门禁和 Agent 可见性状态，用户编辑时不需要离开主工作面也能看到发布准备程度。
- Workspace 顶部动作区在运行校验和发布入口前提供直接审查 Diff 按钮，让 draft-vs-published Diff 成为 IDE header 内的显式门禁步骤。
- Workspace 顶部动作区提供直达 Agent View 的入口；该入口会清理草稿比较状态，让用户在核心工作台内复核 published read-only agent surface。
- Workspace Diff 视图只渲染一条横跨左右两栏的审查说明，避免重复说明挤占代码对比空间；结构烟测会固定 `diff-note` 只出现一次。
- Workspace 文件树对 `agents/`、`scripts/`、`references/` 和 `assets/` 展示文件总数、草稿变更数和草稿来源徽标，用户在编辑核心文件时也能看到资源目录范围、待审查资源改动以及变更来自手工、助手还是导入。
- Workspace 当前文件上下文条展示选中文件路径、文件类型、草稿状态、草稿来源和发布后的 agent 可见性，避免用户只看编辑区时丢失文件包边界。
- Workspace 右侧校验面板先展示 validation summary，将校验通过、校验失败和校验未运行作为面板内显式状态，再展示详细问题、发布门禁和下一步建议。
- Workspace 右侧 inspector tabs 直接展示校验、版本比较和助手草稿状态徽标；用户不切换右侧 tab 也能看到 validation pending/failed/passed、rollback review 和 assistant draft 状态。
- Workspace 右侧校验上下文通过 `WorkspaceGuidance` 汇总下一步动作和 Agent 可见性：无草稿、Diff 未审查、校验未运行、校验阻断、可发布确认和受限 / 禁用读取都会直接映射为用户可执行状态。
- Workspace 右侧版本上下文展示当前发布指针、草稿基线、回滚目标和 agent 版本标签，并提供工作区内的版本比较和回滚确认入口。
- Workspace 右侧助手上下文展示助手草稿影响文件路径，并提供直接查看 Diff 的审查入口；用户可以在三栏工作台内完成对话式修改复核，仍然保持建议写入草稿、发布前审查 Diff 和校验的边界。
- Workspace 底部助手对话区展示“修改进入草稿、发布前审查 Diff”的最小边界，不再暴露助手策略控件。
- Workspace 入口统一通过 `resetDraftCompare()` 这一草稿作用域重置逻辑清理历史版本比较状态；从 Skill 中心、Agent View、发布确认或切换 Skill 返回工作区时，不会沿用上一次 version compare 的 Diff 数据。
- 前端助手发送结果会比较前后草稿内容；只有实际修改草稿时才进入 Diff 审查，信息性回复和发布说明建议不会伪造 Diff 已审查状态或重置校验证据。
- draft-vs-published Diff 审查目标必须是真实变更文件；`SkillsService` 通过 `requireChangedDraftFiles` 统一保证有草稿变更才可比较或审查，API 拒绝 clean 文件作为显式 Diff 目标，Web 在写入审查证据前会切到实际变更文件。
- 草稿变更文件的首项访问通过 shared `NonEmptyArray` / `isNonEmptyArray` 明确收窄；后端 `ChangedDraftFiles` 和前端 `resolveDraftDiffReviewFile` 共同避免导入、资源删除、Skill 中心 Diff 入口或助手修改后 fallback 到 clean / missing file。
- 前端本地草稿编辑会立即重算 `changedFiles`、草稿摘要和 `canPublish`，避免 Workspace 状态栏在保存请求完成前继续展示过期门禁状态。
- 对外摘要使用有效 Agent 访问状态：未发布的 draft-only Skill 会显示为 `disabled`，并且不会进入 agent-readable 筛选。
- 有效 Agent 访问状态由 published `SKILL.md` 是否存在、Skill 生命周期受限状态和存储的读取状态共同决定；用户摘要、Skill 中心 agent-readable 筛选、版本标签和 agent read guard 使用同一套生效边界。
- Agent 可读的 published surface 必须来自可解析且包含 name、description 和正文的 published `SKILL.md`；该判断已收敛为 shared helper `hasAgentReadableSkillMarkdown`，legacy store 中非空但无效的 published core 会被视为 agent disabled，直到用户修复草稿并重新发布。
- 用户侧摘要可以从草稿 `SKILL.md` 派生，agent discovery list、agent 侧摘要和 Agent View 必须从 published `SKILL.md` 派生，二者通过独立控制器和契约测试保持隔离。
- Agent 侧摘要的 `updatedAt` 使用当前发布版本时间，而不是 Skill 记录的草稿更新时间；用户保存草稿或助手写草稿不会通过 agent summary 暴露用户侧活动时间。
- Agent discovery list 使用 `packages/shared` 中命名的 `AgentSkillDiscovery` DTO；AgentController 和 SkillsController 的公开方法显式标注共享 DTO 返回类型，避免 agent 只读响应和用户 Skill DTO 在 TypeScript 边界上退回匿名推断。
- 平台生成的 `SKILL.md` frontmatter 和 `agents/openai.yaml` metadata 通过 shared YAML 序列化生成；用户输入中的冒号、井号或换行不会破坏平台创建的文件包草稿，也不会让展示层 metadata 替代 `SKILL.md` 事实来源。
- 助手更新 `SKILL.md` metadata 时通过 shared 结构化 frontmatter helper 重写可解析 YAML，而不是按行正则替换；这样带冒号、引号或换行的 description 仍可被助手修改，同时保留 Markdown 正文和 `SKILL.md` 事实来源边界。
- plain object 运行时收窄通过 shared `isRecord` type guard 统一表达；`SKILL.md` frontmatter 解析 / 更新、API controller body guard、SkillsService 写侧 record guard、legacy store normalize 和 Web API error payload 解析都复用同一条 unknown object 边界，避免重复 `Record<string, unknown>` 断言。
- `SKILL.md` frontmatter metadata 已命名为 shared `SkillMarkdownMeta`；`ParsedSkillMarkdown.meta` 和 `updateSkillMarkdownMeta` 复用该类型，避免核心事实来源 metadata 在解析与更新路径上退回重复裸 `Record<string, string>`。
- 助手生成或恢复的资源草稿仍属于用户审查面；已发布 Skill 在助手新增 `references/` 草稿后，agent 读取入口仍只返回 published 摘要、published Agent View 和 published resource list。
- published Agent View 和 published resource list 通过 `SkillsService.toPublishedAgentView` 统一投影；agent-view 端点、resources 端点和 Web DTO 中的 published Agent View 使用同一套资源清单，避免端点之间出现默认执行或资源过滤分叉。
- Web 的 Agent resource 展示行通过 `formatAgentResourceLine` 统一渲染 `AgentResourceView` 的 path、access 和 defaultExecution；Workspace Agent View 不会另行硬编码资源展示字符串。
- Web 直接消费 API 投影的 `SkillDto.agentViewDraft` 与 `SkillDto.agentViewPublished`；Workspace 和 Agent View 面板的 props 都把这两面视图收紧为必填 DTO，草稿预览和已发布只读基线不在前端通过 `buildAgentView` 重新构造，避免 UI 与服务层 agent 边界判断分叉。
- API controller 和 service 将外部写入 payload 和字段按 `unknown` 处理；请求体、布尔字段、字符串字段和字符串数组标签都经运行时 guard 后才进入领域状态变更，避免坏请求触发普通 TypeError 或写入错误结构。
- API controller 层共用 `controllers/request-body.ts` 的请求体对象 guard 和布尔字段 guard；Skills controller 和 Agent controller 不各自保留私有重复实现，领域字段校验仍由 `SkillsService` 负责。
- JSON demo store 读取经过 `normalizeStore` 和 `normalizeSkillRecord` 归一化；旧本地数据缺少助手消息、审计记录、版本比较状态或 published snapshot 时会补成安全默认值，仍可投影 DTO 和读取 published agent surface，且不会改变 Skill 草稿、发布、Diff、validation 或 audit 状态。`normalizeStore` 复用 shared `isRecord` guard 后再读取字段，避免 legacy store 入口保留裸对象断言。
- Web API client 将 JSON 请求体序列化集中在 `apiRequest` 的 typed `json` 选项中，并在展示错误前先收窄 unknown 错误响应；前端调用点保留共享 request DTO，而不是重复 `fetch` / `JSON.stringify` 细节。
- Web 本地组件回调使用 `MaybePromise<T>` 表达同步或异步完成的 UI handler；文件选择和草稿保存可以触发异步工作，普通页面切换保持同步，避免类型签名隐藏真实执行边界。
- 草稿来源被提升为 `packages/shared` 的 `DraftSource` 领域类型，前端文件树来源徽标、后端草稿写入和 DTO 契约使用同一组 `manual`、`assistant`、`imported` 值。
- 有效 Agent access 与版本标签之间的转换已收敛为 `AGENT_VERSION_LABEL_BY_ACCESS` exhaustive typed map；后续新增 agent 访问状态时，TypeScript 会要求同步补齐版本标签映射。
- 文件类型、草稿来源、生命周期状态、校验 severity、Agent 访问状态、Agent 版本标签和版本状态的运行时允许值统一位于 `packages/shared`；API legacy store 归一化通过这些共享常量校验外部值，不再在 service 内复制领域字面量数组。
- `statusOverride` 是 API service 内部持久化覆盖字段，只允许 `blocked`、`restricted`、`deprecated` 这类异常态；`published` 和 `draft` 继续由草稿、校验和生命周期规则计算生成，避免本地 demo store 把可计算状态误写成长期 override。
- API 审计记录的 severity 也使用 shared `ValidationSeverity`，避免 `AuditItem` 与 `ValidationIssue` 对 good / warn / bad 的领域取值产生重复定义。
- AgentController 的只读边界通过 contract smoke 和 structure smoke 固定：agent 入口只暴露已发布发现、摘要、Agent View 和资源，不暴露 Skill 创建、草稿写入、Diff 审查、校验、发布、资源变更、版本比较、回滚、token 或权限策略保存方法。
- `UserConfirmationRequest` 位于 `packages/shared`，发布和回滚请求复用同一个 `confirmed?: boolean` 契约；controller 通过共享确认 helper 拒绝非布尔确认值，service 通过共享确认断言拒绝未确认写操作，避免字符串 payload 或路由重复逻辑绕过用户确认语义。
- `SkillsService` 返回 DTO 时会克隆 `SkillFileMap`、助手消息和审计记录；调用方修改返回对象不会回写到内存 demo store，避免服务层投影和内部状态共享可变引用。
- 历史回滚目标判断位于 `packages/shared` 的 `hasHistoricalVersionTarget`、`isHistoricalVersionTarget`、`isExistingVersionTarget` 和 `isCurrentPublishedVersionTarget`；Web 用它禁用无效回滚入口，API 用同一规则拒绝当前发布版本或不存在版本作为比较或回滚目标。
- `VersionTargetState` 只依赖当前发布版本、选中的回滚目标和历史版本标识；API DTO 会优先返回用户刚比较过且合法的历史目标，避免前端回滚确认面板退回默认目标。
- 默认 patch 版本递增位于 `packages/shared` 的 `nextAvailablePatchVersion`；Web 发布弹窗默认版本和 API 发布 fallback 复用同一规则，并在回滚后跳过已有历史版本号，避免不可变版本号重复。
- 用户请求的发布版本通过 shared version helper 去掉可选 `v` 前缀，并强制使用 `major.minor.patch` 格式，避免任意字符串进入不可变版本快照和回滚目标集合。
- Web 发布确认弹窗复用同一组 shared version helper，在调用 API 前阻断非法版本号，并把请求版本归一化后提交。
- 发布版本状态集中为 `SKILL_VERSION_STATUSES` / `SkillVersionStatus`；当前发布、回滚目标和废弃状态不再以裸联合类型散落在 DTO 或测试里。
- 回滚应用目标快照时会区分已有草稿和 clean 文件：已有用户草稿不被覆盖；回滚前 clean 的文件会同步 draft / published 到目标快照并清除 `draftSource`，避免回滚本身制造新的草稿差异。
- 回滚后的原当前版本仍必须作为历史快照保留，并能通过公开版本比较 API 读取；契约测试用 former-current snapshot compare 防止回滚在切换 published 指针时改写历史版本内容。
- 首版不提供 agent 策略保存或助手策略切换；agent 可读性由已发布内容、生命周期状态和存储读取状态共同决定。
- 助手修改只进入草稿或建议文本，不能发布、回滚或绕过 Diff / validation 门禁证据。
- 助手无实际草稿变更时只记录回复，不会把手工草稿改标为助手草稿，也不会重置既有 Diff 审查和校验证据；这样信息性回复不会影响发布门禁。
- 手工保存草稿时如果文件内容没有变化，API 会按 no-op 返回，不改写 `draftSource`、更新时间、审计记录或 Diff / validation 门禁证据；这避免用户重复保存时把助手草稿误标为手工草稿。
- 当草稿内容被保存回 published 内容时，API DTO 和 Web 本地乐观状态都会清除 `draftSource`；干净文件不再携带过期的 manual / assistant 来源标签。
- Diff 行来源被提升为 `DiffSource = DraftSource | "snapshot" | ""`，让草稿来源和 Diff 标注共享同一套领域语义，减少前后端重复裸联合类型。
- Skill 文件包的文件集合被提升为共享领域类型 `SkillFileMap`；API 存储、DTO、校验、Diff 和 Agent View helper 使用同一命名，避免各处重复 `Record<string, SkillFileState>`。
- `SkillFileMap` 保持字符串键是刻意的加载边界设计：legacy 或非法包路径会先保留下来，由 shared validation 报告问题，再由 `EditableSkillPackagePath`、`ResourcePackagePath` 和 Agent View helper 决定哪些路径可编辑、可作为资源或可对 agent 可见。
- 资源草稿状态被提升为共享领域类型 `ResourceDraftState`；文件工作区、Agent View resource list 和 shared helper 使用同一套 `clean`、`draft`、`new`、`deleted` 状态，避免前端通过 DTO 索引类型间接引用。
- 可编辑路径、资源路径和资源类型进一步收窄为 `EditableSkillPackagePath`、`ResourcePackagePath` 与 `ResourceFileKind`；API 归一化后的路径保留 Skill 包语义，Agent View resource list 不能再表达 `skill` / `yaml` 这类非资源类型。`isResourcePackagePath` 复用非法包路径规则，`references/`、`references//x`、`references/../x` 不会被提前收窄成资源路径。
- 自动生成的默认资源路径也会重新经过 `normalizeResourcePath`，而不是只用 TypeScript 断言；这让文件工作区资源命名继续受空段、反斜杠、`..` 和资源目录边界约束。
- `SkillDto.fileOrder` 和 `SkillDto.changedFiles` 进一步收窄为 `EditableSkillPackagePath[]`；服务端 DTO 投影只输出可编辑包路径，Web 选中文件和本地草稿保存链路不会再把任意字符串当作可编辑文件。
- Workspace 文件树的草稿 badge 和目录级草稿计数直接从 `SkillDto.changedFiles` 派生为 `changedFileSet`，不再在组件内重复比较 `draft` 与 `published`；结构烟测固定该边界，避免 UI 状态来源和 DTO 契约分叉。
- 写侧请求 DTO 同步收窄路径边界：`SaveDraftFileRequest.path`、`MarkDiffReviewedRequest.filePath` 与 `CompareVersionsRequest.filePath` 使用 `EditableSkillPackagePath`，资源新增、移动和删除请求使用 `ResourcePackagePath`；运行时 guard 仍在 API service 层保留。
- 版本比较响应 DTO 也保留路径边界：`VersionDiffResponse.filePath` 使用 `EditableSkillPackagePath`，避免前端拿到 Diff 结果后把已比较文件路径重新放宽成任意字符串。
- 后端历史版本快照 `VersionSnapshot` 以 `EditableSkillPackagePath` 为键，快照集合使用 `VersionSnapshotMap` 命名，版本 Diff 和回滚快照不会重新引入 Skill 文件包外路径。
- Workspace 的文件上下文、预览、issue 计数和 Diff source helper 也使用 `EditableSkillPackagePath`；资源页会先把空选中态收窄掉，再进入预览或编辑调用，避免 UI 空状态被当作包路径传递。
- Workspace 草稿 Diff 的 source label 使用 `SkillFileState.draftSource` 投影 manual / assistant / imported 来源，历史版本比较仍使用 `snapshot`；前端不再根据 `SKILL.md` demo 行号推断助手来源。
- Skill 中心选中 Skill 后的页面跳转回调收窄为 `SkillRequiredPage`，避免带 Skill id 的工作流入口误指向 Skill 中心这类不绑定具体 Skill 的页面。
- Agent View 来源被提升为共享领域类型 `AgentViewSource`；DTO 和 `buildAgentView` 使用同一套 draft / published 来源语义，避免草稿预览与已发布读取面分叉。
- Agent View DTO 边界进一步收敛到 `SkillDto.agentViewDraft` / `SkillDto.agentViewPublished`：用户侧 DTO 可以同时展示草稿预览和已发布基线，前端组件层也要求这两面视图必填；published surface 仍来自发布包投影，助手生成的 draft-only resource 不会混入 agent 可读基线。
- 发布门禁证据失效逻辑集中在 API 服务内；草稿、资源、发布基线或回滚变化后，旧的 Diff 审查和校验结果不会继续作为发布依据。
- `SKILL.md` 中提到的 `scripts/`、`references/`、`assets/` 资源路径会在 shared 校验中与草稿文件包对齐；缺失或已删除资源会形成发布阻断，避免 agent 按事实来源读取不存在的资源。
- 发布版本快照从清理后的 published 文件包生成；资源删除发布后，新版本快照不会保留空内容资源路径。
- API 和 Web workspace 的 `build` / `typecheck` 脚本通过 npm lifecycle 先构建 `packages/shared`，避免单独运行工作区命令时读到过期的共享 Skill 契约输出。
- 根级 `tsconfig.base.json` 开启 `noUnusedLocals` 和 `noUnusedParameters`，让 shared、API 和 Web 的 typecheck 同时拦截未使用的局部变量、导入和参数，避免领域类型收窄后留下无效代码路径。
- Web 入口会显式校验 `#root` DOM 挂载点存在后再创建 React root；入口不再用类型断言隐藏 HTML 页面壳假设，避免页面壳变更时静默失败。
- 前端从 `@skill-hub/shared` 直接命名导入运行时 helper，并用 `type` 标记纯类型成员；共享领域类型和运行时 helper 在源码层面更容易区分，减少 namespace 解构带来的间接引用。
- 前端复用状态 class 的地方收敛为 `UiTone = "ok" | "warn" | "bad" | "info"`；生命周期、Agent 访问、资源状态、工作流条、门禁 checklist 和步骤组件不再接受任意字符串状态，降低 UI 状态扩散风险。
- 生命周期、Agent 访问和助手策略的展示标签 / tone 使用以共享联合类型为键的 `Record` map；后续新增领域状态时，TypeScript 会要求同步补齐 UI 展示映射。
- 草稿来源徽标、资源草稿状态标签和 Diff 来源标签也收敛为模块级 typed `Record` map，分别以 shared `DraftSource`、`ResourceDraftState` 和 `DiffSource` 为键；Workspace 文件树、文件上下文和 Diff 视图复用同一组草稿来源 helper，避免重新散落领域文案或回退逻辑。
- Workspace workflow bar 和发布门禁 checklist 共用 `ToneStatusItem` 状态项形状；可见状态行统一表达 label、value 和 `UiTone`，避免两个门禁视图各自维护重复 inline 类型。
- Standalone sharing capability 预览、Access Policy 摘要和 token 管理已退出当前最小 UI；agent 只读边界通过 Workspace 内 Agent View 和 published read endpoints 表达。
- `ResourceDraftState` 的 UI tone 映射收敛为 exhaustive typed `Record` map，避免资源草稿状态通过散落 `if` 分支推导 CSS 状态；后续新增 union 值时需要同步补齐 tone。

## Workflow

```mermaid
flowchart LR
  SkillCenter[Skill Center] --> Workspace[Workspace]
  Workspace --> Draft[Edit draft]
  Draft --> Diff[Review Diff]
  Diff --> Validate[Run validation]
  Validate --> Confirm[User confirms publish]
  Confirm --> Version[Immutable version]
  Version --> AgentView[Published Agent View]
  Version --> History[Version history]
  History --> Compare[Compare versions]
  Compare --> RollbackConfirm[User confirms rollback]
  RollbackConfirm --> Version
```

## Verification

已建立的验证入口：

```bash
npm run verify
```

单项验证命令：

```bash
npm run lint
npm run lint -w @skill-hub/shared
npm run lint -w @skill-hub/api
npm run lint -w @skill-hub/web
npm run typecheck
npm run build
npm run test:structure
npm run test:contracts
npm run test:hooks
npm run smoke:local
npm test
npm run docker:config
git diff --check
```

`npm run verify` 是当前一键交付检查入口，会依次运行类型检查式 lint、完整构建、结构/契约/hook 测试和 Docker Compose 配置校验。

根级 `npm run lint` 和各 workspace `lint` 入口当前都收敛到 TypeScript typecheck；API / Web 工作区命令仍会先通过 npm lifecycle 刷新 `packages/shared` 编译产物。
根级 TypeScript 配置同时开启 unused locals / parameters 检查，因此 `npm run typecheck` 和 `npm run verify` 会覆盖未使用导入、局部变量和参数这类代码质量问题。

`git diff --check` 用于交付前检查当前补丁是否存在空白错误；它不包含在 `npm run verify` 中，适合作为最终自检的轻量补充。

`npm run smoke:local` 是本地 dev server 冒烟入口，不放入 `verify`。它假设另一个终端已经运行 `npm run dev`，然后检查默认 Web `http://127.0.0.1:5173/` 和 API health `http://127.0.0.1:3101/api/health`；可通过 `WEB_URL` 和 `API_HEALTH_URL` 覆盖端口。

单独执行 `npm run build -w @skill-hub/api`、`npm run typecheck -w @skill-hub/api`、`npm run build -w @skill-hub/web` 或 `npm run typecheck -w @skill-hub/web` 时，也会先刷新 `packages/shared` 编译产物，确保 API / Web 使用最新共享类型和领域 helper。

`test:structure` 覆盖目标工程骨架、workspace manifests、Dockerfile、README、UI 原型目录 source-of-truth 和旧独立页面标识、`self_docs` 交付文档、`.codex` hook wiring、Docker Compose 服务图、`SkillMarkdownMeta` / `SkillFileMap` / `VersionSnapshotMap` 等共享类型边界、AgentController 源码只读边界和产品边界短语，确保实现仍围绕 Skill 文件包工作区、`SKILL.md` 事实来源、非普通 CRUD 后台和 agent 默认只读边界。

`test:contracts` 覆盖：

- agent 只读取 published Agent View。
- 已发布 Skill 新增 `SKILL.md` 草稿或 draft-only resource 后，Agent controller 仍只返回 published 描述、published Agent View 和已发布资源清单。
- 已发布 Skill 新增 `SKILL.md` 草稿后，Agent controller 的 discovery list 仍返回 published 描述和当前 published version，不暴露草稿摘要。
- 已发布 Skill 由助手新增 reference 资源草稿后，Agent controller 仍不泄漏助手草稿路径、草稿正文或 draft-only resources。
- 同一 Skill 的用户侧 API 可以看到草稿 `SKILL.md` 派生的描述和 draft 状态，agent 侧 API 仍只看到 published `SKILL.md` 派生的描述且 `changedFiles` 为 0。
- 修改 `agents/openai.yaml` 只影响展示 metadata，不能替换用户侧或 agent 侧摘要中的 `SKILL.md` 名称和描述事实来源。
- 平台生成的 `SKILL.md` frontmatter 和 `agents/openai.yaml` metadata 会转义 YAML 敏感输入；描述包含冒号、井号或换行时仍可被解析并保持事实来源。
- 助手更新含 YAML 敏感 description 的 `SKILL.md` frontmatter 时仍能通过 shared helper 保持 frontmatter 可解析，并保留原 Markdown 正文。
- 未发布草稿 Skill 不出现在 agent readable list。
- 未发布草稿 Skill 在平台摘要中显示为 agent disabled，且不能通过 Skill 中心的 agent-readable 筛选被选中。
- agent 读取未发布草稿 Skill 摘要会被 API 拒绝。
- agent 读取未发布、disabled 或 restricted Skill 的 summary、Agent View 和 resources 三个具体 Skill 读取入口都会被 API 拒绝。
- publish 缺少 `confirmed` 会被 API 拒绝。
- rollback 缺少 `confirmed` 会被 API 拒绝。
- rollback 目标必须等于刚比较过的版本，不能先比较一个版本再确认切换到另一个版本。
- version compare 和 rollback 目标必须是已存在的历史版本，不能把当前发布版本或任意不存在版本作为无意义的比较或回滚目标。
- version compare 只能针对当前发布版本或目标版本快照中存在的 Skill 包文件；draft-only 路径不能作为回滚前比较证据。
- rollback 改变 published 基线后会重置 Diff 审查和校验状态，不能复用旧发布门禁证据。
- rollback 只切换 published 指针和 published 内容，用户当前草稿不会被历史版本覆盖。
- rollback 前没有草稿差异的文件在回滚后仍保持 clean，`draft` 与目标 published 内容一致且没有过期 `draftSource`。
- rollback 后原当前版本仍可作为历史版本通过公开 version compare API 比较，防止历史快照被指针切换改写。
- 非法包路径会被 API 拒绝。
- 资源新增、移动和删除 API 会拒绝空资源名、空路径段和 `..` 路径穿越，避免仅凭 `scripts/`、`references/`、`assets/` 前缀绕过文件包边界。
- 缺失或非字符串的文件路径、草稿内容、助手消息、资源内容、发布版本、发布说明和回滚目标会返回受控 Bad Request。
- 非对象创建请求和非法标签数组会返回受控 Bad Request。
- `agent: disabled` 和 `agent: restricted` 会让 agent 读取入口拒绝读取；恢复 `read-only` 后仍只允许读取已发布 Agent View 和资源清单。
- lifecycle 受限的已发布 Skill 即使保存策略为 readable，也会在摘要、版本标签和 agent 读取入口中按 restricted 生效。
- AgentController 不暴露用户工作流写侧方法；契约测试会断言没有 Skill 创建、草稿写入、Diff 审查、校验、发布、资源修改、版本比较、回滚或权限保存入口挂到 agent controller 上。
- 服务返回的 `SkillDto` 会隔离可变内部状态；契约测试会修改返回 DTO 的文件、助手消息和审计记录，并断言内部 store 不被污染。
- 发布、回滚和助手请求中的布尔字段必须是布尔值，不能通过 `"true"` / `"false"` 字符串触发确认或草稿修改路径。
- 非 Skill 包路径例如 `tmp/outside.md` 不会被作为资源暴露给 Agent View。
- 资源目录下的 YAML 文件按所在目录推断资源类型，而不是仅按扩展名推断为 metadata YAML。
- 助手仅生成发布说明时不会重置 Diff / validation 状态。
- 助手无实际草稿变更时保留原有 `draftSource`、Diff 审查状态和 validation 结果。
- 手工保存与当前草稿完全相同的文件内容时，不会重标 `draftSource`，也不会重置 Diff 审查状态或 validation 结果。
- 手工保存回 published 内容时会清除 `draftSource`，前端本地草稿状态也按同一规则处理，避免干净文件显示过期来源。
- 资源状态覆盖 `clean`、`draft`、`new`、`deleted`。
- 资源新增、重命名/移动、删除都会进入草稿流转。
- draft-only resource 不会出现在 published Agent View。
- `SKILL.md` 引用不存在或已删除的 package resource 时，校验会返回发布阻断，发布 API 会拒绝确认请求。
- 发布资源删除后，新的版本快照不再保留被删除资源路径。
- 资源删除发布后的快照行为通过版本比较 API 验证，不依赖 `SkillsService` 内部存储结构。

一次交付验证在 2026-05-22 执行过：

```bash
npm run verify
git diff --check
```

结果通过。根级和 workspace 级 `npm run lint` 当前等价于 TypeScript typecheck。`npm run docker:config` 校验 compose 文件、服务图和容器 healthcheck 配置合法性；`git diff --check` 校验当前补丁没有空白错误。

Docker 快速部署路径也已补充验证：

```bash
docker compose build
API_PORT=3102 WEB_PORT=5174 docker compose up -d
docker compose ps
curl http://127.0.0.1:5174/
curl http://127.0.0.1:3102/api/health
curl http://127.0.0.1:3102/api/agent/skills
docker compose down
```

结果通过。Compose 现在包含 API/Web healthcheck，Web 等待 API healthy 后启动。agent 只读验收使用 `/api/agent/skills`，不再生成 token。默认 API host port `3000` 在本机被既有 `ssh` 进程占用，因此 compose 支持通过 `API_PORT` / `WEB_PORT` 覆盖 host port；默认端口仍保持 Web `5173`、API `3000`。

本地 dev server 路径也已补充验证：

```bash
npm run dev
npm run smoke:local
```

结果通过。当前 Codex 沙箱会阻止监听本地端口和访问本地 HTTP 服务，因此这两步验证在本环境中需要提升权限运行；实际服务地址为 Web `http://localhost:5173/`，API `http://localhost:3101/api`。

2026-05-23 补充验证过当前本地交付闭环：

```bash
npm run lint
npm test
npm run build
npm run docker:config
git diff --check
rg -n "[ \t]+$" apps packages scripts README.md self_docs package.json tsconfig.base.json docker-compose.yml Dockerfile.api Dockerfile.web .dockerignore .gitignore
npm run dev
npm run smoke:local
```

结果通过。`npm run dev` 与 `npm run smoke:local` 在当前 Codex 沙箱内需要提升权限才能监听和访问 localhost；验证结束后已停止本轮启动的 Web/API dev server。该轮没有重新执行完整 `docker compose up --build` 容器运行验证，只重新确认了 Compose 配置解析和本地 dev server smoke。

2026-05-23 针对 YAML 生成修复补充验证过一键交付入口：

```bash
npm run verify
git diff --check
rg -n "[[:blank:]]$" packages/shared/src/index.ts scripts/contract-smoke.cjs package.json docker-compose.yml README.md self_docs
```

结果通过。该轮没有重新执行 `docker compose up --build` 或 `npm run smoke:local`；变更只影响 shared YAML 生成函数，`verify` 已覆盖类型检查、完整构建、契约测试、hook 测试和 compose 配置解析。

2026-05-23 针对结构化 `SKILL.md` frontmatter 更新和本地可运行性补充验证：

```bash
npm run verify
npm run dev
npm run smoke:local
git diff --check
rg -n "[[:blank:]]$" packages/shared/src/index.ts apps/api/src/skills.service.ts scripts/contract-smoke.cjs README.md self_docs/implementation-summary.md package.json docker-compose.yml
```

结果通过。`npm run dev` 和 `npm run smoke:local` 在当前 Codex 沙箱内需要提升权限才能监听和访问 localhost；验证结束后已停止本轮启动的 Web/API dev server。该轮没有重新执行完整 `docker compose up --build` 容器运行验证，只重新确认了 Compose 配置解析和本地 dev server smoke。

2026-05-23 针对编辑器边界、Diff 视图去重、legacy JSON store 归一化和交付闭环补充验证：

```bash
npm run verify
git diff --check
```

结果通过。`npm run verify` 覆盖 typecheck 式 lint、完整 build、structure smoke、contract smoke、Codex hook 测试和 `docker compose config`。本轮未重新执行 `npm run smoke:local`，因为该命令需要先启动 `npm run dev`；本地 dev server 与 Docker 运行路径已经记录在 `README.md` 和 `self_docs/docker-runbook.md`。

2026-05-23 针对 legacy Skill 记录归一化补充验证：

```bash
npm run typecheck -w @skill-hub/api
npm run test:contracts
npm run test:structure
git diff --check
```

历史结果通过。该轮曾覆盖旧 JSON demo store 缺少 token 相关字段时的兼容投影；当前最小后端已移除 token 生成接口，仍保留的有效边界是 API 能投影 DTO，并让 agent 只读取 published `SKILL.md` 摘要。

2026-05-23 针对共享领域值常量收敛补充验证：

```bash
npm run typecheck -w @skill-hub/api
npm run typecheck -w @skill-hub/web
npm run test:contracts
npm run test:structure
git diff --check
```

结果通过。共享层现在导出文件类型、草稿来源、生命周期状态、校验 severity、Agent 访问状态、Agent 版本标签和版本状态的运行时允许值；API legacy store 归一化复用这些常量，结构烟测防止 service 重新复制相同领域字面量数组。

2026-05-23 针对文档交付闭环补充验证：

```bash
npm run test:structure
git diff --check
```

结果通过。`self_docs/next-steps.md` 已补充 Domain Value Constant 和 Legacy Store Normalization 的后续维护边界，并继续保留“术语表”和“参考文献”。

2026-05-23 针对 Workspace 右侧 inspector 状态徽标补充验证：

```bash
npm run typecheck -w @skill-hub/web
npm run build -w @skill-hub/web
npm run test:structure
git diff --check
```

结果通过。Workspace 右侧校验、版本和助手 tab 现在直接展示状态徽标，结构烟测固定 `getInspectorStatus` 和 `.inspect-tab-badge`，避免右侧上下文入口退回无状态标签。

2026-05-23 针对 agent published `SKILL.md` 有效性边界补充验证：

```bash
npm run typecheck -w @skill-hub/api
npm run test:contracts
npm run test:structure
git diff --check
```

结果通过。Agent readable guard 现在要求 published `SKILL.md` 可解析并包含 name、description 和正文；契约测试覆盖 legacy store 中非空但无效的 published core 不进入 agent-readable list，具体 Skill agent summary 读取也会被拒绝。

2026-05-23 针对 agent-readable `SKILL.md` shared helper 收敛补充验证：

```bash
npm run typecheck -w @skill-hub/api
npm run test:contracts
npm run test:structure
git diff --check
```

结果通过。`hasAgentReadableSkillMarkdown` 现在位于 `packages/shared`，API 的 published surface 判断复用该 helper，契约测试直接覆盖有效 frontmatter、无 frontmatter 和缺少 description 的 `SKILL.md` 内容。

2026-05-23 针对 Registry 新建/导入入口、发布门禁证据失效、类型边界收紧和完整可运行性补充验证：

```bash
npm run typecheck
npm run test:contracts
npm run test:structure
npm run verify
git diff --check
```

结果通过。Registry 页面动作区现在同时暴露新建 Skill 与导入文件包；契约测试覆盖 Diff/validation 已通过后再次编辑草稿会失效旧发布门禁证据；结构烟测固定 Registry 的 `SkillRequiredPage` 跳转边界、legacy store 的 `isRecord` guard 和自动资源路径的 `normalizeResourcePath` guard；`npm run verify` 进一步覆盖 typecheck 式 lint、完整 build、structure smoke、contract smoke、Codex hook 测试和 `docker compose config`。

2026-05-23 针对最近前端工作台、后端契约、共享类型和文档闭环的最终交付验证：

```bash
npm run verify
git diff --check
git check-ignore -v apps/web/dist apps/api/dist packages/shared/dist apps/web/node_modules apps/api/node_modules packages/shared/node_modules apps/api/.data
```

结果通过。`npm run verify` 覆盖 typecheck 式 lint、完整 build、structure smoke、contract smoke、Codex hook 测试和 `docker compose config`；`git diff --check` 确认当前补丁无空白错误；`git check-ignore` 确认构建产物、依赖目录和 API demo 数据目录不会作为交付源码误提交。本轮未重新启动 dev server 或 Docker 容器运行实例，运行路径仍以 `README.md` 和 `self_docs/docker-runbook.md` 为准。

2026-05-23 针对 `VersionSnapshotMap` 类型整理和完整可运行性补充验证：

```bash
npm run typecheck -w @skill-hub/api
npm run test:structure
npm run test:contracts
npm run verify
git diff --check
git check-ignore -v apps/web/dist apps/api/dist packages/shared/dist apps/api/node_modules apps/web/node_modules packages/shared/node_modules apps/api/.data
```

结果通过。`VersionSnapshotMap` 只命名了后端版本快照集合类型，没有改变运行时行为；结构烟测现在固定 `VersionSnapshotMap`、`SkillRecord.versionSnapshots` 和 legacy store snapshot normalization 的类型边界。`npm run verify` 再次覆盖 typecheck 式 lint、完整 build、structure smoke、contract smoke、Codex hook 测试和 `docker compose config`。本轮未重新启动 dev server 或 Docker 容器实例；本地 `npm run dev` + `npm run smoke:local` 和 Docker `docker compose up --build` 的运行路径仍以 `README.md` 与 `self_docs/docker-runbook.md` 为准。

2026-05-23 针对 Workspace 文件树 `changedFiles` DTO 边界收敛和可运行性补充验证：

```bash
npm run typecheck -w @skill-hub/web
npm run test:structure
npm run verify
git diff --check
git check-ignore -v apps/web/dist apps/api/dist packages/shared/dist apps/api/node_modules apps/web/node_modules packages/shared/node_modules apps/api/.data
```

结果通过。Workspace 文件树现在使用 `changedFileSet = new Set(skill.changedFiles)` 来驱动文件级草稿 badge 和目录级 draft count；结构烟测固定该实现边界，避免后续重新在 UI 内复制 draft-vs-published 比较。`npm run verify` 覆盖 typecheck 式 lint、完整 build、structure smoke、contract smoke、Codex hook 测试和 `docker compose config`；本轮没有启动 dev server 或实际运行 Docker 容器，运行路径仍以 `README.md` 和 `self_docs/docker-runbook.md` 为准。

2026-05-23 针对 Workspace Agent View DTO 边界和文档交付闭环补充验证：

```bash
npm run test:structure
git diff --check
```

结果通过。Workspace Agent View 现在在文档中明确表达 `Draft preview` 与 `Published read-only` 的对照关系，Web 消费 `SkillDto.agentViewDraft` / `SkillDto.agentViewPublished`，不在前端重新构造 agent 视图；README 与后续交付说明也同步记录该边界。该轮属于文档与结构边界更新，没有重新执行 `npm run smoke:local` 或 Docker 容器运行实例；完整 `npm run verify` 已在上一轮通过。

2026-05-23 针对 Agent View DTO 必填边界和完整交付验证补充：

```bash
npm run typecheck -w @skill-hub/web
npm run test:structure
npm run verify
git diff --check
git check-ignore -v apps/web/dist apps/api/dist packages/shared/dist apps/api/node_modules apps/web/node_modules packages/shared/node_modules apps/api/.data
```

结果通过。Workspace 的 draft Agent View 和 published baseline 在前端组件 props 中都收紧为必填 `AgentView`，结构烟测固定 `agentView={skill.agentViewDraft}`、`publishedView={skill.agentViewPublished}` 和两个必填 prop 类型；`npm run verify` 覆盖 typecheck 式 lint、完整 build、structure smoke、contract smoke、Codex hook 测试和 `docker compose config`。本轮没有重新启动 dev server 或 Docker 容器实例；本地 `npm run dev` + `npm run smoke:local` 与 Docker `docker compose up --build` 的运行路径仍以 `README.md` 与 `self_docs/docker-runbook.md` 为准。

2026-05-23 针对 API audit severity 类型收口和完整交付验证补充：

```bash
npm run typecheck -w @skill-hub/api
npm run test:structure
npm run test:contracts
npm run verify
git diff --check
```

结果通过。`SkillsService.audit` 使用 shared `ValidationSeverity`，结构烟测固定该边界，避免 API service 重新手写 good / warn / bad 联合类型；`npm run verify` 覆盖 typecheck 式 lint、完整 build、structure smoke、contract smoke、Codex hook 测试和 `docker compose config`。本轮没有重新启动 dev server 或 Docker 容器实例；运行路径仍以 `README.md` 与 `self_docs/docker-runbook.md` 为准。

2026-05-23 针对 Workspace Diff source 投影和交付验证补充：

```bash
npm run typecheck -w @skill-hub/web
npm run test:structure
npm run verify
git diff --check
```

结果通过。Workspace draft Diff source 现在使用 `SkillFileState.draftSource`，结构烟测固定该边界，避免 UI 层用 `SKILL.md` 示例行号重新推断 manual / assistant 来源；历史版本比较仍通过 shared `DiffSource` 的 `snapshot` 表达。`npm run verify` 覆盖 typecheck 式 lint、完整 build、structure smoke、contract smoke、Codex hook 测试和 `docker compose config`。本轮没有重新启动 dev server 或 Docker 容器实例；本地运行路径仍以 `README.md` 与 `self_docs/docker-runbook.md` 为准。

2026-05-23 针对验证、测试与可运行性交付闭环复核：

```bash
npm run verify
git diff --check
```

结果通过。`npm run verify` 在该次复核中覆盖 typecheck 式 lint、shared/api/web 完整 build、structure smoke、contract smoke、Codex stop hook 测试和 `docker compose config`；`git diff --check` 确认当时补丁没有空白错误。该轮没有重新执行 `npm run smoke:local`，因为该命令要求另一个终端已经运行 `npm run dev`；也没有执行完整 `docker compose up --build` 容器运行实例，Docker 快速部署路径仍以 `README.md` 和 `self_docs/docker-runbook.md` 记录为准。当前最新交付验证以 `self_docs/ui-simplification-delivery-closure.md` 为准。

2026-05-23 针对本地可运行性补充验证：

```bash
npm run verify
npm run dev
npm run smoke:local
git diff --check
docker compose ps --all --format json
docker compose up --build -d
API_PORT=3101 WEB_PORT=5174 docker compose up --build -d
WEB_URL=http://127.0.0.1:5174 API_HEALTH_URL=http://127.0.0.1:3101/api/health npm run smoke:local
docker compose down
```

结果通过。`npm run verify` 覆盖 typecheck 式 lint、完整 build、structure smoke、contract smoke、Codex stop hook 测试和 `docker compose config`。随后启动本地 Web `http://localhost:5173/` 与 API `http://localhost:3101/api`，`npm run smoke:local` 确认 Web 根路径和 API health 端点可访问。当前 Codex 沙箱下监听和访问 localhost 需要提升权限；验证结束后已停止本轮启动的 Web/API dev server。本轮仍未重新执行完整 `docker compose up --build` 容器运行实例，Docker 实际运行记录以 `self_docs/docker-runbook.md` 为准。

2026-05-23 针对 draft Diff 合约和前端状态收敛补充：

```bash
npm run typecheck -w @skill-hub/web
npm run typecheck -w @skill-hub/api
npm run test:contracts
npm run test:structure
npm run verify
git diff --check
```

结果通过。后端新增 draft-vs-published Diff 读取合约，`DraftDiffResponse` 明确返回 Skill DTO、Diff 行、基线版本、目标草稿和已比较文件路径；前端通过 `fetchDraftDiff` / `reviewDraftDiff` 消费该合约，并在 Diff 审查时再写入用户已查看证据。这样 UI 不再把 draft Diff 的语义长期复制为独立本地规则，后续接入 Monaco DiffEditor 时也应继续从平台 API 获取 Diff 结果和发布门禁状态，而不是让完整 VS Code Web / Workbench 直接绕过草稿、Diff、校验、发布确认和 agent 只读边界。本轮未重新执行 `npm run smoke:local` 或完整 `docker compose up --build` 容器运行实例；运行路径仍以 `README.md` 与 `self_docs/docker-runbook.md` 为准。

2026-05-23 针对 draft Diff 真实变更文件边界补充：

```bash
npm run verify
git diff --check
```

结果通过。`compareDraft` 与 `markDiffReviewed` 现在共享 `requireChangedDraftFiles` 前置条件；读侧 `DraftDiffResponse.filePath` 记录实际比较文件，写侧 `MarkDiffReviewedRequest.filePath` 只允许提交可编辑 Skill 包路径。API 会拒绝显式请求没有草稿差异的 clean 文件，也会拒绝非对象 `diff-reviewed` 请求体；Web Diff 审查入口通过 `resolveDraftDiffReviewFile` 切到真实变更文件，并把实际比较过的文件路径提交给 `diff-reviewed`。结构烟测和契约烟测已覆盖该边界，防止 clean 文件被误用为其它草稿变更的发布门禁审查证据。

2026-05-23 历史记录：Workspace 共享中心入口、回滚 former-current 快照比较和文档闭环补充：

```bash
npm run test:structure
git diff --check
rg -n "[[:blank:]]$" README.md self_docs/implementation-summary.md self_docs/next-steps.md scripts/structure-smoke.cjs
```

历史结果通过。该轮曾记录 Workspace 顶栏直达共享中心的入口；当前已废弃共享中心入口，保留的有效结论是回滚后原当前版本仍能通过公开 version compare API 作为历史快照比较。

2026-05-23 针对 `AgentPolicyMode` 类型收敛和完整可运行性复核：

```bash
npm run typecheck
npm run test:structure
npm run test:contracts
git diff --check
npm run verify
```

结果通过。`AgentPolicyMode` 已收敛为 `read-only | AgentAccessMode`，`AGENT_POLICY_MODES` 复用 `AGENT_ACCESS_MODES`，避免 agent 策略允许值和有效访问状态两组字面量长期分叉。后续第 274 轮又将策略输入进一步收窄为 `read-only | restricted | disabled`，由映射 helper 转换到有效 `AgentAccessMode`，避免 API 策略 payload 直接接受 `readable` 生效状态。`npm run verify` 覆盖 typecheck 式 lint、完整 build、structure smoke、contract smoke、Codex stop hook 测试和 `docker compose config`。本轮未重新执行 `npm run smoke:local` 或 `docker compose up --build`，本地 HTTP smoke 和完整 Docker 运行记录仍以 `README.md` 与 `self_docs/docker-runbook.md` 为准。

2026-05-23 历史记录：Access Policy 摘要派生和完整可运行性复核：

```bash
npm run typecheck -w @skill-hub/web
npm run test:structure
git diff --check
npm run typecheck
npm run verify
```

历史结果通过。该轮 Access Policy 摘要、capability 预览和相关 helper 已随当前最小交付收敛而废弃；仍有效的验证口径是 `npm run verify` 覆盖 typecheck 式 lint、完整 build、structure smoke、contract smoke、Codex stop hook 测试和 `docker compose config`。

`test:hooks` 覆盖：

- 只有最新用户输入精确为 `stop` 或 `/stop` 时 Stop hook 放行。
- 普通输入、旧 done marker、`stop!`、嵌入式 stop 文本和无效 JSON 都不会放行。

2026-05-23 针对 `SkillMarkdownMeta` 文档闭环补充验证：

```bash
npm run test:structure
git diff --check
rg -n 'SkillMarkdownMeta|test:structure|术语表|参考文献|References|Glossary' README.md self_docs/implementation-summary.md self_docs/next-steps.md self_docs/docker-runbook.md
```

结果通过。README 和交付摘要现在明确 `test:structure` 覆盖 `SkillMarkdownMeta` / `SkillFileMap` / `VersionSnapshotMap` 等共享类型边界，`self_docs` 继续保留“术语表”和“参考文献”。本轮是文档闭环更新，没有重新执行 `npm run verify`、`npm run smoke:local` 或完整 `docker compose up --build` 容器运行实例。

2026-05-23 针对 React hook 依赖收敛后的完整交付验证闭环：

```bash
npm run verify
git diff --check
rg -n "npm run dev|npm run smoke:local|docker compose up --build|docker:config|docker compose config" README.md self_docs package.json
git status --short
```

结果通过。`npm run verify` 覆盖 typecheck 式 lint、shared/api/web 完整 build、structure smoke、contract smoke、Codex stop hook 测试和 `docker compose config`；`git diff --check` 确认当前补丁没有空白错误；文档检索确认本地 `npm run dev` + `npm run smoke:local` 和 Docker `docker compose up --build` 路径仍记录在 README、`self_docs/docker-runbook.md` 与相关交付说明中。本轮未重新启动 dev server，也未重新执行完整 Docker 容器运行实例；实际运行路径和剩余风险仍以 README、runbook 和下方风险清单为准。

2026-05-23 针对 `AgentPolicyMode` 收窄后的文档交付闭环：

```bash
npm run test:structure
git diff --check
! rg -n "[[:blank:]]$" README.md self_docs/implementation-summary.md
rg -n "AgentPolicyMode|AGENT_POLICY_MODES|readable|npm run verify|npm run smoke:local|docker compose up --build" README.md self_docs/implementation-summary.md self_docs/docker-runbook.md
```

结果通过。README 已明确 `AgentPolicyMode` 只接受 `read-only | restricted | disabled`，`read-only` 再映射到有效 `AgentAccessMode.readable`，而 `readable` 不作为策略 payload 输入；交付摘要继续保留“术语表”和“参考文献”。本轮是文档闭环更新，使用结构烟测和空白检查确认文档仍满足项目规则；完整 `npm run verify` 已在上一轮验证通过，没有重新启动 dev server、运行 `npm run smoke:local` 或完整 `docker compose up --build` 容器实例，运行路径和剩余风险仍以 README、`self_docs/docker-runbook.md` 与下方风险清单为准。

2026-05-23 针对目录结构与 Skill 文件包产品边界复核：

```bash
rg --files
find . -type d -empty -not -path './.git/*' -not -path './node_modules/*' -not -path './apps/*/dist/*' -not -path './packages/*/dist/*'
npm run test:structure
git diff --check
```

结果通过。当前文件树已包含 `.codex`、`apps/web`、`apps/api`、`packages/shared`、`specs/001-skill-workspace`、`self_docs`、`docker-compose.yml`、Web/API Dockerfile 和本地验证脚本；`find` 未发现需要清理的空占位目录。`test:structure` 已固定必需目录、必需文件、非空骨架、workspace 包配置、Docker 快速部署入口，以及 spec / README / self_docs 中“Skill 文件包工作区、不是普通 CRUD 后台、`SKILL.md` 事实来源、agent 默认只读”的产品边界。本轮没有创建新目录或占位文件，也没有重新执行 `npm run verify`、`npm run smoke:local` 或完整 `docker compose up --build`。

2026-05-23 针对 AgentController 路由边界补充验证：

```bash
npm run test:structure
npm run test:contracts
npm run typecheck -w @skill-hub/api
git diff --check
! rg -n "[[:blank:]]$" scripts/structure-smoke.cjs self_docs/implementation-summary.md
```

结构烟测已把路由装饰器枚举扩展到 `Get`、`Post`、`Put`、`Patch`、`Delete` 和 `All`，并明确断言 AgentController 不能暴露写型路由。这样未来如果误给 agent 加上草稿、发布、回滚或其它绕过平台控制的写入口，会先被 route surface 白名单拦截；当前契约烟测继续覆盖 agent 只能读取 published Skill surface，写草稿、发布、回滚、token 和权限策略能力均不在首版后端接口中。本轮没有变更运行路径，也没有重新启动 dev server 或完整 Docker 容器。

2026-05-23 针对 `ResourceDraftState` 类型来源收敛补充验证：

```bash
npm run test:structure
npm run test:contracts
npm run typecheck -w @skill-hub/shared
git diff --check
! rg -n "[[:blank:]]$" packages/shared/src/index.ts scripts/contract-smoke.cjs scripts/structure-smoke.cjs self_docs/implementation-summary.md
```

`ResourceDraftState` 已按共享领域枚举的既有模式改为由 `RESOURCE_DRAFT_STATES` 运行时常量派生，避免资源面板、Agent View resource list、shared helper 和契约烟测各自维护 `clean`、`draft`、`new`、`deleted` 状态集合。结构烟测固定常量和派生类型，契约烟测固定运行时值顺序。本轮只做类型来源收敛，没有改变 API payload、UI 文案、发布门禁或 Docker 运行路径。

2026-05-23 针对完整可运行性和文档闭环复核：

```bash
npm run verify
git diff --check
rg -n "npm run verify|npm run dev|npm run smoke:local|docker compose up --build|npm run docker:config" README.md self_docs/docker-runbook.md self_docs/next-steps.md self_docs/implementation-summary.md package.json
```

结果通过。`npm run verify` 覆盖 typecheck 式 lint、shared/api/web 完整 build、structure smoke、contract smoke、Codex stop hook 测试和 `docker compose config`；`git diff --check` 确认当前补丁没有空白错误；文档检索确认本地 `npm run dev` + `npm run smoke:local`、一键 `npm run verify` 和 Docker `docker compose up --build` 路径仍记录在 README、runbook、后续交付说明和根脚本中。本轮没有启动 dev server，也没有实际执行完整 Docker 容器运行实例；运行时验证仍按 README 和 `self_docs/docker-runbook.md` 单独执行。

2026-05-23 针对 UI 原型目录 source-of-truth 边界复核：

```bash
rg --files
npm run test:structure
git diff --check
! rg -n "[[:blank:]]$" scripts/structure-smoke.cjs self_docs/implementation-summary.md
```

结果通过。`specs/001-skill-workspace/ui/interactive-prototype.html` 仍是主 UI source of truth；`prototype.html`、`wireframes.html` 和 `detailed-series.html` 保持为参考稿，并在结构烟测中固定“最终以 interactive-prototype.html 为准”的从属说明。本轮没有新增目录、空占位文件或运行时代码，只补强目录内多原型文件的产品边界守护。

2026-05-23 针对 Workspace 顶部状态条前端体验守护：

```bash
npm run test:structure
npm run typecheck -w @skill-hub/web
git diff --check
! rg -n "[[:blank:]]$" scripts/structure-smoke.cjs self_docs/implementation-summary.md
```

结构烟测已补充 Workspace 顶部 `Gate`、`Diff`、`Validation` 和 `Agent` 状态 pills 的样式守护：顶部操作区必须可换行，`gate-pill` 必须有稳定高度、圆角和不换行文本，并且 `ok`、`warn`、`bad`、`info` 四种状态都必须存在背景样式。这样后续改 CSS 时，发布门禁、Diff 已查看、校验结果和 agent published read-only 可见性不会退化成不可扫描的普通文本。本轮没有改动运行时 JSX 或启动路径，也没有重新启动 dev server。

2026-05-23 针对后端权限策略高权限边界复核：

```bash
npm run test:contracts
npm run test:structure
npm run typecheck -w @skill-hub/api
git diff --check
! rg -n "[[:blank:]]$" scripts/contract-smoke.cjs scripts/structure-smoke.cjs self_docs/implementation-summary.md
```

契约烟测已把 `ELEVATED_POLICY_KEYS` 中的 `publish`、`rollback`、`executeScripts` 和 `scriptExecution` 全部纳入“不能授予”验证；这些字段只能写入 `false`、`deny` 或 `disabled` 这类显式拒绝值。结构烟测同时固定 `validateAccessPolicy` 必须通过 `ELEVATED_POLICY_KEYS` + `DENIED_POLICY_VALUES` 处理高权限字段，并确认 `applyAccessPolicy` 不会应用发布、回滚或脚本执行能力。这样 agent、助手或权限策略保存都不能绕过用户确认和平台发布/回滚门禁。

2026-05-23 针对结构烟测中高权限 key 重复收敛：

```bash
npm run test:structure
npm run typecheck -w @skill-hub/shared
git diff --check
! rg -n "[[:blank:]]$" scripts/structure-smoke.cjs self_docs/implementation-summary.md
```

`scripts/structure-smoke.cjs` 现在从 `packages/shared/src/index.ts` 解析 `ELEVATED_POLICY_KEYS`，再用这组共享领域常量检查 `applyAccessPolicy` 不会应用高权限能力。测试仍固定 `publish`、`rollback`、`executeScripts`、`scriptExecution` 是共享契约中的唯一高权限策略键，但应用层边界检查不再手写第二份列表，降低后续类型常量和结构烟测漂移的风险。

2026-05-23 针对一键验证和运行路径交付闭环复核：

```bash
npm run verify
git diff --check
rg -n "npm run dev|npm run smoke:local|npm run verify|docker compose up --build|npm run docker:config" README.md self_docs/docker-runbook.md self_docs/next-steps.md self_docs/implementation-summary.md package.json
! rg -n "[[:blank:]]$" scripts/contract-smoke.cjs scripts/structure-smoke.cjs self_docs/implementation-summary.md
```

结果通过。`npm run verify` 覆盖 typecheck 式 lint、shared/api/web 完整 build、structure smoke、contract smoke、Codex stop hook 测试和 `docker compose config`；`git diff --check` 确认当前补丁没有空白错误；文档检索确认本地 `npm run dev` + `npm run smoke:local`、一键 `npm run verify` 和 Docker `docker compose up --build` / `npm run docker:config` 路径仍记录在 README、runbook、后续交付说明和根脚本中。本轮没有启动 dev server，也没有执行完整 Docker 容器运行实例；本地 HTTP smoke 和完整容器运行仍按 README 与 `self_docs/docker-runbook.md` 单独执行。

2026-05-23 针对工程源码目录骨架显式守护：

```bash
rg --files
find . -maxdepth 3 -type d -not -path './.git*' -not -path './node_modules*' -not -path './apps/*/dist*' -not -path './packages/*/dist*'
npm run test:structure
git diff --check
! rg -n "[[:blank:]]$" scripts/structure-smoke.cjs self_docs/implementation-summary.md
```

结果通过。`scripts/structure-smoke.cjs` 的必需目录清单现在显式包含 `apps/web/src`、`apps/web/public`、`apps/api/src`、`apps/api/src/controllers` 和 `packages/shared/src`，使 React/Vite、NestJS controller 和 shared contract 的源码边界不只依赖必需文件间接体现。该轮没有创建新目录，也没有改变运行时代码；目录复核仍围绕 Skill 文件包工作区、shared 契约和 Docker 快速部署骨架。

2026-05-23 针对 Workspace 响应式工作台边界守护：

```bash
npm run test:structure
npm run typecheck -w @skill-hub/web
git diff --check
! rg -n "[[:blank:]]$" scripts/structure-smoke.cjs self_docs/implementation-summary.md
```

结果通过。`scripts/structure-smoke.cjs` 现在除了固定桌面端 `250px / main / 330px` 三栏 Web IDE 布局，还检查 `1180px` 以下保留文件树与主工作面、折叠右侧 inspector，以及 `900px` 以下降级为单列可滚动工作台时仍保留 workflow bar 和文件树访问。该轮没有改变 React 运行时代码或 CSS，只补充 smoke 护栏，确保后续前端调整不会把 Skill Workspace 退化成普通表单页或丢失核心工作区入口。

2026-05-23 针对后端 SKILL.md 投影边界守护：

```bash
npm run test:structure
npm run test:contracts
npm run typecheck -w @skill-hub/api
git diff --check
! rg -n "[[:blank:]]$" scripts/structure-smoke.cjs self_docs/implementation-summary.md
```

结果通过。`scripts/structure-smoke.cjs` 现在显式检查 `SkillsService.toSummary` 必须从 draft `SKILL.md` 优先解析用户侧名称和描述，`toPublishedSummary` 必须从 published `SKILL.md` 解析 agent 侧摘要并把 `changedFiles` 固定为 0，`getAgentSkillSummary` 必须复用 published summary 投影。该轮没有改变 API 运行时代码，只补充结构 smoke，防止后续把 agent 读取摘要改成草稿、metadata 或独立表单字段，继续保持 `SKILL.md` 事实来源和 agent 只读 published surface。

2026-05-23 针对 Diff 行类型值收敛：

```bash
npm run test:structure
npm run test:contracts
npm run typecheck -w @skill-hub/shared
git diff --check
! rg -n "[[:blank:]]$" packages/shared/src/index.ts scripts/contract-smoke.cjs scripts/structure-smoke.cjs self_docs/implementation-summary.md
```

结果通过。`packages/shared/src/index.ts` 新增 `DIFF_LINE_KINDS` 和 `DiffLineKind`，并让 `DiffLine.kind` 从该共享值列表推导，保持与 `FILE_KINDS`、`DRAFT_SOURCES`、`RESOURCE_DRAFT_STATES` 等领域值相同的类型设计风格。`contract-smoke` 固定 Diff 行类型集合，`structure-smoke` 检查 DTO 不再回退成内联字符串联合。该轮是 shared contract 的小范围收敛，没有改变 Diff 生成语义或 API payload 字段。

2026-05-23 针对文档与交付闭环复核：

```bash
rg -n "^## 术语表|^## 参考文献|^## Glossary|^## References" self_docs README.md
rg -n "Docker|docker compose|npm run verify|npm run smoke:local|剩余风险|Remaining|TODO|后续" README.md self_docs
rg -n "npm run smoke:local|docker compose up --build|npm run verify" README.md self_docs/docker-runbook.md self_docs/next-steps.md self_docs/implementation-summary.md package.json
git status --short
```

结果通过。README 与 `self_docs/docker-runbook.md`、`self_docs/next-steps.md`、本交付摘要都继续记录本地 `npm run dev` + `npm run smoke:local`、一键 `npm run verify` 和 Docker `docker compose up --build` 路径；整理类文档继续保留“术语表”和“参考文献”。上一轮完整 `npm run verify` 已通过，本轮只做文档覆盖和交付记录复核，没有重新启动 dev server、执行 `npm run smoke:local` 或完整 Docker 容器运行实例，运行时验证仍按 README 与 runbook 单独执行。

2026-05-23 针对 agent-facing 共享标签类型值收敛：

```bash
npm run test:structure
npm run test:contracts
npm run typecheck -w @skill-hub/shared
git diff --check
! rg -n "[[:blank:]]$" packages/shared/src/index.ts scripts/contract-smoke.cjs scripts/structure-smoke.cjs self_docs/implementation-summary.md
```

结果通过。`packages/shared/src/index.ts` 新增 `AGENT_VIEW_SOURCES`、`AGENT_RESOURCE_ACCESS_LABELS` 和 `AGENT_RESOURCE_DEFAULT_EXECUTIONS`，并让 `AgentViewSource`、`AgentResourceAccess` 与 `AgentResourceDefaultExecution` 从对应运行时值列表推导，保持与 `DIFF_LINE_KINDS`、`RESOURCE_DRAFT_STATES` 等共享领域值相同的类型设计风格。`contract-smoke` 固定 draft / published 来源集合和 agent-facing 资源标签集合，`structure-smoke` 检查 Agent View DTO 与资源标签类型不再回退成内联字符串联合。该轮只收敛 shared contract 和测试护栏，没有改变 Agent View payload 字段、资源访问标签文案或草稿 / published 投影语义。

随后完整执行 `npm run verify` 通过，覆盖 typecheck 式 lint、shared/api/web build、structure smoke、contract smoke、Codex stop hook 测试和 `docker compose config`。本轮没有启动长驻 `npm run dev` 服务，也没有执行依赖已启动服务的 `npm run smoke:local`；本地启动路径和 Docker 快速部署路径仍按 README 与 `self_docs/docker-runbook.md` 执行。

2026-05-23 针对文档与交付闭环复核：

```bash
npm run test:structure
rg -n -F "agent-facing resource label constants" README.md
rg -n -F "agent-facing 资源访问 / 默认执行标签常量" self_docs/next-steps.md
rg -n "^## 术语表|^## 参考文献|^## Glossary|^## References" README.md self_docs
git diff --check
! rg -n "[[:blank:]]$" README.md self_docs/next-steps.md self_docs/implementation-summary.md
```

结果通过。README 的 shared contract 和 `test:structure` 说明已补充 `AgentViewSource` 与 agent-facing resource label constants，`self_docs/next-steps.md` 已把 agent-facing 资源访问 / 默认执行标签常量纳入后续维护边界。整理类文档继续保留“术语表”和“参考文献”。本轮是文档闭环更新，没有重新执行完整 `npm run verify`、启动 dev server、运行 `npm run smoke:local` 或完整 `docker compose up --build` 容器实例；最近一次完整 `npm run verify` 已在上一轮通过。

2026-05-23 针对前端 UI tone 类型收敛和文档闭环复核：

```bash
npm run typecheck -w @skill-hub/web
npm run test:structure
npm run verify
git diff --check
! rg -n "[[:blank:]]$" apps/web/src/App.tsx scripts/structure-smoke.cjs README.md self_docs/implementation-summary.md self_docs/next-steps.md
```

历史结果通过。Access Policy decision tone 已随当前最小交付废弃；资源草稿状态 tone 仍收敛为 typed `Record` map，并由结构烟测固定。上一轮完整 `npm run verify` 覆盖 typecheck 式 lint、shared/api/web build、structure smoke、contract smoke、Codex stop hook 测试和 `docker compose config`。

2026-05-23 针对 shared Agent access 映射和文档闭环复核：

```bash
npm run test:structure
rg -n "AGENT_ACCESS_BY_POLICY|AGENT_POLICY_BY_ACCESS|AGENT_VERSION_LABEL_BY_ACCESS|Agent Access Mapping|npm run verify|docker compose up --build|npm run smoke:local|术语表|参考文献|Glossary|References" README.md self_docs packages/shared/src/index.ts scripts/structure-smoke.cjs
git diff --check
! rg -n "[[:blank:]]+$" README.md self_docs/implementation-summary.md self_docs/next-steps.md
```

历史结果通过。`AGENT_ACCESS_BY_POLICY` 与 `AGENT_POLICY_BY_ACCESS` 已随 Access Policy API 移出当前最小交付；当前仍保留 `AGENT_VERSION_LABEL_BY_ACCESS` 来固定 agent 读取边界到版本展示标签的映射。

2026-05-23 针对 shared `isRecord` 类型守卫和交付文档闭环复核：

```bash
npm run test:structure
npm run verify
rg -n "isRecord|Shared Record Guard|npm run verify|docker compose up --build|npm run smoke:local|术语表|参考文献|Glossary|References" README.md self_docs packages/shared/src/index.ts scripts/structure-smoke.cjs
git diff --check
! rg -n "[[:blank:]]+$" README.md self_docs/implementation-summary.md self_docs/next-steps.md
```

结果通过。plain object 运行时收窄已从局部 helper 收敛为 shared `isRecord`，并由 API request body guard、SkillsService legacy store normalize、Web API error payload 解析和 `SKILL.md` frontmatter helper 共同复用；README、后续说明和本交付摘要已同步记录该边界。`npm run verify` 覆盖 typecheck 式 lint、shared/api/web build、structure smoke、contract smoke、Codex stop hook 测试和 `docker compose config`。本轮没有启动 dev server、运行 `npm run smoke:local` 或完整 `docker compose up --build` 容器实例；运行路径和剩余风险仍以 README 与 `self_docs/docker-runbook.md` 为准。

2026-05-23 针对 Skill 中心到共享中心的前端入口复核：

```bash
npm run typecheck -w @skill-hub/web
npm run test:structure
rg -n "共享中心|Workspace Sharing Entry|Skill Center sharing entry" apps/web/src/App.tsx README.md self_docs scripts/structure-smoke.cjs
git diff --check
! rg -n "[[:blank:]]+$" apps/web/src/App.tsx scripts/structure-smoke.cjs README.md self_docs/implementation-summary.md self_docs/next-steps.md
```

历史结果通过。Skill 中心到共享中心的入口已在当前最小 UI 中废弃；现在通过 Skill 中心进入 Workspace，并在 Workspace 内用 Agent View 复核 published read-only agent surface。

2026-05-23 针对 SkillsService 写侧 record guard 的后端边界复核：

```bash
npm run typecheck -w @skill-hub/api
npm run test:structure
npm run test:contracts
rg -n "SkillsService 写侧 record guard|SkillsService write-side record guards|requireRecord<TRecord|if \\(!isRecord\\(value\\)\\)" apps/api/src/skills.service.ts scripts/structure-smoke.cjs README.md self_docs/implementation-summary.md self_docs/next-steps.md
git diff --check
! rg -n "[[:blank:]]+$" apps/api/src/skills.service.ts scripts/structure-smoke.cjs README.md self_docs/implementation-summary.md self_docs/next-steps.md
```

结果通过。`SkillsService.requireRecord` 已复用 shared `isRecord`，与 controller request body guard、legacy store normalize、`SKILL.md` frontmatter 和 Web error payload 的 unknown object 收窄保持同一条边界；结构烟测已固定该写侧 service guard，避免后续新增领域写操作时重新使用裸对象判断。契约烟测继续覆盖发布、回滚、agent published-only 读取、助手建议和资源草稿流转；Access Policy 与 Agent token 已退出当前最小后端接口。本轮没有启动 dev server、运行 `npm run smoke:local` 或完整 `docker compose up --build` 容器实例；运行路径仍以 README 与 `self_docs/docker-runbook.md` 为准。

2026-05-23 针对 Workspace 草稿来源 helper 去重：

```bash
npm run verify
npm run typecheck -w @skill-hub/web
npm run test:structure
git diff --check
rg -n '[[:blank:]]+$' apps/web/src/App.tsx scripts/structure-smoke.cjs README.md self_docs/implementation-summary.md self_docs/next-steps.md
```

结果通过。`npm run verify` 覆盖 typecheck 式 lint、shared / API / Web 完整 build、结构烟测、契约烟测、Codex stop hook 测试和 `docker compose config`。Workspace 现在用 `sourceForDraftChange` 统一 manual / assistant / imported 草稿来源回退，并让 Diff 行来源、文件树草稿徽标和当前文件上下文共同复用该 helper；文件上下文只在 clean 文件上显示 `published`。结构烟测固定该边界，避免后续 UI 重新复制 `file.draftSource ?? "manual"` 或按示例行号推断来源。本轮没有启动 dev server、运行 `npm run smoke:local` 或完整 `docker compose up --build` 容器实例；运行路径仍以 README 与 `self_docs/docker-runbook.md` 为准。

2026-05-23 针对前端入口、发布/回滚顺序守卫和完整验证闭环：

```bash
npm run test:structure
npm run test:contracts
npm run typecheck -w @skill-hub/web
npm run typecheck -w @skill-hub/api
npm run typecheck -w @skill-hub/shared
npm run verify
git diff --check
! rg -n "[[:blank:]]$" scripts/structure-smoke.cjs package.json README.md self_docs apps packages docker-compose.yml Dockerfile.api Dockerfile.web .dockerignore .gitignore
```

结果通过。结构烟测当前固定 Skill 中心和文件工作区两个主入口，Workspace 中栏 `编辑 / 预览 / Diff / Agent View` 标签，以及右侧 `校验 / 版本 / 助手` 上下文标签，避免三栏 IDE 退化成普通表单页或丢失 agent 只读复核入口。后端结构烟测也已用 `assertOrderedFragments` 固定发布和回滚的关键顺序：发布必须先用户确认、再校验门禁、再复制 draft 到 published、最后生成新版本快照；回滚必须先确认目标是历史版本、再检查比较证据、再要求用户确认、再加载快照并切换 published 指针。`npm run verify` 覆盖 typecheck 式 lint、shared / API / Web build、structure smoke、contract smoke、Codex stop hook 测试和 `docker compose config`。

2026-05-23 针对文档交付闭环和本地 smoke 结果复核：

```bash
npm run verify
git diff --check
rg -n "npm run dev|npm run smoke:local|npm run verify|docker compose up --build|npm run docker:config|healthcheck|api/health" README.md self_docs/docker-runbook.md package.json docker-compose.yml
npm run dev
npm run smoke:local
```

结果通过。`npm run verify` 覆盖 typecheck 式 lint、shared / API / Web 完整 build、structure smoke、contract smoke、Codex stop hook 测试和 `docker compose config`；`git diff --check` 确认当前补丁无空白错误；文档检索确认 README、Docker runbook、根脚本和 compose 文件仍记录本地 `npm run dev` + `npm run smoke:local`、一键 `npm run verify`、Docker `docker compose up --build` / `npm run docker:config` 以及 healthcheck 路径。随后实际启动本地 Web `http://localhost:5173/` 与 API `http://localhost:3101/api`，并通过 `npm run smoke:local` 确认 Web 根路径和 API health 端点可访问。当前 Codex 沙箱下监听和访问 localhost 需要提升权限；验证结束后已停止本轮启动的 Web/API dev server，并确认 `5173` / `3101` 端口释放。本轮仍未重新执行完整 `docker compose up --build` 容器运行实例，Docker 实际运行记录以 `self_docs/docker-runbook.md` 为准。

2026-05-23 针对前端穷尽状态映射类型整理和完整验证闭环：

```bash
npm run typecheck -w @skill-hub/web
npm run typecheck
npm run test:structure
npm run verify
git diff --check
rg -n "as const satisfies Record|capabilityCopy|lifecycleStatusTone|assistantPolicyLabelCn|npm run verify|术语表|参考文献|Glossary|References" apps/web/src/App.tsx README.md self_docs
```

结果通过。前端 `capabilityCopy`、生命周期状态、Agent access 标签 / tone / tooltip 和助手策略标签等领域映射已统一使用 `as const satisfies Record<...>`，在保留字面量推断的同时继续由 shared union 约束穷尽性；这延续了 Workspace 中草稿来源、资源状态和 Diff 来源等 typed map 的同一类型设计。第 425 轮完整 `npm run verify` 已再次覆盖 typecheck 式 lint、shared / API / Web build、structure smoke、contract smoke、Codex stop hook 测试和 `docker compose config`；`git diff --check` 确认当前补丁无空白错误。本轮没有重新启动 dev server、运行 `npm run smoke:local` 或完整 `docker compose up --build` 容器实例；最近一次本地 HTTP smoke 已记录在上一条交付记录，Docker 实际运行仍以 `self_docs/docker-runbook.md` 为准。

2026-05-23 针对前端静态配置只读类型收窄、结构烟测同步和最新交付验证：

```bash
npm run typecheck
npm run typecheck -w @skill-hub/web
npm run test:structure
npm run test:contracts
npm run verify
git diff --check
rg -n "ReadonlyArray|SummaryAgentAccess|npm run verify|docker compose up --build|术语表|参考文献|Glossary|References" README.md self_docs/implementation-summary.md self_docs/next-steps.md self_docs/docker-runbook.md
```

历史结果通过。前端 `navGroups`、Workspace 中栏 `stageTabs`、右侧 `inspectTabs` 已收窄为 `ReadonlyArray` / readonly tuple 配置；Agent policy summary capability 列表和 agent / assistant 策略选项已随当前最小 UI 废弃。`SummaryAgentAccess` alias 继续绑定 shared `SkillSummary["agentAccess"]`。最新 `npm run verify` 覆盖 typecheck 式 lint、shared / API / Web 完整 build、structure smoke、contract smoke、Codex stop hook 测试和 `docker compose config`。

2026-05-23 针对最新验证、文档交付闭环和剩余风险复核：

```bash
npm run verify
git diff --check
rg -n "^## 术语表|^## 参考文献|^## Glossary|^## References" README.md self_docs
```

结果通过。最新完整 `npm run verify` 再次覆盖 typecheck 式 lint、shared / API / Web 完整 build、structure smoke、contract smoke、Codex stop hook 测试和 `docker compose config`；`git diff --check` 确认当前补丁无空白错误；文档检索确认 README 与 `self_docs/implementation-summary.md`、`self_docs/next-steps.md`、`self_docs/docker-runbook.md` 继续保留术语表和参考文献。README 已记录项目目录、产品边界、本地 `npm run dev` + `npm run smoke:local`、一键 `npm run verify` 和 Docker `docker compose up --build` 路径；本交付摘要、后续说明和 Docker runbook 已记录架构决策、运行方式、后续 TODO 和剩余风险。本轮没有重新启动 dev server、运行 `npm run smoke:local` 或完整 Docker 容器实例；运行态验证仍按 README 与 `self_docs/docker-runbook.md` 单独执行。

2026-05-23 针对 `SkillStatusOverride` 类型收窄和文档交付闭环复核：

```bash
npm run typecheck -w @skill-hub/api
npm run test:contracts
npm run test:structure
npm run verify
git diff --check
rg -n "SkillStatusOverride|statusOverride|npm run verify|docker compose up --build|npm run smoke:local|术语表|参考文献|Glossary|References" apps/api/src/skills.service.ts self_docs/implementation-summary.md README.md self_docs/docker-runbook.md
```

结果通过。`statusOverride` 已收窄为 API service 内部异常态覆盖，只允许 `blocked`、`restricted`、`deprecated`；`published` 和 `draft` 仍由草稿、校验和发布状态计算生成。最新 `npm run verify` 继续覆盖 typecheck 式 lint、shared / API / Web 完整 build、structure smoke、contract smoke、Codex stop hook 测试和 `docker compose config`；`git diff --check` 确认当前补丁无空白错误；文档检索确认运行方式、术语表和参考文献仍在 README / self_docs 中可追踪。本轮没有重新启动 dev server、运行 `npm run smoke:local` 或完整 `docker compose up --build` 容器实例；运行态验证仍按 README 与 `self_docs/docker-runbook.md` 单独执行。

2026-05-26 针对助手聚焦、后端 options 边界和交付验证复核：

```bash
npm run typecheck -w @skill-hub/api
npm run typecheck -w @skill-hub/web
npm run test:structure
npm run test:contracts
npm run verify
git diff --check
```

结果通过。Workspace 右侧助手上下文现在提供“生成发布说明”聚焦动作；Web 通过 `focus: true` 请求后端，后端 controller 先校验布尔值，再把 `{ focus }` 作为 `AssistantMessageOptions` 传入 `SkillsService.assistantMessage`。service 会先运行时校验 options 对象和 `focus` 字段；focus 模式只生成聚焦建议并审计为“助手聚焦建议”，在任何草稿写入、发布、回滚或发布门禁证据失效之前返回。契约烟测覆盖非对象 options、非布尔 focus、focus 模式命中草稿修改意图但不改草稿、不重置 Diff / validation 的场景；结构烟测固定该顺序和边界。最新完整 `npm run verify` 覆盖 typecheck 式 lint、shared / API / Web 完整 build、structure smoke、contract smoke、Codex stop hook 测试和 `docker compose config`；`git diff --check` 确认当前补丁无空白错误。本轮没有重新执行完整 `docker compose up --build` 容器运行实例；Docker 运行态仍按 `self_docs/docker-runbook.md` 单独验收。

2026-05-26 针对 Skill Hub 改名收口、前端类型边界和运行态验证复核：

```bash
rg --files --hidden -g '!node_modules' -g '!dist' -g '!build' -g '!.git' -g '!apps/api/.data' -g '!output'
npm run typecheck -w @skill-hub/web
npm run typecheck -w @skill-hub/api
npm run test:structure
npm run test:contracts
npm run verify
npm run dev
npm run smoke:local
git diff --check
```

结果通过。项目命名已收口到 Skill Hub：根 package、workspace scope、Docker 数据文件、Web title、README、self_docs、spec 和 UI 原型均使用 `skill-hub` / `@skill-hub/*` / `Skill Hub`；结构烟测现在递归扫描非生成目录，阻止旧英文、旧中文和旧 npm scope 名称回流，并进一步固定根 package、Web/API workspace package、shared workspace package、Docker 数据文件和数据卷名称，避免后续目录结构或包名退回旧项目边界。Web 首屏品牌角标已调整为 `SH`，sidebar tagline 改为 `单用户 Skill 文件包工作台`，并由结构烟测固定，避免 UI 首屏仍露出旧缩写、英文内部命名或共享中心表达。

完整 `npm run verify` 再次通过，覆盖 typecheck 式 lint、shared / API / Web 完整 build、structure smoke、contract smoke、Codex stop hook 测试和 `docker compose config`。随后实际启动本地 Web `http://localhost:5173/` 与 API `http://localhost:3101/api` 并运行 `npm run smoke:local`，确认 Web 根路径和 API health 端点可访问；在当前 Codex 沙箱中，端口监听和 localhost fetch 需要提升权限，验证结束后已停止 dev server 并确认 `5173` / `3101` 端口释放。

本轮也实际执行了完整 Docker 运行态验证。默认 `docker compose up --build -d` 的镜像构建成功，但宿主机 `3000` 被本机 `ssh` 进程占用，API 容器首次启动无法绑定默认端口；清理本轮容器后，使用 `API_PORT=3101 WEB_PORT=5174 docker compose up --build -d` 重新启动成功，`docker compose ps` 显示 API 和 Web 均为 healthy，随后通过覆盖 URL 的 `npm run smoke:local` 确认 Web 根路径和 API health 可访问。验证结束后已执行 `docker compose down` 并确认 `3101` / `5174` 端口释放。Docker 运行态路径、默认端口和端口覆盖方式继续记录在 `self_docs/docker-runbook.md`。

2026-05-26 针对单用户最小 DTO、legacy store 清理和交付验证闭环：

```
npm run typecheck
npm run test:contracts
npm run test:structure
npm run verify
git diff --check
rg -n "publisher|用户 DH|\"DH\"" packages/shared/src/index.ts apps/api/src/skills.service.ts scripts/contract-smoke.cjs apps/web/src --glob '!**/dist/**' --glob '!**/node_modules/**'
rg -n "npm run dev|npm run smoke:local|npm run verify|docker compose up|npm run docker:config|5173|3101|3000|/api/health" README.md self_docs/docker-runbook.md docker-compose.yml package.json
```

结果通过。`SkillVersion` 已从共享 DTO、API 发布投影、seed 数据和 legacy fixture 中移除 `publisher`，当前版本模型只保留版本号、状态、agent 标签、发布说明和发布时间，避免单用户 MVP 提前引入操作者、租户或角色字段。旧 JSON demo store 归一化时，如果文件 `draft === published` 会清除历史残留 `draftSource`，防止干净文件在 API DTO 或 Workspace 中继续显示 manual / assistant 来源。结构烟测已固定这两条边界，契约烟测覆盖 legacy clean file 的 stale `draftSource` 清理。

最新完整 `npm run verify` 通过，覆盖 typecheck 式 lint、shared / API / Web 完整 build、structure smoke、contract smoke、Codex stop hook 测试和 `docker compose config`；`git diff --check` 确认当前补丁无空白错误。文档检索确认 README、Docker runbook、根脚本和 compose 文件仍记录本地 `npm run dev` + `npm run smoke:local`、一键 `npm run verify`、Docker `docker compose up --build` / `npm run docker:config` 以及 healthcheck 路径。Skill Center 命名已同步到 README、next-steps 和当前术语表；当前有效文档不再把首屏入口称为 Registry，历史记录里的 Registry 仅保留为旧上下文。随后前端内部主入口 key 也从 `registry` 收敛为 `skillCenter`，并将不依赖已选 Skill 的页面类型命名为 `SkillIndependentPage`；结构烟测固定主原型 `data-page="skillCenter"` 和 Skill-independent / Skill-required 页面类型边界。本轮没有重新启动 dev server、运行依赖已启动服务的 `npm run smoke:local` 或重新执行完整 Docker 容器实例；最近一次本地 HTTP 和 Docker 运行态记录仍以上方记录和 `self_docs/docker-runbook.md` 为准。

2026-05-26 针对文档闭环、运行态清理和交付状态复核：

```bash
lsof -iTCP:5173 -sTCP:LISTEN -n -P
lsof -iTCP:3101 -sTCP:LISTEN -n -P
kill 40086 40241
rg -n "停止.*dev server|端口释放|5173|3101|smoke:local|docker compose up --build" self_docs/implementation-summary.md self_docs/ui-simplification-delivery-closure.md README.md
npm run test:structure
git diff --check
```

结果通过。上一轮为本地 HTTP smoke 启动的 Web/API dev server 已清理，`5173` 和 `3101` 端口释放后再继续文档闭环；`self_docs/ui-simplification-delivery-closure.md` 已把 dev server 状态改写为运行态说明，不再把瞬时进程状态写死成长期事实。README、`self_docs/current-feature-scope.md`、`self_docs/next-steps.md`、`self_docs/docker-runbook.md` 和交付闭环文档均继续记录单用户最小产品边界、本地启动、`npm run verify`、`npm run smoke:local`、Docker 快速部署和剩余风险。全部 `self_docs/*.md` 均保留“术语表”和“参考文献”。本轮没有重新执行完整 `npm run verify` 或完整 `docker compose up --build` 容器实例；最新完整 verify、HTTP smoke 和 Docker 运行态记录仍以上方记录、README 与 Docker runbook 为准。

2026-05-26 针对前端工作台状态表达细化：

```bash
npm run typecheck -w @skill-hub/web
npm run test:structure
git diff --check
```

结果通过。Workspace 顶部 workflow bar 现在会区分没有草稿时的 `Diff clean`、有草稿但未审查时的 `Diff required`，并把发布门禁阻断原因细分为 `waiting for draft`、`needs diff review`、`needs validation`、`fix blockers` 和 `ready for confirmation`，避免用户只看到单一 `blocked` 状态。右侧发布门禁 checklist 也把“校验未运行”标为 pending/warn，而不是和“校验失败”同为 bad；校验失败、校验通过、校验未运行仍由 `ValidationSummary` 明确展示。结构烟测已固定这些状态，确保三栏工作台继续覆盖草稿、Diff、校验、发布门禁和 Agent 只读可见性。

2026-05-26 针对前端发布门禁类型设计收敛：

```bash
npm run typecheck -w @skill-hub/web
npm run test:structure
git diff --check
```

结果通过。发布门禁阻断原因已从 workflow bar 和右侧下一步提示中的重复判断收敛为 `PublishGateBlocker`、`getPublishGateBlocker` 和 `getPublishGateStatus`。现在缺草稿、缺 Diff 审查、缺校验、存在阻断错误、可发布确认和未知阻断都通过同一个 typed helper 派生，顶部状态条和 `WorkspaceGuidance` 不再各自维护一套顺序判断。结构烟测固定该 typed blocker 和状态映射，避免后续重新散落 loose string 或内联门禁判断。

2026-05-26 针对验证与文档交付闭环复核：

```bash
npm run verify
git diff --check
lsof -nP -iTCP:5173 -sTCP:LISTEN
lsof -nP -iTCP:3101 -sTCP:LISTEN
```

结果通过。`npm run verify` 覆盖 typecheck 式 lint、shared / API / Web 完整 build、structure smoke、contract smoke、Codex stop hook 测试和 `docker compose config`；生产构建仍出现已知 Monaco chunk-size warning，但不阻断构建。`git diff --check` 确认当前补丁无空白错误。端口检查确认 `5173` 和 `3101` 无监听进程，最近一次本地服务验证没有留下 dev server。`self_docs/ui-simplification-delivery-closure.md` 已同步记录该复核结果，当前交付判读仍以单用户 Skill 文件包工作台、两个主入口、草稿/Diff/校验/发布门禁和 agent published read-only 边界为准。

2026-05-26 针对前端工作台 Diff clean 状态一致性：

```bash
npm run typecheck -w @skill-hub/web
npm run test:structure
git diff --check
npm run dev
npm run smoke:local
lsof -nP -iTCP:5173 -sTCP:LISTEN
lsof -nP -iTCP:3101 -sTCP:LISTEN
```

结果通过。Workspace 中栏 Diff 面板现在和顶部 workflow bar 一样区分 `history compare only`、`evidence recorded`、`required before publish` 和 `clean package`，没有草稿变更时不再把 Diff 面板误标为发布前必审状态；Diff 说明文案也分成历史版本比较、草稿比较和 clean package 三种语义。结构烟测已固定该三态说明和 clean package 状态。当前沙箱内监听端口与本地 HTTP 访问需要提升权限，提升权限启动本地 Web/API 后，`npm run smoke:local` 确认 Web 根路径和 API health 可访问；验证结束后已停止本轮 dev server，并确认 `5173` / `3101` 端口释放。in-app browser 当前返回不可用，因此本轮没有完成浏览器截图复核。

2026-05-26 针对前端 Diff 审查三态类型收敛和交付验证：

```bash
npm run typecheck -w @skill-hub/web
npm run lint -w @skill-hub/web
npm run test:structure
npm run verify
git diff --check
rg -n "npm run dev|npm run smoke:local|npm run verify|docker compose up --build|npm run docker:config|/api/health|5173|3101|3000" README.md self_docs/docker-runbook.md package.json docker-compose.yml
```

结果通过。Skill Center 选中面板、Workspace 顶部状态条、Stage 状态和助手上下文现在共用 `DraftReviewState`、`getDraftReviewState`、`getDraftDiffStatus` 与 `getAssistantReviewPath`，避免 `reviewed / required / clean` 分支在多个 UI surface 中再次漂移；结构烟测固定 helper 和调用点，确保无草稿变更时仍显示 clean / warn，而不是误标为需要 Diff 审查。完整 `npm run verify` 继续覆盖 typecheck 式 lint、shared / API / Web 完整 build、structure smoke、contract smoke、Codex stop hook 测试和 `docker compose config`；Web build 仍只有既有 Monaco chunk-size warning，不阻断构建。文档检索确认 README、Docker runbook、根脚本和 compose 文件仍记录本地 dev / smoke、一键 verify、Docker 快速部署和 healthcheck 路径。本轮没有重新启动 dev server、运行依赖 dev server 的 `npm run smoke:local` 或完整 `docker compose up --build` 容器实例。

2026-05-26 针对 Docker workspace install 和容器运行态复核：

```bash
npm run verify
docker compose build
API_PORT=3102 WEB_PORT=5174 docker compose up -d
WEB_URL=http://127.0.0.1:5174/ API_HEALTH_URL=http://127.0.0.1:3102/api/health npm run smoke:local
docker compose down
git diff --check
```

结果通过。`Dockerfile.api` 和 `Dockerfile.web` 现在会在依赖安装前复制完整 workspace manifests，并通过定向 `npm ci --workspace ...` 安装对应镜像需要的 API/shared 或 Web/shared 依赖；结构烟测已固定该边界，避免干净 Docker build 在根 `apps/*` workspace 下因缺少另一个 app manifest 失败。`docker compose build` 成功构建 API 和 Web 镜像；默认 API host port `3000` 当前被本机占用，因此使用 `API_PORT=3102 WEB_PORT=5174 docker compose up -d` 完成运行态复核，并通过覆盖 URL 的 `npm run smoke:local` 验证 Web 根路径和 API health。验证结束后已执行 `docker compose down` 清理容器和网络。最新 `npm run verify` 和 `git diff --check` 通过。构建期间仍出现 npm audit vulnerability 提示，尚未做依赖升级或漏洞分级处置。

2026-05-26 针对 DTO 投影边界、导入 JSON guard 和交付验证闭环：

```bash
npm run build
npm run test:contracts
npm run typecheck -w @skill-hub/web
npm run test:structure
npm run verify
npm run smoke:local
git diff --check
lsof -nP -iTCP:5173 -iTCP:3101 -sTCP:LISTEN
```

结果通过。`SkillsService` 对 `SkillSummary.tags` 也执行数组克隆；契约烟测覆盖用户侧 `SkillDto.summary`、列表 summary、agent summary 和 agent discovery 的 tag 投影，确认外部修改返回对象不会污染内存 demo store。前端导入文件包时不再使用 `JSON.parse(importPackageText) as ImportSkillPackageRequest` 裸断言，而是先把解析结果视为 `unknown`，通过 shared `isRecord` 和本地字段 guard 校验 `name`、`description`、`tags` 和 `files` 后再形成请求 DTO；结构烟测固定该边界。完整 `npm run verify` 覆盖 typecheck 式 lint、shared / API / Web 完整 build、structure smoke、contract smoke、Codex stop hook 测试和 `docker compose config`；Web build 仍只有既有 Monaco chunk-size warning，不阻断构建。随后提升权限启动本地 Web `http://localhost:5173/` 与 API `http://localhost:3101/api`，`npm run smoke:local` 通过 Web 根路径和 API health 检查；默认沙箱下 localhost smoke 仍会因无法访问本机端口失败。验证结束后已停止 dev server，并确认 `5173` 和 `3101` 没有监听残留。本轮没有重新执行完整 `docker compose up --build` 容器实例；最近一次容器 build/up/smoke 仍以上一条 Docker 运行态记录和 `self_docs/docker-runbook.md` 为准。

2026-05-26 针对 Skill 中心选择边界、Workspace 回调类型和运行态复核：

```bash
npm run typecheck -w @skill-hub/web
npm run test:structure
npm run test:contracts
npm run verify
npm run dev
npm run smoke:local
git diff --check
```

结果通过。Skill 中心表格行点击现在只选择 Skill 并更新右侧摘要；打开文件工作区必须走显式 Workspace 动作，结构烟测固定 `onSelectSkill` 与 `onOpenWorkspace` 分离，避免两个主入口边界退回隐式详情页。Workspace 文件选择和保存回调使用 `MaybePromise<void>`，让可异步的草稿保存边界在类型上可见；普通 `switchPage` 保持同步，避免页面切换被误建模成 async flow。完整 `npm run verify` 覆盖 typecheck 式 lint、完整 build、structure smoke、contract smoke、Codex stop hook 测试和 `docker compose config`；Web build 仍只有既有 Monaco chunk-size warning，不阻断构建。提升权限启动本地 Web/API 后，`npm run smoke:local` 通过 Web 根路径和 API health 检查；验证结束后已停止本轮 dev server 并确认 `5173` / `3101` 无监听残留。本轮没有重新执行完整 Docker 容器实例。

2026-05-26 针对 Agent View 草稿保存边界和交付验证：

```bash
npm run typecheck -w @skill-hub/web
npm run test:structure
npm run verify
git diff --check
```

结果通过。Workspace 顶栏和 stage tab 进入 Agent View 前都会先保存当前草稿，然后打开 API 返回的 `SkillDto.agentViewDraft` / `SkillDto.agentViewPublished`，避免编辑器缓冲区已经改变但 draft Agent View 仍展示旧 DTO。前端继续禁止调用 shared `buildAgentView` 自行重建 Agent View；结构烟测固定 `openDraftAgentView` 和 `switchStage("agentview")` 都必须先执行 `saveCurrentFile()`，并继续断言 Web app 不包含 `buildAgentView(`。完整 `npm run verify` 覆盖 typecheck 式 lint、shared / API / Web 完整 build、structure smoke、contract smoke、Codex stop hook 测试和 `docker compose config`；Web build 仍只有既有 Monaco chunk-size warning，不阻断构建。`git diff --check` 确认当前补丁无空白错误。本轮没有重新启动 dev server、运行依赖 dev server 的 `npm run smoke:local` 或完整 `docker compose up --build` 容器实例。

2026-05-26 针对 Skill Center 草稿保存、导入类型收紧和完整验证：

```bash
npm run typecheck -w @skill-hub/web
npm run typecheck -w @skill-hub/api
npm run test:contracts
npm run test:structure
npm run verify
git diff --check
```

结果通过。Skill Center 选中 Skill 后进入编辑、Diff、版本上下文、助手上下文或 Agent View 前都会先保存当前 Workspace 草稿，再加载目标 Skill 或目标动作，避免用户在工作区未保存的编辑被列表切换覆盖。Web 导入文件包时的 `files` map 绑定共享请求契约，替代局部重复的 `Record<string, string>`。结构烟测固定 Skill Center 切换前保存草稿和导入文件 map 复用共享契约。完整 `npm run verify` 再次覆盖 typecheck 式 lint、shared / API / Web build、structure smoke、contract smoke、Codex stop hook 测试和 `docker compose config`；Web build 仍只有既有 Monaco chunk-size warning，不阻断构建。本轮没有重新启动 dev server、运行依赖 dev server 的 `npm run smoke:local` 或完整 `docker compose up --build` 容器实例。

2026-05-26 针对 Agent View 空资源态、空资源契约和运行态 smoke：

```bash
npm run build -w @skill-hub/web
npm run typecheck -w @skill-hub/api
npm run test:contracts
npm run typecheck -w @skill-hub/web
npm run test:structure
npm run verify
npm run dev
npm run smoke:local
git diff --check
```

结果通过。Workspace Agent View 现在会在 draft 或 published Available Resources 为空时显示显式空态，并继续用资源 tag title 保留长资源行的完整 path、access 和 default execution 信息；结构烟测固定空资源文案和展示 helper。后端契约烟测补充了无资源 Skill 的发布后 Agent View 与 `/resources` 读取，确认资源为空时返回空数组而不是混入草稿、占位资源或异常路径。完整 `npm run verify` 覆盖 typecheck 式 lint、shared / API / Web build、structure smoke、contract smoke、Codex stop hook 测试和 `docker compose config`；Web build 仍只有既有 Monaco chunk-size warning，不阻断构建。默认沙箱下 `npm run dev` 会因监听 `0.0.0.0:5173` / `0.0.0.0:3101` 报 `EPERM`，`npm run smoke:local` 也无法访问 localhost；提升权限后 Web `http://localhost:5173/` 与 API `http://localhost:3101/api` 启动成功，`npm run smoke:local` 通过 Web 根路径和 API health 检查。验证结束后已停止 dev server，并确认 `5173` / `3101` 无监听残留。本轮没有重新执行完整 Docker 容器实例。

## Remaining Risks

- 当前持久化是本地 JSON demo store，不是生产数据库。
- 当前最小交付没有真实认证、授权和审计身份系统；agent 接入只保留 published read endpoints，不提供 token 或 Access Policy API。
- Monaco Editor / DiffEditor 已接入文本编辑和 Diff 审查；剩余风险是生产 build 仍有 Monaco chunk-size warning，完整 VS Code Web / Workbench 也尚未作为可选高级 IDE 入口接入。
- Diff 已查看证据当前仍是 Skill 级布尔状态，虽然 draft Diff 目标已限制为真实变更文件；后续应升级为文件级/版本级审查记录。
- JSON Skill 文件包导入已接入草稿工作区；上传压缩包和二进制资产仍需后续接入真实文件处理。
- 平台助手是规则化示例逻辑，不是完整 LLM agent 修改链路。
- 脚本资源默认不执行；后续若支持执行，需要独立安全沙箱和审批策略。
- Docker 构建期间 `npm ci` 报告了依赖审计漏洞提示；本轮只验证构建和运行态，没有做依赖升级或漏洞分级处置。

后续交付顺序和验收口径记录在 `self_docs/next-steps.md`。Docker 快速部署操作记录在 `self_docs/docker-runbook.md`。

## 术语表

- Agent Access Mode: 对外展示和 agent 读取时使用的访问状态。
- Agent Access Predicate: shared `isAgentReadableAccess` / `isAgentRestrictedAccess` 领域判断，用于让 Web 状态展示、API Skill 筛选和 agent 只读守卫复用同一套 readable / restricted 语义。
- DraftReviewState: 前端用于统一 Diff 审查展示的三态类型，覆盖 `reviewed`、`required` 和 `clean`；Skill Center、Workspace 状态条、Stage 状态和助手上下文都应从同一 helper 派生。
- AgentPolicyMode: 历史共享 agent 策略输入类型；当前最小交付已移除策略输入契约。
- Effective Agent Access: 由 published `SKILL.md` 是否存在和生命周期受限状态推导出的最终 agent 读取边界；未发布 Skill 降级为 disabled，生命周期受限 Skill 降级为 restricted。
- Agent View: Agent 实际读取的三层消费视图，包括 Always Visible Metadata、Loaded On Trigger 和 Available Resources。
- Agent View DTO Boundary: `SkillDto.agentViewDraft` 与 `SkillDto.agentViewPublished` 形成的必填用户侧展示边界，用于让草稿预览和已发布只读基线同时可见但不混写。
- Assistant Focus: 文件工作区右侧助手上下文里的聚焦建议动作，用于生成发布说明等建议；后端必须在草稿写入分支前返回，不能修改 draft、published 或发布门禁证据。
- AssistantMessageOptions: `SkillsService.assistantMessage` 的第三参数对象，用于承载 `focus` 等助手请求选项，并在 service 边界做运行时对象校验。
- AgentViewSource: Agent View 的共享来源类型，区分用户草稿预览和 agent 可读取的已发布 surface。
- Agent-readable Skill Markdown: 可被 agent 读取的 `SKILL.md` 内容边界，必须可解析并包含 name、description 和正文；当前由 shared helper `hasAgentReadableSkillMarkdown` 表达。
- AgentSkillDiscovery: Agent discovery list 的共享只读 DTO，只包含 published Skill 的身份、说明、版本、标签、生命周期状态和 `readable: true`，不携带草稿文件或写侧入口。
- Agent Read Capability: 历史 token/capability 预览中的只读能力名称；当前最小交付不暴露 token API，只保留 agent published read endpoints。
- Agent Token Mode: 历史 token 模式常量；当前最小交付已移除 token 生成接口。
- AgentController Boundary: Agent controller 的路由级边界，只允许已发布发现、摘要、Agent View 和资源读取，不承载 Skill 创建、用户草稿、发布、回滚、token 或权限变更工作流。
- Sharing Boundary Snapshot: 历史共享中心边界块；当前最小 UI 已收敛到 Workspace 内的 Agent View。
- Registry Sharing Entry: 历史共享中心入口；当前 Skill 中心只提供进入 Workspace 和 Workspace 内 Agent View 的路径。
- Workspace Sharing Entry: 历史共享中心入口；当前 Workspace 顶栏使用 Agent View 复核 published read-only surface。
- Agent-visible Skill Center Summary: Skill 中心选中 Skill 后展示的 agent 可见摘要；已加载详情时使用 published read-only metadata，包括 name、version、description、access 和 source。
- Skill Center Page Actions: Skill 中心页头中的新建 Skill 和导入文件包入口，用于让首屏同时满足创建与导入两个文件包初始化路径。
- Skill Center Selection Boundary: Skill 中心表格行点击只更新选中摘要，打开文件工作区必须由用户显式触发，防止列表扫描退化为隐式详情页跳转。
- Skill Center Active Draft Save Boundary: Skill Center 中的选中 Skill 跳转、Workspace 入口、Diff 入口、版本上下文、助手上下文和 Agent View 入口都会先保存当前 Workspace 草稿，再加载目标 Skill 或目标动作。
- Agent Published Summary Timestamp: Agent 侧摘要的更新时间来源，取当前 published version 的 `publishedAt`，不取草稿侧 Skill 记录更新时间，防止草稿活动时间泄漏到 agent 只读面。
- API Client Helper: 前端 `apiRequest` 封装，集中处理 typed `json` 请求体、JSON 序列化和 unknown 错误响应收窄，避免调用点重复低层网络细节。
- MaybePromise Callback: 前端局部回调可同步返回或返回 Promise 的命名类型，用于文件选择和草稿保存这类可能触发异步工作、但不应把页面切换建模为 async 的 UI 边界。
- Shared Record Guard: `packages/shared` 导出的 `isRecord` 运行时 helper，用于在 YAML/frontmatter 解析、controller 请求体解析、legacy store 归一化和 Web API 错误处理前统一收窄 unknown plain object。
- ImportSkillPackageFiles: shared 导入文件包文件 map 类型，由 `ImportSkillPackageRequest.files` 和 Web 导入 JSON 解析共同使用，避免文件 map 契约分叉。
- Domain Value Constant: 位于 `packages/shared` 的运行时允许值数组，用于支撑 TypeScript union，并让 API guard 校验 legacy 或外部输入时不复制领域字面量。
- Delivery Verification Gate: 当前一键交付验证入口为 `npm run verify`，覆盖类型检查式 lint、完整构建、结构/契约/hook 测试和 Docker Compose 配置解析；本地 dev server 冒烟和完整 Docker 容器运行仍是单独的运行时验证。
- Docker Workspace Manifest: Docker 镜像安装依赖前复制的 workspace package manifests，用于让 npm 在干净镜像上下文中解析根 `apps/*` 与 `packages/*` 工作区。
- Targeted Workspace Install: Dockerfile 中用 `npm ci --workspace ...` 安装当前镜像需要的 workspace，同时保持 lockfile 可复现安装。
- Workspace Entry Smoke Guard: 结构烟测中固定两个主入口和 Workspace 中/右栏标签的检查，用于防止核心 Skill 工作台入口退化成普通 CRUD 页面。
- Ordered Fragment Assertion: `scripts/structure-smoke.cjs` 中按顺序检查代码片段的 helper，用于表达发布、回滚这类状态转换必须先后满足的门禁。
- Publish/Rollback Mutation Order Guard: 结构烟测中约束发布和回滚状态转换顺序的守卫，确保用户确认、Diff/validation 或版本比较证据先于 published 内容和指针变更。
- ValidationSeverity: shared good / warn / bad severity 类型，用于 `ValidationIssue` 与 API `AuditItem`，避免校验和审计记录维护两套严重级别。
- Type-only Shared Import: API / Web 从 `@skill-hub/shared` 导入纯类型成员时使用 `type` 标记，使运行时 helper 和领域类型在源码层面保持清晰边界。
- YAML Record Guard: 复用 shared `isRecord` 收窄 YAML 解析结果的边界，确保 `SKILL.md` frontmatter 只有在对象形态明确后才被当作 metadata 读取或更新。
- Access Policy Contract: 历史权限策略契约；当前最小交付不暴露 Access Policy API 或 UI。
- Access Policy Save Boundary: 历史访问策略保存边界；当前最小交付不提供访问策略保存动作。
- Assistant Policy: 历史助手策略切换概念；当前首版不提供助手策略配置，助手修改只进入草稿并受 Diff / validation / publish gate 控制。
- Assistant Draft Write Guard: 历史助手策略写入 helper；当前服务端不提供助手策略切换入口。
- Assistant Draft Impact: 助手动作影响的草稿文件集合，Workspace 右侧助手上下文会展示这些路径以便用户审查。
- Assistant Draft Detection: 前端根据助手响应前后的草稿文件内容判断是否进入 Diff；无草稿修改时不改变发布门禁证据。
- Assistant No-op Reply: 未产生草稿文件内容变化的助手回复；后端只记录回复，不改变原有草稿来源、Diff 审查状态或校验证据。
- Structured Skill Metadata Update: shared helper 对可解析的 `SKILL.md` YAML frontmatter 做结构化 metadata 更新，并保留 Markdown 正文；助手修改 description 时使用该 helper，避免按行正则替换破坏 YAML 敏感输入。
- SkillMarkdownMeta: `SKILL.md` frontmatter metadata 的共享命名类型，用于 `ParsedSkillMarkdown` 和结构化 metadata 更新 helper，防止事实来源 metadata 在共享包内分散成裸 record 类型。
- Clean Draft Source Reset: 当草稿内容与 published 内容一致时清除 `draftSource` 的规则；用于避免干净文件继续显示过期的 manual 或 assistant 来源。
- Clean Rollback Sync: 回滚应用目标快照时保留已有用户草稿，但把回滚前 clean 的文件同步为目标 published 内容并清除过期 `draftSource` 的规则。
- Clean Diff State: Workspace Diff 面板在没有草稿变更时显示的 clean package 状态，用于区别“没有可审查差异”和“有草稿但尚未审查 Diff”。
- Diff: 草稿与已发布版本，或两个历史版本快照之间的差异。
- Diff Review Note: Workspace Diff 顶部的审查说明，用于说明当前比较范围；当前只渲染一次并横跨左右两栏，避免重复占用对比空间。
- Draft Diff API Contract: 后端 draft-vs-published Diff 读取合约，用于让前端和后续 Monaco DiffEditor 从平台 API 获取草稿比较结果，而不是在 UI 层长期复制发布门禁语义。
- DraftDiffResponse: shared DTO，包含当前 Skill DTO、Diff 行、published 基线版本、草稿目标和已比较文件路径；前端 Diff 审查流用它更新视图，并通过独立确认动作写入 Diff 已查看证据。
- MarkDiffReviewedRequest: shared 写侧请求 DTO，通过可选 `filePath` 记录用户实际审查的 draft Diff 文件；后端仍会用草稿变更前置条件拒绝 clean 文件或非法路径。
- Draft Diff Review Target: draft-vs-published Diff 审查所针对的真实变更文件；clean 文件不能作为其它草稿变更的审查证据。
- Draft Change Precondition: `SkillsService.requireChangedDraftFiles` 表达的服务层前置条件，用于保证 Diff 比较和 Diff 审查都必须建立在存在草稿变更的文件包状态上。
- NonEmptyArray: shared 非空数组收窄类型，用于在读取第一个草稿变更文件前证明数组确实非空；当前固定 Diff 审查目标选择和后端 `ChangedDraftFiles` 的类型边界。
- DiffSource: Diff 行来源类型，复用 `DraftSource` 并额外支持历史快照 `snapshot` 和无来源空值。
- Draft Diff Source Projection: Workspace draft Diff source label、文件树草稿来源徽标与选中文件上下文来源从 `SkillFileState.draftSource` 投影 manual / assistant / imported 来源，避免 UI 按示例行号重新推断草稿来源或复制回退逻辑。
- Editor Workbench Boundary: 主工作区复用成熟编辑器核心能力即可，完整 VS Code Web / Workbench 不能替代平台的草稿、Diff、校验、发布确认、回滚和 agent 只读控制。
- Draft: 用户或助手修改后的待发布内容，不直接对 agent 生效。
- DraftSource: 共享草稿来源类型，当前取值为 `manual`、`assistant` 和 `imported`，用于标记草稿文件由手工编辑、平台助手或导入流程产生。
- EditableSkillPackagePath: 可编辑 Skill 文件包路径类型，覆盖 `SKILL.md`、`agents/openai.yaml` 和 `ResourcePackagePath`，用于让 API 归一化后的路径保持领域边界。
- Generated YAML Block: 平台用 shared YAML 序列化生成的 `SKILL.md` frontmatter 和 `agents/openai.yaml` metadata，用于避免用户输入中的冒号、井号或换行破坏事实来源解析。
- Scalar Metadata Guard: `SKILL.md` frontmatter 解析时只允许字符串、数字和布尔值进入 metadata；非对象 frontmatter 或非标量 `name` / `description` 会阻断校验和 agent 可读判定。
- Import Path Guard: JSON 文件包导入在创建草稿前执行 `EditableSkillPackagePath` 运行时校验，并拒绝归一化后的重复路径，避免导入生成无法在 Workspace 内修复的越界文件。
- Import JSON Request Guard: Web 导入文件包时先把 `JSON.parse` 结果视为 `unknown`，再通过 shared `isRecord` 和字段级 guard 收窄成 `ImportSkillPackageRequest`，避免前端裸类型断言把非法输入送入请求链路。
- Exhaustive Status Map: 前端以共享生命周期、Agent 访问、助手策略、草稿来源、资源草稿状态和 Diff 来源联合类型为键的 `Record` 映射，用于在领域状态新增时强制补齐 UI 标签与视觉 tone。
- Editable DTO File List: DTO 中的 `fileOrder` 与 `changedFiles`，当前均为 `EditableSkillPackagePath[]`，用于约束 Web 文件选择、Diff 和草稿保存入口只能处理合法 Skill 包文件。
- Workspace Changed File Set: Workspace 文件树从 `SkillDto.changedFiles` 派生出的 `Set`，用于渲染文件草稿 badge 和目录级草稿计数，避免 UI 重复定义 draft-vs-published 判断。
- Editable Request Path: 写侧 request DTO 中的路径字段，当前按用途收窄为 `EditableSkillPackagePath` 或 `ResourcePackagePath`，用于让前端请求、共享契约和 API guard 保持同一 Skill 包边界。
- Editable Response Path: 响应 DTO 中保持收窄的路径字段，例如 `VersionDiffResponse.filePath`，用于让版本比较结果继续表达合法 Skill 包文件边界。
- VersionSnapshot Path Boundary: 后端历史版本快照 map 的键类型，当前为 `EditableSkillPackagePath`，用于让版本 Diff 和回滚路径保持在可编辑 Skill 文件包内。
- VersionSnapshotMap: 后端版本快照集合类型，按版本号映射到 `VersionSnapshot`，用于让 `SkillRecord` 和 legacy store normalization 共享同一个领域命名。
- Workspace Helper Path Boundary: Workspace 文件上下文、预览、issue 计数和 Diff source helper 的路径边界，使用 `EditableSkillPackagePath` 并在资源页先排除空选中态。
- Folder Draft Count: Workspace 文件树中目录级草稿计数，用于展示 `agents/`、`scripts/`、`references/`、`assets/` 下有多少文件仍待 Diff 和校验审查。
- Historical Version Target: version compare 或 rollback 必须指向不同于当前发布版本且真实存在的历史版本；共享 helper `hasHistoricalVersionTarget`、`isHistoricalVersionTarget`、`isExistingVersionTarget` 和 `isCurrentPublishedVersionTarget` 同时约束 Web 入口和 API 领域校验。
- Former Current Snapshot Compare: 回滚后仍能通过公开 version compare API 比较原当前版本的回归检查，用于防止 published 指针切换改写历史快照。
- Next Available Patch Version: 共享 helper `nextAvailablePatchVersion`，用于统一 Web 发布弹窗默认版本和 API 发布 fallback 的 patch 递增规则，并跳过已有历史版本号。
- Publish Version Guard: 发布请求版本号的共享运行时格式门禁；API 接受可选 `v` 前缀，但持久化前必须通过 shared helper 归一化为 `major.minor.patch`。
- Publish Version Modal Gate: Web 发布确认弹窗的本地版本号门禁，复用 shared version helper，和 API 发布版本校验保持同一规则。
- Minimal SkillVersion: 当前单用户 MVP 的版本 DTO，只包含版本号、状态、agent 标签、发布说明和发布时间，不暴露 publisher、owner、tenant 或 role metadata。
- SkillVersionStatus: 共享版本状态契约，由 `SKILL_VERSION_STATUSES` 支撑，当前表达 `Current`、`Rollback` 和 `Deprecated`。
- Path Boundary: Skill 包允许编辑和暴露的文件路径范围，当前限定为核心文件、agent metadata 和合法资源目录。
- Local Dev Smoke: `npm run dev` 运行后执行的本地 HTTP 冒烟检查，用于确认 Web 根路径和 API health 端点可访问。
- Port Release Check: 本地 smoke 或容器验证结束后检查并释放占用端口，避免长期运行的 dev server 影响后续验证或 Docker 端口覆盖测试。
- Legacy Store Normalization: API 启动读取旧 JSON demo store 时的归一化边界，用于补齐 Skill 记录数组字段、版本比较状态和 published snapshot；干净文件的历史 `draftSource` 会被清除，历史 token / policy / publisher 字段不再属于当前最小后端接口。
- Manual No-op Save: 用户保存的文件内容与当前草稿完全一致时，API 不改变草稿来源、门禁证据或审计记录。
- Publish Gate Evidence: 发布前可复用的 Diff 审查和校验状态；草稿、资源或发布基线变化后必须失效。
- Generated Resource Path Guard: 平台为新增资源生成默认路径后仍执行 `normalizeResourcePath` 的运行时校验，避免自动路径绕过资源包边界。
- Published Version: 已发布的不可变版本快照，当前发布指针指向的版本对 agent 生效。
- Snapshot Pruning: 发布时从新版本快照中剔除已删除的空资源路径，避免后续版本比较把已移除资源当作仍存在。
- Referenced Resource Gate: 发布前校验 `SKILL.md` 中提到的 `scripts/`、`references/`、`assets/` 路径是否仍存在于草稿文件包，防止事实来源指向不存在的资源。
- Resource Gate Actions: 文件工作区资源操作中直达 Diff、校验和 Workspace 的动作集合，用于让资源草稿继续走统一发布门禁。
- ResourceDraftState: 资源草稿生命周期的共享类型，由 `RESOURCE_DRAFT_STATES` 运行时常量派生，当前包含 `clean`、`draft`、`new`、`deleted`，用于资源面板、Agent View resource list 和 shared helper。
- ResourceFileKind: 资源专用文件类型，当前为 `script`、`reference`、`asset`；Agent View resource list 不使用完整 `FileKind`，避免出现核心文件或 metadata YAML 类型。
- AgentResourceAccess: Agent-facing 资源访问标签的共享类型；脚本为受限，参考资料为按需读取，资产为元数据预览。
- AgentResourceDefaultExecution: Agent-facing 资源默认执行标签的共享类型；脚本默认 `no`，参考资料和资产为 `-`。
- Published Agent Projection: API service 中统一构造 published Agent View 的投影 helper，当前用于 agent-view、resources 端点和 Web DTO 的 published Agent View。
- Agent Resource Display Line: Web 中围绕 `AgentResourceView` 的展示 helper，用于统一资源路径、访问标签和默认执行信息的显示。
- Agent View Empty Resource State: Workspace Agent View 在 draft 或 published Available Resources 为空时展示的显式空态，用于让无资源 Skill 仍有可审查的 agent 可见性结果。
- ResourcePackagePath: 资源包路径类型，限定在合法的 `scripts/`、`references/`、`assets/` 文件路径下；资源列表、资源类型推断和 Agent View 输出复用该路径边界，空资源名、空路径段、反斜杠和 `..` 不会通过资源路径守卫。
- Runtime Input Guard: 后端 controller/service 对外部请求 payload 和字段的运行时校验；请求体、字段和数组/对象结构通过类型检查和规范化后才进入草稿、发布、资源或回滚状态转换。
- Request Body Guard: API controller 共用的请求体对象校验 helper，用于在路由边界拒绝非对象 body，再把 typed request DTO 交给 service 层。
- Boolean Body Guard: API controller 共用的布尔字段校验 helper，用于拒绝非布尔的发布确认、回滚确认和助手请求布尔字段。
- User Confirmation Helper: API controller 共用 `readUserConfirmation` 解析确认字段，`SkillsService` 共用 `requireUserConfirmation` 拒绝未确认写操作；当前用于发布和回滚，历史 token / policy 路径已移出首版最小接口。
- Service DTO Projection: `SkillsService` 对外返回 DTO 时克隆文件集合、summary tags、助手消息和审计记录的服务层边界，用于避免调用方通过返回对象引用修改内部 store。
- Rollback Pointer Switch: 回滚只切换当前发布指针和 published 内容，不改写历史快照；已有用户草稿不被覆盖，clean 文件会通过 Clean Rollback Sync 继续保持无草稿差异。
- Version Target State: 版本比较和回滚门禁使用的最小共享状态，只包含当前发布版本、选中的回滚目标和历史版本标识，避免依赖完整 `SkillDto` 形状。
- Validation Summary: Workspace 右侧校验面板中的状态摘要，用于在详细 issue 和发布门禁前明确展示校验通过、失败或未运行。
- Web Root Bootstrap: 前端入口对 `#root` DOM 挂载点的显式运行时校验，避免用 TypeScript 断言掩盖页面壳缺失问题。
- Skill: 由 `SKILL.md`、`agents/`、`scripts/`、`references/`、`assets/` 组成的文件包。
- SkillFileMap: Skill 文件包文件集合的字符串键共享领域类型，用于 DTO、API 状态、校验、Diff 和 Agent View helper；legacy 或非法路径会保留到 shared validation 报告，而不是在加载阶段被静默丢弃。
- SkillStatusOverride: API service 内部用于持久化异常生命周期覆盖的窄类型，当前只允许 `blocked`、`restricted`、`deprecated`；`published` 和 `draft` 不作为 override 保存，而是由草稿、校验和发布状态计算。
- SkillIndependentPage: 前端不依赖已选 Skill 的页面类型，当前仅包含 `skillCenter`，用于和必须选中 Skill 的 `SkillRequiredPage` 明确区分。
- Skill Required Empty State: 依赖具体 Skill 的工作台页面在未选中 Skill 时展示的统一空态，用于把用户带回 Skill 中心或创建 / 导入文件包流程。
- Stop hook: Codex Stop 事件钩子，用于控制非 `stop` / `/stop` 输入时继续推进任务。
- ToneStatusItem: 前端状态项形状，包含 label、value 和 `UiTone`，用于 Workspace workflow bar 与发布门禁 checklist 的可见状态行。
- UiTone: 前端复用的视觉状态联合类型，当前包含 `ok`、`warn`、`bad`、`info`，用于约束状态条、徽标、门禁和步骤组件的 CSS 状态值。
- Agent Access Mapping: `packages/shared` 中的 `AGENT_VERSION_LABEL_BY_ACCESS`，用于穷尽表达 agent 读取边界和版本展示标签之间的转换。
- Agent Policy Summary Capability Set: 历史 Access Policy 摘要展示集合；当前最小 UI 不提供独立策略摘要。
- CapabilityPolicyDecision: 历史 capability 预览决策类型；当前最小 UI 不提供独立 capability 预览。
- CapabilityPolicyDecision Value List: 历史 capability 预览运行时列表；当前最小 UI 不提供独立 capability 预览。
- Legacy Name Guard: 结构烟测中的旧名扫描守卫，跳过生成目录后检查源码、配置、规格和文档内容及文件名，防止旧英文、旧中文和旧 npm scope 名称回流。
- Skill Hub Brand Guard: Web sidebar 的 `SH` 品牌角标和 `单用户 Skill 文件包工作台` tagline 结构断言，用于保持首屏品牌与 Skill Hub 文件工作区定位一致。
- Package-scoped Lint: `@skill-hub/shared`、`@skill-hub/api` 和 `@skill-hub/web` 的 workspace lint 入口，当前用于执行对应 TypeScript typecheck。
- Unused TypeScript Gate: 根级 `tsconfig.base.json` 中的 `noUnusedLocals` 和 `noUnusedParameters`，用于让 typecheck 拦截未使用的局部变量、导入和参数。
- Workspace Prebuild: API 和 Web 工作区在执行 build/typecheck 前先构建 `packages/shared` 的 npm lifecycle 约束，用于避免共享契约编译产物过期。
- Workspace File Context: Workspace 中当前选中文件的路径、类型、草稿状态、草稿来源和发布后 agent 可见性上下文。
- Workspace Guidance: Workspace 右侧校验上下文中的下一步提示，把草稿、Diff、校验、发布门禁和 Agent 可见性压缩成用户下一步动作。
- PublishGateBlocker: 前端用于派生发布门禁阻断原因的窄联合类型，当前覆盖缺草稿、缺 Diff、缺校验、存在阻断错误、可发布确认和未知阻断。
- Workflow Blocking Reason: Workspace 顶部状态条中的发布门禁阻断原因，用于区分缺草稿、缺 Diff 审查、缺校验、存在阻断错误和可发布确认。
- Workspace Version Context: Workspace 右侧版本上下文，展示发布指针、草稿基线、回滚目标、agent 版本标签和内嵌版本比较 / 回滚动作，不链接到独立 Version History 页面。
- Workspace Draft Scope Reset: Workspace 草稿入口的状态隔离逻辑，进入编辑、Agent View、发布确认或切换 Skill 时清理历史版本比较上下文。
- Workspace Agent View Save Boundary: Workspace 顶栏或 stage tab 进入 Agent View 前先保存当前草稿，并继续消费 API 返回的 draft / published Agent View DTO；前端不能用 shared helper 本地重建 Agent View。
- Workspace Workflow Bar: Workspace 顶部状态条，固定展示当前视图、草稿变更、Diff 审查、校验、发布门禁和 Agent 可见性。
- User Confirmation Request: 共享请求契约，集中表达需要用户显式确认的动作；当前用于发布和回滚。

## 参考文献

- `AGENTS.md`
- `README.md`
- `self_docs/docker-runbook.md`
- `self_docs/next-steps.md`
- `docker-compose.yml`
- `package.json`
- `tsconfig.base.json`
- `apps/web/src/api.ts`
- `apps/web/src/App.tsx`
- `apps/web/src/MonacoWorkbench.tsx`
- `apps/web/src/main.tsx`
- `apps/api/package.json`
- `apps/web/package.json`
- `apps/api/src/controllers/skills.controller.ts`
- `apps/api/src/controllers/request-body.ts`
- `specs/001-skill-workspace/spec.md`
- `specs/001-skill-workspace/ui/interactive-prototype.html`
- `apps/api/src/skills.service.ts`
- `packages/shared/src/index.ts`
- `scripts/contract-smoke.cjs`
- `scripts/structure-smoke.cjs`
- `scripts/local-dev-smoke.cjs`
- `.codex/hooks/stop_continue_until_done.mjs`
