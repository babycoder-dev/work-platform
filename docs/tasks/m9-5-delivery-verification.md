# Task: M9-5 在位状态 v2 交付验证（M9 整段退出门禁）

## 状态

- 里程碑：M9 在位状态 v2（`docs/rfc/m9-presence-v2.md`，Accepted 2026-07-01；§13 含 2026-12-19 记录门勘误）。
- 切片：**M9-5 交付验证**（RFC §16 最后一行）——**M9 整段退出切片**。
- 前置依赖：**M9-1 ~ M9-4 全部已合并**。2026-12-19 修订基线 `main` = `6c0d913`（在 M9-4 `a1ff497` 之上含 PR #55 的 M9-4 Done / 已合并 / security LGTM 回填）：

  | 切片 | 交付 | 合并记录（`main`） |
  | --- | --- | --- |
  | M9-1 | 状态字典后端 | PR #31 → `85ea16d`（2026-07-04） |
  | M9-2 | 自助登记 v2 + forms 泛化 | PR #32 → `9409bb0`（2026-07-09） |
  | M9-3a | 看板实时化后端 | PR #33 → `e515966`（2026-07-15） |
  | M9-3b | web v2（presence + platform） | PR #39 → `b45d319`（2026-10-05） |
  | M9-4 | Excel 导出 | PR #54 → `a1ff497`（2026-12-19） |

  另：M10-0 RFC 已 Accepted（PR #52 → `96c9406`，2026-12-19；`docs/rfc/m10-daily-report.md`），M10 实施依赖 M9-5 关闭 M9；M9-5 完成前不得启动 M10 实现。
- 修订基线：2026-12-19、分支 `docs/m9-5-delivery-verification`（基于 `6c0d913`；本文件是唯一新增）。**执行时以实际 `main` 为准**：逐个 `git merge-base --is-ancestor <sha> HEAD` 确认 M9 合并记录都在（`85ea16d`、`9409bb0`、`e515966`、`b45d319`、`a1ff497`；也可 `git log --oneline --grep` 辅助），**不要用 `git log --oneline -8`**（历史不按切片排序，查不到这些 SHA）；若 `main` 已前进，记录新基线并确认 `6c0d913..HEAD` 无 M9 行为变化；测试数字按实际输出记录（§2.2 的计数是 M9-4 合并后的基线快照，不是常量）。
- 建议分支：`chore/m9-5-delivery-verification`（或 `docs/m9-5-delivery-verification`）；交付形态为分支 + PR（§8）。
- 风险 / 安全敏感判定：**交付验证不新增接口、权限、数据范围，不强制独立 security-reviewer**；但本片必须**复核** M9-1/2/3a/4 的 security-reviewer 记录与 RFC §13 安全项。**只在验证暴露回归时允许最小修复**；若该修复触及安全敏感面（`apps/platform-api/src/{auth,scope,audit}`、guard/token/session、forms 记录授权、platform 只读端口、导出授权、权限 seed、迁移、事件 payload），该 PR 必须标 security-sensitive 并补独立 security-reviewer 二审，不得在交付刀里悄悄改安全面。
- **M9-4 状态回填已完成（PR #55，`6c0d913`，2026-12-19）**：`docs/foundation-progress.md`（:27 / :202 / :354）与 `docs/doc-index.md`（:261）已写 M9-4 `Done` / PR #54 → `a1ff497` / security-reviewer LGTM，`docs/verification-log.md` 的 M9-4 条目也已改为 merge closeout。**本片不要重复改这些 M9-4 状态行**；仍需收口的文档只有 §4.3 / §7 列的：`security-baseline.md` §5.3 旧句、`research/README.md` M9-4 旧摘要、runbook 适用性指针（lead 已确认保留，不改 M4 步骤）、以及 lead 已确认可顺手改对的 `module-contract.md` §5 旧路由行。

## 0. 任务定位

M9 的收尾交付验证（类比 `docs/tasks/m8-6-delivery-verification.md`）：不新增产品能力，只负责把 M9 的交付事实钉死——

1. 跑全量门禁（`pnpm verify` / `pnpm verify:full` / `pnpm docker:build`），把实际计数与结果写进 `verification-log`；
2. 做**假绿核查**（env-gated 测试真跑、e2e 显式枚举、web 测试被正确 config 收集、M9 各切片新增测试实际执行）；
3. 用**真实浏览器**（Chrome headless/CDP 可）跑 M9 用户路径 smoke：登录、在位看板（名册 / 缺省在岗 / 实时部门 / 数据范围隔离）、自助登记 v2（动态字段 + 表单）与取消、状态字典管理（archive / default / 占用保护）、Excel 导出（列选择 / 表单字段开关 / 下载可打开 / 错误展示 / 权限范围）、平台人员页 `PresenceSection` 语义（`record:null` → 在岗缺省）、通知链（`presence.status.changed` 自定义 label 与看板链接）；
4. 逐条对账 RFC §14（本期做 / 预留 / 不做）、§15 后端退出标准 1–10、§16 切片成果（M9-1..M9-5）、§17 文档影响、§18 三项拍板；
5. 复核 M9-1/2/3a/4 的 security-reviewer 记录与已登记 follow-up（确认无未关闭 Major；follow-up 不搭车修）；
6. 同步 live 文档（foundation-progress / doc-index / verification-log 及少量必要的最终校正），把 M9 整段标 **Done**，随后才进入 M10。

**为什么现在**：M9-1..M9-4 全部已合并（M9-4 于 2026-12-19 PR #54 → `a1ff497`），M9 只剩 M9-5；M10-0 RFC 已于 2026-12-19 Accepted 并明确依赖 M9-5 关闭 M9。

### 决策（对 RFC 的实现取态，评审按此口径）

1. **验证的是已交付的 M9，不重新设计 RFC**。对 RFC 的已核准实现偏差按各切片任务包口径核对，尤其 RFC §13 的 2026-12-19 勘误：**记录值/导出字段的权限门是 `forms:record:view` + 该记录 slot 的 `dataType` 数据范围（`presence`），`forms:presence-definition:view` 只管定义模板**。
2. **回归处置**：仅允许修「验证暴露的回归」，最小改动 + 补断言/证据；修不了或需要扩范围时，停下记录阻塞并回报 lead，**不盖 Done**。
3. **既有 follow-up 不搭车修**。仅允许修正 live 文档中与已合并事实矛盾的旧表述（见 §3/§4.3/§7：`security-baseline.md` §5.3 旧句、`research/README.md` M9-4 索引、runbook 适用性指针、`module-contract.md` §5 旧路由行；**M9-4 状态行已由 PR #55 修好，不列入**）；这些不改产品行为，不算功能修复。
4. **证据纪律**：`verification-log` 写实际命令 + 实际数字 + 实际 smoke 结果；不写「已通过」了事。`pnpm evidence` 只校验形式、不校验真伪，真值由本轮执行负责。

### 本切片不做（越界即打回）

- M10 实现 / M10-1 任务包；任何新功能。
- RFC §14 的【可后做】/【预留】/【不做】项：按状态筛选 / 分部门分组、导出模板 / 异步 / 样式、审批联动、状态到期自动回落 job、桌面端在位 UI。
- 已按切片声明结转的能力缺口：presence 重字段（`file` / `image` / `employee`）编辑、forms 定义管理 UI、档案字段级自动注入、本人信息块职务 / 手机。
- 既有 follow-up：`cancelRecord` enterprise_id 复核、`getBoard` / `listActiveRecords` 未按 `is_default` 排除活跃缺省记录、归档 key 的活跃记录展示不对称、`presence.status_records.remark` 长度上限、导出并发闸 / TOCTOU、`@work/ui` Modal 无障碍等（§4.2.5）。
- 顺手改 M9-1..M9-4 的历史任务包、历史 `verification-log` 条目、RFC 文本（时间点记录 / 已 Accepted 规格不追改）。

## 1. 必读（按顺序，引用条款不要凭记忆）

1. **`docs/rfc/m9-presence-v2.md`**（本里程碑权威规格）：§4 D1–D5；§5.1–5.4；§6 数据模型；§7 权限；§8 事件；§9（重点 §9-C forms 记录门）；§10 审计；§11 迁移；§12 测试要求；**§13 安全要求（含 2026-12-19 勘误）**；**§14 本期做 / 预留 / 不做表**；**§15 后端退出标准 1–10**；§16 切片计划 M9-1..M9-5 行；§17 文档影响；§18 三项拍板。
2. **`docs/foundation-progress.md`**：§1 总览 M9 行；§6 当前下一步 / M9 叙述；§6.6 M9 切片表；**§7.1–7.8 全部 follow-up**（尤其 §7.1 的 `cancelRecord`、§7.5 已 Done 两项、§7.6 M9 显式结转、**§7.8 M9-4 导出显式 Follow-up**）。
3. **`docs/tasks/m8-6-delivery-verification.md`**（上一里程碑交付验证范式）与 `docs/verification-log.md` 的 **`M8-6 People / Org / Profile Delivery Verification`**。
4. **`docs/verification-log.md`** 的 M9 条目（读结论、不要照抄未经核实的数字）：`M9-4 Presence Board Excel Export`（验证计数 / 依赖复审 / 安全结论 / B 类）、`M9-1 Status Dictionary Backend`、`M9-2 Self-Registration v2 + Forms Generalization`、`M9-3a Board Realtime Backend`、`M9-3b Presence Web v2`、`M9 Close-out and Repository Alignment`。
5. **M9 各切片任务包**（验证 / 证据 / 退出标准 / 文档章节）：
   - `docs/tasks/m9-1-status-dictionary-backend.md`：§0 安全门禁八条、§4.1–4.2、§5、§7；
   - `docs/tasks/m9-2-self-registration-forms-generalization.md`：§0 偏差声明与安全九条、§4.2、§5、§7；
   - `docs/tasks/m9-3a-board-realtime-backend.md`：§0 安全八条、§4.2、§5、§7；
   - `docs/tasks/m9-3b-web-v2.md`：§0 决策 D-1..D-7（尤其 D-2 本人信息块定形、D-3 轻字段、D-4 降级、D-5 label / Tag、D-6 无 forms 定义 UI）、§4.2、§5、§7；
   - **`docs/tasks/m9-4-presence-excel-export.md`**：§0、§2.5–2.6、§2.10 security 12 条、§4.1–4.5、§5、§7。
6. **`docs/runbooks/presence-mvp-smoke.md`**：§1–§6（Postgres 起停、`db:setup`、`verify:full`、28P01 故障树）仍适用；**§7 的 6 步是 M4 旧 enum UI，不是 M9 smoke 脚本**（M9 smoke 内联在本任务包 §2.4 / §4.2.3）。
7. **`docs/development-workflow.md`**：§2 交付门禁、迁移纪律、env 缺失时的书写义务；§7 设计还原度门禁（M9-5 不重跑还原刀，引用各切片已记录的 L2/A 结果）；§8 CI 与分支保护。
8. **`docs/agent-workflow.md`**：§1.4 已知假红 `ERR_IPC_CHANNEL_CLOSED` 的分段复跑处置；§1.5 合并即更新状态板；§2 证据形式门禁（`pnpm evidence` 只查形式）。
9. **`docs/security-baseline.md`**：§5.3 数据范围（含本次要校正的旧句）、§6 审计、§7 输出基线、§8.2 进程内平台只读端口基线、§16 变更门禁（含「扩 platform 进程内只读端口面」触发项）。
10. **`docs/doc-index.md`**：§5 文档审查规则、§7 任务包目录；以及 `docs/architecture.md` 的 M9 段、`docs/module-contract.md` 的 presence / forms 路由与权限段。
11. 根 `CLAUDE.md`（三套 Vitest config、env-gated 假绿 gotcha、`verify` / `verify:full`）、根 `package.json` scripts、`vitest.config.mts`、`vitest.web.config.mts`、`vitest.e2e.config.mts`、`.github/workflows/ci.yml`（Node 22 + `postgres:17`）。
12. 相关代码与测试（核实断言依据，不凭记忆）：
    - `apps/gateway-api/src/presence-status-types.e2e-spec.ts`、`presence-registration-forms.e2e-spec.ts`、`presence-board-realtime.e2e-spec.ts`、`presence-board-export.e2e-spec.ts`、`presence.e2e-spec.ts`、`people-aggregation.e2e-spec.ts`；
    - `modules/presence/contract/src/{events,status.dto,presence-board-export.dto,status-type.dto}.ts`、`manifest.ts`、`permissions.ts`；
    - `modules/presence/api/src/{status,status-type,forms-link,db}/**` 与迁移 `0000`/`0001`/`0002`；
    - `modules/presence/web/src/pages/{PresenceBoardPage,RegisterStatusPage,StatusTypesPage}.tsx`、`components/{PresenceBoardExportModal,DynamicFormFields}.tsx`、`api/{presence-api-client,forms-mirror}.ts`；
    - `modules/platform/web/src/pages/{PresenceSection,EmployeeProfileDrawer,EmployeesPage}.tsx`；
    - `modules/notification/api/src/events/notification-event.subscriber.ts`、`apps/workbench-shell/src/app/App.tsx` 的 `resolveNotificationTarget`（presence → `/presence/board`）；
    - `modules/forms/api/src/forms/{forms.controller,forms-record.controller,forms.dto}.ts`、`modules/forms/contract/src/{slots,fields}.ts`、`apps/platform-api/src/seeds/seed-data.spec.ts`；
    - `infra/docker-compose.yml`（本地 postgres）、`infra/docker-compose.prod.yml`、`docs/deployment.md`。

## 2. 验证计划（设计要点）

### 2.1 执行顺序与基线

1. 冻结输入：`git rev-parse --short HEAD`（期望 `6c0d913` 或其包含；记到 log）、`git status --short`（干净）、`node -v`、`pnpm -v`（仓库要 pnpm 10.0.0）、分支；逐个 `git merge-base --is-ancestor` 确认 M9 五个合并 SHA 都是祖先。
2. 依赖：`pnpm install --frozen-lockfile`（必须 pass；M9-5 不应改动 lockfile）。
3. 快速门禁：`NODE_ENV=test pnpm verify`。
4. 真实 Postgres（推荐**干净库**或确认迁移已最新）：`docker compose -f infra/docker-compose.yml up -d postgres` → 设 env gates → `pnpm db:setup` → `pnpm verify:full`。
   - `db:setup` 顺序固定：platform → presence → files → forms → notification → seed。期望存在 presence 迁移 `0001_m9_status_dictionary.sql` 与 `0002_widen_status_records_status.sql`（已迁移库无 `Applied` 行属正常）。seed 输出 `permissionCount=25`（M9-2 后基线；M9-3a/3b/4 未新增权限点；执行时记实际值）。
   - 不要用陈旧迁移态的旧 `work_platform` 库判绿/判红（M9-1 曾遇 `status varchar(32)` 旧库；`0002` 已前向收敛）。
5. `pnpm docker:build` + `docker compose -f infra/docker-compose.prod.yml config` + `up -d` / `ps` / logs / `down`。
6. 浏览器 smoke（§2.4 / §4.2.3）：本地 `gateway-api`（3000）+ `workbench-shell` Vite（5173），走真实 Postgres。
7. 文档收口 + `verification-log`；PR 后以 CI（Node 22 + `postgres:17`）作最终确认（§2.2）。

### 2.2 完整门禁（必须全过，env gate 显式设置）

`pnpm verify` = `lint && check:repo && typecheck && test && test:e2e && build`；`pnpm verify:full` = `pnpm verify && pnpm test:db && pnpm test:e2e:postgres`。**`verify:full` 自己不会设置 env**：`test:db` 缺 `RUN_POSTGRES_INTEGRATION=true`、`test:e2e:postgres` 缺 `RUN_POSTGRES_E2E=true` 会**静默 skip**（假绿）。

**M9-4 合并后基线（`6c0d913` = M9-4 `a1ff497` + PR #55 文档收口；测试计数摘自 `verification-log` 的 `M9-4 Presence Board Excel Export`，PR #55 只改文档、不改计数；执行后按实际记录；数字下降或新增 skip 必须解释）**：

| 命令 | 分组 | 基线 |
| --- | --- | --- |
| `pnpm verify`（快路径，无 PG gate） | unit | 61 files / 432 passed，**5 files / 41 tests skipped**（5 个 PG-gated 文件，预期） |
| | web | 40 files / 145 passed，0 skipped |
| | default e2e | **12 files / 70 passed** |
| `pnpm verify:full`（PG gate 开启） | unit | **66 files / 473 passed**，0 skipped |
| | web | 40 files / 145 passed |
| | default e2e | 12 files / 70 passed |
| | `test:db` | **5 files / 41 passed**，0 skipped |
| | `test:e2e:postgres` | **3 files / 16 passed**，0 skipped |

```powershell
# 1) 快路径（NODE_ENV=test；本机 Node 25 才需 NODE_OPTIONS=--localstorage-file=<ws>/.ls-test）
$env:NODE_ENV = 'test'
pnpm verify

# 2) 全路径：先在 Docker 起 Postgres，再显式设 gate
docker compose -f infra/docker-compose.yml up -d postgres
$env:DATABASE_URL = 'postgresql://work:work@localhost:5432/work_platform'
$env:RUN_POSTGRES_INTEGRATION = 'true'
$env:RUN_POSTGRES_E2E = 'true'
$env:PLATFORM_BOOTSTRAP_ADMIN_PASSWORD = 'admin123'
$env:PLATFORM_REPOSITORY_DRIVER = 'postgres'   # 与 CI test:e2e:postgres job 对齐；默认也是 postgres
pnpm db:setup
pnpm verify:full

# 3) Docker / compose（M9 不改部署形态：5 个应用镜像构建、7 个服务）
pnpm docker:build
docker compose -f infra/docker-compose.prod.yml config
docker compose -f infra/docker-compose.prod.yml up -d
docker compose -f infra/docker-compose.prod.yml ps
docker compose -f infra/docker-compose.prod.yml logs --tail=80 gateway-api platform-api im-adapter-api realtime-gateway workbench-shell
docker compose -f infra/docker-compose.prod.yml down

# 4) 证据形式 / 文档引用 / diff
pnpm evidence
node scripts/check-doc-refs.mjs
git diff --check
```

- **M9-4 基线所用的本地 env**（verification-log 记录的命令）是 `DATABASE_URL` + `RUN_POSTGRES_INTEGRATION=true` + `RUN_POSTGRES_E2E=true` + `PLATFORM_BOOTSTRAP_ADMIN_PASSWORD`；该记录未列 `PLATFORM_REPOSITORY_DRIVER`（默认 driver 即 postgres）。`PLATFORM_REPOSITORY_DRIVER=postgres` 可按 CI 的 `test:e2e:postgres` job 显式设；`NODE_ENV=test` 用于规避本机 web/e2e 的 production 陷阱。**若本机 Node 25**：加 `NODE_OPTIONS=--localstorage-file=<ws>/.ls-test`（当前作者机 Node v24.15.0 / pnpm 10.0.0，无需）。
- **CI 最终确认**：PR 开出后 `gh pr checks <PR号>`，仓库必需检查 `verify`（Node 22 + `postgres:17`，含 `db:setup`、lint、check:repo、typecheck、`test`、`test:db`、`test:e2e`、`test:e2e:postgres`、build）与 `docker-build` 必须 pass。若本机无法跑 `verify:full`（Docker/PG 不可用），按 `docs/development-workflow.md` §2 写明失败原因 / 已完成替代检查 / 须在 CI 补跑项，并以 CI 的 `verify` job 为最终确认；**不得只凭快路径判绿**。
- 已知偶发假红：`test:e2e` 紧跟 `pnpm test` 时的 Vitest `ERR_IPC_CHANNEL_CLOSED`。按 `docs/agent-workflow.md` §1.4 **分段复跑**并如实记录（`pnpm check:repo` / `pnpm test` / `pnpm test:e2e` / `pnpm build`），以 CI 完整链路最终确认；不要「反复重跑到绿」。
- Docker / compose 断言：`docker:build` 退出 0；镜像仍为 5 个应用（gateway-api / platform-api / im-adapter-api / realtime-gateway / workbench-shell），无新增 / 缺失服务，无新迁移入口；compose `config` 无悬空引用，`up` 后 postgres/redis healthy；四个 Nest 服务（gateway-api / platform-api / im-adapter-api / realtime-gateway）日志出现 `Nest application successfully started`，`workbench-shell`（`nginx:1.27-alpine`，非 Nest）检查容器 healthy 或首页/静态资源 200，`down` 干净。若本机无法构建，写「依赖 CI docker-build job」并确保 PR 的 `docker-build` CI 绿。

### 2.3 假绿核查（强制，source-review，不是裸 grep）

1. **env-gated 真跑**：`verify:full` 输出必须出现 `test:db` **5 files / 41 passed** 与 `test:e2e:postgres` **3 files / 16 passed**（基线；实际按输出）且**无 skipped**；对照快路径里「5 files / 41 tests skipped」是**预期**的 PG-gated skip，不要混同。缺 gate 时两组会整组 skipped —— 判 fail。
2. **e2e 显式枚举**：根 `package.json` 的 `test:e2e` 是**显式文件清单**（`vitest.e2e.config.mts` 的 include 很宽，但脚本只接受列出的文件）。基线 **12** 项，必须包含四个 M9 in-memory spec：`presence-status-types.e2e-spec.ts`(3 tests)、`presence-registration-forms.e2e-spec.ts`(4)、`presence-board-realtime.e2e-spec.ts`(4)、`presence-board-export.e2e-spec.ts`(7)；`people-aggregation.e2e-spec.ts`(2) 是 M8 聚合回归。合计 M9 默认 e2e = 18 tests。`presence.e2e-spec.ts` 只走 `test:e2e:postgres` 枚举（3 files / 16 tests，其中 presence 8 tests），不在默认清单里，别漏看。**若任何 M9 spec 未出现在 vitest 输出 / 计数掉到 12 以下 / 新增了文件却没进枚举 → 假绿，必须修**。
3. **web spec 收集**：`vitest.web.config.mts` include 为 `modules/**/web/**/*.spec.tsx`、`packages/**/*.spec.tsx`、`apps/**/*.spec.tsx`（jsdom）；必须为 40 files / 145 passed 且 0 skipped（M9-3a 曾留的两个 `describe.skip` 已由 M9-3b 解除）。注意 presence web 的 `.spec.ts`（`presence-api-client` / `forms-mirror` / `runtime` / `statusTagColor`）归 **unit** 组、不归 web 组。重点确认这些真跑：`PresenceBoardPage.spec.tsx`、`RegisterStatusPage.spec.tsx`、`StatusTypesPage.spec.tsx`、`DynamicFormFields.spec.tsx`、`PresenceBoardExportModal.spec.tsx`、`modules/platform/web/src/pages/EmployeeProfileDrawer.spec.tsx`（内含 `PresenceSection` 语义）。
4. **M9 各切片新增测试真实运行**（在 vitest 输出或定向 `--reporter=verbose` 里确认文件名）：
   - unit：`modules/presence/api/src/status-type/presence-status-type.service.spec.ts`、`status/presence-status.service.spec.ts`、`status/presence-board-export.workbook.spec.ts`、`db/in-memory-presence.repository.spec.ts`、`modules/forms/api/src/forms/forms.service.spec.ts`、`db/in-memory-forms.repository.spec.ts`、`modules/notification/api/src/events/notification-event.subscriber.spec.ts`、`apps/gateway-api/src/forms-link/presence-forms-link.adapter.spec.ts`、`apps/platform-api/src/seeds/seed-data.spec.ts`、`packages/http-client/src/create-http-client.spec.ts`；
   - PG-gated：`modules/presence/api/src/db/postgres-presence.repository.integration.spec.ts`（11 tests）、`modules/forms/api/src/db/postgres-forms.repository.integration.spec.ts`（5）；
   - 5 个 PG integration 文件合计 41 tests：platform 17 + presence 11 + files 5 + forms 5 + notification 3；3 个 PG e2e：platform-api.postgres 7 + presence 8 + files-upload.postgres 1 = 16。
   - `seed-data.spec.ts` 的守护已翻转：**只核对 `forms:presence-definition:view` / `forms:presence-definition:manage` 的两处 `toContain` 断言**（`:86-91` 附近）并在位，派生 `expectedPermissionCodes` 仍由 manifest 运行时派生。**不要要求「无 `.not.toContain` 残留」**：`:59-64` 的 `approval:task:approve` / `report:weekly:view` 两条 `.not.toContain` 是停用 manifest 的合法负向守护，**必须原样保留**，不得误删。
   - 在 presence 相关 spec 里 `describe.skip` / `it.skip` 应为 0（唯一 `describe.skipIf(!runE2E)` 是 `presence.e2e-spec.ts` 的 PG gate，属预期）。
5. **`pnpm evidence` 只查形式**（有 Validation 小节 + 一条同时含命令与结果的 bullet），不查真伪；真值仍靠本轮实际命令输出 + 人复核。
6. **不要用删除/跳过测试、改低门槛、只跑定向测试的方式变绿**；出现数字变化先查明原因。

### 2.4 浏览器 smoke 设计（真实浏览器；数据准备与顺序）

**强制**：用真实浏览器（本机 Chrome headless via CDP 可；不往仓库加 Playwright 等依赖，临时脚本与截图放 `.tmp/`（本机被 git exclude 忽略），**不提交**）。每个步骤记录实际数据（账号 / 状态 key / 记录 id / 下载文件名 / 观测文字），不能只写「已通过」。M9-5 不重跑 UI 还原度刀（L2 验收与截图已在 M9-3b / M9-4 记录）；本轮只验功能与可达性。

**UI 缺口说明（先读，避免误判 fail）**：员工建号 / 改部门等管理写 UI 仍按 M8-6 缺口说明**走 API**（M8-7 结转）；forms 定义管理 UI 未交付（M9-3b D-6 / §7.6 结转），配置 `presence.status.<key>` 模板**走 API**；这两类在 log 注明「UI 延后，API 路径」。已交付 UI 的步骤必须走浏览器：看板、登记 / 取消、状态字典、导出、平台人员页抽屉在位区、通知铃铛。

**数据准备（fresh DB / `pnpm db:setup` 后；all via gateway `/api/...`，admin token）**：

- `enterpriseId` 取 `GET /api/platform/auth/me`（seed 默认 `00000000-0000-0000-0000-000000000001`）。
- 部门：`POST /api/platform/departments {name:'研发部', code:'M9RD'}` 与 `{name:'市场部', code:'M9MKT'}`；建人后 `PUT /api/platform/departments/:id {managerUserId}` 设负责人。
- 角色：`POST /api/platform/roles`，body 需 `enterpriseId, code, name, permissionCodes, dataScopes`（`dataScopes` 按下表：部门 / 员工角色用 `presence` 的 `department` / `self` / `company`；`m9noperm` 用 `profile`=`company`）。

  `dataScopes` 是 **数组**（`RoleDataScopeDto[]`，见 `apps/platform-api/src/rbac/role.dto.ts:14-20`），不是 map。实际 JSON 形状示例（部门负责人角色）：

  ```json
  {
    "enterpriseId": "00000000-0000-0000-0000-000000000001",
    "code": "m9-presence-dept-manager",
    "name": "M9 部门负责人",
    "permissionCodes": ["presence:board:view"],
    "dataScopes": [{ "dataType": "presence", "scope": "department" }]
  }
  ```

  员工角色：`permissionCodes` = `["presence:status:create","forms:record:submit","forms:presence-definition:view","presence:board:view"]`、`dataScopes` = `[{ "dataType": "presence", "scope": "self" }]`；`m9noperm` 用 `dataScopes` = `[{ "dataType": "profile", "scope": "company" }]`（无 presence 权限）。

  | 账号（初始密码 `Presence123`，可另定） | 姓名 / 部门 | 角色权限 / presence 范围 | 用途 |
  | --- | --- | --- | --- |
  | `m9mgra` | 研发主管 / 研发部（managerUserId） | `presence:board:view`；presence=**department** | 部门范围看板；A 通知接收人；无 `forms:record:view` 的导出对照 |
  | `m9mgrb` | 市场主管 / 市场部（managerUserId） | 同 `m9mgra` | 换部门后的看板归属；B 通知接收人 |
  | `m9empa` | 艾沐 / 研发部 →（S5 中）市场部 | `presence:status:create`、`forms:record:submit`、`forms:presence-definition:view`、`presence:board:view`；presence=**self** | 自助登记 v2 / 取消 / 范围 / 换部门 |
  | `m9empb` | 贝塔 / 市场部 | 同 `m9empa` | 缺省在岗、范围对照 |
  | `m9hr` | 人事字典管理员 / 研发部 | `presence:status-type:manage`、`forms:presence-definition:view`、`forms:presence-definition:manage`、`presence:board:view`；presence=**company** | 状态字典管理（HR/管理员专属） |
  | `m9noperm` | 无在位权限 / 研发部 | `platform:employee:view`；`profile` scope=**company**（能看员工列表与抽屉）；**无任何 presence 权限** | 越权 / `PresenceSection` hidden 分支 |
  | admin | 系统管理员 / seed 默认 | 全部权限 | forms 定义配置、跨部门验证、导出、人页 |

  普通员工自助登记权限 = 三件套 `presence:status:create` + `forms:record:submit` + `forms:presence-definition:view`（缺 `forms:record:submit` 按反枚举返回 404 且不建记录）；`presence:board:view` 另加用于本 smoke 看 / 导自己；**读自己的 forms 记录 by-id 另需 `forms:record:view`**（记录门，见 §9-C），本 smoke 以 admin 读。seed **只有 admin 角色**（M9-2 已记录对 RFC「默认员工角色」的事实修正）；所有员工角色在运行时创建。

- 员工：`POST /api/platform/employees {employeeNo, account, name, departmentId, initialPassword}` → `PUT /api/platform/employees/:id/roles {roleIds}`。新员工 `mustChangePassword=true`：冒烟前对浏览器要用的账号走 `POST /api/platform/auth/change-password {oldPassword,newPassword}`（或首登向导）改密；这是 M8 既有行为，不重验。若未改密直接登录会进首登向导，按向导完成即可并记录所用方式。
- 状态字典：用**浏览器**（`m9hr`）在 `/presence/status-types` 新建 `vip_visit` / **`贵宾接待`**（sortOrder 60），再改名为 **`重要来宾接待`**（后面一律用这个 label，验证 label 驱动与通知文案）。
- forms 定义（admin，API）：`PUT /api/forms/definitions/presence.status.vip_visit`：

  ```json
  {
    "revision": 0,
    "fields": [
      { "fieldKey": "visit_purpose", "label": "来访事由", "fieldType": "text", "required": true, "sortOrder": 1 },
      {
        "fieldKey": "visit_level",
        "label": "接待级别",
        "fieldType": "single_select",
        "required": false,
        "sortOrder": 2,
        "options": [
          { "key": "normal", "label": "普通" },
          { "key": "vip", "label": "重要" }
        ]
      }
    ]
  }
  ```

  记录响应里的 `revision` 供登记请求的 `form.definitionRevision` 使用；`GET /api/forms/definitions/presence.status.vip_visit` 可核对。**表单值走 `form.values`；客户端传 `formRecordId` 应被忽略**（M9-2 e2e 已断言，smoke 可复核）。

- 时间：默认用「现在 - 5 分钟」到「现在 + 2 小时」作为活跃窗口；第二条追加记录用「+1 天」的未来非重叠窗口（证明 append 不覆盖且不重叠）。避免复用有残留活跃记录的库。

### 2.5 RFC 对账设计（§14 / §15 / §16 / §17 / §18）

执行人须打开 RFC 原文逐条对着下表打勾，并把结论写进 `verification-log`（表见 §4.2.4）；**不允许以「任务包说已交付」代替看证据**：

- **§14 本期做 / 预留 / 不做**：10 行逐行判「已交付 / 按 RFC 未做 / 显式结转（给 follow-up 名）」；结转不算缺口，但必须写明去向，不得静默。
- **§15 后端退出标准 1–10**：逐条给「已交付证据（测试文件 / 迁移 / security 结论）+ M9-5 复核断言」；§15-10 的 `verify` 由本片 `verify`/`verify:full` 实测覆盖。
- **§16 切片 M9-1..M9-5**：一行一证据 / 合并记录；确认 M9-3a→M9-3b 回归窗口已关闭（web 组 skip 归零）。
- **§17 文档影响**：architecture / module-contract / security-baseline / foundation-progress / doc-index / verification-log 逐项核对，只有 §4.3 列出的必要校正；RFC §15 对账写进 log（不改 RFC 文本）。
- **§18 三项拍板**：① archive-only（含缺省不可停用、preset 不可硬删、历史记录仍可读、无 DELETE 路由/按钮）；② 在岗=缺省态（名册无记录行 `isDefault:true`；缺省 key 不可登记；M10 依赖口径）；③ 字典管理仅 HR/系统管理员（`presence:status-type:manage` guard + 菜单 + e2e 403；普通员工 / 部门负责人不可管理）。

### 2.6 安全复核与 follow-up 处置

- 四个强制切片（**M9-1 / M9-2 / M9-3a / M9-4**）必须已各自有独立 security-reviewer 结论、**无未关闭 Major**；M9-3b 非强制但记录 LGTM。逐条对照 `verification-log` 的 security 段（§4.2.5 表）。
- 本片本身不新开安全评审；**若回归修复触及安全敏感面则按 §状态 的判定补审**。
- 已登记 follow-up 全部**只列不修**（§4.2.5 表；指向 `foundation-progress.md` §7 原行）；只关闭纯文档旧表述（security-baseline §5.3、research README、runbook 指针、module-contract 旧路由行）。M9-4 状态回填已由 PR #55 `6c0d913` 关闭，不再列入本片。任何新发现写进 `foundation-progress.md` §7 并在 log 记，不顺手修。

### 2.7 文档同步与退出判定

- 只有 §4.3 / §7 列出的 docs 可以改；`verification-log` 追加新条目（不改历史）；M9 Done 的判断必须全部满足 §5 退出标准。
- 若任何门禁没跑 / 没绿 / 对账有缺口：**不得标 M9 Done**；把阻塞与证据写进 log / 回报 lead。

## 3. 模块结构增量

**预期只改文档。** 逐文件清单（执行时按实际 diff 核对；先给精确清单，偏离先停下说明）：

- `docs/tasks/m9-5-delivery-verification.md` — **新增**（本任务包，即本文件；由作者 PR 提交）。
- `docs/verification-log.md` — **追加** `### M9-5 Presence v2 Delivery Verification` 条目（顶层 `## <实际日期>`；不改任何历史条目）。
- `docs/foundation-progress.md` — M9 状态、§6 当前下一步、§6.6 M9 切片表、§7 follow-up（见 §7）。
- `docs/doc-index.md` — §7 任务包目录加 M9-5 行（M9-4 行已由 PR #55 `6c0d913` 校正为已合并 / security LGTM，**勿重复改**）。
- `docs/security-baseline.md` — §5.3 的旧句「`presence/board` 看板仍按在位记录的部门快照过滤，待 M9 在位 v2 统一。」**只改这一句为 M9-3a 已收口事实**（实时名册部门；记录快照仅审计 / 历史）；其余不动（§5.3 / §8.2 / §16 的 M9 条款已由前序切片补）。
- `docs/research/README.md` — 第 42 行 M9-4 索引摘要从「推荐 `write-excel-file@4.1.1`」校正为 2026-12-19 补充复审后的结论（首选库族、精确锁版 `write-excel-file@4.1.20`、旧 4.1.1 结论不沿用）；不改报告正文。
- `docs/runbooks/presence-mvp-smoke.md` — 顶部「适用」处加一条最小适用性指针：M9 v2 的 smoke 以 `docs/tasks/m9-5-delivery-verification.md` 为准，§7 六步是 M4 旧 enum UI；§1–§6 / §8 bring-up 与 28P01 故障树仍适用。**不改 §7 步骤本身**。
- `docs/module-contract.md` — §5 路由表旧行 `GET /api/presence/status-records` → `GET /api/presence/status-records/mine`（按 `presence-status.controller.ts` 的实际路由；lead 已确认属文档同步，可顺手改对）；其余不动。

**预期不改（除非验证中发现与 M9 交付事实矛盾的旧表述，并逐处写进 log）**：

- `docs/architecture.md` — 前序切片已补 M9 内容；M9-5 只核对，无 drift 不改。`docs/module-contract.md`：除上一条已确认的旧路由行外只核对，无 drift 不改。
- `docs/deployment.md`、`infra/*`、任何源码 / 测试 / 迁移 / seed / `package.json` / `pnpm-lock.yaml` — M9-5 预期零改动。
- `docs/tasks/m9-1-*.md`、`m9-2-*.md`、`m9-3a-*.md`、`m9-3b-web-v2.md`、`m9-4-*.md`、`docs/rfc/m9-presence-v2.md` — 历史 / 已 Accepted 文本，**不改**。
- `.tmp/**` — 本地 smoke 截图 / 临时脚本（已被本地 git exclude 忽略；**不提交**）。

**回归例外（仅当验证暴露回归）**：最小修复 + 回归断言，逐文件在 PR/`verification-log` 记录「改了什么、为什么、补了什么断言」；若新增 e2e 文件必须同步根 `package.json` 的 `test:e2e` / `test:e2e:postgres` 显式枚举（否则假绿），并在 log 写明文件数与测试数变化；若触及安全敏感面，PR 标 security-sensitive 并补独立 security-reviewer。无回归则**不改任何代码**。

## 4. 验证

### 4.1 命令（全部执行；从仓库根；记录实际输出与数字）

```powershell
# 0) 基线冻结（记录实际值）
git rev-parse --short HEAD
git status --short
foreach ($sha in @('85ea16d','9409bb0','e515966','b45d319','a1ff497')) {
  git merge-base --is-ancestor $sha HEAD
  if ($LASTEXITCODE -ne 0) { throw "missing $sha in HEAD" }
}
node -v
pnpm -v
pnpm install --frozen-lockfile

# 1) 快路径：NODE_ENV=test（Node 25 还需 NODE_OPTIONS=--localstorage-file=<ws>/.ls-test）
$env:NODE_ENV = 'test'
pnpm verify

# 2) 全路径：先起本地 Postgres，再显式设 gates（否则 test:db / test:e2e:postgres silently skip）
docker compose -f infra/docker-compose.yml up -d postgres
$env:DATABASE_URL = 'postgresql://work:work@localhost:5432/work_platform'
$env:RUN_POSTGRES_INTEGRATION = 'true'
$env:RUN_POSTGRES_E2E = 'true'
$env:PLATFORM_BOOTSTRAP_ADMIN_PASSWORD = 'admin123'
$env:PLATFORM_REPOSITORY_DRIVER = 'postgres'
pnpm db:setup
pnpm verify:full

# 3) Docker 与 compose（5 个应用镜像 / 7 个服务；不增删服务、无新迁移入口）
pnpm docker:build
docker compose -f infra/docker-compose.prod.yml config
docker compose -f infra/docker-compose.prod.yml up -d
docker compose -f infra/docker-compose.prod.yml ps
docker compose -f infra/docker-compose.prod.yml logs --tail=80 gateway-api platform-api im-adapter-api realtime-gateway workbench-shell
docker compose -f infra/docker-compose.prod.yml down

# 4) 文档 / 证据 / diff
pnpm evidence
node scripts/check-doc-refs.mjs
git diff --check

# 5) 定向复跑（定位 / 分段复跑用；不能替代全量）
pnpm vitest run --config vitest.config.mts modules/presence/api/src/status modules/presence/api/src/status-type apps/gateway-api/src/forms-link/presence-forms-link.adapter.spec.ts
pnpm vitest run --config vitest.web.config.mts modules/presence/web/src modules/platform/web/src/pages/EmployeeProfileDrawer.spec.tsx
pnpm vitest run --config vitest.e2e.config.mts apps/gateway-api/src/presence-status-types.e2e-spec.ts apps/gateway-api/src/presence-registration-forms.e2e-spec.ts apps/gateway-api/src/presence-board-realtime.e2e-spec.ts apps/gateway-api/src/presence-board-export.e2e-spec.ts
$env:RUN_POSTGRES_E2E = 'true'; pnpm vitest run --config vitest.e2e.config.mts apps/gateway-api/src/presence.e2e-spec.ts

# 6) PR 后 CI 最终确认（Node 22 + postgres:17）
gh pr checks <PR号>   # verify 与 docker-build 必须 pass
```

> 记录格式要求（`pnpm evidence`）：新条目顶层必须是 `## <YYYY-MM-DD>`，`### M9-5 ...` 下要有 **Validation / 验证** 小节，且至少一条 bullet 同时包含命令（`pnpm` / `node` / `git` / `docker` 等）与结果词（`pass` / `exit 0` / `已通过` 等）。

### 4.2 可核断言

#### 4.2.1 门禁结果（实际记录，基线见 §2.2）

- [ ] `pnpm verify`：lint / check:repo / typecheck / unit / web / e2e / build 全过；逐项记实际 **files / tests / skipped**，与 §2.2 基线对照。
- [ ] `pnpm verify:full`：在显式 gates 下全过；记 `test:db` 与 `test:e2e:postgres` 的 files/tests/skipped；**两组 0 skipped**；如与基线有差异（新增回归测试等）解释来源。
- [ ] `pnpm db:setup`：六段迁移 + seed 退出 0；记录 presence `0001` / `0002` 是否 applied（已迁移库无 Applied 行正常）与 `permissionCount`（基线 25）。
- [ ] `pnpm docker:build` + compose config/up/ps/logs/down：结果与 §2.2 断言一致，或写明本地受限由 CI 兜底。
- [ ] `pnpm install --frozen-lockfile` pass 且 `pnpm-lock.yaml` 无 diff；`pnpm evidence` / `node scripts/check-doc-refs.mjs` / `git diff --check` pass。
- [ ] CI：PR 的 `verify` 与 `docker-build` 绿；记录 PR 号 / 检查链接 / 运行时间。若本地 `verify:full` 未跑成，必须在此写原因 + CI 兜底结果。

#### 4.2.2 假绿核查（逐条写判定依据；对应 §2.3）

- [ ] env gates 实测：`RUN_POSTGRES_INTEGRATION=true` / `RUN_POSTGRES_E2E=true` 下 `test:db` 5/41、`test:e2e:postgres` 3/16（或实际），**非 skipped**；快路径的 5 files/41 skipped 属预期。
- [ ] e2e 枚举：`package.json` `test:e2e` 基线 12 项且含 4 个 M9 spec（3/4/4/7 tests）；`presence.e2e-spec.ts` 只在 `test:e2e:postgres` 枚举（3 files/16 tests）；New/新增 e2e 若存在已入枚举并记文件数变化。
- [ ] web 40/145、0 skipped；`PresenceBoardPage` / `RegisterStatusPage` / `StatusTypesPage` / `DynamicFormFields` / `PresenceBoardExportModal` / `EmployeeProfileDrawer` 等 spec 被 web config 收集并执行；无新增 skip。
- [ ] unit 66/473（gate 开启）/ 61 files + 41 skipped（快路径）符合预期；M9 各切片 unit 文件实际运行（§2.3 第 4 条清单）。
- [ ] `seed-data.spec.ts` 守护翻转在位（只核对 `forms:presence-definition:view` / `manage` 两处 `toContain`；manifest 派生清单未硬编码）；`:59-64` 的 approval / report 两条 `.not.toContain` 合法负向守护保留。
- [ ] 测试数字 / skip 数有变化时给出原因；不存在「只跑定向 / 改低门槛 / 删测试」。
- [ ] 若遇 `ERR_IPC_CHANNEL_CLOSED`：按 §1.4 分段复跑并记录，不反复重跑；CI Node 22 最终确认。

#### 4.2.3 浏览器 smoke 逐项断言（数据准备见 §2.4；执行时按步骤编号记实际值）

> 步骤可微调顺序，但必须覆盖全部断言；每条记录「操作 / 实际观测 / 结论（pass/fail）」。**「未执行」不得勾过**；不可用的替代证据需说明原因。

- **S1 登录 + 菜单 + 看板基线（admin）**：打开 `http://127.0.0.1:5173/`，`admin/admin123` 登录进入工作台；admin 菜单可见 `在位看板` / `状态登记` / `状态字典`（`/presence/status-types` 菜单仅 `presence:status-type:manage` 可见）。进 `/presence/board`：标题「在位看板」，汇总「在岗 X / 离岗 Y」与行数一致；表头 成员 / 部门 / 状态 / 起止时间 / 备注；**无活跃记录的员工显示 `在岗`**（`isDefault:true`，起止时间 `—`），不显示裸 `working`；有活跃记录的员工显示其字典 label 与真实部门。看板行内**不含** forms 填报值（API 响应里只有 opaque `formRecordId`）。
- **S2 状态字典管理（m9hr 浏览器 + 权限对照）**：`/presence/status-types` 显示 5 个预置（在岗 / 出差 / 外出调研 / 外出 / 休假；在岗=缺省+预置）。点「新建状态」→ 填 `vip_visit` / `贵宾接待` / 60 → 创建，行出现；点「编辑」改成 `重要来宾接待` 并保存 → 行 label 更新；重复 key 创建（API 或 UI）→ 409「状态类型 key 已存在」。
  - **default**：新建一个临时 active 状态（如 `m9_default_probe` / `轮值`）→ 「设为缺省」确认 → 行显示 `缺省`，原 `working` 不再缺省；新缺省行的「设为缺省」「停用」按钮 **disabled**；以 API `POST /api/presence/status-types/:id/archive` 停用缺省 → **409**「缺省状态类型不能停用」；再对原 `working` 点「设为缺省」恢复基线；把 `m9_default_probe` **停用**掉，避免它留在 S3 的登记下拉里。
  - **archive / 占用保护**：对 `休假`（无记录）点「停用」→ 状态变 `已停用`、操作只剩 `恢复`；登记页状态下拉不再含 `休假`；直接 `POST /api/presence/status-records {status:'leave',...}` → **400**（「状态类型不存在或已停用」）；点「恢复」→ 回 `已启用` 且登记页可选。确认 UI 无「删除」按钮；用 admin/HR token 请求 `DELETE /api/presence/status-types/:id` → 404（无此路由）——**archive-only 就是 RFC §18-① 的占用保护，不存在旧式硬删 / 占用删除 409**，不得因找不到而判 fail。历史记录仍可读在 S9 验证。
  - **权限**：`m9mgra` / `m9empa` 侧看不到 `状态字典` 菜单；直航 `/presence/status-types` 被拒；他们调用 `GET /api/presence/status-types/all` / `POST` 管理端点 → **403**（`presence:status-type:manage` guard）。`m9hr` 可管理（验证拍板③：仅 HR / 系统管理员；admin 亦可）。
  - **审计**（DB 抽查；可并入 S7 后统一查）：`SELECT actor_account, action, resource_type, metadata FROM platform.audit_logs WHERE action LIKE 'presence.status-type.%' ORDER BY created_at DESC LIMIT 20;` 应有 `presence.status-type.create` / `update` / `set-default` / `archive` / `restore` 对应条，metadata 含 `key` 与 before/after（label / sortOrder / status / isDefault），actor=`m9hr`；**若不做 SQL 抽查，必须在 log 写明以 M9-1 `presence-status-type.service.spec.ts` 的审计单测为证据**（该单测直接断言每次写审计）。
- **S3 表单定义 + 登记页初态（emp）**：admin 按 §2.4 配好 `presence.status.vip_visit` 定义并记 `revision`；`m9empa` 浏览器登录 → `/presence/register`：本人信息块显示 姓名 / 工号 / 部门（来自当前用户快照，不额外请求 `/employees/me`）；状态下拉 **不含「在岗」**，含 出差 / 外出调研 / 外出 / 休假 / 重要来宾接待；选中 `重要来宾接待` → 出现动态字段 来访事由（text，必填）与 接待级别（select：普通 / 重要）；不选时/加载期间按钮行为按实现（加载中按钮不可提交）。
- **S4 自助登记 v2 + append 不覆盖 + 取消（m9empa 浏览器）**：选 `重要来宾接待`，填「开始时间 = 现在 - 5 分钟」「结束时间 = 现在 + 2 小时」「备注 = M9-5 smoke」；先留空必填 → 提交被拦并显示「请填写来访事由」；填 来访事由=`客户拜访`、接待级别=`重要` → 「提交登记」→ 按钮短暂「提交中…」→ 记录出现在「我的最近记录」，状态列显示 **`重要来宾接待`**（非裸 `vip_visit`）、时间 / 备注正确、操作列有 `取消`。核对浏览器 Network：`POST /api/presence/status-records` 的 body 同时含 `form.definitionRevision`（=S3 revision）与 `values`（`visit_purpose:客户拜访`、`visit_level:vip`），**没有**客户端 `formRecordId`；响应拿到记录 `id` 与 `formRecordId`。admin 用 `GET /api/forms/records/by-id/<formRecordId>` 读到 `visit_purpose`=`客户拜访`、`visit_level`=`vip`（displaySnapshot 为 `{key:'vip',label:'重要'}`）。再做第二条「+1 天」的非重叠登记（值改为 `复访` / `普通`）→ 得到**新的** `formRecordId`；再读第一条记录，值仍是 `客户拜访` / `vip`（**append 不覆盖**）；`GET /api/presence/status-records/mine` 有两条记录、`formRecordId` 均存在。最后点第二条的 `取消` → 按钮「取消中…」→ 行内显示 `已取消`；第一条仍活跃。（第一条的取消留到 S9。）
  - **审计**（DB 抽查；可并入 S7 后统一查）：`SELECT action, resource_id, metadata FROM platform.audit_logs WHERE resource_id = '<第一条 recordId>' ORDER BY created_at;` 应有 `presence.status.create`（metadata 含 targetUserId / status / startAt / endAt / formRecordId，**不含表单值**）与（取消第二条后）`presence.status.cancel`；M9-1 / M9-2 单测已直接断言登记 / 取消审计，**若不做 SQL 抽查，须在 log 注明以这些单测为证据**。
- **S5 看板 + 数据范围 + 实时部门（m9mgra / m9mgrb / m9empa / m9noperm）**：`m9mgra` 看板只出现研发部成员（含 `m9empa`，不出现 `m9empb` / 市场部）；`m9empa`（self scope）只看自己一行（有记录时显示 `重要来宾接待`）；`m9noperm` 看不到看板菜单，直航 / API `GET /api/presence/board` → 403。换部门：admin 调 `PUT /api/platform/employees/<m9empa.id>/profile {departmentId: 市场部id}`；**重新登录**（或让当前用户快照刷新）后：`m9mgra` 看板不再有 `m9empa`；`m9mgrb` 看板出现 `m9empa` 且部门列 = `市场部`、状态 = `重要来宾接待`（实时部门，不是记录快照）；admin 看板同；`GET /api/presence/status-records/mine`（m9empa）里旧记录的 `departmentName` 仍是 `研发部`（快照保留）→ 证明过滤 / 展示走了实时名册；`GET /api/presence/status-records/by-employee/<m9empa.id>`：m9mgra（已无权）→ `{record:null}` 且无 `statusLabel`，m9mgrb / admin → 有 record + `statusLabel:'重要来宾接待'`（含归档 label 口径）。`m9empa` 重新登录后登记页本人信息块部门显示 `市场部`。
- **S6 通知链（`presence.status.changed` → 站内通知 + 看板链接）**：由部门负责人接收（默认 recipients=`department_manager`）。S4 在研发部登记的第一条：`m9mgra` 铃铛未读 +1，通知文案 **`有团队成员登记了重要来宾接待状态，请查看在位看板`**（用 label，不是 `vip_visit`；`sourceModule=presence`、`sourceId`=记录 id）；点击该通知 → 跳到 `/presence/board`。S4 在研发部登记并取消的第二条（同部门）→ `m9mgra` 收到登记 / 取消两条（取消文案 `有团队成员取消了重要来宾接待状态，请查看在位看板`）。S5 把 `m9empa` 移到市场部后，S9 取消第一条 → `m9mgrb` 收到 `有团队成员取消了重要来宾接待状态，请查看在位看板`（未读 +1；换部门后按实时部门找负责人）。通知 / 事件 payload **不含 remark / 表单值**（最小披露；事件契约无 remark 字段）。若触发点被关闭或无法产生，记录实际原因并用 M7 既有 e2e（`notification.e2e-spec.ts` 出差文案）+ M9-1 订阅器单测作为替代证据，**不得静默跳过**。
- **S7 Excel 导出（admin / m9mgrb / m9noperm；真实下载）**：admin 看板点「导出 Excel」→ Modal 标题「导出在位看板」；默认 **7 个基础列全选**、`包含状态填报字段` 未勾。取消勾选 1–2 列（如 结束时间、备注）→ 勾选 `包含状态填报字段` → 点「开始导出」→ 期间显示「导出中…」→ 下载事件产生 xlsx（记文件名 / 大小）→ 页面 toast **`导出文件已生成`**，Modal 关闭。用真实表格软件（Excel/LibreOffice；无则用 OOXML 解析并说明）打开且可解析，解包（unzip/fflate）检查必需 OOXML 条目存在且**无 `<f>` 公式节点**；工作表表头 = 所选基础列（按固定顺序 姓名→工号→部门→状态→开始时间→结束时间→备注 过滤）+ 动态列 **`重要来宾接待 · 来访事由`**、**`重要来宾接待 · 接待级别`**；数据含 `m9empa` 的值 `客户拜访` / `重要` 等；无活跃记录者在岗行时间为空；行集与 admin 当时看板一致；未选列不出现。全部基础列取消 → 「开始导出」disabled 且显示「至少选择一列基础列」。
  - **权限 / 范围**：`m9mgrb`（只有 `presence:board:view`，无 `forms:record:view`）导出并勾选填报字段 → **200** 成功下载，但**只有基础列、无动态列 / 无填报值**（`includeFormFields=true` 不应 403 / 500）；其导出行只含市场部范围。`m9noperm` 无 `presence:board:view` → 菜单不可见、`GET /api/presence/board/export?columns=userName` → 403。self 范围用户导出只含自己（可用 API 核对）。缺 `columns` 或带 `status=...` 等未知 query → 400 JSON envelope 且**无 xlsx 响应头**。
  - **错误展示**：用 CDP/网络拦截令一次 `GET /api/presence/board/export*` 返回 413（或 500）JSON envelope（或断网）→ Modal 内出现 `role=alert` 的具体错误文案，**保留列选择**、不关闭、不产生文件；恢复后重试成功。（若环境不支持拦截，记录实际替代：引用 `PresenceBoardExportModal.spec.tsx` 的 reject→`role=alert` 断言 + M9-4 B 类 413 截图，但不得静默跳过。）
  - **审计**（DB 查询，成功导出后）：`SELECT actor_account, action, resource_type, metadata FROM platform.audit_logs WHERE action='presence.board.export' ORDER BY created_at DESC LIMIT 3;` 每条成功导出**恰好一条**，含 actor、`metadata.scope`（kind / departmentIds）、`columns.base`、`columns.forms`（slotKey / fieldKey / label）、`rowCount`；**不含任何单元格值 / 员工备注 / 姓名等 PII**。失败（413/拦截）不写成功审计。响应头（API 核对）：`Content-Type` xlsx、`Content-Disposition` 含 UTC 日期文件名、`Cache-Control: no-store`、`X-Content-Type-Options: nosniff`。
- **S8 平台人员页 `PresenceSection`（admin；m9noperm 对照）**：admin → `/platform/employees` → 找 `m9empa` 行点「查看详情」→ 抽屉「在位状态」区显示 `重要来宾接待` 的 Tag（服务端 statusLabel，非裸 key）+ `{record.departmentName} · {姓名}` + 起止时间 / 备注（注意：人页在位区展示的是**记录快照**的部门名，M9-3a 的实时部门口径用于看板过滤 / 授权；换部门后这里显示 `研发部` 属既有语义，不要按实时部门误判 fail）；找 `m9empb`（无活跃记录）→ 显示 **`在岗（缺省）`** 与 **`当前无离岗登记`**（不是「当前无在位记录」）；`m9noperm`（有 `platform:employee:view` + profile company scope、无 `presence:board:view`）打开同一抽屉 → `PresenceSection` 为 hidden 分支，显示「当前无在位记录 / 无可查看的在位信息。」（M9-3b 明确 hidden 不迁移）；用 CDP 拦截 by-employee 返回 500 → 显示错误态文案，不冒充「在岗（缺省）」（若无法拦截，引用 `EmployeeProfileDrawer.spec.tsx` 的错误态断言）。
- **S9 边界与守卫（API，必要时浏览器）**：`POST /api/presence/status-records {status:'working', ...}` → **400**「缺省状态（在岗）无需登记」；未知 key → 400；已停用（archive 后）key → 400；重叠区间（第一条活跃窗口内）→ **409**「已存在重叠的在位状态记录」；早于/等于开始时间的结束时间 → 400（不产生孤儿 forms 记录，M9-2 已断言）；对无 `forms:record:submit` 的用户带 `form` 登记 → 404 且不建 presence 记录（e2e `presence-registration-forms.e2e-spec.ts` 已断言；smoke 可选再现）；通过 `GET /api/forms/records/by-id/<m9empa 的 formRecordId>` 以无关用户读取 → 404（记录门）；`GET /api/presence/status-records/by-employee/<越权 id>` → `{record:null}` 无 label。**取消第一条活跃记录**（在 S7 / S8 断言完成后）→ 看板该人回落 `在岗`（缺省），个人历史显示 `已取消`；S6 通知再 +1。之后归档 `vip_visit`（此时已无活跃记录）→ 字典页状态 `已停用`、登记页不再有 `重要来宾接待`、`POST` → 400、`GET /api/presence/status-records/mine` 仍能读到该历史已取消记录（archive-only 的「历史可读」），再点「恢复」→ 登记页选项回来（清理测试数据时可停用）。检查 `presence.status.changed` 的 created / cancelled 事件均带 `statusLabel`（可通过通知文案 / 单测 + 浏览器 Network 或服务日志核对；不夹带敏感值）。

#### 4.2.4 RFC 对账逐条（写进 log）

**A. §14 本期做 / 预留 / 不做（10 行；对 RFC 原表逐行）**

| §14 项 | RFC 状态 | 交付 / 现状（6c0d913 + M9-5 复核） |
| --- | --- | --- |
| 状态字典（`status_types` + 管理 + 预置种子 + 占用 archive） | 本期做 | **已交付**：M9-1 / M9-3b；smoke S2 / S9；`85ea16d` |
| 自助登记 v2 + 每状态 M6 填报字段（激活 `presence.status.<key>`） | 本期做 | **已交付**：M9-2 / M9-3b；smoke S4；`9409bb0`。UI 支持 6 类轻字段（text / textarea / number / date / single_select / multi_select）；`file` / `image` / `employee` 重字段以诚实占位阻断，**已显式结转** §7.6「presence 登记重字段类型支持」，非遗漏 |
| 档案信息自动补全（前端聚合） | 本期做 | **按 M9-3b D-2 核准口径交付**：登记页本人信息只读块（姓名 / 工号 / 部门，来自 `getCurrentUser()` 缓存，零额外 HTTP）；职务 / 手机与字段级自动注入显式结转 §7.6（两条已登记），非遗漏 |
| 看板按数据权限 + 实时组织归属（收口 §7.5） | 本期做 | **已交付**：M9-3a / M9-3b；smoke S5；§7.5 对应行已 Done |
| Excel 导出（可选列，权限随查看） | 本期做（基础） | **已交付**：M9-4；smoke S7；`a1ff497` |
| 按状态筛选 / 分部门分组 / 更细展示 | 可后做 | **未做（符合 RFC）**；不是 M9-5 缺口 |
| 导出体验（模板 / 异步 / 样式） | 可后做 | **未做（符合 RFC）**；已在 §7.8 登记导出后续项（逐字段选择 / 预设 / 模板 / 异步 / 附件） |
| 审批联动（请假批准→登记在位） | 预留 | **未做（预留）**；M11 走事件 / 公开 API；未新增事件，保留接线点 |
| 状态到期自动回落在岗 / 定时清理 | 预留 | **未做（预留）**；当前按区间 `endAt` 计算当前态，无自动 job |
| 桌面端在位 UI | 不做(vNext) | **未做（不做）** |

**B. §15 后端退出标准 1–10（逐条）**

| # | RFC §15 退出标准 | 已交付证据（M9-1..M9-4 @ a1ff497） | M9-5 复核断言 |
| --- | --- | --- | --- |
| 1 | `presence.status_types` 建表 + 双实现 + 迁移 + 预置种子；CRUD（preset 不可删、key 不可改、default 唯一、占用 archive 保护）；`presence:status-type:manage` 进 manifest + seed | M9-1 `85ea16d`；`presence-status-type.service.spec.ts`、`in-memory-presence.repository.spec.ts`；PG `postgres-presence.repository.integration.spec.ts` 11 tests；e2e `presence-status-types.e2e-spec.ts` 3 tests；`seed-data.spec.ts`；迁移 `0001` / `0002` | 全量后确认这些文件真跑（§4.2.2）；smoke S2：五预置、建 / 改名 / 改序 / 设缺省 / archive / restore；`working` 为缺省；缺省不可停用（UI disabled + API 409）；无 DELETE 路由 / 按钮；重复 key 409；`presence:status-type:manage` 在 seed 权限内（`permissionCount=25` 基线），非管理用户 403 |
| 2 | `status_records.status` 放宽为字典 key（DROP CHECK）+ `form_record_id` 增列；现有数据向后兼容；未知 / archived / 缺省 key 登记被拒；重叠 409 豁免按 `is_default` | M9-1 迁移（只 DROP `status_records_status_check`，保留 time_range CHECK）；`presence-status.service.spec.ts`；PG integration（long key、CHECK 断言）；`presence.e2e-spec.ts` 8 tests 含 `working` 400 | smoke S9 逐项 API 断言（default / unknown / archived → 400；重叠 → 409）；历史 `working` 记录与新缺省 key 转移由单测 / PG 集成断言；migration 真跑（§4.2.1） |
| 3 | 自助登记 v2 端到端：建类型 → 配 `presence.status.<key>` 表单 → 登记带填报 → forms **append** 记录创建（不覆盖上次）+ `form_record_id` 关联（e2e 绿，非 mock） | M9-2 `9409bb0`；e2e `presence-registration-forms.e2e-spec.ts` 4 tests（预置 + 运行时自定义 key、append 不覆盖、by-id 回读、跨用户 404、缺 submit 404、revision 409）；`forms.service.spec.ts`、`presence-forms-link.adapter.spec.ts`、`forms.service` 单测 | smoke S3 / S4 / S9：浏览器配定义 → 登记带值 → 两次登记不同 `formRecordId`、第一条值不变；`form_record_id` 落库（mine 响应）；by-id 读回；客户端 `formRecordId` 被忽略（e2e + smoke 观察） |
| 4 | 看板实时化 + 名册反转（`listEmployeesByScope` 扩面）：无记录者显示在岗；实时部门 + `matchesScope`；换部门后归属正确、越权不泄露（e2e 双向） | M9-3a `e515966`；`presence-board-realtime.e2e-spec.ts` 4 tests（范围、department_tree 子树、换部门、label 不泄 forms 值）；`employee-lookup.service.spec.ts`；`presence-status.service.spec.ts` | smoke S1 / S5：admin / mgr-a / mgr-b / emp-a / m9noperm 的范围矩阵；换部门前后看板归属（mgr-a 消失 / mgr-b 出现、实时部门）；`mine` 快照旧部门；`by-employee` 越权 `{record:null}` 不泄露；看板响应无 forms 值 |
| 5 | forms `presence.status.<key>` 槽位激活 + `forms:presence-definition:{view,manage}` 注册进 seed 并翻转守护测试；填报读 / 写授权不绕过；导出 / 聚合读 forms 值不越 forms 门（§9-C） | M9-2 激活槽位 + `seed-data.spec.ts` `.toContain` 翻转；e2e `forms-definition.e2e-spec.ts` / `presence-registration-forms.e2e-spec.ts`；M9-4 `getViewableRecordsByIds` 逐条门（`forms:record:view` + slot `dataType` + 实时部门）；`presence-board-export.e2e-spec.ts` 7 tests | 全量门禁里这些 spec 真跑；smoke S7：m9mgrb（仅 board:view、无 forms:record:view）includeFormFields=true 仍 200 仅基础列、无动态列 / 值；admin 才有动态列；by-id 无关用户 404；记录门口径按 §13 2026-12-19 勘误（不是 definition:view） |
| 6 | `presence.status.changed` payload 放宽为开放 key + `statusLabel`；M7 订阅器消费 `statusLabel`（自定义状态不显示裸 key），通知链向后兼容仍绿 | M9-1 `notification-event.subscriber.spec.ts`（自定义 `vip_visit` → `贵宾接待`，不泄 raw key）；`presence-status.service.spec.ts` 事件断言；M7 `notification.e2e-spec.ts` 出差 / 取消文案 | smoke S6：自定义 label `重要来宾接待` 出现在创建 / 取消通知文案；无 `vip_visit` 裸 key；通知点击到 `/presence/board`；`sourceModule=presence` / `sourceId=recordId`；通知不含 remark / forms 值；未读 +1 |
| 7 | Excel 导出 = presence api 后端同步生成（依赖过三方审查）；presence 列随 `presence:board:view`；forms 列逐 subject 过 forms 记录门（越权留空）；导出审计（actor / 范围 / 列集 / 行数） | M9-4 `a1ff497`；`presence-board-export.e2e-spec.ts` 7 tests（真实 xlsx、scope、base-only for board viewer、公式注入、错误 envelope）；`presence-board-export.workbook.spec.ts`；`presence-status.service.spec.ts` 导出边界；M9-4 verification-log 依赖复审（`write-excel-file@4.1.20`，39 包闭包，audit 0，MIT 等）+ security LGTM | smoke S7：真实下载 xlsx 并打开 / 解包（无 `<f>`、表头顺序与动态列、数据）；m9mgrb 无 forms 权限只基础列；m9noperm 403；缺 query / 未知 query 400；审计 SQL 逐字段断言（不含值）；响应头 |
| 8 | 审计覆盖字典增删改 / 登记 / 导出；新权限点进 seed（含默认员工角色补 `forms:record:submit`，§7） | M9-1 字典审计单测；M9-2 登记 / 取消审计沿用 + 角色三件套；M9-4 导出审计单测 + e2e；`seed-data.spec.ts` 权限全量；M9-2 §0 事实修正：**seed 不建员工角色**，普通员工角色由运行时 M5 角色管理配置 | M9-1 / M9-2 单测直接断言字典 / 登记 / 取消审计；smoke S2 / S4 另做 audit_logs SQL 抽查（`presence.status-type.*`、`presence.status.create` / `cancel`；若不做须注明以单测为证），S7 必做 `presence.board.export` SQL 断言；本 smoke 运行时创建员工角色并用三件套 `presence:status:create` + `forms:record:submit` + `forms:presence-definition:view` 跑通登记（读自己记录另需 `forms:record:view`）；`permissionCount=25` 基线；不得因未 seed 员工角色判缺口 |
| 9 | security-reviewer 独立二审通过（**M9-1 字典管理 / M9-2 forms 读写门 / M9-3a 看板实时化+端口扩面 / M9-4 导出越权外发面，四切片各自过**） | `verification-log` 各条目 security 段：M9-1 LGTM（八点全过，1 Low nit 未修）；M9-2 LGTM（无 Blocker/High/Medium）；M9-3a 无 findings；M9-4 LGTM（12/12，无 P0/P1，P2 已修并复核）；M9-3b 非强制 LGTM | 复核表见 §4.2.5；**无未关闭 Major**；如发现任何未关闭 Major → 阻塞 M9 Done；本片若动安全面须补审 |
| 10 | `pnpm verify` 全绿；涉 schema 变更确认迁移 + 双实现 + Postgres-gated 真跑 | M9-1 迁移 / 双实现 / PG；M9-4 基线：verify（61/432 + 41 skipped、web 40/145、e2e 12/70）；verify:full（66/473、db 5/41、PG e2e 3/16） | M9-5 实测 `pnpm verify` / `verify:full`（gates 显式）/ `docker:build` / compose，实际计数 + 0 非预期 skip；`db:setup` 迁移真跑；CI 最终确认 |

**C. §16 切片成果核对**

| 切片 | 交付结果（合并记录） | 复核要点 |
| --- | --- | --- |
| M9-0 | RFC Accepted 2026-07-01，两轮独立评审 + 三项拍板 | 读 §18 并确认三项落地（见 E） |
| M9-1 | Done，PR #31 `85ea16d`（2026-07-04） | 字典 / schema / 校验 / statusLabel；security LGTM；smoke S2 / S9 |
| M9-2 | Done，PR #32 `9409bb0`（2026-07-09） | 槽位激活 / forms 泛化 / append；security LGTM；smoke S4 / S7 |
| M9-3a | Done，PR #33 `e515966`（2026-07-15） | 名册反转 / 端口 / 实时部门 / statusLabel；security 无 findings；M9-3b 已关闭 web 回归窗口 |
| M9-3b | Done，PR #39 `b45d319`（2026-10-05） | 三页 web v2、`PresenceSection` 语义迁移、skip 债清零；L2 验收 |
| M9-4 | Done，PR #54 `a1ff497`（2026-12-19） | 导出 + forms 批量门 + 审计 + 预算；security LGTM；依赖复查；B 类记录 |
| M9-5 | 本片 | 门禁 + 假绿 + smoke + 对账 + 文档总同步；M9 整段退出 |

**D. §17 文档影响核对**

| 文档 | RFC §17 要求 | 现状 / M9-5 动作 |
| --- | --- | --- |
| `docs/architecture.md` | `status_types` v2、forms 槽位激活 / 记录 API 泛化、看板名册反转、`PlatformEmployeeLookupPort` 扩面 | 已由 M9-1/2/3a/3b/4 补（见 M9 段）；M9-5 只核对无 drift，预期不改 |
| `docs/module-contract.md` | presence 权限点 + 路由补 status-type 管理与导出；forms 记录 API 泛化路由形态 | 已由前序切片补；核对 presence 权限 / 路由 / by-id / 导出 query 语义；**M9-5 按 lead 确认把 §5 旧行 `GET /api/presence/status-records` 改对为 `GET /api/presence/status-records/mine`**，其余不动 |
| `docs/security-baseline.md` | 看板名册过滤口径 + `listEmployeesByScope` 读端口 + 状态字典管理授权；§5.3 数据范围执行说明 | §8.2 / §16 已由 M9-3a 补、§5.3 导出条款由 M9-4 补；**§5.3 旧句（仍写记录快照、待 M9 统一）由 M9-5 校正为实时名册口径**；其余不改 |
| `docs/foundation-progress.md` | M9 切片表 + §7.5 在 M9-3a 收口后置 Done；登记 M4 遗留 `cancelRecord` follow-up | 已登记；M9-4 状态已由 PR #55 `6c0d913` 校正为 Done / 已合并 / security LGTM（**无需重复改**）；M9-5 最终标 Done、关闭两条 docs follow-up、加新 follow-up（如有） |
| `docs/doc-index.md` | 各切片任务包与验收记录 | 加 M9-5 任务包行；M9-4 已由 PR #55 `6c0d913` 校正（**无需重复改**） |
| `docs/verification-log.md` | 各切片验收记录 | 追加 M9-5 条目（含 §14/§15 对账 + 证据 + smoke + 假绿）；不改历史 |
| `docs/research/README.md`（非 §17 但已登记 docs follow-up） | — | M9-4 索引摘要校正（§4.3 / §7） |
| `docs/runbooks/presence-mvp-smoke.md`（非 §17；live doc 漂移） | — | 顶部适用性指针（M9 v2 smoke 看本任务包；§7 是 M4 旧 UI） |

**E. §18 三项拍板落地**

| 拍板 | 复核断言 |
| --- | --- |
| ① 状态类型删除 = archive 停用（被历史记录引用不可硬删；preset 不可删、仅可停用） | 无 `DELETE /api/presence/status-types/:id` 路由、UI 无删除按钮（smoke S2 404 + 源码审查）；preset 只能 archive / restore；已取消历史记录在 archive 后仍可读（S9）；缺省不可停用（409）；不存在硬删 |
| ② 「在岗」= 缺省态不强制登记（`is_default`；M10 据「无活跃离岗记录」判定） | 看板无记录者 `isDefault:true` / `statusLabel:在岗`（S1）、缺省 key 登记被拒 400（S9）、`presence.status.changed` 正常带 label；**已知残余**：`getBoard` / `listActiveRecords` 未按 `is_default` 排除历史活跃缺省记录（§7.6 已登记，M10 新只读方法必须显式过滤；本片不修，须在 log 复述并在对账表注明不阻断）；M10-0 RFC P-3 已按此口径 |
| ③ 状态字典管理权限仅 HR / 系统管理员（`presence:status-type:manage`） | 权限点进 contract / manifest / seed（admin 全量授权）；`m9hr` 可管理；普通员工 / 部门负责人（m9empa / m9mgra）看不到菜单、直航被拒、`GET /all` / POST 等 403（e2e `presence-status-types.e2e-spec.ts` 第 2 条 + smoke S2）；seed 无员工角色、HR 角色为运行时授予，不算缺口 |

#### 4.2.5 security-reviewer 记录 + follow-up 处置

**四切片 security-reviewer 结论（读 `verification-log` 原文核对，不只看本表）**：

| 切片 | 要求 | 已记录结论 | 未关闭 Major | M9-5 复核 |
| --- | --- | --- | --- | --- |
| M9-1 | 必须 | 独立 security-reviewer **LGTM**（八关注点全过、无越界）；1 个非阻塞 Low nit（不可达防御分支，未修） | 无 | 复核 `M9-1 Status Dictionary Backend` PR #31 review 段 |
| M9-2 | 必须 | 独立 security-reviewer **LGTM**（无 Blocker / High / Medium；1 条 informational Low 不要求改）；workflow code-review 4 组已修 / 记录 | 无 | 复核 `M9-2 ...` PR #32 review 段（diff `3830776..eec1c53`） |
| M9-3a | 必须 | 独立 security-reviewer **无 findings**（scope 服务端、读端口窄字段、越权不泄露、看板无 forms 值、guard 不变、§8.2 / §16 已补） | 无 | 复核 `M9-3a Board Realtime Backend` security 段 |
| M9-3b | 非强制（只读响应加 label） | 独立 security review **LGTM**（授权不变、无 forms 值、label 非敏感） | 无 | 复核 `M9-3b Presence Web v2` Independent review 段 |
| M9-4 | 必须 | 独立 security-reviewer **LGTM，无 P0/P1，12/12 通过**；P2 在 `4b38ab9` 处理并复核 LGTM maintained | 无 | 复核 `M9-4 ...` Security review 段 |

> **结论**：四切片 security-reviewer 已记录、**无未关闭 Major**（M9-1 的 Low nit / M9-2 的 informational Low 为非阻塞；M9-4 的 P2 已关闭）。若执行时任一记录与上表不符或仍有未关闭 Major → 停下回报 lead，不标 M9 Done。M9-5 本片不做安全评审（除非回归修复触及安全面，届时补审）。

**follow-up 处置表（本片重点；全部不搭车修，只列 / 记）**：

| Follow-up（来源） | M9-5 处置 |
| --- | --- |
| `security-baseline.md` §5.3 旧句（§7.8 docs follow-up） | **本片关闭**：改为实时名册口径（§7） |
| `docs/research/README.md` 第 42 行 M9-4 索引旧结论（§7.8 docs follow-up） | **本片关闭**：同步 2026-12-19 补充复审 / 4.1.20（§7） |
| foundation-progress / doc-index M9-4 状态回填（已在 PR #55 `6c0d913` 完成） | **已关闭**：PR #55 已写 Done / 已合并 / security LGTM；M9-5 不重复改 |
| `module-contract.md` §5 旧路由行（`GET /api/presence/status-records` vs 实际 `.../mine`） | **本片关闭**：lead 确认属文档同步，可顺手改对为 `GET /api/presence/status-records/mine`（§3 / §7） |
| `presence-mvp-smoke.md` §7 仍是 M4 enum UI | **本片加最小适用性指针**（不改步骤）；不删旧文 |
| `[Quality follow-up] presence.status_records.remark` 登记路径无长度上限 | 不修；保留 §7.8 Pending |
| `[Export follow-up]` 逐字段选择 / 预设 / 模板 / 异步 / 附件 | 不修；保留 §7.8 Pending（RFC 可后做） |
| `[Export follow-up]` 同步导出无并发 / 限流闸 | 不修；保留 §7.8 Pending |
| `[Export follow-up]` 预检与 `listActiveRecords` 非同一快照（TOCTOU） | 不修；保留 §7.8 Pending |
| `[UI follow-up]` 共享 `@work/ui` Modal 缺 aria-modal / aria-labelledby / 焦点管理 | 不修；保留 §7.8 Pending |
| `[Presence follow-up]` 归档 key 的活跃记录展示不对称 | 不修；保留 §7.6 Pending（smoke 可记一次实际观察，不判 fail） |
| `[Presence follow-up]` `getBoard` / `listActiveRecords` 未按 `is_default` 排除活跃缺省记录 | 不修；保留 §7.6 Pending；M10 新只读方法必须显式过滤（M10-0 RFC P-3）；记入 §18-② 对账 |
| `[Security follow-up]` presence `cancelRecord` 仓库层无 `enterpriseId` 复核 | 不修；保留 §7.1 Pending（多租户前修） |
| `[Presence/Forms]` 重字段类型支持、forms 定义管理 UI、档案字段级自动注入、本人信息块职务 / 手机 | 不修；保留 §7.6 Pending（各自名额） |
| M8-S / M8-P / M8-H / M8-7 / 镜像裁剪 / Gateway HA / platform-api 端口发布等 M8 结转 | 不关闭；与本片无关 |
| M9-5 验证新发现 | 只登记到 `foundation-progress.md` §7 + log（不修）；若阻塞交付则回报 lead |

### 4.3 文档同步清单（执行后逐项打勾；详见 §7）

- [ ] `docs/verification-log.md` 追加 M9-5 条目（Validation 小节 + 实际命令结果 + smoke 逐项 + 对账 + 假绿 + 安全结论 + follow-up；顶部日期用实际执行日）。
- [ ] `docs/foundation-progress.md`：§1 M9 → Done；§6 下一步改 M10；§6.6 M9-5 行 Done（PR / 合并 SHA / 日期 / verification-log 锚点；M9-4 已由 PR #55 置 Done，不重复改）；§7 关闭两条 docs follow-up + 登记新 follow-up（如有）。
- [ ] `docs/doc-index.md`：§7 加 M9-5 任务包行（M9-4 已由 PR #55 校正，不重复改）。
- [ ] `docs/module-contract.md`：§5 旧路由 `GET /api/presence/status-records` → `GET /api/presence/status-records/mine`（只改该行）。
- [ ] `docs/security-baseline.md` §5.3 旧句 → 实时名册口径（只此一处）。
- [ ] `docs/research/README.md` 第 42 行 M9-4 摘要同步为补充复审 / `write-excel-file@4.1.20`。
- [ ] `docs/runbooks/presence-mvp-smoke.md` 顶部 M9 适用性指针（§7 标注 M4 旧 UI）。
- [ ] `docs/architecture.md` 已核对：无 drift 不改；`docs/module-contract.md` 旧路由行已按上条改对。
- [ ] `node scripts/check-doc-refs.mjs` pass；`pnpm evidence` pass；`git diff --check` pass；`pnpm verify` 的 `check:repo` 仍过（branch gate 也过）。
- [ ] `.tmp/` 截图 / 临时脚本未进 git；diff 只含 §3 清单。

## 5. 退出标准

1. `pnpm verify` 全绿：lint / check:repo / typecheck / unit / web / default e2e / build；实际 files/tests/skipped 已记录并与 §2.2 基线对照，无未解释的下降 / 新增 skip。
2. `pnpm verify:full` 在**显式 env gates** 下全绿：unit 66 files / 473（或实际）、web 40/145、e2e 12/70、`test:db` 5/41、`test:e2e:postgres` 3/16（基线；实际记录），**PG 两组 0 skipped**；`pnpm db:setup` 真实跑过迁移 + seed。
3. `pnpm docker:build` 成功（5 个应用镜像）；compose `config` / `up` / `ps` / `down` 干净（7 服务，无新服务 / 新迁移入口）；或本地受限时按 §2.2 写清原因并以 PR 的 CI `verify` + `docker-build` 绿作最终确认。
4. 假绿核查全部有判定依据：env-gated 真跑、e2e 显式枚举（12 项、含四个 M9 spec）、web config 收集（40/145、0 skip）、M9 各切片新增测试实际运行、seed 守护翻转在位。`pnpm evidence` / `check-doc-refs` / `git diff --check` pass。
5. 浏览器 smoke（真实浏览器）全部步骤完成并逐项记录 pass / fail：S1 登录 / 菜单 / 看板基线；S2 字典 archive / default / 占用保护 / 权限；S3–S4 登记 v2 动态字段 / append 不覆盖 / 取消；S5 数据范围 / 实时部门 / 换部门；S6 通知自定义 label + 看板链接；S7 导出列选择 / 表单开关 / xlsx 可打开 / 错误展示 / 权限范围 / 审计；S8 `PresenceSection` 语义；S9 边界守卫与归档历史。未执行项不得勾过。
6. RFC §14 / §15 1–10 / §16 / §17 / §18 逐条对账完成且无未解释缺口；`§14` 中「可后做 / 预留 / 不做」按 RFC 未做并已登记；显式结转项给出 follow-up 名；§15 十条均有证据与复核结论（对账表写进 `verification-log`）。
7. 四切片（M9-1 / M9-2 / M9-3a / M9-4）security-reviewer 记录复核完毕、无未关闭 Major；M9-3b 记录确认；如回归修复触及安全面已补独立二审；既有 follow-up 未被搭车修且处置表已登记。
8. 文档全部同步（§4.3 / §7）：`foundation-progress` M9 标 **Done**、M9-5 行 Done、下一步 **M10**（M10-0 RFC Accepted，按 RFC §13 开 M10-1）；M9-4 状态已由 PR #55 `6c0d913` 校正（不重复改）；`doc-index` 加 M9-5 行；`verification-log` 新条目完整；security-baseline / research README / runbook 指针 / module-contract 旧路由行的最小校正落实；`architecture` 核对完成。
9. diff 只含 §3 清单（docs + 本任务包；若有回归最小修复，逐文件 + 原因 + 断言入 log）；无新功能 / 新依赖 / 新迁移 / 新权限；`git status` 干净（仅预期文件）；可提交 / 交 PR。
10. 若任何门禁无法运行 / 未绿 / 对账有缺口：不得标 Done；按 `docs/development-workflow.md` §2 写明原因 / 替代检查 / 补跑环境并回报 lead；只有全部满足（或经 lead 明确接受的 CI 兜底）才把 M9 整段置 Done。

## 6. 必须保持不变（避免越界）

- **不新增功能 / 接口 / 权限 / 菜单 / 数据范围 / 迁移 / seed / 依赖**；不改变 `PresenceBoardEntryDto`、`PresenceStatusRecordDto`、`CreatePresenceStatusRecordInput`、`PresenceEmployeeStatusDto` 契约与既有端点语义。
- **不改安全敏感面**：`apps/platform-api/src/{auth,scope,audit,security,rbac,repositories}`、guard / token / session、forms 记录授权、`PlatformEmployeeLookupPort`、导出授权、权限 seed、事件 payload；不借交付验证绕过任何门。
- **不改** `presence.status.changed` 事件契约；不改 M7 订阅器 / 通知逻辑；不改 forms / notification / platform 既有行为；不动 M9-1..M9-4 历史任务包与 `docs/rfc/m9-presence-v2.md` 文本。
- **不追改** `docs/verification-log.md` 历史条目（时间点快照）；只追加。
- **不搭车修** §4.2.5 表中所有 Pending follow-up（`cancelRecord`、`getBoard` default 过滤、归档展示、remark 长度、导出并发 / TOCTOU、Modal a11y 等）；不关闭 M8 结转项。
- **不删 / 不 skip 测试、不改低门槛、不用 mock 假数据充 smoke**；不把「只跑定向」当全量；不把 PG-gated skip 当通过；不反复重跑到绿。
- **不改** lockfile / `package.json`（除回归修复必须且记录；新增 e2e 必须同步显式枚举）；不改部署形态 / compose / Dockerfile（除必须的回归且记录）。
- **不改 runbook §7 的 M4 步骤**（只加适用性指针）；**不改** `docs/research/xlsx-dependency-evaluation.md` 的旧审查记录（已有 2026-12-19 addendum）；不改 RFC。
- 截图 / 临时脚本只放 `.tmp/`，不提交；不提交 `node_modules` / `.env` / 构建产物。

## 7. 完成后更新文档

1. **`docs/foundation-progress.md`**
   - §1 总览 M9 行：`In Progress → Done`；结论写清「M9-1..M9-5 全部 Done；状态字典 + 自助登记 v2（forms 泛化）+ 看板实时化 + web v2 + Excel 导出 + 交付验证通过；M9 整段退出；下一步 M10 日报（M10-0 RFC Accepted 2026-12-19，按 RFC §13 开 M10-1）」。
   - §6 当前下一步 / M9 叙述：M9-4 已是 Done（PR #55 `6c0d913` 已写 PR #54 `a1ff497` / 2026-12-19 / 依赖复审 / security LGTM / B 类结论，**不再重复改**）；只把 M9-5 改 Done（日期 + verification-log 锚点）并把「M10 实施依赖 M9-5 关闭 M9」改为已满足 / 下一步 M10。
   - §6.6 切片表：M9-4 行 `Done`（PR #54 `a1ff497`，security-reviewer LGTM）已由 PR #55 写好，**不要动**；只把 M9-5 行 `Pending → Done` + 实际日期 + `详见 verification-log M9-5 ...`。
   - §7：把 §7.8 的 `[Docs follow-up] security-baseline §5.3` 与 `[Docs follow-up] research/README M9-4 索引` 两行标 Done 并写「M9-5 已校正」；保留其余 follow-up 的 Pending 原状；如有 M9-5 新发现，追加到相应小节（不修）。§7.5 两项保持 Done。
   - **自检**：复核时确认 M9-4 的 Done / 已合并 / security LGTM 行仍是 PR #55 写入的事实（不重复改）；改动后 `foundation-progress` / `doc-index` 不应再出现新的「待合并 / 待回填」（历史 verification-log 的已关闭记录也不动）。
2. **`docs/doc-index.md`**：§7 在 M9-4 条目后新增 M9-5 任务包行（覆盖：全量门禁 + 假绿核查 + 浏览器 smoke + RFC §14/§15/§16/§17/§18 对账 + 文档同步 + M9 退出）；**M9-4 行已由 PR #55 改为已合并 / security LGTM，不再改**。
3. **`docs/verification-log.md`**：新增 `## <实际执行日期>` / `### M9-5 Presence v2 Delivery Verification`，至少包含：
   - **Change set**：M9 合并基线（`a1ff497`；当前 `main` = `6c0d913`，含 PR #55 状态回填）+ 本片做了什么（验证、smoke、对账、文档）；若修了回归，逐条写原因 / 文件 / 断言；若无回归写「无代码 / 测试行为改动」。
   - **Validation**：实际命令与数字（见 §4.1 / §4.2.1）：`pnpm verify`（unit 61/432 + 41 skipped、web 40/145、e2e 12/70）、`pnpm verify:full`（66/473、web 40/145、e2e 12/70、test:db 5/41、test:e2e:postgres 3/16，0 skipped）、`pnpm db:setup`（迁移 / permissionCount）、`pnpm docker:build` + compose、`pnpm evidence` / doc-refs / git diff --check、CI PR 检查结果。**每条前后带命令 + 结果**（满足 `pnpm evidence` 形式）。
   - **Fake-green audit**：§4.2.2 全部项的结论与依据（e2e 12 枚举 / 4 个 M9 spec / web config / PG 非 skip / seed 守护 / 无新增 skip）。
   - **Browser smoke**：S1–S9 逐项实际结果（账号 / 数据 / 观测文案 / 下载文件 / 审计 SQL 摘要）；写清 Chrome headless 或手动浏览器、截图本地路径（不提交）；未做项的原因与替代证据。
   - **RFC reconciliation**：§14（10 项）、§15（1–10）、§16（M9-1..M9-5）、§17、§18（三项拍板）的结论表（可与 §4.2.4 对齐，把每项做成 `[x]` / 结论 + 证据）。
   - **Security review + follow-up disposition**：四切片 security 结论 / 无未关闭 Major；§4.2.5 处置表摘要；新 follow-up 登记位置。
   - **Follow-up**：M10 日报（下一步）；「M9 Done」声明。
   - 新条目顶层日期必须 `## YYYY-MM-DD`，且 `Validation` 小节至少一条 bullet 同时含命令 + 结果词。
4. **`docs/security-baseline.md`** §5.3：只把旧句「既有 `presence/board` 看板仍按在位记录的部门快照过滤，待 M9 在位 v2 统一。」改为与 M9-3a / M9-4 相符的事实（如「M9-3a 起 `presence/board` 按服务端 resolve 的实时员工名册部门过滤（记录快照仅审计 / 历史），M9-4 导出同源」）。其余 M9-4 导出 / §8.2 / §16 段不动。
5. **`docs/research/README.md`** 第 42 行：`xlsx-dependency-evaluation.md` 的 M9-4 结论改为「2026-12-19 补充复审：首选库族 `write-excel-file`（4.1.x），精确锁版 `write-excel-file@4.1.20`；旧 4.1.1 结论不沿用」；不改报告正文 / 旧 addendum。
6. **`docs/runbooks/presence-mvp-smoke.md`**：在「适用」处加最小指针（M9 v2 的 smoke 以本任务包 §4.2.3 为准；§7 为 M4 旧 enum UI，不作为 M9 smoke）。保留 §1–§6 / §8 及 28P01 故障树。
7. **`docs/architecture.md`**：核对（§4.2.4-D）；无 drift 不改。**`docs/module-contract.md`**：把 §5 的 `GET /api/presence/status-records` 旧行改为 `GET /api/presence/status-records/mine`（与 `presence-status.controller.ts` 一致；lead 已确认属文档同步）；其余不动。
8. **`docs/tasks/m9-5-delivery-verification.md`**：不再改动（本任务包已定稿）；实际结果写 verification-log，不反写任务包历史。
9. **不修改** `docs/rfc/m9-presence-v2.md`（§15 对账结论写 log）、`docs/tasks/m9-1..m9-4`、`docs/verification-log.md` 旧条目、`docs/research/xlsx-dependency-evaluation.md` 旧审查、历史 ADR / RFC。

## 8. 提交规范

- 分支：`chore/m9-5-delivery-verification`（或 `docs/m9-5-delivery-verification`）；从包含 `6c0d913` 的 `main` 切出；不直接提交 `main`。
- Conventional Commits；建议单次提交（如有回归修复则拆独立 `fix(...)` 提交，并在 PR 说明「修了什么、为什么、证据」）：

  ```text
  chore(presence): M9 presence v2 delivery verification

  Run pnpm verify / pnpm verify:full (Postgres gates on) / docker:build + compose;
  audit false-green gaps (env-gated counts, explicit e2e enumeration, web config
  collection), browser-smoke the M9 user paths (board roster/default/realtime
  department/scope, dictionary archive/default, registration v2 with append forms
  + cancel, Excel export with column selection/forms gate/audit, PresenceSection
  default-on-duty, statusLabel notifications), reconcile RFC §14/§15/§16/§17/§18
  and the four slice security-reviewer records, and sync docs. Mark M9 done; next
  is M10 (daily report).
  ```

- 若纯文档变更可用 `docs(m9): ...`；PR 描述必须含：基线 commit / 分支、`pnpm verify` 与 `verify:full` 的**实际计数**（含 skipped / e2e 枚举 / PG 非 skip）、docker / compose 结果或 CI 兜底、smoke 逐项结论（真实浏览器）、§14 / §15 / §16 / §17 / §18 对账结论、security-reviewer / follow-up 结论、文档同步清单、**未做事项声明**（§0 本切片不做）；如修回归，列出文件 / 原因 / 新断言 / 是否安全敏感 + 是否补审。
- 不提交 `.tmp/` 截图 / 临时脚本、`node_modules` / `.env` / 构建产物 / 未经审查的第三方源；`pnpm-lock.yaml` 本片预期无 diff。
- PR 的必需检查 `verify` 与 `docker-build` 必须绿；把 PR 号 / 链接（及 CI 结果）写进 `verification-log` 新条目；合并后不再写「待合并」（`docs/agent-workflow.md` §1.5）。
