# @roamy/auth

**纯共享鉴权层** —— Roamy 三端（api / app / telegram）共用同一套鉴权类型、结构校验与错误语义，永不重复实现。它镜像 `@roamy/core` / `@roamy/api-client` 的「纯共享层」定位：**仅依赖 `zod`**，零 crypto / DB / 网络 / Node 专有 API。

## 它是什么

一个只导出「形状 + 纯结构校验 + 错误语义 + 请求体契约」的纯 TypeScript 包：

- session token 的 **shape**（`SessionClaims` zod schema），以及对结构的纯校验
- 统一的 **错误类型**（`AuthError`），三端共用一套语义
- 登录/注册的 **请求体 schema**（`CredentialsInput` / `TelegramLoginInput`）
- Bearer 头部的 **纯字符串逻辑**（`parseBearer` / `formatBearer`）

## 安装

仓库内 workspace 依赖，无需单独安装：

```jsonc
// 某个 server 包的 package.json
"dependencies": { "@roamy/auth": "*" }
```

## 导出清单

| 导出 | 类型 | 说明 |
|------|------|------|
| `SessionClaims` | zod schema | token payload 形状 `{ sub, iss, iat, exp, ver }`，全部必填 |
| `SessionClaimsT` | type | `z.infer<typeof SessionClaims>` |
| `isExpired(claims, nowSec)` | 纯函数 | `nowSec >= claims.exp`，无副作用、幂等 |
| `AuthError` | class extends Error | `readonly kind: "expired" \| "malformed" \| "unauthenticated"` |
| `AuthErrorKind` | type | 上述 kind 联合类型 |
| `CredentialsInput` | zod schema | 邮箱或手机（至少一个）+ 密码（≥8）；用 `.nullable()` 非 `.optional()` |
| `CredentialsInputT` | type | 推导类型 |
| `TelegramLoginInput` | zod schema | `{ initData: string }`（原始串） |
| `TelegramLoginInputT` | type | 推导类型 |
| `parseBearer(header)` | 纯函数 | `"Bearer <token>"` → `token`，否则 `null` |
| `formatBearer(token)` | 纯函数 | → `"Bearer <token>"` |

## 纯净边界（重要）

本包 **绝不包含** 任何密钥相关逻辑：

- **签名 / 验签**（需 `SESSION_SECRET`）、**密码哈希**（argon2id）、**DB 访问**、Telegram bot token —— 全部属于 **`apps/api`（server-only）**，绝不下沉到此包。
- token 的真伪由 **api 端**（HMAC 验签）裁决；本包只描述 token 的形状并提供 `isExpired` 这类结构校验。客户端永不可信。

因此：

- **客户端（app / telegram）只能 `import type`** 持有 token 形状，并用 `formatBearer` 构造 `Authorization` 头，**零密钥进 bundle**。
- **服务端（apps/api）** 可 `import` 纯函数 / schema 来 parse claims、校验请求体。

## 消费方式

服务端（解析与校验）：

```ts
import { SessionClaims, isExpired, parseBearer, AuthError } from '@roamy/auth';

const token = parseBearer(req.headers.authorization);
if (!token) throw new AuthError('unauthenticated');
// ...（api 内先 HMAC 验签，再）：
const claims = SessionClaims.parse(payload);
if (isExpired(claims, Math.floor(Date.now() / 1000))) throw new AuthError('expired');
```

客户端（仅类型 + 构造头）：

```ts
import { formatBearer, type SessionClaimsT } from '@roamy/auth';

const getAuthHeader = () => ({ Authorization: formatBearer(token) });
```

## 工程约定

- `exports` 的 `types` 条件列在 `import` / `default` **之前**（SDK53+ Metro 解析陷阱）。
- 已加入根 `tsconfig.json` 的 `references`（服务端 TS 项目引用消费）。
- **不进 `apps/app` 的 Metro 配置** —— 没有任何运行时进入客户端 bundle，客户端只 `import type`。
