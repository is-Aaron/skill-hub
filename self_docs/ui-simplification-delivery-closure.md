# UI 简化交付闭环

更新时间：2026-05-26

## 背景

本轮交付按用户反馈继续收敛：Skill Hub 是单用户使用的 Skill 文件包工作台，不再把多用户、共享中心、独立版本管理或权限后台作为首版必须能力。

系统最终描述和主 UI 原型已经统一到两个主入口：

- Skill 中心。
- 文件工作区。

版本比较、回滚确认、Agent View、助手修改和资源操作都留在文件工作区内。

## 变更摘要

- `specs/001-skill-workspace/spec.md` 已把产品页面地图收敛成两个主入口，并明确版本和 Agent 读取能力的合并位置。
- `specs/001-skill-workspace/ui/interactive-prototype.html` 已删除独立版本管理和共享中心导航，只保留 Skill 列表和三栏文件工作区。
- `self_docs/current-feature-scope.md` 已重写为单用户最小功能范围。
- `apps/web/src/App.tsx` 已把 `PrimaryPage` 收敛为 `skillCenter | workspace`，删除独立 `AgentPage`、`VersionsPage` 和共享策略 UI。
- 不依赖已选 Skill 的前端页面类型已命名为 `SkillIndependentPage`，当前只包含 `skillCenter`，避免后续再把详情、助手、版本或共享能力恢复成独立一级 route。
- Skill 中心列表行点击只更新右侧选中摘要，打开文件工作区保留为显式动作，避免首屏列表退化成隐式详情页或普通 CRUD 后台。
- Workspace 本地回调使用 `MaybePromise` 表达同步或异步保存能力；`switchPage` 保持同步，避免把普通页面切换伪装成异步流程。
- Draft Diff 打开路径已收敛为 shared `NonEmptyArray` guard + Workspace resolver：导入文件包、资源删除、Skill 中心 Diff 入口和助手草稿变更都只会审查真实存在的草稿差异文件。
- 后端契约烟测已补强 `draft-diff` 只读边界：读取 draft vs published Diff 不会写入 `diffViewed`，发布门禁证据只能通过独立 `diff-reviewed` 用户动作记录。
- 后端契约烟测进一步固定：即使读取过 `draft-diff` 并运行校验，只要没有显式 `diff-reviewed`，发布仍必须被门禁阻断，当前发布版本不能改变。
- 前端工作区已把草稿变更判断收敛到 `hasDraftChanges(skill)`，发布门禁、状态栏、Gate checklist 和 Diff 说明复用同一个 DTO helper，避免 `changedFiles.length` 语义散落。
- Agent 访问判断已上移到 shared `isAgentReadableAccess` / `isAgentRestrictedAccess` domain predicate；前端保留 `isAgentReadable` / `isAgentRestricted` UI 包装，后端 Skill 列表过滤和 agent 只读守卫也复用同一 shared 判断。
- `scripts/structure-smoke.cjs` 已改为守卫两个主入口，避免前端和原型重新暴露 Version Management 或 Sharing Center 一级入口。
- `README.md` 已同步说明当前 UI scope 是 Skill Center + File Workspace。

## 当前产品边界

必须保留：

- `SKILL.md` 是事实来源。
- 人工编辑和助手建议先进入草稿。
- 发布必须经过 Diff、校验和用户确认。
- 发布版本不可变。
- 回滚只切换发布指针。
- Agent 默认只读，只能读取已发布 Agent View 和资源清单。
- 草稿默认不对 agent 生效。

不作为首版独立页面：

- 独立详情页。
- 独立助手页。
- 独立资源管理页。
- 独立版本管理页。
- 独立共享中心。
- 独立权限策略页。
- 独立部署页。

## 运行方式

本地开发：

```bash
npm install
npm run dev
```

默认地址：

- Web: `http://localhost:5173`
- API: `http://localhost:3101/api`

本地服务启动后可运行：

```bash
npm run smoke:local
```

Docker 快速部署：

```bash
docker compose up --build
```

如果端口被占用：

```bash
API_PORT=3102 WEB_PORT=5174 docker compose up --build
```

## 验证结果

当前交付闭环已执行：

```bash
npm run typecheck -w @skill-hub/web
npm run test:structure
git diff --check
npm run verify
npm run dev
npm run smoke:local
```

结果通过。`npm run verify` 覆盖 typecheck 式 lint、shared / API / Web 完整 build、structure smoke、contract smoke、Codex stop hook 测试和 `docker compose config`。`git diff --check` 确认当前补丁没有空白错误。

最新复核（2026-05-26）再次执行：

```bash
npm run verify
git diff --check
npm run dev
npm run smoke:local
ps -axo pid,ppid,command | rg "skill-hub|vite --host|dist/main.js|concurrently|PORT=3101|API_PROXY_TARGET"
```

结果通过。`npm run verify` 完成类型检查式 lint、完整 build、structure smoke、contract smoke、hook tests 和 compose 配置校验；`git diff --check` 无空白错误。`npm run dev` 在默认沙箱中因 `0.0.0.0:5173` 和 `0.0.0.0:3101` 监听权限被拒绝，提升权限后成功启动 Web `http://localhost:5173/` 与 API `http://localhost:3101/api`。`npm run smoke:local` 在默认沙箱中无法访问 localhost，提升权限后通过 Web 根路径和 API health 检查。

本轮本地 smoke 结束后已关闭临时 dev 进程，并通过进程检查确认没有残留 `skill-hub` / Vite / API dev server 进程。当前 Codex 沙箱中监听端口和访问 localhost 需要提升权限；日常本机终端运行不需要这一步。

本轮没有重新执行完整 `docker compose up --build` 容器实例；Docker 运行态复核仍按 `README.md` 与 `self_docs/docker-runbook.md` 单独执行。

最新交付复核（2026-05-26）再次执行：

```bash
npm run verify
git diff --check
```

结果通过。该次复核覆盖 typecheck 式 lint、shared / API / Web 完整 build、structure smoke、contract smoke、Codex stop hook 测试和 `docker compose config`，并确认当前补丁无空白错误。Web build 仍出现已知 Monaco chunk-size warning，但不阻断构建。本次复核没有重新启动 dev server，也没有执行完整 `docker compose up --build` 容器实例；运行态复核仍按 `README.md` 和 `self_docs/docker-runbook.md` 单独执行。

最新运行态复核（2026-05-26）再次执行：

```bash
npm run verify
npm run dev
npm run smoke:local
git diff --check
```

结果通过。`npm run verify` 覆盖 typecheck 式 lint、shared / API / Web 完整 build、structure smoke、contract smoke、Codex stop hook 测试和 `docker compose config`；生产构建仍出现已知 Monaco chunk-size warning，但不阻断构建。默认沙箱下 `npm run dev` 因 `0.0.0.0:5173` 和 `0.0.0.0:3101` 监听权限报 `EPERM`，提升权限后 Web `http://localhost:5173/` 与 API `http://localhost:3101/api` 成功启动；默认沙箱下 `npm run smoke:local` 无法访问 localhost，提升权限后通过 Web 根路径和 API health 检查。验证结束后已停止本轮 dev server，`git diff --check` 确认当前补丁无空白错误。本轮仍未重新执行完整 `docker compose up --build` 容器实例；Docker 运行态复核按 `README.md` 与 `self_docs/docker-runbook.md` 单独执行。

最新文档闭环复核（2026-05-26）补充记录：

```bash
npm run verify
git diff --check
rg -n "DraftReviewState|getDraftDiffStatus|npm run verify|docker compose up --build|术语表|参考文献" README.md self_docs
```

结果通过。前端 Diff 审查状态已收敛为 `DraftReviewState` 和 `getDraftDiffStatus`，Skill Center、Workspace 状态条、Stage 状态和助手上下文不再各自维护 `reviewed / required / clean` 分支；结构烟测固定该实现边界。`npm run verify` 和 `git diff --check` 已通过，运行方式、Docker 快速部署、Monaco chunk-size warning、dev server smoke 与容器运行态风险仍记录在 README、Docker runbook 和本闭环文档中。本次复核没有重新启动 dev server，也没有重新执行完整 Docker 容器实例。

最新 Docker 交付复核（2026-05-26）补充记录：

```bash
npm run verify
docker compose build
API_PORT=3102 WEB_PORT=5174 docker compose up -d
WEB_URL=http://127.0.0.1:5174/ API_HEALTH_URL=http://127.0.0.1:3102/api/health npm run smoke:local
docker compose down
git diff --check
```

结果通过。Dockerfile 已改为复制完整 workspace package manifests，并使用定向 `npm ci` 安装 API/shared 或 Web/shared，解决干净镜像构建时根 `apps/*` workspace manifest 不完整的风险；结构烟测固定该边界。默认 API host port `3000` 当前被本机占用，因此本轮使用 README 与 runbook 中记录的 `3102/5174` 覆盖端口完成容器运行态 smoke。验证结束后已清理 compose 容器和网络。构建中仍出现 npm audit vulnerability 提示，尚未做依赖升级或漏洞分级处置。

2026-05-26 针对交付前 DTO / 导入边界和运行态复核：

```bash
npm run verify
npm run smoke:local
git diff --check
lsof -nP -iTCP:5173 -iTCP:3101 -sTCP:LISTEN
```

结果通过。后端服务层已把 `SkillSummary.tags` 也纳入 DTO 克隆边界，契约烟测覆盖 user summary、列表 summary、agent summary 和 agent discovery；前端文件包导入已从裸 `JSON.parse(... ) as ImportSkillPackageRequest` 改为 shared `isRecord` 加字段 guard 的请求收窄，结构烟测固定该边界。完整 `npm run verify` 覆盖 typecheck 式 lint、shared / API / Web 完整 build、structure smoke、contract smoke、Codex stop hook 测试和 `docker compose config`；生产构建仍出现已知 Monaco chunk-size warning，但不阻断构建。提升权限启动本地 Web/API 后，`npm run smoke:local` 通过 Web 根路径和 API health；默认沙箱下 localhost smoke 仍会失败，原因是当前执行环境不能访问本机端口。验证结束后已停止 dev server，并确认 `5173` 和 `3101` 无监听残留。本次未重新执行完整 Docker 容器实例；Docker 运行态以 `self_docs/docker-runbook.md` 和上一条容器复核记录为准。

2026-05-26 针对 Skill 中心选择边界和 Workspace 回调类型收口：

```bash
npm run typecheck -w @skill-hub/web
npm run test:structure
npm run test:contracts
npm run verify
npm run dev
npm run smoke:local
git diff --check
```

结果通过。Skill 中心列表行点击现在只选择 Skill 并刷新右侧摘要，进入文件工作区仍需显式点击打开工作区动作；结构烟测固定 `onSelectSkill` 与 `onOpenWorkspace` 两条路径，避免列表扫描重新变成隐式详情跳转。Workspace `onSelectFile` 和 `onSave` 使用 `MaybePromise<void>` 表达可同步也可异步的本地回调，普通 `switchPage` 保持同步，避免组件 props 用 `void` 类型隐藏实际异步保存。完整 `npm run verify` 继续覆盖 typecheck 式 lint、完整 build、structure smoke、contract smoke、Codex stop hook 测试和 `docker compose config`；提升权限启动本地 Web/API 后，`npm run smoke:local` 通过 Web 根路径和 API health。验证结束后已停止本轮 dev server 并确认端口释放。本轮没有重新执行完整 Docker 容器实例。

2026-05-26 针对 Agent View DTO 边界和验证闭环：

```bash
npm run typecheck -w @skill-hub/web
npm run test:structure
npm run verify
git diff --check
```

结果通过。Workspace 进入 Agent View 前现在会先保存当前草稿，然后继续消费 API 返回的 `SkillDto.agentViewDraft` / `SkillDto.agentViewPublished`；前端仍不调用 shared `buildAgentView` 本地重建 DTO。结构烟测固定 toolbar 和 stage-tab 两条 Agent View 入口都要先保存草稿，并继续阻止前端出现 `buildAgentView(`。最新完整 `npm run verify` 覆盖 typecheck 式 lint、shared / API / Web 完整 build、structure smoke、contract smoke、Codex stop hook 测试和 `docker compose config`；Web build 仍只有既有 Monaco chunk-size warning，不阻断构建。本轮没有重新启动 dev server、运行 `npm run smoke:local` 或执行完整 Docker 容器实例。

2026-05-26 针对 Agent View 空资源态和本地运行态验证：

```bash
npm run build -w @skill-hub/web
npm run test:contracts
npm run test:structure
npm run verify
npm run smoke:local
git diff --check
```

结果通过。Workspace Agent View 已补齐空 Available Resources 的显式空态，后端契约烟测覆盖发布后无资源 Skill 的 Agent View 与 resources 端点返回空数组；无资源不再表现为空白区，也不会生成虚假的 agent 资源。完整 `npm run verify` 继续通过；提升权限启动本地 Web/API 后，`npm run smoke:local` 通过 Web 根路径和 API health 检查，验证结束后已停止 dev server 并确认 `5173` / `3101` 无监听残留。默认沙箱下 localhost 监听和访问仍会因执行环境限制失败，不属于产品运行步骤。本轮仍未重新执行完整 Docker 容器实例；Docker 运行态复核按 `README.md` 与 `self_docs/docker-runbook.md` 单独执行。

## 剩余风险

- `self_docs/implementation-summary.md` 仍保留大量按时间追加的历史记录；涉及 Access Policy、Agent token、共享中心或多用户能力的旧记录已标注为历史上下文，当前产品边界仍应优先按 `spec.md`、主原型和 `current-feature-scope.md` 判读。
- agent token 和 access-policy 演示接口已从最小后端边界移除；契约层改为锁定 agent controller 只暴露 published read endpoints。
- `App.tsx` 仍是较大的单文件工作台；后续可在不改变两个主入口的前提下拆分页面、子面板和 service 内部职责。
- Web 生产构建仍有 Monaco 相关 chunk-size warning，属于编辑器体积风险，不阻断当前交付；后续可通过更细粒度 code splitting 或 chunk 配置优化。
- 本轮已做 HTTP smoke，但没有补充浏览器截图或逐项点击交互复核；桌面导航和 Workspace 三栏视觉细节后续仍建议用浏览器检查。
- Docker 构建仍报告 npm audit vulnerability 提示；本轮只验证 build 和运行态，没有做依赖升级或漏洞分级处置。

## 后续 TODO

- 逐步把 `App.tsx` 拆成 Skill Center、Workspace、Workspace 子面板和 shared UI helper。
- 继续完善文件工作区右侧版本上下文，避免回滚流程退化成独立页面。
- 如果需要 token、访问策略或多用户能力，先作为后续增强写入 spec，不进入当前最小 UI。
- 如需部署验收，执行 `docker compose up --build`，再检查 Web、API health 和 agent 只读响应。

## 术语表

- Skill 文件包：以 `SKILL.md` 为核心，并包含 `agents/`、`scripts/`、`references/`、`assets/` 的目录结构。
- PrimaryPage：前端主导航可进入的首版页面类型，当前只包含 Skill 中心和文件工作区。
- SkillIndependentPage：前端不要求已选中具体 Skill 的页面类型，当前只包含 Skill 中心。
- Skill 中心选择边界：列表行点击只更新选中 Skill 摘要，进入文件工作区需要用户显式点击工作区入口。
- 内嵌上下文能力：不作为首版主导航的能力，例如详情摘要、助手建议、资源文件操作、版本上下文和 Agent View。
- Agent View：agent 实际读取和消费 Skill 时看到的视图。
- 发布门禁：发布前必须满足的条件，包括有草稿、看过 Diff、运行校验、无阻断错误和用户确认。
- 发布指针：当前对用户和 agent 生效的已发布版本引用。
- Smoke Test：快速验证工程结构、契约或本地服务是否符合关键边界的脚本。
- 非空变更列表：通过 shared `NonEmptyArray` 收窄后的草稿变更文件数组，保证 Diff 审查入口只有真实变更文件时才能取首项。
- Draft Diff 只读边界：`draft-diff` 只返回差异，不记录 `diffViewed` 发布门禁证据。
- Diff Reviewed Evidence：用户通过 `diff-reviewed` 动作显式确认已审查草稿差异后形成的发布门禁证据；单纯读取 Diff 或运行校验不能替代。
- DraftReviewState：前端用于统一 Diff 审查展示的三态类型，覆盖 `reviewed`、`required` 和 `clean`，避免 clean package 被误标为需要审查。
- Agent Access Predicate：shared `isAgentReadableAccess` / `isAgentRestrictedAccess` 领域判断，用于集中表达 readable / restricted 分支；前端 UI helper 和后端 agent 只读守卫都复用它们。
- Localhost 沙箱提权：Codex 沙箱中绑定或访问本机端口时可能需要提升权限；这不是项目运行步骤，只是当前执行环境约束。
- Monaco Chunk Warning：生产构建中由 Monaco 编辑器资产导致的 chunk 体积提示，目前不影响构建通过或本地运行。
- Docker Workspace Manifest：Docker install 前复制的 workspace package manifests，用于让 npm 在干净镜像中解析根 `apps/*` 和 `packages/*` 工作区。
- Targeted Workspace Install：Dockerfile 中用 `npm ci --workspace ...` 安装当前镜像需要的 workspace，并保持 lockfile 安装可复现。
- DTO 投影边界：服务层返回给用户侧或 agent 侧的 DTO 不能暴露内部 store 可变引用；当前文件集合、summary tags、助手消息和审计记录都会克隆后返回。
- 导入 JSON Guard：前端导入文件包时先收窄 `JSON.parse` 的 unknown 结果，再构造 `ImportSkillPackageRequest`，避免无校验的类型断言绕过请求边界。
- MaybePromise 回调：前端本地回调可同步完成也可返回 Promise 的类型边界；用于文件选择和草稿保存，不用于把普通页面切换伪装成异步流程。
- Agent View 保存边界：Workspace 顶栏或 stage tab 进入 Agent View 前先保存当前草稿，再使用 API 返回的 draft / published Agent View DTO，避免编辑器缓冲区和草稿预览分叉。
- Agent View 空资源态：Workspace Agent View 在 Available Resources 为空时显示的明确空态，用于让无资源 Skill 仍能完成 agent 可见性审查。

## 参考文献

- `AGENTS.md`
- `README.md`
- `specs/001-skill-workspace/spec.md`
- `specs/001-skill-workspace/ui/interactive-prototype.html`
- `self_docs/current-feature-scope.md`
- `self_docs/docker-runbook.md`
- `apps/api/src/controllers/skills.controller.ts`
- `apps/api/src/skills.service.ts`
- `apps/web/src/App.tsx`
- `apps/web/src/MonacoWorkbench.tsx`
- `scripts/contract-smoke.cjs`
- `scripts/structure-smoke.cjs`
- `scripts/local-dev-smoke.cjs`
