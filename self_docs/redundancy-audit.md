# 项目冗余设计审计

更新时间：2026-05-26

## 结论

本轮复查后，项目骨架已满足当前交付边界：`apps/web`、`apps/api`、`packages/shared`、`specs`、`self_docs` 和 Docker 快速部署入口都已存在，不需要补空目录或占位文件。

当前冗余风险主要来自旧的多页面后台心智。产品规约已经收敛到两个主入口：

- Skill 中心。
- 文件工作区。

版本比较、回滚确认、资源操作、助手上下文和 Agent View 都应留在文件工作区内。独立版本管理页、共享中心、权限后台、多用户管理和组织权限都不是首版最小必须能力。

## 已确认不冗余的部分

以下能力虽然看起来多，但仍然属于当前产品核心链路：

- `apps/api/src/controllers/skills.controller.ts` 中的草稿保存、Diff 审查、校验、发布、版本比较、回滚、资源文件操作和助手接口。
- `apps/api/src/controllers/agent.controller.ts` 中的 Skill 发现、摘要、Agent View 和资源清单只读接口。
- `packages/shared/src/index.ts` 中的 Skill 文件包路径、Agent View、Diff、校验、资源和版本契约。
- `docker-compose.yml`、`Dockerfile.api`、`Dockerfile.web`，因为项目规则要求 Docker 快速部署。

这些能力对应 `spec.md` 中的草稿、发布、回滚、agent 只读和 Docker 部署边界，不应优先删除。

## 已处理的冗余点

### 1. 前端一级入口已收敛

`apps/web/src/App.tsx` 的 `PrimaryPage` 当前只包含 Skill 中心和文件工作区。旧的独立详情、助手、资源、权限、部署、版本管理和共享中心页面不再作为一级 route。

后续守卫：

- 新增能力优先放入文件工作区三栏、Skill 中心选中摘要或工作区模态。
- 不再新增独立的详情、助手、资源、权限、版本、共享或部署页面。
- 后续拆分 `App.tsx` 时先拆 Skill Center、Workspace 和 Workspace 子面板，不重新创建旧页面路由。

### 2. 结构测试已改为保护两入口边界

`scripts/structure-smoke.cjs` 已改为：

- 固定 `PrimaryPage = "skillCenter" | "workspace"`。
- 禁止 `page: "versions"` 和 `page: "agent"` 重新出现在侧边导航。
- 禁止 `AgentPage`、`VersionsPage` 作为独立页面回归。
- 保留工作区中栏 `编辑 / 预览 / Diff / Agent View` 和右栏 `校验 / 版本 / 助手` 的核心约束。

### 3. 文档统一到单用户最小功能

当前应以这些文件作为产品边界来源：

- `specs/001-skill-workspace/spec.md`
- `specs/001-skill-workspace/ui/interactive-prototype.html`
- `self_docs/current-feature-scope.md`
- `self_docs/ui-simplification-delivery-closure.md`
- `README.md`

历史追加式文档如果与上述文件冲突，应视为历史记录，而不是当前实现目标。

### 4. 前端单文件职责仍偏重

`apps/web/src/App.tsx` 仍承担页面状态、API 编排、主导航、工作区和多个子面板。这个问题不影响当前边界，但会增加后续维护成本。

建议拆分顺序：

- `SkillCenterPage`
- `WorkspacePage`
- Workspace 的文件树、主工作面、右侧 inspector、助手输入区
- UI helper 和状态 label map

拆分应配合 typecheck，不做纯格式 churn。

## 当前验收口径

- `rg --files` 能看到推荐工程骨架。
- `spec.md` 明确单用户、两个主入口、文件包工作区和 `SKILL.md` 事实来源。
- 主原型不暴露独立版本管理和共享中心导航。
- Web `PrimaryPage` 只包含 `skillCenter | workspace`。
- 结构 smoke 保护两入口边界。

## 剩余风险

- `self_docs/implementation-summary.md` 是按时间追加的历史记录，仍可能包含旧轮次描述；阅读时应优先使用 `spec.md`、主原型、README 和当前功能范围说明。
- 如果后续新增 token、权限或多用户能力，必须先更新 spec，并作为后续增强进入，不应直接塞回主导航。
- 如果继续在 `App.tsx` 内堆叠子面板，单文件维护成本仍会升高。
- 目前 `.codex/hooks` 有既有改动，清理时不要误回滚无关 hook 变更。

## 术语表

- 冗余设计：与当前产品边界不一致、增加维护成本或误导后续实现的结构、页面、测试或文档。
- PrimaryPage：首版主导航页面类型，当前只应包含 Skill 中心和文件工作区。
- 内嵌上下文能力：不单独进入主导航，而是放在 Skill 中心选中摘要、文件工作区右侧面板、文件树、Agent View 或模态中的能力。
- 结构 smoke：通过源代码和文档断言固定项目边界的快速测试。
- 两入口边界：Skill 中心、文件工作区两个主入口组成的首版产品边界。

## 参考文献

- `AGENTS.md`
- `README.md`
- `specs/001-skill-workspace/spec.md`
- `specs/001-skill-workspace/ui/interactive-prototype.html`
- `self_docs/current-feature-scope.md`
- `self_docs/ui-simplification-delivery-closure.md`
- `apps/web/src/App.tsx`
- `apps/api/src/controllers/skills.controller.ts`
- `apps/api/src/controllers/agent.controller.ts`
- `scripts/structure-smoke.cjs`
