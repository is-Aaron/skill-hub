# 当前功能范围说明

更新时间：2026-05-26

## 目标

当前阶段把 Skill Hub 收敛成一个单用户使用的 Skill 文件包工作台。

首版只保留两个一级入口：Skill 中心和文件工作区。用户从 Skill 中心选择、创建或导入 Skill，然后在文件工作区完成编辑、预览、Diff、校验、发布、版本上下文、助手建议和 Agent View 检查。

## 首版核心入口

### 1. Skill 中心

用途：作为 Skill 列表和进入工作流的入口。

需要支持：

- 展示 Skill 名称、简短说明、当前发布版本。
- 展示是否有草稿变更。
- 展示 Agent 只读状态，例如可读、受限、禁用。
- 支持新建 Skill、导入 Skill 文件包。
- 支持筛选草稿和 agent 可读 Skill。
- 选中 Skill 后展示当前版本、草稿差异、发布门禁和 Agent 摘要。
- 点击列表行只切换选中摘要；进入文件工作区必须通过明确入口，避免把 Skill 中心做成隐式详情跳转页。
- 提供进入文件工作区的入口。

不需要做：

- 独立复杂详情页。
- 独立版本管理页。
- 独立共享中心。
- 大量统计卡片。
- 标签、审批、组织、复杂权限等后台管理能力。

### 2. 文件工作区

用途：维护 Skill 文件包草稿，是主要编辑入口。

需要支持：

- 左侧文件树展示 `SKILL.md`、`agents/openai.yaml`、`scripts/`、`references/`、`assets/`。
- 中间区域支持编辑、预览、Diff、Agent View。
- Diff 直接使用 VS Code Web 风格能力，工程实现优先使用 Monaco DiffEditor。
- 右侧展示校验、版本上下文和助手上下文。
- 所有人工编辑先进入草稿，不直接影响当前发布版本。
- 助手修改只进入草稿，并明确影响文件。
- 发布按钮受门禁控制：必须有草稿、已查看 Diff、已运行校验、无阻断错误、用户确认。
- 版本比较和回滚确认留在右侧版本上下文，不作为一级页面。
- Agent View 同屏展示草稿预览和已发布只读基线，不作为共享中心。

不需要做：

- 完整 VS Code Web Workbench。
- 独立资源管理页面。
- 独立助手大页面。
- 复杂 token 生命周期管理。
- 脚本执行能力。

## 合并掉的功能

以下能力仍然重要，但首版不要作为独立页面实现：

- 详情能力：合并到 Skill 中心的选中面板，以及文件工作区顶部状态。
- 助手专注修改能力：合并到文件工作区右侧助手面板。
- 资源管理能力：合并到文件树和文件编辑能力中，资源文件本质上仍是 Skill 文件包的一部分。
- 版本管理能力：合并到文件工作区右侧版本上下文。
- Agent 读取检查：合并到文件工作区中栏 Agent View。
- 权限策略能力：不是最小必须功能，后续再扩展；首版只表达 agent 默认只读和草稿隐藏。
- Docker 快速部署：作为工程部署和文档能力保留，不放进核心产品导航。

## 必须保留的产品边界

- Skill 是文件包，不是一条普通表单记录。
- `SKILL.md` 是核心事实来源。
- 草稿与已发布版本必须分离。
- 发布版本不可变。
- 发布必须经过 Diff、校验和用户确认。
- Agent 默认只读，只读内容来自已发布版本。
- 草稿默认不对 agent 生效。
- 资源文件、助手修改、人工编辑都必须进入同一套草稿、Diff、校验、发布流程。

## UI 简化原则

- 主导航只保留两个入口：Skill 中心、文件工作区。
- 首屏不要做运营看板或营销页，只做可扫描的 Skill 列表和选中摘要。
- 工作区保持工程工具感，左文件树、中编辑/Diff/Agent View、右校验/版本/助手上下文。
- 卡片和统计信息只保留能帮助发布和 Agent 可见性判断的内容。
- 对 agent 的说明围绕“发布后能读什么、从哪个版本读、草稿是否隐藏”，不要扩展成 API 平台。

## 后端/API 边界

首版后端按用户写侧和 agent 读侧分开，避免 agent 绕过平台控制。

用户写侧由 `skills` API 承担：

- 新建 Skill、保存草稿、助手建议、资源文件操作都只修改草稿。
- `draft-diff` 只返回差异，不记录审查证据。
- `diff-reviewed` 只允许标记真实存在草稿差异的文件。
- `validate` 校验当前草稿文件包。
- `publish` 必须带用户确认，并通过草稿、Diff、校验、无阻断错误等门禁。
- `compare-versions` 记录回滚前的版本比较证据。
- `rollback` 必须先比较版本，再带用户确认，只切换发布指针。

Agent 读侧由 `agent` API 承担：

- 只能发现可读 Skill。
- 只能读取已发布版本的 Skill 摘要、Agent View 和资源清单。
- 不暴露保存草稿、发布、回滚、资源修改或助手修改入口。

事实来源和投影规则：

- 用户侧摘要优先来自草稿 `SKILL.md`，用于显示当前正在编辑的状态。
- Agent 侧摘要和 Agent View 必须来自已发布 `SKILL.md`，不能泄露草稿描述、草稿资源或草稿更新时间。
- 资源的默认执行状态在共享契约中集中定义，脚本默认不执行。

## 首版验收清单

- 能创建或导入 Skill 文件包草稿。
- 能编辑 `SKILL.md` 或资源文件并保存草稿。
- 能用 Monaco DiffEditor 查看 draft vs published Diff。
- 能运行校验并看到发布门禁状态。
- 能发布新的不可变版本。
- 能在工作区版本上下文中比较历史版本并回滚当前发布指针。
- 能看到 agent 读取的是已发布 Agent View，而不是草稿。
- UI 导航没有详情、助手专注修改、资源管理、版本管理、共享中心、权限策略、Docker 快速部署等独立入口。

## 术语表

- Skill：可被用户维护、可被 agent 发现和读取的能力包。
- Skill 文件包：以 `SKILL.md` 为核心，包含 `agents/`、`scripts/`、`references/`、`assets/` 的目录结构。
- Skill 中心选择边界：列表行点击只更新选中摘要，打开文件工作区是独立显式动作。
- 草稿：用户或助手修改后的未发布内容。
- 发布版本：用户确认发布后生成的不可变快照。
- 发布指针：当前对用户和 agent 生效的发布版本引用。
- Agent View：agent 实际读取和消费的 Skill 视图。
- Diff：草稿与发布版本，或两个历史版本之间的差异视图。
- 发布门禁：发布前必须满足的条件，包括查看 Diff、运行校验、无阻断错误和用户确认。
- 用户写侧 API：面向用户和平台助手的 API，允许在平台规则内修改草稿和发布版本。
- Agent 读侧 API：面向 agent 的 API，只允许读取已发布版本的受控投影。

## 参考文献

- `specs/001-skill-workspace/spec.md`
- `specs/001-skill-workspace/ui/interactive-prototype.html`
- `apps/api/src/controllers/skills.controller.ts`
- `apps/api/src/controllers/agent.controller.ts`
- `apps/api/src/skills.service.ts`
- `apps/web/src/App.tsx`
- `apps/web/src/MonacoWorkbench.tsx`
- `packages/shared/src/index.ts`
- `self_docs/ui-simplification-boundary.md`
