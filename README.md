# Skill Hub

Skill Hub 是一个用于开发和管理 Skill 的平台，支持用户通过平台助手进行对话式 Skill 修改。

基于 `specs/001-skill-workspace/spec.md` 描述的 Skill workspace 规范实现。

## 技术栈

- **前端**: React + Vite + TypeScript + Monaco Editor
- **后端**: NestJS + TypeScript
- **架构**: Monorepo (npm workspaces)

## 快速开始

```bash
# 安装依赖
npm install

# 启动开发服务
npm run dev
```

启动后访问：
- Web UI: http://localhost:5173
- API: http://localhost:3101/api

## 项目结构

```
skill-hub/
├── .codex/           # Codex hook 配置
├── apps/
│   ├── web/          # React 前端应用
│   └── api/          # NestJS 后端 API
├── packages/
│   └── shared/       # 共享类型和工具
├── specs/
│   └── 001-skill-workspace/  # 产品规格文档
├── self_docs/         # 项目文档和总结
└── scripts/          # 构建和测试脚本
```

## 核心概念

### Skill Package

Skill 是平台的核心对象，结构如下：

```
skill-name/
├── SKILL.md           # Skill 元数据和说明
├── agents/
│   └── openai.yaml    # Agent 配置
├── scripts/           # 脚本资源
├── references/        # 参考文档
└── assets/            # 静态资源
```

### 工作流程

1. **编辑草稿** - 用户或助手对 `SKILL.md`、Agent 配置和资源文件进行修改
2. **对比差异** - 查看草稿与已发布版本的差异
3. **验证** - 运行验证确保 Skill 可用
4. **发布** - 创建不可变版本快照
5. **Agent 读取** - Agent 仅能读取已发布的内容

## 开发命令

```bash
# 构建所有应用
npm run build

# 类型检查
npm run typecheck

# 代码检查（包含类型检查）
npm run lint

# 运行测试（结构检查 + 契约测试 + Hook 测试）
npm test

# 完整验证（lint + build + test）
npm run verify

# 本地冒烟测试（需先启动 dev 服务）
npm run smoke:local

# 验证 Docker 配置
npm run docker:config
```

> **提示**: `npm run verify` 是主要交付检查命令，运行 lint、build、类型检查、结构测试、契约测试和 Docker 配置验证。

## Docker 部署

```bash
# 构建并启动
docker compose up --build

# 自定义端口
API_PORT=3102 WEB_PORT=5174 docker compose up --build
```

## 已知限制

- 使用 JSON 文件作为演示数据存储，非生产级数据库
- 尚未实现认证和权限系统
- 助手功能为示例逻辑，非完整 LLM 支持

## 文档索引

| 文档 | 说明 |
|------|------|
| `specs/001-skill-workspace/spec.md` | 产品规格 |
| `self_docs/implementation-summary.md` | 实现总结 |
| `self_docs/docker-runbook.md` | Docker 部署指南 |
| `self_docs/next-steps.md` | 后续计划 |

## 术语表

- **Agent View**: Agent 可消费的已发布或草稿视图，包含触发元数据、加载指令和可用资源
- **Draft**: 未发布的草稿内容，对用户可见但 Agent 不可见
- **Published Version**: 不可变的 Skill 包快照
- **Publish Gate**: 发布前必须通过的检查流程
- **Resource**: 属于 Skill 包的文件，位于 `scripts/`、`references/` 或 `assets/` 目录

## 参考

- `AGENTS.md` - Agent 配置说明
- `specs/001-skill-workspace/spec.md` - 产品规格
- `packages/shared/src/index.ts` - 共享类型定义
