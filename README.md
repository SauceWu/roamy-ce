# Roamy

AI 旅行行程规划产品，采用「**一套核心逻辑 + 多个外壳**」架构。用户输入目的地、天数、兴趣和节奏，Roamy 生成结构化的逐日行程。

同一套确定性核心逻辑（`@roamy/core`）被多个外壳真正复用、**永不重复实现**：移动 App 的后端 API、可挂进 ChatGPT 的 MCP server、Expo + React Native Web 统一 App（iOS / Android / Web），以及 Telegram Mini App。这是选 TypeScript 的全部理由，也是本仓库守住的架构前提。

## 核心价值

> 核心逻辑只写一次（在 `@roamy/core`），被 `api` / `mcp-server` / `app` / `telegram` 所有外壳真正复用、永不重复实现。

依赖方向干净、无回路：

```
                       ┌──────────────┐
                       │  @roamy/core │  纯 TS：zod schemas + 确定性 searchPlaces/buildItinerary
                       │ （无 UI/网络/ │  不依赖任何 UI / 网络 / 宿主框架 / 大模型
                       │  框架/LLM）   │
                       └──────┬───────┘
            类型+运行时        │         仅类型 (import type)
        ┌────────────┬────────┴───────────┬──────────────┐
        ▼            ▼                    ▼              ▼
  ┌──────────┐ ┌─────────────┐   ┌──────────────────┐   │
  │ @roamy/  │ │ @roamy/     │   │ @roamy/api-client│   │
  │   api    │ │ mcp-server  │   │ （共享网络层 +    │   │
  │ (Express)│ │ (MCP Apps)  │   │  view-model）     │   │
  └────┬─────┘ └─────────────┘   └────────┬─────────┘   │
       │ 唯一持有密钥 + LLM                │ HTTP          │
       │ POST /api/plan                  ▼               ▼
       │                          ┌──────────┐   ┌──────────────┐
       └─────────  HTTP  ─────────│@roamy/app│   │@roamy/telegram│
                                  │ Expo RNW │   │ Mini App 薄包  │
                                  │iOS/安卓/Web│  │（复用 app web）│
                                  └──────────┘   └──────────────┘
```

- **客户端（`app` / `telegram`）只 import core 的「类型」**，行为一律走 HTTP。
- **密钥只在服务端**：`OPENAI_API_KEY`、`TELEGRAM_BOT_TOKEN` 仅存在于 `@roamy/api`，绝不进任何客户端 / MCP / bundle，也不出现在任何 HTTP 响应、日志或错误体里。

## 仓库结构

| 包 | 路径 | 作用 |
|----|------|------|
| `@roamy/core` | `packages/core` | 纯净领域核心：zod 定义的 `Place` / `ItineraryInput` / `Itinerary` schema + 类型，确定性 `searchPlaces`（mock，含注入 seam）与 `buildItinerary`（逐日排程器）。无 UI / 网络 / 框架 / LLM 依赖。 |
| `@roamy/api-client` | `packages/api-client` | 共享纯 TS 客户端层：`planItinerary()`（over `fetch`）、按 `kind` 区分的 `ApiError`、纯 view-model（`typeMeta`/格式化/`groupByDay`/`mapsDeeplink`）。`app` 与 `telegram` 共用，无任何客户端重复实现网络调用。 |
| `@roamy/api` | `apps/api` | 唯一持有密钥与 LLM 的 Express 服务。`POST /api/plan`：校验 → OpenAI Structured Outputs → 重新校验 → 重试一次 → `core.buildItinerary` 确定性兜底（可生成的行程永不 500）。含 `/health`、CORS、超时、统一错误中间件、可插拔鉴权 seam。 |
| `@roamy/mcp-server` | `apps/mcp-server` | ChatGPT MCP Apps server，把 core 暴露为只读、幂等的 `search_places` / `build_itinerary` 工具 + 逐日行程卡片 widget。零密钥、零网络调用。 |
| `@roamy/app` | `apps/app` | 一套 Expo SDK 56 + React Native Web 代码，同时跑 iOS / Android / Web：表单 → 逐日时间线，含骨架加载 / 空态 / 错误重试等精致状态。 |
| `@roamy/telegram` | `packages/telegram` | Telegram Mini App 薄包：复用 `apps/app` 的 web 导出产物，注入官方 `telegram-web-app.js` + 一个 adapter（生命周期 / 主题 / 按钮 / 搬运 `initData`）。零新 UI、零 core 改动。 |

## 环境要求

- **Node.js** `>=22`（见 `.nvmrc` → 22.x）
- **npm** 10+（随 Node 22 附带）— 本仓库用 **npm workspaces**

## 安装

```bash
npm install        # 在仓库根目录，一次装好所有 workspace
```

## 配置（环境变量）

密钥**只在服务端** `@roamy/api`。复制模板后填入真实值（`.env` 已被 git 忽略，绝不提交）：

```bash
cp apps/api/.env.example apps/api/.env
cp apps/app/.env.example apps/app/.env
```

`@roamy/api`（服务端，`apps/api/.env`）：

| 变量 | 必填 | 说明 |
|------|------|------|
| `OPENAI_API_KEY` | ✅ | OpenAI 密钥。仅服务端，绝不进任何客户端 / 响应 / 日志。 |
| `OPENAI_MODEL` | ✅ | 支持 Structured Outputs 的模型 id（如 `gpt-4o-2024-08-06`）。代码从不写死模型名。 |
| `TELEGRAM_BOT_TOKEN` | 可选 | BotFather 的 bot token，用于服务端校验 Telegram Mini App 的 `initData`。仅在用 Telegram 时需要；缺失时纯 web 部署可正常启动，带 `tma` 头的请求返回 401。**禁止**带 `EXPO_PUBLIC_` 前缀。 |
| `PORT` | 可选 | api 监听端口，默认 `3000`。 |
| `CORS_ORIGINS` | 可选 | 逗号分隔的 web / telegram 允许源。未设时回退到有界 dev 默认（仅 localhost），**永不通配**。Telegram Mini App 的请求源是你的托管域名（如 ngrok 域名），须显式加入。 |

`@roamy/app`（客户端，`apps/app/.env`，**仅非密钥**）：

| 变量 | 说明 |
|------|------|
| `EXPO_PUBLIC_API_URL` | api 的基址。模拟器 / web 用 `http://localhost:3000`；真机用局域网 IP 或 HTTPS 隧道。`EXPO_PUBLIC_*` 会在构建时内联进 bundle，**绝不可放密钥**。 |

## 本地运行

启动后端（终端 A）：

```bash
npm run dev -w @roamy/api          # tsx 直跑，监听 PORT（默认 3000）
```

启动统一 App（终端 B）：

```bash
npm run web     -w @roamy/app      # 浏览器（H5）
npm run ios     -w @roamy/app      # iOS 模拟器
npm run android -w @roamy/app      # Android 模拟器
```

启动 MCP server（可选，用于 ChatGPT 开发者模式）：

```bash
npm run dev -w @roamy/mcp-server   # 暴露 /mcp（Streamable HTTP）
# 通过 ngrok 暴露为 HTTPS 后，在 ChatGPT → Settings → Apps & Connectors →
# Advanced → Developer mode → Create 连接（详见 apps/mcp-server/README.md）
```

构建 Telegram Mini App（可选）：

```bash
npm run export:web -w @roamy/app   # 先产出复用的 web 导出
npm run typecheck  -w @roamy/telegram
npm run build      -w @roamy/telegram   # 产出 packages/telegram/dist-web
# 用 HTTPS 隧道（ngrok 等）托管 dist-web，并把该域名加入 api 的 CORS_ORIGINS；
# 在 BotFather 注册 Mini App URL（详见 packages/telegram/README.md）
```

各包更详细的运行说明见其自身的 `README.md`。

## 构建 / 测试 / 检查

```bash
npm run build        # tsc -b（project references；core 编译为 dist 被各端消费）
npm test             # 全量单测（vitest）+ bundle 纯度检查
npm run lint         # eslint，--max-warnings 0
```

测试全程**零真实 OpenAI 调用、不需要任何 key**。`test:purity` 会扫描 web bundle，确保 `OPENAI_API_KEY` / `TELEGRAM_BOT_TOKEN` / `sk-` 形态密钥 / zod 运行时等都不会泄漏进客户端产物。

## 安全模型

- 密钥（`OPENAI_API_KEY` / `TELEGRAM_BOT_TOKEN`）**只**在 `@roamy/api` 的 `src/env.ts` 单点读取，绝不进客户端 bundle、MCP payload、HTTP 响应、日志或错误体。
- Telegram `initData` 的 HMAC 校验**只在服务端**（零依赖手写 `node:crypto`，时序安全比较 + `auth_date` 防重放），作为 api 可插拔鉴权 seam 的第一个真实消费者。
- `@roamy/core` 保持纯净（无 Node 内置 / 网络 / LLM），既是架构前提，也让它能安全地被 Metro 打进 RN bundle。
- bundle 纯度由 CI 门禁强制（`npm test` 含 `test:purity`）。

## 技术栈

TypeScript strict 全程 · zod v4（schema + 类型单一来源，strict-output 兼容）· OpenAI Node SDK（Structured Outputs）· Express 5 · `@modelcontextprotocol/sdk` + `@modelcontextprotocol/ext-apps` · Expo SDK 56（React Native Web）· npm workspaces。

详见 `CLAUDE.md` 的技术栈与版本兼容性说明。

## 交付状态

里程碑 v1.0：`core → mcp-server → api → api-client + 统一 App → telegram` 全部 5 个阶段已完成。两项人工验收待办：App 的 web 视觉冒烟、Telegram 真机（BotFather + ngrok）冒烟。
