# Docker Runbook

## 目标

本文档记录 Skill Hub 当前 Docker 快速部署路径。部署目标仍是 `specs/001-skill-workspace/spec.md` 定义的 Skill 文件包工作区：Web 负责桌面工作台，API 负责草稿、发布门禁、版本、资源、助手草稿修改和 agent 只读读取入口。

## 服务结构

```mermaid
flowchart LR
  Browser[Browser] --> Web[Nginx Web Container]
  Web --> API[NestJS API Container]
  API --> Data[(skill-hub-data volume)]
  Agent[Agent] --> API
```

- `web`: 使用 `Dockerfile.web` 构建 React + Vite 静态文件，并由 Nginx 提供页面和 `/api/` 反向代理。
- `api`: 使用 `Dockerfile.api` 构建 NestJS 服务，容器内监听 `3000`，全局 API 前缀为 `/api`。
- `skill-hub-data`: Docker volume，挂载到 API 容器的 `/data`，用于 demo JSON store。
- `healthcheck`: Compose 为 API `/api/health` 和 Web `/` 定义容器健康检查，Web 会等待 API healthy 后启动。

## 启动

默认端口：

```bash
docker compose up --build
```

- Web: `http://localhost:5173`
- API: `http://localhost:3000/api`

如果本机端口被占用，不需要改 compose 文件，直接覆盖 host port：

```bash
API_PORT=3102 WEB_PORT=5174 docker compose up --build
```

- Web: `http://localhost:5174`
- API: `http://localhost:3102/api`

## 健康检查

启动后可用以下命令确认服务和 agent 只读契约：

```bash
docker compose ps
curl http://127.0.0.1:5174/
curl http://127.0.0.1:3102/api/health
curl http://127.0.0.1:3102/api/agent/skills
```

预期结果：

- `docker compose ps` 中 API 与 Web health 状态可读，并最终进入 healthy。
- Web 返回 HTTP `200`。
- API health 返回 `status: ok`。
- agent 只读读取通过 `/api/agent/skills` 暴露已发布可读 Skill；该入口不提供草稿写入、发布、回滚、token 或权限策略操作。

## 清理

停止并移除容器和网络：

```bash
docker compose down
```

保留默认数据卷，便于后续 demo 复用。需要清理 volume 时再显式执行：

```bash
docker volume rm skill_hub_skill-hub-data
```

## 容器级验收命令

完整容器级验收建议执行：

```bash
docker compose build
API_PORT=3102 WEB_PORT=5174 docker compose up -d
docker compose ps
curl http://127.0.0.1:5174/
curl http://127.0.0.1:3102/api/health
curl http://127.0.0.1:3102/api/agent/skills
docker compose down
npm run verify
```

当前自动化交付验证已覆盖 `npm run verify`，其中包含 `docker compose config` 来校验 compose 图和 healthcheck wiring。完整容器实例启动不放入 `verify`，需要按上面的命令单独复核。最近一次本地复核先执行 `docker compose build`，再用 `API_PORT=3102 WEB_PORT=5174 docker compose up -d` 启动成功，API 与 Web 均通过容器 healthcheck，并通过覆盖 URL 的 `npm run smoke:local` 检查了 Web 根路径和 API health；验证结束后已执行 `docker compose down` 清理容器和网络。

注意：如果本机默认 API host port `3000` 被既有进程占用，可使用 `API_PORT=3102`。

## 术语表

- API Host Port: 映射到宿主机的 API 端口，默认 `3000`，可用 `API_PORT` 覆盖。
- Agent Read Endpoint: 当前 demo API 暴露的只读读取入口，用于表达 agent 只能发现和读取已发布 Skill surface。
- Docker Healthcheck: Compose 定义的容器健康检查，当前用于暴露 API 和 Web 是否已可服务。
- Docker Workspace Manifest: 镜像安装依赖前复制的 workspace package manifests，用于让 npm 在干净镜像上下文中解析根 `apps/*` 与 `packages/*` 工作区。
- Targeted Workspace Install: Dockerfile 中使用 `npm ci --workspace ...` 只安装当前镜像需要的 workspace，同时保持 lockfile 可复现安装。
- Docker Volume: Docker 管理的数据卷，当前用于保存 API demo JSON store。
- Web Host Port: 映射到宿主机的 Web 端口，默认 `5173`，可用 `WEB_PORT` 覆盖。

## 参考文献

- `AGENTS.md`
- `README.md`
- `docker-compose.yml`
- `Dockerfile.api`
- `Dockerfile.web`
- `apps/api/src/main.ts`
- `apps/web/nginx.conf`
- `packages/shared/src/index.ts`
- `specs/001-skill-workspace/spec.md`
