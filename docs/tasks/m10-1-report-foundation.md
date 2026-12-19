# Task: M10-1 日报后端骨架与数据地基（report contract 补全 + report.* 9 表迁移 + 双 repo + 设置/当日死线 + 权限/seed；无 UI）

## 状态

- 里程碑：M10 日报（`docs/rfc/m10-daily-report.md`，**Accepted 2026-12-19**，PR #52 → `96c9406`）；本切片 = RFC §13 的 **M10-1**（`:769`）。
- **前置（均已满足，可开工）**：RFC §13 `:769`/`:777` 要求「M10-1 可先于 M9-5 讨论/评审，**实现启动以 M9-5 关闭 M9 为前提**」。
  1. **M9-5 交付验证已合并、M9 已关闭**——PR #58 → `da8b34d`（2026-12-19）；`docs/foundation-progress.md:27` M9 为 `Done`、`:355` M9-5 为 `Done`（M9 切片 `:345-355` 全部 Done）。
  2. M10-0 RFC Accepted（`96c9406`，2026-12-19）。
- **基线**：`main` `da8b34d`（`chore(presence): M9-5 delivery verification and close M9 (#58)`）。本任务包已 rebase 到 `da8b34d` 并重核 §1 的文件/行号与代码一致性
  （`5950e74..da8b34d` 仅改 7 个文档、**未改任何代码**）；**实现分支从含 `da8b34d` 的 `main` 切**。本文行号以 `da8b34d` 工作树为准，若再移位以章节/符号名重定位。
- **安全敏感：是**（新增权限点 + 新 schema/敏感数据表 + 设置写接口 + 审计）。按 RFC §11 `:693` 与 §13 `:778`，**合并前必须过 security-reviewer**，有未关闭 High/Major 不得合并。关注面见 §0.6 / §4.4。
- **交付形态**：`feat/m10-1-report-foundation` 分支 + PR；**无 UI**（页面在 M10-5/6）。本任务包落稿分支 `docs/m10-1-report-foundation` 只改本文，不动代码、不 commit/push。
- **任务包状态**：**评审通过（2026-12-19）——独立评审 P1 ×2、P2 ×4 已修订并经复核可执行，可开工。** lead 已确认 §0.4 的 Q-1 ～ Q-6 全部按推荐口径（D-3 局部合并 PUT、D-5 `HTTP_409` 不新增 code、D-4 校验上界、D-6 settings PUT 事务 + 企业级 advisory lock、D-1 contract 冻结全部 §8 DTO + `UpdateDailyReportSettingsInputDto` + 8 个 RFC error code、D-7 迁移内 IMMUTABLE 校验函数由 CHECK 引用）。**PR #59 上 Codex 的 2 条 P2 已在本版落修（待复核）。**
- **本轮修订（2026-12-19，回应独立评审 P1×2 + P2×4）**：P1-1 补 `platform-api.e2e-spec.ts:349` 的 report-active 翻转（§2.7/§3/§4.2.8/§6）；P1-2 DTO 改 `@ValidateIf(value !== undefined)` + `null` 用例（§2.6/§4.2.4/§4.2.6）；P2-1 `report_date::text` 与 `TZ=Asia/Shanghai` 的 PG 验证（§2.4/§4.1/§4.2.7/§4.3）；P2-2 审计失败统一为「catch + ERROR 日志 + 仍 200、缺口显式接受」（D-9/§0.6/§2.6/§4.2.4/§4.4/§5）；P2-3 补两连接 PG 并发用例（§4.2.7）；P2-4 状态改为待复核、`permissions.spec.ts` 改必做（§2.1/§3）。
- **PR #59 Codex P2 修订（2026-12-19）**：**P2-A（内存事务串行化）**——in-memory repository 的 `withTransaction` 不再 `work(this)` 直通，改用 async mutex / FIFO 队列串行化（事务入口持有的互斥即等价于 PG `lockDailySettings`），并补「无锁会复现、有锁满足不变量」的并发交错单测（D-6/§0.6-8/§2.4/§4.2.5/§4.3/§5）；**P2-B（锁下重算日期）**——`resolveDeadlineForDate`/`ensureCurrentDayDeadline` 的「拿锁 → 读 settings → 算 today → 校验/ensure」全部在**同一事务**内、基于**锁内 settings** 重算 business date，绝不先算 today 再进锁、不调用会另开事务的公开 ensure；补跨日时区（Asia/Shanghai ↔ 跨日时区，双向）并发用例与 §4.2.7/§4.3 断言（D-12/D-14/§2.6/§4.2.4/§4.2.5/§4.2.7）。

## 0. 任务定位 / 决策

### 0.1 做什么、为什么现在做

M10-1 是 M10 的**后端骨架与数据地基**：把 report 从「disabled 的 manifest 骨架」变成可装配的后端模块，落下 9 张 `report.*` 业务表的首次迁移与双 repo，激活日报权限（只激活日报，不激活周报），实现 §5.6 的**设置模型、显式配置门控与当日死线物化**，接通 settings 审计，并更新安全基线。
后续切片**直接依赖**本切片交付的 contract 类型、schema、repository、时区/死线 helper、错误码和权限；UI 与提交/汇总/提醒分别属 M10-2/3/4/5/6。

**本切片恰好对应 RFC §13 `:769` 的 M10-1 整段**：
contract 补 DTO/events/permissions/manifest（含前端 manifest）→ 新建 `modules/report/api` → `report.*` 9 张业务表 + `schema_migrations` → `db:migrate:report` 与 `db:setup` 接入 + 双 repo →
新增 `report:daily:view` / `report:daily-settings:manage`、active manifest 只放日报权限（weekly 不进 seed）、翻 seed 守护测试 →
`GET settings` 用 report 本地 OR guard，PUT 仍 manage → 设置显式配置门控 + 仅当前业务日 ensure/物化 + 设置变更固化当日死线（§5.6） →
`reminder_dispatches` 的 claim/lease 字段、`daily_submit_outbox` 的 audit/event 状态字段（**只落 schema**）→ Nx 唯一例外 → 审计接入 → security-baseline 新敏感数据/端口评估 → **无 UI**。

### 0.2 本切片交付物（逐项对 RFC §13 M10-1）

| # | 交付物 | 落点 |
| --- | --- | --- |
| 1 | RFC §8 的 DTO 冻结进 report contract（含 `UpdateDailyReportSettingsInputDto`）+ `report.daily.submitted` 事件与 payload 类型 + 权限/权限定义 + 前端 manifest + `reportErrorCodes`（§8 的 8 个 code） | `modules/report/contract/src/{daily-report.dto,events,permissions,manifest,errors,index}.ts` |
| 2 | `reportPlatformManifest` 转 `active`，permissions **只留 3 个日报权限**，`menus: []`；`report:weekly:*` 常量保留但不进 active manifest | `modules/report/contract/src/platform-manifest.ts`、`permissions.ts` |
| 3 | 新建 `modules/report/api`（Nest 模块 / DB 模块 / 双 repo / 迁移 runner / settings controller / guard / 服务） | `modules/report/api/**`（§3） |
| 4 | `report.*` **9 张业务表** + `report.schema_migrations`（runner 建），初始迁移 `0000_init_report.sql`，约束/唯一键/FK/CHECK/索引齐全；**不 seed 任何业务行** | `modules/report/api/src/db/{migrate.ts,migrations/0000_init_report.sql}` |
| 5 | 根 `db:migrate:report` 脚本 + `db:setup` 链（`notification` 之后、`seed` 之前）；`test:db` / `test:e2e` 枚举加入 report 文件 | 根 `package.json` |
| 6 | repository 接口 + in-memory / postgres 双实现（settings + deadline 的读写；UoW/事务；企业级 advisory lock）；PG-gated 集成 spec | `modules/report/api/src/db/report.repository.ts` 等 |
| 7 | 业务时区/DST `compatible` resolver、`daily_deadlines` 计算、`isScheduledWorkday(D)` 纯函数（M10-2/3/4 复用） | `modules/report/api/src/daily/daily-time.ts`、`daily-calendar.ts` |
| 8 | 设置 API：`GET/PUT /api/report/daily/settings`，route-local `ReportDailySettingsReadGuard`（view OR manage），PUT manage；未配置 `configured:false` 建议值不落库；首次 PUT 必须带合法 IANA timezone；未配置不物化；时区冻结/当日固化顺序；校验；审计；D-14 日期读规则 helper（`resolveDeadlineForDate`） | `modules/report/api/src/daily/*` |
| 9 | `ReportModule` 接入 gateway；Nx `scope:report` 加 `scope:platform` 唯一例外；`@work/report-api` path / gateway 依赖 / lockfile | `apps/gateway-api/**`、`eslint.config.mjs`、`tsconfig.base.json`、`pnpm-lock.yaml` |
| 10 | seed 守护测试翻转（report active、weekly 不 seed、admin 自动获 3 个日报权限）+ **P1-1** `platform-api.e2e-spec.ts` 的 module-manifests 断言翻转 | `apps/platform-api/src/seeds/seed-data.spec.ts`、`apps/platform-api/src/platform-api.e2e-spec.ts` |
| 11 | `docs/security-baseline.md` 同变更更新（§5.3 / §16）；assorted 文档同步（§7） | docs |
| 12 | security-reviewer 通过记录、`verification-log` 条目（§4/§7） | docs / PR |

### 0.3 对 RFC 的实现决策（本切片决策，评审按此口径）

> 以下 D-1 ～ D-14 为 M10-1 的实现口径；其中源自 §0.4 的 Q-1 ～ Q-6 已由 lead 于 2026-12-19 **按推荐口径确认**（见 §0.4）。其余按 RFC 已拍板口径执行，不另行讨论。

- **D-1（contract 冻结点）**（2026-12-19 lead 已确认）：M10-1 一次性把 RFC §8 `:528-621` 的 DTO 全部落进 `modules/report/contract/src/daily-report.dto.ts`（`DailyReportFieldValueDto` / `DailyReportDto` / `MyDailyReportDto` / `DailySummaryItemDto` / `DailySummaryDto` / `DailyReportSettingsDto` / `SubmitDailyReportInputDto`），**另加** `UpdateDailyReportSettingsInputDto`（PUT 入参，RFC 未列）。M10-1 运行时只消费设置 DTO；其余 DTO 只是类型出口，供 M10-2/3/5 直接依赖，避免后续改 contract。另加 `reportErrorCodes`（只含 RFC §8 `:523` 列出的 8 个 code）。`report.daily.submitted` 事件名与 payload 类型在本切片冻结（发布在 M10-2 的 outbox dispatch）。
- **D-2（manifest / 权限 / 前端 manifest）**：`reportPlatformManifest.status: 'active'`；`permissions` **只列** `report:daily:create`、`report:daily:view`、`report:daily-settings:manage`；`menus: []`（菜单与路由由 M10-5 的 web 切片按 §7.1 `:492` 加入）。`report:weekly:create` / `report:weekly:view` 常量保留在 `permissions.ts` 但**不在 active manifest**，因此不进 seed；`report.weekly.submitted` 常量保留、不发布。**新增** `modules/report/contract/src/manifest.ts`（`reportManifest: WorkModuleManifest`；`permissions` 只含 3 个日报定义，`menus: []`、`routes: []`），**不**接入 `apps/workbench-shell`（M10-5 的 web 切片才注册 `reportWebModule`）。`reportPermissionDefinitions` 只定义日报三项（不含 weekly）。
- **D-3（settings PUT 语义 = 局部合并）**（2026-12-19 lead 已确认）：`PUT /api/report/daily/settings` 的 body 为任意字段子集（全部可选）。**首次 PUT 必须带合法 `timezone`**，其余缺省按 DTO 默认值落库（`workdays [1,2,3,4,5]`、`excludedDates []`、`extraWorkdays []`、`deadlineTime '18:00'`、`dueReminderEnabled true`、`dueReminderLeadMinutes 30`、`completedReminderEnabled true`、`completedExtraRoleCodes []`）；**之后的 PUT 只改传入字段，缺省保持原值**；没有可识别字段的空 body → 400 `REPORT_DAILY_SETTINGS_INVALID`；按 merge 后与现值无差别的 PUT 为 no-op（不写库、不写审计，直接返回当前 `configured:true` DTO）。`GET /settings` **永不**写库、不物化 `daily_deadlines`（它是配置读，不是日期读；§5.6 `:260` 列举的物化触发是「tick / 今天的读 / 提交」）。
- **D-4（时区/工作日的校验口径）**（2026-12-19 lead 已确认）：`timezone` 用 `Intl.DateTimeFormat(...,{timeZone})` 校验并取 `resolvedOptions().timeZone` 作为**规范化存储值**；拒绝偏移写法（如 `+08:00`）与非 IANA 串；长度 ≤64。`normalizeIanaTimezone` 把 `Asia/Shanghai`/`UTC`/`Etc/GMT+8` 等视为合法，把 `asia/shanghai` 规范化为 `Asia/Shanghai`。`workdays` 允许空数组 `[]`（等价于没有默认工作日，只有 `extraWorkdays` 应报）；`excludedDates`/`extraWorkdays` 各为合法 `YYYY-MM-DD`、各自去重、互不相交；`completedExtraRoleCodes` 每项 1..64 字符、无首尾空白、不重复，最多 20 项；两个日期数组各最多 366 项。上述语义校验失败一律 400 `REPORT_DAILY_SETTINGS_INVALID`；DTO 层的类型/未知字段错误仍是 `dtoValidationPipe` 的 `HTTP_400`（不吞掉 DTO 校验）。
- **D-5（时区被锁后的 409 code）**（2026-12-19 lead 已确认）：已存在任一 `daily_deadlines` 行后 PUT 改 `timezone` → **`ConflictException`** → 统一错误信封 `HTTP_409`（RFC §8 `:523` 的「其余沿用 Nest 异常 → filter 的 `HTTP_xxx`」）。**不新增 `REPORT_*` code**；固定可读 message（测试同时断言 409 + `code:'HTTP_409'` + 文案）。备选「另加 `REPORT_DAILY_TIMEZONE_LOCKED`」**未采纳**（如未来要改为可区分 code，需同步 module-contract、测试与安全评审）。
- **D-6（UoW / 锁的边界）**（2026-12-19 lead 已确认）：M10-1 引入**最小事务/UoW**：postgres repository 提供 `withTransaction(work)`（`pg.Pool.connect` → `BEGIN`/`COMMIT`/`ROLLBACK`）；settings 的 PUT（读设置 → 时区/日行检查 → 必要时按旧设置 ensure 今日 → 写设置）在**一个事务**内完成，事务开头用
  `SELECT pg_advisory_xact_lock(hashtextextended('report:daily-schedule:' || $1, 0))` 串行化「本企业的 settings/date 行写」；**in-memory 实现用 async mutex / FIFO 队列串行化 `withTransaction`，与 PG advisory lock 等价**（`lockDailySettings` 在内存模式由事务入口的 mutex 持有、no-op；**不能只做 `work(this)` 直通**——async 回调会在 `await` 处交错，§4.2.5 的 barrier 用例会复现坏状态）。**RFC §5.2 `:132` 规定的提交并发锁 `pg_advisory_xact_lock(hashtextextended('<enterpriseId>:<report_date>:<subjectId>', 0))` 属于 M10-2，不在 M10-1 实现**（本切片不写 header/version/outbox/孤儿）。两者 key 前缀不同、互不阻塞。
- **D-7（schema 的 CHECK 实现）**（2026-12-19 lead 已确认）：标量/枚举 CHECK 直接写进 DDL；`workdays` 唯一整数 1..7、`excluded_dates`/`extra_workdays` 合法日期/去重/互不相交这些**数组级**不变量，Postgres CHECK 不能带子查询，改用迁移里定义的 `report.daily_settings_arrays_valid(workdays, excluded_dates, extra_workdays)`（`LANGUAGE sql IMMUTABLE`，用 `jsonb_array_elements` + `pg_input_is_valid`）+ `CHECK` 引用；其余数组（`completed_extra_role_codes`）DB 只查 `jsonb_typeof='array'`，元素级校验在 service。**新增这 1 个 report schema 内纯函数**是实施细节（RFC 只说 `-- CHECK`），不改任何既有 schema。
- **D-8（repository 的 M10-1 范围）**：双 repo 在 M10-1 只实现**本切片有消费者的** settings + deadlines 读写（含事务/provider 选择）与最小 UoW；其余 7 张表本切片**只落 schema 与约束**，不预写无消费者的 repository 方法（M10-2 加 reports/versions/orphans/outbox；M10-3 加 rosters/expected_members/汇总查询；M10-4 加 reminder_dispatches）。两个实现语义严格对齐（返回拷贝、租户过滤、ISO 时间、幂等 ensure）。
- **D-9（审计 metadata）**：`report.daily.settings.update`（RFC §10 `:664`）的 metadata 固定为
  `{ changedFields: string[], before: Record<string, unknown> | null, after: Record<string, unknown> }`；字段名用 DTO 的 camelCase 名；`before`/`after` 只含实际变更的键（首次 PUT `before: null`、`after` 为全部已存设置）；不含任何字段值以外的敏感数据（settings 本身是非敏感配置）。`resourceType: 'report.daily_settings'`、`resourceId: currentUser.enterpriseId`、`result: 'success'`、actor/traceId/ip/userAgent 按既有口径。**审计失败语义（全文统一；P2-2）**：审计在事务提交后按 **best-effort** 写——`try { await auditService.record(...) } catch (error) { logger.error(...) }`；失败时记结构化 ERROR 日志（action/resourceId/enterpriseId/changedFields/错误摘要，**不写** settings 值或其它敏感信息），**仍返回 200 + 已保存设置**（不回滚、不做外补偿；M10-1 不为 settings 建 outbox / 不自动重试）；**审计缺口显式接受**（真实变更仍可由 `daily_settings.updated_at`/`updated_by` 与日志对账），不得静默吞掉，也不得把已提交的 PUT 报成 500。理由：RFC 的 outbox 补偿只覆盖 submit（§5.2 `:156-166`），settings 审计跨 platform schema 无法与 report 事务原子；若 security-reviewer 不接受该缺口，须停下回报 lead 再定方案（如另立切片）。
- **D-10（driver 选择）**：`REPORT_REPOSITORY_DRIVER === 'memory' || PLATFORM_REPOSITORY_DRIVER === 'memory'` → in-memory，否则 postgres（与 `notification.module.ts` 的「模块变量或 PLATFORM 变量」口径一致）；e2e 的 env 保存/恢复须包含 `REPORT_REPOSITORY_DRIVER`。`readReportDatabaseConfig()` 读 `DATABASE_URL` / `DATABASE_SSL`（沿 `presence` 的 `db.config.ts`）。
- **D-11（时间/日历 helper 公开面）**：纯函数落在 `modules/report/api/src/daily/daily-time.ts` 与 `daily-calendar.ts`，从 `@work/report-api` 的入口导出供 M10-2/3/4 复用（`resolveLocalWallClock`、`localDateOf`、`isValidCalendarDate`、`dayStartInstant`、`dayEndInstant`、`computeDailyDeadlineTimes`、`isScheduledWorkday`、`isoWeekdayOfDate`、`normalizeIanaTimezone`、`isValidIanaTimezone`）；**必须用 `Intl`/ICU**（`compatible` 语义，见 §2.5），不许用 `new Date(y,m,d,...)` / 固定偏移 / 手算 DST。
- **D-12（ensure 方法契约；本轮修订）**：`DailyReportSettingsService.ensureCurrentDayDeadline(enterpriseId: string): Promise<DailyDeadlineRecord | undefined>` 是 M10-2/3/4 的唯一「当前业务日物化」入口：未配置 → 返回 `undefined` 且**不写任何行**；已配置 → 以 `REPORT_CLOCK` 的 now 在该企业业务时区取本地日，若已有当日行返回它，否则按当时 settings 计算并 `INSERT ... ON CONFLICT DO NOTHING`（幂等/不可变）；只可能写**当前业务日**这一行，绝不写过去/未来日。**`today` 必须在 `withTransaction` + `lockDailySettings` 之后、基于锁内读到的 `settings.timezone` 计算一次**（不得在锁外先算 today 再进锁）；返回的 `deadline.reportDate` 等于该锁内 today。`GET /settings` 不调用它；M10-1 里唯一会通过 HTTP 触发它的是「PUT 改 deadline/lead 且 timezone 不变」的旧设置固化路径（§2.6）。
- **D-13（合同/实现不越界）**：`report` api **不 import** `@work/forms-*` / `@work/presence-*` / `@work/notification-*` 的 contract/api，也不 import `apps/platform-api/src` 内部路径；只 import `@work/platform-api` 的 `PlatformModule`（注入 `@work/platform-contract` 的端口）。M10-1 只用到 `PLATFORM_AUDIT_SERVICE`；不新增 platform-contract 方法（`listActiveEnterpriseIds` 属 M10-4，安全基线 §16 的端口扩面评估也在 M10-4 补）。
- **D-14（带 date 读的统一历史规则 helper；本轮修订）**：RFC §13 M10-1 把「仅当前业务日 ensure/物化、过去无 deadline 行 → 历史不可用」列进本切片；M10-1 **没有**日期读端点，因此落一个无 HTTP 的共享 helper `DailyReportSettingsService.resolveDeadlineForDate(enterpriseId, reportDate?)`（M10-2 的 `/me`、`/reports` 与 M10-3 的 `/summary` 必须复用它，别再各自写历史规则）。**整个流程必须在一个 `withTransaction` + `lockDailySettings(enterpriseId)` 内完成**（PG advisory lock / 内存 async mutex 皆然）：
  1. **先拿锁**，再在锁内 `findDailySettings`：无行 → **409 `REPORT_DAILY_SETTINGS_NOT_CONFIGURED`**；
  2. 用**锁内刚读到的** `settings.timezone` 与 `clock.now()` 计算 `today = localDateOf(...)` 一次（**不得在锁外先读 settings 算 today 再进锁**；`ensureCurrentDayDeadline` 同样如此）；
  3. `reportDate` 缺省 = 上述锁内 today；显式值可在锁外先做 `YYYY-MM-DD`/真实日历日格式校验，但依赖 settings 的「今天/过去/未来」判断必须用**锁内 today** 复验；
  4. `date > today` → **400 `REPORT_DAILY_INVALID_DATE`**；`date == today` → 在**同一事务**内用锁内 `settings` 计算并 `insertDailyDeadlineIfAbsent`（**不调用会另开事务/重读 settings 的公开 `ensureCurrentDayDeadline`**），返回该行；`date < today` → `findDailyDeadline(enterpriseId, date)`：有 → 返回；无 → **409 `REPORT_DAILY_HISTORY_UNAVAILABLE`**，`details: { reportDate, reason: 'DAILY_DEADLINE_NOT_MATERIALIZED' }`；**绝不**用当前设置回推、绝不补写过去行；
  5. **一致性保证**：返回的 `deadline.reportDate` 恒等于显式请求的 date，或缺省时恒等于**同一锁内** computed today；并发 PUT 改 timezone 导致跨日时，只允许「拿到锁的一方先执行」的两种合法结局（§4.2.5/§4.2.7 并发用例），绝不允许「锁前旧 today 校验 + 锁内新 settings 建出另一天行」的拼接结果。若锁内复验发现原 date 已变未来 → 400 `REPORT_DAILY_INVALID_DATE`；已变过去 → 按只读历史规则（无行 409 `REPORT_DAILY_HISTORY_UNAVAILABLE`，**不补写**）；不重试换日期。
  该 helper 在 M10-1 即落测试（§4.2.4）；M10-2/3 的端点只在它之上加 scope/forms 门与快照逻辑。

### 0.4 RFC 未细化点的确认结果（2026-12-19 lead **全部按推荐口径批准**）

> **已确认（2026-12-19）**：Q-1 ～ Q-6 全部按推荐口径批准，以下「决定」为最终口径；「备选」仅作历史存档，不再讨论。

| # | 已确认问题 | 决定（已确认，2026-12-19） | 备选（未采纳，仅存档） |
| --- | --- | --- | --- |
| Q-1 | PUT 是「全量覆盖」还是「局部合并」？RFC 只隐含「或请求未改」 | D-3：首次必须带 timezone；之后局部合并（缺省不变）；空 body 400；无 diff 的 PUT 为 no-op | 改成「每次必须全量传齐」；需改 DTO/测试 |
| Q-2 | 有日行后改 timezone 的 409 用什么 code？RFC §8 的 8 个 code 未列 | D-5：`ConflictException` → `HTTP_409`，不新增 code（按 RFC §8「其余沿用 Nest 异常」） | 加 `REPORT_DAILY_TIMEZONE_LOCKED`（需 module-contract/测试/安全评审同步） |
| Q-3 | 设置的服务端校验上界（RFC 只说「格式/去重/长度校验」） | D-4：`workdays` 允许 `[]`；日期数组各 ≤366；角色 code ≤20 项、每项 1..64、无空白、不重复 | 只保留不重叠/去重/1..7，不设数组上限 |
| Q-4 | settings 更新要不要事务/锁？RFC 只规定 M10-2 提交锁 | D-6：`withTransaction` + 企业级 `pg_advisory_xact_lock('report:daily-schedule:'||enterpriseId)` 包裹 PUT 的读-判-写（in-memory 用 async mutex 等价串行）；提交锁留 M10-2 | 不锁（接受「时区冻结检查」与并发 tick 的竞态，记录为已知边界） |
| Q-5 | M10-1 是否把 §8 的 DTO 全部先落 contract / 是否加 PUT 入参 DTO / 是否加 error code 常量 | D-1：全部落；加 `UpdateDailyReportSettingsInputDto` 与 `reportErrorCodes`（仅 8 个 RFC code） | 只落 settings 相关 DTO，剩余由 M10-2/3 再加 |
| Q-6 | 数组级 DB CHECK 怎么做（Postgres CHECK 不能带子查询） | D-7：迁移里加 1 个 report schema 的 IMMUTABLE 校验函数，CHECK 引用它 | 只做 `jsonb_typeof='array'` 的 DB 检查，日期/去重/不重叠仅 service 校验（记 RFC 偏离） |

> 以上 Q-1 ～ Q-6 已按推荐口径确认（2026-12-19）。6 点之外的实现细节（表名/列名/约束名/索引名、字段语义、错误码、权限码、路由、guard 语义、时区/工作日口径、门控、审计 action）**均由 RFC 已拍板口径冻结，不再另议**。

### 0.5 本切片不做（越界即打回）

- **M10-2**：`POST /api/report/daily/submissions`、`GET /api/report/daily/me`、`GET /api/report/daily/reports/:subjectId`；gateway 的 report→forms 宿主适配器；`FormsService.createRecord` 的 `onPersisted` 回调（forms 改动**只在 M10-2**）；`daily_reports`/`daily_report_versions` 写入与 `pg_advisory_xact_lock` 提交串行化；`daily_submit_outbox` 派发/`repairOutbox`；`daily_report_orphans` 写入；字段类型白名单与 `REPORT_DAILY_DEFINITION_CHANGED`/`REPORT_DAILY_FORM_NOT_CONFIGURED`/`REPORT_DAILY_UNSUPPORTED_FIELD_TYPE` 的提交侧使用；`report.daily.submitted` 的发布与 `report.daily.submit` 审计。
- **M10-3**：`GET /api/report/daily/summary`；`daily_rosters`/`daily_expected_members` 冻结与读取；presence 的 `listOnDutyEmployeeIds` 只读方法；`report` scope 的 summary 过滤；M9 看板 follow-up 修复。
- **M10-4**：notification 两个 report job handler 改发 `notification.schedule.tick`、`notification.schedule_config` 迁移/`in-memory-schedule-config` 默认/两个 `defaultCron` 改 `* * * * *`；report tick 订阅器、提醒候选/`reminder_dispatches`/lease/grace/`reclaimed`/`failed`；`PlatformOrgPort.listActiveEnterpriseIds` 扩面（**M10-1 不改 platform-contract**）；通知 sink 适配器。
- **M10-5/6**：任何 web（`modules/report/web`、`apps/workbench-shell` 注册、menus/routes、设置页/表单页/汇总页）；`reportManifest` 的 menus/routes 仍为 `[]`。
- **M10-7**：交付收尾/对账。
- 其它：`forms.*`/`presence.*`/`notification.*`/`platform.*` schema 的任何改动；`forms` `slots.ts`；`PlatformScopeService` / `PermissionGuard` / `PlatformAuthGuard` 的既有语义；除 3 个日报权限外的任何新权限；weekly 的激活/seed；新增第三方依赖；`drizzle.config.ts` 与 platform 迁移；`db:generate`；修 M9 既有 follow-up（含 `getBoard` 缺省态过滤、`cancelRecord` 企业过滤等）；seed 非管理员角色；导出/周报/diff/附件。

### 0.6 安全敏感判定与 security-reviewer 关注点（合并前）

**判定：安全敏感**（RFC §11 `:693` 明确列出 M10-1；§13 `:778` 要求合并前 security-reviewer）。本切片「新权限 + 新 schema + 敏感字段门禁」的评审重点（逐条核，逐条有测试或源码证据）：

1. **权限面**：`reportPlatformManifest` 只新增 3 个日报权限并进 seed；`report:weekly:*` **不**进 manifest/seed；`seed-data.spec.ts` 翻转；admin 经 `grantRolePermissions` 自动获得（不改 `seed-platform.ts` 逻辑，不 seed 非管理员角色）。
2. **settings 读 OR guard**：`GET /settings` 仅用 `ReportDailySettingsReadGuard`（`report:daily:view` OR `report:daily-settings:manage`），**不写 `@RequirePermissions`**；`PUT` 仅 `report:daily-settings:manage`；**不改**全局 `PermissionGuard` 的 ALL 语义。view-only / manage-only / 两者皆无 / 无关权限（如仅 `report:daily:create`）四种矩阵都要测。
3. **租户/越权**：settings 的 `enterpriseId` 只来自 `request.currentUser.enterpriseId`；PUT body 不接受 `enterpriseId` / `configured` / `updatedAt` / `updatedBy`（`dtoValidationPipe` 的 `forbidNonWhitelisted` 拒 400）；不读客户端 `now`；不跨企业读写（repository 查询按 `enterpriseId` 过滤，PG 集成测试证跨企业不可见）。
4. **敏感数据面**：`report.*` 9 表的字段严格按 RFC §6（不含字段值/正文；只存索引/指针/快照/设置/账本/补偿字段）；`daily_report_orphans` / `daily_submit_outbox` / `daily_expected_members` **不开放任何用户 API**（本切片本来任何 report 数据读 API 都没做）；迁移**不插入任何业务行**、不 seed settings（无行=未配置）；不建跨 schema FK；report 不读 `forms.*`/`presence.*`/`notification.*`/`platform.*`。
5. **Nx 唯一例外**：`eslint.config.mjs` 只把 `scope:platform` 加进 `scope:report` 的 allowed tags（为 import `@work/platform-api` 的 `PlatformModule` 注入平台端口）；report 不得 import 其他业务模块 contract/api 或 `apps/platform-api/src` 内部路径；lint 必须能抓住负例（故意 import 验证后再删）。
6. **时区/日期不可信输入**：`timezone` 只接受合法 IANA（拒绝 offset 写法/非法串），规范化存储；`deadlineTime`/lead/workdays/dates 严格校验；`now` 只来自服务端 `REPORT_CLOCK`；DST 用 ICU（`Intl`），不用进程 TZ；`report_date` 只按业务时区本地日算。
7. **配置门控与不可逆点**：未配置（无 `daily_settings` 行）→ GET 200 `configured:false` 建议值**不落库**；首次 PUT 不物化 `daily_deadlines`；尚无任何 `daily_deadlines` 行前可改 timezone，有任一行后改 → 409 且不改任何字段；仅当前业务日 ensure，不写过去/未来日；deadline 行一旦存在不被改写（`ON CONFLICT DO NOTHING`，无 UPDATE 方法）。
8. **UoW/锁**：`withTransaction` 正确 `BEGIN/COMMIT/ROLLBACK` 并 release；advisory lock 只在事务内、key 前缀仅用于 settings/date（不冒充 M10-2 提交锁）；**in-memory 用 async mutex / FIFO 队列串行化 `withTransaction`（与 PG advisory lock 等价，不得只做 `work(this)` 直通）**；无嵌套事务；`resolveDeadlineForDate` 的 today 必须在锁内基于锁内 settings 重算。
9. **审计**：`report.daily.settings.update` 按 §10 最小 metadata（字段名+前后值，非敏感配置）；**不写**字段值/通知正文/密码等；**审计写在事务提交后、best-effort**：失败捕获 + 结构化 ERROR 日志、**仍返回 200**（缺口显式接受；不建 settings outbox、不重试，见 D-9），不得 500、不得静默吞掉；security-reviewer 须确认接受该缺口（RFC 只对 submit 规定 outbox 补偿）。
10. **错误不回显内部信息**：统一信封（`success:false` / `code` / `message` / `traceId`）；不把 DB 错误栈/PG 错误码/SQL 暴露给客户端；校验 message 可读、固定。
11. **安全基线**：§5.3 / §16 同变更更新；RFC §16 的第 5.3 条（report 数据范围/HR 口径）在 M10-2/3 继续补，M10-1 至少写清本切片引入的敏感表、权限、门控、审计边界，并写明 `listActiveEnterpriseIds` 端口扩面**不在本切片**、将在 M10-4 同变更补 (§16)。
12. **越界**：M10-1 只改 §3 清单；不顺手修 M9 follow-up、不动 forms/presence/notification 源码、不做 UI。

## 1. 必读（按顺序，引用条款不要凭记忆）

> 行号以 `da8b34d` 工作树为准（M9-5 合并后已重核；代码未变）。**先读 RFC 全文**（`:1-882`），至少逐条核对下面引用的章节/行。

1. `AGENTS.md` —— 模块边界（§2）、新增业务模块规则（§3；本模块有 contract/api，web 在 M10-5，RFC 明确本切片无 UI）、统一错误信封（§4）、提交规范（§5）。
2. `.agents/skills/task-package/SKILL.md` —— 本任务包的骨架与纪律（自包含、可执行、可验收；不静默增删文件；`## 1` 要真读、`## 4` 要真跑）。
3. **`docs/rfc/m10-daily-report.md` 全文**（Accepted 2026-12-19）。重点：
   - §5.1 `:108-118`（definition 复用 forms；`report.daily`）；§5.2 `:120-173`（实体、提交/修订、outbox、孤儿——M10-2 才实现，本切片只冻结 schema/事件）；§5.3 `:175-197`（在岗/应报名单——M10-3）；§5.4 `:199-222`（scope/汇总——M10-3）；**§5.6 `:233-308`（设置、显式配置门控、`daily_deadlines`、DST、PUT 顺序、调度、提醒——M10-1 的设置/物化部分）**；§5.7 `:310-324`（前端——M10-5/6）。
   - **§6 `:326-473`**（9 张表逐列、唯一键/FK/CHECK、索引 `:466`、schema_migrations `:469`、无跨 schema FK `:470`、Drizzle 说明 `:471`、repository/双实现/`test:db` `:472`、forms 不动 `:473`）。
   - §7 `:475-512`（权限点清单 `:479-493`、manifest 变更 `:492`、OR 权限 `:494`、角色模板 `:496-510`、Nx 例外 `:512`、角色模板不 seed）。
   - §8 `:514-640`（API 契约、错误信封/错误码 `:523`、日期规则 `:524`、未配置 409 `:525`、DTO 块 `:528-621`、端点表 `:625-632`、历史规则 `:635`）。
   - §9 `:642-654`（`report.daily.submitted` 事件 payload `:644-649`、weekly `:650`、tick `:651`）；§10 `:656-674`（审计表，`settings.update` `:664`）；§11 `:676-693`（安全要求，强制 security-reviewer `:693`）。
   - §12 `:695-762`（测试清单；与本切片相关：时间/DST `:699-700`、配置门控 `:702`、设置与当日死线 `:711`、P-15 工作日 `:712`、PUT 合并保存 `:713`、e2e 配置门控 `:721`、PUT 合并 `:723`、权限矩阵 `:737`、非法入参 `:738`、PG-gated `:741-752`）。
   - §13 `:764-779`（**M10-1 的完整定义 `:769`**；依赖 `:777`；安全敏感 `:778`）；§14 `:781-793`（退出标准 1/2/8/10 的 M10-1 相关部分）；§15 `:795-811`（文档影响）；§16 `:813-834`（本期做/预留/不做）；§17 `:836-858`（P-1 ～ P-15 拍板，尤其 P-3/P-4/P-7/P-8/P-15）；§18 `:860-874`（既有约束）。
4. `docs/security-baseline.md` —— **§5.3 `:222-294`**（数据范围、`report` 数据类型的现状、写授权；M9-4 追加块 `:277-294`）、**§8.2 `:411-431`**（进程内只读端口基线——M10-1 不加端口）、**§16 `:572-589`**（变更门禁）。
5. `docs/module-contract.md` —— §3 权限命名 `:75-95`、§4 事件命名 `:97-111`、§5 API 命名 `:116-168`、§7.1 `:216-330`（跨 schema 通道与禁止）、§7.2 `:333-358`（web runtime，M10-5）。
6. `docs/architecture.md` —— §4 `:204-250`（现有占位 `report.work_reports` / `report.report_summaries` 在 `:229-230`，M10-1 要替换）、§5 `:252` 起（通信/适配器/调度现状）。
7. `docs/foundation-progress.md` —— §1 `:12-30`（**M9 已 `Done` `:27`**；M10 行 `:28` 现为 `Pending` 依赖 M6/M7）、§6 `:180-220`（当前下一步/2026-10-05 拍板/M9 已关闭与 M10-0 Accepted `:215-216`）、§6.6 `:345-355`（M9 切片表，**M9-5 已 `Done` `:355`**）、§7.6 `:421`（M9 看板 `is_default` follow-up **仍 Pending**）。
8. 任务包范式：`docs/tasks/m9-2-self-registration-forms-generalization.md`（§0 决策/偏差声明/安全门禁判定 → §3 文件清单 → §4 断言 → 退出标准）、`docs/tasks/m9-4-presence-excel-export.md`（`:1-160` D-1..D-10 决策写法）、`docs/tasks/m8-6-delivery-verification.md`（交付验证/证据口径）。
9. 状态盘点所据真实代码（**现状：以下均为「未实现/待改」**）：
   - `modules/report/contract/src/permissions.ts:1-5`（只有 `dailyCreate`/`weeklyCreate`/`weeklyView`）、`events.ts:1-3`（只有 `weeklySubmitted`）、`platform-manifest.ts:6-20`（`status:'disabled'`、含 weekly 权限、`menus:[]`）、`index.ts:1-3`（无 DTO、无 manifest、无 errors）。
   - **不存在** `modules/report/api/**`、`modules/report/web/**`、`modules/report/contract/src/{daily-report.dto.ts,manifest.ts,errors.ts}`。
   - `modules/forms/contract/src/slots.ts:36-47`（`report.daily` active/append/dataType report/employee；权限 `forms:report-definition:{view,manage}`）、`:48-58`（`report.weekly` reserved）；`modules/forms/contract/src/permissions.ts:8-9`（`forms:report-definition:*` 已存在）；`modules/forms/contract/src/platform-manifest.ts` 已含它们（已 seed）。
   - `apps/platform-api/src/seeds/seed-data.ts:15-35`（`platformModuleManifests` 含 report；`platformSeedPermissions` 只来自 `status==='active'` 的 manifest）、`seed-data.spec.ts:42-45`（现断言 report `disabled`）、`:59-64`（断言 weekly:view 不进 seed）、`:67-95`（arrayContaining 白名单现状无 report 权限）；`seed-platform.ts:243-250`（`grantRolePermissions` 遍历 `platformSeedPermissions`；`:227-241` seedAdminDataScopes 已含 `report: company`）。
   - `apps/platform-api/src/store/platform-memory.store.ts:515-527`（in-memory seed 遍历**全部** `platformModuleManifests`；因此 manifest 里去掉 weekly 后 memory 管理员也不再拥有它——别改它）。
   - `eslint.config.mjs:81-83`（`scope:report` 只有 `scope:report/scope:platform-sdk/scope:shared`，缺 `scope:platform`；对照 presence 的 `:40-44`）。
   - 根 `package.json`：`test:db` `:19`（5 个文件显式枚举）、`test:e2e` `:21`（12 个文件显式枚举）、`verify` `:30`、`verify:full` `:31`、`db:migrate:notification` `:41`、`db:setup` `:43`（platform → presence → files → forms → notification → seed）。
   - `tsconfig.base.json:34-37`（有 `@work/report-contract`；**无** `@work/report-api`）、`apps/gateway-api/src/gateway.module.ts:13-27`（imports 现为 EventBus/Platform/Files/Forms/PresenceFormsLink/Notification/Presence）、`apps/gateway-api/package.json`（无 `@work/report-api`）。
   - 迁移/repo 范式：`modules/presence/api/src/db/migrate.ts`（`runPresenceMigrations`、`presence.schema_migrations`、CLI 检测 `:78`）、`modules/forms/api/src/db/migrate.ts`（同形）、`modules/presence/api/src/db/{db.config.ts,presence-db.module.ts,presence-repository.token.ts,postgres-presence.repository.integration.spec.ts}`、`modules/presence/api/src/presence.module.ts`（双 repo provider 选择、显式 `@Inject`、exports service）。
   - 模块可靠性要点：`modules/presence/CLAUDE.md`（**esbuild 不 emit decorator metadata：构造注入必须显式 `@Inject(Token)`**；本切片所有 `@Inject` 都要显式写）；`packages/nest-common/src/auth/permission.guard.ts`（`required.every` = ALL）；`packages/nest-common/src/http/error-response.ts`（`ApiError` → 保留 code/status；`HttpException` → `HTTP_<status>`）；`packages/nest-common/src/http/dto-validation.pipe.ts`（`forbidNonWhitelisted`+`whitelist`）。
   - 先例：`modules/forms/api/src/forms/forms-definition-permission.guard.ts`（route-local guard 形态）、`modules/presence/api/src/status-type/presence-status-type.controller.ts`（`@RequirePermissions` + `buildAuthAuditContext`）、`apps/gateway-api/src/presence-status-types.e2e-spec.ts`（env 保存/恢复 + `createUserWithPermissions` 助手）、`apps/gateway-api/src/presence-board-export.e2e-spec.ts:405-450`（`app.get<PlatformAuditPort>(PLATFORM_AUDIT_SERVICE)` + `vi.spyOn(auditService,'record')` 的审计断言先例）。
   - 不得改但需知道：`modules/notification/api/src/scheduler/jobs/report-reminder.jobs.ts`（两个 `defaultCron:'0 9 * * *'` no-op）、`modules/notification/api/src/db/migrations/0002_init_schedule_config.sql`（report 两行 `enabled=false`）、`modules/notification/api/src/db/in-memory-schedule-config.repository.ts` 的 `DEFAULT_SCHEDULE_CONFIGS` —— **这些是 M10-4 的活**。
10. `docs/deployment.md:85-105`（`db:setup` 现链）、`.github/workflows/ci.yml`（verify job 会 `db:setup` → `test:db`（`RUN_POSTGRES_INTEGRATION=true`）→ `test:e2e` → `test:e2e:postgres`；docker-build job）——M10-1 改完后**不放宽** CI。
11. `docs/agent-workflow.md` §2 `:35-62`（证据纪律：verification-log 条目必须有 `Validation`/验证 小节与「命令 + 结果」）；`docs/verification-log.md` 最近条目（追加，不追改历史）。

## 2. 设计要点（严格遵守）

### 2.1 report contract（`modules/report/contract`）

**新增 `src/daily-report.dto.ts`**（纯类型，零运行时）——按 RFC §8 `:530-621` 冻结字段名/可选性，全部从 `index.ts` 导出：

- `DailyReportFieldValueDto`（`fieldKey`, `fieldLabelSnapshot`, `fieldTypeSnapshot`, `value: unknown`, `displaySnapshot?: unknown`, `sortOrderSnapshot: number`）
- `DailyReportDto`（`id, reportDate, subjectId, versionNo, formRecordId, definitionRevision, firstSubmittedAt, latestSubmittedAt, firstIsLate, currentIsLate, deadlineAt`）
- `MyDailyReportDto`（`reportDate, deadlineAt, submitted, report?, fields?: DailyReportFieldValueDto[] | null, contentAvailable`）
- `DailySummaryItemDto`（`subjectId, employeeNo, name, departmentId?, departmentName?, onDuty, expected, submitted, versionNo?, firstSubmittedAt?, latestSubmittedAt?, firstIsLate?, currentIsLate?, reportId?`）
- `DailySummaryDto`（`reportDate, timezone, deadlineAt, rosterSource: 'snapshot'|'live', rosterFrozen, snapshot:{frozenAt?, expectedCount: number|null}, generatedAt, counts:{rows,expected,submitted,onTime,late,lateRevisions,notSubmitted}, items: DailySummaryItemDto[]`）
- `DailyReportSettingsDto`（`configured, timezone, workdays: number[], excludedDates: string[], extraWorkdays: string[], deadlineTime, dueReminderEnabled, dueReminderLeadMinutes, completedReminderEnabled, completedExtraRoleCodes: string[], updatedAt?`）
- `SubmitDailyReportInputDto`（`definitionRevision: number; values: Array<{ fieldKey: string; value: unknown }>`）
- **新增** `UpdateDailyReportSettingsInputDto`：`timezone? / workdays? / excludedDates? / extraWorkdays? / deadlineTime? / dueReminderEnabled? / dueReminderLeadMinutes? / completedReminderEnabled? / completedExtraRoleCodes?`（对应 DTO 字段、全部可选；**不含** `configured`/`updatedAt`/`enterpriseId`/`updatedBy`）。
- 同一文件导出一个只读建议默认值常量（名称建议 `REPORT_DAILY_SETTINGS_DEFAULTS`）：`timezone:'Asia/Shanghai'`、`workdays:[1,2,3,4,5]`、`excludedDates:[]`、`extraWorkdays:[]`、`deadlineTime:'18:00'`、`dueReminderEnabled:true`、`dueReminderLeadMinutes:30`、`completedReminderEnabled:true`、`completedExtraRoleCodes:[]`（RFC §5.6 `:235-247` / P-4 / P-15）。API 的 GET unconfigured 建议值、首次 PUT 缺省与测试共用它（**单一来源**，别在 api 里重抄一份）。
- **不**在本文件放 class-validator 运行时代码（那是 api 层的 `UpdateDailyReportSettingsDto`）。

**`src/permissions.ts`**：

```ts
export const reportPermissions = {
  dailyCreate: 'report:daily:create',              // 已存在，保留
  dailyView: 'report:daily:view',                   // 新增
  dailySettingsManage: 'report:daily-settings:manage', // 新增
  weeklyCreate: 'report:weekly:create',             // 保留（不进 active manifest/seed）
  weeklyView: 'report:weekly:view',                 // 保留（同上）
} as const;

export const reportPermissionDefinitions: PermissionDefinition[] = [
  { code: reportPermissions.dailyCreate, name: '提交日报' },
  { code: reportPermissions.dailyView, name: '查看日报' },
  { code: reportPermissions.dailySettingsManage, name: '管理日报设置' },
];
```

（`reportPermissionDefinitions` **不含** weekly；它是前端 manifest 的 `permissions` 来源。平台侧 `reportPlatformManifest.permissions` 用 `{code,name,moduleName:'report'}` 的 3 条，照 `presence` 的方式写全，**不要**再把 weekly 放回去。）

**`src/events.ts`**：在 `reportEvents` 增 `dailySubmitted: 'report.daily.submitted'`（`weeklySubmitted` 保留）；导出

```ts
export interface ReportDailySubmittedEvent {
  enterpriseId: string;
  reportId: string;
  reportDate: string;   // YYYY-MM-DD
  subjectId: string;
  versionNo: number;
  isLate: boolean;
  submittedBy: string;
  submittedAt: string;  // ISO UTC
}
```
字段严格等于 RFC §9 `:646`（**不含**字段值/标签/备注/正文）。M10-1 **不发布**该事件（M10-2 的 outbox dispatch 才发）。

**`src/errors.ts`**：`export const reportErrorCodes = { ... } as const`，只列 RFC §8 `:523` 的 8 个：`REPORT_DAILY_FORM_NOT_CONFIGURED`、`REPORT_DAILY_DEFINITION_CHANGED`、`REPORT_DAILY_NOT_FOUND`、`REPORT_DAILY_INVALID_DATE`、`REPORT_DAILY_HISTORY_UNAVAILABLE`、`REPORT_DAILY_SETTINGS_NOT_CONFIGURED`、`REPORT_DAILY_SETTINGS_INVALID`、`REPORT_DAILY_UNSUPPORTED_FIELD_TYPE`（**不新增** `TIMEZONE_LOCKED`；D-5）。M10-1 直接抛出/断言的有 4 个：`REPORT_DAILY_SETTINGS_INVALID`（400）、`REPORT_DAILY_SETTINGS_NOT_CONFIGURED`（409）、`REPORT_DAILY_INVALID_DATE`（400）、`REPORT_DAILY_HISTORY_UNAVAILABLE`（409，仅 D-14 helper）；其余 4 个由 M10-2/3 使用。

**`src/manifest.ts`（新增）**：`reportManifest: WorkModuleManifest`（来自 `@work/platform-sdk`）：
`name:'report'`、`title:'工作汇报'`、`basePath:'/report'`、`apiPrefix:'/api/report'`、`menus: []`、`permissions: reportPermissionDefinitions`、`routes: []`。
**不**在 `apps/workbench-shell/src/module-registry/module-registry.ts` 注册；**不**加 `@work/report-web` path；**不**动 shell（M10-5）。
（`reportPlatformManifest.menus` 保持 `[]`；RFC §7.1 `:492` 说明 menus 在对应 web 切片加入。）

**`src/platform-manifest.ts`**：`status: 'active'`；`permissions` 只 3 条日报（`dailyCreate` / `dailyView` / `dailySettingsManage`，`moduleName:'report'`）；`menus: []`；`id`/`moduleName`/`displayName`/`description`/`apiPrefix`/`webEntry` 不变。`description` 可保持（不必改）。

**`src/index.ts`**：导出 `daily-report.dto`、`errors`、`events`、`manifest`、`permissions`、`platform-manifest`。

**单测（必做）**：`modules/report/contract/src/permissions.spec.ts` 断言 active manifest 权限码恰为 3 个日报、weekly 两个码不在其中、`reportManifest.permissions` 与 definitions 同步、`reportEvents.dailySubmitted` 常量值（§4.2.1 必过项，见 §5 退出标准）；seed 守护测试（§2.7）也必须翻转。

### 2.2 新建 `modules/report/api` 与装配

**新包（沿 `modules/presence/api` 形态）**：

- `modules/report/api/package.json`：`"name":"@work/report-api"`、`private:true`、`type:"module"`、`main:"./src/index.ts"`、脚本 `build/typecheck/lint` 同 presence；dependencies：`@nestjs/common`、`@work/errors`、`@work/nest-common`、`@work/platform-api`、`@work/platform-contract`、`@work/report-contract`、`class-transformer`、`class-validator`、`pg`；devDependencies：`@nestjs/core`、`@nestjs/platform-express`、`@nestjs/testing`、`@types/pg`、`@types/supertest`、`supertest`；devDependencies 未用到的可省，但**不引入新的第三方包**；`nx.tags: ["scope:report","type:feature"]`。
- `modules/report/api/tsconfig.json`：`extends "../../../tsconfig.base.json"`、`module/moduleResolution` 同 `modules/presence/api/tsconfig.json`、`experimentalDecorators/emitDecoratorMetadata:true`、`outDir:"../../../dist/modules/report/api"`、`include:["src/**/*.ts"]`。
- `modules/report/api/src/index.ts`：`export * from './report.module'; export * from './report-clock'; export * from './db/report-repository.token'; export * from './db/report.repository'; export * from './daily/daily-time'; export * from './daily/daily-calendar';`（把 e2e/后续切片要用的 token 与纯函数导出；不要 export 内部 controller 实现细节）。
- `modules/report/api/src/report-clock.ts`：

```ts
export const REPORT_CLOCK = Symbol.for('REPORT_CLOCK');
export interface ReportClock { now(): Date; }
export const systemReportClock: ReportClock = { now: () => new Date() };
```

- `modules/report/api/src/report.module.ts`（**沿 presence.module 的双 repo 选择**）：
  `imports: [PlatformModule, ReportDbModule]`；controllers：`[DailyReportSettingsController]`；providers：`PostgresReportRepository`（`useFactory(pool) => new ...` + `inject:[REPORT_DB_POOL]`）、`InMemoryReportRepository`、`{provide: REPORT_REPOSITORY, useFactory: (pgRepo, memRepo) => (process.env.REPORT_REPOSITORY_DRIVER === 'memory' || process.env.PLATFORM_REPOSITORY_DRIVER === 'memory' ? memRepo : pgRepo), inject:[PostgresReportRepository, InMemoryReportRepository]}`、`{provide: REPORT_CLOCK, useValue: systemReportClock}`、`DailyReportSettingsService`；exports：`[REPORT_REPOSITORY, REPORT_CLOCK, DailyReportSettingsService]`（`DailyReportSettingsService` 供后续切片/测试；e2e 可用 `app.get(REPORT_REPOSITORY)`）。
  **所有构造注入显式 `@Inject(...)`**（`modules/presence/CLAUDE.md` 的 esbuild 陷阱；包括 `@Inject(REPORT_REPOSITORY)`、`@Inject(REPORT_CLOCK)`、`@Inject(PLATFORM_AUDIT_SERVICE)`、`@Inject(Reflector)`）。
- **不 import** `@work/forms-*` / `@work/presence-*` / `@work/notification-*` / `@work/event-bus`（M10-1 不需要事件）；不 import platform 内部路径；`PlatformModule` 只用于注入 `PLATFORM_AUDIT_SERVICE`（`readReportDatabaseConfig` 自带 pool）。
- **`ReportDbModule`**（`src/db/report-db.module.ts`）：照 `PresenceDbModule`：`REPORT_DB_POOL` token、`readReportDatabaseConfig()` → `new Pool({connectionString, ssl})`、`ReportDbPoolLifecycle implements OnModuleDestroy`。`src/db/db.config.ts`：`readReportDatabaseConfig()` 读 `DATABASE_URL`（dev 默认同 presence）与 `DATABASE_SSL === 'true'`。

**根与 gateway 装配（精确）**：

- `tsconfig.base.json` 的 `paths` 在 `@work/report-contract` 后（`:37`）加 `"@work/report-api": ["modules/report/api/src/index.ts"]`。
- `apps/gateway-api/package.json` dependencies 加 `"@work/report-api": "workspace:*"`。
- `apps/gateway-api/src/gateway.module.ts`：import `ReportModule` 并加入 `imports`（建议放在 `PresenceModule` 后；不改 controllers/providers/全局 guard）。
- `eslint.config.mjs:81-83` 的 `scope:report` 改为
  `onlyDependOnLibsWithTags: ['scope:report', 'scope:platform', 'scope:platform-sdk', 'scope:shared']`（**唯一例外**：只允许 import `@work/platform-api` 的 `PlatformModule` 来注入 `@work/platform-contract` 端口；仍不得 import 其他业务模块或 `apps/platform-api/src/**` 内部路径——后者 Nx 管不到，靠 code review + 本任务包 §0.6 第 5 条把关）。
- 验证负例（临时文件，不提交）：report api 里 import `@work/forms-api` → `pnpm lint` 必须报错；import `@work/platform-api` 的 `PlatformModule` 必须通过。
- `pnpm install` 更新 `pnpm-lock.yaml`（新 workspace importer + gateway 的 workspace link；**零新外部包**），提交 lockfile。
- **不改** `apps/workbench-shell/**`、`drizzle.config.ts`、`vitest*.mts`、`.github/workflows/ci.yml`（根脚本改动自动被 CI 使用；`pnpm-workspace.yaml` 的 `modules/*/*` 自动包含新包）。

### 2.3 schema：9 张业务表 + `schema_migrations` + 迁移 runner

**迁移入口**：新增 `modules/report/api/src/db/migrate.ts`（**复制 `modules/presence/api/src/db/migrate.ts` 的 runner 形态**：`runReportMigrations()` 导出、`report.schema_migrations (name text primary key, applied_at timestamptz not null default now())`、`CREATE SCHEMA IF NOT EXISTS report`、逐文件排序、事务内执行 SQL + 插 `report.schema_migrations`、日志 `Applied report migration <name>`、`process.argv[1]` 守卫 CLI 直跑、失败打印并 `process.exitCode=1`）。**一个迁移文件 `migrations/0000_init_report.sql`**；**不 seed 任何业务行**（`daily_settings` 不 seed、不懒创建；`daily_deadlines` 不 seed；无 menu/schedule 行）。不触碰 `db:generate` / `drizzle.config.ts`。

**`0000_init_report.sql` 必须等价于以下结构**（列顺序可按 RFC；**约束名/索引名冻结**，方便测试和评审；`CREATE TABLE IF NOT EXISTS`/`CREATE INDEX IF NOT EXISTS`/`CREATE OR REPLACE FUNCTION` 保持重跑幂等；`CREATE EXTENSION IF NOT EXISTS pgcrypto;` 与 `CREATE SCHEMA IF NOT EXISTS report;` 开头）：

```sql
CREATE OR REPLACE FUNCTION report.daily_settings_arrays_valid(
  workdays jsonb, excluded_dates jsonb, extra_workdays jsonb
) RETURNS boolean LANGUAGE sql IMMUTABLE AS $$
  SELECT jsonb_typeof(workdays) = 'array'
    AND jsonb_typeof(excluded_dates) = 'array'
    AND jsonb_typeof(extra_workdays) = 'array'
    AND jsonb_array_length(workdays) <= 7
    AND NOT EXISTS (SELECT 1 FROM jsonb_array_elements(workdays) e
      WHERE jsonb_typeof(e) <> 'number' OR e::text NOT IN ('1','2','3','4','5','6','7'))
    AND (SELECT count(DISTINCT e::text) FROM jsonb_array_elements(workdays) e) = jsonb_array_length(workdays)
    AND NOT EXISTS (SELECT 1 FROM jsonb_array_elements(excluded_dates) e
      WHERE jsonb_typeof(e) <> 'string' OR (e #>> '{}') !~ '^\d{4}-\d{2}-\d{2}$'
        OR NOT pg_input_is_valid(e #>> '{}', 'date'))
    AND (SELECT count(DISTINCT e #>> '{}') FROM jsonb_array_elements(excluded_dates) e) = jsonb_array_length(excluded_dates)
    AND NOT EXISTS (SELECT 1 FROM jsonb_array_elements(extra_workdays) e
      WHERE jsonb_typeof(e) <> 'string' OR (e #>> '{}') !~ '^\d{4}-\d{2}-\d{2}$'
        OR NOT pg_input_is_valid(e #>> '{}', 'date'))
    AND (SELECT count(DISTINCT e #>> '{}') FROM jsonb_array_elements(extra_workdays) e) = jsonb_array_length(extra_workdays)
    AND NOT EXISTS (SELECT 1 FROM jsonb_array_elements(excluded_dates) e
      WHERE extra_workdays ? (e #>> '{}'));
$$;
```

> 该 helper 已在本机 PostgreSQL 17 验证：`[1,2,3,4,5]/[]/[]` → true；`[1,1]`、`[1,8]`、`["2026-02-30"]`、同日同时出现在两表 → false。`pg_input_is_valid` 是 PG16+ 内置；项目基线 PG17（docker/CI）。helper 只用于 CHECK、**不**用于表达式索引（其内部 `pg_input_is_valid` 在 PG17 标为 stable）；**不**把 helper 暴露成业务 API。

**`report.daily_settings`**（RFC §6 `:331-346` + P-15 `:342-346`）：

```sql
CREATE TABLE IF NOT EXISTS report.daily_settings (
  enterprise_id uuid PRIMARY KEY,
  timezone varchar(64) NOT NULL,
  deadline_time varchar(5) NOT NULL DEFAULT '18:00',
  due_reminder_enabled boolean NOT NULL DEFAULT true,
  due_reminder_lead_minutes integer NOT NULL DEFAULT 30,
  completed_reminder_enabled boolean NOT NULL DEFAULT true,
  completed_extra_role_codes jsonb NOT NULL DEFAULT '[]'::jsonb,
  updated_by uuid NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  workdays jsonb NOT NULL DEFAULT '[1,2,3,4,5]'::jsonb,
  excluded_dates jsonb NOT NULL DEFAULT '[]'::jsonb,
  extra_workdays jsonb NOT NULL DEFAULT '[]'::jsonb,
  CONSTRAINT daily_settings_deadline_time_check
    CHECK (deadline_time ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
  CONSTRAINT daily_settings_due_reminder_lead_minutes_check
    CHECK (due_reminder_lead_minutes BETWEEN 1 AND 720),
  -- 上限 20 与 D-4/Q-3 绑定（Q-3 已确认）
  CONSTRAINT daily_settings_completed_extra_role_codes_check
    CHECK (jsonb_typeof(completed_extra_role_codes) = 'array'
      AND jsonb_array_length(completed_extra_role_codes) <= 20),
  CONSTRAINT daily_settings_calendar_arrays_check
    CHECK (report.daily_settings_arrays_valid(workdays, excluded_dates, extra_workdays))
);
```

**`report.daily_deadlines`**（`:348-357`）：

```sql
CREATE TABLE IF NOT EXISTS report.daily_deadlines (
  enterprise_id uuid NOT NULL,
  report_date date NOT NULL,
  timezone varchar(64) NOT NULL,
  deadline_time varchar(5) NOT NULL,
  due_reminder_lead_minutes integer NOT NULL,
  deadline_at timestamptz NOT NULL,
  due_reminder_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (enterprise_id, report_date),
  CONSTRAINT daily_deadlines_deadline_time_check
    CHECK (deadline_time ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
  CONSTRAINT daily_deadlines_due_reminder_lead_minutes_check
    CHECK (due_reminder_lead_minutes BETWEEN 1 AND 720),
  CONSTRAINT daily_deadlines_due_reminder_at_check
    CHECK (due_reminder_at <= deadline_at)
);
```

**`report.daily_reports`**（`:359-372`）：

```sql
CREATE TABLE IF NOT EXISTS report.daily_reports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  enterprise_id uuid NOT NULL,
  report_date date NOT NULL,
  subject_id uuid NOT NULL,
  current_version_no integer NOT NULL,
  current_form_record_id uuid NOT NULL,
  first_submitted_at timestamptz NOT NULL,
  first_is_late boolean NOT NULL,
  latest_submitted_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT daily_reports_enterprise_date_subject_unique UNIQUE (enterprise_id, report_date, subject_id),
  CONSTRAINT daily_reports_enterprise_id_unique UNIQUE (enterprise_id, id),
  CONSTRAINT daily_reports_current_version_no_check CHECK (current_version_no >= 1)
);
CREATE INDEX IF NOT EXISTS daily_reports_enterprise_date_idx
  ON report.daily_reports (enterprise_id, report_date);
```

**`report.daily_report_versions`**（`:374-388`）：

```sql
CREATE TABLE IF NOT EXISTS report.daily_report_versions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  enterprise_id uuid NOT NULL,
  report_id uuid NOT NULL,
  version_no integer NOT NULL,
  form_record_id uuid NOT NULL,
  definition_revision integer NOT NULL,
  submitted_by uuid NOT NULL,
  submitted_at timestamptz NOT NULL,
  deadline_at timestamptz NOT NULL,
  is_late boolean NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT daily_report_versions_enterprise_report_version_unique
    UNIQUE (enterprise_id, report_id, version_no),
  CONSTRAINT daily_report_versions_enterprise_form_record_unique
    UNIQUE (enterprise_id, form_record_id),
  CONSTRAINT daily_report_versions_report_fk
    FOREIGN KEY (enterprise_id, report_id) REFERENCES report.daily_reports (enterprise_id, id),
  CONSTRAINT daily_report_versions_version_no_check CHECK (version_no >= 1),
  CONSTRAINT daily_report_versions_definition_revision_check CHECK (definition_revision >= 1)
);
CREATE INDEX IF NOT EXISTS daily_report_versions_enterprise_report_idx
  ON report.daily_report_versions (enterprise_id, report_id);
```

**`report.daily_report_orphans`**（`:390-402`）：

```sql
CREATE TABLE IF NOT EXISTS report.daily_report_orphans (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  enterprise_id uuid NOT NULL,
  report_date date NOT NULL,
  subject_id uuid NOT NULL,
  form_record_id uuid NOT NULL,
  submitted_by uuid NOT NULL,
  reason varchar(64) NOT NULL,
  status varchar(16) NOT NULL DEFAULT 'open',
  created_at timestamptz NOT NULL DEFAULT now(),
  resolved_at timestamptz NULL,
  CONSTRAINT daily_report_orphans_enterprise_form_record_unique UNIQUE (enterprise_id, form_record_id),
  CONSTRAINT daily_report_orphans_status_check CHECK (status IN ('open', 'discarded'))
);
```

**`report.daily_submit_outbox`**（`:404-424`）：

```sql
CREATE TABLE IF NOT EXISTS report.daily_submit_outbox (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  enterprise_id uuid NOT NULL,
  report_id uuid NOT NULL,
  version_no integer NOT NULL,
  report_date date NOT NULL,
  subject_id uuid NOT NULL,
  form_record_id uuid NOT NULL,
  definition_revision integer NOT NULL,
  submitted_by uuid NOT NULL,
  submitted_at timestamptz NOT NULL,
  is_late boolean NOT NULL,
  trace_id varchar(128) NULL,
  audit_state varchar(16) NOT NULL DEFAULT 'pending',
  event_state varchar(16) NOT NULL DEFAULT 'pending',
  attempts integer NOT NULL DEFAULT 0,
  lease_expires_at timestamptz NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT daily_submit_outbox_enterprise_report_version_unique
    UNIQUE (enterprise_id, report_id, version_no),
  CONSTRAINT daily_submit_outbox_audit_state_check CHECK (audit_state IN ('pending', 'done')),
  CONSTRAINT daily_submit_outbox_event_state_check CHECK (event_state IN ('pending', 'done')),
  CONSTRAINT daily_submit_outbox_attempts_check CHECK (attempts >= 0)
);
CREATE INDEX IF NOT EXISTS daily_submit_outbox_repair_idx
  ON report.daily_submit_outbox (enterprise_id, audit_state, event_state, lease_expires_at);
```

**`report.daily_rosters`**（`:426-433`）：

```sql
CREATE TABLE IF NOT EXISTS report.daily_rosters (
  enterprise_id uuid NOT NULL,
  report_date date NOT NULL,
  deadline_at timestamptz NOT NULL,
  frozen_at timestamptz NOT NULL,
  expected_count integer NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (enterprise_id, report_date),
  CONSTRAINT daily_rosters_expected_count_check CHECK (expected_count >= 0)
);
```

**`report.daily_expected_members`**（`:435-446`）：

```sql
CREATE TABLE IF NOT EXISTS report.daily_expected_members (
  enterprise_id uuid NOT NULL,
  report_date date NOT NULL,
  subject_id uuid NOT NULL,
  employee_no varchar(64) NOT NULL,
  name varchar(128) NOT NULL,
  department_id uuid NULL,
  department_name varchar(128) NULL,
  manager_user_id uuid NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (enterprise_id, report_date, subject_id),
  CONSTRAINT daily_expected_members_roster_fk
    FOREIGN KEY (enterprise_id, report_date) REFERENCES report.daily_rosters (enterprise_id, report_date)
);
CREATE INDEX IF NOT EXISTS daily_expected_members_department_idx
  ON report.daily_expected_members (enterprise_id, report_date, department_id);
```

**`report.reminder_dispatches`**（`:448-462`）：

```sql
CREATE TABLE IF NOT EXISTS report.reminder_dispatches (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  enterprise_id uuid NOT NULL,
  report_date date NOT NULL,
  kind varchar(16) NOT NULL,
  dedupe_key varchar(256) NOT NULL,
  recipient_user_id uuid NOT NULL,
  status varchar(16) NOT NULL DEFAULT 'pending',
  claimed_at timestamptz NOT NULL,
  lease_expires_at timestamptz NOT NULL,
  attempts integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  sent_at timestamptz NULL,
  CONSTRAINT reminder_dispatches_enterprise_dedupe_key_unique UNIQUE (enterprise_id, dedupe_key),
  CONSTRAINT reminder_dispatches_kind_check CHECK (kind IN ('due', 'completed')),
  CONSTRAINT reminder_dispatches_status_check CHECK (status IN ('pending', 'sent')),
  CONSTRAINT reminder_dispatches_attempts_check CHECK (attempts >= 0)
);
CREATE INDEX IF NOT EXISTS reminder_dispatches_lease_idx
  ON report.reminder_dispatches (enterprise_id, report_date, kind, status, lease_expires_at);
```

**必须遵守的 schema 规则**：

- **无跨 schema FK**（`:470`）：`form_record_id` / `subject_id` / `manager_user_id` / `submitted_by` / `updated_by` 都是 opaque uuid；**只有** RFC 列的两条 FK：versions→reports、expected_members→rosters（均为同 schema 复合 FK，带 enterprise_id）。不建其它 FK（outbox 不建；orphan 不建）。
- 索引按 RFC `:466`：5 个显式索引（`daily_reports`、`daily_report_versions`、`daily_expected_members`、`reminder_dispatches`、`daily_submit_outbox`），另 `daily_deadlines`/`daily_rosters` 主键即查询键；**名字按上面冻结**。`daily_report_orphans` 无额外索引（唯一键足够）；`daily_settings` 无额外索引。
- 唯一键：`daily_reports (enterprise_id, report_date, subject_id)`、`daily_reports (enterprise_id, id)`（复合 FK 目标）、`daily_report_versions (enterprise_id, report_id, version_no)` + `(enterprise_id, form_record_id)`、`daily_report_orphans (enterprise_id, form_record_id)`、`daily_submit_outbox (enterprise_id, report_id, version_no)`、`reminder_dispatches (enterprise_id, dedupe_key)`；主键：`daily_settings(enterprise_id)`、`daily_deadlines(enterprise_id, report_date)`、`daily_rosters(enterprise_id, report_date)`、`daily_expected_members(enterprise_id, report_date, subject_id)`。
- 其它：`daily_deadlines` 只增不改（repo 只有 insert-if-absent，没有 UPDATE/DELETE 方法）；`schema_migrations` **不在** `0000_init_report.sql` 里（runner 的 `ensureMigrationTable` 建）；**迁移不插任何业务行**；DDL 里不要写 `INSERT INTO report.*`；`daily_settings` 的默认值只是列默认（首次 PUT 时显式写全量字段），**不是** seed。
- `report.daily_submit_outbox` 的 `audit_state`/`event_state`/`attempts`/`lease_expires_at` 与 `reminder_dispatches` 的 `claimed_at`/`lease_expires_at`/`attempts` 字段**必须在 M10-1 建好**（RFC §13 `:769` 明确列为本切片）。

**`db:migrate:report` / `db:setup`**（根 `package.json`）：
- scripts 加 `"db:migrate:report": "tsx modules/report/api/src/db/migrate.ts"`。
- `db:setup` 变为 `pnpm db:migrate && pnpm db:migrate:presence && pnpm db:migrate:files && pnpm db:migrate:forms && pnpm db:migrate:notification && pnpm db:migrate:report && pnpm db:seed`（**report 在 notification 之后、seed 之前**；RFC §3 现状表 `:80`）。
- `test:db` 追加 `modules/report/api/src/db/postgres-report.repository.integration.spec.ts`（现 5 个 → 6）。
- `test:e2e` 追加 `apps/gateway-api/src/report-daily-settings.e2e-spec.ts`（现 12 个 → 13；**显式枚举，不加就不收集**）。

### 2.4 repository 接口与双实现（含 UoW / 锁）

`modules/report/api/src/db/report.repository.ts`（接口 + record 类型；**ISO 字符串**时间，`reportDate` 为 `YYYY-MM-DD`；全部按 `enterpriseId` 过滤）：

```ts
export interface DailyReportSettingsRecord {
  enterpriseId: string; timezone: string;
  workdays: number[]; excludedDates: string[]; extraWorkdays: string[];
  deadlineTime: string; dueReminderEnabled: boolean; dueReminderLeadMinutes: number;
  completedReminderEnabled: boolean; completedExtraRoleCodes: string[];
  updatedBy?: string; createdAt: string; updatedAt: string;
}
export interface DailyDeadlineRecord {
  enterpriseId: string; reportDate: string; timezone: string; deadlineTime: string;
  dueReminderLeadMinutes: number; deadlineAt: string; dueReminderAt: string; createdAt: string;
}
export interface UpsertDailySettingsInput { /* settings 全字段 + updatedBy + createdAt + updatedAt */ }
export interface InsertDailyDeadlineInput { /* enterpriseId, reportDate, timezone, deadlineTime, dueReminderLeadMinutes, deadlineAt, dueReminderAt, createdAt */ }

export interface ReportRepositoryTransaction {
  findDailySettings(enterpriseId: string): Promise<DailyReportSettingsRecord | undefined>;
  upsertDailySettings(input: UpsertDailySettingsInput): Promise<DailyReportSettingsRecord>;
  findDailyDeadline(enterpriseId: string, reportDate: string): Promise<DailyDeadlineRecord | undefined>;
  hasAnyDailyDeadline(enterpriseId: string): Promise<boolean>;
  /** INSERT ... ON CONFLICT (enterprise_id, report_date) DO NOTHING；已存在则返回旧行（不覆盖） */
  insertDailyDeadlineIfAbsent(input: InsertDailyDeadlineInput): Promise<DailyDeadlineRecord>;
  /** 仅事务内：pg_advisory_xact_lock(hashtextextended('report:daily-schedule:' || enterpriseId, 0))；in-memory 事务入口已持 async mutex，为 no-op（等价互斥） */
  lockDailySettings(enterpriseId: string): Promise<void>;
}
export interface ReportRepository extends Omit<ReportRepositoryTransaction, 'lockDailySettings'> {
  withTransaction<T>(work: (tx: ReportRepositoryTransaction) => Promise<T>): Promise<T>;
}
```

- `InMemoryReportRepository`：`Map<string, DailyReportSettingsRecord>` + `Map<string, DailyDeadlineRecord>`（key `enterpriseId:reportDate`）；**构造后为空**（无 seed）；返回/写入都做深拷贝（数组不与调用方共享引用）；`upsertDailySettings` 保留 `createdAt`（插入用 input.createdAt、更新保留旧值）、更新 `updatedAt`；`insertDailyDeadlineIfAbsent` 已存在返回旧行；`hasAnyDailyDeadline` 按企业。**`withTransaction` 必须用 async mutex / FIFO 队列串行化（PR #59 Codex P2-A；不得 `work(this)` 直通）**：同一 repository 实例维护 `private tail: Promise<void> = Promise.resolve()`（或等价 mutex），每次 `withTransaction(work)` 排队到 tail 之后，`await` 前一个完成后再执行 `await work(tx)`；`finally` 必须释放并唤醒下一个等待者（前一个 reject 也不能毒化队列）。**同一实例的公共写方法（`upsertDailySettings` / `insertDailyDeadlineIfAbsent`，以及为防读到中间态而同样排队的读方法）都经同一 mutex 排队；`withTransaction` 回调拿到的 `tx` 视图直接操作存储、不再排队（避免自锁），回调内只调用 `tx`、不要调公开 repo 方法**。`lockDailySettings` 在内存模式为 no-op——互斥已由事务入口的 mutex 持有，语义等价于 PG 的 advisory lock。**为什么不能直通**：async 回调在 `await` 处会交错——ensure 读到旧 timezone 后 await，PUT 在无 deadline 时改了 timezone，然后 ensure 又用旧 timezone 插 deadline（§4.2.5 的 barrier 用例无锁应复现这个坏状态，加 mutex 后只允许两种合法顺序结果）。
- `PostgresReportRepository`：注入 `Pool`；全部参数化 SQL；`jsonb` 数组按 JS 数组读写（`JSON.stringify` 入参/`::jsonb`，读回用 `pg` 已解析的值；如 `pg` 返回 string 需 `JSON.parse` 兜底——集成测试会锁）。**`report_date` 的 `date` 往返（P2-1）**：SQL `date` 列被 node-postgres 默认解析成**本地零点**的 JS `Date`——在非 UTC 机器（如 `TZ=Asia/Shanghai`）对其 `toISOString().slice(0,10)` 会**少一天**，而 UTC 的 CI 测不出。所有 `SELECT`/`RETURNING` 必须显式写 **`report_date::text AS report_date`**（或在 report repo 内统一 `pg.types.setTypeParser(1082, value => value)` 把 date 按 text 读，二选一并全局一致）；record/DTO 的 `reportDate` 始终是 `YYYY-MM-DD` 字符串，不做 `Date` 往返。PG 集成测试必须在 `TZ=Asia/Shanghai` 下再跑一次（§4.1 / §4.2.7）；
  - `upsertDailySettings` = `INSERT ... ON CONFLICT (enterprise_id) DO UPDATE SET <mutable fields>, updated_by=EXCLUDED.updated_by, updated_at=EXCLUDED.updated_at`（**不更新 created_at**）`RETURNING *`；
  - `insertDailyDeadlineIfAbsent` = `INSERT ... ON CONFLICT (enterprise_id, report_date) DO NOTHING RETURNING *`，无返回行时 `SELECT ... WHERE enterprise_id=$1 AND report_date=$2`；
  - `withTransaction`：`const client = await pool.connect(); BEGIN; try { const tx = ...bound to client...; const r = await work(tx); COMMIT; return r; } catch (e) { ROLLBACK; throw e; } finally { client.release(); }`（`lockDailySettings` 用 `client.query('SELECT pg_advisory_xact_lock(hashtextextended($1, 0))', ['report:daily-schedule:' + enterpriseId])`；**同一事务里可重复调用**无副作用）。
  - PG 错误：`23514`（check violation）在 settings 写路径映射为 `ApiError(reportErrorCodes.dailySettingsInvalid, ..., {status:400})`；其余错误原样冒泡（500 不泄露 PG 文本——既有 filter 只吐 `COMMON_INTERNAL_ERROR`）。**不要**吞唯一冲突（M10-1 的 settings/deadline 路径不应有唯一冲突；`insertDailyDeadlineIfAbsent` 用 ON CONFLICT）。
- `report-repository.token.ts`：`export const REPORT_REPOSITORY = Symbol.for('REPORT_REPOSITORY');`。
- **M10-1 不**实现 reports/versions/orphans/outbox/rosters/expected_members/reminder_dispatches 的 repo 方法（D-8）；测试可在 PG 集成 spec 里用原生 SQL 验证这些表的约束/唯一键存在（§4.2.7）。
- 事务/UoW 约定：settings PUT、`ensureCurrentDayDeadline` 与 `resolveDeadlineForDate` 都通过 `withTransaction`；PG 的事务内互斥由 `lockDailySettings`（advisory xact lock）提供，**in-memory 由 `withTransaction` 入口的 async mutex 提供等价互斥**（`lockDailySettings` no-op）；**不要**在事务回调内再调 `withTransaction`（避免嵌套/自锁），回调内只用 `tx`；`ensureCurrentDayDeadline` / `resolveDeadlineForDate` 的 `today` 必须在拿到该事务互斥后、基于锁内读到的 settings 计算（不得锁外预计算）；审计在事务外（提交后），且按 D-9 是 **best-effort**（`try/catch` + 结构化 ERROR 日志，失败仍 200；P2-2）。M10-2 的提交锁是**另一把 key**，届时同样用 `withTransaction`。

### 2.5 业务时区 / DST resolver / 工作日判定（纯函数）

`modules/report/api/src/daily/daily-time.ts`（**纯函数、无 Nest、无 DB；用 `Intl`/ICU；禁止 `new Date(y,m,d,...)`、固定偏移或手算 DST**）：

- `isValidIanaTimezone(value: string): boolean` —— 先形（≤64、`^[A-Za-z][A-Za-z0-9_+-]*(/[A-Za-z0-9_+-]+)*$`，从而拒绝 `+08:00` 等 offset 写法），再 `new Intl.DateTimeFormat('en-US',{timeZone:value})` 不抛；合法即 true。
- `normalizeIanaTimezone(value: string): string` —— 合法则返回 `resolvedOptions().timeZone`（规范化），非法抛 `ApiError(reportErrorCodes.dailySettingsInvalid, ..., {status:400})`。
- `localDateOf(instant: Date, timezone: string): string` —— `Intl.DateTimeFormat(...).formatToParts` 取本地 y/m/d 拼 `YYYY-MM-DD`（**不是 UTC 日/进程 TZ**）。断言：Asia/Shanghai `2026-10-05T15:59:59Z` → `2026-10-05`；`16:00:00Z` → `2026-10-06`；NY 边界见 §4.2.2。
- `isValidCalendarDate(text: string): boolean` —— `YYYY-MM-DD` 且是真实日历日（`Date.UTC` 组件回验，`2026-02-30`/`2026-13-01` 为 false）；settings 的日期数组校验与 D-14 的 date 参数校验共用。
- `resolveLocalWallClock(timezone: string, reportDate: string, localTime: string): string`（返回 ISO UTC）——**`compatible` 语义**：
  1. 以 UTC 猜 `wall = Date.UTC(y,m-1,d,hh,mm)`；
  2. 取跳变前后两个 offset（在 `wall ± 24h` 的 instant 上按 `Intl.DateTimeFormat(...,{timeZone,timeZoneName:'longOffset'})` / `formatToParts` 求本地墙钟再减 instant），得候选 instant `wall - offsetBefore` / `wall - offsetAfter`，用 `formatToParts` **回验本地墙钟**；
  3. 2 个匹配（fall-back overlap）→ 取**较早** instant；1 个匹配 → 取它；
  4. 0 个匹配（spring-forward gap）→ 把墙钟按分钟顺延（上限 4h 防御）直到首个可匹配的 instant（等价于「顺延 gap 长度」）——NY 2026-03-08 02:30 → 03:30 EDT = `07:30:00.000Z`。
  - 不依赖机器本地时区；纯函数；单测用 ICU/tzdb 锁定 §4.2.2 的期望值。
- `dayStartInstant(timezone, reportDate)` = 当天 `00:00` 的 resolver 结果；`dayEndInstant(timezone, reportDate)` = 次日 `00:00`（`addDays(reportDate,1)` 后同 resolver；**日长可 23h/25h**）。
- `computeDailyDeadlineTimes(settings, reportDate)` → `{ deadlineAt, dueReminderAt }`（均 ISO UTC）：`deadlineAt = resolveLocalWallClock(tz, date, deadlineTime)`；`dueReminderAt = max(dayStart, deadlineAt − lead*60000)`（**不早于当日 00:00**，clamp 到 dayStart，不回退前一天）。例：Asia/Shanghai 2026-10-05 18:00 → `deadlineAt=2026-10-05T10:00:00.000Z`，lead 30 → `09:30:00.000Z`；lead 720 → `2026-10-04T22:00:00.000Z`；deadlineTime `00:10`+lead 30 → `2026-10-04T16:00:00.000Z`（clamp）。**`grace_end = deadline_at + 24h` 是 M10-4 的**（绝对 24h），M10-1 可不实现（若导出常量别被误解为说明已实现提醒）。
- `daily-calendar.ts`：`isoWeekdayOfDate(date: string): number`（ISO `1=Mon..7=Sun`，用 `Date.UTC(y,m-1,d).getUTCDay()` 换算，纯日历日，不涉 TZ）；`isScheduledWorkday(reportDate, settings)` 按 RFC §5.6 `:249` 优先级：**extraWorkdays 含 D → true；否则 excludedDates 含 D → false；否则 workdays.includes(isoWeekday) → true/false**。`reportDate` 是业务时区本地日（不按 UTC 日算）。**M10-1 只实现并测纯函数，消费者在 M10-3/4。**
- 测试（`daily-time.spec.ts`）必须覆盖 §4.2.2，尤其 `America/New_York` 2026-03-08 / 2026-11-01 的 RFC §12 `:700` 逐字数值。

### 2.6 Settings API（路由 / guard / DTO / 校验 / 状态机 / 审计）

**`modules/report/api/src/daily/`**：

- `daily-report-settings.controller.ts`：`@Controller('report/daily')`；**`GET settings`**：`@UseGuards(ReportDailySettingsReadGuard)` 且**不写 `@RequirePermissions`**（全局 `PlatformAuthGuard` 仍鉴权；`PermissionGuard` 对无 metadata 放行）；**`PUT settings`**：`@RequirePermissions(reportPermissions.dailySettingsManage)`+`@Body(dtoValidationPipe(UpdateDailyReportSettingsDto))`；两者都 `@Req() request: RequestWithAuth`，`currentUser` 只从 request 取；PUT 的 `buildAuthAuditContext(request)` 传 service。方法形状：
  - `GET` → `this.settingsService.getSettings(request.currentUser.enterpriseId)`
  - `PUT` → `this.settingsService.updateSettings(request.currentUser, input, buildAuthAuditContext(request))`
- `report-daily-settings-read.guard.ts`：`@Injectable() implements CanActivate`；`canActivate(context)` 取 `context.switchToHttp().getRequest<RequestWithAuth>()`，`granted = new Set(request.currentUser?.permissions.map(p => p.code) ?? [])`；`granted.has(reportPermissions.dailyView) || granted.has(reportPermissions.dailySettingsManage)` 否则 `throw new ForbiddenException('权限不足')`。**不需要** Reflector；**不改** `packages/nest-common`。
- `daily-report-settings.dto.ts`（api 层，class-validator；**只做类型**校验，语义校验留给 service → 保证 RFC 的 `REPORT_DAILY_SETTINGS_INVALID` code）：
  - 类名 `UpdateDailyReportSettingsDto implements UpdateDailyReportSettingsInputDto`；
  - 每个字段用 **`@ValidateIf((_, value) => value !== undefined)`**（**不要用 `@IsOptional()`**——`@IsOptional()` 会跳过 `null`，`{"timezone":null}` 就会进 service 被当缺省或 500）+ 类型：`@IsString()`（timezone/deadlineTime）、`@IsArray() @IsInt({each:true})`（workdays）、`@IsArray() @IsString({each:true})`（excludedDates/extraWorkdays/completedExtraRoleCodes）、`@IsBoolean()`（两个开关）、`@IsInt()`（dueReminderLeadMinutes）。`undefined`（未传）跳过；**`null` 必须被 `@IsString()`/`@IsArray()` 等挡回 400 `HTTP_400`**，不得当作缺省；e2e/单测必须覆盖 `null` 用例（§4.2.4 / §4.2.6）。
  - **不要**在 DTO 上加 `@Matches`/`@Min`/`@Max`/`@ArrayUnique`/`@MaxLength` 去抢 service 语义错误（否则会先得到 `HTTP_400` 而不是 `REPORT_DAILY_SETTINGS_INVALID`；`forbidNonWhitelisted` 的未知字段仍 `HTTP_400`）。
- `daily-report-settings.validation.ts`（纯函数 + service 调用）：`validateAndMergeSettings(input, existing | undefined)` → 返回 `{ settings: normalizedFields, timezoneChanged: boolean, deadlineOrLeadChanged: boolean }`；所有语义错误 `throw new ApiError(reportErrorCodes.dailySettingsInvalid, <可读消息>, {status: 400})`。规则（D-3/D-4）：
  - create 时 `timezone` 必填（缺失/非 string 由 DTO 挡类型，缺失时 service 报 invalid）；`normalizeIanaTimezone`；非法 → invalid；
  - update 时缺省字段取 `existing`；提供的字段按 DTO 名称覆盖；
  - `workdays`：每个整数 ∈ 1..7，**唯一**，允许 `[]`；
  - `excludedDates`/`extraWorkdays`：每个 `^\d{4}-\d{2}-\d{2}$` 且是真实日历日（`Date.UTC` 组件回验，如 `2026-02-30` 非法）；各自唯一；两者不得有交集；各 ≤366 项；
  - `deadlineTime`：`^([01][0-9]|2[0-3]):[0-5][0-9]$`；
  - `dueReminderLeadMinutes`：整数 1..720；
  - `completedExtraRoleCodes`：每项 string、非空、无首尾空白（`code === code.trim()`）、≤64 字符、不重复、≤20 项；
  - 更新请求没有任何字段 → invalid；合并后与现值无差异 → 调用方 no-op（见 service）。
  - **`null` 防御（service 直调路径）**：任意字段显式 `null` → 400 `REPORT_DAILY_SETTINGS_INVALID`（不把 `null` 当缺省，也不用 `??` 把 null 吞掉）；HTTP 路径由 DTO 先挡回 `HTTP_400`。
  - 可导出 `validateDailySettingsDraft(...)` 供单测直接调用。
- `daily-report-settings.service.ts`（`@Injectable()`；显式 `@Inject(REPORT_REPOSITORY)`、`@Inject(REPORT_CLOCK)`、`@Inject(PLATFORM_AUDIT_SERVICE)`）：
  - `getSettings(enterpriseId: string): Promise<DailyReportSettingsDto>`：`findDailySettings`；无行 → `{configured:false, ...REPORT_DAILY_SETTINGS_DEFAULTS}`（**不写库、不物化、不 `updatedAt`**）；有行 → `{configured:true, ...存储值, updatedAt}`。**永不**调用 ensure/upsert。
  - `updateSettings(currentUser, input, auditContext): Promise<DailyReportSettingsDto>`（流程伪码）：
    ```
    result = await repo.withTransaction(async tx => {
      await tx.lockDailySettings(enterpriseId)                   // D-6
      now = clock.now().toISOString()                            // P2-B：now/today 在锁内取用，勿用锁外旧 now 算 today
      existing = await tx.findDailySettings(enterpriseId)
      merged = validateAndMergeSettings(input, existing)         // invalid -> 400 REPORT_DAILY_SETTINGS_INVALID
      if (existing == undefined) {                               // 首次 PUT：合并全量缺省值
        saved = await tx.upsertDailySettings({ ...defaults + merged, updatedBy: currentUser.id,
          createdAt: now, updatedAt: now })
        // 不写 daily_deadlines（RFC §5.6 :254）
        return { saved, noop: false, changedFields: SETTINGS_FIELD_NAMES,
                 before: null, after: pickPersisted(saved) }
      }
      changedFields = diff(existing, merged.fields)              // DTO 名、稳定顺序
      if (changedFields.length === 0) return { saved: existing, noop: true }
      if (merged.timezoneChanged) {
        if (await tx.hasAnyDailyDeadline(enterpriseId))
          throw new ConflictException('日报已存在当日截止行，业务时区不可修改')  // HTTP_409
        // 不同时用旧设置物化（RFC §5.6 :271 ①）；保存后由后续 ensure 按新时区+新值物化
      } else if (merged.deadlineOrLeadChanged) {
        await ensureTodayWithin(tx, enterpriseId, existing, now) // 用旧设置 ensure 今天；ON CONFLICT DO NOTHING
      }
      // 仅改提醒开关 / extra codes / workdays / exceptions：不 ensure
      saved = await tx.upsertDailySettings({ ...existing, ...merged.fields,
        updatedBy: currentUser.id, createdAt: existing.createdAt, updatedAt: now })
      return { saved, noop: false, changedFields,
               before: pickChanged(existing, changedFields), after: pickChanged(saved, changedFields) }
    })
    if (!result.noop) {
      try {
        await auditService.record({ action:'report.daily.settings.update', resourceType:'report.daily_settings',
          resourceId: enterpriseId, result:'success', actor/traceId/ip/userAgent 按既有口径,
          metadata:{ changedFields: result.changedFields, before: result.before, after: result.after } })
      } catch (error) {
        // P2-2：审计失败不抛错——logger.error(结构化：action/enterpriseId/changedFields/错误摘要，不含 settings 值)；
        // 仍返回 200；缺口显式接受（不建 settings outbox、不重试）
      }
    }
    return toDto(result.saved)
    ```
    - `ensureTodayWithin(tx, enterpriseId, settings, nowIso)`：`today = localDateOf(new Date(nowIso), settings.timezone)`；`tx.findDailyDeadline(enterpriseId, today)` 有 → 返回；无 → `computeDailyDeadlineTimes(settings, today)` → `tx.insertDailyDeadlineIfAbsent({ enterpriseId, reportDate: today, timezone: settings.timezone, deadlineTime: settings.deadlineTime, dueReminderLeadMinutes: settings.dueReminderLeadMinutes, deadlineAt, dueReminderAt, createdAt: nowIso })`。**只当前日**。
    - `ensureCurrentDayDeadline(enterpriseId)`：`withTransaction` + `lockDailySettings(enterpriseId)` → **锁内** `findDailySettings`；无 → `undefined`（**不写**）；有 → **用该锁内 settings 计算 today 一次** → `ensureTodayWithin(tx, enterpriseId, settings, clock.now().toISOString())`。幂等：已有行原样返回（**不覆盖**）。**不得在锁外先算 today / 先读 settings 再进锁**；返回值 `reportDate` 必须是该锁内 today。
    - `changedFields`/`before`/`after`：只含实际变化字段（camelCase 名）；首建 `before:null`、`after` = 全量已存设置（`changedFields` 为全量字段名）；no-op 不写库不审计。
    - `resolveDeadlineForDate(enterpriseId, reportDate?)`（**D-14**，无 HTTP）：**整个流程在一个 `withTransaction` + `lockDailySettings(enterpriseId)` 内**：锁内 `findDailySettings` 无 → `ApiError(REPORT_DAILY_SETTINGS_NOT_CONFIGURED, 409)`；**由锁内 settings 计算 `today = localDateOf(clock.now(), settings.timezone)`**；`reportDate` 缺省 = 锁内 today；显式值以 `isValidCalendarDate` 先验格式（否则 `ApiError(REPORT_DAILY_INVALID_DATE, 400)`），再用锁内 `today` 复验：`> today` → `ApiError(REPORT_DAILY_INVALID_DATE, 400)`；`== today` → **在同一事务内** `ensureTodayWithin(tx, enterpriseId, settings, nowIso)` 并返回该行（**不调用会另开事务的公开 `ensureCurrentDayDeadline`**）；`< today` → `findDailyDeadline`，无行抛 `ApiError(REPORT_DAILY_HISTORY_UNAVAILABLE, 409, { details: { reportDate, reason: 'DAILY_DEADLINE_NOT_MATERIALIZED' } })`，有则返回该行（**只读、不补写**）。**返回的 `deadline.reportDate` 必须等于显式 date 或（缺省时）该锁内 today**——不得拼接「锁前旧 today + 锁内新 settings 的另一天」。
  - 注：`validateAndMergeSettings` 里 `deadlineOrLeadChanged` 是「传入并改变」而不是「合并后不同」——只在请求**实际改变** `deadlineTime` 或 `dueReminderLeadMinutes` 时才用旧设置固化今天（RFC §5.6 `:271`）。
  - 若 `timezone` 和 `deadlineTime` 同请求都改（且无日行）→ 走 `timezoneChanged` 分支、**不**物化（`else if` 已保证；§5.6 `:271` ① / §12 `:713`）。
  - 同一 `enterpriseId` 并发 PUT 由企业级 advisory lock 串行化（in-memory 由 `withTransaction` 的 async mutex 等价串行）；`hasAnyDailyDeadline` 检查与 ensure/upsert 在同一事务。**`now`/`today` 均在锁内取用**（P2-B）：`updateSettings` 的 `clock.now()` 与 `ensureTodayWithin` 的 today 都在拿到锁后计算，永远不用锁外的旧 now/today。
  - 不要把 `timezone` 变更后的 `deadlineAt` 旧值写回；`daily_deadlines` 一旦写入不可改。

**状态码/错误码汇总（M10-1）**：

| 场景 | HTTP | code |
| --- | --- | --- |
| 未登录 GET/PUT | 401 | `HTTP_401`（全局 guard） |
| 无 `report:daily:view` 且无 `report:daily-settings:manage` 的 GET | 403 | `HTTP_403` |
| 有 view 无 manage 的 PUT / 无关权限 PUT | 403 | `HTTP_403` |
| GET 未配置 | 200 | —（`configured:false` + 建议值） |
| 首次 PUT 缺/非法 timezone、非法字段、空 body、重复/非法数组 | 400 | `REPORT_DAILY_SETTINGS_INVALID` |
| 请求含未知字段 / 字段类型错误（DTO 层） | 400 | `HTTP_400` |
| 已存在任一 `daily_deadlines` 行后 PUT 改 timezone | 409 | `HTTP_409`（`ConflictException`） |
| 成功 GET/PUT | 200 | —（`DailyReportSettingsDto`） |

> 上表只覆盖 **M10-1 的 HTTP 面**：`me`/`summary`/`reports`/`submissions` 还没实现，所以 `REPORT_DAILY_SETTINGS_NOT_CONFIGURED`/`REPORT_DAILY_HISTORY_UNAVAILABLE`/`REPORT_DAILY_INVALID_DATE` 不会由 controller 返回。但 **D-14 的 `resolveDeadlineForDate`** 已在服务层实现并测试这三个错误码（`REPORT_DAILY_SETTINGS_NOT_CONFIGURED` 409 / `REPORT_DAILY_INVALID_DATE` 400 / `REPORT_DAILY_HISTORY_UNAVAILABLE` 409），供 M10-2/3 端点直接复用；`ensureCurrentDayDeadline` 未配置仍返回 `undefined`（不抛）。

**审计**（RFC §10 `:664`）：每次**实际发生写入**的 PUT 成功后一条 `report.daily.settings.update`，metadata = `{ changedFields, before, after }`（D-9），无字段值/无正文。首次 PUT 与每次有变更的 PUT 各一条；no-op/failed 400/403 不写成功审计。**审计写失败（P2-2，全文统一）**：`try/catch` 捕获，用 Nest `Logger.error` 记结构化错误（action/enterpriseId/changedFields/错误摘要，不含 settings 值），**仍返回 200 与已保存设置**；不重试、不建 settings outbox，**审计缺口显式接受**（可由 `daily_settings.updated_at`/`updated_by` + 日志对账）；不得静默吞掉，不得改为 500。

### 2.7 Seed、权限翻转与 manifest 列表 e2e（`apps/platform-api/src/seeds/seed-data.spec.ts` + `apps/platform-api/src/platform-api.e2e-spec.ts`）

`seed-data.ts` **不改**（`platformSeedPermissions = activeModuleManifests.flatMap`，`:25-35`）：manifest 激活后自动含 3 个日报权限；`platformSeedMenus` 因 `menus:[]` 不增；`seed-platform.ts` 的 `grantRolePermissions` 自动给 admin 全部 active 权限（`:243-250`）。

`seed-data.spec.ts` 必须改（同一 PR）：
- `:42-45` 的用例：`approvalPlatformManifest.status` 仍 `'disabled'`；`reportPlatformManifest.status` 断言由 `'disabled'` → `'active'`（用例名同步改为「keeps approval disabled and activates report」之类）。
- `:59-64`：保留 `not.toContain('report:weekly:view')`；**加** `not.toContain('report:weekly:create')`。
- `:67-95` 的 whitelist `arrayContaining` 加 `'report:daily:create'`、`'report:daily:view'`、`'report:daily-settings:manage'`。
- **不要**把 `:47-58` 的「由 manifest 运行时派生」的精确清单改成硬编码；它自动同步。
- 可补断言：`platformSeedPermissions` 中不含任何 `report:weekly:`；`platformSeedMenus` 中没有 `moduleName==='report'` 的项（M10-1 menus 空）。
- 另查：`presence` / `approval` 其余测试无需改；`platform-memory.store.ts:519` 也因 manifest.permissions 去掉 weekly 而不再给 memory admin weekly 权限（在 e2e 断言 admin 的 `/auth/me`/login 响应 permissions 不含 `report:weekly:view`，见 §4.2.6）。

**同一 PR 还必须修 `apps/platform-api/src/platform-api.e2e-spec.ts:324-350`（P1-1，漏改必挂）**：`it('lists module manifests for users with platform permission visibility')` 末尾 `:349` 有 `expect(returnedModuleNames).not.toContain('report')`。manifest 转 `active` 后，`GET /api/platform/module-manifests`（controller `apps/platform-api/src/rbac/module-manifest.controller.ts:6-16`，GET handler `:11-15`）经 `rbac.service.ts:25-29` → `listActiveModuleManifests()`（`postgres-platform.repository.ts:755` / `platform-memory.store.ts:340-344` 都只筛 `status='active'`）会返回 report → **该断言必挂**。改为：
- 保留 `expect(returnedModuleNames).not.toContain('approval')`；
- 从 `response.body.items` 取 `moduleName === 'report'` 的 manifest，断言 `status === 'active'`、`apiPrefix === '/api/report'`、`permissions` 的 code 集合**恰为** `['report:daily:create','report:daily:view','report:daily-settings:manage']`（**不含**任何 `report:weekly:*`）、`menus` 为 `[]`；
- **删掉** `not.toContain('report')` 断言，不要改成其它仍然排除 report 的写法。

（`apps/platform-api/src/repositories/postgres-platform.repository.integration.spec.ts:373-396` 的 `listActiveModuleManifests` 断言用 `arrayContaining`，manifest 激活后不会破，无需改；`platform-api.e2e-spec.ts:386-396` 的 `menus/my` 空数组与 `module-manifests` 403 是 permission 断言，不受影响。）

### 2.8 依赖、锁文件、测试脚本与 CI

- `pnpm install` 后更新并提交 `pnpm-lock.yaml`：新增 `modules/report/api` importer 与 `apps/gateway-api` 的 `@work/report-api` workspace link；**零新外部依赖**（无版本变更）。
- 根 `package.json` 三处脚本（§2.3）与 `tsconfig.base.json` path、gateway package/module、eslint（§2.2）。
- `vitest.config.mts` / `vitest.e2e.config.mts` **不改**（glob 已覆盖新 `*.spec.ts`；e2e 由根 `test:e2e` 显式枚举）。
- `.github/workflows/ci.yml` **不改**：verify job 已跑 `pnpm db:setup`（会含 report 迁移）→ `test:db`（`RUN_POSTGRES_INTEGRATION=true`；根 `test:db` 已加 report spec）→ `test:e2e` → `test:e2e:postgres`；docker-build job 照旧。**不要**为 report 另加 CI job。
- 测试文件清单见 §3；`test:db` 增加后 5 → 6 个文件、`test:e2e` 12 → 13 个文件（实现后以实际输出计数为准，写入 verification-log）。
- 本切片**不加** PG e2e（`test:e2e:postgres` 枚举不变）；PG-gated 由 `test:db` 的 report 集成 spec 承担（§4.2.7）。

### 2.9 留给后续切片的接口（避免 M10-2/3/4 重新发明）

- `report` contract：§8 全部 DTO、`report.daily.submitted` + payload、`reportErrorCodes`、3 个日报权限/definitions、`reportManifest`、`reportPlatformManifest active`。
- `@work/report-api` 导出：`ReportModule`、`REPORT_REPOSITORY`、`REPORT_CLOCK`/`ReportClock`、`ReportRepository`/record 类型、`DailyReportSettingsService`（含 `ensureCurrentDayDeadline`、`resolveDeadlineForDate`）、`daily-time`/`daily-calendar` 纯函数（含 `isValidCalendarDate`）。
- M10-2 应：在 report api 扩 repository（reports/versions/orphans/outbox）+ gateway forms 适配器 + 提交锁（`withTransaction` 内另一把 key `pg_advisory_xact_lock(hashtextextended('<enterpriseId>:<report_date>:<subjectId>', 0))`）+ forms 的 `onPersisted`；**不改 M10-1 已冻结的 settings/guard/权限/schema**。M10-3 应：扩 repository + presence 只读方法 + summary；M10-4 应：notification 调度改动 + tick 订阅 + `listActiveEnterpriseIds` + reminder 场景；这些不在本切片。

## 3. 模块结构增量（精确文件清单）

> 图例：**[新]** 新建；**[改]** 修改；本切片**不新建** `modules/report/web/**`、不删任何现有文件。所有路径相对仓库根。

### `modules/report/contract`

| 文件 | 动作 | 内容 |
| --- | --- | --- |
| `src/daily-report.dto.ts` | 新 | RFC §8 全部 DTO + `UpdateDailyReportSettingsInputDto` + `REPORT_DAILY_SETTINGS_DEFAULTS` |
| `src/errors.ts` | 新 | `reportErrorCodes`（RFC §8 的 8 个 code） |
| `src/manifest.ts` | 新 | `reportManifest: WorkModuleManifest`（menus/routes 暂空） |
| `src/events.ts` | 改 | +`dailySubmitted` + `ReportDailySubmittedEvent`；保留 weekly |
| `src/permissions.ts` | 改 | +`dailyView`/`dailySettingsManage` + `reportPermissionDefinitions`；保留 weekly 常量 |
| `src/platform-manifest.ts` | 改 | `status:'active'`；permissions 只 3 条日报；menus [] |
| `src/index.ts` | 改 | 导出新文件（dto/errors/manifest） |
| `src/permissions.spec.ts` | 新（**必做**） | 防回归：active 权限恰 3 条、无 weekly、manifest 同步（§4.2.1） |

### `modules/report/api`（新包）

| 文件 | 内容 |
| --- | --- |
| `package.json` | `@work/report-api`、脚本、依赖、`nx.tags: scope:report/type:feature`（§2.2） |
| `tsconfig.json` | 同 presence api 模板 |
| `src/index.ts` | 导出 module / clock / token / repo 类型 / daily pure helpers |
| `src/report.module.ts` | 装配（PlatformModule、ReportDbModule、controller、双 repo、clock、service、exports） |
| `src/report-clock.ts` | `REPORT_CLOCK`、`ReportClock`、`systemReportClock` |
| `src/db/db.config.ts` | `readReportDatabaseConfig()` |
| `src/db/report-db.module.ts` | `REPORT_DB_POOL` + pool lifecycle |
| `src/db/report-repository.token.ts` | `REPORT_REPOSITORY` |
| `src/db/report.repository.ts` | 接口 + record/input 类型（§2.4） |
| `src/db/in-memory-report.repository.ts` | 内存实现 |
| `src/db/postgres-report.repository.ts` | PG 实现（含 `withTransaction`/`lockDailySettings`） |
| `src/db/migrate.ts` | `runReportMigrations()` + CLI |
| `src/db/migrations/0000_init_report.sql` | 9 表 + helper + 约束 + 索引（§2.3） |
| `src/db/in-memory-report.repository.spec.ts` | 内存 repo 单测（含空初始态、拷贝、幂等、隔离） |
| `src/db/postgres-report.repository.integration.spec.ts` | PG-gated（`RUN_POSTGRES_INTEGRATION=true`） |
| `src/daily/daily-time.ts` | 时区/DST/日历计算（§2.5） |
| `src/daily/daily-time.spec.ts` | DST/日界/due clamp/时区校验单测 |
| `src/daily/daily-calendar.ts` | `isScheduledWorkday` + `isoWeekdayOfDate` |
| `src/daily/daily-calendar.spec.ts` | 工作日/例外单测 |
| `src/daily/daily-report-settings.dto.ts` | class-validator 的 `UpdateDailyReportSettingsDto` |
| `src/daily/daily-report-settings.validation.ts` | 语义校验/合并纯函数 |
| `src/daily/daily-report-settings.controller.ts` | `GET/PUT /api/report/daily/settings` |
| `src/daily/daily-report-settings.service.ts` | get/update/ensure + audit + 事务编排 |
| `src/daily/daily-report-settings.service.spec.ts` | 服务单测（in-memory + fake clock + fake audit） |
| `src/daily/report-daily-settings-read.guard.ts` | route-local OR guard |
| `src/daily/report-daily-settings-read.guard.spec.ts` | guard 单测（view/manage/both/none） |

### `apps/gateway-api`

| 文件 | 动作 | 内容 |
| --- | --- | --- |
| `package.json` | 改 | +`@work/report-api: workspace:*` |
| `src/gateway.module.ts` | 改 | import `ReportModule` 并加入 imports |
| `src/report-daily-settings.e2e-spec.ts` | 新 | settings e2e（in-memory；env 保存/恢复；fake `REPORT_CLOCK`；权限矩阵；门控/时区/校验/审计断言；§4.2.6） |

### `apps/platform-api`

| 文件 | 动作 | 内容 |
| --- | --- | --- |
| `src/seeds/seed-data.spec.ts` | 改 | 翻转 report `disabled→active`、whitelist +3、weekly 双断言（§2.7） |
| `src/platform-api.e2e-spec.ts` | 改 | **P1-1**：`:349` 的 `not.toContain('report')` 翻转为 report `active` + 3 个日报权限 + 不含 weekly 的断言（§2.7；漏改必挂） |

### 根 / 配置

| 文件 | 动作 | 内容 |
| --- | --- | --- |
| `package.json` | 改 | +`db:migrate:report`；`db:setup` 插 report；`test:db` +report 集成 spec；`test:e2e` +report e2e |
| `tsconfig.base.json` | 改 | +`"@work/report-api"` path |
| `eslint.config.mjs` | 改 | `scope:report` 允许 `scope:platform`（仅 PlatformModule；唯一例外） |
| `pnpm-lock.yaml` | 改 | 新 importer + gateway workspace link（`pnpm install` 生成；无新外部包） |

### 文档（见 §7）

`docs/security-baseline.md`、`docs/architecture.md`、`docs/module-contract.md`、`docs/foundation-progress.md`、`docs/doc-index.md`、`docs/verification-log.md`、`docs/deployment.md`。

### 明确不要动

`modules/report/web/**`（不存在，本切片不建）、`apps/workbench-shell/**`、`modules/forms/**`、`modules/presence/**`、`modules/notification/**`（尤其 `report-reminder.jobs.ts`、`0002_init_schedule_config.sql`、`in-memory-schedule-config.repository.ts`）、`packages/platform-contract/**`（不加 `listActiveEnterpriseIds`）、`packages/nest-common/**`、`apps/platform-api/src/{auth,scope,rbac,repositories,store,users,org,audit,...}`（除 seed spec）、`apps/platform-api/src/db/migrations/**`、`drizzle.config.ts`、`vitest*.mts`、`.github/workflows/ci.yml`、`docs/rfc/m10-daily-report.md`（不改 RFC）。

## 4. 验证

### 4.1 命令（全部通过；从仓库根运行）

```powershell
# 依赖安装（新 workspace importer：会更新 pnpm-lock.yaml；无新外部包）
pnpm install
pnpm install --frozen-lockfile   # 锁定后复核（CI 用 frozen）

# 定向快速回归（定位用）
pnpm vitest run --config vitest.config.mts modules/report
pnpm vitest run --config vitest.e2e.config.mts apps/gateway-api/src/report-daily-settings.e2e-spec.ts

# 交付快路径（lint + check:repo + typecheck + test + test:e2e + build）
pnpm verify

# 真 PG（本机 docker postgres 或 CI）：见 CLAUDE.md / M8-6 的 bring-up
$env:DATABASE_URL="postgresql://work:work@localhost:5432/work_platform"
$env:RUN_POSTGRES_INTEGRATION="true"; $env:RUN_POSTGRES_E2E="true"
$env:PLATFORM_REPOSITORY_DRIVER="postgres"
$env:PLATFORM_BOOTSTRAP_ADMIN_PASSWORD="admin123"
pnpm db:setup        # 必须看到 report 迁移横幅（空库）/幂等（已迁移库）；链路 platform→presence→files→forms→notification→report→seed

# P2-1：强制非 UTC 本地时区，单独跑 report PG 集成（date 列往返必须不丢一天）；CI 的 UTC 覆盖另一次
$env:TZ="Asia/Shanghai"
pnpm vitest run --config vitest.config.mts modules/report/api/src/db/postgres-report.repository.integration.spec.ts
# 再跑全套（CI 为 UTC，另一次覆盖）
pnpm verify:full     # verify + test:db + test:e2e:postgres（report 集成 spec 必须真跑、非 skip）

# 部署相关（本切片改迁移链/db:setup）：本机有 docker 时跑；否则以 CI docker-build job 兜底并如实记录
pnpm docker:build

# 文档/卫生门禁
pnpm doc-refs
git diff --check
```

- **真 PG 的干净证据**：本地在**一次性数据库**（如 `work_platform_m10_1_verify`）上跑 `db:setup`，确认日志中有 `Applied report migration 0000_init_report.sql`（首次）与 `report.schema_migrations` 有 1 行；再跑一次 `pnpm db:setup` 确认幂等（无新 Applied、无报错）。CI verify job 的 fresh Postgres 每次都会跑 `pnpm db:setup`，是等价证据。
- **`test:db` 必须真跑**：`RUN_POSTGRES_INTEGRATION=true` 缺省会静默 skip——看 verify:full 输出里 report 集成 spec 的 **passed 数 > 0、skipped 0**，并在 verification-log 写出数字。`test:db` 文件数 5→6。
- **非 UTC 时区（P2-1）**：report PG 集成 spec 必须至少在 `TZ=Asia/Shanghai` 下跑过一次并在 verification-log 记录（CI 是 UTC，测不出 `date`→本地零点 `Date` 的少一天）；断言 `report_date` 读出精确等于写入的 `YYYY-MM-DD`。
- **`test:e2e` 必须真的收集到新文件**：根 `package.json` 的 `test:e2e` 是显式枚举；输出文件数 12→13。不要只跑 `vitest` glob 就宣称通过。
- **NODE_ENV 陷阱**：若出现 web 测试 `React.act is not a function` / e2e 生产态缺 env，按 M8-6 §4 处理（`NODE_ENV=test` 等）；本切片无 web 测试。PG `28P01` 等见 `docs/runbooks/presence-mvp-smoke.md`。
- **证据格式**：`docs/verification-log.md` 新条目必须有 `Validation`/验证 小节且含「命令 + 结果」（`pnpm evidence` / `check:repo` 会校验形式）；PR 描述贴 §4.1 命令计数与 §4.2 断言结论。

### 4.2 断言（必须覆盖，逐条可核；不得 mock 假绿）

#### 4.2.1 contract 单测（`modules/report/contract/src/*.spec.ts`）

- `reportPlatformManifest.status === 'active'`；`permissions` 的 code 集合**恰为** `['report:daily:create','report:daily:view','report:daily-settings:manage']`（无 weekly）；`menus` 为 `[]`。
- `reportPermissionDefinitions` 与 `reportManifest.permissions` 同步（3 条）；`reportManifest.apiPrefix === '/api/report'`、`basePath === '/report'`、`menus/routes` 为 `[]`。
- `reportEvents.dailySubmitted === 'report.daily.submitted'`；`ReportDailySubmittedEvent` 字段集（类型层编译期）无字段值；`report.weekly.submitted` 仍保留且无发布。
- `reportErrorCodes` 的 8 个值精确匹配 RFC §8 列表。

#### 4.2.2 `daily-time.spec.ts` / `daily-calendar.spec.ts`（**用 ICU；不依赖机器本地时区**）

- Asia/Shanghai：`localDateOf(2026-10-05T15:59:59Z)='2026-10-05'`，`16:00:00Z='2026-10-06'`；2026-10-05 18:00 → `deadlineAt 2026-10-05T10:00:00.000Z`；lead 30 → `09:30:00.000Z`；lead 720 → `2026-10-04T22:00:00.000Z`；deadlineTime `00:10` + lead 30 → `dueReminderAt=2026-10-04T16:00:00.000Z`（clamp dayStart）；lead 1/720 边界；跨月/跨年日期（如 2026-12-31、2027-01-01）计算正确。
- **America/New_York 2026-03-08（spring-forward）**：`resolveLocalWallClock(tz,'2026-03-08','02:30') === '2026-03-08T07:30:00.000Z'`（不拒绝、不钳 03:00）；`dayStart=2026-03-08T05:00:00.000Z`、`dayEnd=2026-03-09T04:00:00.000Z`（**23h**）；lead 30 → `dueReminderAt=2026-03-08T07:00:00.000Z`；`localDateOf(2026-03-08T04:59:59Z)='2026-03-07'`、`05:00:00Z='2026-03-08'`；`deadlineAt+24h = 2026-03-09T07:30:00.000Z`（grace 绝对 24h——M10-4 用，可在 helper 注释中写明）。
- **America/New_York 2026-11-01（fall-back）**：`resolveLocalWallClock(tz,'2026-11-01','01:30') === '2026-11-01T05:30:00.000Z'`（较早 EDT，不是 `06:30Z`）；`dayStart=2026-11-01T04:00:00.000Z`、`dayEnd=2026-11-02T05:00:00.000Z`（**25h**）；lead 30 → `dueReminderAt=2026-11-01T05:00:00.000Z`；`localDateOf(2026-11-01T03:59:59Z)='2026-10-31'`、`04:00:00Z='2026-11-01'`；第二个 01:30 的 `06:30Z` 用 `deadlineAt=05:30Z` 比较为迟交（M10-2 的 `is_late` 用同一 instant 比较）。
- `isValidIanaTimezone`: `Asia/Shanghai` / `UTC` / `Etc/GMT+8` → true；`+08:00`、`Mars/Olympus`、空串、>64 → false；`normalizeIanaTimezone('asia/shanghai') === 'Asia/Shanghai'`。
- 非法日期/非法 time 被拒；`2026-02-29`（非闰年）被拒；`2028-02-29` 合法。
- `isScheduledWorkday`：默认 2026-10-05（Mon）true、2026-10-04（Sun）false；`excludedDates:['2026-10-05']` → false；`extraWorkdays:['2026-10-04']` → true；`extraWorkdays` 优先于 `excludedDates`（即使构造同时含，定义优先 extra）；`workdays:[]` 时默认 false、仅 extra 为 true；读的是业务时区本地日期语义（用 `report_date` 字符串直接判，不涉 TZ）。

#### 4.2.3 guard 单测（`report-daily-settings-read.guard.spec.ts`）

`canActivate` 用 mock `ExecutionContext`（`switchToHttp().getRequest()` 返回 `{ currentUser: { permissions: [...] } }`）：
- 仅 `{code:'report:daily:view'}` → true；仅 `{code:'report:daily-settings:manage'}` → true；两者都有 → true；
- 空数组 / 仅 `report:daily:create` / 仅无关权限 → 抛 `ForbiddenException`（403 语义）；
- 不依赖 `@RequirePermissions` metadata（guard 不读 Reflector）；不改全局 guard。

#### 4.2.4 settings service 单测（`daily-report-settings.service.spec.ts`；in-memory repo + fake clock + fake `PlatformAuditPort`/`vi.fn()`）

- 未配置：`getSettings('ent-1')` → `{configured:false, timezone:'Asia/Shanghai', workdays:[1,2,3,4,5], excludedDates:[], extraWorkdays:[], deadlineTime:'18:00', dueReminderEnabled:true, dueReminderLeadMinutes:30, completedReminderEnabled:true, completedExtraRoleCodes:[]}`，**无 updatedAt**；repo 的 settings/deadlines 均无行（多次 GET 仍无）。
- 首次 PUT：缺 timezone → `ApiError` code `REPORT_DAILY_SETTINGS_INVALID` status 400，无 settings 行；非法 timezone（`+08:00`/`Mars/Olympus`）同上；合法（`Asia/Tokyo`）→ 创建行、缺省值/覆盖值正确、**无 daily_deadlines 行**、审计一次（`report.daily.settings.update`，`before:null`、`changedFields` 为全量、无敏感字段）。
- `ensureCurrentDayDeadline('ent-1')`（fake clock `2026-10-05T02:00:00Z`，Asia/Tokyo → 本地 2026-10-05）：按 settings 生成 `reportDate:'2026-10-05'`、`deadlineAt:'2026-10-05T09:00:00.000Z'`、`dueReminderAt:'2026-10-05T08:30:00.000Z'`；再调一次同值且仅 1 行；未配置企业 → `undefined` 且无行；不产生 2026-10-04/06 的行。
- 改 timezone（尚无日行）：允许；改回/其他合法值都可；不改任何 deadline 行；不产生旧时区日行。
- 已有任一日行（先 ensure 或手工写入 earlier date）后改 timezone → 抛 409（`ConflictException`；`getStatus()===409`）且 settings 原值不变；只改提醒开关/workdays/excluded/extra → 不建 deadline 行、不改时区限制。
- 时区不变改 `deadlineTime`：先用**旧**设置 ensure 今天（若没行）→ 生成旧 deadlineAt；随后 settings 更新新值；已有今日行不被改写；对次日用新 settings 调 `computeDailyDeadlineTimes` 得到新时间。改 `dueReminderLeadMinutes` 同理（旧 lead 决定今日 dueReminderAt）。
- 同一请求改 timezone + deadlineTime（无日行）：**不**按旧设置物化（无行）；保存后 `ensureCurrentDayDeadline` 用新时区+新时间生成。
- 校验矩阵：`workdays` 重复/0/8 → 400 code；`excludedDates`/`extraWorkdays` 非法日期/各自重复/相交 → 400；`deadlineTime:'24:00'/'9:00'` → 400；`dueReminderLeadMinutes:0/721` → 400；`completedExtraRoleCodes:['']/[' hr']/['a'.repeat(65)]/dup/21 项` → 400；空 body → 400；合法边界 lead 1/720、workdays []、366 项日期通过。
- **`null` 直调防御（P1-2）**：`validateAndMergeSettings({ timezone: null }, undefined)`、`validateAndMergeSettings({ workdays: null }, existing)` 等 → 400 `REPORT_DAILY_SETTINGS_INVALID`（不把 `null` 当缺省、不用 `??` 吞掉）。
- no-op PUT（值完全一致）不写库、不写审计。
- 审计 metadata 只含 `changedFields/before/after`，字段名为 camelCase，不含未变更字段。
- **审计失败语义（P2-2）**：fake audit 的 `record` 抛错时，`updateSettings` **仍 resolve** 返回已保存的设置 DTO；`Logger.error` 被调用一次（含 action/enterpriseId/changedFields 与错误摘要，**不含** settings 字段值）；不向调用方抛错、不重试、不回滚。
- **`resolveDeadlineForDate`（D-14）**：未配置 → 409 `REPORT_DAILY_SETTINGS_NOT_CONFIGURED`（优先于非法 date）；`date='2026-10-05'`（= today，fake clock）→ 物化并返回当日行（Asia/Tokyo 旧设置 18:00 → `deadlineAt=2026-10-05T09:00:00.000Z`）；今天已存在行 → 原样返回；缺省 date → today；`date='2026-10-04'` 无行 → 409 `REPORT_DAILY_HISTORY_UNAVAILABLE` 且 `details.reason==='DAILY_DEADLINE_NOT_MATERIALIZED'`，**repo 仍无该历史行**（未物化）；`date='2026-10-04'` 已有行 → 返回该行且不写；`date='2026-10-06'`（未来）→ 400 `REPORT_DAILY_INVALID_DATE`；`date='2026-02-30'`/`'2026-13-01'`/缺前导零 → 400 `REPORT_DAILY_INVALID_DATE`。
- **跨日时区（P2-B 单测）**：fake clock 固定 `2026-10-05T16:30:00Z` 时，`Asia/Shanghai` 的 today=`2026-10-06`、`America/New_York` 的 today=`2026-10-05`（跨日）；锁内以 settings 的 timezone 算 today：`ensureCurrentDayDeadline` 在 Asia/Shanghai settings 下写 `reportDate='2026-10-06'` 的行、在 America/New_York settings 下写 `2026-10-05` 的行（绝不写另一天）；`resolveDeadlineForDate()`（缺省 date）返回行的 `reportDate` 必须等于该 settings 的 today；显式 date 用锁内 today 复验。

#### 4.2.5 内存 repo 单测（`in-memory-report.repository.spec.ts`）

- 构造后 settings/deadlines 为空；`upsertDailySettings` 插入/更新（`createdAt` 更新时不变、`updatedAt` 变）；返回深拷贝（改返回的数组不影响再次读取）；`findDailySettings` 跨企业不可见。
- `insertDailyDeadlineIfAbsent`：首插返回行；重复插入同 `(enterprise, reportDate)` 返回**旧行**（值不被覆盖）；不同日期/企业独立；`hasAnyDailyDeadline` 按企业。
- `withTransaction` 回调内调用方法正常；`lockDailySettings` 不抛；`withTransaction` 在回调抛错时也释放 mutex（后续事务仍可执行，队列不被毒化）。
- **P2-A 内存 async mutex 串行化（无锁应复现、有锁满足不变量）**：用 barrier 构造交错——事务 A 在 `withTransaction` 中读到旧 settings 后 `await` barrier（尚未插 deadline），事务 B 并发 `withTransaction`（旧实现 `work(this)` 直通时它会进入、看到无 deadline 并改 timezone）。无 mutex 时 A 恢复后用旧 timezone 插 deadline → 得到「settings 新 + deadline 旧」的坏状态；**有 mutex 时 B 必须先等 A 完成**：断言在 A 释放 barrier 前 B 的回调尚未开始（flag/`await` 检测），且最终态只允许两种合法顺序之一：
  - A（ensure）先：deadline 用旧 timezone 写入 → B 改 timezone 的 PUT 见 `hasAnyDailyDeadline` → **409、settings 不变**；
  - B（PUT）先：settings 改新 timezone（当时无 deadline 行）→ A 锁内读新 settings → deadline 用新 timezone 写入，settings 新。
  **绝不允许** settings.timezone==新 且 deadline.timezone==旧（或 deadline.reportDate 与锁内 today 不一致）。
- **P2-B 跨日时区并发（内存版；PG 对等见 §4.2.7）**：fake clock `2026-10-05T16:30:00Z`；`Asia/Shanghai` today=`2026-10-06`、`America/New_York` today=`2026-10-05`。并发 `ensureCurrentDayDeadline`/`resolveDeadlineForDate()`（缺省 date）与 `updateSettings({timezone:'America/New_York'})`，以及反向（初始 NY → PUT Asia/Shanghai）：
  - 若 ensure/resolve 先拿锁 → 按初始时区 today 物化（Asia/Shanghai→`2026-10-06`，反向→`2026-10-05`），返回行 `reportDate` 等于该 today；随后 PUT 改 timezone → 已有行 → 409、settings 不变；
  - 若 PUT 先 → 改 timezone 成功（无日行）；ensure/resolve 锁内读新 settings → 用新时区 today 物化（`2026-10-05` / 反向 `2026-10-06`）并返回同一天；
  - **绝不允许**返回的 `deadline.reportDate` 与本次锁内 settings 的 today 不同，或「settings 新 + deadline 旧时区」。
  - 显式 date 变体：初始 Asia/Shanghai（today=10-06），`resolveDeadlineForDate('2026-10-06')` 与 PUT→NY 并发：resolve 先 → 返回 `2026-10-06`；PUT 先 → 锁内 today=10-05、原 date 变未来 → 400 `REPORT_DAILY_INVALID_DATE`（不得返回另一天行）。反向（初始 NY today=10-05，PUT→Asia/Shanghai，显式 date `2026-10-05`）：PUT 先 → 该 date 变过去 → 只读查找无行 → 409 `REPORT_DAILY_HISTORY_UNAVAILABLE`（**不补写**）；resolve 先 → 返回 `2026-10-05`。

#### 4.2.6 in-memory e2e（`apps/gateway-api/src/report-daily-settings.e2e-spec.ts`，走真实 HTTP + 全局 guard + controller；env 保存/恢复模式照 `presence-status-types.e2e-spec.ts`）

- beforeAll 保存并设置 `PLATFORM_REPOSITORY_DRIVER=memory`、`FILES_REPOSITORY_DRIVER=memory`、`FORMS_REPOSITORY_DRIVER=memory`、`NOTIFICATION_REPOSITORY_DRIVER=memory`、`REPORT_REPOSITORY_DRIVER=memory` 等；`Test.createTestingModule({imports:[GatewayModule]}).overrideProvider(REPORT_CLOCK).useValue({now:()=>fixed})`；afterAll 恢复 env、关闭 app。`fixed = new Date('2026-10-05T02:00:00.000Z')`（Asia/Tokyo = 11:00，2026-10-05 周一）。
- 未登录 GET/PUT → 401。admin 登录响应 permissions 含 3 个日报权限且**不含** `report:weekly:view`/`report:weekly:create`。
- admin GET → 200 `configured:false` + 默认值（`timezone:'Asia/Shanghai'` 等）、无 `updatedAt`；重复 GET 仍 `configured:false`（用 `app.get(REPORT_REPOSITORY).findDailySettings('ent-default')` 断言仍 undefined）。
- **未配置时非法 PUT 不落库**（必须排在首次成功 PUT 之前）：缺 timezone → 400 code `REPORT_DAILY_SETTINGS_INVALID`；`{timezone:'+08:00'}`、`{timezone:'Mars/Olympus'}` → 400 同 code；未知字段 `{timezone:'Asia/Tokyo', enterpriseId:'x'}` → 400（`HTTP_400`）；**`null` 用例**：`{timezone:null}`、`{workdays:null}` → 400（`HTTP_400`，DTO 层；不得当缺省、不得落库）；以上之后 GET 仍 `configured:false` 且 repo 无 settings 行。
- admin PUT `{ timezone:'Asia/Tokyo' }` → 200 `configured:true` + 默认缺省；GET 同值含 `updatedAt`；`repo.findDailyDeadline('ent-default','2026-10-05')` undefined 且 `hasAnyDailyDeadline` false（**首次 PUT 不物化**）。
- 配置后、尚无日行时：PUT `{dueReminderEnabled:false, workdays:[1,2,3,4,5,6], excludedDates:['2026-10-06'], extraWorkdays:['2026-10-10']}` → 200，**不产生 daily_deadlines**（repo 断言）；PUT `{timezone:'Asia/Shanghai'}`（无日行）→ 200（时区可改），再 PUT 回 `Asia/Tokyo` → 200。
- 改 deadlineTime（timezone 不变）：`PUT {deadlineTime:'12:00', dueReminderLeadMinutes:15}` → 200；此前无行，因此按旧设置（Asia/Tokyo 18:00 / lead 30）物化今日行：`deadlineAt=2026-10-05T09:00:00.000Z`、`dueReminderAt=2026-10-05T08:30:00.000Z`、`timezone:'Asia/Tokyo'`；settings 已变为 12:00/15；再次 PUT 改 lead 30 → 今日行不变；随后 PUT 改 timezone（如 `America/New_York`）→ **409**、`code:'HTTP_409'`、settings timezone 仍 `Asia/Tokyo`；GET 仍 200 configured:true。
- 校验矩阵（每类一条 e2e 即可，code 断言 `REPORT_DAILY_SETTINGS_INVALID`）：workdays 重复 `[1,1]`、越界 `[1,8]`；日期非法 `['2026-02-30']`；excluded/extra 同日；`deadlineTime:'25:00'`；lead 0/721；role code 重复/空串。**`null` 用例**：`{deadlineTime:null}`、`{completedExtraRoleCodes:null}` → 400 `HTTP_400`（DTO 层）。GET 在失败后仍显示旧状态（失败不改设置）。
- 审计（`app.get<PlatformAuditPort>(PLATFORM_AUDIT_SERVICE)` + `vi.spyOn(auditService,'record')`，照 `presence-board-export.e2e-spec.ts:405-450`）：成功 PUT 记录 `report.daily.settings.update`，`resourceType:'report.daily_settings'`、`resourceId:'ent-default'`、`actorUserId` 为操作者、`metadata.changedFields` 只含变更字段且含 `deadlineTime`、无任何日报字段值；失败的 PUT（400/403/409）不增加成功审计。
- 权限矩阵（照 `presence-status-types.e2e-spec.ts` 的 `createUserWithPermissions` 助手建用户/角色，dataScopes 可 `[]`；**放在同一 app 的最后**或用独立 app 实例，避免 manage-only 的 PUT 改动污染前述默认值断言）：
  - view-only（`report:daily:view`）：GET 200；PUT 403；且 PUT 未改状态。
  - manage-only（`report:daily-settings:manage`）：GET 200（**无需 view**）；PUT 200；admin GET 能看到这次改动。
  - neither（空权限/仅 `report:daily:create`）：GET 403、PUT 403。
- 另：`/api/report/daily/me`、`/summary`、`/submissions` 等**不应存在**（尚未实现；不新建路由——被越界实现即打回；可不在 e2e 断言，但不要顺手加）。

#### 4.2.7 PG-gated 集成（`modules/report/api/src/db/postgres-report.repository.integration.spec.ts`；`describe.skipIf(process.env.RUN_POSTGRES_INTEGRATION !== 'true')`）

- `runReportMigrations()` 在测试库可重复执行（已应用则跳过）；空库后 `report` schema 有 9 张表 + `report.schema_migrations`（`information_schema.tables`）；`schema_migrations` 含 `0000_init_report.sql`；无任何 `report.*` 业务行被迁移插入（`daily_settings`/`daily_deadlines` 等 freshly created enterprise 0 行）。
- 约束/索引存在（`pg_indexes`/`information_schema.table_constraints` 或插入负例）：
  - `daily_settings`：`deadline_time='24:00'` 被 CHECK 拒；lead 0/721 被拒；`workdays '[1,1]'`、`[1,8]`、`["2026-02-30"]`、excluded/extra 同日 被 `daily_settings_calendar_arrays_valid` CHECK 拒；合法默认值可插入。
  - `daily_deadlines`：PK `(enterprise_id, report_date)` 唯一；重复 insert（ON CONFLICT DO NOTHING）不改旧行；`due_reminder_at > deadline_at` 被 CHECK 拒。
  - `daily_reports`：`(enterprise_id, report_date, subject_id)` 唯一（重复 23505）。
  - `daily_report_versions`：`(enterprise_id, report_id, version_no)` 与 `(enterprise_id, form_record_id)` 唯一；无 header 时插 version 违反 `daily_report_versions_report_fk`；`version_no=0`/`definition_revision=0` 被 CHECK 拒；**跨企业** report_id 的 FK 不匹配。
  - `daily_report_orphans`：`(enterprise_id, form_record_id)` 唯一；`status='bad'` 被 CHECK 拒。
  - `daily_submit_outbox`：`(enterprise_id, report_id, version_no)` 唯一；`audit_state/event_state='bad'`、`attempts=-1` 被 CHECK 拒。
  - `daily_rosters`：PK 幂等（重复 insert 唯一）；`daily_expected_members` 复合 FK 必须在父 roster 存在时才能插；`expected_count=-1` 被拒。
  - `reminder_dispatches`：`(enterprise_id, dedupe_key)` 唯一；`kind/status` 非法被 CHECK 拒；`attempts>=0`。
  - 索引名/列序存在：`daily_reports_enterprise_date_idx`、`daily_report_versions_enterprise_report_idx`、`daily_expected_members_department_idx`、`reminder_dispatches_lease_idx`、`daily_submit_outbox_repair_idx`（按 `pg_indexes.indexdef` 或 `pg_index` 查）。
  - **无跨 schema FK**：`information_schema.table_constraints` 里 `report` 的 FK 引用的 `table_schema` 只应是 `report`。
- Repository 读写（用随机 UUID 企业，afterAll 清理）：
  - `upsertDailySettings` 插入→读回（jsonb 数组/布尔/数值/unicode timezone 一致）；更新（`createdAt` 保留、`updatedAt` 变、数组替换）；`findDailySettings` 跨企业 `undefined`。
  - `insertDailyDeadlineIfAbsent` 首插/重复（旧行不被覆盖，`assert.equal` 全字段）；`findDailyDeadline` 跨企业 undefined；`hasAnyDailyDeadline` 按企业；`withTransaction` 回调抛错 → 回滚（写入不生效）；成功 → 提交；`lockDailySettings` 在事务内不报错。
  - **P2-3 并发不变量（两连接真并发，不能只测 `lockDailySettings` 不抛）**：预置 `daily_settings`（已配置、无 `daily_deadlines`）。连接 A 用 `withTransaction` → `lockDailySettings(ent)` → `insertDailyDeadlineIfAbsent(today 行)`（模拟并发 ensure）后**先不 COMMIT**；连接 B（第二个 Pool client / 第二个 repo·service 实例）调 `updateSettings` 请求改 `timezone`，应阻塞在 `lockDailySettings`（可轮询 `pg_locks`，或确认短延时内 B 未返回）。A COMMIT 后 B 继续 → **必须抛 409**（`ConflictException`）、`findDailySettings().timezone` 及全部字段保持原值、`daily_deadlines` 仍只有旧行。顺序单连接 409 用例继续保留。集成 spec 可显式 `new DailyReportSettingsService(repo, fakeClock, fakeAudit)` 走真实编排（不用 Nest DI）。
  - **P2-B 跨日时区并发（PG 两连接，与 §4.2.5 对称）**：clock 固定 `2026-10-05T16:30:00Z`（`Asia/Shanghai` today=`2026-10-06`、`America/New_York` today=`2026-10-05`）；用两个共享同一 PG 仓库的 service 实例并发跑 `Promise.all([resolveDeadlineForDate(), updateSettings({timezone:'America/New_York'})])`（无 date 版）与显式 date 版，并重复若干轮以覆盖两种获得锁的顺序。断言：
    - 无 date：若最终 settings.timezone 仍为 `Asia/Shanghai` → resolve 必须返回 `reportDate='2026-10-06'` 且 update 必须 409；若最终 settings.timezone=`America/New_York` → resolve 必须返回 `reportDate='2026-10-05'` 且其行 `timezone='America/New_York'`。**绝不允许**返回的 `reportDate` 与最终 settings 的锁内 today 不同，或 settings 新时区 + deadline 旧时区。
    - 显式 date：初始 `Asia/Shanghai`、`resolveDeadlineForDate('2026-10-06')` 与 PUT→`America/New_York` 并发 → 只允许 (a) 返回 `2026-10-06` 且 settings 未变/update 409，或 (b) resolve 400 `REPORT_DAILY_INVALID_DATE`（锁内 today 变为 10-05，原 date 变未来）且 settings 已改。反向（初始 `America/New_York`、显式 `2026-10-05`、PUT→`Asia/Shanghai`）→ 只允许 (a) 返回 `2026-10-05`，或 (b) resolve 409 `REPORT_DAILY_HISTORY_UNAVAILABLE`（该 date 变过去且无行；**不得补写**）；**不得返回另一天**。
    - 可与 P2-3 一样借 `pg_locks` 确认另一连接确在等待；若并发窗口未落入第二顺序，重复运行覆盖；两顺序都必须出现过（记录轮次）。
  - 时间戳/`date` 类型往返（**P2-1**）：`report_date` 读出严格等写入的 `YYYY-MM-DD` 字符串（如 `2026-10-05`），`timestamptz` 返回 ISO UTC；**在 `TZ=Asia/Shanghai` 下再跑/再断言一次仍不得少一天**（`report_date::text` 或 1082 type parser 生效的证据）；若用默认 Date 解析会出现 `2026-10-04`，必须红。
- 必须实际执行（`RUN_POSTGRES_INTEGRATION=true`）；skip 不算绿（§4.1）。

#### 4.2.8 seed 守护 / 回归

- `apps/platform-api/src/seeds/seed-data.spec.ts` 全绿（翻转 + 新断言）；`pnpm test` 全量（新增 contract/daily/repo 单测全被 glob 收集）。
- 旧 e2e：`pnpm test:e2e` 原 12 个文件 + 新 1 个全绿（scheduler.e2e-spec 仍断言两个 report job 未注册——M10-1 **不动** notification，别让 M10-4 的改动混进来）。
- **P1-1 翻转后的 manifest e2e**：`apps/platform-api/src/platform-api.e2e-spec.ts:324-350` 的 `lists module manifests...` 用例断言绿——`report` 出现在 active 列表、`status:'active'`、`apiPrefix:'/api/report'`、permissions 恰为 3 个日报 code（无 `report:weekly:*`）、`menus: []`；`approval` 仍不在列表（`not.toContain('approval')` 保留）。若旧断言未改，此用例必红（这是 P1-1 修复的验收点）。
- gateway 启动时 `ReportModule` 在 `PLATFORM_REPOSITORY_DRIVER=postgres` 的既有 PG e2e（`test:e2e:postgres`）不报错：`db:setup` 已建 report schema（CI / verify:full 前提）；report 模块不发起连接/查询（pool 懒连接）。若 `test:e2e:postgres` 因缺 `db:setup` 环境失败，按 runbook 补 `db:setup`，不改测试放宽。
- `pnpm lint` 对 report/api 的 Nx tag 生效（临时负例验证后删）；`pnpm typecheck`/`pnpm build` 通过（新包 `tsc --noEmit`）。
- `git diff --check` 无空白错误；`pnpm doc-refs` 通过。

### 4.3 假绿与证据（强制核查）

- [ ] `test:db` 的 report 集成 spec 在 `pnpm verify:full` 输出里是 **ran/passed**（非 `skipped`）；记录测试文件数/断言数（示例写进 verification-log）。
- [ ] `test:e2e` 输出文件数为 13（原 12 + 新 1），并真的跑了新 spec（不是 glob 假象）。
- [ ] in-memory e2e 的 `REPORT_REPOSITORY_DRIVER=memory`（或 `PLATFORM_REPOSITORY_DRIVER=memory`）确实生效并在 afterAll 恢复；fake clock 通过 `overrideProvider(REPORT_CLOCK)` 生效（不能用 `new Date()` 蒙）。
- [ ] `db:setup` 在空库日志有 `Applied report migration 0000_init_report.sql`；第二次幂等。
- [ ] seed 守护断言翻转确实红→绿（改前 `reportPlatformManifest.status==='disabled'`）；weekly 断言保留。
- [ ] **P1-1 漏改断言已翻**：`platform-api.e2e-spec.ts:349` 的 `not.toContain('report')` 已删，改 active / 3 个日报权限 / 无 weekly / menus `[]` 断言；`pnpm test:e2e` 绿。
- [ ] **P2-1 非 UTC 日期往返**：report 集成 spec 在 `TZ=Asia/Shanghai` 下真跑（不是仅 UTC）；记录结果且 `report_date` 未少一天。
- [ ] **P2-3 并发用例真跑**：两连接并发（A 持锁插 deadline → B 改时区 → A commit → B 409 且无字段变化）用例在 `test:db` 输出里 passed。
- [ ] **P2-A 内存事务互斥**：in-memory barrier 并发交错单测 passed——证明无锁会复现「settings 新 + deadline 旧」、有锁后第二个事务等待且最终只允许两种合法顺序（不是只断言 `lockDailySettings` 不抛）。
- [ ] **P2-B 锁内重算日期**：跨日时区并发用例（Asia/Shanghai ↔ America/New_York 双向，含显式 date 变体）在内存与 PG 均 passed；断言返回的 `deadline.reportDate` 等于锁内 today / 请求 date，无「settings 新时区 + deadline 旧时区」。
- [ ] `pnpm verify` 的 `check:repo`（evidence/doc-refs 等）全绿；verification-log 条目有 `Validation` 小节 + 命令/结果。
- [ ] 未提前实现 M10-2+ / UI（`git diff --stat` 对照 §3 清单）；未改 forms/presence/notification/platform 源码。
- [ ] security-reviewer 结论记录（通过项 + 任何修复）。

### 4.4 security-reviewer 核查表（合并前，逐条打勾）

按 §0.6 的 12 条：权限面与 seed；OR guard 矩阵；租户/入参白名单；敏感表字段与不暴露；Nx 例外与依赖边界；时区/日期 ICU 与不可信输入；配置门控/时区锁定/仅当日物化；事务与 advisory lock（含 P2-3 两连接并发用例）、in-memory async mutex（P2-A）与锁内重算 today（P2-B）；审计最小 metadata 与**审计失败 best-effort 缺口接受（D-9/P2-2）**；错误信封无内部信息；安全基线 §5.3/§16 同变更更新且端口扩面明确留待 M10-4；范围未越界。另核：所有构造注入显式 `@Inject`（esbuild 陷阱）不导致 500；`REPORT_CLOCK` 只在服务端；`report.daily.settings.update` 不落字段值；P1-1 的 `platform-api.e2e-spec.ts` 翻转已改且绿；`null` 不被 DTO 当缺省。

## 5. 退出标准

- [ ] **contract**：§2.1 的 DTO / errors / events / permissions / manifest 全部落地并导出；`reportPlatformManifest` 为 `active` 且只含 3 个日报权限；`reportManifest` 存在（menus/routes 空）；weekly 权限/事件常量保留且不进 active manifest。
- [ ] **seed**：`db:setup` 后 admin 自动拥有 3 个日报权限（`grantRolePermissions` 不改）；`report:weekly:*` 不在 `platformSeedPermissions`；`seed-data.spec.ts` 翻转通过（保留派生精确清单，不硬编码）；**P1-1**：`platform-api.e2e-spec.ts` 的 module-manifests 断言已翻转为 report `active` / 3 日报权限 / 无 weekly / `menus:[]` 且绿（`approval` 仍不返回）。
- [ ] **模块装配**：`modules/report/api` 新包可 typecheck/lint/build；`ReportModule` 已进 `GatewayModule`；`@work/report-api` path/gateway 依赖/lockfile 更新；`eslint.config.mjs` 只做 `scope:report → scope:platform` 唯一例外且负例可验证；无其他模块 import。
- [ ] **schema**：`0000_init_report.sql` 建 9 张业务表 + helper（D-7）+ 全部唯一/FK/CHECK/索引（§2.3 名称冻结）；`runReportMigrations()` 建 `report.schema_migrations`；`db:migrate:report` 与 `db:setup` 顺序（notification 之后、seed 之前）；重跑幂等；**迁移不 seed 任何业务行**；无跨 schema FK。
- [ ] **repo/UoW**：in-memory 与 postgres 双实现实现 §2.4 的 settings/deadline 方法且行为一致；`withTransaction`/`lockDailySettings` 正确；PG 集成 spec 真跑（非 skip）通过；`test:db` 脚本含 report 文件；**P2-1** `report_date` 以 `text` 往返且在 `TZ=Asia/Shanghai` 下不少一天；**P2-3** 两连接并发（A 持锁插 deadline → B 改时区 → A commit → B 409 且无字段变化）用例真跑通过；**P2-A** in-memory `withTransaction` 以 async mutex 串行化（barrier 交错单测证明，不是 `work(this)` 直通）；**P2-B** 跨日时区并发在 PG 与内存都只有两种合法顺序且 `deadline.reportDate` 与锁内 today/请求 date 一致。
- [ ] **时间与工作日**：§2.5 的纯函数（`Intl`/ICU compatibility）与时区校验落地；America/New_York DST 边界/23h/25h/due clamp/工作日优先级断言全绿；不依赖机器本地时区。
- [ ] **settings API**：`GET/PUT /api/report/daily/settings` 落地（`@Controller('report/daily')`）；GET 用 `ReportDailySettingsReadGuard`（view OR manage）且无 `@RequirePermissions`；PUT manage；未配置 GET 200 `configured:false` 默认值不落库；首次 PUT 必须带合法 IANA timezone、创建行且不物化；未配置不写 `daily_deadlines`；仅当前业务日 ensure（`ensureCurrentDayDeadline`）且幂等；时区冻结（有日行 → 409，不改字段）、时区不变改 deadline/lead 先按旧设置固化今日、同请求 tz+deadline 不按旧设置物化、仅改开关/工作日/例外不触发固化；语义校验 400 `REPORT_DAILY_SETTINGS_INVALID`；**P1-2**：DTO 用 `@ValidateIf(value !== undefined)`，任意字段 `null` → 400 且不落库/不当缺省；错误信封/traceId 正常。
- [ ] **审计**：每次有变更的 PUT 一条 `report.daily.settings.update`（changedFields/before/after 最小 metadata）；首建/更新都写；no-op / 400 / 403 不写成功审计；**审计写失败按 D-9（P2-2）**：catch + 结构化 ERROR 日志、仍返回 200、缺口显式接受（不重试/不建 outbox），不得 500、不得静默吞掉。
- [ ] **日期读规则**：`resolveDeadlineForDate`（D-14）落地并有单测：未配置 409 优先、today ensure、过去有行只读返回、过去无行 409 `REPORT_DAILY_HISTORY_UNAVAILABLE`（不补写）、未来/非法日期 400；**整个「拿锁 → 读 settings → 算 today → 校验/ensure」在同一 `withTransaction`+`lockDailySettings` 内、基于锁内 settings 重算 today**（§2.6/§4.2.5/§4.2.7 并发用例通过）；M10-2/3 端点直接复用。
- [ ] **测试**：§4.2 全部断言覆盖；`pnpm verify` 全绿；`pnpm verify:full` 在真 PG 上全绿（report 集成 spec 实际执行，计数写入 verification-log）；**另在 `TZ=Asia/Shanghai` 跑 report 集成 spec 记录 P2-1 证据**；`db:setup` clean 证据；`pnpm doc-refs`、`git diff --check` 通过；必要时 `docker:build`。
- [ ] **文档**：§7 全部更新；`security-baseline` 同变更更新并通过 **security-reviewer**（§4.4 逐条）；无未关闭 High/Major。
- [ ] **范围**：只改 §3 清单；未实现 M10-2+ 功能/UI；`report:weekly` 未激活；forms/presence/notification/platform-contract 未动（除 seed spec 与 platform-api.e2e-spec.ts 的断言翻转）；未顺手修 M9 follow-up。
- [ ] **提交**：分支 `feat/m10-1-report-foundation`；Conventional Commits；PR 贴 §4 命令结果/计数与 security-reviewer 结论；不 commit 构建产物/密钥。

## 6. 必须保持不变（避免越界）

- `modules/forms/**` 一字不动（`slots.ts`、`forms.service.ts` 的 `onPersisted` 是 **M10-2**）；`forms:report-definition:*` 与 `report.daily` 槽位现状（`slots.ts:36-47`）不变。
- `modules/presence/**`、`modules/notification/**` 一字不动（job cron/defaults、schedule_config 迁移/in-memory 默认、tick 全是 **M10-4**）；`report.weekly.submitted` 不发布。
- `packages/platform-contract/**` 不动（**不加** `listActiveEnterpriseIds`；那是 M10-4/端口扩面）；`packages/nest-common/**` 不动（`PermissionGuard` 的 ALL 语义不改、`PlatformAuthGuard` 不改）。
- `apps/platform-api` 仅改 `seed-data.spec.ts` 与 `platform-api.e2e-spec.ts`（后者只改 module-manifests 断言，见 §2.7）；不改 `seed-data.ts`/`seed-platform.ts` 的授权逻辑、不改任何 repository/scope/rbac/auth/audit 源码、不加 platform 迁移。
- 既有 `report:weekly:create`/`report:weekly:view` 常量与 weekly 事件常量保留（不能删）；`approvalPlatformManifest` 仍 disabled。
- 不建 `modules/report/web`、不改 `apps/workbench-shell`、不注册 report web 模块、不加 `@work/report-web` path、`reportPlatformManifest.menus` 保持 `[]`。
- `drizzle.config.ts`、`apps/platform-api/src/db/migrations/**`、任何既有迁移文件、`db:generate` 产物不动；不把 report 表塞进 platform/forms 迁移。
- 不新增第三方依赖、不改 lockfile 之外的包版本（新 workspace importer 除外）；不改 CI/vitest 配置。
- 不 seed 默认 settings/默认日报定义/非管理员角色；不懒创建 `daily_settings`（未配置 = 无行）；不 seed `daily_deadlines`。
- 不修复 M9 既有 follow-up（`getBoard`/`listActiveRecords` 缺省态、`cancelRecord` 企业过滤、`remark` 上限等）——仅在 §7 引用/登记。
- 不改 `docs/rfc/m10-daily-report.md`（Accepted 结论不回改）；任务包不新增产品规则。

## 7. 完成后更新文档（按 RFC §15 的文档影响裁剪到 M10-1）

> 代码与文档同 PR；`docs/verification-log.md` 按时间点追加、不追改历史；`docs/rfc/**` 不改。

1. **`docs/security-baseline.md`（同变更，必须）**：
   - **§5.3**（`:222-294` 末尾追加 M10-1 段落）：`report` 数据类型早存在、本切片不新增/不改 scope 模型；新增权限点 `report:daily:view` / `report:daily-settings:manage`；`GET /api/report/daily/settings` 的 route-local **view OR settings-manage**（manage-only 可读）、`PUT` 仅 manage，**不改全局 ALL guard**；`daily_settings` 无 seed/无懒创建（无行=未配置；未配置 GET `configured:false` 建议不落库；首次 PUT 必须合法 IANA timezone）；`daily_deadlines` 仅当前业务日 ensure/物化、过去无行不猜、时区锁定（有任一日行后改 409）；
   - 新增敏感数据面（表/字段）：`report.daily_settings`（配置）、`daily_deadlines`（截止/提醒时刻）、`daily_reports`/`daily_report_versions`（索引/指针，**不含字段值**）、`daily_report_orphans`（无字段值、无用户 API）、`daily_submit_outbox`（无字段值、无用户 API）、`daily_rosters`/`daily_expected_members`（应报名单快照含姓名/工号/部门/负责人——敏感，M10-3 才写/读）、`reminder_dispatches`（去重/租约账本）；`report` 不建跨 schema FK、不读他模块 schema；本切片仅开放 settings 端点、不开放日报数据读 API；
   - `report.daily.settings.update` 审计最小 metadata（changedFields/before/after）；无字段值进日志/事件/通知；
   - 明确 **`listActiveEnterpriseIds` 端口扩面不在 M10-1**，将按 §16 在 M10-4 同变更补；`report` scope 汇总/HR 口径的完整条款按 RFC §15 留待 M10-2/3 补（本切片不声称已做）。
   - **§16**（`:572-589` 末尾追加 M10-1 评估）：本切片触发「新增敏感数据字段 + 权限点」→ 上面的 §5.3 更新即本切片交付项，**需 security-reviewer**；未调整数据范围模型/无新平台端口/无新 ADR/RFC；`listActiveEnterpriseIds`（D11）在 M10-4 同变更评估与更新。
2. **`docs/architecture.md`**：§4 `:229-230` 的 `report.work_reports` / `report.report_summaries` 占位**替换为** M10-1 的 9 张 `report.*` 表（`daily_settings` / `daily_deadlines` / `daily_reports` / `daily_report_versions` / `daily_report_orphans` / `daily_submit_outbox` / `daily_rosters` / `daily_expected_members` / `reminder_dispatches`）；补一段：`report` 模块 = contract + api（M10-1）、`report.schema_migrations`/`db:migrate:report`、settings GET/PUT 与 `ReportDailySettingsReadGuard`、显式配置门控/仅当前日物化/时区锁定/UTC 存储+业务时区 resolver（DST compatible）的现状；§5 补 `report.daily.submitted` 事件契约（**已定义，M10-2 才发布**）；不要声称已实现 submit/summary/roster/adapter/reminder（M10-2/3/4）。
3. **`docs/module-contract.md`**：§3 权限清单（`:75-95`）加 `report:daily:view`、`report:daily-settings:manage`（daily:create 保留）；§4 事件（`:97-111`）加 `report.daily.submitted` 及最小 payload；§5 API（`:116-168`）加 `GET/PUT /api/report/daily/settings` 与说明（未配置 200 configured:false；PUT 局部合并；`report` 其余端点属 M10-2/3）；补 report 段：settings 读 OR guard（route-local，`report:daily:view` OR `report:daily-settings:manage`）、PUT manage、错误码 `REPORT_DAILY_SETTINGS_INVALID`/409 `HTTP_409`、`reportErrorCodes` 常量、`report` 的 Nx 唯一例外（`scope:report→scope:platform` 仅 PlatformModule 注入端口）、report 不 import 其他业务模块、`reportManifest`（M10-1 空 menus/routes，M10-5 填）。
4. **`docs/foundation-progress.md`**：§1 总览 M10 行 `Pending → In Progress`（写明 M10-0 Accepted `96c9406`；M10-1 已交付/待 PR 期间为 In Progress；M9 已 `Done`（`da8b34d`））；§6 新增 **§6.7 M10 日报切片表**（M10-0 Done、M10-1 Done（本 PR 后）、M10-2..7 Pending，附 verification-log 锚点）；更新 §6 当前下一步/2026-10-05 拍板段（M9-5 已关闭 → M10-1 完成 → 下一棒 M10-2）；§7.6 `:421` 的 M9 `is_default` follow-up 保持 Pending 并注明「M10-1 未修，M10-3 新只读方法必须显式过滤」（不要悄悄关闭它）；如需登记本切片新 follow-up（例如 Q-1..Q-6 已确认口径、**P2-2 的 settings 审计失败 best-effort 缺口（接受 residual，非阻塞）**、settings 无 outbox 等）放 §7 相应表。
5. **`docs/doc-index.md`**：§7 `:225-270` 加「M10-1 日报后端骨架与数据地基任务包」行（指向本文；已合并后写 PR/commit 状态）；§2 阅读路径按 RFC §15 加 **M10 日报**入口（2.12）指向 RFC + 本任务包（如 M10-0 尚未加）；不改 RFC 条目（`:263` 已存在；`:262` 是 M9-5 任务包行）。
6. **`docs/verification-log.md`**：追加 `### M10-1 Daily Report Foundation`（含 `Validation` 小节：§4.1 实际命令 + 结果/测试数/文件数 5→6、12→13；§4.2 断言矩阵结论；安全评审结论；docs 更新清单）。不追改历史。
7. **`docs/deployment.md`**：`:97` 的 `db:setup` 链说明加 report（platform → presence → files → forms → notification → **report** → seed）；补「M10-1 新增 `pnpm db:migrate:report`，`report.schema_migrations`；无新服务/容器；新权限随 seed 授予 admin（仅 admin；其它角色由管理员配置）；`daily_settings` 无 seed，首次由管理员 PUT 配置」；提及 `docs/runbooks` 无需新 runbook（M10-7 再评估 `daily-report-smoke.md`）。
8. **不必改**：`docs/product-requirements.md`、`docs/foundation-blueprint.md`、`docs/rfc/m9-presence-v2.md`、`docs/rfc/m10-daily-report.md`、`docs/module-contract` 之外的旧 RFC。`docs/doc-index.md` 的 §5 审查规则要求本次安全/架构/权限/schema 变更走文档评审——在 PR/评审记录中体现。

## 8. 提交规范

- 分支：`feat/m10-1-report-foundation`（从 M9-5 合并后的 `main` 切；不基于本任务包分支改代码）。
- Conventional Commits（可拆 2–4 个提交；每个可独立 typecheck/test 更好）：
  - `feat(report): add daily report contract DTOs, permissions and active manifest`
  - `feat(report): add report schema migration, repositories and settings API`
  - `test(report): cover settings guard, timezone resolver and postgres repository`
  - `docs(m10): record M10-1 delivery and update security baseline`
- 提交内容：代码 + `pnpm-lock.yaml` 的 importer 变更 + 测试 + 同 PR 文档（security-baseline 等）；不提交 `node_modules` / `.env` / 构建产物 / 临时负例文件；`git diff --check` 干净。
- PR 描述必须贴：§4.1 命令与结果计数（`verify`、`verify:full` 的 report 集成 spec 真跑数字、test:db 5→6 / test:e2e 12→13、`db:setup` clean 日志、`docker:build` 或 CI 兜底说明）、§4.2 断言摘要、§4.3 假绿核查、§4.4 security-reviewer 结论，以及 §0.4 的 Q-1 ～ Q-6 **已确认（2026-12-19）** 口径已按本任务包执行（若实现中确需偏离，先回报 lead 并更新本文）。
