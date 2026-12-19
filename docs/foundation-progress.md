# 基建进度看板

本文档记录平台基建当前做到哪里、还剩什么、下一步做什么。它不替代 `foundation-blueprint.md` 和 RFC，只作为执行进度入口。

规则：

- 阶段范围和退出标准以 `docs/foundation-blueprint.md` 为准。
- M1 具体实现以 `docs/rfc/m1-platform-core-persistence.md` 为准。
- 每完成一个可交付切片，必须更新本文档和 `docs/verification-log.md`。
- 状态只使用：`Done`、`In Progress`、`Pending`、`Blocked`。

## 1. 总览

| 阶段                        | 目标                                                                                                    | 状态        | 当前结论                                                                                                                                                                      |
| --------------------------- | ------------------------------------------------------------------------------------------------------- | ----------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| M0 架构基线                 | 统一架构、文档、CI、Docker 基线                                                                         | Done        | 可以支撑基建优先开发                                                                                                                                                          |
| M1 平台核心持久化           | Platform Core 从内存实现升级为 PostgreSQL                                                               | Done        | 默认 repository 已切换 PostgreSQL；内存实现已降级为测试/显式 fallback；M1 验收项已完成                                                                                        |
| M2 权限、菜单、审计闭环     | 模块权限、菜单、审计统一接入                                                                            | Done        | M2-4 已提交，CI 已通过；权限、菜单、审计链路可支撑 Shell 和模块接入                                                                                                           |
| M3 Web Shell 可用基座       | 登录态、权限菜单、模块挂载                                                                              | Done        | M3-3 浏览器级 smoke 已完成；登录、权限菜单、模块挂载、404 和未登录保护路由均已验证                                                                                            |
| M3.5 收口切片               | M4-1 启动前的基建闭环：manifest 单源、Gateway ADR、登录安全、scope resolver、Shell 路由、跨 schema 规则 | Done        | M3.5-A 至 M3.5-G 全部完成；M3.5 退出，启动 M4-1                                                                                                                               |
| M4 在位管理 MVP             | 第一个业务模块验证平台基建                                                                              | Done        | M4-4 交付验证已完成；presence 模块进入维护态                                                                                                                                  |
| M5 权限与角色管理           | 功能权限 + 数据权限按类型 + 角色管理 UI                                                                 | Done        | 角色管理 + 按类型数据范围 + UI 已交付，门禁就绪                                                                                                                               |
| M6 动态表单 mini + 文件存储 | 固定槽位类型化字段 + 内网文件存储                                                                       | Done        | 后端 + 前端地基 + 工作台首页已交付；forms 配置/填报 UI 迁 M8，M7 通知 + 调度已交付                                                                                            |
| M7 通知 + 定时任务调度      | 自研站内通知 + 调度                                                                                     | Done        | 通知（落库/已读未读/事件驱动生成/接收人可配）+ 调度基建 + SSE + 前端铃铛/卡片/触发点配置 UI 已交付，门禁就绪                                                                  |
| UI 收口切片（M8 前）        | 地基三屏照设计稿像素级还原 + 设计还原度门禁                                                             | Done        | UI-1→UI-2/UI-3→UI-4 已交付；线性图标集 + Card/StatCard + 登录/外壳/工作台还原 + A 类门禁过；门禁纳入 development-workflow §7                                                  |
| M8 人员 / 组织 / 档案       | 以人为中心的组织管理基座                                                                                | Done        | 部门管理 + 档案读写（写收口 + `profile` 写授权）+ 首登向导 + `profile.updated` 通知 + 近况记录 + 人页聚合已交付，门禁就绪；照片 / 重字段编辑 / 固定字段管理写 UI 结转后续切片 |
| M9 在位状态 v2              | 在位作为人员管理切面，UX 一体                                                                           | Done        | **M9-1..M9-5 全部 Done**：状态字典 + 自助登记 v2（forms 泛化）+ 看板实时化 + web v2 + Excel 导出 + M9-5 交付验证通过；M9 整段退出；下一步 M10 日报（M10-0 RFC Accepted 2026-12-19，按 RFC §13 开 M10-1）。详见 verification-log `M9-5 Presence v2 Delivery Verification`                                                                                   |
| M10 日报                    | 组织层级汇总与数据范围                                                                                  | In Progress | M10-0 RFC Accepted（`96c9406`，2026-12-19）；M10-1 任务包评审通过（PR #59 → `9664456`，2026-12-19），实现待开工；M6/M7 已就绪、M9 已关闭                                                                                                                                                                    |
| M11 审批工作流              | 流程类业务 + 跨模块事件                                                                                 | Pending     | 简单串签流 + 节点通知 + 联动在位                                                                                                                                              |
| vNext（M12–M19）            | 事件基建 → IM → Agent 基座 → 任务/日历/会议室 → 多维表格 → 自动化+Agent v2（双轨序列）                  | Pending     | 2026-07 由 ADR-0006 重定义并激活规划；周报/桌面端/内网交付强化进 M20+ 预留桶；**M12-1 outbox 写入侧任务包 + ADR-0007 已就绪（独立评审全落修，待实现）**                       |

> M5 起为 2026-05 重规划后的里程碑，详见 `docs/adr/0005-product-replan-roadmap.md` 与
> `docs/product-requirements.md`。老 M5–M8（审批优先/日报/通知-实时-IM/客户端交付）已作废。

## 2. M0 架构基线

状态：Done

已完成：

- pnpm workspace + Nx 基础结构。
- React/Vite Web Shell 骨架。
- NestJS API 骨架。
- 统一错误格式、trace id、exception filter。
- 平台认证 guard、权限 guard、权限装饰器。
- Platform Core 内存 repository。
- GitHub Actions 基础 CI。
- Docker Compose 生产构建基线。
- `docs/constitution.md`、`docs/architecture.md`、`docs/foundation-blueprint.md`、ADR、M1 RFC、安全基线。
- 架构文档审查修订：里程碑口径、事件表归属、通知/IM 过渡策略、API 版本、Qt 授权、TLS、备份恢复和连接池边界已补齐。

剩余：

- 无 M0 阻塞项。

## 3. M1 平台核心持久化

状态：Done

目标：

- `platform-api` 默认使用 PostgreSQL repository。
- `platform` schema 可从空库迁移生成。
- seed 可幂等执行。
- 管理员可登录。
- 密码使用强 hash。
- session 可持久化验证。
- CI 覆盖数据库集成测试和数据库 E2E。

### 3.1 已完成

| 能力                        | 状态 | 说明                                                                                             |
| --------------------------- | ---- | ------------------------------------------------------------------------------------------------ |
| Drizzle schema              | Done | 已覆盖 platform core 表，并与手写 migration 外键对齐                                             |
| SQL migration               | Done | `0000_init_platform.sql` 可初始化 `platform` schema                                              |
| migration runner            | Done | `pnpm db:migrate` 使用 `platform.schema_migrations` 记录执行状态                                 |
| seed runner                 | Done | `pnpm db:seed` 幂等初始化企业、部门、权限、角色、管理员                                          |
| bootstrap 配置              | Done | 生产环境必须显式设置管理员初始密码，禁止 `admin123`                                              |
| 密码 hash 工具              | Done | 当前使用 Node 内置 `scrypt`，保留算法版本和参数                                                  |
| Docker build context        | Done | `.dockerignore` 已排除本地依赖、构建产物、环境文件和缓存                                         |
| Docker build                | Done | `pnpm docker:build` 本地已通过                                                                   |
| PostgreSQL repository       | Done | `PostgresPlatformRepository` 已实现现有 repository 接口                                          |
| DbModule / DbProvider       | Done | `PlatformModule` 可通过 `PLATFORM_REPOSITORY_DRIVER=postgres` 使用 PostgreSQL                    |
| 登录持久化                  | Done | PostgreSQL 模式下从 `local_identities` 校验 hash 密码                                            |
| session store               | Done | PostgreSQL 模式下登录写入 `platform.sessions`，token 入库只保存 hash                             |
| PostgreSQL E2E smoke        | Done | `RUN_POSTGRES_E2E=true` 时覆盖 seed 管理员登录和受保护接口访问                                   |
| CI PostgreSQL service       | Done | GitHub Actions verify job 启动 PostgreSQL 17 并执行 `pnpm db:setup`                              |
| CI PostgreSQL E2E           | Done | GitHub Actions verify job 执行 `pnpm test:e2e:postgres`                                          |
| lockfile hard gate          | Done | `pnpm-lock.yaml` 已生成，CI 和 Docker 构建已切换为 frozen lockfile                               |
| database error mapper       | Done | PostgreSQL `23505`/`23503` 已映射为 `PLATFORM_DUPLICATE_RESOURCE`/`PLATFORM_REFERENCE_NOT_FOUND` |
| repository integration gate | Done | `pnpm test:db` 已加入 CI；本地真实 PostgreSQL 和远端 CI 均已通过                                 |
| default repository switch   | Done | `platform-api` 默认使用 PostgreSQL；`memory` 必须显式设置 `PLATFORM_REPOSITORY_DRIVER=memory`    |
| memory store fallback       | Done | 内存实现保留为测试 fixture 和显式本地 fallback，不作为生产默认路径                               |

### 3.2 正在做

| 切片 | 能力 | 状态                                                     | 下一步 |
| ---- | ---- | -------------------------------------------------------- | ------ |
| 无   | Done | M1 代码、测试、CI、Docker build、文档和 smoke 规划已完成 |

### 3.3 未开始

| 切片 | 能力 | 状态          | 启动条件 |
| ---- | ---- | ------------- | -------- |
| 无   | Done | M1 无剩余切片 |

### 3.4 M1 剩余交付清单

无。后续进入 M2 权限、菜单、审计闭环。

## 4. M2 权限、菜单、审计闭环

状态：Done

目标：

- 模块权限、菜单、审计统一接入 Platform Core。
- 业务模块不得绕过 Platform Core 自建权限、菜单或审计来源。
- 为 M3 Web Shell 和后续业务模块接入提供可验证的平台链路。

### 4.1 已完成

| 切片 | 能力                      | 状态 | 说明                                                                                                             |
| ---- | ------------------------- | ---- | ---------------------------------------------------------------------------------------------------------------- |
| M2-0 | M2 RFC                    | Done | `docs/rfc/m2-permission-menu-audit.md` 已定义权限、菜单、审计闭环范围                                            |
| M2-1 | 当前用户菜单 + 登录审计   | Done | `GET /api/platform/menus/my` 已按当前用户权限过滤菜单；登录成功写入 `platform.audit_logs`                        |
| M2-1 | 外部审查 P2 修复          | Done | disabled 角色不再贡献当前用户权限；登录审计已写入 traceId、ip、userAgent                                         |
| M2-1 | 菜单 seed                 | Done | 平台首批菜单已随 seed 幂等写入 `platform.menus`                                                                  |
| M2-1 | 测试覆盖                  | Done | 已覆盖内存 E2E、PostgreSQL E2E、repository integration、lint/typecheck                                           |
| M2-2 | module manifest seed 源头 | Done | `platform.module_manifests` 幂等写入；权限和菜单从 manifest 派生                                                 |
| M2-2 | module manifest 只读 API  | Done | `GET /api/platform/module-manifests` 由 `platform:permission:view` 保护                                          |
| M2-3 | 平台关键写操作审计覆盖    | Done | 部门、员工、角色写接口审计、单测、内存 E2E、PostgreSQL E2E 和 Docker build 已完成                                |
| M2-4 | Web Shell 菜单消费        | Done | Shell 登录、`auth/me`、`menus/my` 导航、路由权限过滤、Workbench build、PostgreSQL E2E、Docker build 和 CI 已完成 |

### 4.2 正在做

| 切片 | 能力     | 状态          | 下一步                                                                     |
| ---- | -------- | ------------- | -------------------------------------------------------------------------- |
| M2-2 | 交付闭环 | Done          | 本地 `pnpm verify`、PostgreSQL 集成/E2E、Docker build、代码审查、CI 已完成 |
| 无   | Done     | M2 无剩余切片 |

### 4.3 未开始

| 切片 | 能力 | 状态      | 启动条件 |
| ---- | ---- | --------- | -------- |
| 无   | Done | M2 已退出 |

## 5. M3 Web Shell 可用基座

状态：Done

目标：

- Shell 可通过 Platform Core 完成登录态恢复。
- Shell 导航只由平台菜单驱动。
- 已注册模块可按权限加载。
- 未实现、无权限、未知路径、模块加载失败等状态可被清晰区分。

### 5.1 已完成

| 切片 | 能力                      | 状态 | 说明                                                                                                  |
| ---- | ------------------------- | ---- | ----------------------------------------------------------------------------------------------------- |
| M3-0 | 登录态 + 平台菜单         | Done | 随 M2-4 完成；Shell 已消费 `auth/me` 和 `menus/my`                                                    |
| M3-1 | Shell 页面状态收口        | Done | 首页、待接入菜单、无权限直达、未知路径、模块加载失败均有明确状态；本地 verify 和 Docker build 已通过  |
| M3-2 | 平台管理页面占位/入口体验 | Done | `@work/platform-web` 已挂载组织架构、员工管理、角色权限占位页面；`pnpm verify` 和 Docker build 已通过 |
| M3-3 | 浏览器级 smoke 验证       | Done | 已通过真实浏览器验证登录、平台菜单导航、在位看板挂载、未知路径和未登录保护路由                        |

### 5.2 正在做

| 切片 | 能力 | 状态      | 下一步 |
| ---- | ---- | --------- | ------ |
| 无   | Done | M3 已退出 |

### 5.3 未开始

| 切片 | 能力 | 状态          | 启动条件 |
| ---- | ---- | ------------- | -------- |
| 无   | Done | M3 无剩余切片 |

## 6. 当前下一步

> **2026-05 已重规划。** M5 起的里程碑改为“权限与角色管理 → 动态表单+文件 → 通知+调度 →
> 人员/档案 → 在位 v2 → 日报 → 审批”，详见 `docs/adr/0005-product-replan-roadmap.md` 与
> `docs/product-requirements.md`。老“M5 审批 MVP”定位已作废。

当前建议执行：

```text
UI 收口切片（M8 前，地基三屏像素级还原 + 还原度门禁）—— 已交付（2026-06-19）
  └ 任务包 docs/tasks/ui-foundation-fidelity.md；验收记录见 verification-log「UI Foundation Fidelity Slice」
  └ 还原度门禁已纳入 docs/development-workflow.md §7，后续所有 UI 切片复用
M8: 人员 / 组织 / 档案 —— 已退出（2026-06-28）
  └ M8-1 ~ M8-6 全部 Done；交付证据见 verification-log「M8-6 People / Org / Profile Delivery Verification」
  └ 照片下载、file/image/employee 重字段编辑、固定字段管理写 UI 显式结转后续切片
M9: 在位状态 v2（RFC docs/rfc/m9-presence-v2.md，2026-07-01 Accepted）—— 已退出（2026-12-19）
  └ 切片 M9-1 状态字典后端 → M9-2 登记 v2 + forms 泛化 → M9-3a 看板实时化后端 → M9-3b web v2 → M9-4 导出 → M9-5 交付验证
  └ M9-1 已完成：PR #31 合并（`85ea16d`），security-reviewer 独立二审通过（八条关注点全过、无越界）
  └ M9-2 已完成：激活 forms presence 槽位、补 subject 范围门与按 id 读、presence 经出站端口和
    gateway 宿主适配器创建 append 表单记录并一次落 `form_record_id`
  └ M9-3a 已合并：PR #33（`e515966`，2026-07-15），getBoard 名册反转 + 扩 listEmployeesByScope
  └ M9-3b 已合并：PR #39（`b45d319`，2026-10-05），M9-3a 声明的 web 回归窗口已关闭
  └ M9-4（Excel 导出）Done：PR #54 已合并（`a1ff497`，2026-12-19；任务包 PR #51，`260ad1f`）；
    2026-12-19 依赖复审后已精确锁版 write-excel-file@4.1.20（完整闭包 39 包，含 archiver-node@9.0.1 →
    readdir-glob@4.0.0；新增闭包 audit 0 告警、许可 MIT/Apache-2.0/BSD-3-Clause/BlueOak-1.0.0，Node 22 基准通过）；
    记录门按 M9 RFC §9-C / `forms:record:view`（§13 已加 2026-12-19 勘误）；security-reviewer LGTM
  └ M9-5（交付验证）Done：2026-12-19 完成（verify / verify:full 等价分段门禁 + 假绿核查 + S1–S9 真实浏览器 smoke + RFC 对账 + 文档总同步）；详见 verification-log `M9-5 Presence v2 Delivery Verification`

下一棒（2026-10-05 产品负责人拍板）：
  └ M9 已关闭（M9-5 交付验证通过），下一步进入 M10 日报。该顺序本就是 ADR-0005 既定序列，且 ADR-0006「决策」1 明写
    "现有 M9（进行中）→ M10 日报 → M11 审批不动"，故本次拍板不产生新的 ADR/RFC 变更
  └ 选它的理由：forms / notification / scheduler / 数据范围四条基建至今唯一真实消费者是 presence；
    日报的逐级汇总会把它们同时拉进真实负载，是给"平台抽象是否成立"补第二个数据点成本最低的切片
  └ M12 可靠事件与多进程基建（vNext 起点）本次明确不提前启动：ADR-0006 已声明 vNext 与 M10/M11
    并行、互不阻塞，提前启动等于为当前不存在的规模问题做重投入
  └ 2026-12-19：M10-0 RFC 已 Accepted（PR #52，`96c9406`，`docs/rfc/m10-daily-report.md`）；
    P-1 ～ P-15 全部按推荐口径拍板；M9-5 已关闭 M9
  └ 2026-12-19：M10-1 任务包评审通过并合并（PR #59 → `9664456`，`docs/tasks/m10-1-report-foundation.md`）；
    下一步按任务包实施 M10-1（report 后端骨架与数据地基，安全敏感：合并前 security-reviewer）

2026-10-05 已结算：本地 main 对齐 origin/main（`e515966`）；M9-3b → PR #39（已合并 `b45d319`）；
  仓库整理 → PR #40（已合并 `0ac99d3`）；证据见 verification-log「M9 Close-out and Repository Alignment」
```

M6-0 RFC 已 Accepted，M6-1 已交付 `modules/forms` / `modules/files` 的 contract + api 骨架、
schema 迁移、repository 双实现、manifest / seed、gateway 装配和根脚本。M6-2 已交付本地磁盘
Files provider、上传 API、staged 生命周期、TTL 清理、配额 / 限流 / 磁盘阈值治理、Docker volume
与部署备份文档。M6-3 已交付 Forms definition API、record service / port、快照记录、文件字段与
人员字段。M6-4 后端交付验证已完成。M6-W 已交付前端地基（token + `@work/ui` 组件库）、
应用外壳、登录页重构和工作台首页。M6 整段退出。**M7-0 RFC 已 Accepted**
（`docs/rfc/m7-notification-scheduler.md`，两轮独立评审通过）：通知做成 `modules/notification` 共享模块、
事件驱动 + 接收人可配、SSE 单实例推送、`@nestjs/schedule` 调度、删除 `apps/notification-api`；
本期只接通 `presence.status.changed`→部门负责人一条 live 链路，①②④触发点留预留接线。
M7-1 模块骨架已完成；M7-2 已接通 presence.status.changed → 部门负责人通知 live 链路；
M7-3 已交付 `@nestjs/schedule` 调度基建、`notification.schedule_config`、心跳占位 job 与
①② 日报提醒预留接线点。M7-4 已拆分为后端 SSE 管道（M7-4a）与前端消费（M7-4b）：
M7-4a 已交付 `GET /api/notification/stream`、进程内连接注册表和 `create()` 最小信号推送；
M7-4b 已交付 `@work/http-client.stream()`、shell 铃铛 / 工作台通知卡片、断线回退轮询和
`modules/notification/web` 触发点配置页。M7-5 通知 + 调度交付验证门禁已完成，M7 整段退出。
M8-1 至 M8-6 已全部完成，M8 整段退出。**M9-0 RFC 已 Accepted**（`docs/rfc/m9-presence-v2.md`，
2026-07-01，两轮独立评审通过 + 三项拍板已定）：状态字典 `presence.status_types`（archive-only、
在岗=缺省态）、自助登记 v2 激活 forms `presence.status.<key>` 槽位并泛化记录 API（append、
data_type `presence`）、看板名册反转收口 §7.5（扩 `PlatformEmployeeLookupPort.listEmployeesByScope`）、
事件加 `statusLabel`（M7 订阅器同改）、后端 Excel 导出。**M9-1 状态字典后端已合并**（PR #31，
`85ea16d`，security-reviewer 独立二审通过）。**M9-2 自助登记 v2 + forms 泛化已交付**：
presence 状态槽位已激活，记录 create/by-id 具备 slot dataType 范围门，登记经宿主适配器关联 append
forms 记录。**M9-3a 看板实时化后端已合并**（PR #33，`e515966`；security-reviewer LGTM 八门全守 +
正确性审查 0 Major，修复轮已核验）；**M9-3b web v2 已合并**（PR #39，`b45d319`，2026-10-05；
`docs/tasks/m9-3b-web-v2.md`，独立评审 1M/10m/7n 全落修）。M9-3a 的响应形态回归窗口已随
M9-3b 合并关闭。

**vNext 路线图已定（2026-07-06）**：`docs/adr/0006-vnext-roadmap.md` 把 vNext 重定义为
M12–M19 双轨序列（可靠事件基建 → IM 基座/体验 → Agent 基座 → 任务/日历/会议室 → bitable
数据引擎/UI → 自动化+Agent v2），设计规格见
`docs/superpowers/specs/2026-07-05-vnext-roadmap-design.md`（两轮独立评审已落修）。vNext
文档与 spike 工作和 M10/M11 并行，互不阻塞；首个 spike 任务包见
`docs/tasks/vnext-spike-openim-deployment.md`。**M12-0 RFC 已 Accepted**（2026-07-07，
`docs/rfc/m12-reliable-events-multiprocess.md`，两轮独立评审 + delta 校验 + 三项拍板：
① realtime-gateway 退役、② Redis AOF everysec + 残余路径显式接受 + 分层兜底、③ 日志聚合
本期轻档 Loki 推 M13 前）：事务性 outbox（SQL 模板表工厂 + `publishInTx`）+ 按模块中继 +
Redis Streams + 消费三件套 + SSE fan-out + `@work/scheduling` 抽壳 + 可观测性基线 + CI
矩阵扩展，切片 M12-1~M12-5；配套 ADR-0007（事件传输选型）随 M12-1 入库。M12 实施与 M9
收尾的排序约束：M12-1 排在 M9-2 合并后开工（RFC §18）。

上一切片任务包：`docs/tasks/m5-4-delivery-verification.md`。

M4-4 完成结果：

- 加 `pnpm verify:full` 双 script（`verify` 保持快路径不变；`verify:full` 串 `test:db` + `test:e2e:postgres`，要求本地 docker postgres 起着）。
- 修 `modules/presence/api/src/presence.e2e-spec.ts` 的 env gate（`RUN_POSTGRES_INTEGRATION` → `RUN_POSTGRES_E2E`），关闭 CI test:e2e:postgres job 把 presence e2e silently skip 的潜在 bug。
- 新建 `docs/runbooks/` 目录与首个 runbook `docs/runbooks/presence-mvp-smoke.md`，覆盖 docker postgres 起停、`pnpm db:setup`、`pnpm verify:full`、`pnpm docker:build`、28P01 故障树、6 步浏览器 smoke 全流程。
- 同步 `docs/doc-index.md` §1 / §3 / §7 收纳 `docs/runbooks/*.md`。
- M4 整段 Done；presence 模块进入维护态（后续优化进 M5+ 切片的 follow-up 或独立小切片）。
- verification-log 锚点：`M4-4 Presence MVP Delivery Verification`。

M5 已退出：M5-1 至 M5-4 全部完成。M6-0 RFC 已 Accepted，M6-1 共享后端基建骨架、M6-2
本地磁盘 Files provider + 上传 API、M6-3 Forms API + 快照记录 + 文件 / 人员字段、M6-4 后端
交付验证、M6-W 前端地基 + 工作台首页均已完成。M7-0 RFC 已 Accepted，M7-1 通知模块骨架、
M7-2 事件订阅 + RecipientResolver + platform 读端口已完成；M7-3 调度基建已完成，M7-4a SSE 后端已完成，
M7-4b 前端接入已完成，M7-5 交付验证已完成；M8-1 部门管理、M8-2a 档案读写后端、
M8-2b 首登向导、M8-3 profile.updated、M8-4 近况、M8-5 人页聚合与 M8-6 交付验证均已完成，
M8 整段退出；下一步进入 M9 在位状态 v2。照片 / 重字段编辑 / 固定字段管理写 UI 与多租户员工
写端点加固按 §7 显式结转。
注：2026-05 重规划后“审批 MVP”定位已作废，审批改为 M11；里程碑详见
`docs/adr/0005-product-replan-roadmap.md`。

### 6.1 M3.5 收口切片

| 切片    | 能力                                      | 状态 | 说明                                                                                                                                                 |
| ------- | ----------------------------------------- | ---- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| M3.5-A  | 让模块 manifest 由各 contract 包统一供给  | Done | 2026-05-21 完成；业务模块平台侧 manifest 已迁回各 contract 包；详见 verification-log `M3.5-A Manifest Single Source`                                 |
| M3.5-B  | ADR-0003 Gateway 边界                     | Done | 2026-05-22 完成；原 ADR-0003 固定 gateway M4–M6 内嵌、老 M7 拆分；ADR-0005 已把拆分推迟至 vNext；详见 verification-log `M3.5-B Gateway Boundary ADR` |
| M3.5-B2 | ADR-0004 跨进程鉴权（Phantom Token）      | Done | 2026-05-23 完成；ADR-0004 确立 Phantom Token、introspection 复用 `/auth/me`；详见 verification-log `M3.5-B2 Phantom Token ADR`                       |
| M3.5-C  | 登录失败审计 + 锁定策略落地               | Done | 2026-05-23 完成；5 次失败锁定 15 分钟、登录失败审计闭合；详见 verification-log `M3.5-C Login Failure Audit and Lockout`                              |
| M3.5-D  | 首次登录改密 + 管理员重置密码端点         | Done | 2026-05-23 完成；两个改密端点 + must_change_password 双表同步；详见 verification-log `M3.5-D Password Change and Reset`                              |
| M3.5-E  | Platform 数据范围 resolver                | Done | 2026-05-24 完成；PlatformScopeService + employees 列表接入 scope；详见 verification-log `M3.5-E Platform Scope Service`                              |
| M3.5-F  | Shell 引入 react-router-dom@6，路由拆组件 | Done | 2026-05-24 完成；BrowserRouter + 动态模块路由 + 拆 RequirePermission/UnknownPathView；详见 verification-log `M3.5-F Shell Router`                    |
| M3.5-G  | 跨 schema 数据访问规则文档化              | Done | 2026-05-25 完成；module-contract.md §7.1 + foundation-blueprint §5 末尾指向；详见 verification-log `M3.5-G Cross-schema Data Access Rules`           |

### 6.2 M5 权限与角色管理切片

| 切片 | 能力                                   | 状态 | 说明                                                                                    |
| ---- | -------------------------------------- | ---- | --------------------------------------------------------------------------------------- |
| M5-0 | RFC                                    | Done | 2026-05-31 完成；`docs/rfc/m5-roles-permissions-admin.md`                               |
| M5-1 | 数据模型 + 按类型数据范围 + Scope 改造 | Done | 2026-05-31 完成；详见 verification-log `M5-1 RBAC Data Model and Scope`                 |
| M5-2 | 角色管理 API（CRUD + 分配 + 审计）     | Done | 2026-05-31 完成；详见 verification-log `M5-2 Role Management API`                       |
| M5-3 | Web 角色管理 UI                        | Done | 2026-06-01 完成；详见 verification-log `M5-3 Role Management Web`                       |
| M5-4 | 交付验证                               | Done | 2026-06-01 完成；详见 verification-log `M5-4 Roles & Permissions Delivery Verification` |

### 6.3 M6 动态表单 mini + 文件存储切片

| 切片 | 能力                                   | 状态 | 说明                                                                                                         |
| ---- | -------------------------------------- | ---- | ------------------------------------------------------------------------------------------------------------ |
| M6-0 | RFC                                    | Done | 2026-06-03 Accepted；详见 verification-log `M6-0 Dynamic Forms Mini And File Storage Proposed RFC`           |
| M6-1 | contract + schema + repository         | Done | 2026-06-03 完成；详见 verification-log `M6-1 Forms And Files Shared Backend Foundation`                      |
| M6-2 | 本地磁盘 Files provider + 上传 API     | Done | 2026-06-05 完成；详见 verification-log `M6-2 Local Disk Files Provider Upload API Lifecycle Abuse Controls`  |
| M6-3 | Forms API + 快照记录 + 文件 / 人员字段 | Done | 2026-06-05 完成；详见 verification-log `M6-3 Forms Definition And Record API`                                |
| M6-4 | 后端交付验证                           | Done | 2026-06-06 完成；详见 verification-log `M6-4 Forms & Files Backend Delivery Verification`                    |
| M6-W | 前端地基 + 应用外壳 + 工作台首页       | Done | 2026-06-06 完成；详见 verification-log `M6-W Frontend Foundation & Workbench Home`；forms 配置/填报 UI 迁 M8 |

### 6.4 M7 通知 + 定时任务调度切片

| 切片  | 能力                                    | 状态 | 说明                                                                                                                 |
| ----- | --------------------------------------- | ---- | -------------------------------------------------------------------------------------------------------------------- |
| M7-0  | RFC                                     | Done | 2026-06-07 Accepted；`docs/rfc/m7-notification-scheduler.md`                                                         |
| M7-1  | 通知模块骨架 + 站内通知最小闭环         | Done | 2026-06-07 完成；详见 verification-log `M7-1 Notification Module Skeleton`                                           |
| M7-2  | 事件订阅 + 接收人解析 + platform 读端口 | Done | 2026-06-14 完成；详见 verification-log `M7-2 Event Subscription + Recipient Resolver + Platform Org Port`            |
| M7-3  | 调度基建                                | Done | 2026-06-15 完成；详见 verification-log `M7-3 Scheduler Infrastructure`，日报具体逻辑仍预留 M10                       |
| M7-4a | SSE 推送后端端点 + 进程内连接注册表     | Done | 2026-06-15 完成；详见 verification-log `M7-4a Notification SSE Backend`；REST 仍为事实源，SSE 只推最小信号           |
| M7-4b | 前端铃铛 / 工作台卡片 + SSE 消费        | Done | 2026-06-16 完成；详见 verification-log `M7-4b Notification Frontend`；断线回退 REST 轮询，触发点配置 UI 已落位       |
| M7-5  | 通知 + 调度交付验证门禁                 | Done | 2026-06-17 完成；详见 verification-log `M7-5 Notification & Scheduler Delivery Verification`；M7 整段退出，下一步 M8 |

### 6.5 M8 人员 / 组织 / 档案切片

| 切片  | 能力                   | 状态 | 说明                                                                                                                                                                                                                                    |
| ----- | ---------------------- | ---- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| M8-0  | RFC                    | Done | 2026-06-18 Accepted；`docs/rfc/m8-people-org-profile.md`；近况记录归属 `platform.status_logs`                                                                                                                                           |
| M8-1  | 部门管理               | Done | 2026-06-19 完成；详见 verification-log `M8-1 Department Management`；无 DDL / 新权限，合并前已过 security-reviewer                                                                                                                      |
| M8-2a | 档案读写后端           | Done | 2026-06-19 完成；详见 verification-log `M8-2a Profile Read-Write Backend`；`:id/me` 读、本人窄 DTO / 管理 DTO 写收口、profile 写授权、`registration_status` 预留列                                                                      |
| M8-2b | 首登向导               | Done | 2026-06-21 完成；详见 verification-log `M8-2b First-Login Wizard`                                                                                                                                                                       |
| M8-3  | `profile.updated` 事件 | Done | 2026-06-21 完成；详见 verification-log `M8-3 profile.updated Event`；payload 仅 id + 字段名，notification 恒发本人通知、不经 RecipientResolver / trigger_config                                                                         |
| M8-4a | 近况后端               | Done | 2026-06-22 完成；详见 verification-log `M8-4a Status Logs Backend`；`platform.status_logs` + 批量新增 + 按 `profile` 范围逐 subject 授权                                                                                                |
| M8-4b | 近况前端               | Done | 2026-06-22 完成；交付记录并入 verification-log `M8-5b People Aggregation Frontend`；员工列表 + 近况脉络抽屉 + 批量记录近况 Modal                                                                                                        |
| M8-5a | 人页聚合数据后端使能   | Done | 2026-06-24 完成；详见 verification-log `M8-5a People Aggregation Data Backend`；forms `profile.employee` 按 subject 读/upsert + presence 按人读                                                                                         |
| M8-5b | 人页 UI 聚合           | Done | 2026-06-28 完成；详见 verification-log `M8-5b People Aggregation Frontend`；「成员详情」抽屉聚合固定 + 自定义(forms) + 在位(presence) + 近况；HR 自定义字段填报(轻字段类型)；照片占位、file/image/employee 编辑、固定字段管理写 UI 延后 |
| M8-6  | 交付验证               | Done | 2026-06-28 完成；详见 verification-log `M8-6 People / Org / Profile Delivery Verification`；完整 verify(:full)、Docker/compose、生产 API smoke、RFC §15/§16 对账                                                                        |

### 6.6 M9 在位状态 v2 切片

| 切片  | 能力                          | 状态        | 说明                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| ----- | ----------------------------- | ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| M9-0  | RFC                           | Done        | 2026-07-01 Accepted；`docs/rfc/m9-presence-v2.md`；两轮独立评审（二审 C1/M1-M3、三审 C-1 名册反转/C-2 forms API 泛化）+ 三项拍板（archive-only / 在岗=缺省态 / 字典管理仅 HR/管理员）                                                                                                                                                                                                                                                                                                                                                                   |
| M9-1  | 状态字典后端                  | Done        | 2026-07-04 完成，PR #31 合并（`85ea16d`）；`presence.status_types`（is_default partial unique index）+ 七端点 archive-only 管理（无硬删）+ 记录 status 放宽（DROP status CHECK、保留 time-range CHECK）+ 三类拒登 + 动态 default 豁免 + `form_record_id` + statusLabel/M7 消费；修复轮对齐记录列宽(varchar 64)与字典 key 上限、预置种子并发 ON CONFLICT 收窄为无仲裁列、setDefault 并发冲突映射 409；security-reviewer 独立二审通过（八条关注点全过、无越界）；`test:db` 5/38、PG e2e 3/15 真跑；详见 verification-log `M9-1 Status Dictionary Backend` |
| M9-2  | 自助登记 v2 + forms 泛化      | Done        | 2026-07-07 完成；激活 `presence.status.<key>` + 注册/seed `forms:presence-definition:*`；forms create/by-id 按 slot dataType 做 subject 范围门；presence 出站端口经 gateway `@Global()` 宿主适配器创建 append 记录并一次落 `form_record_id`；普通员工角色配置三件套 = `presence:status:create` + `forms:record:submit` + `forms:presence-definition:view`；详见 verification-log `M9-2 Self-Registration v2 + Forms Generalization`                                                                                                                     |
| M9-3a | 看板实时化后端（§7.5 收口）   | Done        | 2026-07-15 合并（PR #33，`e515966`）：getBoard 名册 LEFT JOIN 活跃离岗记录（无记录=在岗缺省）+ `PlatformEmployeeLookupPort.listEmployeesByScope` + 实时部门过滤 + `PresenceBoardEntryDto` statusLabel + 条件化 seed；security-baseline §8.2/§16 已扩。发布窗口已由 M9-3b 合并关闭。 |
| M9-3b | web v2（presence + platform） | Done        | 2026-10-05 合并（PR #39，`b45d319`）：看板 v2 消费 `PresenceBoardEntryDto`（label 驱动、在岗缺省行）+ 自助登记 v2（字典驱动 + 动态轻字段表单 + 本人信息块零 HTTP）+ 状态字典管理页（菜单 uuid 106）+ `PresenceSection` 语义迁移（record:null→在岗缺省、hidden 不迁移）+ 解除 web skip spec；唯一后端增点 = `getEmployeeStatus` 附 `statusLabel?`；三页 L2 验收完成；Codex 自动审查 1 条 P1 已修。详见 verification-log `M9 Close-out and Repository Alignment`。 |
| M9-4  | Excel 导出                    | Done        | **PR #54 已合并（`a1ff497`，2026-12-19）**；任务包评审通过（PR #51，2026-12-19）。2026-12-19 依赖复审后精确锁版 `write-excel-file@4.1.20`（39 包闭包，含 `archiver-node@9.0.1` → `readdir-glob@4.0.0`；`fflate@0.8.4` 为测试 devDependency）：presence api 同步生成 xlsx + 可选基础列 + forms 列逐 subject 记录门 + 导出审计 + 64 MiB 聚合载荷预算（另限 10,000 行 / 100 动态列 / 500,000 数据区单元格）；Node 22 四场景基准通过（10k 近预算 62.00 MiB 场景中位 2.07s、RSS 增量 94.3 MiB）。security-reviewer LGTM；B 类截图/结论与验收证据见 verification-log `M9-4 Presence Board Excel Export` |
| M9-5  | 交付验证                      | Done        | 2026-12-19 完成（分支 `chore/m9-5-delivery-verification`）：verify / verify:full 等价分段门禁 + 假绿核查 + 真实 Chrome S1–S9 smoke + RFC §14/§15/§16/§17/§18 对账 + 文档总同步；security 四切片复核无未关闭 Major；M9 整段退出。详见 verification-log `M9-5 Presence v2 Delivery Verification`                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |

## 7. 当前阻塞项

| 阻塞项 | 状态 | 处理                               |
| ------ | ---- | ---------------------------------- |
| 无     | Done | 当前没有阻塞 M3.5-B 的基础设施问题 |

### 7.1 已知安全 Follow-up

| 风险                                                                                                         | 状态    | 处理                                                                                                                                                                                                                      |
| ------------------------------------------------------------------------------------------------------------ | ------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [High follow-up] 员工 `updateStatus(:id/status)` / `resetPassword(:id/password)` 仍需按认证租户校验目标员工  | Pending | M8-6 已复核并显式结转到 **M8-S employee mutation tenant hardening**：单租户部署下暂无现实攻击面；启用多租户前必须修复并过 security-reviewer。                                                                             |
| [Minor follow-up] `platform:employee:create` 建账号未受 `profile` 写范围约束（M8-2a security-reviewer 提出） | Pending | M8-6 已复核并结转到 **M8-S employee mutation tenant hardening**。建账号仍仅靠 create 功能权限；后续决定 create/部门归属是否纳入 `profile` 写范围，跨企业边界继续由认证租户复核。                                          |
| [Minor follow-up] presence `cancelRecord` 仓库层无 `enterpriseId` 复核（M9-0 RFC 三审发现，M4 遗留）         | Pending | `postgres-presence.repository.ts` cancel 用 `WHERE id=$1`，持 `presence:status:manage` 者理论上可按 id 跨企业取消。单租户部署无现实攻击面，同 M8-S 一类；多租户启用前修，或 M9 切片顺手带上（带则过 security-reviewer）。 |

### 7.2 已知 UI 还原度 Follow-up

| 差距                                                                              | 状态    | 处理                                                                                                                                                                                                                                                                                                                                                              |
| --------------------------------------------------------------------------------- | ------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [UI follow-up] 共享 `@work/ui` Modal 未对齐设计稿居中弹窗（M8-2b 复核衍生，5 处） | Pending | `.work-modal`/`.work-scrim` 与原型 `.mscrim`/`.modal`/`.mh`/`.mf` 有 5 处偏差：遮罩 .32 vs .45、容器多一圈边框、标题 18px vs 16px、页脚多分隔线+内距不符、宽度 420 vs 440px。**当前 Modal/ConfirmDialog 在 apps/modules 零消费者（首登向导自绘弹窗），现在对齐零回归**；采纳前修最划算。明细见 `docs/design/ui-fidelity-gap-modal.md`。放 M8 收尾或单独 UI 切片。 |

### 7.3 已知代码质量 Follow-up（M8-4a code-review 衍生）

来源：M8-4a 近况记录后端（PR #23）第二轮 code-review。合并前已修 #1 内存/postgres 排序口径 + #2 索引方向/含 id（见该 PR）。以下为**非阻塞**、留后续清理项：

| 项                                                                                                 | 状态    | 处理                                                                                                                                                                                                                                                                                                                                                        |
| -------------------------------------------------------------------------------------------------- | ------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [Quality follow-up] 失败审计 try/catch 吞错策略不统一（StatusLogService 吞、EmployeeService 不吞） | Pending | M8-4a 给 `StatusLogService.recordFailureAudit` 包了 try/catch 仅 warn（审计写失败不掩盖业务 404），但 `EmployeeService.recordFailureAudit` 仍裸 await（审计失败会把 404 变 500）。"审计是否 best-effort" 属横切策略，应统一到审计层（包装器/拦截器统一决定吞错+降级日志），而非每 service 各自 try/catch。涉安全可观测性，放 M8 收尾或安全 follow-up 切片。 |
| [Quality follow-up] UUID 校验正则散落 ≥3 处且严格度不一                                            | Pending | `status-log.dto.ts`、`postgres-platform.repository.ts` 的 `isUuid`、`files.controller.ts` 各有一份 UUID 正则，口径不一致（有的任意版本、有的限 v1-5）。收敛为统一 `@IsUUID()` / 共享 `isUuid` 常量，避免"过了 DTO 却被 repo 过滤 → 莫名 404"的漂移。                                                                                                        |
| [Quality follow-up] 分页归一化重复实现                                                             | Pending | `clampLimit`/`normalizeOffset`/`parseNumber` 在 `status-log` 与 `modules/notification` 逐字重复。抽共享分页工具（默认 20、夹 [1,100]、offset≥0），两边引用，防改上限时漏改一处。                                                                                                                                                                            |
| [Quality follow-up] status-log 列表查询用 3-CTE 而非本库两查询范式                                 | Pending | `listStatusLogsBySubject` 用 `filtered/total/paged + LEFT JOIN ON true` + 全可空行映射，而既有范式（notification repo）是 `Promise.all` 两查询。CTE 多一层防御性 null-guard；后续给 SELECT 加列若漏改 guard，空页会吐 null 字段 DTO。可简化回两查询范式。                                                                                                   |

### 7.4 已知代码质量 Follow-up（M8-4b code-review 衍生）

来源：M8-4b 近况记录前端（PR #26）workflow code-review（high，8 角度 + 逐候选独立 verify）。合并前已修 4 条真实 UX 缺陷（C1 新建近况后停留旧页看不到、C2 总数缩水后滞留越界空页、C3 切换员工旧 offset 重复请求、C4 成功横幅不随刷新清除）+ 列表加载 `Promise.all` 串行改并行 + Prettier 收口。以下为**非阻塞**、留后续清理项：

| 项                                                           | 状态    | 处理                                                                                                                                                                                                                                                                                                                                                                                 |
| ------------------------------------------------------------ | ------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| [Quality follow-up] status-log 业务写上限前后端各硬编一份    | Pending | ≤100 人 / ≤2000 字两个上限在后端 DTO（`apps/platform-api/src/status-log/status-log.dto.ts` 的 `@ArrayMaxSize(100)` / `@MaxLength(2000)`）与前端 `BatchStatusLogModal.tsx`（`MAX_SUBJECTS` / `MAX_CONTENT_LENGTH`）各定义一份，改一处易漏另一处导致前后端校验不一致。建议从 `@work/platform-contract` 导出 `STATUS_LOG_LIMITS` 单一来源、前后端共用（仿 forms `FORM_FIELD_LIMITS`）。 |
| [Quality follow-up] `readError` helper 在 platform web 重复  | Pending | `readError(error, fallback)` 在 platform web 6 个文件逐字重复（BatchStatusLogModal / EmployeesPage / OrganizationPage / RoleEditor / RolesPage / StatusTimeline）。收敛为 platform web 一处共享 helper，各页引用。                                                                                                                                                                   |
| [Quality follow-up] `EmployeeStatus` 标签 if-ladder 兜底误标 | Pending | `EmployeesPage.statusLabel` 用 if-ladder，非 `active`/`disabled` 一律落 `'离职'`。当前 `EmployeeStatus = active\|disabled\|left` 恰好正确，但日后新增状态会被静默误标为离职。改为靠近契约的穷举映射（exhaustive switch，新增状态时类型报错提醒补全）。                                                                                                                               |
| [Quality follow-up] `EmployeePicker.reachedLimit` 计原始 id  | Pending | `reachedLimit = value.length >= maxSelected` 直接数已选 id 数组。若上游传入含列表外 / 失效 id，会在可见有效项不足上限时提前触顶。防御性改为只计当前 `employees` 列表内的有效已选项。                                                                                                                                                                                                 |

### 7.5 已知领域语义 Follow-up（M8-5a planning 衍生）

| 项                                                                                                       | 状态 | 处理                                                                                                                                                                                                                |
| -------------------------------------------------------------------------------------------------------- | ---- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [Presence follow-up] `getBoard` 看板仍按登记记录的部门快照过滤，员工换部门后可能短暂与实时组织归属不一致 | Done | M9-3a 已收口：`GET /presence/board` 改为按服务端 resolve 的 presence scope 取实时员工名册，再 LEFT JOIN 活跃离岗记录；部门过滤依据为 platform 名册实时部门，记录快照仅保留审计/历史语义。                           |
| [Forms follow-up] `FormsService.getRecord(recordId)` 是内部 port-only 读法，尚未叠加 profile 数据范围门  | Done | M9-2 新增 `getRecordById(actor,currentUser,recordId)` 与 `GET /api/forms/records/by-id/:recordId`，按记录 slot 的 `dataType` 应用 subject 范围门并统一 404-hide；旧 port-only `getRecord` 为兼容保留且不暴露 HTTP。 |

### 7.6 M8/M9 显式结转

| 项                                                                                         | 状态    | 处理                                                                                                                                         |
| ------------------------------------------------------------------------------------------ | ------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| 档案照片下载                                                                               | Pending | 结转 **M8-P profile photo delivery**：补 files 二进制读取代理、跨模块授权与缓存/响应头策略后接入人页真实照片。                               |
| `file` / `image` / `employee` 自定义字段编辑                                               | Pending | 结转 **M8-H heavy profile field editors**：当前人页只读展示并在轻字段保存时透传原值，避免覆盖式 upsert 丢数据。                              |
| 固定字段管理写 UI（建账号 / 编辑 / 状态 / 角色 / 重置密码）                                | Pending | 结转 **M8-7 employee management write UI**；后端 API 已就绪，本期 smoke 按任务包经 API 验证。                                                |
| 服务镜像按应用裁剪                                                                         | Pending | 结转后续基础设施切片；M8-6 已验证当前五个应用镜像可构建和 compose 可启动，但镜像仍含无关源码。                                               |
| [Gateway HA follow-up] Web Shell 生产 API 路由收敛到 gateway 后，登录成为 gateway 单点依赖 | Pending | gateway 滚动发布 / 重启期间 `/api/platform/auth/*` 不可达；待 gateway 降级为纯边缘网关，或引入多副本与进程间事件协调时按 ADR-0003 统一处理。 |
| [Infra follow-up] 生产 compose 仍向宿主发布 `platform-api:3001`                            | Pending | Web Shell 已不再路由该上游；服务自身仍有 guard，不构成认证旁路，但应移除宿主 `ports` 发布，仅保留 compose 内网可达。                         |
| presence 登记重字段类型支持                                                                  | Pending | `file` / `image` / `employee` 字段在 M9-3b 以诚实占位阻止提交；待后续切片补完对应编辑器与安全边界。                                      |
| forms 定义管理 UI                                                                            | Pending | M9-3b 只读取 `presence.status.<key>` 定义并动态渲染，不新增 forms 定义维护页面。                                                            |
| 档案字段级自动注入（待映射契约）                                                             | Pending | 当前动态表单不推断档案字段值；待 forms/presence 定义映射契约明确后实现。                                                                     |
| 本人信息块职务/手机展示                                                                      | Pending | M9-3b 只用 runtime `getCurrentUser()` 的姓名、工号和部门；需扩 `employees/me` 镜像后再展示 title/mobile。                                  |
| [Presence follow-up] 归档 key 的活跃记录展示不对称                                           | Pending | 人页抽屉按 D-1 `includeArchived` 显 label；看板只用 active 字典映射，归档 key 回退裸 key。收敛需改 getBoard，留后续切片。                  |
| [Presence follow-up] `getBoard`/`listActiveRecords` 未按 `status_types.is_default` 排除活跃缺省记录 | Pending | M10-0 RFC P-3 复核发现：与 M9「在岗 = 无活跃非缺省记录」口径不一致；M10 新只读方法必须显式过滤（含历史缺省记录）；修复 getBoard 留 M9 follow-up（安全评审）。 |

### 7.7 早期待确认项（2026-10-07 迁自 `docs/archive/open-questions.md`）

原清单 103 行，多数已解决（ORM=Drizzle、UI 自研 `@work/ui`、身份源=企业内账号、部署=Docker Compose）。
**仍未决**的条目如下——它们不是阻塞项，而是需要在对应里程碑启动前拍板：

| 待确认                                                           | 何时需要决定         | 备注                                                                   |
| ---------------------------------------------------------------- | -------------------- | ---------------------------------------------------------------------- |
| 密码强度与过期策略是否按等保要求配置                             | 对外交付前           | 现已有强 hash（scrypt）+ 失败锁定，策略参数未定                        |
| 是否需要登录双因素认证                                           | 对外交付前           | 内网单租户，当前未做                                                   |
| C/S 客户端是否需要离线草稿 / 离线可读缓存                        | M20+ 桌面端启动前    | 见 `docs/desktop-client.md`                                            |
| 客户端自动更新是否必须支持内网更新源                             | M20+ 桌面端启动前    | 同上                                                                   |
| Ubuntu 之外的 Linux 发行版优先级（统信 UOS / 麒麟 / RHEL）       | M20+ Linux 客户端前  | 同上                                                                   |
| OpenIM 由平台团队还是基础设施团队维护部署                        | M13 启动前           | IM 运维归属，见 ADR-0008                                               |
| IM 数据保留周期 / 敏感词过滤 / 消息归档 / 离职人员消息交接       | M14 前（法务相关项） | 部分已在 ADR-0008 拍板（聊天保留、agent 可读）；敏感词与离职交接仍未决 |

### 7.8 M9-4 导出显式 Follow-up（2026-12-19）

| 项                                                                                                 | 状态    | 处理                                                                                                                                                                                                                       |
| -------------------------------------------------------------------------------------------------- | ------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [Docs follow-up] `docs/security-baseline.md` §5.3 仍写「`presence/board` 看板仍按在位记录的部门快照过滤」 | Done | **M9-5 已校正**：§5.3 改为 M9-3a 起按服务端 resolve 的实时员工名册部门过滤（记录快照仅审计 / 历史），M9-4 导出同源。                                                                                                                |
| [Quality follow-up] `presence.status_records.remark` 登记路径无长度上限                           | Pending | M4 既有；导出 10,000 行 / 64 MiB 上限不能替代登记侧约束，后续单独评估截断/长度上限与迁移兼容。                                                                                                                             |
| [Export follow-up] 逐 forms 字段选择、导出预设/持久化、模板/异步大导出/附件下载                   | Pending | RFC 的后做项，本切片不做（M9-4 仅基础可读表格 + 全部授权动态列 + 同步下载）。                                                                                                                                              |
| [Docs follow-up] `docs/research/README.md:42` 的 M9-4 索引摘要仍写「推荐 `write-excel-file@4.1.1`」 | Done | **M9-5 已校正**：同步为 2026-12-19 补充复审结论——首选库族 `write-excel-file`（4.1.x），精确锁版 `write-excel-file@4.1.20`；旧 4.1.1 结论不沿用。 |
| [UI follow-up] 共享 `@work/ui` Modal 缺 `aria-modal` / `aria-labelledby` / 焦点管理              | Pending | 既有组件问题，M9-4 导出 Modal 继承同一实现；本切片不改共享组件，后续统一在 `@work/ui` 补无障碍属性与焦点回填/圈禁。                                                                                                         |
| [Export follow-up] 同步导出无并发 / 限流闸                                                         | Pending | 单次请求先受 64 MiB 聚合文本预算约束；并发导出（同一进程多请求同时物化 / 渲染）尚无限流或信号量，后续评估按用户/租户的限流与并发闸。                                                                                           |
| [Export follow-up] 预检与 `listActiveRecords` 非同一事务快照（TOCTOU）                             | Pending | `sumActiveRecordTextBytes` 预检与 `listActiveRecords` 是两条同过滤条件的独立查询；极端并发写入下预检可能瞬时低估，但取行后的 `measureBasePayloadBytes` 仍会 413 且不生成 xlsx / 成功审计（当前可接受残余）。后续评估一致性快照读。 |

## 8. M4 在位管理 MVP

状态：Done

目标：

- 第一个业务模块从占位页面进入真实持久化能力。
- 验证业务模块使用 Platform Core 登录态、权限、菜单、审计和数据范围。
- 保持 presence 独立 contract/API/Web/repository/schema 边界。

### 8.1 已完成

| 切片       | 能力                         | 状态                                                                                                                                        | 说明                                                                                                                                                                                                                     |
| ---------- | ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| M4-0       | RFC 与术语设计               | Done                                                                                                                                        | `docs/rfc/m4-presence-mvp.md` 已定义状态模型、API、权限、数据范围、审计、事件、schema 和切片计划；`docs/domain-glossary.md` 已补齐核心术语                                                                               |
| M4-1       | contract、schema、repository | Done                                                                                                                                        | 2026-05-25 完成；`PresenceStatusRecordDto` 补齐字段、`presence` schema + migration runner、`PresenceRepository` + Postgres/Memory 双实现；详见 verification-log `M4-1 Presence Contract Schema Repository`               |
| 2026-05-25 | M4-2                         | presence API 接入 Platform Auth + Permission Guard + PlatformScopeService + PlatformAuditService + EventBus；M4-1 偏离全部清理；§7.1.6 校正 |
| M4-3       | presence Web 页面            | Done                                                                                                                                        | 看板与登记接入真实 API                                                                                                                                                                                                   |
| M4-4       | 交付验证                     | Done                                                                                                                                        | 2026-05-27 完成；verify:full / test:db / test:e2e:postgres / docker build / 浏览器 smoke 6 步全过；runbook 沉淀在 `docs/runbooks/presence-mvp-smoke.md`；详见 verification-log `M4-4 Presence MVP Delivery Verification` |

### 8.2 正在做

| 切片 | 能力 | 状态      | 下一步 |
| ---- | ---- | --------- | ------ |
| 无   | Done | M4 已退出 | —      |

### 8.3 未开始

| 切片 | 能力 | 状态          | 启动条件 |
| ---- | ---- | ------------- | -------- |
| 无   | Done | M4 无剩余切片 | —        |

## 9. 交付前置风险（vNext 内网交付里程碑）

> 重规划后“客户端与内网交付”从老 M8 移至 vNext 交付里程碑；下列风险在该里程碑前收敛（表中 M8-1 为历史编号）。

| 切片 | 风险                                | 状态    | 处理                                                                    |
| ---- | ----------------------------------- | ------- | ----------------------------------------------------------------------- |
| M8-1 | Node 服务镜像包含全量 monorepo 源码 | Pending | M8 前收敛为服务级构建产物或裁剪镜像；如企业提前要求源码隔离，则提前启动 |
