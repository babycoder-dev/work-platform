# 文档索引与审查规则

本文档定义仓库文档的职责、阅读顺序和审查规则。它的目标是避免架构文档、路线图、ADR、RFC 之间互相覆盖或长期漂移。

## 1. 文档优先级

当文档之间出现冲突时，按以下顺序判断：

1. `docs/adr/*.md`：已经接受的不可变架构决策。只能新增 ADR 修正，不直接改旧 ADR 结论。
2. `docs/constitution.md`：长期工程原则和开发宪法。
3. `docs/foundation-blueprint.md`：全局基建路线和阶段门禁。
4. `docs/foundation-progress.md`：基建当前进度、下一步和阻塞项。
5. `docs/product-requirements.md`：业务产品需求的单一事实源（要什么、给谁、边界），各 RFC 据此落地。
6. `docs/rfc/*.md`：某个阶段或重大能力的落地规格。
7. `docs/architecture.md`：当前目标架构说明。
8. `docs/module-contract.md`、`docs/platform-core.md`、`docs/im-foundation.md`、`docs/agent-workflow.md` 等专题文档。
9. `docs/tasks/*.md`：单切片任务包，自包含、可执行、可验收；不定义新规则，权威性低于 RFC 与专题文档。
10. `docs/runbooks/*.md`：可重跑的操作手册（部署、smoke、迁移演练等），自包含、可执行；不定义新规则。
11. `docs/research/*.md`：开源深评 spike 报告，支撑对应里程碑 RFC 的决策输入；不定义新规则，权威性同任务包。
12. `docs/verification-log.md`：验证记录，不定义新规则。
13. `docs/archive/*.md`：归档快照，按**当时事实**写、**不追改**（权威性同历史记录）；不参与
    `scripts/check-doc-refs.mjs` 的引用校验。归档约定见 `docs/archive/README.md`。
14. `docs/community-roadmap.md`、`docs/good-first-issues.md`：**发布后社区化预留**，项目未发布期间
    非权威、可能滞后；当前进度与范围分别以 `foundation-progress.md`、`product-requirements.md` 为准。

`README.md` 和 `AGENTS.md` 是入口文件，不承载详细设计。它们必须链接到权威文档，而不是复制复杂规则。

## 2. 推荐阅读路径

### 2.1 新开发者

```text
README.md
docs/doc-index.md
docs/constitution.md
docs/foundation-blueprint.md
docs/foundation-progress.md
docs/architecture.md
docs/development-workflow.md
```

### 2.2 AI 辅助开发

```text
AGENTS.md
docs/doc-index.md
docs/constitution.md
docs/foundation-blueprint.md
docs/foundation-progress.md
当前任务相关 RFC
当前任务相关专题文档
```

### 2.3 开始 M1 Platform Core 持久化

```text
docs/foundation-blueprint.md
docs/foundation-progress.md
docs/rfc/m1-platform-core-persistence.md
docs/security-baseline.md
docs/platform-core.md
docs/deployment.md
docs/development-workflow.md
```

### 2.4 开始 M2 权限、菜单、审计闭环

```text
docs/foundation-blueprint.md
docs/foundation-progress.md
docs/rfc/m2-permission-menu-audit.md
docs/platform-core.md
docs/security-baseline.md
docs/module-contract.md
```

### 2.5 新增业务模块

```text
docs/foundation-blueprint.md
docs/module-contract.md
docs/platform-core.md
docs/security-baseline.md
docs/domain-glossary.md
模块自己的 contract/RFC
```

### 2.6 开始 M4 在位管理 MVP

```text
docs/foundation-progress.md
docs/rfc/m4-presence-mvp.md
docs/domain-glossary.md
docs/module-contract.md
docs/platform-core.md
modules/presence/contract
```

### 2.7 开始 M5 权限与角色管理

```text
docs/foundation-progress.md
docs/product-requirements.md
docs/adr/0005-product-replan-roadmap.md
docs/rfc/m5-roles-permissions-admin.md
docs/security-baseline.md
apps/platform-api/src/scope, apps/platform-api/src/rbac, packages/platform-contract
```

### 2.8 开始 M6 动态表单 mini + 文件存储

```text
docs/foundation-progress.md
docs/product-requirements.md
docs/adr/0005-product-replan-roadmap.md
docs/rfc/m6-dynamic-forms-file-storage.md
docs/security-baseline.md
docs/module-contract.md
modules/presence/api（共享模块接入模式参考）
```

### 2.9 开始 M8 人员 / 组织 / 档案

```text
docs/foundation-progress.md
docs/product-requirements.md（§4.4、§3、§8）
docs/adr/0005-product-replan-roadmap.md
docs/rfc/m8-people-org-profile.md
docs/security-baseline.md（§5 数据范围、§16 变更门禁——profile scope 首次用于写授权）
apps/platform-api/src/{org,users,scope}, packages/platform-contract
modules/forms/contract（profile.employee 槽位）, modules/notification/api（profile.updated 订阅）
```

### 2.10 开始 M9 在位状态 v2

```text
docs/foundation-progress.md
docs/product-requirements.md（§4.5、§8）
docs/rfc/m9-presence-v2.md
modules/presence/（M4 现状：contract events/status.dto、api status service + db、web）
modules/forms/contract/src/slots.ts（presence.status.<key> 预留槽位）+ modules/forms/api（记录 API 泛化点）
packages/platform-contract（PlatformEmployeeLookupPort 扩面）, modules/notification/api（statusLabel 消费）
```

### 2.11 开始 vNext 里程碑（M12+）

```text
docs/adr/0006-vnext-roadmap.md
docs/superpowers/specs/2026-07-05-vnext-roadmap-design.md
docs/foundation-blueprint.md（vNext 篇章 M12–M19）
docs/product-requirements.md（§5）
docs/research/README.md 与该里程碑对应 spike 报告
该里程碑子 ADR 与 RFC（启动时产出）
```

## 3. 文档职责

| 文档                           | 职责                         | 什么时候更新                          |
| ------------------------------ | ---------------------------- | ------------------------------------- |
| `docs/constitution.md`         | 长期工程宪法                 | 原则变化、硬性规范变化                |
| `docs/foundation-blueprint.md` | 全局基建路线图和阶段门禁     | 里程碑调整、基建范围变化              |
| `docs/foundation-progress.md`  | 基建执行进度、下一步和阻塞项 | 每个基建交付切片完成后                |
| `docs/architecture.md`         | 当前目标架构和系统分层       | 架构拓扑、客户端/服务边界变化         |
| `docs/adr/*.md`                | 不可变架构决策记录           | 重大技术取舍、原则性决策              |
| `docs/rfc/*.md`                | 阶段或能力落地规格           | 每个里程碑开始前、重大功能前          |
| `docs/platform-core.md`        | Platform Core 接口和约定     | 平台核心 API、权限、认证变化          |
| `docs/module-contract.md`      | 业务模块接入规范             | 模块 manifest、contract、事件规范变化 |
| `docs/domain-glossary.md`      | 跨模块领域术语               | 进入新业务模块、核心术语变化          |
| `docs/security-baseline.md`    | 安全基线和强制要求           | 认证、授权、审计、密钥、部署安全变化  |
| `docs/deployment.md`           | 部署说明                     | Docker、环境变量、部署流程变化        |
| `docs/development-workflow.md` | 开发流程                     | Git、测试、代码审查流程变化           |
| `docs/agent-workflow.md`       | Agent 协作与研发基建         | 代理协作机制、门禁、长任务约定变化    |
| `docs/runbooks/*.md`           | 可重跑操作手册               | 每个 runbook 主题首次落地时           |
| `docs/research/*.md`           | 开源深评 spike 报告          | 每个大组件 RFC 前置 spike 完成时      |
| `docs/verification-log.md`     | 验证记录                     | 每个重要交付点后追加                  |
| `docs/desktop-client.md`       | 桌面客户端架构取舍           | 客户端技术栈 / 交付范围变化           |
| `docs/community-roadmap.md`    | 社区化预留（未发布，非权威） | 发布时整体重写                        |
| `docs/good-first-issues.md`    | 社区任务预留（未发布，非权威） | 发布时整体重写                      |
| `docs/archive/*.md`            | 归档快照（不追改）           | 不更新                                |

## 4. ADR 与 RFC 的区别

ADR 记录“为什么做这个决策”，不写完整实施计划。

RFC 记录“这个阶段具体怎么做”，必须可执行、可验收。

示例：

```text
ADR: 采用基建优先的平台推进策略。
RFC: M1 Platform Core 持久化的 schema、迁移、seed、session、测试方案。
```

## 5. 文档审查规则

以下变更必须做文档审查：

- 新增或变更平台基建。
- 新增业务模块。
- 调整认证、权限、数据范围。
- 调整数据库 schema 或迁移策略。
- 调整客户端支持范围。
- 引入或替换关键基础依赖。
- 改变内网部署方式。

审查时必须检查：

- 是否需要新增 ADR。
- 是否需要新增或更新 RFC。
- 是否影响 `foundation-blueprint.md` 的里程碑。
- 是否影响 `constitution.md` 的硬规则。
- 是否影响 `security-baseline.md`。
- 是否需要更新 `verification-log.md`。

## 6. 文档防冲突规则

- 不在多个文档重复维护同一份详细规则。
- 入口文件只放链接和摘要。
- 设计决策写 ADR。
- 阶段实施写 RFC。
- 已实现接口写专题文档。
- 验证结果写 verification log。
- 旧文档过时后必须明确标注替代文档或更新为新规则。

## 7. 当前文档缺口

已补齐：

- 全局基建蓝图：`docs/foundation-blueprint.md`
- 基建进度看板：`docs/foundation-progress.md`
- 基建优先 ADR：`docs/adr/0002-foundation-first-platform-plan.md`
- M1 持久化 RFC：`docs/rfc/m1-platform-core-persistence.md`
- 安全基线：`docs/security-baseline.md`
- 领域术语表：`docs/domain-glossary.md`
- M4 在位管理 MVP RFC：`docs/rfc/m4-presence-mvp.md`
- Presence MVP 交付 smoke runbook：`docs/runbooks/presence-mvp-smoke.md`（M4-4 首次落地，后续里程碑沿用 `docs/runbooks/` 目录）
- 产品需求规格：`docs/product-requirements.md`（2026-05 重规划，单一事实源）
- 产品重规划 ADR：`docs/adr/0005-product-replan-roadmap.md`（修正 ADR-0002 的 M5–M8 执行顺序）
- M5 权限与角色管理 RFC：`docs/rfc/m5-roles-permissions-admin.md`（按类型数据范围模型 B、角色管理、Scope 改造）
- M6 动态表单 mini + 文件存储 RFC：`docs/rfc/m6-dynamic-forms-file-storage.md`（固定槽位、快照值、本地磁盘 provider、私有文件访问边界）
- M7 通知基建 + 定时任务调度 RFC：`docs/rfc/m7-notification-scheduler.md`（modules/notification 共享模块、事件驱动+接收人可配、SSE 单实例推送、@nestjs/schedule、删 notification-api app）
- M8 人员 / 组织 / 档案 RFC：`docs/rfc/m8-people-org-profile.md`（核心留 platform 不新建模块、近况记录 `platform.status_logs`、消费 M6 forms `profile.employee` 槽位前端聚合、`profile.updated` 生产+notification 新增订阅、复用 `platform:org:*`、profile scope 首次用于写授权）
- M9 在位状态 v2 RFC：`docs/rfc/m9-presence-v2.md`（状态字典 `presence.status_types` + archive-only、自助登记 v2 激活 forms `presence.status.<key>` 槽位并**泛化记录 API**（append，data_type `presence`）、看板**名册反转**（在岗=缺省态，`PlatformEmployeeLookupPort.listEmployeesByScope` 扩面）、事件加 `statusLabel`、后端 Excel 导出；两轮独立评审 + 三项拍板已定）
- 设计真源（Claude Design 交接包）：`docs/design/ui-handoff/`（README + `design/` 下 tokens.css + 登录/外壳/工作台/组织成员/消息中心/我的待办/审批中心 设计稿；UI 实现的**只读基准**，要求像素级还原）
- UI 还原度差距清单：`docs/design/ui-fidelity-gap-foundation.md`（地基三屏 设计 vs 实现逐项差距 L-_/S-_/W-\_ + L1/L2 边界 + 设计还原度门禁立意）
- UI 还原度差距清单（组件库 Modal）：`docs/design/ui-fidelity-gap-modal.md`（共享 `@work/ui` Modal vs 设计稿居中弹窗 5 处偏差 M-1..M-5；登记于 foundation-progress §7.2）
- UI 地基还原收口切片任务包：`docs/tasks/ui-foundation-fidelity.md`（M8 前；组件库+登录+外壳+工作台像素级还原 + 还原度门禁 A/B 两层；后续 UI 切片复用该门禁）
- M8-1 部门管理任务包：`docs/tasks/m8-1-department-management.md`（OrgService update/delete/移动/设负责人 + 占用删除 409 + 环路防护 + 双实现对齐(内存软删态) + `OrganizationPage` 部门树 UI；复用 `platform:org:manage`、无 DDL 迁移、不改数据范围模型、合并前过 security-reviewer）
- M8-2a 档案读写后端任务包：`docs/tasks/m8-2a-profile-read-write-backend.md`（`:id`/`me` 读 + 本人窄 DTO / 管理 DTO 经写收口 service + `profile` scope **首次用于写授权** + `registration_status` 预留增列；**§16 触发 → 同变更补 security-baseline §5.3**、复用 `platform:employee:{view,manage}`、不发 `profile.updated`(留 M8-3)、强制 security-reviewer）
- M8-2b 首登向导任务包：`docs/tasks/m8-2b-first-login-wizard.md`（**纯前端**：`mustChangePassword` 前端网关 → **不可关闭 Modal** 两步向导(强制改密 + 强制补全本人档案) → 重 bootstrap 入壳；复用 M8-2a `employees/me(/profile)` + 既有 `auth/change-password`，**不改后端/契约/迁移/权限点**；无专稿→还原基准锚定登录卡+Modal，过设计还原度门禁；非安全敏感面、security-reviewer 非强制）
- M8-3 `profile.updated` 事件任务包：`docs/tasks/m8-3-profile-updated-event.md`（platform-contract **新建事件契约**(payload 仅 id+变更字段名、零字段值) + platform 接 `EventBusModule` 在 M8-2a 写收口**「他人改且有变更才发」** + notification **新增订阅器**消费(接收人=本人直取、**恒发不经 RecipientResolver/trigger_config**)；点亮 M7 ④；**无迁移/无 schema/无新权限点/不改数据范围模型**，**§16 不触发**(不补 baseline)、仍过 security-reviewer；e2e 双向断言实证 EventBus 单例跨进程)
- M8-4a 近况记录后端任务包：`docs/tasks/m8-4a-status-logs-backend.md`（`platform.status_logs` 新表 + `POST /status-logs` 批量新增 + `GET /employees/:id/status-logs` 分页读；新增 `platform:status-log:create` 权限点；读写均按 `profile` 范围校验，写侧逐 subject 全有或全无；近况不发事件、不通知本人；合并前过 security-reviewer）
- M8-4b 近况记录前端任务包：`docs/tasks/m8-4b-status-logs-frontend.md`（platform web 员工列表 + 近况脉络抽屉 + 批量记录近况 Modal；消费 M8-4a status-log API，不改后端/契约/迁移）
- M8-5a 人页聚合数据后端使能任务包：`docs/tasks/m8-5a-people-aggregation-backend.md`（forms `profile.employee` 按 subject 读/upsert、presence 按 employeeId 取当前在位、`PlatformScopePort.matchesScope` 暴露给共享模块；纯后端，M8-5b 负责人页 UI，照片下载延后）
- M8-5b 人页聚合前端任务包：`docs/tasks/m8-5b-people-aggregation-frontend.md`（platform web「成员详情」抽屉前端聚合固定 + 自定义(forms) + 在位(presence) + 近况 + 照片占位 + HR 自定义字段填报(轻字段类型)；跨模块本地镜像类型、各分区优雅降级、upsert 全值回传防丢；纯前端不改后端/契约，PR #29 review 含数据丢失簇 + displaySnapshot 对象渲染修复，已回灌规约）
- M8-6 交付验证任务包：`docs/tasks/m8-6-delivery-verification.md`（全量 verify(:full) + Docker/compose + 人员域八步 smoke + RFC §15/§16 对账；仅允许修验证暴露的回归，M8 整段退出）
- M9-1 状态字典后端任务包：`docs/tasks/m9-1-status-dictionary-backend.md`（`presence.status_types` 建表 + `is_default` partial unique index + archive-only 管理 API 七端点(无硬删) + `presence:status-type:manage` + 记录 `status` 放宽(DROP `status_records_status_check`，服务层三类拒登) + 重叠豁免改键 `is_default` + `form_record_id` 增列 + 事件加 `statusLabel` + 改 M7 订阅器消费；预置种子走运行时幂等 ensure(非迁移 SQL)；独立 sub-agent 二审已过，合并前强制 security-reviewer）
- M9-2 自助登记 v2 + forms 泛化任务包：`docs/tasks/m9-2-self-registration-forms-generalization.md`（已实施；激活 `presence.status.<key>` 槽位 + 注册 `forms:presence-definition:*` 并翻转 seed 守护测试 + forms 记录服务泛化(createRecord subject 授权从无到有、slot 家族 dataType 单源) + `GET /forms/records/by-id/:recordId`(收口 §7.5 getRecord follow-up) + presence 出站端口 `PresenceFormsLinkPort` 经 gateway `@Global()` 宿主适配器建 forms append 记录、`form_record_id` 随 presence 记录一次落库；编排拍板 = 出站端口+宿主适配器(对 RFC §5.2 的实现方式声明)，通用 POST /forms/records HTTP 面预留不做；独立 sub-agent 二审已过(4 Major 全落修)，合并前强制 security-reviewer）
- M9-3a 看板实时化后端任务包：`docs/tasks/m9-3a-board-realtime-backend.md`（收口 §7.5：getBoard **数据来源反转**为名册 LEFT JOIN 活跃离岗记录(无记录=在岗缺省) + 扩 `PlatformEmployeeLookupPort.listEmployeesByScope`(平台只读端口面) + 实时部门过滤(弃记录快照) + 看板响应新 `PresenceBoardEntryDto` 随行下发 statusLabel；**安全敏感**(读端口扩面 + 过滤依据变更，合并前强制 security-reviewer)；⚠️ 改看板响应形态有 M9-3a→M9-3b web 回归窗口(须成对/紧接交付，M9-3a 内 skip 过期 web spec 让假绿可见)；两轮独立审查(初审 2M/4m/2N + 二审 2B/3C/3T)全落修）
- M9-3b 在位 web v2 任务包：`docs/tasks/m9-3b-web-v2.md`（**已合并**：PR #39 → `b45d319`（2026-10-05），M9-3a 的 web 回归窗口已关闭：看板 v2 消费 `PresenceBoardEntryDto`(label 驱动、在岗缺省行) + 自助登记 v2(字典驱动状态 + 动态轻字段表单 + 本人信息块取 currentUser 零 HTTP) + 状态字典管理页(新路由/菜单 uuid 106) + platform web `PresenceSection` 语义迁移(record:null→在岗缺省、hidden 分支不迁移) + 解除两个 skip web spec；唯一后端增点 = `getEmployeeStatus` 响应附 `statusLabel?`；状态展示统一 @work/ui Tag(删 StatusBadge)；还原度门禁三页 L2(无专稿)；独立评审 1M/10m/7n 全落修 + Codex 自动审查 1 条 P1 已修）
- M9-4 Excel 导出任务包：`docs/tasks/m9-4-presence-excel-export.md`（**已合并：PR #54 → `a1ff497`（2026-12-19）**；任务包 PR #51 → `260ad1f`。presence api 后端同步生成 xlsx + 可选基础列 + forms 逐 subject 记录门 + 导出审计 + 64 MiB 聚合载荷预算 + 前端导出入口；xlsx 2026-12-19 依赖复审后精确锁版 `write-excel-file@4.1.20`（39 包闭包，回退备选 exceljs 4.4.0）；记录门口径按 M9 RFC §9-C / `forms:record:view`，§13 已加 2026-12-19 勘误；security-reviewer LGTM）
- M9-5 交付验证任务包：`docs/tasks/m9-5-delivery-verification.md`（**2026-12-19 交付验证完成**：全量门禁 + 假绿核查 + 真实 Chrome S1–S9 浏览器 smoke + RFC §14/§15/§16/§17/§18 对账 + 文档同步；security 四切片复核无未关闭 Major；M9 整段 Done，下一步 M10；详见 verification-log `M9-5 Presence v2 Delivery Verification`）
- M10-0 日报 RFC：`docs/rfc/m10-daily-report.md`（**Accepted 2026-12-19**：PR #52 → `96c9406`；两轮独立评审 + P-1 ～ P-15 按推荐口径拍板；依赖 M6/M7/M9-5，M9 关闭后按 §13 启动 M10-1）
- M10-1 日报后端骨架与数据地基任务包：`docs/tasks/m10-1-report-foundation.md`（**评审通过 2026-12-19，实现待开工**：PR #59 → `9664456`；report contract 补 DTO/events/permissions/manifest + `report.*` 9 表首次迁移 + `schema_migrations` + 双 repo + settings/deadline 模型 + 权限/seed + gateway 装配；安全敏感，合并前须 security-reviewer；无 UI）
- vNext 技术路线图 ADR：`docs/adr/0006-vnext-roadmap.md`（M12–M19 双轨序列、开源接入三姿态、
  子 ADR 立项、constitution §1 前提修正；2026-07-07 增补拍板 = LLM 改线上 API 为主通道；
  设计规格 `docs/superpowers/specs/2026-07-05-vnext-roadmap-design.md`，两轮独立评审已落修）
- M12 可靠事件与多进程基建 RFC：`docs/rfc/m12-reliable-events-multiprocess.md`（事务性
  outbox + 按模块中继 + Redis Streams；两轮独立评审 + delta 校验 + 三项拍板，Accepted；
  配套 ADR-0007 事件传输选型随 M12-1 入库）
- 事件传输选型 ADR：`docs/adr/0007-event-transport-outbox-redis-streams.md`（Accepted 2026-07-10；事务性 outbox + 按模块中继 + Redis Streams 的决策记录：D1 选型与 Kafka 落选、D2 按 schema 分治表工厂、D3 publishInTx 唯一入口 + 宿主注册 fail fast、拍板① realtime-gateway 退役(M12-3 执行)、拍板② Redis AOF everysec+RDB + 残余丢失显式接受分层兜底、三处对 spec/blueprint 的有意修正登记；随 M12-1 切片入库）
- M12-1 outbox 写入侧任务包：`docs/tasks/m12-1-outbox-write-side.md`（`@work/event-bus` 契约扩展 publishInTx/EventDefinition/表工厂 + EventBusModule.forRoot 两档路由(拆双宿主炸弹、platform-api 新增 App 壳) + 四个 contract 事件分级 + platform 表改造/presence·forms·files 建表四迁移 + **七个发布点**同事务接线(repository 姿态(b)、同步工厂回调)+ 两类行为反转(platform 吞错删除、审计次序×四发布方)；投递仍内存直投过渡态(堆积=设计内行为)；安全敏感(platform repo 子树 + 审计次序反转，合并前强制 security-reviewer)；独立评审 1M/9m/5N + ADR 3m 全落修）
- Agent 身份、工具面与运行时编排 ADR：`docs/adr/0009-agent-identity-tools-runtime.md`
  （M15；对 ADR-0004 的显式扩展；双模式身份 + 组合隔离 + SandboxDriver 三档 + 云 LLM 数据
  类别硬边界 + 单源三投影；两轮独立评审 + 两项拍板，Accepted）
- IM 集成边界 ADR：`docs/adr/0008-im-integration-boundary.md`（M13/M14 前置；对 ADR-0001 的
  三处显式修正 + 业务模块直连 OpenIM 铁律的唯一例外（im/web 前端）+ 撤销传播补链路 + 身份
  映射/webhook 无签名的 spike 实证对策；两轮独立评审 + delta 校验 + 两项拍板（聊天 agent 可读、
  AGPL 待法务背书），Accepted）
- 开源深评 spike 规范：`docs/research/README.md`（报告模板七章 + 已规划 spike 清单；
  agent-runtime/teable-anatomy 已产出，LLM spike 已取消）
- vNext 首个 spike 任务包：`docs/tasks/vnext-spike-openim-deployment.md`（OpenIM 部署裁剪
  评估，M13 前置；产出 `docs/research/openim-deployment-evaluation.md`）
- Agent 协作与研发基建约定：`docs/agent-workflow.md`（第一原则「承诺必须落到会红的检查上」；
  门禁清单 + A 类还原度脚本 `scripts/check-ui-fidelity.mjs`（`pnpm fidelity`，已接入 `pnpm verify`
  与 CI）；方言挂载、长任务 goal 纪律、skills 与 workflow 承载物、不搬清单、P0/P1/P2 落地顺序。
  2026-10-05 立项，P0 首项已落地）
- 长任务（goal）状态目录：`docs/goal/`（机制说明 + 文件格式 + 命令；一个目标一个 `docs/goal/<id>.md`，
  机器状态在 `<!-- goal-state -->` 块里；纪律执行者是 `scripts/goal.mjs`，已接入 `pnpm verify` 与 CI 的
  `pnpm goal:validate`。2026-10-07 随 P1.1 落地，同时废弃手工维护的 `docs/archive/ai-handoff.md`）

后续建议补充：

- `docs/testing-strategy.md`：建议在 M2 启动前完成，统一单元、集成、E2E、数据库测试、mock 边界和 CI 门禁。
- `docs/offline-deployment-runbook.md`：建议在 M8 启动前完成；其中 Docker 镜像导出、导入和数据库迁移演练可在 M1-M3 逐步补充。
