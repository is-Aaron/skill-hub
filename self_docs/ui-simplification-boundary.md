# UI 简化边界说明

## 背景

当前产品的核心不是通用后台，也不是运营 Dashboard，而是单用户使用的 Skill 文件包工作台。

首页应帮助用户快速完成三件事：

- 找到或创建 Skill。
- 判断当前发布版本、草稿状态和 Agent 只读状态。
- 进入文件工作区维护 Skill 包。

## 一级入口

只保留两个一级入口：

- Skill 中心：Skill 列表、当前版本、草稿状态、Agent 状态和进入文件工作区的入口。
- 文件工作区：文件树、编辑、预览、Diff、Agent View、校验、版本上下文、助手上下文和发布门禁。

以下能力不作为默认一级入口，但仍可从上下文进入：

- Skill 详情：合并到 Skill 中心选中摘要和 Workspace 顶部状态。
- 对话式修改：合并到 Workspace 右侧助手上下文。
- 资源管理：合并到文件树和文件编辑能力。
- 版本比较和回滚：合并到 Workspace 右侧版本上下文和模态确认。
- Agent 读取检查：合并到 Workspace 中栏 Agent View。
- 权限策略、只读令牌、多用户和组织权限：不属于首版最小 UI。
- Docker 部署：保留为工程和文档能力，不进入核心产品导航。

## 设计原则

- 首屏不放统计卡片，避免把产品误导成运营 Dashboard。
- Skill 中心只展示版本、草稿、Agent 状态和进入工作区等决策字段。
- 文件工作区保持工程工具感，左文件树、中编辑/Diff/Agent View、右校验/版本/助手上下文。
- Assistant 和资源能力服务于文件包草稿，不应抢占主导航。
- Agent View 只针对已发布版本和草稿预览的差异；草稿默认不对 agent 生效。
- 发布仍必须经过 Diff、校验和用户确认。
- Diff 和代码编辑优先使用 Monaco Editor / Monaco DiffEditor，保持接近 VS Code Web 的工程工具体验。

## 术语表

- Skill 文件包：以 `SKILL.md` 为核心，包含 `agents/`、`scripts/`、`references/`、`assets/` 的文件目录。
- 草稿：用户或助手修改后的未发布内容。
- 发布指针：当前对用户和 agent 生效的不可变版本引用。
- Agent View：agent 实际读取的 Skill 消费视图。
- Monaco：VS Code 使用的 Web 编辑器核心，平台用于编辑和 Diff。
- 两入口边界：Skill 中心和文件工作区组成的首版主导航边界。

## 参考文献

- `AGENTS.md`
- `README.md`
- `specs/001-skill-workspace/spec.md`
- `specs/001-skill-workspace/ui/interactive-prototype.html`
- `self_docs/current-feature-scope.md`
- `apps/web/src/App.tsx`
- `apps/web/src/MonacoWorkbench.tsx`
- `scripts/structure-smoke.cjs`
