# RFC: M10 日报（M10-0）

## 状态

**Accepted（2026-12-19）**（P-1 ～ P-15 已按推荐口径拍板；两轮独立评审通过）｜ 起草 2026-12-19 ｜ 依据 `docs/product-requirements.md` §2、§3、§4.6、§7、§8，`docs/adr/0005-product-replan-roadmap.md`，`docs/adr/0006-vnext-roadmap.md`，`docs/rfc/m9-presence-v2.md`，`docs/rfc/m6-dynamic-forms-file-storage.md`，`docs/rfc/m7-notification-scheduler.md`，`docs/rfc/m5-roles-permissions-admin.md`

> **拍板记录（2026-12-19）**：产品负责人确认 **P-1 ～ P-15 全部采用 §17 推荐口径（不是备选）**，无遗留未决项。关键接受版本：**P-2** 一份 header + 多版本，允许当天多次修订（含截止后，标 `is_late`）、不补报其他日期；**P-4** 企业业务时区**默认/建议 `Asia/Shanghai`**（首次 PUT 可选任意合法 IANA；尚无 `daily_deadlines` 行前可改）、默认 `deadlineTime=18:00`、`due_reminder_lead_minutes=30`（1–720）、两个 report job **每 1 分钟 tick `* * * * *`**，并接受 P-4 的显式时区配置门控、lead 下界、DST `compatible` resolver 等全项；**P-15** 按业务时区周一至周五应报、节假日/调休由 `workdays` + `excludedDates`/`extraWorkdays` 例外表维护。其余 P-1/P-3/P-5–P-14 均按 §17 推荐口径；逐项决定见 §17。本记录是拍板结果，本 RFC 已于 2026-12-19 经两轮独立评审通过并转 **Accepted**。

> **依赖与启动条件**：依赖 M6（forms 定义/记录/快照、`report.daily` 槽位）、M7（站内通知 + 调度）与 M9-5（关闭 M9）。`docs/foundation-progress.md` 记录 2026-10-05 产品负责人拍板：**M9-5 关闭 M9 后进入 M10 日报**（ADR-0005 的既定顺序；ADR-0006 明写 M9 → M10 → M11 不动）。本 RFC 起草**不**代表 M9 已退出；在 M9-5 关闭 M9 前不启动 M10 实现。
>
> **阅读约定**沿用需求文档：每项能力标 **【本期做】/【预留】/【不做(vNext)】**。本 RFC 的新增表、权限码、端口、端点、文件名除特别注明"已存在"外，均为**本 RFC 的提议、尚未存在**；不表示已实现。
>
> **拍板结果速览（2026-12-19，均按推荐口径；完整口径、备选与影响见 §17）**：P-1 板块/字段结构 · P-2 每天一份与修订/迟交/补报 · P-3 应报名单快照时点 · P-4 截止时间/时区/调度粒度 · P-5 提醒规则与"交齐"定义 · P-6 汇总"在岗"派生数据的授权 · P-7 权限点拆分 · P-8 HR 默认不看如何配置 · P-9 交齐提醒额外接收人配置位置 · P-10 默认日报模板与空定义行为 · P-11 字段类型与附件范围 · P-12 是否做导出 · P-13 汇总正文呈现方式 · P-14 离职/转出员工历史可见性 · P-15 应报日期（工作日/节假日）口径。
>
> 首轮 + 第二轮独立评审与产品负责人逐项拍板均已完成（2026-12-19），本 RFC 转为 **Accepted**。M10 实施按依赖条件（M9-5 关闭 M9）启动，随后按 §13 开 M10-1 任务包。
>
> **第 11 稿（2026-12-19）**：第二轮独立评审通过（3 条 P1/3 条 P2 已修订并复核），状态由 Proposed 转 **Accepted**。
>
> **修订记录（2026-12-19，第 2 稿）**：按首轮独立评审意见修订——时区改为由 P-4 决定（现已拍板默认/建议 `Asia/Shanghai`，租户可配置合法 IANA）；HR 保留员工基线（默认只看本人，不看他人）；提醒触发改为 `daily_deadlines`/`due_reminder_at` 确定性方案（lead 1–4/720、跨零点、tick 抖动/迟到）；新增 `daily_deadlines` 统一"当日死线"，改设置只对下一应报日生效；in-memory 调度默认列为必改；presence 新读方法显式按 `is_default` 排除缺省态（含历史缺省记录）并登记 M9 看板 follow-up；DTO 补 `currentIsLate` 与 `lateRevisions`；counts 与 `snapshot.expectedCount` 口径分离；不支持字段改为后端白名单拒绝；Nx 例外表述收紧为"仅 import `PlatformModule` 注入平台端口"。
>
> **修订记录（2026-12-19，第 3 稿）**：按 Codex 自动审查 P2 意见修订——① 懒物化 `daily_deadlines` **仅限当前业务日**；过去日期无持久化 deadline 行返回 409 `REPORT_DAILY_HISTORY_UNAVAILABLE`（不按当前设置回推），调度只对已有行的昨天回溯；② 提交并发改为 `pg_advisory_xact_lock` 后检查/创建 header + 唯一键冲突有界重试为下一版本；新增 `report.daily_report_orphans` 孤儿台账、`report.daily.submit.orphaned` 审计告警、不自动重挂策略与并发/孤儿测试断言（两并发首次提交最终 1 header + 2 versions，无孤儿、无 500）。业务表由 7 增至 8。
>
> **修订记录（2026-12-19，第 4 稿）**：按 Codex 复审 P2 意见修订——补充 forms 落库后审计/事件失败（`FormsService.createRecord` 在 `saveRecord` 后才 await audit/publish）导致拿不到 `recordId` 的恢复方案：在 forms service 增加**可选** `onPersisted` 回调（落库提交后、审计/事件前回调最小 receipt；不改 HTTP/schema，不改变 audit→event 语义）；report 适配器借回调捕获 `formRecordId`，`createRecord` reject 时仍能精确写 `daily_report_orphans`（reason 为 `report_persist_failed` 或 `forms_post_persist_failed`；第 5 稿把 audit/event 两阶段合并）。明确失败时序、可重试/幂等边界、孤儿识别不靠扫描、测试/安全评审与 forms 改动归属 M10-2。
>
> **修订记录（2026-12-19，第 5 稿）**：按 Codex 最后一条 P2 意见修订——**不**再使用按 audit/event 阶段拆分的两个 reason（`FormsService.createRecord` 原样抛错、没有 stage 标记，无法可靠实现）；统一合并为单一 **`forms_post_persist_failed`**。audit/event 失败的阶段细节只保留在原始错误日志中，不写 orphan `reason` / 审计 metadata，也不新增 stage 字段；forms 的 audit→event 顺序与失败抛错语义不变。测试同步改为两种故障注入都断言同一 reason；§5.2/§10/§12/§14/D14 及相关说明一致更新。
>
> **修订记录（2026-12-19，第 6 稿）**：按 Codex 复审最后两条 P2 意见修订——① **首次物化门控在显式时区配置之后**：`daily_settings` 只由管理员首次 PUT（必须带合法 IANA `timezone`）创建（行存在=已配置）；未配置时 GET settings 返回 200 `configured:false` + 建议值不落库、scheduler 跳过整企业、读写接口 409 `REPORT_DAILY_SETTINGS_NOT_CONFIGURED`；首次 PUT 不物化 `daily_deadlines`，首个 tick/读/提交按所选时区物化；尚无 deadline 行前 timezone 可改，有行后改 409（D15）。② **提醒 claim 加 lease 回收**：`reminder_dispatches` 增 `claimed_at`/`lease_expires_at`/`attempts`，pending 过期可由条件 UPDATE 抢占重发、抢占后重验候选、失败置 lease 过期；明示 **at-least-once、可能重复通知**（不承诺 exactly-once），并新增 `report.daily.reminder.reclaimed` 审计与崩溃/租约/并发测试（D16）。
>
> **修订记录（2026-12-19，第 7 稿）**：按 Codex 复审三条 P2 意见修订——① **日末提醒可达/可恢复**：两个 report job 改为每 1 分钟 tick（`* * * * *`；lead 最小 1 = tick 间隔），新 due 仍在当天窗口，但已 claim 的 pending 可在 `deadline_at+24h` grace 内跨日恢复（next business day tick 可重抢，仅重验 D 日仍无版本、不按次日重算在岗）；new completed 可到 grace；23:59+lead 1 用例、租约过期/宕机/跨日窗口与测试补齐（D16/§5.6）。② **settings 读权限**：`GET /settings` 对 `report:daily:view` OR `report:daily-settings:manage` 放行，使用 report 本地 route-local `ReportDailySettingsReadGuard`、不改全局 `PermissionGuard` 的 ALL 语义；PUT 仍 manage（D18/§7.1）。③ **commit 后 audit/event 失败**：提交成功点=report 事务提交；新增同事务 `report.daily_submit_outbox`（业务表 8→9），提交后立即 201 + best-effort dispatch，失败由 tick `repairOutbox` 重试；**at-least-once、可能重复 audit/event、不承诺必达/exactly-once**，attempts>=3 告警（D17/§5.2/§9–§14）。
>
> **修订记录（2026-12-19，第 8 稿）**：按 Codex 最后一条 DST 边界 P2 修订——`deadline_time`、`day_start/day_end` 与 `report_date` 日界统一用 IANA tzdb 的 `compatible` resolver：**spring-forward gap 顺延 gap 长度取跳变后的有效 instant**（`America/New_York` 2026-03-08 02:30 → 03:30 EDT = 07:30Z，不拒绝、不钳 03:00）；**fall-back overlap 取较早 instant**（2026-11-01 01:30 → 01:30 EDT = 05:30Z，不是 06:30Z EST）。日界由同一 resolver 求 `boundary(D)`，日长可为 **23h/25h** 不假设 24h；`report_date` 按 tz 本地日历日；`due_reminder_at`/`is_late` 用解析后的 instant；`grace_end_at(D)=deadline_at(D)+24h` 是绝对 24h、不受 DST 影响。同步 §5.3、§5.6、§12、§14、D15、P-4 并加 `America/New_York` 2026-03-08 / 2026-11-01 ICU 测试；实现用 `Intl.DateTimeFormat`/Temporal/polyfill，不手算 DST。
>
> **修订记录（2026-12-19，第 9 稿）**：记录产品负责人 2026-12-19 对 **P-1 ～ P-15 全部按推荐口径**的拍板结果（文首"拍板记录"）；状态改为 **Proposed（待第二轮独立评审）**，尚未 Accepted；§17 改为"已拍板问题清单"并把"推荐口径"列改为"决定（按推荐口径）"；清理正文中已过期的未决措辞，P-4 默认/建议 `Asia/Shanghai`、18:00、30 分钟、1 分钟 tick，P-15 的工作日/例外表已定为实施口径。
>
> **修订记录（2026-12-19，第 10 稿）**：按第二轮独立评审 3 条 P1 + 3 条 P2 修订——① **P-15 工作日口径落到流程**：新增 `isScheduledWorkday(D)`（`workdays` + `excludedDates`/`extraWorkdays`，业务时区本地日），非应报日 expected 全 false、不写 `daily_rosters`/`expected_members`、不新建 due/completed、也不做 grace 恢复（已有 pending 删除不发送），但**仍 ensure `daily_deadlines`、可提交**；`DailyReportSettingsDto`/PUT/设置页同步加入 `workdays`/`excludedDates`/`extraWorkdays`，补 §12/§14 周末/节假日/调休验收。② **PUT 同时改 timezone+deadline 的顺序**：timezone 变更且尚无任何日行时不按旧设置物化，按新时区+新值保存/随后物化；仅 timezone 不变才先固化当日；有日行改 timezone 409；补边界/合并保存测试。③ **时区默认值与可配置性**：P-4 改为**默认/建议 `Asia/Shanghai`，首次 PUT 可选任意合法 IANA、首个 `daily_deadlines` 行前可改**（非固定值），恢复 Asia/Tokyo、America/New_York 用例一致性。④ **每分 tick 第三处默认值**：`report-reminder.jobs.ts` 两个 `getDefinition().defaultCron` 与 `scheduler-bootstrap.service.ts` 缺行兜底一并改/断言 `* * * * *`。⑤ 未决措辞收口为单值：`REPORT_DAILY_FORM_NOT_CONFIGURED` 取 409、`roster.freeze` 为系统审计、forms 类型定义位置与 `onPersisted` 钩子形式、P-13 备选措辞；`FormActorContext` 字段改 `permissionCodes`；P-5 重复通知改为 at-least-once 可多次（非"可能一次"）。

## 1. 背景与目标

M10 日报把 M6（动态表单）、M7（通知 + 调度）、M5/M8（按数据类型的数据范围 + 人员/组织）、M9（在岗缺省态 + 名册反转）同时拉进真实负载（`docs/foundation-progress.md` §6 的 2026-10-05 决策理由）。M9 已经交付了"看板 = 实时名册 × 在岗缺省态"的范式，M10 必须**复用而不是重造**。

目标：

1. **自定义日报表单【本期做】**：日报的板块/字段由 forms `report.daily` 槽位配置（该槽位在 M6/M9 已注册为 `active / append / dataType: report`）；有"自定义日报表单"功能权限者通过 forms 既有定义 API 配置字段，不重造 forms 引擎（仅 §5.2 的持久化回执小改动）。
2. **个人日报填报与修订【本期做】**：员工每天填写一份本人日报；服务端以企业业务时区（P-4 已拍板：默认/建议 `Asia/Shanghai`，租户首次 PUT 可选任意合法 IANA）的日历日归属；每次提交生成一条新的 forms append 记录（快照存值）并保留版本指针，一人一天只有一份"当前日报"。
3. **应报判定【本期做】**：应报 = 在岗（无活跃的非缺省在位记录）；复用 presence 名册 + 缺省态判定，不另造一套在位数据；截止时点冻结应报名单快照。
4. **汇总页【本期做】**：管理者按 `report` 数据范围看到"范围内今天的成员 → 是否在岗/是否应报 → 哪些人已报/未报 → 各人报了什么（点击查看）"。
5. **未提交 / 交齐提醒【本期做】**：可配置截止时间；截止前提醒未交者本人，截止后按冻结名单判断交齐并提醒负责人（HR 等额外角色视配置）；接入 M7 的调度与站内通知，去重 + 租约回收（at-least-once，可能重复，见 §5.6）。

M10 的退出标准（`docs/foundation-blueprint.md` M10）："数据范围对员工、负责人可验证；提醒可触发。"

## 2. 非目标

- **不做周报**：`report.weekly` 槽位保持 `reserved`，`report:weekly:create` / `report:weekly:view` 先不进 active manifest、不 seed；只保留 contract 常量与 `report.weekly.submitted` 事件名。【预留】
- **不做 git-diff / 版本对比视图**：本期只把每次提交作为新版本保留（forms append + 快照存值），为未来对比留数据，不提供 diff 计算、UI 或 API。【不做(vNext)】
- **不做导出**（Excel/PDF）：**P-12 已拍板不纳入 M10**（产品 §4.6 未列）；"导出不单设权限、跟随查看范围"的原则保留，如未来做另案纳入。【不做】
- **不重造表单引擎**：不新建字段/记录表，不改 forms schema，不新增 forms 通用 `POST /forms/records` append 接口（M9-2 已明确预留不做）；日报写入只经既有 `FormsService.createRecord`（append）与 `getRecordById`，读取过 forms 的记录门。
- **不新建数据范围类型**：复用既有 `report` 数据类型与 `PlatformScopeService` / `matchesScope`；不新增 HR 专属权限、不 seed 非管理员角色。
- **不把 presence 数据并入 report schema**：不复制/重建在位状态判定，不读 `presence.*`；只在截止时点经 per-report 的出站只读端口询问"哪些候选人在岗"。
- **不做审批联动**（M11）、不做外部 IM/邮件投递（vNext）；只用站内通知 + 既有 SSE 信号，不新增通知渠道。
- **不做通用规则引擎 / 任意接收人表达式**：提醒接收人只有固定角色（本人 / 部门负责人）加"配置的角色 code 集合"。
- **不做文件/图片/人员选择器字段的完整填报与附件下载**（P-11 已拍板）：日报 web 本期只支持轻字段；如产品要求附件，须另立授权下载代理并过安全评审。
- **不做历史日期补报/选日期填报、代理填报**（P-2 已拍板）：只由本人在当天（业务时区，P-4）提交。
- **不做多副本调度协调**：延续 M7 的进程内单实例 best-effort 调度；多副本锁/leader 选举留给 M12 的调度基建。

## 3. 现状盘点（2026-12-19 在分支 `docs/m10-0-daily-report-rfc` 读代码核实）

> 只记录与本 RFC 直接相关的既有事实；未实现的东西不写成现状。

| 现状 | 核实结果（文件/接口） | 对 M10 的含义 |
| --- | --- | --- |
| report contract 骨架 | `modules/report/contract/src/permissions.ts` 只有 `report:daily:create`、`report:weekly:create`、`report:weekly:view`；`events.ts` 只有 `report.weekly.submitted`；`platform-manifest.ts` 的 `status: 'disabled'`、`apiPrefix: '/api/report'`、`webEntry: '/report'`、`menus: []`；没有 DTO、ports、前端 `manifest.ts`。`modules/report/api` 与 `modules/report/web` 尚不存在。 | M10 必须补齐 contract（DTO/事件/权限/端口）、新建 api 与 web；**未激活前 report 权限不会被 seed**。 |
| report 权限当前未 seed | `apps/platform-api/src/seeds/seed-data.ts` 只从 `status === 'active'` 的 manifest 派生 `platformSeedPermissions`；`seed-data.spec.ts` 断言 `reportPlatformManifest.status === 'disabled'`，并断言 `report:weekly:view` **不**在 seed。 | M10 激活 manifest 时**必须**同步改这两个守护断言（disabled → active、weekly 仍不 seed），并只把日报权限放进 active manifest；否则会出现"死权限"或 CI 红。 |
| forms `report.daily` 槽位 | `modules/forms/contract/src/slots.ts`：`report.daily` 已 `active`、`ownerModule: 'report'`、`cardinality: 'append'`、`dataType: 'report'`、`subjectType: 'employee'`、权限 `forms:report-definition:{view,manage}`；`report.weekly` 仍是 `reserved`。`modules/forms/contract/src/permissions.ts` 与 `formsPlatformManifest` 已把 `forms:report-definition:{view,manage}` 注册并 seed（`seed-data.spec.ts` 断言包含）。 | 定义配置**不需要**新增 report 权限或改 forms：复用 forms 既有 `GET/PUT /api/forms/definitions/report.daily` 及 `forms:report-definition:*`。M10 只需一个可操作这两组端点的 web 配置页。 |
| forms 记录引擎 | `modules/forms/api/src/forms/forms.service.ts`：`createRecord` 要求 `forms:record:submit`、活跃槽位、`subjectType` 匹配、经 `loadAuthorizedSubject(..., slot.dataType)` 的 subject 范围门、definition revision 一致；`getRecordById` 要求 `forms:record:view` 并经 `slot.dataType` 范围门。记录值带 `fieldLabelSnapshot / fieldTypeSnapshot / displaySnapshot`。**注意时序**：`createRecord` 先 `saveRecord` 落库成功，随后才 `await auditService.record` 与 `await eventBus.publish`；后置失败会 reject 而调用方拿不到 recordId。`modules/forms/api/src/forms/forms-record.controller.ts` 的 HTTP 面只有 `GET by-id/:recordId`、`GET/PUT :slotKey/subjects/:subjectId`（后者硬编码 `profile.employee` 单例），**没有**通用 append POST。 | 日报写入只经既有 `FormsService.createRecord`（append）与 `getRecordById`；**不改 forms schema/HTTP**，仅 M10-2 为 `createRecord` 增加可选 `onPersisted` 回调（§5.2/§13）以拿到落库后、审计/事件失败前的 recordId；其余 forms 代码不变。定义配置走 forms HTTP；日报 submission API 由 report 封装。 |
| 数据范围 | `packages/platform-contract/src/scope.ts`：`PlatformDataType = 'profile' \| 'presence' \| 'report'`；`PLATFORM_DATA_TYPES` 含 `report`。`apps/platform-api/src/scope/platform-scope.service.ts`：`resolveScope(user, dataType)` 取该类型最宽范围，**缺失/空数组/custom 均降级 `self`**；`matchesScope` 按实时 `departmentId`。`seed-platform.ts` 为 admin 写了 `profile/presence/report` 三个 `company` 范围；`docs/rfc/m5-roles-permissions-admin.md` §5.6 明确**只 seed 系统管理员**，其余角色由管理员在 UI 创建。 | `report` 数据类型已经存在，**不新增**；"员工=本人"就是缺省 self；HR 默认"不看他人"不等于"没有报表权限"：HR 仍保留员工基线（`report:daily:view`/`create` 等 + self 范围，能看本人），只是**不配置 report=company**；看他人需再加 `forms:record:view` 并把 report 设为 company。配置方式、多角色取最宽的影响写 §7。 |
| platform 读端口 | `packages/platform-contract/src/users.ts`：`PlatformEmployeeLookupPort.listEmployeesByIds` 与 `listEmployeesByScope(enterpriseId, departmentIds?)`（M9-3a 扩面，返回 `EmployeeLookupDto` 窄字段）。`packages/platform-contract/src/org.ts`：`PlatformOrgPort.resolveDepartmentManager`、`listUserIdsByRole`。`packages/platform-contract/src/scope.ts`：`PlatformScopePort.resolveScope / matchesScope`。`packages/platform-contract/src/audit.ts`：`PlatformAuditPort.record`。**没有**按企业列全部 active enterprise id 的只读方法。 | M10 汇总直接用 `resolveScope + listEmployeesByScope`；交齐提醒用 `resolveDepartmentManager / listUserIdsByRole`。调度任务要逐企业运行，需要新增一个窄只读平台端口（§5.6、§11、§17 末尾"技术评审重点"）。 |
| presence v2 | `docs/rfc/m9-presence-v2.md` §18-② 的语义：在岗=缺省态（`status_types.is_default`），无活跃非缺省记录=在岗；`PresenceStatusService.getBoard` 已用 `listEmployeesByScope` 反转名册，`listActiveRecords({ enterpriseId, at, userIds })` 按 `start_at <= at && (end_at IS NULL OR end_at > at) && cancelled_at IS NULL` 查询。**实现现状有两处不一致**：`getBoard` 把任意 active 记录都返回为该状态并标 `isDefault:false`（并不按 `is_default` 过滤），`listActiveRecords` 只查 `status_records`、不关联 `status_types`。`modules/presence/api/src/index.ts` 目前只导出 `PresenceModule` 与表单关联端口，**没有**"按候选员工 + 时刻查询在岗"的公开方法。 | 不重造判定：M10 新增的只读方法必须**显式按 `status_types.is_default` 排除缺省态记录**（含历史缺省记录），不能照抄 `getBoard` 的"有记录即非缺省"；不把 presence 的 label/remark/区间暴露给日报。M9 看板不一致仅登记 follow-up，M10 不改 `getBoard`。M9-5 关闭 M9 是实施前提。 |
| notification / 调度 | `modules/notification/contract/src/schedule.ts` 已有 `report.reminder.due` / `report.reminder.completed` 两个 job key；`modules/notification/api/src/scheduler/jobs/report-reminder.jobs.ts` 两个 handler 是 **no-op 预留**，两个 `getDefinition().defaultCron` 目前都是 `'0 9 * * *'`；`modules/notification/api/src/db/migrations/0002_init_schedule_config.sql` 两行默认 `enabled=false`、cron `0 9 * * *`；**`modules/notification/api/src/db/in-memory-schedule-config.repository.ts` 的 `DEFAULT_SCHEDULE_CONFIGS` 还有一份相同硬编码（disabled + `0 9 * * *`）**；`SchedulerBootstrapService` 启动时读 `notification.schedule_config` 动态注册 `CronJob`（改 cron 需重启），**缺行时按 `enabled=true` + 该 job 的 `defaultCron` 兜底**（`scheduler-bootstrap.service.ts`）；**没有** schedule_config 的 HTTP 写入口。`NotificationService.create` 无幂等键；`notification.trigger_config` 目前只有 `presence.status.changed` 一行；`RecipientResolver` 需要 `subjectUserId` 上下文且为 notification 内部类。 | M10 必须在既有调度框架内接上提醒：启用 job、让 no-op handler 踢出调度 tick、由 report 计算候选与去重、经宿主适配器调用 `NotificationService.create`。**SQL 迁移、in-memory 默认与两个 job 的 `getDefinition().defaultCron` 必须同步改成 `enabled=true` + `* * * * *`（每 1 分钟，或抽单一来源）并加断言**。不要另起 cron，也不要改 `trigger_config` 语义（是否复用见 P-9）。 |
| gateway / 模块边界 | `apps/gateway-api/src/gateway.module.ts` 内嵌 `PlatformModule / FilesModule / FormsModule / NotificationModule / PresenceModule`；`apps/gateway-api/src/forms-link/presence-forms-link.module.ts` + adapter 是**出站端口 + 宿主适配器**的既有范式（presence 只依赖自己的 port，adapter 在 gateway 调 `FormsService`）。`eslint.config.mjs` 的 `scope:report` 目前只允许依赖 `scope:report / scope:platform-sdk / scope:shared`，**不含 `scope:platform`**；而 presence/forms 允许依赖 `scope:platform`（它们 import `PlatformModule` 取 Platform 的 scope/audit/lookup 端口）。 | M10 应沿用适配器范式：report 不 import `@work/forms-api` / `@work/presence-api` / `@work/notification-api` / 其他模块 contract。增加 report/api（Nx tags）时需把 `scope:platform` 加入 `scope:report` 的允许依赖——**这是明确例外**：仅用于 import `PlatformModule` 注入 `@work/platform-contract` 的端口（与 presence/forms 现状一致），**不得** import 其他业务模块 contract/api 或 `apps/platform-api/src` 内部路径。 |
| 迁移入口 | `package.json` 的 `db:setup` = `db:migrate` → `db:migrate:presence` → `db:migrate:files` → `db:migrate:forms` → `db:migrate:notification` → `db:seed`；各模块有自己 `src/db/migrate.ts` + `migrations/*.sql` + `<schema>.schema_migrations`（如 `modules/presence/api/src/db/migrate.ts`、`modules/forms/api/src/db/migrate.ts`）。`drizzle.config.ts` 只指向 `apps/platform-api/src/db/schema/platform.schema.ts`，业务模块用 SQL runner。 | M10 新增 `modules/report/api/src/db/migrate.ts` 与 `db:migrate:report`，在 `db:setup` 链的 `notification` 之后、`seed` 之前插入；**不要**把 report 表塞进 platform/forms 迁移。 |
| 现有文档口径 | `docs/architecture.md` §4 只列了占位的 `report.work_reports` / `report.report_summaries`；`docs/product-requirements.md` §4.6 是 M10 产品唯一事实源；`docs/foundation-blueprint.md` M10 列 4 项交付；`docs/security-baseline.md` §5.3 已把 `report` 列为数据类型、§16 规定新增敏感字段与扩平台只读端口需同变更更新基线；`docs/development-workflow.md` §7 是 UI 还原度门禁；`docs/rfc/m4-presence-mvp.md` 只约定 `timestamptz` 存储 + 前端按浏览器时区展示，**没有**定义企业业务时区。 | M10 落地时需按实际表名更新 architecture 的占位名，并按 §16 在**首个涉敏切片**同步更新 security-baseline；web 切片按无专稿 L2 还原门禁或按产品提供稿从严；业务时区需在 P-4 拍板，不能从 M4 的展示时区推定。 |

## 4. 关键决策（2026-12-19 按推荐口径拍板；逐项结果见 §17）

| 编号 | 决策问题 | 决定（按推荐口径） | 备选 | 影响 / 状态 |
| --- | --- | --- | --- | --- |
| D1 | 日报定义与填报值存哪 | 定义与值**全部留在 forms**：定义走 `forms.form_definitions/form_fields`（`report.daily` 槽位），每次提交值走 forms append 记录（`form_records/form_record_values` 快照）；report 自己的 schema 只存"日报索引/版本指针、应报名单快照、设置、提醒去重/租约账本"。**不复制填报值**。 | 在 report schema 自建 values 表（双写、绕过 forms 门） | 边界与安全上否决双写；未来 diff 通过版本 → forms record 快照实现。无需拍板（schema 隔离硬规则）。 |
| D2 | 谁配置日报表单/怎么配 | 复用 forms `report.daily` 的定义 API：`GET/PUT /api/forms/definitions/report.daily`；查看=`forms:report-definition:view`，配置=`forms:report-definition:manage`（均已注册/seed）。report 不新增"定义管理"权限、不新增定义端点。 | 新增 report 侧定义代理/权限 | 无需拍板（M6 slot registry 已定）；产品"自定义日报表单是功能权限"由 `forms:report-definition:manage` 承载。 |
| D3 | 一人一天几份、修订/覆盖 | **一份 header + 多版本**：`report.daily_reports` 唯一 `(enterprise_id, report_date, subject_id)`；每次提交新建一条 forms append 记录 + `daily_report_versions` 行并移动 current 指针；旧版本不覆盖（保留快照供未来 diff）。 | 一次提交后不可改；或原地更新 forms 记录丢失历史 | 已采纳；修订/迟交边界见 P-2；首次并发/孤儿见 D13。forms append 语义已具备，不能 upsert（会覆盖上次内容）。 |
| D4 | "在岗/应报"如何判定 | 在岗 = 该企业 active 员工在判定时刻**没有活跃的非缺省 presence 记录**（缺省态由 `presence.status_types.is_default` 识别，用 M9 RFC §18-② 的语义）；应报 = 在岗。名册来自 `PlatformEmployeeLookupPort.listEmployeesByScope`。**注意现状实现**：`getBoard` 目前把任何 active 记录都当非缺省，M10 新只读方法必须显式按 `is_default` 排除缺省记录（含历史缺省记录）；M9 看板不一致仅登记 follow-up，M10 不改看板。 | report 自存状态副本；或有记录即在岗 | 已采纳；需要 presence 一个只读方法（不暴露 label/remark）。见 §5.3、§11。 |
| D5 | 日期、时区、迟交与补报 | 日期/截止按 **企业业务时区**（P-4 已拍板：默认/建议 `Asia/Shanghai`，首次 PUT 可选任意合法 IANA、首个日行前可改）的日历日计算；提交只由服务端取业务时区的"今天"；服务端按当日 `daily_deadlines` 行计算/冻结截止时刻与是否迟交；**不**信任客户端时间/日期/isLate。迟交允许但标记。补报历史日期按 P-2 决定不做。 | 客户端传 reportDate；或按服务器本地时区；或在 P-4 选定其他业务时区/多时区；或允许任意补报 | 时区是 **P-4 已拍板项：企业级唯一 IANA 时区（默认/建议 `Asia/Shanghai`，首次 PUT 可选任意合法 IANA）**（PRD/M9 原先无此约定；`docs/rfc/m4-presence-mvp.md` 只约定 UTC 存储 + 浏览器时区展示，不能替代业务日/截止时区）；实现用业务时区 + `Intl.DateTimeFormat(..., { timeZone })`/等价，不依赖进程 TZ。`daily_deadlines` **只对当前业务日 ensure/物化**；过去日期无行 → 历史不可用（409），不得用当前设置回推。**首次配置门控见 D15**：未显式配置 timezone 前不物化、读写 409、scheduler 跳过。 |
| D6 | 数据范围怎么用 | 直接调用 `PLATFORM_SCOPE_SERVICE.resolveScope(currentUser, 'report')`；按 scope 取实时名册并 `matchesScope` 过滤；`department_tree` 用平台展开的 `departmentIds`；`custom`/缺失由平台降级 self。**不接受**客户端传 scope/departmentIds。授权用**实时组织**（同 M9 看板），快照里的部门只用于展示/历史/提醒归属。 | 另建 report 自己的范围表；按记录快照部门授权 | 已采纳；多角色取最宽、HR 配置见 P-8/§7。 |
| D7 | 新增哪些权限 | 【新增】`report:daily:view`（查看+汇总，范围由 `report` scope 控制，决定不拆 summary 权限）、`report:daily-settings:manage`（日报设置）。【复用】`report:daily:create`、`forms:record:submit/view`、`forms:report-definition:view/manage`。【不启用】weekly 两项权限不进 active manifest/seed。 | 单独加 `report:daily-summary:view`；加 HR 专属权限 | 权限拆分见 P-7；权限码以 `<module>:<resource>:<action>` 命名（`docs/module-contract.md` §3）。 |
| D8 | 汇总页如何展示正文 | 汇总接口**只返回元数据**（在岗/应报/已报/未报、版本、提交时间、是否迟交、reportId）；正文由单条详情接口按需读取，**分别**过 `forms:record:view` 与 `report` scope；无 forms 门时不给字段值（`contentAvailable:false`），但不影响 metadata。不在 M10 新增 forms 批量读端口。 | summary 内嵌全部正文（需要批量读/逐条 N+1）；仅给一个整页报表 | 已采纳；正文呈现见 P-13。安全上不因 `report:daily:view` 越权读 forms 字段。 |
| D9 | 提醒如何接入既有调度与通知 | 沿用 M7：`notification.schedule_config` 的两个 report job 在 M10 迁移中改为启用（**每 1 分钟 tick**；`in-memory-schedule-config.repository.ts` 的默认同改），handler 只发布 `notification.schedule.tick` 事件（携带 jobKey/triggeredAt）；report 订阅后按**物化的 `daily_deadlines` 当日行**（`deadline_at` / `due_reminder_at`）判定、算候选、写 `reminder_dispatches` 去重 + lease 账本（pending/lease、抢占回收、at-least-once 可能重复；D16），再经 gateway 宿主适配器调用 `NotificationService.create`。不新起 cron，不把业务规则写进 notification。 | 在 notification 里实现日报逻辑（业务泄漏）；或 report 自建 cron；或事件驱动交齐（提交时立即判断） | 已采纳；窗口/交齐定义见 P-5；设置位置见 P-9；确定性触发方案见 §5.6（P-4）；租约/重复语义见 D16/§5.6。M12 迁移调度基建时只需替换 tick 发布者。 |
| D10 | 跨模块读写的边界 | report 只 import 自己的 contract、`packages/*`、`@work/platform-contract`（shared）、`@work/platform-sdk`（web）。forms/presence/notification 一律通过 **report api 定义的出站端口** + **gateway host adapter** 调用其公开 service（沿 M9-2 `PresenceFormsLinkPort` 范式）。report 不读 `forms.*` / `presence.*` / `notification.*` 表、不 import 其内部实现。 | report 直接 import forms-contract / notification-contract 或注入其 service | 已采纳；gateway 里可 import 各方（composition scope 已允许）。**唯一 Nx 例外**：允许 `scope:report` 依赖 `scope:platform`，**仅为 import `PlatformModule` 以注入 `@work/platform-contract` 的端口**（`PLATFORM_SCOPE_SERVICE` / `PLATFORM_AUDIT_SERVICE` / `PLATFORM_EMPLOYEE_LOOKUP_SERVICE` / `PLATFORM_ORG_PORT`）；**不得** import 其他业务模块（forms/presence/notification 的 contract/api）或 `apps/platform-api/src` 内部路径。与 presence/forms 的现状一致。 |
| D11 | 调度如何知道"有哪些企业" | 在 `@work/platform-contract` 的 `PlatformOrgPort` 新增**只读** `listActiveEnterpriseIds(): Promise<string[]>`（只返回 id）；report 的调度服务经 `PLATFORM_ORG_PORT` 调用。若否决，则退回"从 `report.daily_settings` 已有行枚举企业，管理员首次保存设置后生效"（体验差）。 | 读 platform schema；或把企业 id 写死/环境变量；或只在 settings 行上枚举 | 已按推荐采用（技术/安全评审重点；§11/§16 门禁）；属于平台只读端口扩面，需同变更更新 `docs/security-baseline.md` 并过 security-reviewer。 |
| D12 | 范围边界 | M10 不交付周报、git-diff、导出、审批联动、外部 IM、通用规则引擎、附件下载、补报；`report.weekly` 槽位/权限/事件保持预留；`report:weekly:*` 不进 seed。 | 扩入导出/附件等 | 除 P-11/P-12 外均为需求边界内的"不做"；实现切片越界即打回。 |
| D13 | 首次提交并发 / 孤儿 | forms 记录先创建；随后 report 事务内先用 `pg_advisory_xact_lock`（key=`(enterprise_id, report_date, subject_id)`）串行化，再检查/创建 header 并追加 version；两并发首次提交最终 **1 header + 2 versions**（无 500/无孤儿），唯一键冲突回滚后携同一 `form_record_id` 有界重试为下一版本。forms 已建但 report 最终写失败 → 写 `report.daily_report_orphans` + 审计 `report.daily.submit.orphaned` + 告警日志；不自动重挂、不在汇总展示。 | 不得用 `SELECT ... FOR UPDATE` 锁不存在的 header；也可用 `INSERT ... ON CONFLICT DO NOTHING` + 锁已存在行再追加版本（等价方案）。靠唯一键失败直接报错会留孤儿+500，否决。 | 已采纳；见 §5.2/§6/§10/§12；需 PG 真并发测试与孤儿注入测试。 |
| D14 | forms 落库后 audit/event 失败如何拿回 recordId | 在 `FormsService.createRecord` 增加**可选** `onPersisted(receipt)` 回调：`saveRecord` 提交返回后、`auditService.record` 与 `eventBus.publish` **之前**同步回调最小 receipt（recordId/slotKey/subjectId/definitionRevision，不含字段值）；forms 的 audit→event 顺序与失败抛错语义**不变**、不静默吞错。report 适配器捕获 receipt；`createRecord` reject 且已有 receipt → 不建 header/version、写 orphan 台账（reason 统一 `forms_post_persist_failed`，不区分 audit/event 阶段；原始错误只进日志）并返回非成功；无 receipt 的失败不写 orphan。 | 只读恢复查询（按 slot+subject+时间找最近记录）会误判正常记录/有跨 subject 风险；idempotency key 需 forms schema/唯一约束迁移，成本更高；两者均不采用（可作后续）。 | 已采纳；跨模块最小接口改动，仅 M10-2 改 forms service/contract 类型 + spec；无 HTTP/schema 改动；security-reviewer 重点复核。见 §5.2/§5.5/§11–§15。 |
| D15 | 首次配置与时区门控 + DST 解析 | `daily_settings` 只在管理员显式 `PUT`（必须带合法 IANA `timezone`）成功时创建（行存在 = 已配置）；未配置时 `GET /settings` 返回 200 `configured:false` + 建议值但**不落库**；scheduler 跳过未配置企业；`me`/`summary`/`reports`/`submissions` 返回 409 `REPORT_DAILY_SETTINGS_NOT_CONFIGURED`；首次 PUT 不物化 `daily_deadlines`；尚无任何 `daily_deadlines` 行前 `timezone` 仍可改，有行后改 `timezone` 409。**已配置后同时改 timezone+deadline：若尚无任何日行，不按旧设置物化，按新时区+新值保存/随后物化；仅 timezone 不变才先固化当日（§5.6）**。**DST：`deadline_time`/日界统一用 `compatible` resolver（gap 顺延取有效、overlap 取较早 instant）；日长按边界差（可 23h/25h）；`grace_end_at(D)=deadline_at(D)+24h` 为绝对 24h**。 | 默认 settings 懒创建并按默认时区物化（会把非默认时区租户锁死，否决）；或部署级固定时区（需重启/无法按租户选择）；gap 拒绝/钳到 03:00、overlap 取较晚或拒绝（会造成不确定/误迟交，否决，统一 compatible）。 | 已采纳；见 §5.6/§8/§12/§14；测试：配置前 tick 不产生 deadline 行、配置后按所选时区物化、之后时区 409；America/New_York 2026-03-08 02:30 / 2026-11-01 01:30 与 23h/25h 日长、grace 绝对时长断言。 |
| D16 | 提醒 pending claim 的租约/回收 | `reminder_dispatches` 加 `claimed_at`/`lease_expires_at`/`attempts`（lease 默认 10 分钟）。tick：`INSERT pending`（带 lease）→ 冲突则看已有行：`sent` 跳过 / pending 未过期跳过 / pending 过期用条件 `UPDATE ... WHERE lease_expires_at <= now()` 抢占；抢到后**重验候选资格**再发送；成功置 `sent`；失败把 `lease_expires_at=now()` 留待下一 tick 重试。语义为 **at-least-once**：发送成功但置 sent 前崩溃/租约过期会重发，可能重复通知，不承诺 exactly-once。 | 仅 `ON CONFLICT DO NOTHING`（崩溃后 pending 永久占位，否决）；失败即 delete（崩溃窗口仍丢）；引入分布式锁/outbox 过重。 | 已采纳；见 §5.6/§6/§10/§12/§14；需要崩溃窗口/租约过期/并发抢占/成功不重发/失败重试测试。 |
| D17 | report 事务提交后的 audit/event 失败 | **提交成功点 = report 事务提交**；header/version 与 `daily_submit_outbox` 同事务插入（audit_state/event_state、attempts、lease_expires_at；最小可重建字段，无字段值）。提交后立即 201 + best-effort dispatch；audit→event 顺序，失败保留 pending 并置 lease 过期，tick `repairOutbox`（不受提醒开关影响）重试；attempts>=3 告警；**at-least-once，重复 audit/event 可能，不承诺必达/exactly-once**，消费者按 `(reportId, versionNo)` 去重。 | 事务提交后仍 sync 抛错/返回 500（客户端重试会造 v2、audit/event 缺失，否决）；只记日志无 durable 对账（崩溃/重启即丢，否决）；M12 全局 outbox 过重，先做 report 本地最小补偿。 | 已采纳；见 §5.2/§9/§10/§11/§12/§14；新增表使业务表 8→9；需 outbox 故障注入/并发/重复语义测试。 |
| D18 | `GET daily/settings` 的读权限 | `GET` 允许 `report:daily:view` **OR** `report:daily-settings:manage`；`PUT` 仍只认 `report:daily-settings:manage`。不改全局 `PermissionGuard` 的 ALL 语义，按 forms 先例加 report 本地 route-local `ReportDailySettingsReadGuard`（读 currentUser.permissions set，任一 code 放行）用于 GET handler（不写 `@RequirePermissions`）；PUT 继续 `@RequirePermissions`。 | 继续只写 `@RequirePermissions('report:daily:view')`（仅 manage 的管理员被 403，否决）；把两个 code 同传 `@RequirePermissions`（全局 guard 为 AND，仍 403，否决）；改全局 guard 为 OR（影响全站安全语义，否决）。 | 已采纳；见 §5.6/§7.1/§7.2/§8/§12/§14；需 view-only/manage-only/两者皆无测试。 |

## 5. 能力设计

### 5.1 日报定义：forms `report.daily`（自定义板块/字段）

- 定义完全由 forms 拥有：`report.daily` 槽位已 `active`（append、dataType `report`、subjectType `employee`）。配置端使用既有 forms 定义 API：
  - `GET /api/forms/definitions/report.daily`，权限 `forms:report-definition:view`（`modules/forms/api/src/forms/forms-definition-permission.guard.ts` 按槽位族映射）。
  - `PUT /api/forms/definitions/report.daily`，权限 `forms:report-definition:manage`，请求体 `{ revision, fields[] }`（`UpdateFormDefinitionDto`，revision 乐观并发；revision 冲突返回 409）。
- **"板块"的映射（P-1 已拍板）**：不新增 forms 字段分组结构；一个"板块" = `report.daily` 定义的一个顶层字段（`label` 为板块名，通常 `textarea`；多个板块 = 多个字段，按 `sortOrder` 排序）。`description` 可放填写提示。若产品要求"板块标题 + 多个子字段"，则需要给 forms 字段加 group 元数据（改 forms contract/schema/DTO/校验）或等 vNext 多维表格；M10 不做。
- **字段类型与后端边界（P-11 已拍板）**：填报页支持 `text / textarea / number / date / single_select / multi_select`；`file / image / employee` 不进入 M10 的日报功能。**后端不能只靠前端拦截**：report 的提交服务在调用 `FormsService.createRecord` 前，经同一 forms 适配器读取 `report.daily` 当前定义，要求全部 active 字段类型都在 report 自有白名单 `REPORT_DAILY_ALLOWED_FIELD_TYPES = ['text','textarea','number','date','single_select','multi_select']` 内；否则拒绝（`REPORT_DAILY_UNSUPPORTED_FIELD_TYPE`，**409**），不创建 forms 记录。即使有人绕过 UI 直接调 forms PUT 配了不支持字段，report 提交仍拒绝；定义配置页同时限制可选类型并提示不支持。字段数量、长度、选项、记录值大小等硬上限沿用 `FORM_FIELD_LIMITS`（forms 负责校验，report 不重复造）。
- **无定义/空定义/表单不可用**：`getDefinition` 在无定义时返回 revision 0 的空合成定义（既有实现）；report 在提交与提醒前检查 `report.daily` 有 active 定义、至少一个 active 字段、且 active 字段全部在允许类型内；否则视为不可用：提交返回明确的 `REPORT_DAILY_FORM_NOT_CONFIGURED`（**409**），提醒跳过（见 P-10/P-11）。定义配置页提供空态与"去配置"入口。
- **定义变更**：沿用 forms 的 `replaceDefinitionFields` + 快照值；旧日报的内容用当时的字段 label/type/display 快照呈现，不回填改义；新提交必须使用最新 revision（请求携带客户端读到的 `definitionRevision`，过期返回 409 让用户重新加载）。不做完整定义版本化。
- **谁能配置**：持有 `forms:report-definition:manage` 的角色（初始只有系统管理员因 `grantRolePermissions` 自动获全部 active 权限；HR/助理等由管理员在角色管理里授予该权限）。**不新增** `report:*definition*` 权限。日报 web 提供最小配置页（字段列表增删改、类型、必填、选项、排序、说明），调用 forms 既有 HTTP API，经 `@work/http-client`。
- 不在 M10 给 forms 新增 `POST /forms/records` 通用 append 接口；日报提交由 report API 封装。

### 5.2 日报实体、提交与修订

**实体**：

- `report.daily_reports`：一人（企业内 `subject_id`）一天（`report_date`）**一份**当前日报（header）。唯一约束 `(enterprise_id, report_date, subject_id)` 兜底；header 记录当前版本号、当前 forms 记录 id、首次提交时间/是否迟交、最近提交时间。
- `report.daily_report_versions`：每次成功提交形成一版；每版指向一条 forms append 记录（`form_record_id`），保存 `version_no / definition_revision / submitted_by / submitted_at / deadline_at / is_late`。旧版本永久保留（本期不提供 diff/删除）。
- **提交值不进 report schema**：字段值、label/type/display 快照由 forms 的 `form_records/form_record_values` 保存；report 只保存指针与索引。未来 git-diff 用版本 → forms 记录值快照比较。

**提交 API 语义**：

1. 请求只带 `{ definitionRevision, values }`；**不**接受 `subjectId` / `enterpriseId` / `submittedAt` / `isLate` / `reportDate`；subject 恒为 `request.currentUser.id`，企业恒为 `currentUser.enterpriseId`，日期由服务端按业务时区的"今天"决定（P-2 已拍板不补报）。**提交前要求 `daily_settings` 已显式配置**（无行/未配置 → 409 `REPORT_DAILY_SETTINGS_NOT_CONFIGURED`），再校验 forms 定义等。
2. 服务层检查 `report:daily:create`（controller @RequirePermissions），并用 `report` scope 调 forms：经 gateway 适配器构造与 `request.currentUser` 一致的 `FormActorContext`（含 `permissionCodes`），调用 `FormsService.createRecord(actor, currentUser, { slotKey: 'report.daily', subjectType: 'employee', subjectId: 本人, definitionRevision, values }, auditContext, { onPersisted })`。forms 再执行自己的门：`forms:record:submit`、活跃槽位、定义 revision、subject 范围（`dataType: report`）、字段必填/类型/快照、附件仅绑定本人 staged 文件等。`onPersisted` 是本轮 forms 最小新增的可选回调，仅用于在落库后、审计/事件前把 receipt（recordId 等）交给 report 的内存捕获（见后文与 §5.5）。
3. **report 侧并发写入**：forms 成功返回 `recordId` 后，report 在一个数据库事务里：先取**事务级 PostgreSQL advisory lock** `pg_advisory_xact_lock(hashtextextended('<enterpriseId>:<report_date>:<subjectId>', 0))`（等价的双 int4 key 亦可；同一 `(enterprise_id, report_date, subject_id)` 必须映射同一 key；事务提交/回滚自动释放），**不得用 `SELECT ... FOR UPDATE` 去锁尚不存在的 header**。持锁后读 header：不存在 → 插入 header（`current_version_no = 1`，`first_submitted_at/is_late` 取本版）；存在 → 计算 `version_no = current_version_no + 1`。插入 version 行（唯一 `(enterprise_id, report_id, version_no)` 与 `(enterprise_id, form_record_id)` 作数据库兜底），更新 header 的 `current_version_no` / `current_form_record_id` / `latest_submitted_at`（`first_*` 仅首版）。若仍遇到唯一键冲突（如锁键意外不一致/重试路径）：回滚后携带同一 `form_record_id` 有界重试（最多 3 次），重试时重新读 header 并**作为下一版本追加**；不得把唯一键冲突直接变成失败（重试耗尽则走第 5 条孤儿处理）。
4. **提交成功点 = report 事务提交（含 outbox）**：第 3 条事务内**同时**插入一条 `report.daily_submit_outbox`（`audit_state='pending'`、`event_state='pending'`、`attempts=0`；存重建 `report.daily.submit` 审计与 `report.daily.submitted` 事件所需的最小字段，**不含字段值**）。**事务提交后立即向客户端返回成功（201 + 当前日报 DTO）**；随后本请求内 best-effort 调用 outbox dispatch（见下段），dispatch 的 audit/event 失败**不得**把已提交的提交改成错误响应、不得要求客户端重试。
5. **孤儿处理/补偿（适用于 forms 已落库后的失败阶段）**：forms 记录创建与 report 行写入不在同一数据库事务（跨 schema、经公开 service；M9-2 同形）。收到 forms 持久化 receipt 后：若 report header/version 写失败，先按第 3 条做有界重试（唯一键冲突/瞬时事务错误）；若 forms 自身的 audit/event 后置步骤失败（见下段），**不**重试创建 forms 记录。两种情况的接口都**不得谎报成功**（返回非成功错误），并统一：
   - 尽力写 `report.daily_report_orphans`：`enterprise_id, report_date, subject_id, form_record_id, submitted_by, reason, status='open'`（唯一 `(enterprise_id, form_record_id)`）；这是可查询的孤儿台账。
   - 写审计 `report.daily.submit.orphaned`（metadata：`reportDate, subjectId, formRecordId, reason`；**不写字段值**）与结构化错误日志/告警（带 `formRecordId`，不带字段值/正文）。
   - 若孤儿表也写不进去（数据库整体不可用等），至少写错误日志并依赖 forms 既有 `forms.record.create` 审计/事件 + `forms.form_records` 记录回溯；不得静默吞错。**不做跨库事务/全局 outbox**（M12 可靠基建后统一）；report 事务提交后的本地审计/事件补偿 outbox 见下段（只限 report schema）。
   - **不自动重挂**：用户可能已重试产生新版本，自动挂回会重复/乱序；孤儿记录不出现在汇总/详情，保留 `open` 供运维 runbook 人工核查（可标 `discarded`，后续再评估 reconciliation 工具）。
6. **重复点击/并发首次提交**：同一用户同一天同一员工的并发首次提交按第 3 条 advisory lock 串行化——两个请求各自先创建 forms 记录，随后在锁上依次写入：最终 **1 header + 2 versions**，两个 forms 记录分别被版本引用，**无孤儿、无 500**（唯一键冲突路径按上一版有界重试）。"当前"为最后成功提交的版本。前端提交按钮仍需禁用防抖；不提供幂等键（同一 HTTP 重试可能再成 version，属已知语义，另案）。

**Forms 落库后审计/事件失败：持久化回执与 recovery**

- **现状/风险**：`FormsService.createRecord`（`modules/forms/api/src/forms/forms.service.ts:180-212` 附近）先 `saveRecord` 落库成功，随后才 `await auditService.record(...)` 与 `await eventBus.publish(...)`；`MemoryEventBus.publish` 会 `await` 所有订阅 handler。任一后置步骤抛错都会让 `createRecord` reject，调用方拿不到 `recordId`，但 forms 记录/值已持久化。**M10 不改变 forms 的既有语义**：不把 audit/event 失败静默降级为成功，也不调整 `audit → event` 的顺序。
- **forms 最小接口改动**：给 `FormsService.createRecord` 增加**可选**的 `options.onPersisted(receipt)`（类型 `CreateFormRecordOptions` / `FormPersistedReceipt`；定义在 `modules/forms/contract/src/ports.ts`，并在 `FormsPort.createRecord` 同步可选参数）。回调在 `saveRecord` 返回（已提交）之后、`auditService.record` 之前**同步调用一次**，receipt 为最小 `{ recordId, slotKey, subjectId, definitionRevision }`（**不含字段值**）。**不改 forms HTTP 契约**（无新路由/响应字段）、不改 forms schema/迁移；既有调用方（含 presence 适配器）不传 options 时行为完全不变。`FormsService` 用 try/catch 隔离回调抛错（登记 error），回调失败绝不能吞掉/跳过 forms 的 audit/event；report 适配器的回调只做内存赋值。
- **report 侧**：report 服务在调用出站端口前声明 `persistedFormRecordId?: string`；report 出站端口/ gateway forms 适配器增加同形的可选 `onPersisted` 钩子，适配器把它转给 `FormsService.createRecord` 的新 options，并只把 `receipt.recordId` 写入该 in-memory 变量（回调不抛错、不做 I/O）。`createRecord` 成功返回 record 时，正常进入第 3 步并断言返回 id 与 receipt 一致。若 `createRecord` **reject 且 `persistedFormRecordId` 已有值** → **不**进入第 3 步写 header/version，也**不**重试 `createRecord`；直接走第 5 条 orphan 台账/审计，返回非成功错误。若 reject 时**没有** receipt → 记录未落库（校验/权限/saveRecord 失败或回调前已失败），按普通错误返回，**不**写 orphan。
- **失败时序与 orphan `reason`**：
  0. **stage 不做可靠区分（本稿决策）**：`FormsService.createRecord` 对 audit/event 的错误原样抛出、**没有 stage 标记**；report **不解析错误文案猜阶段**。两种后置失败统一写 `reason='forms_post_persist_failed'`；原始异常/消息/堆栈只进入结构化错误日志（用于排障），**不**写入 orphan `reason` / 审计 metadata（也不新增 stage 字段）。
  1. **保存成功 → audit 失败**：callback 已回调 recordId；`auditService.record` 抛错使 `createRecord` reject；forms event **不会执行**（现有顺序短路）；report 写 orphan `reason='forms_post_persist_failed'`；无 report header/version；响应非成功。错误日志保留原始异常，但不把"audit"作为结构化 reason。
  2. **保存成功 → audit 成功 → event 发布失败**（含任一订阅 handler 抛错，因 `MemoryEventBus.publish` await handlers）：callback 已回调；forms 记录与 forms audit 已存在；`createRecord` reject；report 写 orphan `reason='forms_post_persist_failed'`；无 report header/version；响应非成功。
  3. **两者都失败**：按现有顺序，audit 失败时 event 不会被执行，因此只能观察到 audit 失败；orphan 仍统一记 `forms_post_persist_failed`（不推断 stage）；**不得记成 event 失败、不得重放 event、不得静默吞错**。若后续把两步改为独立尝试或引入 typed stage error，需要另定明确的 stage 接口；本 RFC 不改该顺序、也不扩 reason。
  4. **保存之前失败**（权限/槽位/定义 revision/校验/DB 写入失败）：无 callback、无 receipt、无 orphan；按普通错误返回。
  5. **进程在 `saveRecord` 提交后、callback 前硬崩溃**：in-process 回调无法提供 id；本 RFC **不**新增"按时间窗口找最近记录"的读取恢复（可能把正常记录误判；有跨 subject 泄漏风险），该窗口依赖 forms 既有审计/日志与数据库排查。若需更强保证，后续单独引入 idempotency key 或 outbox/recovery 端口。
- **可重试 / 幂等边界**：M10 **不新增 idempotency key**（需 forms schema/唯一约束/迁移，成本与影响更大，列为后续选项）。`createRecord` reject 后**不自动重试 forms 创建**（会再建记录）；客户端重试是新的提交/新的 forms 记录，原记录以 `form_record_id` 留在 orphan 台账、不与正常版本混淆；同一 `form_record_id` 的 report DB 写入重试（advisory lock / 唯一键冲突重试）不会产生新 forms 记录。成功返回后同一 HTTP 重复提交仍按 P-2 版本语义追加。
- **孤儿识别（避免误判正常记录）**：只有"callback 捕获了 recordId 且 `createRecord` reject"或"report header/version 最终失败"的记录才登记 `daily_report_orphans`；`form_record_id` 精确关联、唯一 `(enterprise_id, form_record_id)`；**绝不**按 slot+subject+提交人+时间扫描/猜测 forms 记录，正常成功记录永不进 orphan 表。

**Report 事务提交后的审计/事件失败：最小 outbox 补偿**

- **原则/成功点**：report 事务提交后 header/version 已 durable；**不得**因随后 `PlatformAuditService.record(report.daily.submit)` 或 `eventBus.publish(report.daily.submitted)` 失败而让客户端看到失败（否则客户端重试会无谓产生下一版本且 audit/event 缺失）。**成功点 = report 事务提交**；audit/event 以 **at-least-once** 补偿，**不承诺必达、不承诺 exactly-once**。
- **事务内 outbox**：第 3 条的同一 report 事务插入 `report.daily_submit_outbox` 一行（字段见 §6）：`report_id/version_no/report_date/subject_id/form_record_id/definition_revision/submitted_by/submitted_at/is_late/trace_id` + `audit_state='pending'`、`event_state='pending'`、`attempts=0`、`lease_expires_at=null`；唯一 `(enterprise_id, report_id, version_no)`、不含字段值。outbox 与 header/version 同事务 commit/rollback。
- **立即 dispatch（best-effort）**：提交后同请求调用 `dispatchOutbox(rowId)`，失败只写错误日志，不改变已成功响应。`dispatchOutbox` 先条件 claim（`UPDATE ... SET lease_expires_at=now()+lease, attempts=attempts+1 WHERE id=? AND (lease_expires_at IS NULL OR lease_expires_at <= now()) AND (audit_state='pending' OR event_state='pending') RETURNING *`；lease 默认 2 分钟 > 单次 audit/event 调用上界），防止并发重发。
  - `audit_state='pending'`：`await auditService.record(report.daily.submit, ...)` 成功 → `UPDATE ... SET audit_state='done'`；失败 → `lease_expires_at=now()` 并停止。**保持 audit→event 顺序：audit 完成前不尝试 event**。若 audit 成功后状态回写失败/进程崩溃，租约过期后会再 audit（**at-least-once，重复 audit 可能**）。
  - `audit_state='done' && event_state='pending'`：`await eventBus.publish(report.daily.submitted, ...)` 成功 → `UPDATE ... SET event_state='done'`；失败 → `lease_expires_at=now()` 下次重试。若 publish 成功但状态回写失败/崩溃，下次会再次 publish（**at-least-once，重复事件可能**）；**消费者应以 `(reportId, versionNo)` 幂等去重**（M10 暂无强制订阅者）。
  - 两个 state 都 `done` 后不再扫描；outbox 行保留作对账证据（不删除）；`attempts` 为重试次数。
- **重试触发**：每个 report tick（1 分钟）在提醒处理之外执行 `repairOutbox`（**不受 `due_reminder_enabled`/`completed_reminder_enabled` 影响**）：扫描 `audit_state='pending' OR event_state='pending'` 且 lease 为空/过期的行（按 `created_at`/attempts 限批）并走同一 claim/dispatch。它是 M10 report 本地最小补偿，不依赖 M12 outbox；M12 落地后可迁移。若 scheduler 停摆或 audit/event 持续失败，outbox 行保留、恢复后继续重试——**不保证必达**。
- **告警**：每次 dispatch 失败写结构化 ERROR 日志（`reportId, versionNo, reportDate, stage=audit|event, attempts`，**不含字段值**）；`attempts>=3` 或持续失败升级为告警日志/指标（由运维监控）。客户端成功只表示"提交已持久化"，**不代表审计/事件已完成**。
- **at-least-once 边界**：audit 与 event 都可能重复（正常路径单次；崩溃/状态回写失败后重试）；平台审计无幂等键、以 outbox 对账（重复 audit 不代表重复提交）；报告版本不因 audit/event 失败而重复（客户端已成功、无需重试）。若 outbox 写入失败则整个 report 事务回滚，客户端失败可按常规重试（若 forms 已建则走孤儿路径）。

**修订 / 迟交 / 截止（P-2 已拍板）**：

- 第一次提交为版本 1；之后每次提交（同一天）为版本 N+1，**覆盖"当前显示"但不删除旧版本**。旧版仍可通过 forms 记录 id 回溯（本期不开放历史版本 UI）。
- 当日 `deadline_at` 一律取 `report.daily_deadlines` 的**同一行**（见 §5.6：从 `daily_settings` 的业务时区 + `deadline_time` 在当日首次物化，之后当日不可变）；`is_late = submitted_at > deadline_at`。版本行保存的 `deadline_at` 是这个当日值的审计快照拷贝，不是另一个口径。**允许截止后提交/修订**，但打 `is_late=true`；`firstIsLate`（首次提交）与 `currentIsLate`（当前/最新版本）分别记录/返回；汇总 counts 按首次提交口径（§5.4）。
- **P-2 已拍板**：允许**当天多次修订（含截止后，标记 `is_late`）**；**不补报其他日期**。
- **不在岗不等于禁止提交**：在岗只决定"应报"口径；不因当前离岗/非缺省态硬拦截提交（避免状态切换造成误拒）。汇总里对"非应报但已提交"的人照常展示并标 `expected:false`；"应报未报"才是未提交。

### 5.3 在岗判定与应报名单快照

**在岗判定（复用 presence v2，不另造）**：

- 语义来自 `docs/rfc/m9-presence-v2.md` §18-②：**在岗 = 缺省态；无活跃的非缺省 presence 记录 = 在岗**。活跃 = `start_at <= at && (end_at IS NULL OR end_at > at) && cancelled_at IS NULL`；是否缺省由 `presence.status_types.is_default` 判定（不是硬编码 `'working'`；历史缺省记录 key 也按 `is_default` 等价处理）。**但这不是 `getBoard` 的当前实现**：`PresenceStatusService.getBoard` 对任意 active 记录都返回该状态并标 `isDefault:false`（`presence-status.service.ts` 的记录分支），`listActiveRecords` 只查 `presence.status_records`、不关联 `status_types`。因此 M10 的新读方法必须显式按 `is_default` 排除缺省态记录（含历史缺省记录），不能复用 `getBoard` 的"有无记录"判断。
- 新增只读方法（放在 `PresenceStatusService`，可复用其 `ensurePresetStatusTypes`）：
  - `PresenceStatusService.listOnDutyEmployeeIds(enterpriseId, employeeIds[], at): Promise<string[]>`——取候选员工在 `at` 的活跃记录，按 `status_types.is_default` 排除所有缺省态记录后，剩余活跃非缺省记录为空者是在岗；返回候选里在岗的 id（只返回 id，不返回 label/状态/区间/备注）；必须按 `enterpriseId` 过滤且只接受已由 report 服务端限定过的候选集合。**历史缺省记录（如 M4 的 `working` 记录）必须仍算在岗**（测试断言）。
  - 该方法只在进程内由 gateway 的 report→presence 适配器调用，**不**开 HTTP 端点；presence 的 `getBoard` 照旧按 `presence` scope 授权。`modules/presence/api/src/index.ts` 需导出该 service（或一个只读 port token）供 gateway 适配器注入；presence 自身仍只依赖 platform/shared，不 import report。
- **M9 看板 follow-up（不静默改）**：`getBoard` 目前把任何 active 记录都当非缺省（含历史上以缺省 key 写入的记录，理论上 M9 已禁止缺省登记但 M4 遗留数据可能存在），属于 M9 的潜在不一致。M10 只在新读方法落实 `is_default` 过滤并加测试；**不修改 `getBoard`**，把该不一致登记进 `docs/foundation-progress.md` 的 follow-up，由 M9 的后续修订处理（若 M9 看板后续消费同一方法再统一）。
- 名册：范围由 `report` scope 决定，来自 `PlatformEmployeeLookupPort.listEmployeesByScope`（self 用 `listEmployeesByIds`），只含 active 员工；授权用**实时部门** + `matchesScope`。范围外的人不进入列表（不泄露存在性）。快照里的部门只用于 §5.4 的展示/历史/提醒归属，不用于授权。
- **在岗派生数据只返回布尔**：汇总接口给 `onDuty/expected`，不返回 presence 的状态 key、label、remark、起止时间、记录 id。**P-6 已拍板**：不需要额外 `presence:board:view`（否则"按日报 scope 看汇总"会被 presence 权限卡住，且产品明确要汇总显示"今天哪些人在位"）。
- **哪些日期算应报日（P-15 已拍板）**：按企业业务时区的本地日历，**默认周一至周五应报；休息日/调休工作日以设置中的例外表为准**（`workdays` + `excludedDates`/`extraWorkdays`，字段名/结构 M10-1 冻结）。非应报日（含未列为工作日的周末/节假日）可提交但不计 expected、不冻结、不发提醒；本期不做全国节假日日历自动同步。该口径写入 M10-1 的设置模型与测试。

**应报名单与截止时点如何快照（P-3 已拍板）**：

- 日界：`report_date` = 企业业务时区（P-4 已拍板：默认/建议 `Asia/Shanghai`，首次 PUT 可选任意合法 IANA、首个日行前可改）的 `YYYY-MM-DD`；`deadline_at` 取 `report.daily_deadlines` 当日行的 `deadline_at`（由该日 `deadline_time`（HH:mm）与业务时区换算为 UTC `timestamptz`；默认值见 P-4）。**本地墙钟→instant 的 DST gap/overlap、日界与 23h/25h 日长规则见 §5.6（统一 compatible resolver）**。**只有已显式配置 `daily_settings` 的企业才会在 `today` 首次需要时 ensure/物化一行**；未配置企业不物化、读写 409 `REPORT_DAILY_SETTINGS_NOT_CONFIGURED`；过去日期只读取已存在的 `daily_deadlines` 行，**没有行时不得用当前设置回推**（返回 `REPORT_DAILY_HISTORY_UNAVAILABLE`，见 §5.4/§8）。
- **截止时点**：`D 的应报快照` 以 `at = deadline_at(D)` 判定在岗，而不是以快照生成时刻/当前时刻判定；在岗者 = 应报。无缺省状态类型等异常时安全失败（记录错误、不发提醒、不臆造在岗）。
- **快照落库**：调度 tick 检测到 `now >= deadline_at(D)`（`deadline_at` 来自 `daily_deadlines` 当日行）且尚未冻结时，**且 `isScheduledWorkday(D)=true`** 才写 `report.daily_rosters`（`enterprise_id, report_date, deadline_at, frozen_at, expected_count`）与 `report.daily_expected_members`（subject_id、当时姓名/工号/部门/负责人快照等），**幂等且不可变**（PK 防重；已冻结不再改）。`daily_rosters.deadline_at` 是该 `daily_deadlines` 行的拷贝，不另算。**非应报日 expected 全 false、不写 `daily_rosters`/`daily_expected_members`（含零应报 header）；`daily_deadlines` 仍 ensure 以允许提交**。应报日零应报也写 header（`expected_count=0`），这样"已冻结"可区分于"还没跑"。冻结安排至少覆盖当天；跨业务日零点恢复时**仅当昨天的 `daily_deadlines` 行已存在**才允许补齐"昨天"（24h 内补冻）；没有该行不得按当前设置反推（历史不可用），更早不自动补。
- **截止前**（`now < deadline_at`）：**仅应报日**汇总用实时在岗预览（`at = now`），并显示 `rosterFrozen:false`；不落快照。非应报日 expected 全 false（§5.6）。
- **截止后但快照未生成**（例如调度未启动/作业失败）：**应以 `isScheduledWorkday(D)=true` 且该日 `daily_deadlines` 行存在为前提**（今天由 current-day ensure 创建；过去只有已有行才可走这里）；汇总回退用 `at = deadline_at(D)` 的实时计算，标 `rosterSource:'live' / rosterFrozen:false`；不假装有冻结名单。无 `daily_deadlines` 行时返回历史不可用，不回退猜；非应报日不走该回退（expected 全 false、无 roster）。提醒侧同样在能冻结时先冻结；不能冻结则不发"交齐"（没有可信名单）；昨天无 `daily_deadlines` 行则不补冻、不补发。
- **截止后变更**：快照不可变；员工在截止后登记离岗/回岗不改变当天的应报名单；当天是否"应报"以截止时点为准。
- **时点还原是 best-effort**：按当前库中未取消的区间 + `at=deadline_at` 过滤；若记录在截止后被取消/补录且快照还没生成，无法重放当时状态（presence 没有历史事件重放）。因此第一次 tick 后应尽快冻结；这是沿用 presence 数据模型的已知边界，不引入第二套在位历史。
- 快照的作用：汇总"应报/未报"、交齐提醒、审计与可追溯；`submitted` 仍以 report 表为准。

### 5.4 数据范围与汇总

- `report` 数据类型已有（`PlatformDataType`），**不新增**。所有 report 读写都先 `resolveScope(currentUser, 'report')`；`report` 缺失/空 → self。`role_data_scopes` 已有 `report` 合法值（CHECK 包含），无需迁移数据范围表。
- 范围→名册（沿用 M9 的 `getBoard` 做法）：
  - `self`：`listEmployeesByIds(enterpriseId, [currentUser.id])`。
  - `department` / `department_tree`：`listEmployeesByScope(enterpriseId, scope.departmentIds)`（`department_tree` 的 ids 由 platform 展开）；空 `departmentIds` → 空名册。
  - `company`：`listEmployeesByScope(enterpriseId)`（全部 active）。
  - `custom`：平台已降级 self；报告不接受客户端传入自定义范围。
  - 取到名册后再用 `matchesScope(subject, scope)` 过滤一次作为 Defense in Depth；授权一律用**实时部门**，不用快照部门。
- **角色配置示例（产品 §2.2）**：普通员工 `report` 不配（缺省 self）；部门负责人 `report=department`；公司负责人/助理 `report=company`；**HR 同样保留员工基线**（`report:daily:view`、`report:daily:create`、`forms:record:submit/view`、`forms:report-definition:view` 等），`report` 不配置（缺省 self），因此**能看/填本人日报，但看不到他人**；要"可改为全公司"时，由管理员确保 HR 角色有 `report:daily:view` + `forms:record:view`，并把 `report` 范围设为 `company`。多角色按最宽合并（已有规则）：若把 company report 范围给了某个兼任角色，该用户整体就变大，需在角色治理里注意。**没有 HR 专属权限/开关**（P-8）。
- **汇总接口**（`GET /api/report/daily/summary?date=`，权限 `report:daily:view`）：
  1. 前置：`daily_settings` **未显式配置 → 409 `REPORT_DAILY_SETTINGS_NOT_CONFIGURED`**（优先于日期/历史判断；`GET /settings` 例外）。已配置后校验 date（`YYYY-MM-DD`、合法日历日；缺省为企业业务时区的今天，P-4）。`date > today` → 400 `REPORT_DAILY_INVALID_DATE`；`date = today` 可自动 ensure 今日 `daily_deadlines`（P-4 时区）；**`date < today` 时只读已存在的 `daily_deadlines` 行**：没有该日行 → **409 `REPORT_DAILY_HISTORY_UNAVAILABLE`**（`details: { reportDate, reason: 'DAILY_DEADLINE_NOT_MATERIALIZED' }`，不返回 items/counts，不用当前设置回推）。历史日期已有 deadline 行但无快照时，按 §5.3 用该行 `deadline_at` 回退 live 并标 `rosterFrozen:false`（仍可计算，不是"不可用"）。
  2. resolve scope，取名册（实时 active 员工）并二次 matchesScope。
  3. 先算 `scheduled = isScheduledWorkday(D)`（§5.6）。**若 false**：所有行 `expected=false`、`counts.expected=0`、`snapshot.expectedCount=null`、`rosterFrozen=false`，不读/不写 roster、不走 live 回退；**若 true**：读当日的 `daily_rosters/daily_expected_members`（若有）→ `expected` 集合，并按快照部门/本人 + 查看者当前 scope 另算 `snapshot.expectedCount`（只计数，不返回名单）；否则按 §5.3 用 live 在岗计算（截止前用 `now`，截止后用该日 `daily_deadlines.deadline_at`；该行必须已存在）且 `snapshot.expectedCount=null`。
  4. 读 `report.daily_reports`（本企业本日、名册内）→ 每人的 header（已报/版本/首次与最近时间/迟交）。
  5. 返回完整范围内成员行（含不在岗/未应报者，标 `onDuty`/`expected`）与 counts；**不**返回任何字段正文（P-13 已拍板）。
  - 行按实时部门、工号/姓名稳定排序；不返回范围外的名字/是否存在（响应里只有范围内成员）。
  - 不再对 summary 增加 `presence:board:view` 门（P-6）。
- **counts 与 snapshot 口径（明确冻结后离职/转岗的差异）**：
  - `counts` **始终只描述 `items`（当前可见行 = 实时 active + 当前 scope）**：`rows` = 可见行数；`expected` = 可见行中 `expected=true` 的应报人数；`submitted` = 可见 expected 中已有任一版本的人数；`onTime` = 可见 expected 中 `firstIsLate=false` 的人数；`late` = 可见 expected 中 `firstIsLate=true` 的人数；`lateRevisions` = 可见 expected 中 `firstIsLate=false && currentIsLate=true`（首次按时但当前版本迟交）的人数；`notSubmitted` = 可见 expected 中无任何版本的人数。恒有 `onTime + late = submitted`、`submitted + notSubmitted = expected`；`lateRevisions` 是 submitted 的子集，不参与这两个等式。非应报但已提交者只在行上标 `expected:false, submitted:true`，不计入 counts。
  - 冻结快照可能包含冻结后离职/转岗出查看者 scope 的人；`items` 只列当前可见者（P-14）。因此另在 `snapshot.expectedCount` 返回**冻结应报名单中属于查看者数据范围的数量**（按快照里的部门/本人 + 查看者当前 scope 计算；company scope=冻结全量；未冻结/纯 live 预览时是 `null`）。它可能大于或小于 `counts.expected`（冻结后转岗、离职、新入等），两个数**不要求相等**；`counts` 不得被解读为快照全量。UI 应分开展示"可见应报 `counts.expected`"与"冻结范围应报 `snapshot.expectedCount`"。
- **详情接口**（`GET /api/report/daily/reports/:subjectId?date=`，权限 `report:daily:view`）：先用实时名册 + scope 校验 subject；不在范围/无日报 → 404（不泄露存在性）；存在则取 header 当前 `form_record_id`，经 gateway 适配器调 `FormsService.getRecordById(actor, currentUser, recordId)`。forms 会再校验 `forms:record:view` + `report` subject 范围；通过则返回快照值（`fields`），不通过（无 forms:record:view 等）规范化为 `contentAvailable:false`（详情 metadata 仍可见，见 D8/P-13）。
- **"我的日报"**（`GET /api/report/daily/me?date=`，权限 `report:daily:view`）：本人 header + 当前版本（若已报）与 forms 快照值（同样过 forms:record:view）。本人未提交时返回 `submitted:false` 与当日 `deadlineAt`；同时返回 `contentAvailable` 表示是否取到值。没有 `report:daily:view` 的人不能查看（员工角色需被授予）。员工自己的提交还需要 `forms:record:submit`（见 §7）。
- 汇总/详情中员工姓名/部门/工号来自实时平台名册（快照字段用于敏感数据保留/审计/历史与提醒归属；展示优先用实时名册）。

### 5.5 我的日报内容与字段门

- 字段值读取**永不**绕过 forms：report 服务的详情/我的日报都调 `FormsService.getRecordById`（只用 `CurrentUserDto` 构造 actor）；不读 forms 表、不另写查询、不缓存字段值到 report 表。
- forms 返回的 `FormRecordValueDto[]` 含 `fieldLabelSnapshot / fieldTypeSnapshot / value / displaySnapshot / sortOrderSnapshot`；日报 UI 按快照渲染（不按当前定义 label 重算，保证旧记录不花屏）。
- **无 `forms:record:view` 时**：`contentAvailable:false`，`fields` 不返回（或空数组+标记）；metadata（是否已报、版本、时间）仍可返回（来自 report 自有表）。不得把这当成"无日报"或 404。
- 定义变更后的旧日报：按旧快照显示；用户修订时需加载最新定义（`GET forms/definitions/report.daily`）并使用其 revision。
- 附件：本期不承诺显示/下载；`file/image` 值只会在 forms 里是 opaque fileId。M10 的日报**字段类型白名单在后端**（§5.1）——即使定义里有不支持字段，report 提交服务也会拒绝并提示；UI 同样不提供这些类型的填写/展示入口。见 P-11。
- **写入路径的 forms 持久化回执（本轮唯一 forms 改动，§5.2 展开）**：`FormsService.createRecord` 新增可选 `onPersisted(receipt)` 回调；receipt 仅含 `{ recordId, slotKey, subjectId, definitionRevision }`（不含字段值），在 `saveRecord` 提交后、forms audit/event 前调用。report 适配器只用它捕获 recordId 以写孤儿台账。**不改变**任何 forms 读取授权/字段门（`getRecordById` 的 `forms:record:view` + scope 检查维持原样），也**不新增**读取恢复/按时间扫描接口；forms 定义 API/HTTP 契约无变化。

### 5.6 截止时间、提醒与调度（接入 M7）

**设置（report 自有，显式配置门控）**：`report.daily_settings` 每企业至多一行；**行存在 = 管理员已显式保存过设置（必须包含 `timezone`），没有行 = 未配置**。**不懒创建默认行、不 seed 默认设置**。字段：

- `timezone`（IANA 时区字符串；**P-4 已拍板：默认/建议 `Asia/Shanghai`，首次 PUT 可选任意合法 IANA、首个日行前可改**；企业级唯一，不做个人/部门多时区）
- `workdays`（ISO 星期编号 `1..7` 唯一数组，默认 `[1,2,3,4,5]`）、`excludedDates` / `extraWorkdays`（`YYYY-MM-DD` 业务时区本地日期数组，默认 `[]`）；同一日期不得同时在两表（否则 400 `REPORT_DAILY_SETTINGS_INVALID`）
- `deadline_time`（HH:mm，按业务时区；P-4 已拍板默认 `18:00`）
- `due_reminder_enabled`（默认 true）、`due_reminder_lead_minutes`（P-4 已拍板默认 30，范围 1–720）
- `completed_reminder_enabled`（默认 true）
- `completed_extra_role_codes`（默认 `[]`；如 `["hr","assistant"]`；按角色 code 解析，不存用户 id）
- `updated_by / updated_at`

`completed_extra_role_codes` 只做格式/去重/长度校验；平台没有"列出角色"的读端口，不存在的 role code 会解析为空接收人（不报错）。M10 设置页可提示常见 role code 约定，但不硬编码角色列表。

**P-15 已拍板**：设置模型包含 `workdays`（默认周一至周五）与节假日/调休例外日期（`excludedDates` / `extraWorkdays`，具体字段名/结构 M10-1 冻结）；冻结、未交提醒、交齐提醒只在应报日执行。该模型随 M10-1 迁移落地。

**应报日历判定 `isScheduledWorkday(D)`（P-15，业务时区本地日期）**：`extraWorkdays` 含 `D` → true；否则 `excludedDates` 含 `D` → false；否则 `workdays.includes(isoWeekday(D))`（ISO `1=Mon..7=Sun`）。`D` 取 `report.daily_deadlines.report_date` 的本地日历日；不以 UTC 日期/进程时区计算。若 `isScheduledWorkday(D)=false`：所有成员 `expected=false`、**不写 `daily_rosters`/`daily_expected_members`（连零应报 header 也不写）**、**不新建 due/completed 提醒、也不做 grace 恢复**（已有 pending 不抢占、不发送并删除该 pending；`sent` 不重发）；但 **仍 ensure 当天的 `daily_deadlines`**，本人仍可提交、`is_late` 仍按该行 `deadline_at` 判断（P-15「可提交但不计 expected、不冻结、不发提醒」）。

**未配置行为门控（本轮新增，解决默认时区锁死）**：

- `GET /api/report/daily/settings` 在**未配置**时仍返回 200：`configured:false` + 服务端建议默认值（时区建议为 P-4 已拍板的默认 `Asia/Shanghai`；租户首次 PUT 可选任意合法 IANA），**不写 `daily_settings`、不写 `daily_deadlines`**；`configured:false` 时这些字段只是展示建议，不是已生效配置。
- `PUT /api/report/daily/settings`（`report:daily-settings:manage`）**首次成功才插入 `daily_settings` 行**；首次 PUT 必须带**合法 IANA `timezone`**（缺失/非法 → 400 `REPORT_DAILY_SETTINGS_INVALID`）。首次 PUT 本身**不**物化 `daily_deadlines`。
- 配置前：`me` / `summary` / `reports/:subjectId` / `POST submissions` 等需要当日死线的读写接口一律 **409 `REPORT_DAILY_SETTINGS_NOT_CONFIGURED`**（`GET /settings` 例外，用于引导管理员配置），优先于日期/历史/表单错误判断；scheduler 遇到未配置企业**整体跳过**（不 ensure `daily_deadlines`、不冻结、不发提醒、不补历史）。
- 配置后：首次 tick / 日期读 / 提交按所选 `timezone` 物化今天 `daily_deadlines`（之后时区规则同下）。**只要尚无任何 `daily_deadlines` 行，`timezone` 仍可 PUT 修改（“首日定稿前可改”）**；一旦存在任何 `daily_deadlines` 行，再 PUT 改 `timezone` → 409。默认建议值不会提前落库，因此不会把非默认时区租户锁死。

**当日死线（`report.daily_deadlines`）——所有判断的唯一来源**：

- 每个企业每个业务日 `D` 最多一行，**只有当前业务日 `today` 会被 ensure/物化**，且**前提是该企业已有已配置的 `daily_settings` 行**：已配置企业的今天首次被需要时（今天调度 tick / 今天的读取 / 今天的提交）按**当时** `daily_settings` 写 `timezone`、`deadline_time`、`deadline_at`、`due_reminder_at`、`created_at`；**非应报日也照常 ensure**（用于允许提交；`isScheduledWorkday` 只影响 expected/roster/reminders，见下）。未配置企业不 ensure（scheduler 跳过；读写 409 `REPORT_DAILY_SETTINGS_NOT_CONFIGURED`）。**过去日期不物化**，只读已存在行；没有行 → 历史不可用（§5.4/§8 的 `REPORT_DAILY_HISTORY_UNAVAILABLE`），`summary` 不回退、不猜。M10 不提供未来日期自动物化（`date > today` → 400）；若后续加入提前配置/排班，必须由配置显式写入 `daily_deadlines` 行，不能按当前设置给未来日期推导。
  - `day_start(D)` = `D 00:00`（企业业务时区）→ instant；`day_end(D)` = 次日 `00:00` → instant。**二者按下方 DST resolver 的 `boundary` 解析（勿按固定 UTC 偏移/进程时区）。**
  - `deadline_at(D)` = `D` 的 `deadline_time` 在业务时区的 instant，转 UTC `timestamptz` 存储。
  - `due_reminder_at(D) = max(day_start(D), deadline_at(D) − due_reminder_lead_minutes)`；**不早于当日 00:00**（跨零点由 clamp 到 00:00 处理，不回退到前一天）。
- **DST 本地墙钟解析（统一 resolver，确定性）**：`deadline_at(D)`、`day_start(D)`、`day_end(D)`、`report_date` 的日界均用同一个 IANA tzdb resolver，语义等价于 `Temporal` 的 `disambiguation: 'compatible'`：
  - **spring-forward gap（被跳过的墙钟）**：不拒绝配置；把 wall-clock 顺延 gap 长度后取跳变后的有效 instant（保持 HH:mm）。例：`America/New_York` 2026-03-08 02:30 不存在 → **03:30 EDT = 07:30Z**（不是 02:30 EST 的手算结果，也不是钳到 03:00）；测试若用 30 分钟 DST 的时区也按同一规则。
  - **fall-back overlap（重复的墙钟）**：取**较早**的那个 instant（第一次出现）。例：`America/New_York` 2026-11-01 01:30 → **01:30 EDT = 05:30Z**，不是较晚的 01:30 EST = 06:30Z。
  - **日界/日长**：`boundary(D) = resolveLocal(D 00:00, timezone)`（同一 resolver，含午夜本身的 gap/overlap）；`day_start(D) = boundary(D)`、`day_end(D) = boundary(D+1)`；日长 = 两者 instant 差，**可为 23h/25h（或其他 tzdb 实际值），不得假设 24h**。`report_date` = 提交 instant 在 tz 下的本地日历日（`Intl.DateTimeFormat.formatToParts`），不是 UTC 日期。`America/New_York`：2026-03-08 的 `day_start=05:00Z`、`day_end=2026-03-09T04:00Z`（23h）；2026-11-01 的 `day_start=04:00Z`、`day_end=2026-11-02T05:00Z`（25h）。
  - **下游一律用解析后的 instant**：`deadline_at(D)=resolveLocal(D, deadline_time)`；`due_reminder_at(D) = max(day_start(D), deadline_at(D) − lead)` 是 instant 相减（lead 为绝对分钟）；`is_late = submitted_at > deadline_at(D)` 是 instant 比较（fall-back 日 01:30 后第二个 01:30 的提交也迟交）；`grace_end_at(D) = deadline_at(D) + 24h` 是**绝对 24h（86,400,000 ms）**，不受 DST 变长/变短影响，也不等于"次日同墙钟"（例：2026-11-01 deadline=01:30 EDT=05:30Z → grace_end=2026-11-02T05:30Z = 当地 00:30 EST）。
  - **实现方式**：不要求新增依赖；可用标准 `Intl.DateTimeFormat`（`timeZone`/`timeZoneName:'longOffset'`）取值并校验候选 instant：对目标本地墙钟取跳变前后的 offset 生成候选 UTC，再用 `formatToParts` 回验本地 wall-clock——2 个匹配取较早、1 个取它、0 个（gap）顺延 gap 后重解析。或使用运行时 `Temporal`（若可用）/成熟的 tz polyfill（须评审）。**禁止**用 `new Date(y,m,d,hh,mm)`/`Date.parse` 按进程时区解析、手算 DST 日期/固定 `+08:00` 偏移；resolver 必须是纯函数、以 tzdb/ICU 单测锁定（不依赖机器本地时区）。`daily_deadlines` 一旦物化即存 `deadline_at` instant 等值、不因后续 tzdb 更新重算；未来的新行按届时 tzdb 计算。
- 行一旦生成，**当日不可变**。提交的 `is_late`、快照 `daily_rosters.deadline_at`、`due_reminder_at` 触发、汇总的 deadlineAt 全部读这同一行；版本/快照里存的 deadline 只是该行的审计拷贝，不另算口径（解决"提交时/快照/设置"三套死线）。
- **改设置（PUT 顺序已定）**：已配置时——① 若本次 **`timezone` 变更**：先查 `daily_deadlines`；**已存在任何行 → 409，不改任何字段**；**尚无任何行 → 不按旧设置物化**，直接（同一 PUT 事务）更新 `timezone` 及同请求的 `deadlineTime`/lead/提醒/工作日设置，保存后由后续 tick/读/提交按**新时区+新值**物化今天行。② 若 **`timezone` 不变**（或请求未改）且本次改 `deadlineTime`/`dueReminderLeadMinutes`：先用**旧设置** ensure 今天（业务时区）的 `daily_deadlines` 行，再更新 settings；固化后的当日 `deadline_at`/`due_reminder_at` 不变，新值从下一应报日生效。仅改提醒开关/extra role codes/workdays/exceptions 不触发该固化；提醒开关/角色即时影响后续 tick，工作日口径按新 settings 生效。首次 PUT 必须带合法 IANA `timezone`；首次 PUT 不物化任何 `daily_deadlines`（之后首次需要按新 settings 物化）。
- **首次配置与 `timezone`**：`daily_settings` 行只能由管理员首次 PUT 成功创建（必须带合法 IANA `timezone`）；此前不写 `daily_settings`、不 ensure 任何 `daily_deadlines`。**只要尚无任何 `daily_deadlines` 行，`timezone` 仍可通过 PUT 修改**（“首日定稿前可改”）；一旦存在任何 `daily_deadlines` 行，再 PUT 改 `timezone` 返回 409（避免历史业务日/截止语义漂移；如产品需要变更，按新 ADR/迁移处理）。首次 PUT 本身不物化当日行；之后首个 tick / 读取 / 提交按已配置时区物化。该约束按 P-4 已拍板执行。

`GET /api/report/daily/settings`（**`report:daily:view` 或 `report:daily-settings:manage`，见 §7.1 的 route-local OR 校验**）已配置返回 `configured:true` + 存储值；未配置返回 200 `configured:false` + 建议值（不落库）。`PUT`（必须 `report:daily-settings:manage`）修改入审计；校验 `workdays`（ISO `1..7` 唯一）、`excludedDates`/`extraWorkdays`（合法 `YYYY-MM-DD`、去重、不得同日，否则 400 `REPORT_DAILY_SETTINGS_INVALID`）；首次 PUT 必须带合法 IANA `timezone`（→ 创建行），之后 `deadlineTime`/lead 改动按上文先固化当日；`timezone` 只在尚无任何 `daily_deadlines` 行时可改，否则 409；同一请求同时改 timezone 时按上文 ① 优先（不按旧设置物化）。某日的具体 `deadlineAt` 由 `/me`、summary 的当日 `daily_deadlines` 行给出。

**调度接入（不改 M7 语义，仅补实现）**：

- M10 迁移在 `notification` 里把 `report.reminder.due` 与 `report.reminder.completed` 两行 `notification.schedule_config` 设为 `enabled=true`、cron 固定为 **`* * * * *`（每 1 分钟 tick**；多租户/时区无关的周期 tick；`SchedulerBootstrapService` 启动时注册）。**同一默认值还必须同步到 `modules/notification/api/src/db/in-memory-schedule-config.repository.ts` 的 `DEFAULT_SCHEDULE_CONFIGS`**（现状两行是 `enabled:false`、`cron:'0 9 * * *'`；只改 SQL 迁移会让 memory e2e/单测仍读到 disabled），或抽出单一来源常量。**同时必须改 `modules/notification/api/src/scheduler/jobs/report-reminder.jobs.ts` 两个 `getDefinition().defaultCron`（现状 `'0 9 * * *'`）；`SchedulerBootstrapService` 在 `schedule_config` 缺行时按 `enabled=true` + `defaultCron` 兜底，只改迁移/in-memory 仍会回退到 9 点。断言迁移、in-memory、两个 job `defaultCron` 三者一致。**M7 的 job 仍是调度执行者；`schedule_config.enabled` 是运维 kill switch，report 自己的 `*_reminder_enabled` 是业务开关。
- 改 `modules/notification/api/src/scheduler/jobs/report-reminder.jobs.ts` 的两个 no-op handler，让它们只做一件事：在 `EVENT_BUS` 上发布 `notification.schedule.tick` 事件 `{ jobKey, triggeredAt }`（在 notification contract 新增 `notificationEvents.scheduleTick`）。**不在 notification 里做任何日报业务判断**（避免业务逻辑进入共享模块）。
- report api 增加一个订阅器（`OnModuleInit/OnModuleDestroy` 订阅/退订，同 `NotificationEventSubscriber` 形态）：收到 tick 且 jobKey 属于 `report.reminder.due` / `report.reminder.completed` 时调用 `DailyReportReminderService`。jobKey 字符串在 report api 本地镜像（Nx 不允许 report import notification-contract），用 gateway e2e 验证两端一致；M12 迁移调度基建时改 tick 发布者即可。
- report 的调度服务先经 `PLATFORM_ORG_PORT.listActiveEnterpriseIds()` 取 active 企业（新增只读平台端口，D11；安全评审）。对每个企业：**先读 `daily_settings`；没有行（未显式配置时区）→ 整个企业跳过**（不 ensure `daily_deadlines`、不冻结、不发提醒、不补历史；记 debug 日志即可）。已配置企业才 ensure/物化**业务时区的今天**（仅当前日），**今天且 `isScheduledWorkday(D)=true`** 执行未交提醒与交齐检查；对**昨天**仅在已存在 `daily_deadlines` 行时才会做 24h 内的快照补冻/交齐回溯（无行则跳过、不物化、不按当前设置反推历史）。**此外每 tick 还扫描/抢占 grace 内的过期 pending（due/completed，含昨天）并按 §5.6 窗口重验重发；每 tick 也执行 outbox repair（§5.2，不受提醒开关影响）**。任何异常仅记日志，不让调度器崩溃（best-effort，与 M7 同）。**只有配置了 active `report.daily` 定义（至少一个 active 字段、字段类型全部在 §5.1 白名单内）的企业才发提醒**；无定义/不支持字段时跳过（避免催一个填不了的表单）。判断定义经同一 forms 宿主适配器调只读 `getDefinition`（系统调用只带 enterpriseId，不改变 forms 定义 HTTP 的 guard 授权）。
- 两个 job 都触发同一 `onTick(kind)`；内部先做共同的"过期即冻结快照"幂等步骤，再按 kind 做事。未配置企业直接跳过；重复 tick / 两个 job 同分钟触发由唯一约束、lease 与 `reminder_dispatches` 记录约束（正常路径不重复；租约回收的 at-least-once 语义见下）处理。

**触发规则（P-5 已拍板）**：

**可达窗口与 grace（解决日末漏发/跨日不可恢复）**：

- tick 间隔改为 **1 分钟**；`due_reminder_lead_minutes` 合法范围 1–720（最小 1 = tick 间隔；若未来放大 tick 必须同步提高 lead 下界）。`D` 为 `report_date`；定义 `grace_end_at(D) = deadline_at(D) + 24h`（默认常量 `REMINDER_RECOVERY_GRACE_HOURS=24`）。所有窗口以企业业务时区/`daily_deadlines` 行的 instant 为准。
- **新 due 提醒**：仅 `D = 当前业务日 today`、`isScheduledWorkday(D)=true` 且 `due_reminder_at(D) <= now < day_end(D)` 时尝试新建 claim；**超过 `day_end` 不再新建 due**。因此 `deadline=23:59、lead=1` 时 `due=23:58`，23:58 与 23:59 的 1 分钟 tick 均可命中；若整窗没有任何 tick（宕机/抖动）且无既有 pending，该日不补发 due（best-effort）。
- **新 completed 提醒**：`D` 为今天或昨天、`isScheduledWorkday(D)=true`、已有冻结快照、且 `now < grace_end_at(D)` 时仍可新建 claim/发送（覆盖迟交后交齐）。不早于 `deadline_at`。空组不发。
- **已有 pending 的恢复（due 与 completed 同）**：**也要求 `isScheduledWorkday(D)=true`（非应报日不恢复：不抢占；若已持有 pending 则删除本轮 pending，不发送）**；不要求 `D = 今天`——只要 `status='pending'`、`lease_expires_at <= now` 且 `now < grace_end_at(D)`，下一个业务日的 tick 仍可抢占重发；最多到 `grace_end_at(D)`，之后不再抢占/发送，pending 行保留供审计。例：`deadline=23:59`、`lead=1`，23:58 claim 后进程崩溃，10 分钟租约在次日 00:08 到期；次日的 1 分钟 tick 仍可在 24h grace 内抢占并重发（重验通过时）。
- **重验口径**：仍在 `D=今天 && now<day_end` 的 due claim 按原资格（在岗、无版本、开关）；进入 grace 的 due 恢复只重验"该 subject 对 D 仍无任何版本 + `D` 有 `daily_deadlines` 行 + 提醒开关" ，**不再按次日现状重算在岗**；completed 恢复仍重验快照存在、该组仍全部已交、开关；不满足则删除 pending 不发。任何 kind 的非应报日（`isScheduledWorkday(D)=false`）均不发送/删除 pending。

1. **未提交提醒（本人）**：只对当前业务日 D（今天）且 `isScheduledWorkday(D)=true`，`due_reminder_enabled` 为真且已有今日 `daily_deadlines` 行；**新 claim 的触发条件 = `now >= due_reminder_at(D)` 且 `now < day_end(D)`**（`due_reminder_at` 按上文公式物化，**不再要求 tick 恰好落在 `[deadline_at − lead, deadline_at)` 内**）。取当前 active 名册中**此刻在岗**（live 在岗、非快照，走 §5.3 新读方法）且**今天尚无任何版本**的人；dedupe key `due:<date>:<userId>`，**正常路径每人每天只发一次**；租约回收的 at-least-once 可能重发（见第 3 条）。由此：lead 1–4 分钟（due 紧贴 deadline）、lead 720 分钟（due 可能被 clamp 到 00:00）、跨零点（due 被 clamp 到 00:00）以及 tick 抖动/迟到（due 后甚至超过 deadline，但仍在同一业务日内）都确定性命中；**新 due claim 不跨业务日**；但已 claim 的 pending 可在 24h grace 内跨日恢复（见上）。若整个业务日没有 tick 且没有既有 pending（进程长时间停机），该日不补发。**说明**：正常时语义仍是截止前提醒；tick 迟到时允许在 deadline 后、同一业务日内对仍未提交者补发（否则 lead<5 无法命中）；这是 P-5 已拍板的确定性兜底口径。不向负责人发未交名单（产品未要求，作为可选 future）。
2. **交齐提醒（负责人 + 配置角色）**：仅对 `now >= deadline_at`、`isScheduledWorkday(D)=true`、已有冻结快照且 `now < grace_end_at(D)` 的日期（业务时区的今天或回溯昨天）；当 `completed_reminder_enabled` 时，按快照里的**部门**分组；组的应报成员数 > 0 且组内全部应报成员都已有 `daily_reports`（任意版本，含迟交；未报则不算交齐）→ 发提醒。接收人 = 该组快照里的负责人（冻结时经 `PlatformOrgPort.resolveDepartmentManager` 解析并保存 `manager_user_id`，无负责人则只走额外角色）；+ `completed_extra_role_codes` 对应 `listUserIdsByRole` 的 active 用户。去重 `completed:<date>:<departmentId>:<recipientUserId>`，**正常路径每部门每人每天一次**（租约回收 at-least-once 可能重发，见第 3 条）。空组（无人应报）不发。交齐提醒不是在提交时立即发；最早在截止后第一个 tick 发（如果截止前已全部提交，会在截止后通知）。
3. **去重/租约账本（claim + lease + 重试）**：`report.reminder_dispatches` 唯一 `(enterprise_id, dedupe_key)`，字段含 `status(pending|sent)`、`claimed_at`、`lease_expires_at`、`attempts`、`sent_at`。每条 dedupe key 的发送流程：
   - **抢新 claim**：`INSERT ... (status='pending', claimed_at=now(), lease_expires_at=now()+lease, attempts=1) ON CONFLICT (enterprise_id, dedupe_key) DO NOTHING RETURNING id`；返回行 = 本 tick 拥有。
   - **已有行**：`sent` → 跳过（成功不重发）；`pending` 且 `lease_expires_at > now()` → 其他 tick 持有租约，跳过；`pending` 且 `lease_expires_at <= now()` → **抢占过期租约**（单条条件更新防并发双抢）：`UPDATE ... SET claimed_at=now(), lease_expires_at=now()+lease, attempts=attempts+1 WHERE enterprise_id=? AND dedupe_key=? AND status='pending' AND lease_expires_at <= now() RETURNING id`；只有返回行者继续。
- **租约常量**：默认 10 分钟（必须 > 1 分钟 tick 间隔与一次 `NotificationService.create` 的超时上界；M10-1 可按实际发送超时调整，不得短于发送超时或 tick）。**崩溃窗口**：`INSERT pending` 后进程崩溃 → 租约到期 → 后续 tick 抢占并重发，不再永久丢失。
   - **发送前复核候选**：抢到 claim 后按窗口复核：必须 `now < grace_end_at(D)`；若 `D=今天 && now<day_end` 的 due，按原资格（在岗、无版本、开关）；若进入 grace 的 due 恢复，只要求该 subject 对 `D` 仍无任何版本、`D` 有 `daily_deadlines` 行、提醒开关（**不再按次日现状重算在岗**）；completed 要求快照仍在、组仍全部已交、开关。不再符合 → 删除本轮 pending row（不发送；`sent` 行不动），不记为发送。
   - **发送成功**：`UPDATE ... SET status='sent', sent_at=now() WHERE id=?`；后续任何 tick 见 `sent` 永远跳过（成功不重发）。
   - **发送失败**：保留行，`UPDATE ... SET lease_expires_at=now() WHERE id=?`（立即到期，下个 tick 可重抢）并记 `report.daily.reminder.failed` 审计/错误日志（无正文）；不删除记录。若该更新失败，租约自然到期后重试。
   - **at-least-once / 可能重复**：若发送已成功但进程在置 `sent` 前崩溃，或发送返回不确定，租约过期后会被再次抢占并重发；`NotificationService.create` 无幂等键，故**可能重复通知**（同 dedupe key、同文案）。M10 接受 **at-least-once**，不承诺 exactly-once；`sent` 后不再主动重发。若整个业务日无 tick 或候选已失效，仍可能不发送（best-effort）。
   - **审计**：租约过期被抢占时写 `report.daily.reminder.reclaimed`（metadata：kind/reportDate/dedupeKey/attempts；不含正文）；发送失败写 `report.daily.reminder.failed`；正常成功发送不逐条审计（同 M7 低敏高频），只依赖 `reminder_dispatches` 状态与日志/指标。接收人自己去重（如负责人同时是额外角色）。
4. **发送**：经 gateway 宿主适配器（report 出站 port，`report/api` 定义 token，gateway 实现调 `NotificationService.create`）→ `in_app` 落库 + SSE 信号；`sourceModule: 'report'`；`sourceId` 用 `daily:<date>`（due）或 `daily:<date>:<departmentId>`（completed）；不写通知正文以外的字段值。
5. **不通知触发者**：提醒是系统定时任务，无 actor；不计入 `RecipientResolver` 的 `actorUserId` 过滤逻辑。负责人 & 额外角色按设置直接解析（这是 P-9 把配置放 report settings 的原因之一）。
6. **通知文案（最小披露）**：如"今天的日报将于 HH:mm 截止，你尚未提交，请及时填报。"、"XX 部门 YYYY-MM-DD 日报已交齐（N/N）。"；不包含任何日报字段值、不在岗原因或填报内容摘要。`notification.create` 的 `title/content` 由 report 服务生成，`sourceModule/sourceId` 只用于跳转。
7. **没有 HTTP 手动触发提醒**：M10 不开放"立即发送提醒"或任意发通知的端点；提醒只由调度 tick 触发（避免成为绕过业务规则的骚扰面）。测试直接触发 tick/调用 job handler。

### 5.7 前端页面

沿用 presence web 的结构（`modules/presence/web/src/module.ts` 的 `WorkWebModule` + manifest menus/routes + `@work/platform-sdk` runtime）与 UI 还原度门禁（`docs/development-workflow.md` §7）：

| 页面 | 路由 | 菜单权限 | 内容 |
| --- | --- | --- | --- |
| 我的日报 | `/report/daily` | `report:daily:view` | 日期（业务时区的今天，P-4）、截止倒计时；读取 forms 定义并渲染动态字段（`GET /api/forms/definitions/report.daily`）；已提交则按当前版本快照只读回显 + "修订"按钮；提交/修订调 `POST /api/report/daily/submissions`；明示 `deadlineAt` / `firstIsLate` / `currentIsLate`；未配置定义时给出"请管理员配置日报表单"（跳 `/report/daily/definition`，需权限）；无字段权限时只显示元数据提示。 |
| 日报汇总 | `/report/daily/summary` | `report:daily:view` | 日期选择（默认业务时区今天，≤今天）；按部门分组的表：成员、在岗/应报、已报/未报、首次/最近提交、首次/当前迟交标记；行可展开/抽屉查看该人当前版本正文（单独调详情，过 forms 门时展示快照字段；否则显示"无查看字段权限"）；显示 `rosterFrozen`/live 标识、可见 counts 与 `snapshot.expectedCount`（冻结范围口径）；范围外用户看不到。 |
| 日报设置 | `/report/daily/settings` | `report:daily-settings:manage` | 业务时区（默认/建议 `Asia/Shanghai`，首次 PUT 可选任意合法 IANA，首个日行前可改）、截止时间 HH:mm、工作日/例外日期（`workdays`、`excludedDates`、`extraWorkdays`）、到期提醒开关与提前分钟数、交齐提醒开关、额外接收角色 code 列表；保存调 PUT；展示最近更新时间与"当日死线已锁定，改设置从下一应报日生效"提示；仅管理员可见。 |
| 日报表单 | `/report/daily/definition` | `forms:report-definition:manage`（查看需 view） | 字段列表（label、fieldKey、类型轻字段、必填、说明、sortOrder、选项）；读写 forms 定义 API；revision 冲突提示重载；不出现"任意表单/分组"编辑器以外的承诺。 |

- 路由与菜单由 report contract 的前端 `manifest.ts` 提供（新增）；**不得**在 shell 里硬编码业务路由。菜单 permission 使用上述权限码（settings 页菜单需 `report:daily-settings:manage`，定义页菜单需 `forms:report-definition:manage`）。员工主页菜单可用 `report:daily:view`（该权限也用于汇总；员工至少需要 view 才能看本人日报，见 §7）。
- 前端所有请求经 `@work/http-client`，base 用 report manifest 的 `apiPrefix`（`/api/report/`）或 forms 的相对路径；不直接 fetch；不 import 其他模块 web 内部实现。可以像 presence web 的 `modules/presence/web/src/api/forms-mirror.ts` 那样只镜像 forms 定义的 DTO 形状。
- 新页面无既有产品设计稿时按还原度门禁 L2（锚定设计系统/现有页面）；若产品后续给稿则从严 L1。具体门禁级别在任务包中先写明。
- 空/错/加载态：无定义、无权限、无日报、表单 revision 冲突、网络失败分别有明确状态；不得用假数据/占位蒙混。

## 6. 数据模型 / schema（`report.*`，独立迁移入口 `db:migrate:report`）

沿用 M6/M9 的 schema-per-module 规则；report 只写自己的 `report.*`。**新增表**：

```text
report.daily_settings                                 -- 仅管理员首次 PUT（含合法 timezone）成功后才存在；无行=未配置（不懒创建）
  enterprise_id uuid primary key
  timezone varchar(64) not null                          -- IANA 时区；P-4 默认/建议 Asia/Shanghai，首次 PUT 可填任意合法 IANA，企业级唯一
  deadline_time varchar(5) not null                      -- HH:mm，按业务时区；P-4 已拍板默认 18:00
  due_reminder_enabled boolean not null default true
  due_reminder_lead_minutes integer not null default 30  -- 1..720；P-4 已拍板默认 30
  completed_reminder_enabled boolean not null default true
  completed_extra_role_codes jsonb not null default '[]'::jsonb  -- string[]
  updated_by uuid null
  created_at timestamptz not null default now()
  updated_at timestamptz not null default now()
  workdays jsonb not null default '[1,2,3,4,5]'::jsonb  -- number[]，ISO 1=Mon..7=Sun；P-15 默认周一至周五
  excluded_dates jsonb not null default '[]'::jsonb     -- string[]（DTO excludedDates）YYYY-MM-DD 业务时区本地日，节假日/休息例外
  extra_workdays jsonb not null default '[]'::jsonb     -- string[]（DTO extraWorkdays）YYYY-MM-DD 业务时区本地日，调休工作日例外
  -- CHECK: deadline_time ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'; lead between 1 and 720;
  -- jsonb_typeof(completed_extra_role_codes) = 'array'; workdays 为唯一整数 1..7；excluded/extra 为去重合法日期且不得同日

report.daily_deadlines                               -- 每企业每业务日的"当日死线"（仅已配置 daily_settings 后、当前业务日首次需要时物化；之后不可变）
  enterprise_id uuid not null
  report_date date not null
  timezone varchar(64) not null
  deadline_time varchar(5) not null
  due_reminder_lead_minutes integer not null
  deadline_at timestamptz not null                   -- report_date + deadline_time 在 business timezone 的 instant
  due_reminder_at timestamptz not null               -- max(day_start, deadline_at - lead)；不早于当日 00:00
  created_at timestamptz not null default now()
  primary key (enterprise_id, report_date)

report.daily_reports
  id uuid primary key
  enterprise_id uuid not null
  report_date date not null                             -- 企业业务时区的日历日
  subject_id uuid not null                              -- platform employee id（不建跨 schema FK）
  current_version_no integer not null
  current_form_record_id uuid not null                  -- forms.form_records.id（不建跨 schema FK）
  first_submitted_at timestamptz not null
  first_is_late boolean not null
  latest_submitted_at timestamptz not null
  created_at timestamptz not null default now()
  updated_at timestamptz not null default now()
  unique (enterprise_id, report_date, subject_id)
  unique (enterprise_id, id)

report.daily_report_versions
  id uuid primary key
  enterprise_id uuid not null
  report_id uuid not null
  version_no integer not null
  form_record_id uuid not null
  definition_revision integer not null
  submitted_by uuid not null
  submitted_at timestamptz not null
  deadline_at timestamptz not null
  is_late boolean not null
  created_at timestamptz not null default now()
  unique (enterprise_id, report_id, version_no)
  unique (enterprise_id, form_record_id)
  foreign key (enterprise_id, report_id) references report.daily_reports(enterprise_id, id)

report.daily_report_orphans                          -- forms 已建记录但 report 落库失败的孤儿台账（不展示、不自动重挂）
  id uuid primary key
  enterprise_id uuid not null
  report_date date not null
  subject_id uuid not null
  form_record_id uuid not null
  submitted_by uuid not null
  reason varchar(64) not null                        -- 如 'report_persist_failed'
  status varchar(16) not null default 'open'         -- 'open' | 'discarded'
  created_at timestamptz not null default now()
  resolved_at timestamptz null
  unique (enterprise_id, form_record_id)
  -- CHECK status in ('open','discarded')

report.daily_submit_outbox                           -- 提交事务内落盘的最小 outbox；事务提交后补偿审计/事件（不含字段值）
  id uuid primary key
  enterprise_id uuid not null
  report_id uuid not null
  version_no integer not null
  report_date date not null
  subject_id uuid not null
  form_record_id uuid not null
  definition_revision integer not null
  submitted_by uuid not null
  submitted_at timestamptz not null
  is_late boolean not null
  trace_id varchar(128) null
  audit_state varchar(16) not null default 'pending'   -- 'pending' | 'done'
  event_state varchar(16) not null default 'pending'   -- 'pending' | 'done'
  attempts integer not null default 0
  lease_expires_at timestamptz null                    -- dispatch lease（并发 worker 防重）
  created_at timestamptz not null default now()
  updated_at timestamptz not null default now()
  unique (enterprise_id, report_id, version_no)
  -- CHECK audit_state in ('pending','done'), event_state in ('pending','done'), attempts >= 0

report.daily_rosters                                -- 应报日每企业/日的冻结头（应报日零应报也有行；非应报日无行）
  enterprise_id uuid not null
  report_date date not null
  deadline_at timestamptz not null
  frozen_at timestamptz not null
  expected_count integer not null
  created_at timestamptz not null default now()
  primary key (enterprise_id, report_date)

report.daily_expected_members                       -- 冻结的应报名单（不可变）
  enterprise_id uuid not null
  report_date date not null
  subject_id uuid not null
  employee_no varchar(64) not null
  name varchar(128) not null
  department_id uuid null
  department_name varchar(128) null
  manager_user_id uuid null                           -- 冻结时解析的部门负责人
  created_at timestamptz not null default now()
  primary key (enterprise_id, report_date, subject_id)
  foreign key (enterprise_id, report_date) references report.daily_rosters(enterprise_id, report_date)

report.reminder_dispatches                           -- 提醒去重 + lease 账本
  id uuid primary key
  enterprise_id uuid not null
  report_date date not null
  kind varchar(16) not null                           -- 'due' | 'completed'
  dedupe_key varchar(256) not null
  recipient_user_id uuid not null
  status varchar(16) not null default 'pending'       -- 'pending' | 'sent'
  claimed_at timestamptz not null                     -- 最近一次拿到 claim 的时间
  lease_expires_at timestamptz not null               -- pending 的租约到期时刻；到期后允许条件抢占
  attempts integer not null default 0                 -- 抢占次数（insert=1，每次过期重抢+1）
  created_at timestamptz not null default now()
  sent_at timestamptz null
  unique (enterprise_id, dedupe_key)
  -- CHECK kind in ('due','completed'), status in ('pending','sent'), attempts >= 0
```

- **P-15 已拍板**：`daily_settings` 含 `workdays`（默认周一至周五）与休息日/调休例外日期（`excludedDates` / `extraWorkdays`，字段名/类型随 M10-1 冻结）；在 M10-1 的迁移一起落。
- 索引：`daily_reports (enterprise_id, report_date)`（汇总）；`daily_report_versions (enterprise_id, report_id)`；`daily_expected_members (enterprise_id, report_date, department_id)`；`reminder_dispatches (enterprise_id, report_date, kind, status, lease_expires_at)`（租约过期监控/回收；按 dedupe_key 的抢占走唯一约束）；`daily_submit_outbox (enterprise_id, audit_state, event_state, lease_expires_at)`（`repairOutbox` 扫描）；`daily_deadlines` 主键即查询键；`daily_rosters` 主键即查询键。以真实查询计划复核后落迁移。
- `daily_report_orphans` 只存 id/原因，不存字段值；唯一 `(enterprise_id, form_record_id)` 防重复登记；不对用户 API 暴露（运维/审计查询）。`daily_deadlines` 不因任何历史读请求补写（见 §5.6 的"仅当前业务日 ensure"）。
- `daily_settings` **不 seed、不懒创建**：新企业无行 = 未配置（不产生 `daily_deadlines`）；仅首次管理员 `PUT`（含合法 `timezone`）成功才写 row。`reminder_dispatches` 的 `claimed_at`/`lease_expires_at`/`attempts` 为 claim/lease 必要字段（§5.6/D16）。
- `report.schema_migrations` 由迁移 runner 建（沿用 presence/forms 模式：`modules/report/api/src/db/migrations/*.sql` + `src/db/migrate.ts`，`CREATE SCHEMA IF NOT EXISTS report`）。
- **不建跨 schema 外键**：`form_record_id`、`subject_id`、`manager_user_id` 都是 opaque id（跨 schema 只经公开端口/API 校验）；`forms.*` 与 `report.*` 各自拥有迁移。
- **Drizzle**：模块 schema 沿用现有 SQL migration 模式；如 `db:generate` 配置只覆盖 platform，不要为 report 硬加 drizzle 生成混入 platform 迁移。Drizzle TS schema 可加在 report/api 内（如需 repository 类型），与 SQL 对齐。
- **Repository**：postgres + in-memory 双实现（`REPORT_REPOSITORY_DRIVER=memory` 或沿用 `PLATFORM_REPOSITORY_DRIVER=memory` 的现有测试习惯，切片开工时按 presence/forms 现行规则选一个并保证 e2e 可跑）；新增 `test:db` entry 的 `postgres-report.repository.integration.spec.ts`；真实 PG-gated 测试必须能 red（环境变量缺失会 skip 的"假绿"按现有规约检查）。
- **forms 侧无迁移/无新表**：不改 `forms.*` schema；不改 forms HTTP 路由；不改 record API 泛化（M9-2 已提供 service 级 append/create/getRecordById）。

## 7. 权限与角色配置

### 7.1 权限点清单

| 权限码 | 归属 | 状态 | 说明 |
| --- | --- | --- | --- |
| `report:daily:create` | report（已存在） | 激活 / seed | 提交（含修订）本人日报；配合 `forms:record:submit`。M10 之前 manifest disabled 所以未真的进 seed；M10 激活后生效。 |
| `report:daily:view` | report（**新增**） | 本期做 | 查看范围内日报（我的日报、汇总、详情 metadata）。数据范围由 `report` scope 决定；建议与汇总共用（P-7）。 |
| `report:daily-settings:manage` | report（**新增**） | 本期做 | 修改截止时间/提醒开关/提前分钟/交齐提醒额外角色 code；含写审计。 |
| `report:weekly:create` | report（已存在） | 预留 / **不 seed** | 周报创建；不进入 active manifest，待周报切片启用。 |
| `report:weekly:view` | report（已存在） | 预留 / **不 seed** | 周报查看；同上。 |
| `forms:report-definition:view` | forms（已存在且已 seed） | 复用 | 读取 `report.daily` 定义（填报页加载字段、配置页读取）。 |
| `forms:report-definition:manage` | forms（已存在且已 seed） | 复用 | 配置日报表单/板块字段（"自定义日报表单"功能权限）。 |
| `forms:record:submit` | forms（已存在且已 seed） | 复用 | 填报日报时 `FormsService.createRecord` 的门；员工角色必须一起具备。 |
| `forms:record:view` | forms（已存在且已 seed） | 复用 | 读取日报字段正文（含本人）；无它时只返回 metadata、内容不返回（`contentAvailable:false`）。 |

- **不新增** summary 专属权限、HR 专属权限、definition 专属 report 权限。角色权限校验统一由 gateway 全局 `PlatformAuthGuard` + `PermissionGuard` + controller `@RequirePermissions(...)`；表单记录门由 forms service 自己做（不要因为 report API 过了 `report:daily:view` 就跳过传 `currentUser`）。
- **manifest 变更**：M10 第一次用权限的切片把 `reportPlatformManifest.status` 从 `disabled` 改为 `active`，且 active manifest 的 permissions **只列**日报权限（`daily:create` 已有、`daily:view`、`daily-settings:manage`）；`report:weekly:*` 从 active manifest 的 permissions 里去掉（常量保留在 `permissions.ts`）。`seed-data.spec.ts` 同步把 "disabled" 断言翻为 "active"，保持 `report:weekly:view` 不进 seed 的断言；`menus` 在对应 web 切片加入（带权限码）。
- **`report:daily:view` 的无权限行为**：不持有该权限时，所有日报读接口 403（permission guard）；只有 forms 记录门失败而 report view 有权限时是"内容不可见"而非 403（见 D8）。`report:daily:create` 不隐含 view：员工角色请同时授予。
- **设置读取的 OR 权限（本轮修复）**：`GET /api/report/daily/settings` 允许 `report:daily:view` **或** `report:daily-settings:manage`；`PUT` 仍必须 `report:daily-settings:manage`。现有 `PermissionGuard` 对 `@RequirePermissions(...)` 是 **every/ALL** 语义，不能传两个 code 当 OR，也**不修改**该全局守卫；按 `FormsDefinitionPermissionGuard` 先例在 report/api 加 route-local `ReportDailySettingsReadGuard`（`CanActivate` 读 `request.currentUser.permissions` 的 set，含任一 code 放行，否则 `ForbiddenException('权限不足')`），GET handler 用 `@UseGuards(ReportDailySettingsReadGuard)` 且**不写 `@RequirePermissions`**（PermissionGuard 对无声明路由放行；`PlatformAuthGuard` 仍全局生效）；PUT 仍 `@RequirePermissions('report:daily-settings:manage')`。仅持有 settings manage 的角色可 GET 设置页、无需额外 view；仅 view 可读不可写；两者皆无 403。

### 7.2 角色/范围配置（不新增 seed 角色）

沿用 M5：**只 seed 系统管理员**；管理员角色会自动获得每个 active manifest 的全部权限（`grantRolePermissions` 遍历 `platformSeedPermissions`），所以 report manifest 激活并重新 seed 后，系统管理员自动拥有上述所有 report 权限；其他角色由管理员在角色管理 UI 创建/授权。建议模板（文档/runbook/验收用，不是 seed）：

| 角色模板（管理员自建） | 功能权限（至少） | `report` 数据范围 | 说明 |
| --- | --- | --- | --- |
| 普通员工 | `report:daily:create`、`report:daily:view`、`forms:record:submit`、`forms:record:view`、`forms:report-definition:view` | 不配置（缺省 self） | 只能看/填本人；填报表单需读定义。 |
| 部门负责人 | 普通员工那组 + `report:daily:view`（同组已含）+ `forms:record:view` | `department`（多层后可用 `department_tree`） | 本部门汇总/详情；若还需要 presence 看板，另按 presence 权限配置（与日报 scope 正交）。 |
| 公司负责人 / 助理 | `report:daily:create`、`report:daily:view`、`forms:record:submit/view`、`forms:report-definition:view`（如需） | `company` | 全公司范围；看正文仍需 `forms:record:view`。 |
| HR | **员工基线**（`report:daily:create`、`report:daily:view`、`forms:record:submit/view`、`forms:report-definition:view`）+ 职责权限（`forms:report-definition:manage`、`report:daily-settings:manage`） | **默认不配置**（缺省 self；能看本人、不看他人）；要"全公司"则由管理员确认 `report:daily:view` + `forms:record:view` 后显式设 `company` | 与员工基线一致：默认仍可看/填本人日报；"默认不看"只表示不配置 report=company。按产品 §2.2，角色编辑把 `report` 改为 `company` 后即可看全公司（正文还需 forms 门）。 |
| 系统管理员 | 全部 active manifest 权限（自动 seed） | 现有 seed：三类均 `company` | 不新增特殊逻辑。 |

- "HR 默认不看但可配置"的落地**只有角色数据范围 + 功能权限**两步：HR 保留员工基线（`report:daily:view`/`create` 等 + `report` 缺省 self），因此**本人日报可见/可填**；"默认不看"指不配置 `report=company`（看不到他人）。要给 HR 看全公司：① 确保 `report:daily:view` 与 `forms:record:view`（否则只看状态看不到正文）；② 把 `report` 数据范围设 `company`；③ 如需改截止/提醒配置再加 `report:daily-settings:manage`。**不要**为了"HR 默认不看"而删掉 HR 的 `report:daily:view`——那会让 HR 连本人日报也 403。**不需要**代码特判 HR，也不要 seed 固定 HR 角色（M5 §5.6）。多角色取最宽：若 HR 通过兼任角色拿到 company，也视为已配置；管理员需知悉这一点。
- 不新增"日报管理员"角色；该说法对应 `forms:report-definition:manage` 功能权限（可挂助理/HR）。 
- 默认角色补权限：**没有已 seed 的非管理员角色可补**；M10 切片验收须在测试/runbook 中按上表创建角色并验证。若未来新增 seed 角色模板，属于另案，不在 M10。
- **设置页权限组合验收**：`GET /settings` 对 `report:daily:view` OR `report:daily-settings:manage` 放行，所以**只持有 `report:daily-settings:manage`、没有 view 的管理员也能打开/读取设置页**（route-local `ReportDailySettingsReadGuard`）；`PUT` 仍仅 manage。测试必须覆盖三种角色：view-only（GET 200 / PUT 403）、manage-only（GET 200 / PUT 200）、两者皆无（GET 403）。
- **Nx 边界例外（唯一）**：report/api 的 `scope:report` 将允许 `scope:platform`，**仅为 import `PlatformModule` 以注入 `@work/platform-contract` 的端口**（`PLATFORM_SCOPE_SERVICE`、`PLATFORM_AUDIT_SERVICE`、`PLATFORM_EMPLOYEE_LOOKUP_SERVICE`、`PLATFORM_ORG_PORT`），与 presence/forms 现状一致；**不得** import forms/presence/notification 的 contract 或 api，也不得 import `apps/platform-api/src` 内部路径。跨模块能力仍只经 report 自己的出站端口 + gateway 宿主适配器。

## 8. API 契约

- 前缀与装配：report manifest `apiPrefix: '/api/report'`、`webEntry: '/report'`。controller 路径 `@Controller('report/daily')`（gateway 全局 `api` 前缀 → `/api/report/daily/...`）。须在 `apps/gateway-api/src/gateway.module.ts` 装配 `ReportModule` 与新的宿主适配器；所有 controller 经全局 guard，`@RequirePermissions(...)` 显式声明；请求体用 `dtoValidationPipe` + DTO 校验。前端一律 `@work/http-client`。
- 统一错误信封：沿用 `ApiExceptionFilter`/`createErrorResponse`：

```json
{ "success": false, "code": "REPORT_DAILY_FORM_NOT_CONFIGURED", "message": "请先配置日报表单", "traceId": "…", "details": {} }
```

  - 401/403 由全局 guard 产生；400 参数/日期/设置不合法；404 不存在或不在 scope（不泄露存在性）；409 定义 revision 冲突/日报未配置/并发冲突/历史日期无已持久化 deadline/设置未配置；500 通用不泄露内部信息。模块自定义 code 用 `REPORT_*`：`REPORT_DAILY_FORM_NOT_CONFIGURED`、`REPORT_DAILY_DEFINITION_CHANGED`、`REPORT_DAILY_NOT_FOUND`、`REPORT_DAILY_INVALID_DATE`、`REPORT_DAILY_HISTORY_UNAVAILABLE`、`REPORT_DAILY_SETTINGS_NOT_CONFIGURED`、`REPORT_DAILY_SETTINGS_INVALID`、`REPORT_DAILY_UNSUPPORTED_FIELD_TYPE`）；其余沿用 Nest 异常 → filter 的 `HTTP_xxx`。
- 日期/时间格式：`date` 参数 `YYYY-MM-DD`（企业业务时区日历日，P-4）；时间戳一律 ISO 8601 UTC（`…Z`）；服务端生成，不信任客户端时间；未给 `date` 默认业务时区今天。`date > today` → 400 `REPORT_DAILY_INVALID_DATE`；`date < today` 必须已有 `daily_deadlines` 行，否则 409 `REPORT_DAILY_HISTORY_UNAVAILABLE`（`details.reason='DAILY_DEADLINE_NOT_MATERIALIZED'`，不用当前设置回推）；今天允许 ensure（懒物化）当天的行。
- **未配置 settings**：`daily_settings` 无行时，`me` / `summary` / `reports/:subjectId` / `POST submissions` 一律 **409 `REPORT_DAILY_SETTINGS_NOT_CONFIGURED`**（优先于日期/历史/forms 定义错误）；`GET /settings` 例外，返回 200 `configured:false` + 建议默认值（不落库）；首次 `PUT` 必须带合法 IANA `timezone`（缺失/非法 → 400 `REPORT_DAILY_SETTINGS_INVALID`）才创建行。
- **forms 落库后 audit/event 失败**：report API **不得返回成功**（统一错误 envelope；非成功状态码，不把 forms 内部异常文本/栈透出），不写 header/version；以 callback receipt 的 `formRecordId` 写 orphan 台账与 `report.daily.submit.orphaned` 审计/告警；`traceId` 保留。
- **report 事务提交后 audit/event 失败**：**以 report 事务提交为成功点**，仍返回 201 + DTO；不因后置 audit/event 失败返回错误/要求重试；`daily_submit_outbox` 保留 pending 由 tick 重试；可能重复 audit/event（at-least-once），不承诺必达；见 §5.2/§9/§10。
- DTO（放在 `modules/report/contract`；最终字段名由 M10-1 任务包冻结）：

```ts
export interface DailyReportFieldValueDto {
  fieldKey: string;
  fieldLabelSnapshot: string;
  fieldTypeSnapshot: string;
  value: unknown;
  displaySnapshot?: unknown;
  sortOrderSnapshot: number;
}

export interface DailyReportDto {
  id: string;
  reportDate: string;            // YYYY-MM-DD, 企业业务时区（P-4）
  subjectId: string;
  versionNo: number;
  formRecordId: string;
  definitionRevision: number;
  firstSubmittedAt: string;      // ISO UTC
  latestSubmittedAt: string;
  firstIsLate: boolean;          // 首次提交是否迟于当日 daily_deadlines.deadline_at
  currentIsLate: boolean;        // 当前/最新版本是否迟于当日 deadline_at（迟交修订可表达）
  deadlineAt: string;            // 当日 daily_deadlines.deadline_at（ISO UTC）
}

export interface MyDailyReportDto {
  reportDate: string;
  deadlineAt: string;
  submitted: boolean;
  report?: DailyReportDto;
  fields?: DailyReportFieldValueDto[] | null;
  contentAvailable: boolean;
}

export interface DailySummaryItemDto {
  subjectId: string;
  employeeNo: string;
  name: string;
  departmentId?: string;
  departmentName?: string;
  onDuty: boolean;               // 派生布尔，不含 presence 明细
  expected: boolean;             // onDuty 且属于应报快照/预览
  submitted: boolean;
  versionNo?: number;
  firstSubmittedAt?: string;
  latestSubmittedAt?: string;
  firstIsLate?: boolean;
  currentIsLate?: boolean;       // 当前版本迟交（首次按时但迟交修订时为 true）
  reportId?: string;
}

export interface DailySummaryDto {
  reportDate: string;
  timezone: string;              // 企业业务时区（P-4）
  deadlineAt: string;
  rosterSource: 'snapshot' | 'live';
  rosterFrozen: boolean;
  snapshot: {
    frozenAt?: string;
    expectedCount: number | null; // 冻结应报名单中属于查看者数据范围的数量；未冻结为 null；与 counts.expected 可不同
  };
  generatedAt: string;
  counts: {
    rows: number;                // 当前可见行数
    expected: number;            // 当前可见行中的应报人数
    submitted: number;           // 可见 expected 中已有任一版本
    onTime: number;              // 可见 expected 中 firstIsLate=false
    late: number;                // 可见 expected 中 firstIsLate=true
    lateRevisions: number;       // 可见 expected 中 firstIsLate=false 且 currentIsLate=true
    notSubmitted: number;        // 可见 expected 中无任何版本
  };
  items: DailySummaryItemDto[];
}

export interface DailyReportSettingsDto {
  configured: boolean;            // false = 未保存过设置；以下字段是建议默认值（不落库）；true = 已保存
  timezone: string;               // 企业业务时区；P-4 默认/建议 Asia/Shanghai，首次 PUT 可选任意合法 IANA
  workdays: number[];             // ISO 1=Mon..7=Sun；默认 [1,2,3,4,5]；P-15
  excludedDates: string[];        // YYYY-MM-DD 业务时区本地日；节假日/休息例外
  extraWorkdays: string[];        // YYYY-MM-DD 业务时区本地日；调休工作日例外（不得与 excludedDates 同日）
  deadlineTime: string;           // HH:mm，按业务时区
  dueReminderEnabled: boolean;
  dueReminderLeadMinutes: number; // 1..720
  completedReminderEnabled: boolean;
  completedExtraRoleCodes: string[];
  updatedAt?: string;
}

export interface SubmitDailyReportInputDto {
  definitionRevision: number;
  values: Array<{ fieldKey: string; value: unknown }>;
}
```

- 端点（均需登录 + 全局 guard；`report` scope 规则见 §5.4）：

| 方法 | 路径 | 权限 | 行为 |
| --- | --- | --- | --- |
| GET | `/api/report/daily/me?date=` | `report:daily:view` | 本人某日日报 metadata + 当前版本字段快照（字段走 forms 门，无门时 `contentAvailable:false`）。未提交返回 `submitted:false` + `deadlineAt`。过去日期无 `daily_deadlines` 行 → 409 `REPORT_DAILY_HISTORY_UNAVAILABLE`。 |
| POST | `/api/report/daily/submissions` | `report:daily:create` | 提交/修订**业务时区的今天**的本人日报；body `{definitionRevision, values}`；经 report 字段类型白名单（§5.1）→ forms `createRecord` append → 新版本；返回当前日报 DTO。禁止传 subjectId/enterpriseId/date/isLate。 |
| GET | `/api/report/daily/summary?date=` | `report:daily:view` | 范围内成员汇总 metadata（不返回字段正文）；scope + live/snapshot 规则见 §5.4；按实时名册范围过滤，范围外不出现。过去日期无 `daily_deadlines` 行 → 409 `REPORT_DAILY_HISTORY_UNAVAILABLE`（不猜截止时刻）。 |
| GET | `/api/report/daily/reports/:subjectId?date=` | `report:daily:view` | 范围内某人某日详情 metadata + fields（forms `getRecordById` 门，无门时 `contentAvailable:false`）；越权/不存在 404。过去日期无 `daily_deadlines` 行 → 409 `REPORT_DAILY_HISTORY_UNAVAILABLE`。 |
| GET | `/api/report/daily/settings` | `report:daily:view` **OR** `report:daily-settings:manage` | 已配置：`configured:true` + 存储值；未配置：200 `configured:false` + 建议默认值（**不写库**）。OR 校验由 report 本地 `ReportDailySettingsReadGuard` 承担（§7.1），PUT 仍 manage。 |
| PUT | `/api/report/daily/settings` | `report:daily-settings:manage` | **首次 PUT 必须带合法 IANA `timezone` 并创建 `daily_settings` 行**（不物化 `daily_deadlines`）；之后 `timezone` 仅在尚无任何 `daily_deadlines` 行时可改、有行后 409；同一请求同时改 timezone+deadline 按 §5.6 PUT 顺序（先新时区、不按旧设置物化）；timezone 不变时 deadline/lead 改动先固化当日、只对下一应报日生效；校验 `workdays`/`excludedDates`/`extraWorkdays`（400 `REPORT_DAILY_SETTINGS_INVALID`）与提醒字段并审计。 |

- **定义与表单**（不在 `/api/report` 下，复用 forms 既有 API，前端直接调用）：`GET /api/forms/definitions/report.daily`（`forms:report-definition:view`）、`PUT /api/forms/definitions/report.daily`（`forms:report-definition:manage`，body `{revision, fields}`）。不在 report 侧再包一层代理。
- **带 `date` 读接口的统一历史规则**：**前提是 `daily_settings` 已配置；未配置 → 409 `REPORT_DAILY_SETTINGS_NOT_CONFIGURED`（`GET /settings` 例外）**。已配置时，`date = today` 可以 ensure 当天的 `daily_deadlines`（tick/读取/提交首次需要时）；`date < today` **只读**已有的 `daily_deadlines` 行，没有行就 409 `REPORT_DAILY_HISTORY_UNAVAILABLE`（`details: { reportDate, reason: 'DAILY_DEADLINE_NOT_MATERIALIZED' }`），不能拿当前设置重新计算历史截止；`date > today` 400 `REPORT_DAILY_INVALID_DATE`。历史有 deadline 行但无冻结快照时，summary 可按该行 deadline 回退 live 并标 `rosterFrozen:false`（未冻结），不是不可用。未来日期提前配置在 M10 不提供；若后续加入，必须先显式存在 `daily_deadlines` 行。
- 提交 API 由 DTO 白名单校验（`dtoValidationPipe` + class-validator；未知字段/重复 fieldKey 拒绝；`definitionRevision` 为非负整数；values 大小与字段限制最终由 forms 校验，超限 400）。错误不返回 forms/stack/内部路径。
- 本期 summary 不分页（产品规模几百人，且返回范围内完整名册）；如超出规模再在后续切片加分页/上限。所有响应字段用 contract DTO；不返回数据库行。
- 示例（非规范、仅示意）：
  - `POST /api/report/daily/submissions` → `201 { "id": "...", "reportDate": "2026-10-05", "versionNo": 1, "formRecordId": "...", "definitionRevision": 2, "firstIsLate": false, "currentIsLate": false }`
  - `GET /api/report/daily/summary?date=2026-10-05` → `{ "reportDate": "2026-10-05", "timezone": "<业务时区>", "deadlineAt": "<当日 daily_deadlines.deadline_at>", "rosterFrozen": true, "snapshot": { "frozenAt": "...", "expectedCount": 12 }, "counts": { "rows": 12, "expected": 12, ... }, "items": [...] }`（具体 ISO 时间按租户已配置的 IANA 时区（默认/建议 `Asia/Shanghai`）+ deadlineTime 解析）。

## 9. 事件、通知与调度信号

- **新事件 `report.daily.submitted`**（添加在 `modules/report/contract/src/events.ts`）：每次成功的版本提交**最终**发布（经 `report.daily_submit_outbox` 的 at-least-once dispatch，**可能因重试重复**；不是 exactly-once）；由 report 的 outbox dispatcher 通过 `EVENT_BUS` 发布，`source: 'report.api'`、`traceId`。消费者应以 `(reportId, versionNo)` 幂等去重（M10 暂无强制订阅者）。最小 payload（**不含**字段值/标签/备注/任何正文）：
  ```text
  { enterpriseId, reportId, reportDate, subjectId, versionNo, isLate, submittedBy, submittedAt }
  ```
  `isLate` 是该版本（版本行）相对当日 `deadline_at` 的迟交标记；DTO 的 `firstIsLate`/`currentIsLate` 分别取首版/当前版本。
  发布发生在 report 事务提交之后；**发布失败不回滚提交、不影响客户端成功响应**，由 outbox 重试（§5.2 的 outbox 补偿）。本期没有必须订阅它的通知器；M7 的 `trigger_config` 不为它开通（如未来要事件驱动通知再另案）。通知/提醒不靠它触发（靠调度 tick），避免提交时立即发"交齐"破坏快照口径。
- **`report.weekly.submitted`**：保持 contract 常量；本期不发布、不 seed 权限、无处理器。
- **调度信号 `notification.schedule.tick`**（notification contract 新增，`notificationEvents.scheduleTick`）：由 `ReportReminderDueJob` / `ReportReminderCompletedJob` 的 handler 在 tick 时发布 `{ jobKey, triggeredAt }`；属于基础设施信号，不是对外业务事件；report 订阅按 jobKey 分派。payload 不含企业数据、无字段值。 
- **站内通知**：由 report 的 reminder 服务经网关适配器调用 `NotificationService.create`（`NOTIFICATION_SERVICE` 的公开实现）生成；沿用 M7 的通知持久化、已读/未读与 SSE 信号（SSE 只是信号，事实源仍 REST）。不新增通知渠道，不调用 external IM。通知标题/正文仅见 §5.6 最小文案；不得含字段值、状态原因、详细信息。
- **调度**：沿用 `@nestjs/schedule` 的动态 `CronJob`（M7）；两个 report job 在 `notification.schedule_config` 中 M10 迁移启用并固定 **`* * * * *`（每 1 分钟）**，**in-memory 默认同步改**（§5.6）；`ScheduledJobDefinition` handler 不拿参数，自行用 `new Date()`/`triggeredAt`。跨业务日/失败行为见 §5.6。当前单实例 best-effort 的已知限制（多副本重复）沿用 M7；不在 M10 解决。
- **事件/通知的审计边界**：通知逐条不写 platform 审计（同 M7：高频低敏）；失败仅日志；`report.reminder_dispatches` 表是去重/租约事实源，不是审计替代。租约过期抢占写 `report.daily.reminder.reclaimed`、发送失败写 `report.daily.reminder.failed`；需要审计的提醒异常另加结构化日志（不含正文）。

## 10. 审计

沿用 `PLATFORM_AUDIT_SERVICE`（业务模块只调端口，不读 platform 表）。最小 metadata（**不写字段值全文、不写通知正文**）：

| action | 触发 | metadata 最小集 |
| --- | --- | --- |
| `report.daily.submit` | 每次提交/修订成功；由 `daily_submit_outbox` 在事务提交后派发成功写出（at-least-once，重复 audit 可能） | `reportId, reportDate, versionNo, formRecordId, definitionRevision, isLate` |
| `report.daily.submit.orphaned` | forms 记录已建，但 forms audit/event 后置步骤或 report header/version 最终失败 | `reportDate, subjectId, formRecordId, reason`（`report_persist_failed` / `forms_post_persist_failed`；**不写字段值**，不写 stage） |
| `report.daily.settings.update` | 修改日报设置 | 变更字段名 + 前后值（deadlineTime/提醒开关/角色 code 等；非敏感） |
| `report.daily.roster.freeze`（系统） | 应报日截止快照冻结一次 | `reportDate, expectedCount, deadlineAt, frozenAt`（无员工明细） |
| `report.daily.reminder.reclaimed` | 过期 pending claim 被抢占重发（租约回收） | `kind, reportDate, dedupeKey, attempts`（不含正文） |
| `report.daily.reminder.failed` | 提醒发送失败释放租约 / claim 异常 | `kind, reportDate, errorCategory`（不含接收人正文） |

- 表单定义变更的审计由 forms 既有 `forms.definition.update` 负责（M6）；字段值提交的 forms 审计由 forms 既有 `forms.record.create` 负责（含 slotKey/recordId/subjectType/subjectId，不含值）。report 只补自己的业务审计。
- 通知生成/已读逐条不写审计（同 M7）；提醒去重 + 租约账本（`report.reminder_dispatches`）保留供排障。正常成功发送不逐条审计；租约过期抢占写 `report.daily.reminder.reclaimed`，发送失败写 `report.daily.reminder.failed`；at-least-once 可能重复的通知不产生重复审计，以账本 attempts/状态为准。
- 孤儿：`report.daily_report_orphans` 是 durable 台账（仅 id/原因、不存字段值）；审计 `report.daily.submit.orphaned` + 结构化错误日志/告警同写。它是审计补充而非替代；连孤儿表也无法写入时至少留日志与 forms 既有 `forms.record.create` 审计/事件。
- forms 落库后步骤失败：audit 失败时 forms 的 `forms.record.create` 审计可能缺失，event 失败时该审计存在但 `forms.record.created` 事件未发布；两种都以 callback 拿到的精确 `formRecordId` 写 `daily_report_orphans` 与 `report.daily.submit.orphaned` 作为补偿证据，**reason 统一 `forms_post_persist_failed`**（不区分阶段）；原始异常信息只进错误日志。**不重放 forms event、不补写 forms audit、不把失败伪装成成功**；告警日志带 `formRecordId` 与原始错误，不带字段值。
- **post-commit 补偿的审计语义**：`report.daily.submit` 由 `report.daily_submit_outbox` 在 report 事务提交后派发；audit 成功才置 `audit_state='done'`，失败保留 pending 由 tick 重试；**at-least-once，状态回写失败/崩溃时可能重复 audit**（重复 audit 不代表重复提交；outbox 是去重/对账证据）。审计写入失败**不得**把已成功提交变成 500；outbox 重试与告警（结构化 ERROR 日志/指标，attempts>=3 升级）负责；audit 自身不可用时无法写平台审计，以 outbox 行 + 日志为准。**客户端成功 ≠ 审计/事件已完成**。
- 提交失败/越权（forms 门）沿既有异常处理与日志；不把字段值写入日志。

## 11. 安全要求（评审重点）

- **数据范围越权**：所有 report 查询必须先用 `resolveScope(currentUser, 'report')` 并在 service 层按实时名册/ `matchesScope` 过滤；`summary` 只返回范围内名册，`reports/:subjectId` 对范围外或不存在统一 404（不泄露存在性）；不信任客户端传来的 enterpriseId/departmentId/scope/role；`enterpriseId` 只取 `currentUser.enterpriseId`。`custom`/空由平台降级 self。多角色最宽规则是既有行为，文档告知管理员。
- **HR 默认不看**：没有代码特判；HR 保留员工基线（含 `report:daily:view`/`create`）与 `report` 缺省 self，因此本人日报可看可填；默认只是不配置 `report=company`，所以看不到他人。配置指南（§7.2）必须说明要看他人需 `report:daily:view` + `forms:record:view` + `report=company`；不要因"默认不看"去掉 HR 的 `report:daily:view`（否则本人日报也 403），也不要因 seed/迁移默认给 HR company 范围。
- **汇总页字段暴露 / forms 门**：`report:daily:view` 不授权 forms 字段值。正文只经 `FormsService.getRecordById` 返回，由 forms 自己校验 `forms:record:view` + slot `dataType='report'` 的 subject scope；不能为了汇总批量读取而绕过，不能直接查询 `forms.*`。未过门时 `contentAvailable:false`，不返回字段值（不当作 404）。summary metadata 仅存在性/时间/版本/布尔。`report:daily:create` 不隐含 view。
- **汇总最小字段**：成员信息只取平台名册窄字段（id、工号、姓名、部门 id/名称），不拉手机、邮箱、档案自定义字段；日报字段值只经 forms 记录门。`onDuty/expected` 是派生布尔，不是 presence 明细。
- **presence 派生数据**：汇总只得到"在岗/应报"布尔（`onDuty`/`expected`）；**不**返回 presence 的状态 key/label/remark/起止时间/记录 id；`listOnDutyEmployeeIds` 是进程内只读方法，不暴露 HTTP，且只接受 report 服务端构造的候选集合、按 enterprise 过滤、只返回 id；**必须按 `status_types.is_default` 排除缺省态记录（含历史缺省记录）**，不能照抄 `getBoard` 的"有记录即离岗"。这相当于"日报 scope 下可知道范围内谁应报"的产品授权（P-6），不复用 `presence:board:view`；security-reviewer 必须专门核这条派生数据的授权与最小化。
- **宿主适配器**：gateway 适配器只从 `request.currentUser` 构造 actor / 传 `CurrentUserDto`；不能把客户端 body 的 permissionCodes、subjectId、enterpriseId 传进去。forms 校验（必填/类型/长度/选项等）保持唯一防线；report 只做自己的独立边界——字段类型白名单（§5.1）与授权。
- **调度与通知**：tick 事件不含企业/用户数据；report 调度按 `listActiveEnterpriseIds` 返回的 active 企业逐企业处理（端口只返回 id），**未配置 `daily_settings` 的企业跳过**；提醒接收人只用平台读端口解析 role code/负责人，不读 platform 表；通知文案最小披露（无字段值）；`reminder_dispatches` 以 `(enterprise_id, dedupe_key)` 唯一 + lease 抢占（`pending`/`sent`、`lease_expires_at`、`attempts`）防并发重复，抢占成功/发送前必须重验候选资格；**at-least-once：发送成功但置 `sent` 前崩溃/租约过期可能重复通知，M10 不承诺 exactly-once**；调度异常不崩溃。
- **平台端口扩面**：`PlatformOrgPort.listActiveEnterpriseIds` 是 `@work/platform-contract` 新方法（只读、只返回 active id）→ 按 `docs/security-baseline.md` §16 "扩 platform 进程内只读端口面" 同变更更新安全基线文档（§8.2/§5）并过 security-reviewer；若评审否决，退回"从 report settings 已有行枚举企业"的降级路径（D11）。
- **敏感数据**：日报正文、字段快照、应报名单快照属敏感数据字段 → 同变更更新 `docs/security-baseline.md` 的对应基线（新增数据类别/访问控制/最小披露），并过 security-reviewer；审计/日志不写字段值全文、通知正文不夹带值；不提供匿名/跨范围导出。
- **提交后 outbox 补偿**：`report.daily_submit_outbox` 只存 report id/date/version/subject/formRecord/提交者/时间/isLate/traceId 与 audit/event state/attempts/lease，**不含字段值**、不对用户 API 暴露；dispatch 以条件 lease 防并发，重试可能造成 audit/event 重复（at-least-once），消费者以 `(reportId, versionNo)` 幂等去重；**不得因 audit/event 失败把已提交的提交报成失败/要求重试**，也不得静默丢 outbox；失败只写不含字段值的告警日志/指标。
- **多租户隔离**：所有表查询/写入按 `enterprise_id` 过滤；主键/唯一约束含 enterprise；跨企业 id 返回 404；调度 job 按平台端口枚举的 active 企业；不为简化写死默认企业 id。
- **孤儿与历史不猜**：`daily_report_orphans` 仅存 id/原因、不存字段值，不通过任何用户 API 暴露；孤儿 forms 记录不得被 summary/detail 当作日报展示。`daily_deadlines` 只允许在 `daily_settings` 已显式配置后对当前业务日 ensure；未配置企业不 ensure；过去日期无行一律 409 `REPORT_DAILY_HISTORY_UNAVAILABLE`，禁止以 `daily_settings` 回推历史（避免按错误截止时刻计算应报名单）。
- **Forms 持久化回执回调（安全评审重点）**：`onPersisted` 是 forms 内部 service 的可选参数，**不经 HTTP 暴露**；只在 `saveRecord` 提交成功之后、forms audit/event 之前同步调用，receipt 仅含 recordId/slotKey/subjectId/definitionRevision（无字段值）。回调**不得**跳过或绕过 forms 的权限、slot、定义 revision、subject 范围、字段校验、审计或事件逻辑（audit/event 仍按原顺序继续、失败仍抛错）；forms 若实现回调隔离，只能记录错误，不得让回调异常抑制 audit/event。report 适配器仅以 `request.currentUser` 构造 actor；不得把客户端传入的任意 id/回调或字段值转给 forms。**孤儿登记只用 callback 的精确 recordId，不做时间扫描**。该 forms 改动虽小但触及审计/事件边界，M10-2 必须过 security-reviewer 与 forms 既有服务的回归测试。
- **可信时间**：`reportDate`/`deadline_at`/`is_late` 由服务端按企业业务时区与当日 `daily_deadlines` 行计算；客户端不能传 `isLate`/`reportDate`/`submittedAt`；防止用改时钟绕过截止（服务器时钟为准）。
- **审计**：写操作（提交/设置变更）必须写审计；settings 受 `report:daily-settings:manage`；定义变更由 forms 审计；审计 metadata 最小化（§10）。
- **security-reviewer 强制切片**：M10-1（新权限+schema+敏感字段门禁）、M10-2（跨模块 forms 门/本人授权、**forms `onPersisted` 持久化回执与 audit/event 边界**、并发/孤儿台账）、M10-3（report scope 汇总、presence 读方法、平台端口扩面/派生存取）、M10-4（通知/调度/去重/端口）；web 切片如触及字段展示按需二审。安全基线文档必须作为同变更一部分更新（§16）。

## 12. 测试要求

**单元（`*.spec.ts`）**：

- 时间/日期：业务时区的日界与 deadline 计算（跨 UTC 日、跨月/年、P-4 选定时区→UTC 的换算）；`due_reminder_at = max(day_start, deadline−lead)`；`date` 校验（非法/未来）；提交不信任客户端日期。
- DST 边界（`America/New_York` 2026，用 ICU/tzdb resolver 断言，不手算）：**spring-forward 2026-03-08 02:30 → 03:30 EDT = 07:30Z**（不拒绝、不钳 03:00）；`day_start=05:00Z`、`day_end=2026-03-09T04:00Z`（**23h**）；lead 30 → `due_reminder_at=07:00Z`；`is_late` 以 07:30Z 为界（07:30Z 不迟、07:30:01Z 迟）；`grace_end=2026-03-09T07:30Z`。**fall-back 2026-11-01 01:30 → 较早 01:30 EDT = 05:30Z**（不是 06:30Z EST）；`day_start=04:00Z`、`day_end=2026-11-02T05:00Z`（**25h**）；lead 30 → `due_reminder_at=05:00Z`；05:30Z 不迟/05:31Z 迟、第二个 01:30 的 06:30Z 也迟；`grace_end=2026-11-02T05:30Z`（**绝对 24h，不是次日同墙钟 06:30Z**）。`report_date` 日界：2026-03-08T04:59Z→03-07、05:00Z→03-08；2026-11-01T03:59Z→10-31、04:00Z→11-01。
- 历史与懒物化：`date=today` 可 ensure 今日 `daily_deadlines`（仅当前业务日）；`date<today` 无 `daily_deadlines` 行 → 409 `REPORT_DAILY_HISTORY_UNAVAILABLE`（不按当前设置回推）；有行无快照 → `rosterSource:'live'`、`rosterFrozen:false`；`date>today` 400；过去日期不会因读请求被补写 `daily_deadlines`。
- 配置门控：无 `daily_settings` 行时，scheduler tick 跳过且**不产生 `daily_deadlines`**；`GET /settings` 返回 200 `configured:false` + 建议值且**不写库**；`me`/`summary`/`reports`/`submissions` → 409 `REPORT_DAILY_SETTINGS_NOT_CONFIGURED`；首次 `PUT` 缺/非法 `timezone` → 400 且不建行；首次 PUT 成功建行但**不物化** `daily_deadlines`；之后首次 tick/读/提交按所选**非默认**时区物化 `deadline_at`/`due_reminder_at`；尚无 deadline 行时 PUT 改 `timezone` 允许，一旦存在任一行再改 → 409。
- 范围：`self / department / department_tree / company / custom→self` 的 summary 行集；多角色取最宽；实时部门变化后权限跟随；越权 detail 404、summary 不含范围外；HR 默认具备员工基线（view/create + self）：本人日报可见可填、看不到他人；加 `report=company` 后可见他人（用 scope mock）。
- 在岗/快照：无在位记录→在岗；活跃非缺省→不在岗；已取消/已过期→在岗；**历史缺省记录（如以 `working` 记录的 active record）仍算在岗**（`is_default` 显式排除，不能照抄 `getBoard`）；截止时点与当前时刻的区别；快照幂等（重复/并发 tick 只生成一次，应报日零应报 header 仍写；非应报日不写）；快照不可变（截止后状态改变不改 expected）。
- 提交：首次/二次提交生成 v1/v2 且 current 指针更新；旧版本 + forms record 保留；definition revision 冲突（409）；未知/必填/类型错误由 forms 拒绝映射；`firstIsLate` 与 `currentIsLate` 在截止前后/迟交修订边界（首次按时 + 当前迟交）；仅本人；重复提交语义（版本增加）；**定义含 file/image/employee 时 report 后端拒绝且不建 forms 记录**（不是仅前端）；**首次并发/唯一键冲突走 advisory lock + 有界重试→下一版本**；**forms 已建而 report 写入最终失败 → `daily_report_orphans` + 审计 `report.daily.submit.orphaned`（不展示、不自动重挂）**。
- forms 持久化回执（`modules/forms/api/src/forms/forms.service.spec.ts`）：`onPersisted` 在 `saveRecord` 成功后、`auditService.record` 前**恰好调用一次**并带 `recordId`；成功路径 audit→event 顺序/返回值不变；audit 抛错时 callback 已调用、`createRecord` reject、event 未调用、记录已持久化；event 抛错时 callback 已调用、audit 已调用、reject；audit 失败时 event 不调用（即"两者都失败"按 audit 失败短路，不得伪造 event 失败）；回调自身抛错被隔离且不抑制 audit/event；未传 options 的既有调用（含 presence）不变。
- 汇总：live（截止前）vs snapshot（截止后）的 expected；`counts.rows/expected/submitted/onTime/late/lateRevisions/notSubmitted` 按可见行口径及等式；`snapshot.expectedCount` 与 `counts.expected` 可不同（冻结后离职/转岗），不要求相等；非应报已报显示；`contentAvailable` 与 forms 门；`rosterFrozen` 标志。
- 提醒：**due 确定性触发**：`due_reminder_at = max(day_start, deadline−lead)`；lead=1/4/720；跨零点（如 deadline 00:10、lead 30 → due=00:00）；tick 抖动/迟到（due 后甚至 deadline 后、但 `now<day_end` 仍发一次）；**新 due 在 day_end 后不再新建**（已 claim pending 的 grace 恢复见下一条）；已提交不发；在岗集合；completed 仅全部应报已交、零应报不发、迟交计入、无负责人只发角色 code；额外角色解析；manager 同时是额外角色去重；正常 `sent` 后二次 tick 不重发；无定义/不支持字段时不发。
- 提醒 claim/lease：新 claim insert；`sent` 跳过；`pending` 且未过期跳过；`pending` 且过期用条件 UPDATE 抢占（`attempts+1`）且并发仅一个成功；抢占后**重验候选资格**，不通过则删除 pending 不发；成功置 `sent` 后永不再发；发送失败把 `lease_expires_at=now()` 保留行、下一 tick 重试；**崩溃窗口**：pending 未发送且租约过期后下一 tick 重抢发送；发送成功但置 `sent` 前崩溃/租约过期会重发（**at-least-once、可能重复，不承诺 exactly-once**）；`report.daily.reminder.reclaimed` 审计按抢占写、正常成功不写。
- 提醒可达/grace：tick 默认 1 分钟；`deadline=23:59 + lead=1` → due=23:58，23:58/23:59 的 tick 命中；整窗无 tick 不新建 due；**已 claim 的 pending 在 23:58 崩溃、租约次日 00:08 到期后，00:09 的 next-day tick 仍能在 `deadline_at+24h` grace 内抢占重发**；`now >= grace_end_at(D)` 后不再抢占/发送；新 completed 在 grace 内（今天/昨天+快照）可发；grace 内 due 恢复只重验 D 日仍无版本、不再按次日现状重算在岗，已提交/超期则删除 pending；1 分钟 cron 默认值与 lead 下界（≥ tick）一致。
- 设置与当日死线：无行=未配置（不懒创建默认行）；首次 PUT 必须带合法 IANA `timezone` 才建行且不物化当日行；PUT 权限与字段校验（HH:mm、1..720、role code 去重/长度）；改 deadline/lead 时（已配置后）先固化当日 `daily_deadlines`，之后当日值不变、新值下一应报日生效；尚无日行时可改 timezone，已有日行后改 409；旧快照/旧版本不被改写；更新审计 metadata。
- P-15 工作日：`isScheduledWorkday(D)` 默认周一至周五；`excludedDates` 去掉、`extraWorkdays` 加上；同日两表 → 400 `REPORT_DAILY_SETTINGS_INVALID`；用业务时区本地日期；非应报日 summary `expected` 全 false / `counts.expected=0` / `snapshot.expectedCount=null` / `rosterFrozen=false`、不写 `daily_rosters`/`daily_expected_members`（含零 header）、不新建 due/completed、不做 grace 恢复；仍 ensure `daily_deadlines`、可提交、`is_late` 照算；周末经 `extraWorkdays` 设为工作日时正常冻结/提醒。
- PUT 合并保存：首次配置后尚无 daily_deadlines 行时，同一 PUT 改 timezone + deadlineTime → **不按旧设置物化**，保存后按新时区+新 deadline 生成今天行（无旧时区行）；timezone 不变改 deadlineTime/lead → 先用旧设置固化今天、再保存新值（今天不变、下一应报日生效）；已有任一 deadline 行后改 timezone → 409 且不改任何字段；只改 reminder flags/workdays/exceptions 不强制固化；`workdays`/`excludedDates`/`extraWorkdays` 字段校验（1..7 唯一、合法日期、两表不重叠）。
- 调度默认：`in-memory-schedule-config.repository.ts` 的 `DEFAULT_SCHEDULE_CONFIGS`、通知迁移/新迁移、以及 `report-reminder.jobs.ts` 两个 `getDefinition().defaultCron` 均为 report 两 job `enabled=true`、`cron='* * * * *'`（每 1 分钟）；`SchedulerBootstrapService` 在 schedule_config 缺行时按 `enabled=true` + job `defaultCron` 兜底注册；assert 迁移/in-memory/job defaultCron 三者一致且缺行回退不会是 `0 9 * * *`。
- 事件：`report.daily.submitted` payload 只含允许字段、无字段值；版本号/`isLate` 正确；weekly 事件不发布。
- 提交后 outbox：header/version/outbox 同一事务（outbox 写失败则整体回滚）；**commit 后 audit 或 event 抛错不改变 201 成功**、不产生新版本；`audit_state`/`event_state` 独立推进且 audit→event 顺序（audit pending 时 event 不调用）；失败把 lease 置 now 保留 pending、下一 tick（`repairOutbox` 不受提醒开关影响）重试；成功 done 后不再派发；尝试/状态回写失败/崩溃后允许重复 audit 或重复 event（at-least-once）；`attempts>=3` 有 ERROR 日志/指标；outbox 行保留且唯一 `(enterprise_id, report_id, version_no)`、无字段值；不承诺必达/exactly-once。

**e2e（in-memory，`*.e2e-spec.ts`，走 gateway 真实 HTTP + guards + adapter）**：

- 管理员建角色/配权限+`report` scope（通过平台 API/seed）；**首次 PUT settings 带合法 timezone** 并配置 `report.daily` 定义（forms PUT）→ 员工登录看定义 → 提交 → forms 记录 + report header/version 落库 → `report.daily.submitted` 事件/审计可查（直接查服务/测试宿主）。
- 配置门控 e2e：未 PUT settings 前触发 tick → **不产生 `daily_deadlines` 行**；`GET /settings` 返回 `configured:false` 且不落库；`POST submissions` / `GET me/summary/reports` → 409 `REPORT_DAILY_SETTINGS_NOT_CONFIGURED`；首次 PUT 带**非默认时区**（测试用如 `Asia/Tokyo`）成功建行但不物化；之后触发 tick/首次读取按该时区生成 `deadline_at`/`due_reminder_at`；此后 PUT 改 timezone → 409。
- P-15 工作日 e2e：默认周末日 summary `expected` 全 false、`counts.expected=0`、无 `daily_rosters`/`daily_expected_members`、无 due/completed 通知；当天仍 ensure `daily_deadlines`，本人可提交且 `isLate` 按该行；用 `extraWorkdays` 把该周末设为工作日 → tick 正常冻结、expected 生成、提醒可按规则发出；用 `excludedDates` 把工作日设为休息日 → 无 roster/提醒；`workdays` 默认 `[1..5]` 与 PUT 校验（400）覆盖。
- PUT 合并保存 e2e：首次配置后无日行，用同一 PUT 同时改 timezone（如 `Asia/Tokyo` → `America/New_York`）+ deadlineTime → **不产生旧时区行**，下一次 tick/读取按新时区+新 deadlineTime 生成今天行；timezone 不变改 deadlineTime → 当日先按旧值固化；已有 daily_deadlines 后再改 timezone → 409/字段不变；设置页合并保存后刷新显示。
- DST e2e：用 `America/New_York` + 可控时钟把 `deadlineTime` 配为 2026-03-08 的 02:30 与 2026-11-01 的 01:30 → `daily_deadlines` 的 `deadlineAt` 分别等于 §5.6 的 07:30Z/05:30Z；提交 `isLate`、summary `deadlineAt`、提醒 `due_reminder_at` 均读同一解析后的 instant（不是本机时区或手算）。
- 同一人同一天二次提交 → v2、旧 v1 仍可回溯；定义改版后旧内容按快照呈现、新提交需新 revision；定义 revision 过期 409。
- 历史日期：`GET summary/me/reports` 对 `date<today` 且无 `daily_deadlines` 行 → 409 `REPORT_DAILY_HISTORY_UNAVAILABLE`（不按当前设置回推、不返回 items/counts）；过去已有 deadline 行但无快照 → live fallback + `rosterFrozen:false`；请求过去日期不会新增 `daily_deadlines` 行；`date>today` → 400。
- 并发首次提交：同一员工同一天并发两个 `POST submissions`（两个请求都先成功建 forms record）→ 都成功（2xx）、最终 **1 个 header + 2 个 version**、两个 forms record 均被引用、无 orphan 行、无 500；前端禁重复点击仍需保留。唯一键冲突路径（测试注入）有界重试为下一版本而非直接失败。
- 孤儿注入（report 持久化失败）：在 forms 记录成功后注入 report 持久化失败 → 无 header/version；`daily_report_orphans` 有 `form_record_id`/`status='open'` 一行（reason=`report_persist_failed`）；审计 `report.daily.submit.orphaned` 与错误日志存在（无字段值）；summary/detail 不出现该记录；随后用户重试成功形成正常版本，孤儿不自动挂回。
- forms 后置失败注入：在 forms 落库后让 forms `auditService.record` 或 `eventBus.publish` 抛错 → `createRecord` reject，但 report 已由 callback 捕获 `formRecordId`；report API 返回非成功、无 header/version；`daily_report_orphans` 精确一行（**两种注入的 reason 均为 `forms_post_persist_failed`**，不得断言区分 audit/event）；`report.daily.submit.orphaned` 审计与告警日志存在（无字段值、无 stage 字段）；forms 记录自身仍在；重试成功形成新版本且旧 orphan 不挂回。forms 校验/revision 等保存前失败（无 receipt）不产生 orphan。
- post-commit outbox e2e：正常提交 201，outbox 与 version 同事务；**commit 后让 auditService.record 抛错 → 仍 201、version 已 durable、不产生新版本**；outbox `audit_state='pending'`，event 未被调用；下一 tick `repairOutbox`（不受提醒开关影响）成功 → audit done / event done。让 event 发布抛错（audit 已成功）→ 仍 201；重试只补 event、不重复 audit（除非注入状态回写失败）；成功后 done。模拟状态回写失败/崩溃 → 重试允许重复 audit/event（at-least-once）；attempts>=3 产生 ERROR 日志/指标；正常成功不重发；提交事务失败时 outbox 回滚、客户端失败。
- 在岗/应报名单：用 presence 登记某员工当日离岗 → 截止前 summary 中 `onDuty=false, expected=false`；在岗未交 → `expected=true, submitted=false`；提交后 `submitted=true`；截止后（注入时钟或可控 job）冻结 → 改状态不改变 expected。
- 范围双向断言：普通员工只能看自己；部门负责人只看本部门；公司负责人全公司；HR 默认具备员工基线：能看/填本人、看不到他人；把 HR 角色 report 范围改 company 后可见他人；跨部门访问详情 404。
- 内容门：有 `report:daily:view` 无 `forms:record:view` 时 summary metadata 可见、详情/我的日报 `contentAvailable:false`；有 forms 门时快照字段可见；直接改/伪造 subjectId/enterpriseId 无效（只认 token 用户）。
- 提醒链路：把 `report.reminder.due` 的 tick 事件（或直接调用 scheduler handler）触发 → 站内通知给未交的在岗本人（列表 API 读）；已交者/不在岗者没有；**`sent` 后**重复 tick 无重复通知；`report.reminder.completed` tick → 负责人收到交齐通知、额外 role code 用户收到；未交齐不发；HR 配置角色生效；通知正文无字段值。要验证 tick 事件两端常量/行为闭环，而不是只测 service。
- 提醒租约 e2e：已有 `pending` 且 `lease_expires_at > now` → tick 不发送；把时钟推进到租约过期 → tick 抢占（`attempts+1`）发送一次并写 `report.daily.reminder.reclaimed` 审计；成功置 `sent` 后重复 tick 不再发；发送失败把 `lease_expires_at=now()`、下一 tick 重试；模拟"发送成功但未置 sent"后租约过期再抢占 → 允许重复（at-least-once 声明）；抢占后若已在 D 日提交或超出 grace 则重验不通过、删除 pending 不发（仅仍在当天 due 新窗口时才按在岗重验）；无定义/不支持字段不发。插入 pending 后崩溃（不调用发送）→ 租约过期后 tick 仍能重发。
- 日末可达/grace e2e（可控时钟）：业务日 `deadline=23:59`、`lead=1` → due=23:58；`* * * * *` 1 分钟 tick 在 23:58/23:59 命中并发送（旧 23:55/00:00 的 5 分钟漏发场景消除）；另测整窗无 tick → 不新建 due；23:58 claim 后崩溃、租约次日 00:08 到期 → 次日 00:09 tick 在 `deadline_at+24h` grace 内抢占并发送；`now >= grace_end` 后不再抢占；pending 恢复前用户已提交 → 删除 pending 不发；新 completed 在 grace 内（今天/昨天+快照）可发。
- 认证/权限：未登录 401；缺 `report:daily:create` 403；缺 view 403；**`GET settings`：view-only 200、manage-only 200（无需 view，route-local OR guard）、两者皆无 403；`PUT settings`：view-only 403、manage-only 200**；其余日报读接口仍要求 `report:daily:view`；表单定义权限复用 forms 的 guard。`ReportDailySettingsReadGuard` 单测覆盖两个 code 各自/同时/都没有；全局 `PermissionGuard` 的 ALL 语义未改。
- 非法入参：date 格式/未来、values 非法、definitionRevision、设置字段、支持白名单外字段类型；统一 error envelope 与 traceId。
- 时可注入（Clock/可控 job fixture）：用不同 now 验证 lead 1/4/720、跨零点、tick 抖动/迟到与 `due_reminder_at`；同业务日 `sent` 后重复 tick 不重发、新 due 不跨日新建（`day_end` 后不新建）；已 claim pending 在 grace 内可跨日恢复。

**Postgres-gated（`test:db` / `test:e2e:postgres`，查真 DB，不能只 skip 假绿）**：

- 迁移：`db:migrate:report` 在空库建表（9 张业务表）+ 再跑幂等；`db:setup` 顺序 run 通；迁移后 schema/约束/索引存在；**迁移不 seed/不懒创建 `daily_settings`**（新企业无行=未配置）；`notification` 的 report job 迁移与 in-memory 默认一致。
- Repository 集成：唯一 `(enterprise,date,subject)` 一人一份、版本唯一、FK/composite tenant FK、`daily_deadlines` PK 一人/日与不可变、`daily_rosters` PK 幂等、`reminder_dispatches` 唯一去重、`daily_report_orphans` 唯一 `(enterprise,form_record_id)`、跨企业不可见、跨企业/跨租户写不来。
- **PG 真并发首次提交**：两个连接对同一 `(enterprise, date, subject)` 同时首次提交（各自 forms record 已创建），验证 `pg_advisory_xact_lock` 下最终 **1 header + 2 versions**、两个 form_record_id 都被引用、无 orphan、无 500/唯一键失败；唯一键冲突路径回滚后按同一 `form_record_id` 重试成为下一版本。另测事务回滚后 `daily_report_orphans` 保留、不出现 report header/version。
- **PG 故障注入**：真实 PG 上让 forms audit 或 event 抛错 → forms 记录/值持久化、report 无 header/version、`daily_report_orphans` 精确一行（唯一 `(enterprise,form_record_id)` 幂等）、`report.daily.submit.orphaned` 审计存在；重试形成新版本；正常记录不会因扫描/时间条件被误标 orphan。
- 查询：名册 scope / expected / reports join 的 SQL 不过跨 schema（report repo 只碰 report.*）；real clock/date 类型（date vs timestamptz）往返；索引查询路径。
- 提醒 job 走真实 PG 的 tick → 通知表/去重/租约表；`sent` 后重复执行不重发；pending 崩溃窗口租约过期后可抢占（at-least-once，允许重复通知，不要求 row 计数恒 1）。
- **PG 租约并发/回收**：两个连接同时对同一过期 `pending` 执行条件 UPDATE 抢占，仅一个返回行（另一个跳过）；一个连接持有未过期 lease 时另一个不抢；`lease_expires_at <= now()` 后可抢；`sent` 行不重占；`attempts` 正确递增；`reminder_dispatches` 唯一 `(enterprise_id,dedupe_key)` 不被破坏；审计 `report.daily.reminder.reclaimed` 对应抢占。
- **PG outbox 原子/并发**：header/version/outbox 同事务（注入 outbox insert 失败 → 全部回滚）；两个 dispatcher 对同一 pending row 条件 claim 仅一个成功；`audit_state='done'` 后只推进 event；lease 过期后可重抢、attempts 递增；状态回写失败后的重试允许重复 audit/event（at-least-once，不要求行计数恒 1）；outbox 唯一 `(enterprise_id, report_id, version_no)`、不含字段值、跨企业不可见。
- 环境变量：`DATABASE_URL` + `RUN_POSTGRES_INTEGRATION=true`（集成） / `RUN_POSTGRES_E2E=true` + `PLATFORM_REPOSITORY_DRIVER=postgres` + `PLATFORM_BOOTSTRAP_ADMIN_PASSWORD`（e2e）；在任务包/验证记录中写明实际执行证据，不拿 skip 当绿。
- `test:db`/`test:e2e:postgres` 根脚本加入 report 的测试文件。

**web（`*.spec.tsx`，`vitest.web.config.mts`）**：

- 我的日报：动态字段渲染（六类轻字段）；必填/校验失败错误展示；提交成功→回显快照；修订→再次提交显示 v2/最新；definition 读取失败/空定义态；无字段查看权限时 `contentAvailable:false` 提示；不支持字段提示/阻断（同时验证后端拒绝）。
- 汇总：范围行/在岗/应报/已报/未报/首次迟交/当前迟交/计数；`snapshot.expectedCount` 与可见 counts 分开展示；live vs 冻结标识；行点开调详情；无 forms 门时显示无权限提示；**历史日期无 `daily_deadlines` 行时显示"历史不可用/未冻结"而非 0 或猜测**；空态；日期选择。
- 设置：权限不足不显示菜单/入口；表单校验（HH:mm、lead 范围、role code、`workdays` 1..7 唯一、`excludedDates`/`extraWorkdays` 合法日期与不重叠）；时区展示（默认 `Asia/Shanghai`，首次可选合法 IANA）；工作日/例外日期配置；保存成功后"当日死线已锁定、从下一应报日生效"提示；保存成功刷新。
- 配置页：字段增删改排序、选项、必填、revision 冲突、空态；权限 gate。
- 菜单/路由权限、`@work/http-client` 使用（不裸 fetch）、错误信封、loading/错误态；还原度门禁（无稿 L2，逐页跑 `pnpm fidelity` 等 A 类脚本 + 人工 B 类）。

**通用门禁**：`pnpm verify` 全绿；涉及 schema 时 `pnpm verify:full`（真 PG gate）并附 `test:db` 实际输出；如触及部署/迁移链则 `pnpm docker:build`；UI 走 `pnpm fidelity` + 还原度评审；`node scripts/check-doc-refs.mjs` 通过。禁止假数据/占位蒙混（延续历次门禁）。

## 13. 切片计划

| 切片 | 范围 | 依赖 | 备注 |
| --- | --- | --- | --- |
| **M10-0** | 本 RFC：两轮独立评审（需求/边界 + 安全/权限）、逐项拍板、Accepted 并更新 §17/§18 —— 已完成（2026-12-19）。 | — | 无代码；本文件即交付。 |
| **M10-1** | report 后端骨架与数据地基：contract 补 DTO/events/permissions/manifest（前端 manifest）、新建 `modules/report/api`；`report.*` **9 张业务表**（daily_settings / daily_deadlines / daily_reports / daily_report_versions / daily_report_orphans / daily_submit_outbox / daily_rosters / daily_expected_members / reminder_dispatches）+ `schema_migrations`；`db:migrate:report` + `db:setup` 接入 + 双 repo；权限：新增 `report:daily:view`、`report:daily-settings:manage`，active manifest 只放日报权限（weekly 不进 seed）、改 seed 守护测试；**`GET settings` 读权限为 view OR settings manage，用 report 本地 `ReportDailySettingsReadGuard`；PUT 仍 manage**；**设置显式配置门控（无行=未配置；GET `configured:false` 建议不落库；首次 PUT 必须带合法 timezone 才建行且不物化；未配置读写 409 / scheduler 跳过）+ 仅当前业务日 ensure/物化、过去无 deadline 行 → 历史不可用、设置变更固化当日死线（§5.6）**；`reminder_dispatches` 的 lease 字段（`claimed_at`/`lease_expires_at`/`attempts`）；`daily_submit_outbox` 的 audit/event state 字段；**Nx 唯一例外** `scope:report → scope:platform`（仅 import `PlatformModule` 注入平台端口，不得 import 其他模块或 platform 内部路径）；审计接入；security-baseline 新敏感数据/新端口评估（如端口在后续切片才加则在对应切片补）。 | M6/M7/M9-5 关闭 M9 | 安全敏感；security-reviewer；无 UI。 |
| **M10-2** | 填报与读取后端：gateway report 宿主适配器（forms）→ `FormsService.createRecord/getRecordById`；提交/我的日报/详情 API；`daily_reports`/`daily_report_versions` 版本写入（**事务内 `pg_advisory_xact_lock` 后再检查/创建 header；唯一约束兜底，唯一键冲突有界重试为下一版本**）；**`daily_submit_outbox` 同事务 + 提交后 dispatch/at-least-once/重试（audit→event；提交成功不受后置失败影响）**；**`daily_report_orphans` 孤儿台账 + `report.daily.submit.orphaned` 审计告警**；**forms `createRecord` 可选 `onPersisted` 回调 + report 适配器捕获 recordId（forms audit/event 失败 orphan）**；**后端字段类型白名单**（读取 `report.daily` 当前定义按 §5.1 拒绝不支持类型）；`firstIsLate`/`currentIsLate` 与审计/`report.daily.submitted` 事件（经 outbox）；`/me`、`/reports` 的 `date<today` 无 `daily_deadlines` 行 → 409 历史不可用；forms 门/scope 映射；forms service spec + e2e + 单测 + 并发/孤儿（report 与 forms 后置）注入测试 + outbox 故障注入。 | M10-1 | 安全敏感（跨模块 forms 门/审计事件边界/本人授权/并发）；**唯一改 forms 的切片**。 |
| **M10-3** | 应报名单与汇总后端：presence 只读方法（**显式按 `status_types.is_default` 排除缺省态，含历史缺省记录；不改 `getBoard`**）+ gateway presence 适配器；platform 名册 + `matchesScope` 汇总；应报名单快照表/冻结服务（幂等、按 `daily_deadlines.deadline_at` 时刻）；summary API（可见行 counts + `snapshot.expectedCount` 口径；`date<today` 无 `daily_deadlines` 行 → 409 历史不可用，不补写过去行）；按 P-1 等已拍板口径落地；PG 集成、e2e 双向范围断言；登记 M9 看板 follow-up。 | M10-2 | 安全敏感（scope/派生在岗/平台端口）；security-reviewer。 |
| **M10-4** | 提醒与调度：notification 两个 job handler 改发 `notification.schedule.tick`（contract 常量）；schedule_config 迁移启用并固定 **`* * * * *`（每 1 分钟）** + **`in-memory-schedule-config.repository.ts` 的默认同步改** + **两个 job 的 `getDefinition().defaultCron` 同步改（`scheduler-bootstrap.service.ts` 缺行兜底）** + 断言；report tick 订阅器 + 提醒计算（**未配置 `daily_settings` 企业跳过；仅当前业务日 ensure/物化 `daily_deadlines`；`due_reminder_at` 确定性触发、lead 1–720/跨零点/tick 抖动/同日 catch-up；昨天仅已有 deadline 行才回溯**）/ **claim+lease 去重账本（pending/lease 过期抢占、抢占后重验、失败释放租约、`report.daily.reminder.reclaimed` 审计、at-least-once 可能重复）** / **1 分钟可达、`deadline_at+24h` grace 内 next-day 恢复已 claim pending、new completed 可到 grace / `repairOutbox`（不受提醒开关影响）** /通知 sink 适配器；`listActiveEnterpriseIds` 平台端口扩面 + security-baseline §16 更新；e2e 通知链路 + 时钟/租约/grace/outbox 测试。 | M10-3 | 安全敏感；security-reviewer；不改 notification 业务。 |
| **M10-5** | 前端 A：我的日报页 + 日报设置页 + 日报表单配置页 + report manifest menus/routes + `@work/http-client` API client；web 测试 + 还原度门禁。 | M10-1、M10-2（设置字段在 M10-1；提醒任务在 M10-4） | 无设计稿时 L2；菜单按权限。 |
| **M10-6** | 前端 B：日报汇总页 + 详情抽屉/内容门提示 + 菜单；web 测试 + 还原度门禁；与 M10-5 共用 client/types 本地镜像。 | M10-3、M10-5 | 无稿 L2；权限/范围/空态测试。 |
| **M10-7** | 交付验证与收尾：`pnpm verify`/`verify:full`（真 PG）/`docker:build` 按需；假绿核查；浏览器 smoke（员工填、负责人看汇总、管理员配置、提醒触发）；对账 §14 退出标准；文档同步（architecture/module-contract/security-baseline/foundation-progress/doc-index/verification-log/deployment）；security-reviewer 记录汇总。 | M10-1..6 | 类比 M8-6/M9-5。 |

- 依赖说明：M10-1 可先于 M9-5 讨论/评审，但**实现启动**以 M9-5 关闭 M9 为前提；M10-2 必须在 M10-1 之后；web 切片依赖对应后端 API 已合入。每切片自包含任务包（`docs/tasks/m10-*.md`）、独立验收并追加 `docs/verification-log.md`。
- 安全敏感切片（M10-1/2/3/4）合并前过 security-reviewer；web 切片走 UI 还原度门禁；如后续变更已拍板的 P-13/P-11 等范围，再拆分/合并。
- **forms 最小接口改动归属 M10-2（不新开 slice）**：修改 `modules/forms/api/src/forms/forms.service.ts`（`createRecord` 加可选 `options.onPersisted`，`saveRecord` 提交返回后、`auditService.record` 前同步调用）与 `modules/forms/contract/src/ports.ts`（`FormsPort.createRecord` 可选参数、`CreateFormRecordOptions`/`FormPersistedReceipt` 类型）；`modules/forms/api/src/forms/forms.service.spec.ts` 增回调/失败时序测试；gateway report forms 适配器与 report 出站端口透传可选回调。**不改** forms HTTP controller/DTO/响应、不加路由/表/迁移、不改 forms audit→event 顺序与抛错语义；不传 options 的既有调用（presence 等）行为不变。影响面为 forms service + 可选类型 + spec；forms 既有回归测试必须全绿，M10-2 的 security-reviewer 必须复核审计/事件边界。

## 14. 退出标准

1. `report.*` schema **9 张业务表** + `schema_migrations` + 迁移 runner + `db:migrate:report` / `db:setup` 接入落地；**`daily_settings` 仅管理员首次 PUT（带合法 IANA timezone）后存在、无默认/seed 行**；配置前 scheduler 跳过且 tick 不产生 `daily_deadlines`、读写 409 `REPORT_DAILY_SETTINGS_NOT_CONFIGURED`、`GET /settings` 200 `configured:false` 不落库；配置后按所选时区物化当前日 `daily_deadlines`；`daily_deadlines` 仅当前业务日 ensure、过去无行不猜、冻结/设置变更规则（§5.6）落地并被测试覆盖；尚无日行前时区可改、有日行后改 409；**`DailyReportSettingsDto` 含 `workdays`/`excludedDates`/`extraWorkdays` 且 PUT/设置页落地；首次 PUT 可设任意合法 IANA，默认/建议 `Asia/Shanghai`；同请求 timezone+deadline、timezone 不变固化当日等 PUT 顺序有测试**；双 repo 与 Postgres-gated 测试真跑通过。
2. `reportPlatformManifest` 转 active（只含日报权限/菜单）；新增 `report:daily:view`、`report:daily-settings:manage`，admin 自动获权，`report:weekly:*` 仍不 seed；`seed-data.spec.ts` 守护断言翻转并通过。角色模板（§7.2）通过 UI 创建可复现：员工/部门负责人/公司负责人范围正确；**HR 具备员工基线（能看/填本人）且默认不看他人；加 report=company 后可见全公司**；**`GET settings` 的 route-local OR guard 经测试：manage-only 可读设置、view-only 可读不可 PUT、两者皆无 403**。
3. forms `report.daily` 定义可配（复用 forms API + 权限），**无需改 forms schema**；除 §5.2/§13 的最小可选 `onPersisted` 回调外不改 forms 代码/HTTP 契约；日报表单配置页可用；字段/板块方式按 P-1 已拍板口径落地；定义变更后旧记录快照不花屏、新提交 revision 正确；空定义/未配置有明确行为；不支持字段类型**后端**拒绝（`REPORT_DAILY_UNSUPPORTED_FIELD_TYPE`）。
4. 提交端到端：本人业务时区当天首提 v1、重提 v2、旧版本与 forms 快照保留；一人一天一个 header（唯一约束）；`definitionRevision` 冲突 409；`firstIsLate` + `currentIsLate` 正确；`report.daily.submitted` 最小 payload + 审计；forms `forms:record:submit` 门未被绕过；**并发首次提交（advisory xact lock）最终 1 header + 2 versions、无孤儿、无 500；唯一键冲突回滚后按同一 `form_record_id` 有界重试为下一版本；forms 已建而 report 最终失败 → `daily_report_orphans` + 审计 `report.daily.submit.orphaned` 告警，不展示、不自动挂回**；**forms `createRecord` 可选 `onPersisted` 回调已落地：在 `saveRecord` 提交后、audit/event 前回调最小 receipt（HTTP/schema 不变，audit→event 顺序/抛错语义不变）；forms audit 或 event 失败 → orphan 统一 `forms_post_persist_failed`（不区分阶段，细节只进错误日志），由精确 receipt recordId 关联；无 receipt 的保存前失败不写 orphan**；**report 事务提交即成功（201），audit/event 由同事务 `daily_submit_outbox` 在提交后派发：失败不改成功响应、不产生下一版本，tick 重试；at-least-once（重复 audit/event 可能）且不承诺必达，attempts>=3 告警；outbox 无字段值**。
5. 应报判定：复用 presence 名册 + M9 §18-② 的缺省态语义，**新读方法显式按 `status_types.is_default` 排除缺省记录（含历史缺省记录）**，不另造状态；M9 `getBoard` 不一致**登记 follow-up 且未在 M10 修改**；截止前 live 预览、截止后按 `daily_deadlines.deadline_at` 的不可变快照（零应报/幂等/跨日回退规则按已拍板口径落地）；**只有当前业务日 ensure/物化 `daily_deadlines`；`date<today` 无行 → 409 `REPORT_DAILY_HISTORY_UNAVAILABLE`（不猜）；有行无快照 → live fallback 标 `rosterFrozen:false`**；汇总显示范围内成员、在岗/应报/已报/未报、部门分组、按实时组织授权；`counts` 只统计可见行并另行返回 `snapshot.expectedCount`；越权 404/不泄露；HR 可配置全公司；P-6 按已拍板；**DST 边界按 §5.6 统一 compatible resolver：America/New_York 2026-03-08 02:30→07:30Z（03:30 EDT）、2026-11-01 01:30→05:30Z（较早 01:30 EDT）、日长 23h/25h、report_date 日界、`grace_end=deadline_at+24h` 绝对时长均有测试；实现用 Intl/ICU 或 Temporal，不手算 DST**；**P-15 工作日口径 `isScheduledWorkday(D)` 落地：默认周一至周五 + `workdays`/`excludedDates`/`extraWorkdays` 例外；非应报日 expected 全 false、不写 roster（含零 header）、不新建/不恢复提醒，但仍 ensure `daily_deadlines` 可提交；周末/节假日/调休 e2e 通过**。
6. 内容门：summary metadata 与 forms field values 分离；无 forms:record:view 时 `contentAvailable:false`；report service 无直接 forms 表查询/无越权批量读；无字段值进入审计/事件/通知；不支持字段不能经 report 提交。
7. 提醒：截止时间可配置（业务时区，P-4）；`report.reminder.due`/`completed` 接入既有 M7 调度（**每 1 分钟 tick**）+ 通知；未交本人/交齐负责人+role codes 可配（HR 视 P-9/P-4）；`due_reminder_at` 确定性触发（lead 1/4/720、跨零点、tick 抖动、`23:59+lead 1` 均验证；lead 最小 1 = tick 间隔）；`reminder_dispatches` 唯一 `(enterprise_id,dedupe_key)` + `pending/sent` + `claimed_at/lease_expires_at/attempts`：正常路径成功不重发、失败释放租约下一 tick 重试、**pending 崩溃后租约过期可抢占重发**、并发抢占仅一个成功、抢占后重验候选；**due 新 claim 仅当天窗口；已 claim pending 在 `deadline_at+24h` grace 内可在 next business day 恢复；new completed 可在 grace 内；超 grace 不抢占**；**at-least-once 可能重复（不承诺 exactly-once）**并有 `report.daily.reminder.reclaimed` 审计；无定义不发；通知正文最小披露。
8. 审计/事件/schema 隔离/端口扩面均按 §9–§11 落地；`docs/security-baseline.md` 同变更更新（新敏感数据、平台端口扩面、数据范围说明）并通过 security-reviewer（M10-1/2/3/4）。
9. 前端四页（我的日报/汇总/设置/表单配置）可用，菜单/路由权限正确，无裸 fetch、统一错误信封、空/错/加载态齐全；web 测试 + 还原度门禁通过（无稿 L2）。
10. `pnpm verify` 全绿；`pnpm verify:full`（含 report PG 集成 / e2e、非 skip）通过；迁移链与 docker 构建按需通过；`pnpm doc-refs` 通过；`docs/foundation-progress.md`/`doc-index`/`verification-log` 与实现状态一致。
11. §16 的"本期做"全部交付，"预留/不做"不越界（weekly/git-diff/export/审批联动/外部 IM/规则引擎等未偷跑）；§17 的 P-1 ～ P-15 已全部按推荐口径拍板（2026-12-19）并有记录，无遗留待决项。

## 15. 文档影响

| 文档 | 影响 |
| --- | --- |
| `docs/architecture.md` | §4 数据架构：把占位的 `report.work_reports` / `report.report_summaries` 替换为 M10 实际表（daily_settings / **daily_deadlines** / daily_reports / versions / **daily_report_orphans** / **daily_submit_outbox** / rosters / expected_members / reminder_dispatches）；补充 report 的 gateway adapter/port、调度 tick、应报名单快照流程、advisory lock 并发写入与孤儿台账、**`daily_settings` 显式配置门控、`reminder_dispatches` claim/lease 回收（at-least-once）、提交后 outbox 补偿审计/事件（at-least-once）**；§5 通信机制补 `report.daily.submitted` 与新端口说明。 |
| `docs/module-contract.md` | 补 report 权限点/路由/事件/DTO 约定与 `/api/report` 前缀；§7.1 补 report↔forms / presence / notification 的宿主适配合法通道；**补 `FormsService.createRecord` 可选 `onPersisted` 持久化回执（仅受控宿主适配器/内部 service，HTTP 契约不变）与 report 孤儿边界**；说明 report 不 import 其他模块 contract；**Nx 唯一例外**：`scope:report` 允许 `scope:platform`，仅用于 import `PlatformModule` 注入 `@work/platform-contract` 端口，不得 import 其他业务模块或 platform 内部路径。 |
| `docs/security-baseline.md` | **§16 触发**：新增敏感数据字段（日报正文/快照/应报名单）、平台只读端口扩面（`listActiveEnterpriseIds`）、report scope 汇总与 presence 派生布尔授权、forms 字段门；**forms 落库后 audit/event 失败时 `onPersisted` 回调与 orphan 台账（精确 recordId、不存字段值、不扫描记录）的最小披露/审计补偿边界**；**日报设置未配置门控（未配置不物化/不提醒）与通知 at-least-once 重复风险声明**；**settings 读 OR 权限（manage-only 可读）与提交后 outbox（audit/event at-least-once、重复/不保证必达）边界**；§5.3 补 report 数据范围用法与 HR 口径；§8.2 补端口扩面；同变更更新并过 security-reviewer（forms 回调需 forms 回归 + M10-2 security-reviewer）。 |
| `docs/foundation-progress.md` | M10 状态从 Pending 推进；登记 M10 切片表/阻塞、2026-10-05 决策承接；登记 report 相关 follow-up（如字段门/快照跨日）；**登记 M9 看板 follow-up**：`getBoard` 把任意 active 记录当非缺省、`listActiveRecords` 不关联 `status_types.is_default`，与 M9 §18-② 语义不一致（M10 不修看板，仅新读方法显式排除并加测试）。 |
| `docs/doc-index.md` | §7 文档缺口/已补齐补 M10 RFC；§2 阅读路径加"M10 日报"入口（M9 之后）。 |
| `docs/verification-log.md` | 每个 M10 切片与验收（M10-7）追加记录（证据/命令/结果）；不追改历史。 |
| `docs/deployment.md` | `db:setup` 迁移链加入 `db:migrate:report`（§ 迁移列表/示例命令）；若新增运行前提（首次配置/调度启用）在部署说明中补；无新服务/容器。 |
| `docs/product-requirements.md` | 本 RFC 不改变产品需求；P-1 ～ P-15 已按推荐口径拍板，无范围外变更；如后续范围变化再在此文档增量登记。 |
| `docs/foundation-blueprint.md` | M10 交付目标保持；如后续变更范围（如导出）再改里程碑描述；预计不改。 |
| `docs/rfc/m9-presence-v2.md` | 不改 M9 历史 Accepted 结论；M10 给 presence 增加的只读方法由 M10 文档/任务包记录，不回改 M9。 |
| 任务包 | M10-1..M10-7 各自 `docs/tasks/m10-*.md`（新文件，由对应实现切片创建）；可新增 `docs/runbooks/daily-report-smoke.md` 供 M10-7（如需要）。 |

> 说明：`docs/doc-index.md`、`docs/foundation-progress.md`、`docs/architecture.md` 等文档的具体更新在实现切片完成时做；本 RFC 只定义应更新什么、不要在本 RFC 阶段改其他文件。

## 16. 本期做 / 预留 / 不做

| 能力 | 状态 | 说明 / 预留 |
| --- | --- | --- |
| `report.daily` 自定义板块/字段（forms 定义） | **本期做** | 复用 forms 槽位与 `forms:report-definition:{view,manage}`；板块=顶层字段（P-1）；无 forms schema 改动。 |
| 本人日报填报 / 修订（一人一天一份 header + 多版本） | **本期做** | forms append + `daily_report_versions`；旧版本/快照保留；提交仅当天本人；P-2。 |
| 应报名单（在岗=缺省态）+ 截止时点快照 | **本期做** | 复用 presence + 平台名册；`daily_rosters/expected_members`；P-3。 |
| 日报汇总页（范围内在岗/应报/已报/未报/部门分组） | **本期做** | `report` scope + `report:daily:view`；正文点击详情走 forms 门；P-6/P-13。 |
| 截止时间/提醒设置（`report.daily-settings:manage`） | **本期做** | **首次显式 PUT 必须带时区才创建；无行=未配置（读写 409、scheduler 跳过、GET 返回 configured:false 不落库）**；业务时区默认/建议 `Asia/Shanghai`（P-4 已拍板，首次 PUT 可选任意合法 IANA）；deadlineTime、`workdays`/`excludedDates`/`extraWorkdays`、到期提醒开关/提前分钟、交齐提醒开关、额外 role codes；P-4/P-9/P-15。 |
| 未提交提醒（本人）+ 交齐提醒（负责人，HR 等角色视配置） | **本期做** | M7 调度 tick + 站内通知；去重；P-5。 |
| 日报设置页 / 日报表单配置页 / 我的日报页 / 汇总页 | **本期做** | M10-5/M10-6；无稿 L2；权限 menu。 |
| 附件（file/image）填报/下载、employee 选择器字段 | **不做（本期，P-11 已拍板；预留）** | M10 不开放；report 提交服务按白名单在**后端**拒绝不支持类型（§5.1），definition UI 同时限制；如未来做需 files 授权代理 + 安全评审。 |
| Excel 导出 | **不做（本期，P-12 已拍板）** | 产品 §4.6 未列；按 P-12 不纳入 M10；如未来做仍遵循 §2.2（不单设导出权限）。 |
| 周报 | **预留** | `report.weekly` 槽位 `reserved`；`report:weekly:create/view` 不进 active manifest/seed；`report.weekly.submitted` 只留常量；未来按周聚合（同机制）。 |
| 日报 git-diff / 版本对比 | **预留** | versions + forms 快照留数据，本期无 diff 计算/UI/API；vNext 触发条件见 ADR-0006。 |
| 补报历史日期 / 选日期提交 / 代理填报 | **不做（本期，P-2）** | 只本人当天；汇总可查看历史日期（在权限内）。 |
| 审批联动 | **预留** | M11 通过事件/公开 API，report 不直接写审批，也不被审批直接写 schema。 |
| 外部 IM/邮件/消息二次触达 | **不做(vNext)** | 只站内通知 + 既有 SSE；M7 投递位保留。 |
| 通用通知规则引擎 / 自定义提醒次数 | **不做** | 少量内置规则 + 角色 code 配置；vNext 自动化。 |
| 多副本调度锁 / 持久化 job / 通用 outbox | **预留** | 沿用 M7 单实例 best-effort；M10 仅做 report 本地最小 `daily_submit_outbox` 补偿（§5.2），不是通用可靠事件基建；M12 调度基建再统一。 |
| 日报导出/打印 / 全文搜索 / 手机端 | **不做** | 与产品范围一致；无移动端。 |
| 离职/转出员工历史 | **不做（本期，P-14 已拍板）** | 只汇总当前实时名册；历史数据保留，不做历史查询页。 |

## 17. 已拍板问题清单（2026-12-19，全部按推荐口径）

> **拍板结论（2026-12-19）**：产品负责人确认 P-1 ～ P-15 **全部采用下列"决定（按推荐口径）"**；"备选与影响"仅留作历史记录，不再讨论。**无其他未决产品项。** 以下各项自 2026-12-19 起生效；本 RFC 已于 2026-12-19 经第二轮独立评审通过并转 **Accepted**。

| 编号 | 已拍板问题 | 决定（按推荐口径） | 备选与影响（历史记录） |
| --- | --- | --- | --- |
| **P-1** | "板块"如何落到 forms 字段？ | 一个板块 = 一个 forms 顶层字段（通常 `textarea`，label=板块名），多字段按 `sortOrder` 排序；不新增分组结构。 | 备选：给 forms 字段增加 `sectionKey/sectionLabel` 分组元数据（改 forms contract/schema/DTO/校验 + 迁移 + 定义 UI），或等 vNext 多维表格。影响：产品"板块内含多字段"的体验、跨模块改动量。 |
| **P-2** | 一人一天一份？提交后修订/覆盖？截止后能否改？能否补报？ | **一份 header + 多版本**：`daily_reports` 唯一 `(企业, 日期, subject)`；每次提交新增 forms append 记录 + version，旧版本保留（供未来 diff）；允许当天多次修订（含截止后，标 `is_late`）；只服务端当天本人提交，不补报其他日期。 | 备选：提交后不可改（改动需另案）；或原地更新 forms 记录（丢历史/不能 diff）；或允许选日期补报（要处理历史快照/提醒/审计）。影响：版本表/UI/汇总"按时"口径、数据量。 |
| **P-3** | 应报名单是否冻结？在哪个时点？ | 以企业业务时区（P-4）日期 D 的 **`daily_deadlines.deadline_at`** 判定"在岗"（按 M9 §18-② 的缺省态语义；M10 新读方法必须显式排除 `is_default` 记录，不照抄 `getBoard` 现状），截止后首次 tick 把应报名单落为**不可变快照**；截止前汇总用实时；截止后无快照但**已有 `daily_deadlines` 行**时按该行 deadline 时刻回退实时并标 `rosterFrozen:false`；过去日期无 `daily_deadlines` 行 → 409 `REPORT_DAILY_HISTORY_UNAVAILABLE`（不猜、不用当前设置回推）。 | 备选：完全不落快照，永远实时（负责人看到的"未报"会随状态切换变动）；或按当天固定其它时点（如 12:00）；或允许历史日期用当前设置补造 deadline（按错误时刻算应报名单，**否决**）。影响：提醒/审计的一致性、presence 端口与调度复杂度。 |
| **P-4** | 截止时间/时区/调度粒度？ | **决定（按推荐口径）**：企业级唯一 **IANA 业务时区**；**默认/建议 `Asia/Shanghai`**（首次 PUT 可选任意合法 IANA，尚无 `daily_deadlines` 行前可改）；唯一 `deadlineTime`（HH:mm，默认 `18:00`，按业务时区）；`due_reminder_lead_minutes` 默认 30（1–720，最小 1 = tick 间隔；若未来放大 tick 必须同步提高 lead 下界）；两个 report job 固定 **`* * * * *`（每 1 分钟）** tick；**须先由管理员显式配置 `timezone`（D15），未配置企业不物化/不提醒；仅当前业务日 ensure/物化 `daily_deadlines`**（过去无行不猜；未来不自动物化；见 §5.6），`due_reminder_at = max(day_start, deadline_at − lead)`（不早于当日 00:00）；tick 在 `[due_reminder_at, day_end)` 内首个触发即发（可晚于 deadline 但仍在同一业务日）；尚无任何 `daily_deadlines` 行时 `timezone` 可改、有行后改 409。**DST：统一 `compatible` resolver（gap 顺延 gap 取跳变后有效时刻、overlap 取较早 instant）；日界同 resolver，日长可 23h/25h；`grace_end_at=deadline_at+24h` 是绝对 24h**。不按部门/个人设不同截止，不支持在线改 cron。 | 备选：其他业务时区或部署级固定时区；部门/个人不同截止；按浏览器时区（否决：汇总/提醒需统一业务日）；保留"tick 落窗"方案并强制 lead≥tick 或为 tick 整数倍（则 1–4 分钟 lead 要拒绝，跨零点仍难处理）；运营后台改 cron；多时区；gap 拒绝/钳到 03:00、overlap 取较晚/拒绝（否决，统一 compatible）。影响：业务日/时区口径、设置与 `daily_deadlines`、提醒触发实现；测试必须覆盖 lead 1/4/720、跨零点、tick 抖动/迟到、23:59+1 分钟与 `America/New_York` 2026-03-08 / 2026-11-01 DST 边界。 |
| **P-5** | 提醒规则与"交齐"如何定义？ | 未提交：从每日固化的 `due_reminder_at` 起到当日结束（`day_end`）前，首个 tick 对"在岗且今日无任何版本"的本人发一次；**允许 tick 抖动/迟到导致截止后同一业务日内才补发**（新 due claim 不跨业务日；lead 1–4 也能命中）；**已 claim 的 pending 在 `deadline_at+24h` grace 内可跨日恢复（next business day tick 可重抢，§5.6）**。交齐：截止后按冻结快照的**部门**，该组应报全部已有任意版本（**含迟交**）→ 该组负责人（+配置角色）一次；回溯昨天仅当 `daily_deadlines` 行已存在、且在 grace 内；不向负责人推未交名单；**正常路径重复 tick 不重发；崩溃/租约回收为 at-least-once，可能重复（可多次，§5.6）**；零应报不发。 | 备选：到截止才发提醒；多级升级提醒；未交也通知负责人；提交即触发交齐（快照未定前可能误报）；交齐只算"按时提交"；坚持"只能截止前发"则必须拒绝 lead<5 并单独设计跨零点（决定接受同日 catch-up，换取 1–720 全范围可用）。影响：去重 key、job 逻辑、通知噪音与管理预期。 |
| **P-6** | 汇总页"在岗"派生数据是否要有 presence 权限？ | 不需要 `presence:board:view`：`report` scope + `report:daily:view` 足够；只返回 `onDuty/expected` 布尔，**不**返回 presence 状态 key/label/remark/区间/记录 id。 | 备选：额外要求 `presence:board:view`（角色需同时配 presence scope；可能卡住产品需要的日报汇总）；或隐藏在岗列仅显示应报（需求明确要"今天哪些人在位"）。影响：授权组合、presence 读方法的安全面、角色配置文档。 |
| **P-7** | 新增哪些权限点？汇总是否独立权限？ | 新增 `report:daily:view`（查看+汇总共用，`report` scope 控制）与 `report:daily-settings:manage`；不设独立 summary 权限；定义权限复用 forms 的。 | 备选：加 `report:daily-summary:view` 单独控制汇总（角色组合更细但更易误配）；或把设置合并进 view。影响：API guard、角色模板、`seed` 与测试。 |
| **P-8** | HR"默认不看但可配置"如何实现？ | 不建 HR 专属权限/开关：**HR 保留员工基线权限**（`report:daily:create`、`report:daily:view`、`forms:record:submit/view`、`forms:report-definition:view`）与 `report` 缺省 self，因此能看/填本人日报；"默认不看"只表示**不配置 `report=company`**（看不到他人）。要看全公司：管理员确保 `report:daily:view` + `forms:record:view`，并把 `report` 设为 `company`；职责权限（`forms:report-definition:manage`、`report:daily-settings:manage`）按需另给。多角色取最宽需告知管理员。 | 备选：不给 `report:daily:view`（会让 HR 连本人日报也 403，**否决**）；新增 HR 专属权限/专用开关（产品要求中并无此物）；或 seed HR 角色（M5 明确不 seed 非管理员）。影响：配置步骤/培训、数据范围模型一致性、潜在误配。 |
| **P-9** | 交齐提醒的额外接收人/HR 配置放哪？ | 放 `report.daily_settings.completed_extra_role_codes`（默认空，写 role code，如 `hr`/`assistant`/`company_head`），由 `report:daily-settings:manage` 在日报设置页配置、审计；负责人固定 + 额外角色。 | 备选：复用 `notification.trigger_config`（需新增触发点/给部门级上下文定 subjectUserId，两套配置页/权限，通知模块会耦合日报语义）；或不支持额外接收人（不满足"HR 视配置"）。影响：配置入口/审计/模块边界、通知去重与角色解析。 |
| **P-10** | 是否内置默认日报模板？无定义时如何表现？ | 不自动 seed 定义；`GET forms/definitions/report.daily` 返回空→设置/填报页引导配置；无 active 定义、无 active 字段、或 active 字段类型不在白名单时：提交返回明确错误（`REPORT_DAILY_FORM_NOT_CONFIGURED` / `REPORT_DAILY_UNSUPPORTED_FIELD_TYPE`）、提醒跳过。 | 备选：seed 一个"今日完成/明日计划"默认模板（开箱可用但隐式数据、企业可能要删）；或空定义也允许提交（无内容日报）。影响：首次使用体验、数据/表单归属、提醒噪音。 |
| **P-11** | 日报字段类型/附件范围？ | M10 只支持轻字段 `text/textarea/number/date/single_select/multi_select`；`file/image/employee` 不渲染/不下载，配置页明示；**后端**在提交前按 `REPORT_DAILY_ALLOWED_FIELD_TYPES` 校验当前定义（非 UI 拦截）并拒绝不支持字段（`REPORT_DAILY_UNSUPPORTED_FIELD_TYPE`）；**不做**附件授权下载代理。 | 备选：M10 支持 file/image 需新增 report 侧附件读取代理（过 report scope + forms 记录门 + files `openFile`，安全评审）与上传控件，并同时放开后端白名单；employee 需人员选择组件。影响：切片规模/安全面/产品体验。 |
| **P-12** | 导出是否纳入 M10？ | **不纳入**：产品 §4.6 未列，M9 已有导出先行；保留"未来导出不单设权限、跟查看范围"原则。 | 备选：M10 做后端同步 Excel 导出（需 xlsx 选型/列选择/审计/越权过滤，体量同 M9-4），并把导出列入蓝图/任务包；影响范围/依赖/验收。 |
| **P-13** | 汇总正文如何呈现？ | summary 只返回元数据；单条详情 API 按需走 forms 门读取完整快照；不新增 forms 批量读端口。无 `forms:record:view` 时 metadata 可见、内容不可见（`contentAvailable:false`）。 | 备选：summary 内嵌全部正文（需批量 forms 读端口或逐条 N+1；更大安全面/性能）；或汇总只给已报/未报，正文完全跳详情。影响：产品"报了什么"的直接程度、性能、跨模块改动。 |
| **P-14** | 离职/转出员工的历史日报是否可见？ | 汇总 `items` 只列**当前 active 且在 scope** 的实时名册；离职/转出者不显示明细；其 `daily_reports/versions/快照` 保留在库供审计，后续按需提供历史查询。**counts 只统计可见行**（§5.4）；另用 `snapshot.expectedCount` 返回冻结应报名单中属于查看者范围的数量（可能因冻结后离职/转岗与 `counts.expected` 不同，二者不要求相等）。 | 备选：按当天快照包含当时在岗者（历史更完整，但授权/名册口径复杂）；或提供单独历史归档查询；或把冻结名单中不可见者也按 P-14 显示为只读行。影响：产品/HR 对账、数据保留与授权、接口 counts 口径。 |
| **P-15** | 哪些日期需要应报（周末/法定节假日/调休）？ | **决定（按推荐口径）**：按企业业务时区（P-4 已拍板：默认/建议 `Asia/Shanghai`，租户可配置合法 IANA）的本地日历，**默认周一至周五应报**；非应报日（未列为工作日的周末/节假日）可提交但不计 expected、不冻结、不发提醒；法定节假日/调休通过设置中的休息日/工作日例外表维护（`workdays` + `excludedDates`/`extraWorkdays`，字段名/结构 M10-1 冻结），不做全国节假日日历自动同步。 | 备选：按"在岗=缺省态"每天都要报（周末会催全员，与办公场景不符）；或引入完整节假日日历（数据来源/维护成本）。影响：设置模型、冻结与提醒的日期判断、节假日体验；按本决定写测试。 |

**技术评审重点（第二轮独立评审复核；非产品待决项）**：① `PlatformOrgPort.listActiveEnterpriseIds()` 新增（D11）按推荐采用，安全基线同变更更新；若后续否决则退回从 `report.daily_settings` 已有行枚举企业。② **Nx 唯一例外**（D10）：`scope:report` 允许依赖 `scope:platform`，**仅为 import `PlatformModule` 以注入 `@work/platform-contract` 端口**（与 presence/forms 现状一致）；**不得** import 其他业务模块（forms/presence/notification 的 contract/api）或 `apps/platform-api/src` 内部路径。③ `report.daily.submitted` 的事件名/字段集按 §9 已定。④ 孤儿边界按 D13/D17 已定：report 未提交失败走孤儿台账；report 提交后的 audit/event 由 outbox 补偿（含至少一次语义）。⑤ `report:daily:view` 与 `forms:record:view` 分离按 D8/P-13 已定（metadata 可见、正文不可见）。⑥ timezone 按 P-4 已定：默认/建议 `Asia/Shanghai`，首次 PUT 可选任意合法 IANA；默认 18:00、lead 30、1 分钟 tick、DST `compatible` resolver；timezone 在首个 `daily_deadlines` 后不可改。**以上均为 RFC 已定设计；第二轮独立评审如有异议需明确登记，无其他产品待决项。**

## 18. 已定结论（既有约束/需求锁定，不属于待决项）

以下不由本 RFC 的 P 拍板产生，而是既有文档/实现已经确定；实现时必须遵守，评审不要重新讨论成未决项：

1. **顺序与前置**：M10 在 M9-5 关闭 M9 后实施（ADR-0005/ADR-0006 + 2026-10-05 拍板）；M10 不改变 M5/M6/M7/M8/M9 的既有 Accepted 结论；下一步 M11 不在本 RFC 内。
2. **需求口径**：`docs/product-requirements.md` §4.6：自定义板块/字段由 M6 表单配置；仅**在岗**人员需报；汇总按数据权限看"在位 → 已报/未报 → 报了什么"；未交/交齐提醒 + 可配置截止时间；数据范围"日报"类员工=本人、部门负责人=本部门、公司负责人=全公司、HR 默认不看可配；不做 git-diff、周报预留。§2.2：数据权限按类型；导出不单设权限（如未来做）。§3/§7：无移动/外网、内网、统一错误、模块边界。
3. **复用优先**：`report.daily` 槽位已 active/append/dataType `report`/employee，`report.weekly` 保持 `reserved`（M6）；`forms:report-definition:{view,manage}` 已注册/seed（M6）；`report:daily:create` 已存在于 report contract，M10 只是让它随 manifest 激活而进入 seed；`PlatformDataType` 已含 `report`，不新增枚举/不迁移 `role_data_scopes` CHECK（M5/M9）。
4. **在岗口径**：在岗 = 缺省态/无活跃非缺省 presence 记录（M9 §18-② 拍板）。**注意实现现状**：`PresenceStatusService.getBoard` 目前把任何 active 记录当非缺省、`listActiveRecords` 不关联 `is_default`；M10 的新只读方法必须显式按 `status_types.is_default` 过滤（含历史缺省记录），但 **M10 不修改 `getBoard`**，将这一不一致登记为 M9 follow-up（§5.3、§15）。M9 的 `listEmployeesByScope` 扩面已存在，直接复用（M9-3a）。
5. **权限模型**：功能权限用 `@RequirePermissions` + `@work/http-client`；数据范围用 `PlatformScopeService.resolveScope(user, dataType)` + `matchesScope`，缺失/`custom` 安全降级 self；多角色按类型取最宽；不新增 scope 枚举/不改变模型 B（M5）；不 seed 非管理员角色（M5 §5.6）。
6. **schema/模块边界**：一个模块一个 schema、自己迁移入口（M1/M6/M9）；业务模块不跨 schema、不 import 其他模块内部实现；跨模块只走自己的 port + gateway host adapter / 公开 API / 领域事件 / `@work/platform-contract`（AGENTS.md、constitution §8、module-contract §7.1）；report 不能读 forms/presence/notification 表。本次需要新增的跨模块出站端口/适配器是唯一允许通道（D10）。
7. **既有接口事实**：forms `createRecord`（append，`forms:record:submit` + slot dataType 范围）与 `getRecordById`（`forms:record:view`）即为日报读写入口（M6/M9-2）；forms 定义 API 与 revision 乐观并发已存在；notification `NotificationService.create` 与 SSE 事实源、`@nestjs/schedule` 动态 job、`notification.schedule_config` 读配置在 M7 已实现；M7 的两个 report reminder job 是空 handler 预留（M7-3）。
8. **部署与业务时区**：按产品/现有口径，本期只做内网、单企业部署、无移动端、无外网。**P-4 已拍板：默认/建议企业业务时区为 `Asia/Shanghai`，首次 PUT 可选任意合法 IANA、首个 `daily_deadlines` 行前可改**（PRD/M9 原先无此约定；`docs/rfc/m4-presence-mvp.md` 只约定 UTC 存储 + 浏览器时区展示）；`deadlineTime` 默认 18:00、`due_reminder_lead_minutes` 默认 30（1–720）、每 1 分钟 tick；首次配置门控与 DST 规则见 §5.6 与 D15。
9. **安全基线强制**：新增敏感数据字段、新增平台只读端口、数据范围/授权语义变化时，`docs/security-baseline.md` 同变更更新并过 security-reviewer（§16）；统一错误信封；审计不写敏感全文；通知 SSE 事实源沿用 M7。
10. **范围锁定（需求明示）**：周报本期不做（预留）；git-diff 本期不做（预留数据）；审批联动属 M11；外部 IM 属 vNext；导出按 P-12 已拍板不纳入 M10（产品 §4.6 未列）；未来若做另案。
11. **流程**：本文件已于 2026-12-19 经首轮 + 第二轮独立评审通过，并按 P-1 ～ P-15 拍板结果转为 **Accepted**；M10 实施在 M9-5 关闭 M9 后按 §13 推进。

---

### 附录 A：本稿引用的现状核对（均已在工作树核实，2026-12-19）

- 文档：`docs/doc-index.md`、`docs/constitution.md`、`docs/foundation-blueprint.md`（M9–M11）、`docs/product-requirements.md`（§2、§3、§4.6、§7、§8）、`docs/adr/0005-product-replan-roadmap.md`、`docs/adr/0006-vnext-roadmap.md`、`docs/rfc/m9-presence-v2.md`、`docs/rfc/m6-dynamic-forms-file-storage.md`、`docs/rfc/m7-notification-scheduler.md`、`docs/rfc/m5-roles-permissions-admin.md`、`docs/rfc/m4-presence-mvp.md`、`docs/security-baseline.md`（§5、§8.2、§16）、`docs/architecture.md`（§4/§5）、`docs/module-contract.md`（§3–§7.1）、`docs/foundation-progress.md`（§6 2026-10-05 拍板）、`docs/development-workflow.md`（§7）、`docs/deployment.md`（db:setup）。
- 代码：`modules/report/contract/src/{permissions,events,platform-manifest,index}.ts`；`modules/forms/contract/src/{slots,permissions,ports,forms.dto,fields}.ts`；`modules/forms/api/src/forms/{forms.service,forms-record.controller,forms.controller,forms.dto}.ts`；`modules/notification/contract/src/{schedule,events,ports}.ts`；`modules/notification/api/src/scheduler/{scheduler-bootstrap.service,jobs/report-reminder.jobs}.ts`；`modules/notification/api/src/db/in-memory-schedule-config.repository.ts`；`modules/notification/api/src/notification/notification.service.ts`；`modules/notification/api/src/events/notification-event.subscriber.ts`；`modules/notification/api/src/db/migrations/0002_init_schedule_config.sql`；`modules/presence/api/src/status/presence-status.service.ts`；`modules/presence/api/src/presence.module.ts`；`modules/presence/api/src/index.ts`；`apps/platform-api/src/scope/platform-scope.service.ts`；`apps/platform-api/src/org/platform-org-lookup.service.ts`；`packages/platform-contract/src/{scope,users,org,audit}.ts`；`apps/platform-api/src/seeds/{seed-data.ts,seed-data.spec.ts,seed-platform.ts}`；`apps/gateway-api/src/{gateway.module.ts,forms-link/presence-forms-link.adapter.ts,forms-link/presence-forms-link.module.ts}`；`eslint.config.mjs`；`package.json`；`modules/presence/api/src/db/migrate.ts`；`modules/forms/api/src/db/migrate.ts`；`drizzle.config.ts`。
- 未在本稿修改其他文件；本稿所有新增路径（`modules/report/api/**`、`modules/report/web/**`、`docs/tasks/m10-*.md` 等）均为**提议、尚未创建**。实现切片必须另行提交任务包并经评审，不以本 RFC 代替任务包。
