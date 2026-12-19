# Verification Log

## 2026-12-19

### M9-5 Presence v2 Delivery Verification

**Change set**

- Delivery verification on branch `chore/m9-5-delivery-verification` (worktree `.worktrees/m9-5-exec`), frozen at `main` `5950e74a93e71b5a7f6878ad0dc91c8b58f0b415` (`docs(m9): add M9-5 delivery verification task package (#57)`; includes `6c0d913` PR #55 closeout and `a1ff497` M9-4). Baseline: clean `git status --short`, Node **v24.15.0**, pnpm **10.0.0**; `git merge-base --is-ancestor` exit 0 for `85ea16d`, `9409bb0`, `e515966`, `b45d319`, `a1ff497` (and `6c0d913`). The task package file itself was already part of this baseline (PR #57), so it is not in this slice's diff.
- **Verification only — no code / test / migration / seed / dependency behaviour changed** (no regression was exposed; `pnpm-lock.yaml` unchanged; no new permission, route, migration or seed). Diff is exactly the §3 docs list: new M9-5 entry here, `docs/foundation-progress.md` (M9 Done, M9-5 row, next step M10, two docs follow-ups closed), `docs/doc-index.md` (M9-5 task-package row), `docs/security-baseline.md` §5.3 stale-sentence correction (one sentence), `docs/research/README.md` line 42 (M9-4 index summary), `docs/runbooks/presence-mvp-smoke.md` top applicability pointer, `docs/module-contract.md` §5 old route line → `GET /api/presence/status-records/mine`. `docs/architecture.md` was checked and has no drift (not changed). `.tmp/m9-5/**` CDP scripts, screenshots, logs and evidence JSON are git-excluded and **not committed**.
- Verification ran against two fresh databases created for this slice (`work_platform_m95_verify`, `work_platform_m95_smoke`) — not the long-lived `work_platform` database. PostgreSQL integration/e2e gates were explicitly enabled. Browser smoke used real Chrome 158 headless via CDP against the built `workbench-shell` production bundle served locally with `/api` proxied to the worktree `gateway-api` (detail below).

**Validation**

- `pnpm install --frozen-lockfile`: pass (exit 0, 17s); `git status` clean; `pnpm-lock.yaml` has no diff.
- `NODE_ENV=test pnpm verify`: pass (exit 0) — lint pass; `check:repo` (fidelity, evidence, goal, skills, doc-refs, branch) pass; typecheck pass; **unit 61 files / 432 passed, 5 files / 41 skipped** (66 files total; the 5 skipped are exactly the PG-gated integration files evaluated by the full path); **web 40 files / 145 passed**; **default e2e 12 files / 70 passed**; build pass (27/28 projects).
- Fresh `work_platform_m95_verify`: `DATABASE_URL=postgresql://work:work@localhost:5432/work_platform_m95_verify PLATFORM_BOOTSTRAP_ADMIN_PASSWORD=admin123 PLATFORM_REPOSITORY_DRIVER=postgres pnpm db:setup`: pass (exit 0) — platform `0000_init_platform`, `0001_m5_role_data_scopes`, `0002_m8_employee_registration_status`, `0003_m8_status_logs`; presence `0000_init_presence`, **`0001_m9_status_dictionary.sql`**, **`0002_widen_status_records_status.sql`**; files `0000_init_files`; forms `0000_init_forms`, `0001_singleton_record_unique`; notification `0000..0002` all Applied; seed `permissionCount=25` (`adminUserId 00000000-…-0003`, `adminRoleId …-0004`, `departmentId …-0002`, `enterpriseId …-0001`).
- `NODE_ENV=test DATABASE_URL=…/work_platform_m95_verify RUN_POSTGRES_INTEGRATION=true RUN_POSTGRES_E2E=true PLATFORM_BOOTSTRAP_ADMIN_PASSWORD=admin123 PLATFORM_REPOSITORY_DRIVER=postgres pnpm verify:full`: **two attempts failed only at the known local false red** — lint/check:repo/typecheck passed, **unit 66 files / 473 passed (gates live)**, **web 40 files / 145 passed**, then the `test:e2e` Vitest worker died with `Unhandled Rejection: Error: Channel closed` / `ERR_IPC_CHANNEL_CLOSED` (attempt 1 after `platform-api.e2e-spec.ts` 32 tests; attempt 2 before e2e collected). No assertion failed. Per `docs/agent-workflow.md` §1.4 this is the documented intermittent local flake (not chased until green); segmented rerun + CI are the fallback.
- Segmented rerun with the same gates after the flake: **`pnpm check:repo`** pass (exit 0); **`pnpm test`** pass (exit 0) — unit **66 files / 473 passed, 0 skipped**, web **40 / 145 passed**; **`pnpm test:e2e`** pass (exit 0) — **12 files / 70 passed**; **`pnpm build`** pass (exit 0); **`pnpm test:db`** pass (exit 0) — **5 files / 41 passed, 0 skipped**; **`pnpm test:e2e:postgres`** pass (exit 0) — **3 files / 16 passed, 0 skipped**.
- `pnpm verify:full` (same explicit gates, third attempt after stopping the local smoke gateway/server/Chrome): pass (exit 0) — unit 66 files / 473 passed, web 40 / 145 passed, default e2e 12 files / 70 passed, `test:db` 5 files / 41 passed, `test:e2e:postgres` 3 files / 16 passed, all 0 skipped; no `ERR_IPC_CHANNEL_CLOSED` in this run. This confirms the two earlier failures were the local flake (after stopping the concurrent local smoke gateway/server/Chrome the full chain went green)..
- `pnpm docker:build`: pass (exit 0) — built the five existing application images: `infra-gateway-api`, `infra-platform-api`, `infra-im-adapter-api`, `infra-realtime-gateway`, `infra-workbench-shell` (no new/removed service; node services from `node:22-bookworm-slim`, workbench-shell from `nginx:1.27-alpine`)..
- `POSTGRES_HOST_PORT=55432 REDIS_HOST_PORT=56379 docker compose -p m9-5-prod -f infra/docker-compose.prod.yml config`: pass (exit 0) — 7 services (postgres, redis, platform-api, gateway-api, im-adapter-api, realtime-gateway, workbench-shell), no dangling reference. Host PostgreSQL port overridden to 55432 and Redis to 56379 to avoid the shared local dev Postgres on 5432; the project was isolated as `m9-5-prod` because the default `infra` project is the shared dev compose owning `work-platform-postgres` (not disturbed)..
- Production compose `up -d` / `ps` / `logs --tail=80 gateway-api platform-api im-adapter-api realtime-gateway workbench-shell` / `down` (project `m9-5-prod`, host ports 55432/56379/3000/3001/3003/3005/8080, `PLATFORM_BOOTSTRAP_ADMIN_PASSWORD=admin123`, fresh volume + `db:setup`): pass — `up -d` exit 0; `ps` shows 7/7 services up, postgres & redis healthy; the four Nest services log `Nest application successfully started` (gateway-api, platform-api, im-adapter-api, realtime-gateway); workbench-shell `http://127.0.0.1:8080/` → 200 (401-byte index), `/assets/index-7JP4Etvh.js` → 200 (263307 bytes), `/assets/index-D8nwcQSI.css` → 200 (36471 bytes); login via the nginx `/api` proxy → 201 and `auth/me` → 200. Fresh volume needed `db:setup` first: before migrations the first `up` let gateway-api exit with `42P01 relation "notification.schedule_config" does not exist`; after `DATABASE_URL=postgresql://work:work@localhost:55432/work_platform PLATFORM_BOOTSTRAP_ADMIN_PASSWORD=admin123 pnpm db:setup` (exit 0, all migrations + seed permissionCount=25) and re-`up -d`, all services were up and the Nest line present. `down` exit 0; no m9-5-prod containers or volumes remain..
- `pnpm evidence`: pass (exit 0; 9 entries after the 2026-10-01 cutoff all have a Validation section with command + result); `node scripts/check-doc-refs.mjs`: pass (exit 0; 93 files, no dangling pointers); `git diff --check`: pass (exit 0); `pnpm check:repo`: pass (exit 0); final `git status --short` shows only the §3 docs files.
- PR #58 CI final confirmation on verification head `d3b51b9`: `gh pr checks 58` — **verify pass (3m10s)** (Node 22 + `postgres:17`; includes `db:setup`, lint, check:repo, typecheck, test, test:db, test:e2e, test:e2e:postgres, build), **docker-build pass (1m16s)**, GitGuardian pass. The docs-only follow-up commit is re-checked by the same required jobs before merge; M9 is Done only after those checks are green.

**Fake-green audit**

- **Env-gated tests truly ran**: with the gates set, unit went from `61 files / 432 passed` to **`66 files / 473 passed`** (the 5 PG integration files executed: platform 17, presence 11, files 5, forms 5, notification 3 = 41); `pnpm test:db` **5 files / 41 passed, 0 skipped**; `pnpm test:e2e:postgres` **3 files / 16 passed, 0 skipped** (platform-api.postgres 7, presence.e2e-spec 8, files-upload.postgres 1). The fast path's 5 files / 41 skipped are exactly those 5 PG-gated files (expected, not mistaken for a pass).
- **e2e explicit enumeration**: root `package.json` `test:e2e` lists **12** files and includes all four M9 in-memory specs — `presence-status-types.e2e-spec.ts` (3 tests), `presence-registration-forms.e2e-spec.ts` (4), `presence-board-realtime.e2e-spec.ts` (4), `presence-board-export.e2e-spec.ts` (7) = **18 M9 default-gate tests**; the default run collected 12 files / 70 tests (also `people-aggregation.e2e-spec.ts` 2 tests and the M7 `notification.e2e-spec.ts` 5). `presence.e2e-spec.ts` is only in `test:e2e:postgres` (3 files / 16 tests) and its 8 tests ran with the PG gate on. No new e2e file was added and none dropped out of the enumeration.
- **Web config collection**: vitest web config collected **40 files / 145 tests, 0 skipped** (the two M9-3a skipped suites are gone). Key files ran: `PresenceBoardPage.spec.tsx` (7), `RegisterStatusPage.spec.tsx` (9), `StatusTypesPage.spec.tsx` (5), `DynamicFormFields.spec.tsx` (2), `PresenceBoardExportModal.spec.tsx` (6), `modules/platform/web/.../EmployeeProfileDrawer.spec.tsx` (14). The presence web `*.spec.ts` files (`presence-api-client`, `forms-mirror`, `runtime`, `statusTagColor`) belong to unit, not web (as documented).
- **M9 slice unit files ran** (verbose runner lines, `.tmp/m9-5/seg-test.log`): `presence-status-type.service.spec.ts` 4, `presence-status.service.spec.ts` 46, `presence-board-export.workbook.spec.ts` 13, `in-memory-presence.repository.spec.ts` 12, `forms.service.spec.ts` 23, `in-memory-forms.repository.spec.ts` 4, `notification-event.subscriber.spec.ts` 6, `presence-forms-link.adapter.spec.ts` 6, `seed-data.spec.ts` 8, `create-http-client.spec.ts` 11; PG integration `postgres-presence.repository.integration.spec.ts` 11 and `postgres-forms.repository.integration.spec.ts` 5 (both executed with the gate).
- **Skip scan**: only the 8 expected `describe.skipIf(<env gate>)` declarations exist (`presence.e2e-spec.ts`, `platform-api.postgres.e2e-spec.ts`, `files-upload.postgres.e2e-spec.ts`, the 5 PG integration files); there is no `describe.skip` / `it.skip` / `test.skip` in presence or the M9 web specs, and the web run reports 0 skipped.
- **`seed-data.spec.ts` guard flip in place**: `expectedPermissionCodes` is still derived at runtime from the module manifests; the two negative assertions for `approval:task:approve` / `report:weekly:view` are still present (:59–64) and the two positive assertions for `forms:presence-definition:view` / `forms:presence-definition:manage` are present (:85–90).
- **No test deletions / lowered thresholds / targeted-only greens**: every count equals the M9-4 baseline (`61/432 + 41 skipped → 66/473`, web `40/145`, e2e `12/70`, db `5/41`, PG e2e `3/16`); only the local known flake is explained above. `pnpm evidence` checks form only (passed); truth here is backed by the raw command logs kept at `.tmp/m9-5/*.log` (git-excluded).

**Browser smoke**

Real browser: **Chrome 158.0.8127.38 headless** (`--headless=new --remote-debugging-port=9222 --user-data-dir=.tmp/m9-5/chrome-profile`), driven by local CDP scripts in `.tmp/m9-5/*.mjs` using Node 24 built-in `WebSocket`/`fetch` (no Playwright or other dependency added to the repo). The workbench was the built `apps/workbench-shell/dist` served on `http://127.0.0.1:5173` by a small local static server with `/api` reverse-proxied to `gateway-api` (port 3000, started from this worktree with `DATABASE_URL=postgresql://work:work@localhost:5432/work_platform_m95_smoke PLATFORM_REPOSITORY_DRIVER=postgres pnpm --filter @work/gateway-api start:prod`; the known local Vite-dev/esbuild issue was avoided as in the M9-4 B-class smoke). Screenshots are `.tmp/m9-5/shots/*.png`, evidence JSON `.tmp/m9-5/evidence-*.json` (all local, **not committed**).

Data: fresh `work_platform_m95_smoke` after `pnpm db:setup` (same migrations applied, seed `permissionCount=25`). Accounts/roles were created through the gateway API (the employee-management write UI is the known M8-7 deferral; forms definition has no UI per M9-3b D-6): enterprise `00000000-0000-0000-0000-000000000001`; departments 研发部 `9b8912c1-f6cc-484d-8d5f-ba98cc9507c5` / 市场部 `66d0d214-6768-46f0-b5c2-91afae70a2c5`; roles dept-manager (`presence:board:view`, presence=department), employee (`presence:status:create` + `forms:record:submit` + `forms:presence-definition:view` + `presence:board:view`, presence=self), HR (`presence:status-type:manage` + `forms:presence-definition:{view,manage}` + `presence:board:view`, presence=company), noperm (`platform:employee:view`, profile=company, no presence permission); accounts **m9mgra** `02569994-7e06-4c2b-9205-85cffa3411e4` (研发主管), **m9mgrb** `a4f5052c-65dd-4802-b38b-643cfbbdfcc5` (市场主管), **m9empa** `d7d2822d-0afb-436e-bca4-d7ffad5535ba` (艾沐/M9003), **m9empb** `b2b4d595-757d-4b58-bdc7-8c570f42df28` (贝塔/M9004), **m9hr** `99399896-ee9d-4e97-87af-d955f66d3822`, **m9noperm** `e60ae401-2d0e-47e4-b84d-a3bb9bfac6e7`; admin changed `admin123` → `Admin12345` via `POST /api/platform/auth/change-password`, the six accounts changed `Presence123` → `Presence1234` via the same API (all `mustChangePassword=false` afterwards; browser login used the real login form). Status type `vip_visit` id `8bf5cbab-fcbf-42c0-97aa-73361a5716f9`; definition `presence.status.vip_visit` revision **1**; first record id `efb6e44a-4b91-4df7-bf32-42548807a35b` / formRecordId `f3dbaa1b-889e-45ce-ad87-7f66db6cb2bb`; second record id `50469795-a207-4eb1-8aa1-99a51a1715de` / formRecordId `5ffa7b81-b2f7-4709-b51d-4983a32d6fc5`.

- **S1 PASS — admin login + menus + board baseline**: real login `admin/Admin12345` → workbench; sidebar shows 在位看板 / 状态登记 / 状态字典. `/presence/board`: title 在位看板, summary **在岗 7 / 离岗 0** with 7 rows; headers `成员 / 部门 / 状态 / 起止时间 / 备注`; all 7 members (admin 总部 + 6 smoke accounts) show **`在岗`** (API `isDefault:true`, `statusLabel:'在岗'`), time `—`, no raw `working`; board API rows contain only opaque `formRecordId` (no forms values); no `客户拜访` in DOM/API.
- **S2 PASS — dictionary management (m9hr browser + permission contrast + audit)**: m9hr nav `工作台 / 在位看板 / 状态字典` (no 状态登记); initially exactly 5 presets 在岗 / 出差 / 外出调研 / 外出 / 休假, `working` = 预置 + 缺省 with 设为缺省 / 停用 disabled. Via the real UI: created `vip_visit` / 贵宾接待 / 60 (modal), edited label to **重要来宾接待**; created `m9_default_probe` / 轮值 / 70 → 设为缺省 → row shows 缺省 while working loses it, probe 设为缺省 / 停用 disabled; API archive of the default → **409** `缺省状态类型不能停用`; restored `working` default via UI; archived probe via UI → 已停用 with only 恢复; archived 休假 via UI → 已停用 / only 恢复, m9empa register select no longer offers it, direct `POST /api/presence/status-records {status:'leave'}` → **400** `状态类型不存在或已停用`; clicked 恢复 → 已启用 and selectable again. Duplicate-key create (API) → **409** `状态类型 key 已存在`. No 删除 button exists in the UI; `DELETE /api/presence/status-types/<id>` (admin token) → **404** no such route (archive-only confirmed). m9empa: no 状态字典 menu, direct `/presence/status-types` → **无权访问**; m9empa and m9mgra `GET /api/presence/status-types/all` and `POST /api/presence/status-types` → **403** `权限不足` (4/4). Final dictionary: 5 presets + vip_visit active, probe archived, default=working. Audit SQL (`platform.audit_logs action LIKE 'presence.status-type.%'`): 10 rows, all actor `m9hr`, actions `create ×2, update ×1, set-default ×2, archive ×3, restore ×2`; every row has `metadata.key`, and before/after `{label, sortOrder, status, isDefault}` (checked create has after only, update before.label=贵宾接待 → after.label=重要来宾接待, archive active→archived, restore archived→active). (First S2 script attempt waited on row text containing “缺省”, which also matches the action button label `设为缺省`; fixed to read the 缺省 **cell** and continued — product state was already correct; not a defect.)
- **S3 PASS — forms definition + registration initial state**: admin `PUT /api/forms/definitions/presence.status.vip_visit {revision:0, fields:[visit_purpose text required sortOrder 1, visit_level single_select sortOrder 2 options normal=普通 / vip=重要]}` → 200, **revision 1**; `GET` round-trip confirms both fields. m9empa browser login → `/presence/register`: 本人信息 block shows **姓名 艾沐 / 工号 M9003 / 部门 研发部**; the session made **no `/employees/me` request** (CDP Network log; block came from the current-user snapshot); 状态下拉 = 出差 / 外出调研 / 外出 / 休假 / 重要来宾接待 (no 在岗); selecting 重要来宾接待 renders 来访事由 (`input type=text required`) and 接待级别 (`select` 请选择 / 普通 / 重要); 提交登记 becomes enabled after the definition loads (during load it is disabled by `definitionLoading` in `RegisterStatusPage.tsx:283`). A following supplemental run paused the POST via CDP and observed the transient **`提交中…`** disabled button.
- **S4 PASS — self-registration v2 + append + cancel**: empty 来访事由 → 提交登记 blocked with **`请填写来访事由`** (no row created). Filled start = now−5 min / end = now+2 h / remark `M9-5 smoke` / 来访事由 `客户拜访` / 接待级别 重要; browser Network POST body was `{"status":"vip_visit","startAt":"2026-12-19T10:59:00.000Z","endAt":"2026-12-19T13:04:00.000Z","remark":"M9-5 smoke","form":{"definitionRevision":1,"values":[{"fieldKey":"visit_purpose","value":"客户拜访"},{"fieldKey":"visit_level","value":"vip"}]}}` — has `form.definitionRevision` + `values`, **no client `formRecordId`**; response carried `id efb6e44a-…` and `formRecordId f3dbaa1b-…`. “我的最近记录” row shows **重要来宾接待** (not `vip_visit`), `2026/12/19 18:59:00` → `2026/12/19 21:04:00`, remark, 取消; admin `GET /api/forms/records/by-id/f3dbaa1b-…` returns visit_purpose `客户拜访`, visit_level `vip`, `displaySnapshot {key:'vip', label:'重要'}`. Second registration (+1 day: `2026-12-20 19:05:00` → `21:05:00`, remark `M9-5 smoke 2`, 复访 / 普通) got a **new** formRecordId `5ffa7b81-…`; re-reading the first forms record still gives 客户拜访 / vip (**append, not overwrite**); `GET /api/presence/status-records/mine` had 2 records with both `formRecordId`s. Cancelled the second via its UI 取消 → row shows 已取消 (cancel DELETE observed); first stayed active. Supplemental paused-request runs observed **`取消中…`** disabled too and created/cancelled two further records (`M9-5 smoke 3`, `M9-5 smoke 4`) purely to capture those transient labels; all ended cancelled (mine then 4 cancelled records).
- **S5 PASS — board data scope + realtime department + move**: m9mgra nav `工作台 / 在位看板` only; board (before move) = 4 研发部 rows: 研发主管, 艾沐, 人事字典管理员, 无在位权限 (no 市场部 / 贝塔); 艾沐 row: 研发部 · 重要来宾接待 · time range · M9-5 smoke. m9empa (self) board = 1 row (自己) showing 重要来宾接待. m9noperm: nav `工作台 / 员工管理` (no 在位看板), direct `/presence/board` → 无权访问, `GET /api/presence/board` **403**, `GET /api/presence/board/export?columns=userName` **403**. Admin `PUT /api/platform/employees/<m9empa>/profile {departmentId: 市场部}` → 200. After **re-login**: m9mgra board 3 rows (艾沐 gone); m9mgrb board 3 rows = 市场主管 / 艾沐 / 贝塔 with 艾沐 = **市场部 · 重要来宾接待**; admin board 7 rows with 艾沐 市场部; m9empa board/self row now 市场部 and register profile block 部门 市场部. `GET /api/presence/status-records/mine` for m9empa still shows old record `departmentName: 研发部` (snapshot preserved). `GET /api/presence/status-records/by-employee/<m9empa>`: **m9mgra → `{record:null}` (no `statusLabel` key)**, m9mgrb & admin → record `efb6e44a-…` + `statusLabel:'重要来宾接待'`. Board API rows expose `formRecordId` only; DOM/API has no `客户拜访`/`复访`/`visit_purpose`.
- **S6 PASS — notification chain (`presence.status.changed` → in-app + board link)**: after S4 m9mgra bell showed **3** unread; popover + `GET /api/notification` showed title 在位状态变更, two `有团队成员登记了重要来宾接待状态，请查看在位看板` and one `有团队成员取消了重要来宾接待状态，请查看在位看板`, all sourceModule=presence with sourceId = first/second record ids (never `vip_visit` / remark / form values). Clicking a popover notification navigated to `/presence/board`, set its readAt and unread 3→2 (bell 2); clicking the first-record create notification again → `/presence/board`, unread 2→1. After S5 moved m9empa to 市场部, S9's cancel of the first record produced **m9mgrb unread 1** with content `有团队成员取消了重要来宾接待状态，请查看在位看板`, sourceModule=presence, sourceId = first record id; m9mgra stayed 2 (no longer that department's manager) and the m9mgrb bell/popover showed the same text. Source review: the `presence.status.changed` payload carries `statusLabel` (no remark / form values) on both created and cancelled, and the M7 subscriber's `buildPresenceContent` consumes `statusLabel` (also covered by `notification-event.subscriber.spec.ts` 6 tests). (The supplemental S4c/S4d records later added more m9mgrb notifications; that is post-evidence test activity, not a contradiction.)
- **S7 PASS — Excel export (columns / forms gate / real download / headers / errors / audit)**: admin board → 导出 Excel → modal **导出在位看板**; default all 7 base checkboxes checked and 包含状态填报字段 unchecked; unchecking all 7 disabled 开始导出 and showed **至少选择一列基础列**; selected 姓名/工号/部门/状态/开始时间 + 包含状态填报字段 → 开始导出 → toast **导出文件已生成**, modal closed, Chrome downloaded **`在位看板-2026-12-19.xlsx`** (3502 bytes). Unzipped with fflate: required OOXML entries present (`[Content_Types].xml`, `_rels/.rels`, `xl/workbook.xml`, `xl/worksheets/sheet1.xml`, its rels, `xl/styles.xml`, `xl/sharedStrings.xml`), **no `<f>` formula nodes / macros**; header = `姓名, 工号, 部门, 状态, 开始时间, 重要来宾接待 · 来访事由, 重要来宾接待 · 接待级别`; 7 data rows in admin board order; 艾沐 row = M9003 / 市场部 / 重要来宾接待 / 2026-12-19T10:59:00Z / 客户拜访 / 重要; on-duty rows have empty 开始时间 (e.g. 系统管理员); 结束时间 / 备注 headers absent. API headers on `GET /api/presence/board/export?...`: 200, `Content-Type application/vnd.openxmlformats-officedocument.spreadsheetml.sheet`, `Content-Disposition` carries both `presence-board-2026-12-19.xlsx` and RFC 5987 UTF-8 filename, `Cache-Control: no-store`, `X-Content-Type-Options: nosniff`. Missing `columns` → 400 JSON envelope (`content-type application/json`, no xlsx header/disposition); unknown query `status=business_trip` → 400 `property status should not exist`, no xlsx headers. **m9mgrb** (only `presence:board:view`, no `forms:record:view`) with `includeFormFields=true` → **200** xlsx with only the 6 requested base columns (no `·` dynamic column, no 来访事由 / 客户拜访), 3 rows all 市场部; **m9empa** self-scope → 200, 1 row 艾沐, no dynamic columns. Error path: CDP Fetch paused `/api/presence/board/export?...` and fulfilled **413** JSON envelope; modal showed `role=alert` **导出数据过大，请缩小后重试（M9-5 模拟 413）**, stayed open with the identical checkbox selection (5 base + forms), no file was written; after `Fetch.disable` retry succeeded (toast + download). Note: headless Chrome `Browser.setDownloadBehavior=allow` overwrote the same-named retry file instead of creating `(1)`, so the retry file was validated from the overwritten `在位看板-2026-12-19.xlsx`; one earlier retry completed success/audit without a saved file because that CDP connection had not set download behavior. Audit SQL: **6** `presence.board.export` rows — admin ×4 (company, base 5, forms 2, rowCount 7), m9mgrb ×1 (department, departmentIds `[66d0…]`, base 6, forms `[]`, rowCount 3), m9empa ×1 (self, base 3, forms `[]`, rowCount 1); metadata = `enterpriseId` + `scope{kind,departmentIds,degradedFromCustom}` + `columns{base,forms[{slotKey,fieldKey,label}]}` + `rowCount`, **no cell values / remarks / names**; the intercepted 413 never reached the server and the 400 requests wrote no success audit; every successful export wrote exactly one row.
- **S8 PASS — platform employee page `PresenceSection`**: admin `/platform/employees` → 艾沐 查看详情 → 在位状态 shows Tag **重要来宾接待**, `研发部 · 艾沐`, `12/19 18:59 至 12/19 21:04 · M9-5 smoke` (record snapshot department 研发部 — expected existing semantics, not realtime). 贝塔 (no active record) → **在岗（缺省）** + **当前无离岗登记**. m9noperm drawer → hidden branch **当前无在位记录** / **无可查看的在位信息。** (no default-on-duty). CDP Fetch intercepted the by-employee request with 500 envelope → section rendered `模拟在位状态读取失败（M9-5）` and **not** 在岗（缺省）. (The drawer issues two by-employee requests; the passing run fulfilled both with 500 — the first attempt left the second paused and stayed loading.)
- **S9 PASS — guards, cancel first record, archive history, audit**: as m9empa — POST `working` → **400** `缺省状态（在岗）无需登记`; unknown key `m9_unknown` → **400** `状态类型不存在或已停用`; overlapping booking → **409** `已存在重叠的在位状态记录`; `endAt == startAt` → **400** `结束时间必须晚于开始时间`; counts unchanged before/after (2 records, 2 form records, 7 status types) → no orphan rows. `GET /api/forms/records/by-id/<firstFormRecordId>` as m9mgrb and m9empb → **404** (record gate `forms:record:view` + slot `dataType` presence scope, not definition:view), admin → 200; `by-employee` for out-of-scope m9mgra → `{record:null}`. Cancelled the first active record via the real UI → both history rows 已取消; `mine` first `cancelledAt 2026-12-19T11:14:07.893Z`; m9empa board → 1 row **在岗** / time `—` (`isDefault:true`); m9mgrb got the labelled cancel notification (above); m9mgra unread unchanged 2. 归档 `vip_visit` via m9hr UI after no active record → row 已停用 with only 恢复; m9empa register select = 出差/外出调研/外出/休假 (no vip), `POST` vip_visit → **400** `状态类型不存在或已停用`; `GET /api/presence/status-records/mine` still returns both historical cancelled vip_visit records (archive-only historical readability); **observation**: while archived, the registration-page history status column falls back to raw `vip_visit` (label map only has active types) — same family as the existing §7.6 `归档 key 的活跃记录展示不对称` follow-up, recorded here and not counted as a failure. Clicked 恢复 → 已启用 and register select offers 重要来宾接待 again. Audit SQL: `resource_id = <first record>` has `presence.status.create` (metadata exactly `targetUserId,status,startAt,endAt,formRecordId`; no form values) and `presence.status.cancel`; second record has create + cancel; the present audit actions set is `presence.status-type.{create,update,set-default,archive,restore}`, `presence.status.create`, `presence.status.cancel`, `presence.board.export`; **no presence audit metadata contains 客户拜访 / 复访 / M9-5 smoke / 艾沐**. `presence.status.changed` created/cancelled payloads carry `statusLabel` (proven by notification labels; no remark/form values in the payload or notification content).

**RFC reconciliation**

*A. RFC §14 本期做 / 预留 / 不做 (10 rows)*

| §14 item | RFC | M9-5 conclusion (evidence) |
| --- | --- | --- |
| 状态字典（status_types + 管理 + 预置种子 + 占用 archive） | 本期做 | [x] **已交付** — M9-1 `85ea16d` + M9-3b; smoke S2/S9 (5 presets, create/edit/set-default/archive/restore, default-archive 409, no DELETE route/button, audit); audit 10 rows. |
| 自助登记 v2 + 每状态 M6 填报字段（`presence.status.<key>`） | 本期做 | [x] **已交付** — M9-2 `9409bb0` + M9-3b; smoke S3/S4/S9 (append, distinct formRecordIds, no overwrite, revision 409 path via e2e); six light field types; `file`/`image`/`employee` heavy fields honestly blocked and explicitly deferred to §7.6 「presence 登记重字段类型支持」. |
| 档案信息自动补全（前端聚合） | 本期做 | [x] **按 M9-3b D-2 approved scope delivered** — registration 本人信息 block (姓名/工号/部门) from `getCurrentUser()` cache with zero extra HTTP (S3 Network log); 职务/手机 + field-level auto-injection explicitly deferred in §7.6 (two registered rows), not omitted. |
| 看板按数据权限 + 实时组织归属（收口 §7.5） | 本期做 | [x] **已交付** — M9-3a `e515966` + M9-3b; smoke S5 scope matrix + move (mgra loses / mgrb gains, realtime department, snapshot in mine, by-employee null/no-label); §7.5 rows Done. |
| Excel 导出（可选列，权限随查看） | 本期做（基础） | [x] **已交付** — M9-4 `a1ff497`; smoke S7; `write-excel-file@4.1.20`; audit; forms gate. |
| 按状态筛选 / 分部门分组 / 更细展示 | 可后做 | [x] **未做（符合 RFC）** — not an M9-5 gap (display-layer later). |
| 导出体验（模板 / 异步 / 样式） | 可后做 | [x] **未做（符合 RFC）** — continued in §7.8 export follow-ups (per-field selection / presets / templates / async / attachments). |
| 审批联动（请假批准 → 登记在位） | 预留 | [x] **未做（预留）** — M11 event/public API wiring point retained, no new event. |
| 状态到期自动回落在岗 / 定时清理 | 预留 | [x] **未做（预留）** — current state derived from interval `endAt`; no auto job. |
| 桌面端在位 UI | 不做(vNext) | [x] **未做（不做）** — vNext. |

*B. RFC §15 backend exit criteria 1–10*

| # | Criterion | Evidence + M9-5 check |
| --- | --- | --- |
| 1 | status_types table + dual impl + migration + presets; CRUD (preset non-delete, key immutable, default unique, occupied archive protection); manage permission in manifest + seed | [x] M9-1 `85ea16d`; tests `presence-status-type.service.spec.ts` (4), `in-memory-presence.repository.spec.ts` (12), PG integration 11, e2e `presence-status-types.e2e-spec.ts` 3, seed-data 8; migrations `0001`/`0002` applied; S2/S9 pass; default archive 409 + no DELETE route + non-manager 403; seed permissionCount=25. |
| 2 | status widened to dictionary key (DROP CHECK) + `form_record_id`; backward compatible; unknown/archived/default rejected; overlap 409 exempts by `is_default` | [x] migration `0001` drops only `status_records_status_check` and keeps time-range check (`0002` widens to 64); service tests + PG integration; smoke S9: default/unknown/archived → 400, overlap → 409, endAt<=startAt → 400 with no orphan; S4 formRecordId linked; acceptance tests cover default transfer. |
| 3 | self-registration v2 end-to-end: type → `presence.status.<key>` form → registration with values → forms **append** (not overwrite) + `form_record_id` link (green e2e, not mock) | [x] M9-2 `9409bb0`; e2e `presence-registration-forms.e2e-spec.ts` 4 (preset+custom, append, by-id read, cross-user 404, missing submit 404, revision 409); smoke S3/S4: two registrations → distinct formRecordIds, first values unchanged, by-id read, client formRecordId absent; S7 export uses values. |
| 4 | board realtime + roster inversion (`listEmployeesByScope` expansion): no-record = on-duty; realtime department + `matchesScope`; correct after move; out-of-scope not leaked (e2e both directions) | [x] M9-3a `e515966`; `presence-board-realtime.e2e-spec.ts` 4; smoke S1/S5 scope matrix (admin/mgra/mgrb/empa/noperm), default rows, post-move mgr changes, mine snapshot, by-employee null; board has no forms values. |
| 5 | forms `presence.status.<key>` slot active + `forms:presence-definition:{view,manage}` seeded + guard test flipped; reads/writes not bypassed | [x] M9-2 slot activation + 2 seed `toContain`; e2e `forms-definition` / `presence-registration-forms`; M9-4 per-record gate `forms:record:view` + slot dataType + realtime department; smoke S7 mgrb with includeFormFields=true → 200 base-only without dynamic columns/values, admin gets dynamics; by-id unrelated 404; S9 §13 erratum gate tested. |
| 6 | `presence.status.changed` accepts open key + `statusLabel`; M7 subscriber consumes it; notification chain still green | [x] `notification-event.subscriber.spec.ts` 6 (custom vip_visit → label, no raw key) + notification e2e; smoke S6 created/cancelled messages use 重要来宾接待 (never vip_visit), sourceModule/sourceId, click → `/presence/board`, unread +1, no remark/form values; S9 cancel notification after department move. |
| 7 | Excel export backend sync generation (reviewed dependency); presence cols follow `presence:board:view`; forms cols per-subject via forms record gate (out-of-scope blank); export audit | [x] M9-4 `a1ff497`; e2e export 7 tests, workbook spec 13, service tests; dependency review `write-excel-file@4.1.20` (39 closure, audit 0, licenses MIT/Apache-2.0/BlueOak/BSD); security LGTM; smoke S7 real download/unzip (no `<f>`, headers/order/dynamic columns/data), mgrb base-only, noperm 403, 400 envelopes, audit SQL shape/no values, response headers. |
| 8 | audit covers dictionary CRUD / registration / export; new permissions in seed (employee role bundle recorded) | [x] dictionary audit 10 rows (m9hr, key + before/after); create/cancel audit for records 1 & 2 (no form values); export audit 6 rows; `permissionCount=25`; seed creates no employee role (M9-2 documented correction): runtime-created roles carried the three-permission bundle and completed registration; missing forms:record:submit covered by e2e. |
| 9 | independent security-reviewer for M9-1/M9-2/M9-3a/M9-4 (four slices) | [x] all four recorded LGTM/no findings, no open Major; M9-3b LGTM recorded; re-checked below; no security-sensitive change in M9-5 (no code diff). |
| 10 | `pnpm verify` green; schema changes → migration + dual impl + Postgres-gated real runs | [x] `pnpm verify` exit 0 (61/432 + 41 skipped, web 40/145, e2e 12/70, build); PG gates live → unit 66/473, `test:db` 5/41, `test:e2e:postgres` 3/16, all 0 skipped; `db:setup` applied fresh migrations; local verify:full flake documented + segmented rerun pass; CI is final Node 22 confirmation. |

*C. RFC §16 slice results*

| Slice | Result | M9-5 verification |
| --- | --- | --- |
| M9-0 | RFC Accepted 2026-07-01, two review rounds + three decisions | §18 decisions re-verified in E. |
| M9-1 | Done, PR #31 `85ea16d` (2026-07-04) | status dictionary backend; security LGTM; S2/S9. |
| M9-2 | Done, PR #32 `9409bb0` (2026-07-09) | slot activation / forms generalization / append; security LGTM; S4/S7. |
| M9-3a | Done, PR #33 `e515966` (2026-07-15) | roster inversion / port / realtime department / statusLabel; security no findings; M9-3b closed the web regression window (web 40/145, 0 skipped). |
| M9-3b | Done, PR #39 `b45d319` (2026-10-05) | three web v2 pages, PresenceSection semantics, skip debt cleared; L2 accepted. |
| M9-4 | Done, PR #54 `a1ff497` (2026-12-19) | export + forms batch gate + audit + budget; security LGTM; dependency re-review; B-class recorded. |
| M9-5 | Done (2026-12-19; branch `chore/m9-5-delivery-verification`) | this entry: gates + fake-green + S1–S9 browser smoke + RFC reconciliation + security/follow-up re-check + docs sync; **M9 exits**. |

*D. RFC §17 documentation impact*

| Doc | RFC §17 need | M9-5 status |
| --- | --- | --- |
| `docs/architecture.md` | status_types v2, forms slot activation / record API generalization, board roster inversion, `PlatformEmployeeLookupPort` expansion | Already covered by M9-1/2/3a/3b/4; re-read, **no drift, unchanged**. |
| `docs/module-contract.md` | presence permissions/routes (status-type manage + export); forms record API shape | Already covered; fixed only the stale §5 line `GET /api/presence/status-records` → `GET /api/presence/status-records/mine` (lead-approved doc sync); checked by-id/export query semantics — coherent. |
| `docs/security-baseline.md` | board roster filtering + listEmployeesByScope port + dictionary authorization; §5.3 wording | §8.2/§16 already by M9-3a, §5.3 export clause by M9-4; corrected the one stale §5.3 sentence to realtime roster filtering (snapshot only for audit/history; M9-4 export same source); nothing else changed. |
| `docs/foundation-progress.md` | M9 slice table, §7.5 done, cancelRecord follow-up | M9-4 row already done by PR #55 (untouched); M9 → **Done**, M9-5 row Done, next step M10, two docs follow-ups closed; §7.5 both Done. |
| `docs/doc-index.md` | slice task packages / verification records | added M9-5 task-package row after the M9-4 row (M9-4 untouched). |
| `docs/verification-log.md` | per-slice acceptance | appended this M9-5 entry; historical entries untouched. |
| `docs/research/README.md` (registered docs follow-up) | — | line 42 sync: preferred family `write-excel-file` (4.1.x), exact `write-excel-file@4.1.20`; old 4.1.1 conclusion not reused; report body unchanged. |
| `docs/runbooks/presence-mvp-smoke.md` (live drift) | — | added top applicability pointer: M9 v2 smoke per `docs/tasks/m9-5-delivery-verification.md` §4.2.3; §7 is the M4 old enum UI; §1–§6/§8 and 28P01 tree still valid; §7 steps unchanged. |

*E. RFC §18 three decisions landed*

| Decision | M9-5 verification |
| --- | --- |
| ① dictionary delete = archive (occupied cannot hard-delete; preset only archive; default cannot be archived) | [x] no `DELETE /api/presence/status-types/:id` route (404), no delete button (UI buttons only 编辑/设为缺省/停用/恢复), archive cannot be applied to default (409), historical cancelled records remain readable after archive (S9); preset only archive/restore; no hard delete exists. |
| ② “在岗” = default state, not forced registration (`is_default`; M10 judges “no active away record”) | [x] no-record board rows `isDefault:true` / `statusLabel:在岗` (S1), default-key registration 400 (S9), `presence.status.changed` normally carries label; **known residual**: `getBoard`/`listActiveRecords` do not exclude historical active default records — already registered §7.6 (M10 new read methods must filter explicitly; M10-0 RFC P-3); not fixed here, does not block; re-stated in this entry. |
| ③ dictionary management restricted to HR / system admin (`presence:status-type:manage`) | [x] permission in contract/manifest/seed; m9hr manages; m9empa/m9mgra no menu, direct route denied, `GET /all` + POST → 403 (e2e + smoke S2); seed has no employee role, HR role granted at runtime — not a gap. |

**Security review + follow-up disposition**

- Re-read the verification-log security conclusions (not just the summary table): **M9-1** both security-reviewer pass **LGTM** (all eight focus points; one non-blocking Low nit, not fixed); **M9-2** second pass **LGTM** no Blocker/High/Medium (one informational Low, no change requested); **M9-3a** independent security-reviewer **no findings**; **M9-4** **LGTM, no P0/P1, 12/12**, P2 items fixed in `4b38ab9` with **LGTM maintained**; **M9-3b** (non-mandatory) security review **LGTM**. **No unresolved Major** in any required slice. M9-5 is verification-only with no code change → no new security review required (the security-baseline edit is a one-sentence live-doc correction, not a policy change).
- Follow-ups (only listed; nothing fixed beyond the explicitly allowed doc corrections): `security-baseline.md` §5.3 stale sentence → **closed by M9-5**; `research/README.md:42` M9-4 index summary → **closed by M9-5**; M9-4 status backfill already closed by PR #55 `6c0d913` (not touched); `module-contract.md` §5 old route line → **fixed by M9-5** (lead approved); runbook §7 applicability pointer added (steps unchanged). Still Pending untouched: `presence.status_records.remark` length limit (§7.8), export later items (§7.8), sync export concurrency throttle (§7.8), export precheck/listActiveRecords TOCTOU (§7.8), `@work/ui` Modal a11y (§7.8), archive-key active-record display asymmetry (§7.6), `getBoard`/`listActiveRecords` default exclusion (§7.6), `cancelRecord` enterpriseId recheck (§7.1), presence heavy field support / forms definition UI / field-level profile injection / profile block title-mobile (§7.6), M8 carry-overs. Existing follow-ups were **not** opportunistically fixed. M9-5 found no new blocking defect; the only new observation is the archive-key label fallback in the registration history (recorded above, belongs to the existing §7.6 row; not fixed).

**Follow-up**

- M9 is **Done**: M9-1..M9-5 all Done; M9-exit criteria verified (with the local `ERR_IPC_CHANNEL_CLOSED` flake honestly recorded and the segmented rerun green; PR CI `verify` + `docker-build` remains the final Node 22 confirmation). Next: **M10 daily report** — M10-0 RFC Accepted 2026-12-19, start M10-1 per RFC §13 / `docs/rfc/m10-daily-report.md`.
- Not done by design (§0 out-of-scope): M10 implementation/task package; status filter / department grouping; export templates/async/styles; approval linkage; expiry auto-return job; desktop presence UI; heavy-field editors; forms definition management UI; field-level profile injection; profile block title/mobile; all existing follow-ups. No code / test / migration / seed / dependency change.

## 2026-12-19

### M9-4 Presence Board Excel Export

**Change set**

- Implemented M9-4 on `feat/m9-4-presence-excel-export` (PR #54, rebased onto `51cb99e`; implementation tip before this docs commit `835004a`), per the reviewed task package `docs/tasks/m9-4-presence-excel-export.md` (PR #51 → `260ad1f`).
- Added `GET /api/presence/board/export` in `PresenceBoardController`: `@RequirePermissions(presence:board:view)` only (no new permission), whole-query DTO validation (whitelisted comma-separated `columns`, optional `includeFormFields=true|false`, unknown query fields 400), fixed column order, server-generated UTC-dated filename, and `StreamableFile` with xlsx `Content-Type` / `Content-Disposition` (ASCII fallback + RFC 5987 `filename*`) / `Content-Length` / `Cache-Control: no-store` / `X-Content-Type-Options: nosniff`.
- Extracted the shared `loadBoardData` read path from `getBoard` (roster → scope → active records); export prechecks `roster.length` before `listActiveRecords` (10,000-row cap) and calls the new `sumActiveRecordTextBytes` aggregate before loading active records for the 64 MiB base budget, re-checks with `measureBasePayloadBytes` after items exist, and passes the remaining budget to forms. `getBoard` behavior is unchanged and never calls the aggregate.
- Added `presence-board-export.workbook.ts`: base-column mapping, `(slotKey, fieldKey)` dynamic forms columns (`statusLabel · fieldLabel`), per-type value formatting, formula-injection escaping and XML-control stripping, `type: String`/finite `Number` cells only, 100-dynamic-column / 500,000-cell guards before rendering, `measureBasePayloadBytes`, and the `write-excel-file/node` adapter (header bold, fixed widths, wrap on remark/dynamic columns; header-only xlsx for 0 rows).
- Added the forms batch read used only through the host adapter: `FormsService.getViewableRecordsByIds` authorizes on metadata first (`forms:record:view` + per-`dataType` `resolveScope` + realtime department `matchesScope`), then reads values serially in ≤16-ID chunks, admits each record only while `usedBytes + recordBytes <= maxPayloadBytes`, and stops without throwing on overflow. Valid record ids are lowercased before dedupe/lookup so uppercase UUID callers hit the canonical lowercase records (memory + PG tests). Added repository methods `findRecordsByIds` (metadata only) and `findRecordsWithValuesByIds` (chunked, sorted values) to both in-memory and Postgres repositories; `FormsPort` declares the service method. No new forms HTTP route.
- Extended `PresenceFormsLinkPort` with `getStatusFormRecords` (local narrow DTOs, read options, `usedBytes`, `budgetExceeded`); `GatewayPresenceFormsLink` builds the actor from the real `currentUser`, keeps only `presence.status.*` employee records, passes budget results through unchanged. It returns an empty result **only** when `currentUser` lacks `forms:record:view` (prechecked before calling forms); every other error, including a non-permission `NotFoundException`, propagates (the forms service keeps its own permission gate).
- Added `@work/http-client.download()`: GET with existing base URL/query/auth/tenant/trace headers (no JSON content type, caller may override `Accept`), non-2xx JSON envelope via `ApiError` (`COMMON_HTTP_ERROR` fallback, never a blob), 401 `onUnauthorized`, Blob + normalized content type, safe filename parsing (`filename*` UTF-8 preferred, quoted fallback, path/control-character sanitization). Existing request/SSE behavior untouched.
- Added the presence web export entry: API-client `exportBoard` with xlsx MIME check, `PresenceBoardExportModal` (7 base columns default-selected, forms group default off, disabled/empty states, exporting lock, inline `role=alert`), page header `导出 Excel` button, Blob download via temporary anchor + URL revoke, `导出文件已生成` toast; CSS uses design tokens only.
- Dependency change: exact-pinned `write-excel-file@4.1.20` in `modules/presence/api` and dev-only `fflate@0.8.4` in `modules/presence/api` + `apps/gateway-api` (lockfile adds only the reviewed closure). Root `test:e2e` enumeration 11 → 12 with `apps/gateway-api/src/presence-board-export.e2e-spec.ts`. No DDL, migration, seed, permission, manifest or data-scope change; changed files match §3 of the task package (docs per §7).

**Dependency review (2026-12-19)**

- Sources: npm registry `https://registry.npmjs.org/write-excel-file/4.1.20`, `https://registry.npmjs.org/archiver-node/9.0.1`, `https://registry.npmjs.org/fflate/0.8.4`; publisher CHANGELOG `https://unpkg.com/write-excel-file@4.1.20/CHANGELOG.md`; current evidence is the 2026-12-19 addendum in `docs/research/xlsx-dependency-evaluation.md` (the 4.1.1-era review is not used).
- Exact lock: **`write-excel-file@4.1.20`** (MIT, `engines.node >=18`; runtime deps `fflate ^0.8.4` + `archiver-node ^9.0.1`; no optional/peer deps; no lifecycle scripts) → **`archiver-node@9.0.1`** (MIT, `engines.node >=20`; fixes `readdir-glob`) → **`readdir-glob@4.0.0`** (Apache-2.0, `>=20`); **`fflate@0.8.4`** (MIT). The pre-existing 2026-12-19 task-package decision (PR #51) confirmed the `write-excel-file` library family; this implementation-side review on 2026-12-19 verified and pinned the exact 4.1.20 candidate after registry/CHANGELOG/closure/license/audit/Node 22 checks (confirmers: task-package review 2026-12-19 + implementation review 2026-12-19).
- Full resolved closure: **39 packages**, **31 new lockfile entries** (remaining 8 already present in the base lock at the same versions); after reverting the unrelated `libc` normalization (below) the lockfile diff vs main is **310 additions / 0 removals** = the 31 new package entries only, with no version/integrity changes to existing packages; no `xlsx` / `exceljs` / `xlsx-populate`; `pnpm.overrides` untouched. No install/preinstall/postinstall scripts and no native modules in the closure. Licenses: **MIT 25, Apache-2.0 11, BlueOak-1.0.0 2, BSD-3-Clause 1** (all permissive).
- Prepare-script metadata nuance: `minimatch@11.0.19` and `@isaacs/nonrecursive-glob-match@1.1.9` expose `scripts.prepare` (`npm run build`) and are **BlueOak-1.0.0**; `brace-expansion@5.1.6` exposes `scripts.prepare` (`tshy`) and is **MIT**. pnpm did not execute any of them: `node_modules/.modules.yaml` has `ignoredBuilds: []` and `pendingBuilds: []`; the only allowed build scripts are the pre-existing `@nestjs/core`, `esbuild` and `nx` in root `pnpm.onlyBuiltDependencies`.
- Lockfile noise: pnpm had also normalized `libc: [glibc]` / `libc: [musl]` onto 21 existing non-closure entries (`@nx/nx-linux-*`, `@rollup/rollup-linux-*`, `@rspack/binding-linux-*`). Those 21 added-line hunks were reverted; `pnpm install --frozen-lockfile` and `pnpm install --frozen-lockfile --offline` both still pass (exit 0) and the lockfile contains no such diff against main.
- `pnpm audit --prod --registry https://registry.npmjs.org/` on the isolated candidate closure: **pass — “No known vulnerabilities found”**. Whole-worktree `pnpm audit --prod` reports **42 pre-existing advisories** (4 low / 15 moderate / 20 high / 3 critical across 18 modules such as `@babel/core`, `body-parser`, `multer`, `vite`, `react-router`, `ws`); auditing the `260ad1f` baseline lockfile with the same registry gives the identical 42 / same modules, and none is in the new closure. The configured npmmirror registry exposes no audit endpoint, so the npmjs registry was queried explicitly.
- `pnpm licenses list --prod`: pass (exit 0) — the new closure appears with the licenses above.
- `pnpm -r why write-excel-file|fflate|archiver-node|readdir-glob`: pass — `@work/presence-api → write-excel-file 4.1.20 → {fflate 0.8.4, archiver-node 9.0.1 → readdir-glob 4.0.0}`; `@work/gateway-api` reaches `write-excel-file` through `@work/presence-api` and declares dev `fflate 0.8.4`.

**Validation**

- `pnpm verify`: pass (exit 0) — unit 61 files / 432 passed (41 skipped = the 5 PostgreSQL-gated files for the normal gate), web 40 files / 145 passed, default e2e **12 files / 70 passed** (the new `presence-board-export.e2e-spec.ts` = 7 tests; enumeration 11 → 12), plus lint, typecheck, build and `check:repo` (`fidelity`, `evidence`, `goal`, `skills`, `doc-refs`, `branch`).
- `DATABASE_URL=postgresql://work:work@localhost:5432/work_platform RUN_POSTGRES_INTEGRATION=true RUN_POSTGRES_E2E=true PLATFORM_BOOTSTRAP_ADMIN_PASSWORD=admin123 pnpm verify:full`: pass (exit 0) — unit 66 files / 473 passed (no skips), web 40/145, default e2e 12/70, PostgreSQL integration **5 files / 41 passed** (presence 11 incl. the new `sumActiveRecordTextBytes` aggregate; forms 5 incl. the new batch test; no skips), PostgreSQL e2e **3 files / 16 passed** (`presence.e2e-spec.ts` 8 tests incl. the new Postgres export case; no skips).
- `pnpm install --frozen-lockfile`: pass (exit 0); `pnpm install --frozen-lockfile --offline`: pass (exit 0) after the store was populated.
- `pnpm docker:build`: pass (exit 0) — gateway-api, platform-api, im-adapter-api, realtime-gateway and workbench-shell built from `infra/docker/Dockerfile.node-service` on `node:22-bookworm-slim` (v22.23.1) with `pnpm install --frozen-lockfile`.
- Node 22.24.0 (portable win-x64) targeted vitest (workbook + http-client specs): pass — 2 files / 24 tests.
- `pnpm evidence`: pass (exit 0); `git diff --check`: pass.

**Limit, budget and security-regression evidence**

- `PRESENCE_EXPORT_PAYLOAD_LIMIT_EXCEEDED` near-limit cases: service tests cover the base precheck via `sumActiveRecordTextBytes` before `listActiveRecords` (no `listActiveRecords` / forms / workbook / audit called), the post-load `measureBasePayloadBytes` rejection (> 64 MiB with `includeFormFields:false`), forms `budgetExceeded:true`, forms overflow (`base + used > limit`), the exact `base + used === limit` boundary (allowed to render), and remaining budget ≤ 0 with candidates → forms-stage 413 without calling the forms port. All assert rejection before rendering and no success audit. 10,001 roster rows → 413 `PRESENCE_EXPORT_ROW_LIMIT_EXCEEDED` before `listActiveRecords`; 101 dynamic columns → 413 `PRESENCE_EXPORT_COLUMN_LIMIT_EXCEEDED`; 10,000 × 51 → 413 `PRESENCE_EXPORT_CELL_LIMIT_EXCEEDED` while 10,000 × 50 = 500,000 passes; 100 dynamic columns pass.
- Chunked stop: `getViewableRecordsByIds` tests prove metadata-only Phase A (`findRecordsByIds` once; no values read), values chunks ≤ 16 (16 + 4) read serially (`maxInFlight = 1`, no prefetch), unauthorized IDs never passed to the values method, stop after a full chunk and mid-chunk, exact-budget and `S` / `S−1` boundaries using `Buffer.byteLength(JSON.stringify(record.values))`, and no audit/event writes. Repository tests cover metadata-without-values, value sorting, enterprise isolation and empty IDs; PostgreSQL integration runs the 16-ID chunk methods against the real database.
- Real-xlsx assertions cover the formula matrix (`'=1+1`, `'+SUM(1,2)`, `'-2+3`, `@cmd`, leading whitespace/tab/CR), `constructor` / `toString` / prototype-key round-trips, illegal XML control characters, required OOXML entries, well-formed XML and absence of `<f>`; e2e unpacks `SECRET_D1` / `SECRET_D2`, scope isolation (department / company / self), board-only (no forms permission) base-only 200, 401/403/400 JSON envelopes with no xlsx headers, and the default/false `includeFormFields` paths.
- Audit tests assert exactly one `presence.board.export` record per successful export with actor / enterprise / scope / base+forms columns / rowCount, no cell values (the audit payload JSON contains no secret value or name), and that an audit failure rejects instead of returning a file.

**Post-review focused revision (2026-12-19)**

- UUID normalization: `getViewableRecordsByIds` now validates then lowercases record ids before dedupe/lookup/chunking, so uppercase callers hit canonical lowercase records; added an in-memory service test (uppercase id + lowercase duplicate → one record, metadata and values called with lowercase) and a PostgreSQL integration assertion that both batch methods accept uppercase UUID input and return the lowercase record.
- Adapter 404 tightened: `GatewayPresenceFormsLink.getStatusFormRecords` returns the empty result only after a `currentUser.permissions` precheck for `forms:record:view` (without calling forms); all other failures, including a non-permission `NotFoundException`, propagate. Adapter tests cover both branches; the board-only e2e user still gets 200 with base columns only.
- Added a zero-row export service test: `exportBoard` with an empty roster still builds a valid header-only xlsx and writes exactly one `presence.board.export` audit with `rowCount: 0`, `forms: []`, and does not call `listActiveRecords`, `sumActiveRecordTextBytes` or the forms port.
- The 10,000-row workbook test now unpacks the real xlsx and asserts 10,001 `<row>` elements, the header row, and the last row's key cells (`员工9999`, `E09999`, 研发部, 出差, timestamps, remark).
- Added an HTTP-layer failure e2e: stubbing the adapter to throw `PayloadTooLargeException` (413) and a generic `Error` (500) returns JSON envelopes (`HTTP_413` / `COMMON_INTERNAL_ERROR`) with `application/json` content type, no `Content-Disposition`, no xlsx content type, no Buffer body and no `auditService.record` call.
- Lockfile `libc` noise reverted (21 existing non-closure `libc` additions); frozen + offline installs pass and the diff vs main contains only the 31 new package entries.
- Re-ran after the revision: `pnpm verify`: pass (exit 0) — unit 61 files / 432 passed (41 skipped), web 40/145, default e2e 12/70; `pnpm verify:full`: pass (exit 0) — unit 66/473, web 40/145, e2e 12/70, PostgreSQL integration 5/41, PostgreSQL e2e 3/16. Targeted PG forms spec passed (5 tests).

**Node 22 benchmark (2026-12-19)**

Local Node v22.24.0 (win-x64), temporary harness removed after the run; 3 runs per scenario, median of build-table + render; RSS delta measured with `--expose-gc`; values are 100-Chinese-character textarea snapshots with UUID-shaped `FormRecordValueDto` JSON; datasets include Chinese text, `constructor`/`toString`, illegal XML controls and long remarks. Payload = baseUsedBytes + formsUsedBytes, all ≤ 64 MiB.

| Scenario | baseUsedBytes | formsUsedBytes | payload bytes (MiB) | median ms | max RSS delta | xlsx bytes |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| 1,000 rows × 7 base + 100 dynamic | 251,835 | 56,399,000 | 56,650,835 (54.03) | 1,704.9 | 67.6 MiB | 324,224 |
| 5,000 rows × 7 base + 20 dynamic | 1,268,035 | 56,286,000 | 57,554,035 (54.89) | 1,700.4 | 27.6 MiB | 528,355 |
| 10,000 rows × 7 base + 8 dynamic + 100-Chinese-char remark | 5,359,395 | 44,910,800 | 50,270,195 (47.94) | 1,290.0 | 17.2 MiB | 642,471 |
| 10,000 rows × 7 base + 8 dynamic, near-budget long text | 20,100,912 | 44,910,800 | 65,011,712 (62.00) | 2,071.3 | 94.3 MiB | 854,055 |

No OOM and no trigger-line breach (10 s single run / 256 MiB RSS delta); the near-budget case stays under the 64 MiB cap. Benchmark evidence is local Windows Node 22; the Docker build above exercised Node 22 install/build but did not rerun the timing harness inside Linux.

**Fidelity gate**

- A-class: `pnpm verify` → `pnpm check:repo` → `pnpm fidelity` pass (exit 0); new TSX contains no raw `<button>`/`<input>`/`<select>`, no emoji icons, CSS uses design tokens only; the exact §2.8 copy is asserted verbatim in `*.spec.tsx`.
- B-class manual review (local headless Chrome CDP, 1440×1000 desktop + 390×844 narrow; local-only screenshots `.tmp/shots/01-board.png` … `08-modal-413-error.png`, not committed): reviewed the board header `导出 Excel` entry, modal default (7 base columns selected, forms unchecked), all-base-deselected disabled + warning, forms checked, exporting lock (`导出中…`), `导出文件已生成` toast, and the 413 payload-budget inline `role=alert` state against the design tokens and existing board/organization component patterns (L2, no dedicated design). Desktop layout keeps the warning/error copy inside the modal; the 390px viewport keeps the modal at 370px with `documentElement.scrollWidth === innerWidth === 390` and no horizontal overflow. No blocking visual issue found. The row/column/cell 413 codes share the same JSON-error UI path (covered by service tests); the screenshots capture the payload-budget error as the representative 413 state.

**Security review**

- Independent security-reviewer (`m9-4-security-reviewer`, read-only) reviewed the implementation against task-package §2.10's 12 items: **LGTM, no P0/P1**, all 12 passed (authorization/scope, forms gate not downgraded, record pairing, missing-permission/error handling, audit, no over-disclosure, formula-injection/headers, 64 MiB budget/chunked reads, module boundary/no DDL, dependency closure, regression). P2 items were addressed in `4b38ab9` (UUID normalization, adapter permission precheck instead of blanket NotFound catch, zero-row audit/10k/HTTP-failure tests, lockfile `libc` noise revert, dependency-review nuance); a follow-up recheck on that diff confirmed **LGTM maintained**. Independent code review also found no P0/P1 and confirmed the P2 fixes; the remaining Modal accessibility, concurrency throttle and TOCTOU items are registered in `docs/foundation-progress.md` §7.8.

**Follow-ups**

- Recorded in `docs/foundation-progress.md` §7.8: security-baseline §5.3 stale snapshot sentence (not touched), `presence.status_records.remark` registration-side length limit, export later-phase items (per-field selection / presets / templates / async / attachments), and `docs/research/README.md:42` stale 4.1.1 index summary.
- Merge closeout (2026-12-19): PR #54 was merged as `a1ff497`; M9-4 is **Done** and M9-5 delivery verification is the next slice.

## 2026-12-19

### M9-4 Task Package and M10-0 RFC Reviews and Decisions

**Change set**

- Landed the reviewed M9-4 task package via PR #51 (`260ad1f`): `docs/tasks/m9-4-presence-excel-export.md`; a dated addendum to `docs/research/xlsx-dependency-evaluation.md`; and an explicit 2026-12-19 erratum in `docs/rfc/m9-presence-v2.md` §13 fixing the record gate to `forms:record:view` + slot `dataType` scope (`forms:presence-definition:view` is definition-template only, per §9-C and `FormsService.getRecordById`).
- Recorded the 2026-12-19 decision: `write-excel-file` 4.1.x is the preferred xlsx library family (>=4.1.18, latest 4.1.20 at decision time) but must pass a refreshed dependency review and exact-version pin before install; fallback is `exceljs@4.4.0`. The outdated 4.1.1 evidence is not used as current approval.
- Landed the M10-0 RFC via PR #52 (`96c9406`): `docs/rfc/m10-daily-report.md`; two independent review rounds (plus Codex automated review passes) completed; product owner accepted P-1..P-15 per recommendation; final status **Accepted** (2026-12-19). M10 implementation remains gated on M9-5 closing M9.
- Registered both documents in `docs/doc-index.md` and updated `docs/foundation-progress.md` (M9-4 in progress; M10-0 RFC accepted; M9 `getBoard` default-record follow-up).

**Validation**

- `gh pr checks 51` (before merge): pass — verify, docker-build and GitGuardian Security Checks all green.
- `gh pr checks 52` (before merge): pass — verify, docker-build and GitGuardian Security Checks all green.
- `node scripts/check-doc-refs.mjs`: pass — 92 files, no dangling pointers.
- `pnpm check:repo`: pass — fidelity, evidence form, goal, skills, doc-refs and branch gate.
- Independent review: first-round reviewer on M10 (`m10-0-reviewer`) and second-round reviewer (`m10-0-reviewer-2`, conclusion "建议 Accepted") plus M9-4 reviewer (`m9-4-reviewer`) — all findings addressed before merge.

## 2026-12-19

### Agent Gate Fail-Loud Fix and M9 Status Board Stale Wording

**Change set**

- Added `scripts/lib/git-command.mjs` (`runGit`): captures git stdout/stderr through temp files instead
  of child-process pipes, because this Windows sandbox rejects pipe creation (`spawnSync` returns
  `EPERM`, `status=null`). It returns `{ ok: false, error }` on spawn failure, timeout or non-zero exit,
  so callers cannot mistake "git did not run" for a clean result.
- `scripts/check-branch.mjs` now uses `runGit` for branch/status/ahead checks; `assess()` accepts a
  `gitError` and reports it as `[B1]` with exit 1. The previous `null` → detached-HEAD skip is removed.
- `scripts/check-doc-refs.mjs` now exits 1 when git history cannot be read, instead of treating it as
  "0 removed paths" and passing.
- Added `scripts/lib/git-command.spec.mjs` (3 tests) and a `gitError` regression case in
  `scripts/lib/branch-rules.spec.mjs`.
- Fixed two stale M9-3b statements in `docs/foundation-progress.md` (§6 next-step block and the
  narrative below it): PR #39 / `b45d319` merged 2026-10-05 (previously said 待评审 / 待开 PR 并合并);
  also marked the M9-3a → M9-3b regression window closed.
- Documented the fail-loud rule in `docs/agent-workflow.md` §2.

**Validation**

- `node scripts/check-branch.mjs`: pass — after the fix it reports `当前分支 fix/agents-git-gates-fail-loud`; before the fix it printed `detached HEAD（CI），跳过` while on `main`.
- `node scripts/check-doc-refs.mjs --verbose`: pass — 90 files scanned, 27 removed paths in git history; before the fix it reported `git 历史中已移除路径 0 个`.
- `pnpm vitest run --config vitest.config.mts scripts/lib/git-command.spec.mjs scripts/lib/branch-rules.spec.mjs scripts/lib/doc-ref-rules.spec.mjs`: pass — 3 files / 19 tests.
- Negative test with git removed from PATH: `node scripts/check-branch.mjs` exit 1 and `node scripts/check-doc-refs.mjs` exit 1, both naming the missing git; before the fix both passed silently.
- `pnpm vitest run --config vitest.config.mts scripts`: pass — 9 files / 108 tests.
- `pnpm check:repo`: pass — fidelity 215 files, evidence form, goal, skills, doc-refs and branch gate.
- `pnpm verify`: pass (exit 0) — lint, check:repo, typecheck, test (unit 378 passed / 39 PG-gated skipped; web 136 passed), test:e2e (63 passed), build.

## 2026-10-07

### P2 Documentation Governance

**Change set**

- Disposed of every top-level `docs/` file that sat outside `docs/doc-index.md` governance (seven files),
  deciding each from its content rather than its title:
  - **Archived four** into a new `docs/archive/` (with an archive-convention README and a per-file header
    stating when, why and who took over): `iteration-roadmap.md` (self-marked obsolete since 2026-05),
    `ai-handoff.md` (superseded by mechanism in P1.1), `open-questions.md` (zero references; most questions
    since resolved), `github-cicd.md` (bootstrap-era; its CI command list had gone stale).
  - **Brought three under governance**: `community-roadmap.md` and `good-first-issues.md` now carry a status
    banner stating the project is unreleased and that they are non-authoritative and may lag;
    `desktop-client.md` is registered as a topic doc.
- Migrated what was still live rather than burying it: unresolved early questions moved into
  `foundation-progress.md` §7.7 (password policy/等保, 2FA, desktop offline & update source, Linux distro
  priority, OpenIM operations and retention), and the CI steps plus branch-protection requirements moved into
  `development-workflow.md` §8.
- Added `scripts/check-doc-refs.mjs` (`pnpm doc-refs`, wired into `check:repo`): a **dangling-pointer** gate
  built from one `git log --all --diff-filter=DR` index. It reports a reference only when the path was once
  committed and is gone now; forward-looking references and other projects' doc trees are listed
  informationally instead of failing the build.
- Updated `README.md`'s docs tree and `doc-index.md` (priority list, responsibilities table, archive
  convention).
- Added `scripts/check-branch.mjs` (`pnpm check:branch`, wired into `check:repo`): fails when local `main`
  has uncommitted changes or unpushed commits. It exists because I committed straight onto `main` **twice in
  one session**, each time needing a manual branch-reference-and-reset recovery. The git `pre-commit` route
  was tried first and **abandoned** — git on this machine cannot spawn an extension-less hook script
  (`error: cannot spawn scripts/hooks/pre-commit`), and an unverifiable guard is worse than none.

**Validation**

- `pnpm check:repo`: pass — UI fidelity 215 files, evidence form, goal validation, skills validation and the
  new doc-refs gate over 90 files.
- `pnpm vitest run --config vitest.config.mts scripts`: pass — 98 tests across seven suites.
- **Negative verification of the new gate**: committing the four moves *before* updating references made
  `pnpm doc-refs` fail with exactly six dangling pointers, all to `docs/ai-handoff.md` and none spurious;
  after the reference updates it passes. Narrowing the rule was necessary — the naive "report every missing
  path" version produced 32 hits, almost all legitimate forward references such as the planned
  `docs/testing-strategy.md`.
- All four moves used `git mv`, so history is preserved; `docs/archive/**` and `docs/verification-log.md` are
  excluded from the gate as point-in-time snapshots.
- **Negative verification of the branch guard**: on `main` with a tracked file modified it reports `[B1]` and
  exits 1; on a feature branch it passes; detached HEAD (CI) is skipped. The first attempt at this test was
  invalid — `git show <ref>:<path> | Set-Content -NoNewline` collapsed the script to a single line, so it ran
  as an empty program and silently exited 0; the test was redone with line endings preserved.

**Carried forward**

- Hook mounting remains unverified (`docs/agent-workflow.md` §3).
- The dependency-governance slice (nx 20→22 PR #42, vitest 3→4, 70+ open alerts) is still unscheduled.

## 2026-10-07

### P1.3 Doc-Drift Audit (the one real workflow use case)

**Change set**

- Ran this repo's first real multi-agent workflow: a two-stage document-drift audit over eight documents
  (`foundation-progress`, `security-baseline`, `module-contract`, `architecture`, `platform-core`,
  `deployment`, `development-workflow`, `doc-index`). Stage one audited each document for claims the
  repository contradicts and emitted only evidence-backed candidates; stage two had a **separate** agent try
  to refute each candidate individually.
- Outcome: 26 candidates → **21 rejected** by independent verification, 5 left unverified, **4 confirmed**.
  The 80% rejection rate is the measured argument for spending half the budget on verification rather than
  trusting a single audit pass.
- Fixed all four confirmed drifts:
  - `docs/security-baseline.md` risk table: the 审计日志未闭环 / 菜单权限未闭环 rows still read 未完成 although
    M2 closed both; they now state the real position (including that there is still **no audit query endpoint
    or UI**).
  - `docs/security-baseline.md` §11 demanded `SESSION_SECRET` or `TOKEN_SECRET` — keys that exist nowhere in
    the repository and are not needed, because platform tokens are random opaque values stored only as hashes.
    The required-config list now matches reality and carries an explicit rule: do not write 必须配置 before a
    key actually exists.
  - `docs/doc-index.md` and `docs/foundation-progress.md` described M9-3b as 待 PR/合并 although PR #39 merged
    on 2026-10-05. The stale wording was written **by that very merge commit**.
- Recorded the recipe, the measured rejection rate, and the deliberate decision **not** to turn this drift
  class into a gate (it is semantic; no linter can decide whether a "Done" is true) in
  `docs/agent-workflow.md` §6, plus §1.5 "merging updates the status board" (the verification log is
  point-in-time and is not rewritten).

**Validation**

- `pnpm check:repo`: pass — UI fidelity 215 files clean, evidence form, goal validation, skills validation.
- `node scripts/check-evidence.mjs`: pass, and this entry is itself one of the checked entries.
- Re-checked after the edits: no remaining 待 PR/合并 or 待合并 wording in `docs/doc-index.md` or
  `docs/foundation-progress.md`.
- Workflow evidence: 16 agents ran (8 audits + 8 independent verifications) over the eight documents.
- The status rewrite was made only after re-confirming PR #39 through the GitHub API (state=closed,
  merged=true, merge_commit_sha=b45d319…) rather than from the audit's word alone.

**Carried forward**

- The five unverified candidates were dropped rather than trusted; a re-run would settle them.
- Hook mounting remains unverified (`docs/agent-workflow.md` §3).
- P2 (documentation governance) remains open.

## 2026-10-07

### P1.2 Skill Library and Skill Format Gate

**Change set**

- Added three project skills under `.agents/skills/`: `task-package` (how a task package is written and
  executed), `ui-fidelity-gate` (the A-class machine checks plus the B-class manual comparison), and
  `db-migration-discipline` (forward-only migrations, one entrypoint per schema, idempotent seeds, and the
  env-gated test trap).
- Added `scripts/lib/skill-rules.mjs` and `scripts/check-skills.mjs` (`pnpm skills:validate`): a skill must be
  `<root>/<name>/SKILL.md`, declare `name` and `description` in frontmatter, have its `name` match the
  directory, and must not be nested — because a skill failing these rules loads **silently not at all**.
- Consolidated the repository-level checks into `pnpm check:repo` (fidelity, evidence, goal:validate,
  skills:validate) so CI runs one step rather than one step per check.

**Validation**

- `node scripts/check-skills.mjs --verbose`: pass — 4 skills found under `.agents/skills`.
- `pnpm vitest run --config vitest.config.mts scripts/lib/skill-rules.spec.mjs`: pass (9 tests).
- `pnpm check:repo`: pass — fidelity 215 files, evidence, goal:validate, skills:validate.
- `pnpm build`: pass. Constituent gates therefore verified segment by segment, because the monolithic
  `pnpm verify` tripped the **known** vitest flake: its `test:e2e` stage exited with worker
  `ERR_IPC_CHANNEL_CLOSED` when run right after `pnpm test` (this flake has five earlier records in this
  log, e.g. the M9-1 and M6-3 entries). `pnpm test` passed on its own (55 files / 355 tests plus 39 web
  files / 136 tests), `pnpm test:e2e` passed alone 4 runs out of 4 (11 files / 63 tests), and `pnpm build`
  passed alone. Per that precedent, CI's Node 22 monolithic run is the final confirmation; re-running until
  green is explicitly not the remedy (see `docs/agent-workflow.md` §1.4).
- **Skill loading verified in practice**: inside the running session, writing the three `SKILL.md` files made
  the available-skill catalog update immediately and list them, confirming the `.agents/skills` scan works.
  That settles half of the standing "is the mount actually invoked" question; the hook mount is still open.

**Carried forward**

- Hook mounting remains unverified (`docs/agent-workflow.md` §3).
- P1.3 (one real workflow use case) and P2 (documentation governance) remain open.

## 2026-10-07

### P1.1 Goal Discipline and ai-handoff Retirement

**Change set**

- Made the long-task (goal) discipline executable rather than documentary: `scripts/lib/goal-rules.mjs`
  (pure rules) plus `scripts/goal.mjs`
  (`create | list | show | round | block | pause | resume | complete | validate`), with per-goal state in
  `docs/goal/<id>.md` behind a `<!-- goal-state -->` block. `blocked` is a hard gate — the same blocker must
  persist for three consecutive rounds, any progress resets the streak, and `complete` is terminal.
- Retired the hand-maintained `docs/ai-handoff.md` (it had frozen at M3.5 with `9c887bd` while the project
  was already at the M9 merge) and left a short record listing what replaced each of its responsibilities.
- Gave the mechanism a real consumer: `scripts/hooks/load-progress.mjs` now appends non-complete goal summaries
  to the SessionStart context — silent when no goal files exist, directory overridable via `WORK_GOAL_DIR`
  so the path is testable.
- Registered `pnpm goal:validate` in `pnpm verify` and in CI.

**Validation**

- `pnpm vitest run --config vitest.config.mts scripts`: pass — 71 tests in four suites (27 UI-fidelity rules,
  14 evidence rules, 20 goal rules, 10 hook smoke).
- `node scripts/check-ui-fidelity.mjs`: pass (215 files, no A1/A2/A4 violations).
- `node scripts/check-evidence.mjs`: pass (the in-scope entry carries a Validation section with commands).
- `node scripts/goal.mjs validate`: pass — no goal files exist yet, so there is nothing to validate.
- CLI exercised end to end against a scratch goal: a `block` request after one blocked round was refused with
  "还差 2 轮"; after three consecutive blocked rounds it succeeded and `validate` passed. Scratch file removed.

**Carried forward**

- No live goal files yet; the mechanism is meant for the first genuinely cross-session long task.
- Host-side hook mounting is still unverified (`docs/agent-workflow.md` §3).

## 2026-10-05

### M9 Close-out and Repository Alignment

**Change set**

- Fast-forwarded the local `main` to `origin/main` (`e515966`, M9-3a board-realtime backend via PR #33) and
  deleted the two local branches whose content was already fully contained in main
  (`feat/m9-3a-board-realtime`, `fix/presence-status-width-migration`) together with five stale worktree
  registrations left under the superpowers and `.claude` worktree roots.
- Published M9-3b as PR #39 (`feat/m9-3b-presence-web-v2`, tip `0238266`) so the web regression window
  declared by M9-3a is closed through review instead of a direct merge.
- Versioned previously untracked deliverables: `docs/research/xlsx-dependency-evaluation.md` (the M9-4 xlsx
  dependency review) and `docs/superpowers/specs/2026-06-01-frontend-shell-redesign-design.md`.
- Versioned the `code-simplifier` agent definitions for the three tool dialects (`.claude/agents/`,
  `.codex/agents/`, `.agents/skills/`), matching the already-tracked `security-reviewer` definitions.
- Repointed the `@work/ui` Modal fidelity gap list at the in-repo design source
  (`docs/design/ui-handoff/design/组织成员.html` L384–397) in place of the untracked `.codex/ui-handoff/`
  copy, which was verified byte-identical for every file. The received handoff archive and its unpacked copy
  are now ignored rather than showing up as untracked noise.

**Validation**

- `pnpm verify` on `feat/m9-3b-presence-web-v2`: pass (exit 0) — lint, typecheck, unit and web tests, default
  e2e, production builds. The bundle emits the v2 `StatusTypesPage`, `PresenceBoardPage`, `RegisterStatusPage`
  and `DynamicFormFields` chunks.
  - The gate only passes after `pnpm install --frozen-lockfile`: the branch adds the `@work/ui` workspace
    dependency to `modules/presence/web`, so a stale `node_modules` makes `vite build` fail with
    `Rollup failed to resolve import "@work/ui"`. CI installs from the lockfile and is unaffected.
- This run covers the non-database half of the M9-3b record dated 2026-07-15, which was produced with
  `verify:full` (PostgreSQL integration 5 files / 39 tests, PostgreSQL e2e 3 files / 15 tests).
- M9-3a's two `describe.skip` web suites are absent on the branch (0 skips against 2 on `main`), so the
  fake-green debt it recorded is cleared.
- `docs/adr/0003-gateway-boundary.md` showed as modified while its blob hash matched `HEAD` exactly; the flag
  cleared on checkout and no content difference existed.

**Carried forward**

- M9-4 (Excel export) and M9-5 (delivery verification) remain Pending. M9-5 gates the M9 exit and runs after
  PR #39 merges.
- 2026-10-05 decision: M10 (daily reports) is the next milestone after M9, with M11 (approval) following.
  This only re-confirms the documented sequence — ADR-0005 already ordered M9 → M10 → M11, and ADR-0006
  states "现有 M9（进行中）→ M10 日报 → M11 审批不动" — so no ADR or RFC change follows from it. The vNext
  M12 work is deliberately not started early: ADR-0006 already declares vNext parallel to and non-blocking
  for M10/M11, and starting it now would invest heavily in a scale problem the project does not yet have.
  M10 has neither an RFC nor a task package yet, so its first slice is the M10-0 RFC.
- The default branch carries 74 open Dependabot alerts (33 high / 34 moderate / 7 low); dependency
  remediation has no scheduled slice.
- Root-level `*.log` leftovers from May 2026 stay in place: they are already ignored.

## 2026-07-15

### M9-3b Presence Web v2

**Change set**

- Replaced the presence board client/page with the M9-3a roster response shape: rows render the
  server-provided status label, realtime department, and the on-duty default row without retaining a
  local status-label map.
- Rebuilt self-registration around active non-default status types, a local forms mirror client, and
  six supported light field types. The profile block reads the runtime current-user cache and makes
  no additional employee request; unavailable heavy fields and definition reads remain honest
  disabled/degraded states.
- Added the status-dictionary route and manifest menu (`...000000000106`) using the existing
  `presence:status-type:manage` permission. Its modal/confirmation flows cover create, edit,
  default, archive, and restore operations.
- Migrated the platform employee presence display to show an authorized `record: null` response as
  on duty by default, while retaining the no-board-permission EmptyState. Status labels are supplied
  by the server, with the raw key only as a fallback.
- D-1 is the sole backend change: `getEmployeeStatus` now responds with
  `{ record, statusLabel? }`; null records omit the label and do not read the dictionary. No
  migration, seed, permission, forms, board, or status-type endpoint behavior changed.
- Removed `StatusBadge` and the legacy local label maps. The presence web package now declares its
  already-used `@work/ui` workspace dependency; no third-party dependency or lockfile package was
  added.

**Validation**

- `RUN_POSTGRES_INTEGRATION=true RUN_POSTGRES_E2E=true corepack pnpm verify:full`: pass (exit 0).
  This includes lint, typecheck for all 27 participating projects, unit tests, web tests, default
  e2e, and production builds.
  - Unit: 50 files / 270 tests passed; 5 PostgreSQL-gated files / 39 tests skipped by the normal
    gate and then executed by the PostgreSQL integration command below.
  - Web: 39 files / 135 tests passed; M9-3a's two skipped web suites are now collected, and the web
    group has no skips.
  - Default e2e: 11 files / 63 tests passed.
  - PostgreSQL integration: 5 files / 39 tests passed.
  - PostgreSQL e2e: 3 files / 15 tests passed; the presence suite ran 7 tests against PostgreSQL.
- `git diff --check`: pass. Diff review confirms no migration or seed file changed and the only
  package manifest/lockfile delta is the local `@work/ui` workspace link.
- Browser QA exercised board, registration, and status-dictionary pages at desktop width plus the
  board at 390px; the final console check reported no errors. The three desktop screenshots are
  captured for attachment when the M9-3b PR is opened, rather than committed as generated
  repository artifacts.

**Assertion matrix**

- [x] Board mixed default/active/custom rows render status labels, realtime departments, default
      time markers, empty state, and error state from `PresenceBoardEntryDto`.
- [x] Registration excludes the default type; renders cached current-user data (including absent
      department-name behavior); handles all six light fields, supported/unsupported validation,
      form payload inclusion/omission, definition access degradation, and historical key fallback.
- [x] Status dictionary renders active/archived/default/preset states and exercises key validation,
      create/edit/default/archive/restore flows, disabled default archive, and 409 refresh/error
      behavior.
- [x] The API and local forms mirror specs cover board response unwrapping, all seven dictionary
      requests, and the `/api/forms/` boundary.
- [x] `statusTagColor` covers preset and unknown keys; the platform drawer covers authorized default
      on-duty, hidden no-permission, server label, and raw-key fallback branches.
- [x] D-1 service tests cover non-null labels (including archived labels/raw fallback) and all null
      early-return paths without dictionary reads.

**L2 fidelity gate**

- [x] All page controls use `@work/ui`; no raw button, select, input, or hand-built modal remains.
- [x] Page CSS uses design tokens only, with no hardcoded color values.
- [x] Each page uses the established header/Card/Table/EmptyState patterns, with responsive board
      presentation verified at 390px.
- [x] Statuses use the shared `Tag` palette helper with a neutral unknown-key fallback. No emoji
      icons or fabricated placeholder data were introduced.

**Independent review**

- The independent security review returned LGTM: authorization and scope guards remain intact, no
  forms values are exposed, the local forms mirror stays inside its public API boundary, and the
  D-1 label is non-sensitive. It found no new security-baseline trigger.
- A correctness review identified missing page styling and one absent cached-department test; both
  were corrected before the final browser and `verify:full` runs. A final diff re-review is required
  before merge.

## 2026-07-10

### M9-3a Board Realtime Backend

**Change set**

- Expanded `PlatformEmployeeLookupPort` with `listEmployeesByScope(enterpriseId, departmentIds?)`
  and implemented a platform-owned active employee roster lookup that always filters by
  `enterpriseId` before optional department filtering.
- Reversed `PresenceStatusService.getBoard` to resolve server-side presence scope, load the scoped
  roster, batch active records for roster users only, then return `PresenceBoardEntryDto` rows with
  realtime department fields, status labels from `presence.status_types`, and default working rows
  for employees without active records.
- Kept `GET /api/presence/board` controller and `presence:board:view` permission unchanged. No
  migrations, no new permissions, and no forms reads were added; board rows expose only the opaque
  `formRecordId`.
- Added the default in-memory `presence-board-realtime.e2e-spec.ts` safety suite to the root
  `test:e2e` explicit file list, and enhanced the PostgreSQL presence self-scope e2e so a viewer
  with no active record still receives their own `isDefault: true` row.
- Marked the stale presence web board client/page specs as skipped with the M9-3b unskip comment.
  M9-3a changes the backend response shape and must not be released alone; M9-3b must migrate the
  web board client before production/release merge.
- Fixed the two Postgres gateway e2e setup helpers to execute the existing migration/seed chain via
  `corepack pnpm` subcommands. This avoids invoking a host PATH `pnpm` version that can corrupt
  `node_modules` on Windows, without changing database setup semantics.
- Review follow-up: added zero-write assertions for the default-present seed path, made PostgreSQL
  self-scope board coverage assert both default and active-record rows, short-circuited empty
  department scopes before repository reads, and strengthened the forms non-leakage assertion to
  cover the complete board response.

**Validation**

- `corepack pnpm install --frozen-lockfile`: pass; lockfile unchanged.
- Focused unit:
  - `employee-lookup.service.spec.ts`: 1 file / 4 tests passed.
  - `presence-status.service.spec.ts`: 1 file / 29 tests passed.
- Focused default e2e:
  - `presence-board-realtime.e2e-spec.ts`: 1 file / 4 tests passed.
- Full fast-path equivalent of `pnpm verify` was run with `corepack pnpm` subcommands because this
  host has PATH `pnpm` 11.7.0 while the repo requires pnpm 10.0.0:
  - lint: pass; only existing warnings.
  - typecheck: pass for all 27 participating projects.
  - unit: 46 files / 253 tests passed, 6 files / 43 tests skipped.
  - web: 36 files / 118 tests passed, 1 file / 4 tests skipped.
  - default e2e: 11 files / 63 tests passed; `presence-board-realtime.e2e-spec.ts` was collected
    and executed.
  - build: pass.
- PostgreSQL verification used a fresh temporary Docker PostgreSQL container on `localhost:55432`.
  The existing compose database on `localhost:5432` had an old applied migration marker with
  `presence.status_records.status varchar(32)`, so it was not used for final evidence.
  - migration + seed chain: pass; platform, presence, files, forms, notification migrations applied;
    seed `permissionCount=25`.
  - `RUN_POSTGRES_INTEGRATION=true` DB tests: 5 files / 39 tests passed.
  - `RUN_POSTGRES_E2E=true` Postgres e2e: 3 files / 15 tests passed; `presence.e2e-spec.ts`
    actually executed 7 tests with no skip.

**Assertion matrix**

- [x] `listEmployeesByScope(undefined)` returns active company roster within the enterprise only.
- [x] `listEmployeesByScope(departmentIds)` returns active employees in the server-resolved
      departments only; empty department arrays return no roster.
- [x] Board scope is resolved from `currentUser`; no client parameter participates in roster
      lookup.
- [x] Self, company, department, and department_tree dispatch paths call the expected platform
      roster method.
- [x] Roster-first board join returns active-record rows plus default rows for scoped employees with
      no active record.
- [x] If legacy data contains overlapping active records for one user, the newest-first repository
      result is retained for the board row.
- [x] Out-of-scope active records do not appear because active record queries are limited to roster
      `userIds`.
- [x] Realtime employee department fields override stale record department snapshots.
- [x] Status labels come from `presence.status_types`, with raw-key fallback for missing labels.
- [x] Empty-dictionary board reads call `ensurePresetStatusTypes` exactly once, while the
      default-present board test asserts that normal reads do not call it.
- [x] Board DTO contains no forms values and exposes only opaque `formRecordId`.
- [x] Default e2e covers department leakage, department_tree inclusion/exclusion, department moves,
      dictionary labels, and forms value non-leakage.
- [x] PostgreSQL presence self-scope e2e covers the no-record `isDefault: true` row.
- [x] `docs/security-baseline.md` §8.2 documents the narrow platform employee lookup contract, and
      §16 lists process-local read-port expansion as a security-review trigger.

**Security review**

- Independent `security-reviewer` review: no findings. It confirmed server-resolved scope, platform
  enterprise/active filtering, narrow DTO/form-value exclusion, unchanged board permission guard,
  e2e coverage, and the §8.2 / §16 baseline updates.
- Production/release merge must wait for M9-3b or be paired with it because the current presence web
  board client is intentionally skipped until it consumes `PresenceBoardEntryDto`.

## 2026-07-07

### M9-2 Self-Registration v2 + Forms Generalization

**Change set**

- Activated `presence.status.<key>` forms slots with `dataType='presence'`,
  `subjectType='employee'`, manifest/seed permissions
  `forms:presence-definition:{view,manage}`, and constant-backed definition guards.
- Generalized `FormsService.createRecord` with slot-family subject authorization and added
  `getRecordById` plus `GET /api/forms/records/by-id/:recordId`; missing permission, missing
  subject/record, cross-scope access, and subject type mismatch all remain 404-hide.
- Added the presence-owned `PRESENCE_FORMS_LINK` port and gateway `@Global()` host adapter.
  The adapter derives actor permissions from the authenticated user, fixes subject to that user,
  and delegates without catching or rewriting forms errors.
- Added optional registration `form` input, server-derived slot keys, dual repository
  `form_record_id` writes, and the full preset/custom-key append chain. Client-supplied
  `formRecordId` is ignored.

**Review follow-up fixes**

- Added service-level time-range validation before any forms append call: `endAt <= startAt`
  now returns 400 (`结束时间必须晚于开始时间`) without creating an orphan forms record. The
  database CHECK and PostgreSQL error mapper remain as defensive backstops.
- Replaced the missing `PRESENCE_FORMS_LINK` raw `Error` with a Nest
  `InternalServerErrorException('在位登记填报服务未就绪')` so the unified error envelope is
  preserved.
- Documented the dynamic `presence.status.<key>` slot-family footgun: forms intentionally does
  not cross schema to verify `status_types`, so typo slot keys can be stored but remain unused.
  M9-3b must mitigate this by choosing keys from status types rather than free-form slot input.
- Documented the role bundle requirement for self-registration v2:
  `presence:status:create` + `forms:record:submit` + `forms:presence-definition:view`. Missing
  `forms:record:submit` returns the forms module's intentional anti-enumeration 404, not 403, and
  creates no presence record.
- Post-fix local verification: focused `presence-status.service.spec.ts` pass, 1 file / 23 tests;
  full `NODE_ENV=test ... pnpm verify` pass with unit 47 files / 249 tests, web 37 files / 122
  tests, e2e 10 files / 59 tests, and build pass. A first full verify attempt hit a transient
  Vitest worker `ERR_IPC_CHANNEL_CLOSED` during e2e; rerunning `pnpm test:e2e` alone passed 10/59
  and the subsequent full verify passed. After Docker Desktop restarted,
  `work_platform_m9_2_review` was created as a fresh PostgreSQL database; `pnpm db:setup` applied
  all migrations and seeded `permissionCount=25`, and the post-fix `pnpm verify:full` passed with
  PostgreSQL integration 5 files / 39 tests and PostgreSQL e2e 3 files / 15 tests.

**Validation**

- `NODE_ENV=test NODE_OPTIONS=--localstorage-file=E:/Work/work-platform-m9-2/.ls-test pnpm verify`: pass.
  - lint: pass; existing repository warnings only.
  - typecheck: pass for all 27 participating projects.
  - unit: 47 files / 249 tests passed; 5 PostgreSQL files / 39 tests skipped as expected in the
    fast path.
  - web: 37 files / 122 tests passed.
  - e2e: 10 files / 59 tests passed; the new
    `presence-registration-forms.e2e-spec.ts` was explicitly enumerated and contributed 4 tests
    (baseline 9 files -> 10).
  - build: pass; existing Vite chunk-size warning only.
- `NODE_ENV=test ... pnpm verify:full`: pass using the fresh PostgreSQL database below; this
  reran verify plus PostgreSQL integration and PostgreSQL e2e successfully.
- Fresh PostgreSQL database `work_platform_m9_2_verify`:
  - `pnpm db:setup`: pass through platform -> presence -> files -> forms -> notification -> seed;
    seed `permissionCount=25`.
  - `RUN_POSTGRES_INTEGRATION=true pnpm test:db`: 5 files / 39 tests passed; presence repository
    10/10 includes linked and null `form_record_id` write/read.
  - `RUN_POSTGRES_E2E=true pnpm test:e2e:postgres`: 3 files / 15 tests passed.
- Primed Nx graph lint: `@work/forms-api`, `@work/presence-api`, and `@work/gateway-api` all had
  zero boundary errors. `@work/presence-api` reported only two existing non-null assertion warnings
  in specs. No forms import was added to presence.
- Environment false-green/false-red check: this host uses Node 24.15.0. The root `test:e2e`
  command explicitly enumerated the new e2e file and collected 10 files / 59 tests. An existing
  local `work_platform` database had an old applied M9-1 migration state, so the first `test:db`
  surfaced `status varchar(32)` there; the actual empty-database migration path was verified by
  creating `work_platform_m9_2_verify`, where `0001_m9_status_dictionary.sql` applied from scratch
  and the 33+ character status key regression passed.

**Assertion matrix**

- [x] Presence slot activation, constant-backed permissions, manifest/seed guard flip, and
      unknown/reserved slot behavior.
- [x] Forms create subject gates: self success; other/missing/mismatched subject and missing
      permission return 404; revision returns 409; profile/presence dataType mapping verified.
- [x] Forms by-id gates: own record success; missing permission, missing record, and out-of-scope
      access return 404.
- [x] Presence orchestration order: forms append first, presence write second; forms 404/409 and
      missing host wiring never call the presence repository; malformed form returns 400.
- [x] Legacy registration without `form` keeps its exact repository call shape.
- [x] Gateway whole-chain e2e covers preset and runtime-created status keys, append non-overwrite,
      by-id roundtrip, cross-user 404, missing submit 404, stale revision 409 with no presence row,
      and client `formRecordId` injection resistance.
- [x] No migration, no lockfile change, no web/API surface outside the task package.

Security gate: M9-2 changes the forms record authorization surface and requires the task-package
security-reviewer pass before merge. Implementation-side checks cover the nine §0 focus points;
the independent reviewer conclusion is now recorded below.

**PR #32 review + merge (2026-07-09)**

- Independent `security-reviewer` second pass (diff `3830776..eec1c53`): **LGTM**, no
  Blocker/High/Medium. All nine §0 security gates verified held — subject authorization is reachable
  on every path into `createRecord` (there is no HTTP route to it, so the gateway adapter cannot skip
  the gate); the host adapter builds the actor from the caller's own `currentUser`/permissions with
  `subjectId` pinned to self (no privilege escalation); the `formRecordId` confused-deputy write is
  closed (both repositories read it only from the server-side `options`, and the e2e asserts an
  injected id is ignored); and `resolveScope`'s self-fallback still 404s cross-user by-id reads. One
  informational Low (record endpoints use the pre-existing anti-enumeration `requirePermission`→404
  rather than a `@RequirePermissions` decorator, consistent with the by-subject routes) — no change
  requested.
- Workflow code-review (high, two passes to work around a mid-run session limit; the second pass
  completed all finders/verifiers) surfaced four groups after dedup:
  1. **Orphan forms record with a deterministic trigger.** `createRecord` committed the forms record
     (③a) before the presence insert (③b) with no compensation, and had no `start_at < end_at`
     pre-validation, so a user submitting `endAt <= startAt` with a form left an orphan forms row on
     the retained `status_records_time_range_check` failure, one more per append retry. This was a
     blind spot in the task package §0 non-atomicity clause, which only accounted for rare DB-fault
     orphans. `forms.record.created` has no subscribers, so there is no event-side amplification.
  2. **Raw `Error` broke the unified error envelope** when `PRESENCE_FORMS_LINK` is unwired.
  3. **Typo status key silently stores an unused definition** — inherent to the dynamic slot family
     (forms cannot cross-schema-verify the key against `presence.status_types`); documented, and
     mitigated by the M9-3b definition UI choosing keys from status types.
  4. **Missing `forms:record:submit` yields a misleading anti-enumeration 404** — the intentional
     forms 404 semantics; documented as the self-registration role-bundle requirement.
- Fix round (commits `1407f74` + `75ad271`): added the `endAt <= startAt` service-level 400 before
  any write (new unit test asserts `formsLink.createStatusFormRecord`, `ensurePresetStatusTypes`, and
  `createRecord` are all uncalled), replaced the raw `Error` with `InternalServerErrorException`, and
  documented groups 3–4 in `slots.ts` / `architecture.md` / `module-contract.md`. Post-fix
  `verify:full` on a fresh `work_platform_m9_2_review` database ran the PG gates for real: `test:db`
  5 files / 39 tests, `test:e2e:postgres` 3 files / 15 tests, seed `permissionCount=25`.
- Merge: `origin/main` (the vNext documentation batch) was merged into the branch to resolve a
  `docs/doc-index.md` conflict (kept both the M9-2 entry and the vNext index entries;
  `foundation-progress.md` auto-merged; no code files touched). CI `verify` + `docker-build` passed on
  the merge commit, and PR #32 was squash-merged to `main` as `9409bb0`; the remote branch was deleted.

Follow-up: M9-3a presence board roster inversion and realtime department scope.

## 2026-07-03

### M9-1 Status Dictionary Backend

**Change set**

- Added `presence.status_types` with tenant key uniqueness, active-default partial unique index,
  archive-only lifecycle, runtime-idempotent five-preset ensure, and memory/PostgreSQL repository parity.
- Added seven guarded `/api/presence/status-types` endpoints and
  `presence:status-type:manage`; no menu and no delete path were added.
- Dropped only `status_records_status_check`, retained `status_records_time_range_check`, added nullable
  `form_record_id`, and moved unknown/archived/default-key rejection plus default-key overlap exemption
  into the presence service.
- Added `statusLabel` to created/cancelled events and changed the notification subscriber to display it
  with a defensive raw-key fallback.

**Validation**

- `NODE_ENV=test pnpm typecheck`: pass.
- `NODE_ENV=test pnpm test`: pass; unit `46 files / 240 tests`, web `37 files / 122 tests`.
  Default-gate PostgreSQL suites were visibly skipped (`5 files / 37 tests`) as expected.
- `NODE_ENV=test pnpm test:e2e`: pass; `9 files / 54 tests`. Output explicitly collected
  `apps/gateway-api/src/presence-status-types.e2e-spec.ts` (`3 tests`), closing the explicit-enumeration
  false-green risk.
- Focused TDD evidence: memory repository RED (`ensurePresetStatusTypes is not a function`, dynamic
  exemption mismatch) then GREEN `10/10`; status-type service RED (module absent) then GREEN `4/4`.
- `pnpm db:setup`: pass after Docker Desktop started; output explicitly applied
  `0001_m9_status_dictionary.sql`, then seed reported `permissionCount: 23`.
- PostgreSQL gates truly ran: `pnpm test:db` passed `5 files / 37 tests` including presence `8/8`;
  `pnpm test:e2e:postgres` passed `3 files / 15 tests` including presence `7/7`.
- The monolithic `pnpm verify:full` command first exposed and then passed all tests through the
  PostgreSQL integration phase (`51 files / 277 tests`), but its subsequent in-memory e2e worker
  exited on local Node 25 with `ERR_IPC_CHANNEL_CLOSED`. Root-cause isolation showed the same e2e file
  passes alone under the PG environment; the exact constituent gates were therefore rerun separately:
  fast `pnpm verify` passed, followed by the two PG commands above. CI Node 22 remains the final
  monolithic-command confirmation.
- Security gate: implementation task-package review was already complete; the required M9-1
  `security-reviewer` pass is intentionally left to the maintainer before merge.

**Assertion matrix**

- In-memory unit/e2e directly cover preset idempotency without overwrite/revival, tenant isolation,
  default transfer, archive/restore, duplicate key, management 403s, forged `isDefault` 400, and
  unknown/archived/default registration 400.
- PostgreSQL-gated tests cover table/column presence, preset row-count idempotency, partial unique
  default enforcement, transactional default transfer, open custom status insertion, removed status
  CHECK, and retained time-range CHECK. These assertions are present but require the CI gate above.
- Notification unit coverage proves custom `vip_visit` renders `贵宾接待` and never leaks the raw key.
- Source review confirms no repository/service/controller delete method, no forms/web/platform-api
  change, and no change to `getBoard` or `getEmployeeStatus`.

**PR #31 review + fix round (2026-07-04)**

- Independent `security-reviewer` pass: **LGTM**. All eight task-package review points confirmed
  (guard wiring on all seven management endpoints, tenant isolation via `currentUser.enterpriseId`,
  no delete code path in repository/service/controller, `is_default` partial unique index +
  single-transaction default transfer, service-layer rejection as the sole post-DROP-CHECK defense,
  event payload only adding non-sensitive `statusLabel`, preset/default-archive guards, and consistent
  overlap-exemption rekeying across both repository implementations). No scope creep into
  forms/platform-api/web or `getBoard`/`getEmployeeStatus`; the `test:e2e` explicit-enumeration
  false-green risk was already closed. One non-blocking Low nit (defensive-but-unreachable branch in
  `archive`) — not fixed, does not affect correctness.
- Workflow code-review (high effort): initial pass hit the session token limit mid-run (0 verified /
  0 refuted is a "not yet verified" state, not a clean bill); a resume pass completed verification and
  surfaced 3 CONFIRMED findings against the _task package_ that mapped to real code risk (a 4th,
  matching a `chatgpt-codex-connector` P2 comment, was independently confirmed against the PR diff):
  1. `status_types.key` (varchar 64) exceeded `status_records.status` (varchar 32) — a 33–64 char key
     could be created and would then fail with Postgres `22001` on registration (unmapped 500);
     in-memory tests could not catch this (no length semantics).
  2. `ensurePresetStatusTypes`'s `ON CONFLICT (enterprise_id, key) DO NOTHING` only absorbed the key
     arbiter; a fresh-tenant race inserting the `working` preset could instead collide on the
     `status_types_default_unique_idx` partial index and raise an unmapped `23505`.
  3. `setDefaultStatusType`'s transaction catch branch rethrew the raw Postgres error instead of
     routing it through `mapPresencePostgresError`, so a concurrent `setDefault` race surfaced as a
     bare 500 instead of 409.
- Fix commit `4635e8d` (same PR branch; squashed into `85ea16d` at merge, so the hash itself is not
  reachable from `main` after the branch deletion): widened `status_records.status` to `varchar(64)` in the
  `0001` migration (metadata-only ALTER, no rewrite), added a Postgres-gated regression test proving a
  33+ char key registers successfully (reproduced `22001` pre-fix, green post-fix); dropped the arbiter
  column from the preset `ON CONFLICT` so it absorbs any unique-index collision; wrapped the
  `setDefaultStatusType` rollback path with `mapPresencePostgresError`. The `chatgpt-codex-connector`
  review thread was replied to and resolved.
- Post-fix `pnpm verify:full`: `test:db` 5 files / 38 tests (presence 9/9, +1 for the new long-key
  regression), `test:e2e:postgres` 3 files / 15 tests, plain `test:e2e` 9 files / 54 tests — all green.
- Merged via squash to `main` as `85ea16d` (PR #31); remote branch `feat/m9-1-status-dictionary` deleted.
- Migration hotfix: the later edit to already-applied `0001_m9_status_dictionary.sql` left historical
  databases at `status_records.status varchar(32)` (`test:db` 38/39) while fresh databases reached 64;
  `0002_widen_status_records_status.sql` converges both worlds forward, and the migration immutability
  lesson is now recorded in `development-workflow.md`.

Follow-up: M9-2 self-registration v2 and forms append API generalization.

## 2026-06-28

### M8-6 People / Org / Profile Delivery Verification

Scope: M8 delivery gate only. No new product capability was added. Validation exposed and fixed two
regressions:

1. PostgreSQL department partial updates used `Object.hasOwn` against class-transformed DTOs. Omitted
   fields therefore appeared as own properties with value `undefined`, and moving a department wrote
   `name=NULL` / returned 500. The repository now applies the established value-based tri-state rule
   (`undefined` preserve, `null` clear, value set); a real PostgreSQL regression test covers the
   transformed-input shape.
2. Production Nginx routed `/api/platform/*` directly to the standalone `platform-api`, bypassing
   the gateway composition host. `profile.updated` was published on one process-local EventBus while
   notification subscribed on another, so third-party profile writes produced no notification in the
   deployed topology even though same-process e2e passed. The Web Shell proxy now routes all `/api/*`
   through gateway; a config regression spec and production API smoke prove the live notification
   chain. This changes deployment routing, and the repository edit touches the task's security-sensitive
   surface; the PR was marked **security-sensitive** and passed independent security-reviewer review.

Code-review / security-reviewer follow-up fixes:

- Aligned memory `updateDepartment` with PostgreSQL value-based tri-state semantics. A default-gate
  memory test uses a real class-transformed DTO with present-but-`undefined` omitted fields and proves
  department moves preserve the existing name, manager, and sort order.
- Anchored the production routing spec to its own directory instead of `process.cwd()`, so package-level
  test invocation cannot produce a false `ENOENT`.
- Independent security-reviewer second pass concluded LGTM with no unresolved High/Critical findings;
  `enterpriseId` tenant isolation and the phantom-token chain were rechecked and remain unaffected.

Validation:

- `NODE_ENV=test NODE_OPTIONS=--localstorage-file=... pnpm verify`: pass.
  - lint: pass (0 errors; existing warnings only); primed Nx graph lint for platform-web,
    platform-api, forms-api, presence-api, and gateway-api: 0 errors.
  - typecheck: pass, 27/28 workspace projects.
  - unit: 45 files / 230 tests pass; 5 PostgreSQL-gated files / 35 tests explicitly skipped.
  - web: 37 files / 122 tests pass.
  - in-memory e2e: 8 files / 51 tests pass, including
    `people-aggregation.e2e-spec.ts` (2 tests) and the `profile.updated` double assertion.
  - build: pass, 27/28 workspace projects; Workbench Vite build transformed 126 modules.
- `pnpm db:setup`: pass in the required order platform -> presence -> files -> forms ->
  notification -> seed; platform migration `0003_m8_status_logs.sql` was applied and seed reported
  `permissionCount=22`.
- `NODE_ENV=test ... pnpm verify:full`: pass.
  - verify stage with PostgreSQL gate enabled: unit 50 files / 264 tests, web 37/122, e2e 8/51.
  - `test:db`: 5 files / 35 tests pass; `postgres-platform.repository.integration.spec.ts`
    executed 17 tests (not skipped), including `registration_status`, `status_logs`, and the new
    partial department update regression.
  - `test:e2e:postgres`: 3 files / 14 tests pass.
  - There is no PostgreSQL people-aggregation live e2e; the live PostgreSQL evidence is the
    production API smoke below, as the task package requires.
- `pnpm docker:build`: pass, five existing application images built. The default npm registry
  failed twice inside Docker Desktop with `ECONNRESET`; a single-container probe isolated the local
  Docker proxy/registry path, then the repository-supported
  `NPM_REGISTRY=https://registry.npmmirror.com` build passed. No source workaround was added.
- `docker compose -f infra/docker-compose.prod.yml config`: pass, no dangling reference.
- production compose `up -d` / 35-second `ps` / logs / `down`: pass. Seven services remained
  running; PostgreSQL and Redis were healthy; platform-api, gateway-api, im-adapter-api, and
  realtime-gateway logged `Nest application successfully started`; shutdown was clean.

Smoke evidence (real PostgreSQL + production images + gateway HTTP):

1. **Department management**: API created a two-level tree and manager assignment; occupied delete
   returned 409 `PLATFORM_DEPARTMENT_NOT_EMPTY`; after releasing occupancy delete returned 200.
   The initial move exposed the partial-update 500 regression; after the fix, move-to-root and
   move-back both returned 200. Audit rows include department create/update/delete success and the
   occupied-delete failure.
2. **Account + first login**: `POST /employees` returned an employee with
   `mustChangePassword=true`; initial login returned the same gate; password change returned 201,
   narrow self-profile completion returned 200, and `auth/me` then returned
   `mustChangePassword=false`. Browser automation was unavailable, so the non-skippable Modal UI is
   evidenced by `FirstLoginWizard.spec.tsx` 8/8 and `App.spec.tsx` gate/rebootstrap assertions;
   manual browser clicking remains a maintainer follow-up.
3. **Profile read/write scope**: self-profile and managed-profile API writes returned 200; existing
   in-memory e2e covers in-range success and out-of-range 404 non-disclosure. Management UI is
   intentionally deferred to M8-7, so this step used the documented API path.
4. **`profile.updated` notification**: before routing repair, a real managed write returned 200 but
   PostgreSQL notification count stayed 0, exposing the deployment regression. After repair,
   managed write changed platform notification count 0 -> 1 and stored the minimal message for the
   target; a subsequent self write kept the count at 1. Contract/service tests assert payload keys
   are only enterprise/subject/changer/changed-field names and contain no field values.
5. **Batch status logs**: one API call created two rows with the same bounded plain-text content;
   the target timeline read returned the row. Existing e2e covers profile-scope rejection,
   all-or-nothing behavior, and permission gating.
6. **People aggregation**: production API returned fixed employee fields, a current presence record,
   the forms custom record, and the status timeline. `EmployeeProfileDrawer.spec.tsx` 12/12 proves
   the single named drawer, section-level empty/error degradation, and photo placeholder. Browser
   rendering was not executed because the in-app browser was unavailable.
7. **HR custom fields**: production API configured `profile.employee` with text/number/single/multi
   fields, upserted all values, and read them back with raw values plus object/object-array display
   snapshots. Web tests prove full-value pass-through, 409 reload by status, NaN rejection, and
   human-readable label/name formatting without `[object Object]`.
8. **Permission/range isolation**: a user without forms permission received 404-hide for the target
   record; the same user received 403 for the employee endpoint without functional permission.
   Existing e2e proves profile-range 404 non-disclosure and presence out-of-scope `record:null`;
   web specs prove protected entry points are hidden. Manual browser menu inspection remains a
   maintainer follow-up.

False-green audit:

- [x] PostgreSQL-gated tests genuinely ran: 5/35, including 17 platform integration tests.
- [x] All web/e2e commands ran under `NODE_ENV=test`; Node 25 used the isolated localStorage file.
- [x] `profile.updated` is a true production chain after routing repair: HTTP managed write ->
      shared gateway EventBus -> notification PostgreSQL row -> recipient REST read; self write is the
      negative assertion.
- [x] HR upsert source review confirms full-value replacement input and shared
      `formatCustomFieldDisplay`; assertions are interaction/value based, not fixed mock-only output.
- [x] Docker build and compose startup were actually executed; registry retry conditions are
      recorded above rather than hidden.

RFC §16 exit checklist:

- [x] §16-1 Department CRUD, manager/move, cycle/occupancy protection, and both repositories.
- [x] §16-2 Profile `:id`/`me` reads and single write service with profile-scope authorization.
- [x] §16-3 Account -> forced password/profile completion gate.
- [x] §16-4 Minimal `profile.updated` contract, third-party-only producer, notification consumer,
      and positive/negative live assertions.
- [x] §16-5 `registration_status` default/check and reserved write boundary.
- [x] §16-6 Batched status logs with profile-scope read/write.
- [x] §16-7 Forms `profile.employee` configuration/upsert and people-page aggregation.
- [x] §16-8 Manifest/seed permissions and department/profile/status-log write audit.
- [x] §16-9 Historical M8 security reviews and this validation PR's repository/routing fixes have
      no unresolved High/Critical findings; the independent security-reviewer second pass concluded
      LGTM and confirmed `enterpriseId` isolation and the phantom-token chain remain intact.
- [x] §16-10 verify, verify:full, migrations, PostgreSQL gates, Docker build, compose, and API smoke.

RFC §15 reconciliation and follow-up disposition:

| Item                                                               | M8-6 disposition                                                                                                                                                             |
| ------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Department/profile/first-login/event/status-log/people aggregation | Delivered and verified                                                                                                                                                       |
| Profile photo binary delivery                                      | Deferred to named slice **M8-P profile photo delivery**                                                                                                                      |
| `file`/`image`/`employee` custom-field editors                     | Deferred to **M8-H heavy profile field editors**; current UI remains read-only and preserves originals                                                                       |
| Fixed-field management write UI                                    | Deferred to **M8-7 employee management write UI**; backend API paths verified                                                                                                |
| §7.1 status/password cross-tenant High                             | Explicitly carried to **M8-S employee mutation tenant hardening**; no practical attack surface in current single-tenant deployment, mandatory before multi-tenant enablement |
| §7.1 create/profile-scope Minor                                    | Carried into M8-S for a policy decision                                                                                                                                      |
| §7.2 shared Modal fidelity                                         | Carried forward; no M8-6 regression                                                                                                                                          |
| §7.3 M8-4a quality items                                           | Carried forward; none became a delivery bug                                                                                                                                  |
| §7.4 M8-4b quality items                                           | Carried forward; none became a delivery bug                                                                                                                                  |
| §7.5 presence board snapshot semantics                             | Carried to M9 presence v2                                                                                                                                                    |
| §7.5 internal Forms getRecord scope                                | Carried forward; must be resolved before any HTTP exposure                                                                                                                   |
| Deployment image pruning                                           | Carried to an infrastructure slice; current images build and run but still contain unrelated source                                                                          |

Follow-up: M9 presence v2. Explicit parallel debt slices: M8-S, M8-P, M8-H, and M8-7.

### M8-5b People Aggregation Frontend

Change set (frontend only, `modules/platform/web`; consumes M8-5a/M8-2a/M8-4a endpoints, no
backend/contract/migration/permission change):

- Added the people-centric "成员详情" drawer (`EmployeeProfileDrawer`), opened from a single
  employee-row action. Stacked sections aggregate fixed fields (from the row `EmployeeDto`), custom
  fields (forms `profile.employee` record), current presence, status-log timeline, and an avatar
  photo placeholder. Each section authorizes and degrades independently (forms 404 / presence
  no-permission affect only that section; fixed-field section always renders).
- Added cross-module web consumption: `/api/forms/` and `/api/presence/` `@work/http-client`
  instances in `runtime.ts` with locally-mirrored DTO types (`api/forms-types.ts`,
  `api/presence-types.ts`) — no import of `@work/forms-contract` / `@work/presence-contract`
  (Nx scope boundary). Presence status labels locally replicate `presence/web` `StatusBadge`
  authoritative 5 values.
- Absorbed the M8-4b standalone `StatusTimeline` drawer into `StatusTimelineSection` (no own
  Drawer shell), embedded as the drawer's 近况 section; single row entry, no duplicate drawer.
- Added HR custom-field entry (`ProfileCustomFieldsForm`): definition-driven dynamic form for
  light field types (text/textarea/number/date/single_select/multi_select); file/image/employee
  read-only pass-through; upsert returns all field values (incl. read-only originals) so the
  覆盖式 `replaceRecordValues` does not drop fields.

Post-implementation code review (workflow high + manual synthesis, PR #29) found and fixed a
data-loss cluster + a display bug (commits f86ff77, e91ccad):

- B1: edit gate now requires `forms:record:view` (read before overwrite); `startEditing` only
  enters edit on a genuine 404, otherwise surfaces an error — never opens a blank form that would
  wipe the singleton record when existing values failed to load.
- B2: record load distinguishes `ApiError.status===404` (empty state) from real failures (error
  state + retry), instead of masking 500/403 as "no record".
- B3: form remounts on conflict reload via `key={version}` so reloaded definition/record values
  refresh.
- M1: presence section has an error state (no longer masks 500/network as "no presence record").
- M2: revision-conflict detected via `ApiError.status===409`, not localized message substring.
- L1: number fields validate against NaN before submit (no silent null write).
- L2: drawer title includes the employee name (a11y).
- Codex GitHub auto-review caught a bug the workflow + reviewer missed: `displaySnapshot` is an
  object / object-array (`{key,label}` / `[EmployeeLookupDto]`), so naive `String()` rendered
  `[object Object]` for select/employee fields. Fixed with a shared `formatCustomFieldDisplay`
  helper (label/name extraction, JSON fallback) used by both read and read-only edit views.

Fidelity gate: anchored to the `组织成员.html` member-detail drawer prototype. Drawer width is the
`@work/ui` `Drawer width="default"` (540px) vs prototype 480px — registered as an accepted L1
tolerance (no `@work/ui` change this slice).

Verification (`NODE_ENV=test pnpm verify`, all green): unit 44 files / 228 tests (35 PG-gated
skipped), web 37 files / 122 tests, e2e 8 files / 51 tests, lint / typecheck / build pass; primed
Nx `@work/platform-web:lint` pass. A-class static gate: no hardcoded hex, no emoji icons, no
cross-module forms/presence contract import, no `dangerouslySetInnerHTML`. PR #29 merged to main
(squash, `a8e46b9`); both Codex auto-review threads resolved after fixes; CI verify + docker-build +
GitGuardian pass. New direct dependency `@work/errors` (scope:shared, same tags as `@work/http-client`)
for `ApiError` status inspection.

## 2026-06-24

### M8-5a People Aggregation Data Backend

Change set:

- Extended `@work/platform-contract` with `ScopeSubject` and
  `PlatformScopePort.matchesScope(subject, scope)`, preserving the existing subject-first
  `PlatformScopeService.matchesScope` call order and predicate semantics.
- Added Forms subject record access for `profile.employee`:
  - `GET /api/forms/records/profile.employee/subjects/:id`
  - `PUT /api/forms/records/profile.employee/subjects/:id`
    Both endpoints derive tenant / actor context from `request.currentUser`, enforce the existing
    `forms:record:view` / `forms:record:submit` permissions inside `FormsService` as 404-hide
    functional gates, and apply `profile` data-scope checks through the platform scope port before
    reading or upserting the singleton record.
- Added Forms repository support for `findRecordBySubject` in memory and PostgreSQL drivers, with
  values assembled through the existing record-value path and no cross-schema join.
- Added Presence current status by employee:
  `GET /api/presence/status-records/by-employee/:employeeId`. The endpoint requires
  `presence:board:view`, loads the subject employee's current department through the platform
  employee lookup port, and authorizes through `PlatformScopePort.matchesScope(subject, scope)`.
  The active presence record lookup no longer uses the record's snapshot `departmentId` as the
  by-employee authorization source.
- Added in-memory gateway e2e coverage proving the cross-module aggregation path:
  HR/admin writes `profile.employee`, the subject employee reads it back, out-of-scope users receive
  404 and cannot overwrite the record, and presence by-employee returns `record:null` outside the
  caller's presence scope.

Validation:

- Targeted TDD / regression checks:
  - `NODE_ENV=test NODE_OPTIONS=--localstorage-file=.ls-test pnpm exec vitest run --config vitest.config.mts modules/forms/api/src/forms/forms.service.spec.ts modules/presence/api/src/status/presence-status.service.spec.ts`:
    pass after review fixes, 2 files / 25 tests.
  - `NODE_ENV=test NODE_OPTIONS=--localstorage-file=.ls-test pnpm exec vitest run --config vitest.e2e.config.mts apps/gateway-api/src/people-aggregation.e2e-spec.ts`:
    pass, 1 file / 2 tests. One fixture issue was caught during development: the out-of-scope
    writer initially lacked `forms:record:submit` and got 403 before the intended scope check; the
    fixture now includes submit permission so the test proves the 404 data-scope denial.
  - Third-round targeted regressions:
    - `NODE_ENV=test NODE_OPTIONS=--localstorage-file=.ls-test pnpm exec vitest run --config vitest.config.mts modules/forms/api/src/forms/forms.service.spec.ts`:
      pass, 1 file / 11 tests.
    - `NODE_ENV=test NODE_OPTIONS=--localstorage-file=.ls-test pnpm exec vitest run --config vitest.e2e.config.mts apps/gateway-api/src/people-aggregation.e2e-spec.ts`:
      pass, 1 file / 2 tests. This also fixed the e2e fixture's fixed presence `endAt`, which had
      expired on 2026-06-25 and made the current-status assertion time-dependent.
- Targeted package typecheck:
  - `pnpm --filter @work/forms-api typecheck`: pass.
  - `pnpm --filter @work/presence-api typecheck`: pass.
  - `pnpm --filter @work/platform-contract typecheck`: pass.
- `NODE_ENV=test NODE_OPTIONS=--localstorage-file=.ls-test pnpm verify`: pass.
  - `lint`: pass across 27 of 28 workspace projects; existing Nx graph-cache warnings only.
  - `typecheck`: pass across 27 of 28 workspace projects.
  - `test`: pass.
    - Unit: 41 files passed / 5 Postgres-gated files skipped; 222 tests passed / 35 skipped.
    - Web: 35 files / 107 tests passed.
  - `test:e2e`: pass, 8 files / 51 tests. Includes the new people aggregation e2e.
  - `build`: pass across 27 of 28 workspace projects; existing workbench-shell Vite large chunk
    warning remains.
- `pnpm db:generate`: pass and detected the existing 15 platform tables. As with prior
  hand-written platform migrations, Drizzle generated a temporary full snapshot migration/meta
  (`0000_cuddly_johnny_storm.sql` + `meta/`) because this repository does not commit generated
  Drizzle meta history; the generated files were deleted and are not part of this PR.
- Postgres-gated verification:
  - Attempted with `DATABASE_URL=postgresql://work:work@localhost:5432/work_platform` and
    `RUN_POSTGRES_INTEGRATION=true`.
  - Local PostgreSQL refused connections on both `::1:5432` and `127.0.0.1:5432`, so
    `pnpm test:db` could not run the gated suites locally. The command loaded the five gated files
    but failed in suite setup before executing tests; the quick-path unit run shows those suites
    skipped as expected. The third-round rerun reproduced the same `ECONNREFUSED` on 2026-06-25,
    so PostgreSQL-gated coverage still needs CI or a local Postgres bring-up.
- Primed-graph boundary lint:
  - `pnpm exec nx graph --file=tmp-graph.json`: generated the project graph; temporary graph file
    removed.
  - `pnpm exec nx run @work/forms-api:lint`, `@work/presence-api:lint`,
    `@work/platform-api:lint`, and `@work/gateway-api:lint`: all completed with 0 errors.
    `@work/platform-api` still reports the pre-existing non-null assertion warnings.
- `security-reviewer` independent review: pass, 0 Blocking / 0 Major / 0 Minor. The reviewer
  confirmed subject-first `matchesScope`, forms tenant / data-scope isolation, no `@Public` or
  custom guard on the new Forms controller, server-derived upsert fields, no values in audit
  metadata, no upsert event publish, and presence by-employee board-scope semantics. PR review
  later tightened the by-employee endpoint to realtime subject-department authorization and
  restored forms `recordCreated` publication on first upsert. The rerun security review first
  found `docs/security-baseline.md` still described the old snapshot-department by-employee
  semantics; after updating §5.3 to distinguish realtime by-employee authorization from snapshot
  board filtering, the reviewer rechecked the delta and reported 0 Blocking / 0 Major / 0 Minor.

Review follow-up fixes:

- F1/F9: `getEmployeeStatus` now injects `PLATFORM_EMPLOYEE_LOOKUP_SERVICE`, resolves the target
  employee's current department, authorizes with `matchesScope(subject, scope)`, and then queries
  the active record without snapshot department filtering. Tests cover company visibility, self
  querying another employee returning `record:null`, subject missing returning `record:null`,
  target moved out of department scope returning `record:null`, and target newly in-scope returning
  the active record even if the presence record snapshot department is old.
- F2/F3: Forms `profile.employee` upsert now distinguishes create vs update. First upsert audits
  `forms.record.create` and publishes `formsEvents.recordCreated`; replacement audits
  `forms.record.update` and does not introduce a new update event type. Audit metadata remains
  minimal and excludes values.
- F7: Forms subject authorization now runs employee lookup and `resolveScope(currentUser,'profile')`
  in parallel with `Promise.all`.
- Third-round A: Forms subject-record HTTP endpoints no longer attach `@RequirePermissions`; missing
  `forms:record:view` / `forms:record:submit`, data-scope denial, missing subjects, and missing
  records now all reach service-layer 404-hide semantics instead of leaking a 403 from
  `PermissionGuard`. Gateway e2e covers GET without `forms:record:view` and PUT without
  `forms:record:submit`.
- Third-round B: Rejected `profile.employee` upserts now write bounded failure audit entries with
  `action=forms.record.upsert`, `result=failure`, `slotKey` / `subjectType` / `subjectId`, and a
  reason code. Failure audit excludes values, bounds route-derived metadata strings to 128
  characters, and swallows audit-write errors so the original 404 / 409 / 400 business result
  remains stable. Unit tests cover permission denial, profile scope denial, revision conflict,
  validation failure, bounded metadata, and audit sink failure.
- Optional cleanups: `forms.controller.ts` and `forms-record.controller.ts` now share a local
  `form-actor.ts` helper; the internal `getRecord(recordId)` method is annotated as port-only and
  unsafe to expose as HTTP without slot-specific data-scope checks. The related follow-up is
  tracked in `docs/foundation-progress.md` §7.5.

Spec pitfall checks:

- B1: `matchesScope(subject, scope)` is exposed subject-first, matching the existing
  `PlatformScopeService.matchesScope` order. Existing `EmployeeService` / `StatusLogService`
  call sites compile without argument reordering.
- B2: Forms service methods receive `CurrentUserDto` from the controller and use actor context only
  for functional permission / audit; data-scope decisions are not derived from `FormActorContext`.
- M2/F1: Presence by-employee now calls platform employee lookup and `matchesScope` against the
  subject's realtime department. `GET /presence/board` still uses record snapshot department
  filtering and is tracked separately for M9.
- M5: The new Forms controller keeps only the global auth guard path and no route-local
  `@UseGuards`; subject-record functional permissions are enforced inside `FormsService` so missing
  permission gets the same 404-hide response as data-scope denial. Constructor injections use
  explicit `@Inject(...)`.
- M6: The in-memory gateway e2e exercises the dotted route segment
  `/api/forms/records/profile.employee/subjects/:id`, proving Nest routing does not truncate the
  slot key.

Follow-up:

- M8-5b should consume these backend endpoints from the people page and keep Forms / Presence as
  independent module calls rather than introducing a backend cross-schema aggregation service.
- Presence by-employee uses the recorded presence snapshot department by design; department
  staleness is tracked in `docs/foundation-progress.md` §7.5.
- Postgres-gated verification remains pending on CI or a local Postgres bring-up.

## 2026-06-22

### M8-4a Status Logs Backend

Change set:

- Added `@work/platform-contract` status-log DTOs:
  `StatusLogDto`, `CreateStatusLogsInput`, `ListStatusLogsQuery`, and `ListStatusLogsResult`.
- Added `platform.status_logs` via hand-written migration `0003_m8_status_logs.sql`, Drizzle schema
  declaration, and memory / PostgreSQL repository methods for batch create and paged subject list.
  The table includes the reserved `deleted_at` soft-delete column and an
  `(enterprise_id, subject_employee_id, created_at desc)` index.
- Moved the employee scope predicate into `PlatformScopeService.matchesScope` and updated
  `EmployeeService` to delegate to the shared predicate, preserving the previous read/write scope
  behavior.
- Added `StatusLogService` and `StatusLogController`:
  `POST /api/platform/status-logs` requires `platform:status-log:create`, dedupes
  `subjectEmployeeIds`, validates every subject with `profile` write scope, and fails the entire
  batch as 404 without writing if any subject is missing, cross-tenant, or out of scope.
- Added `GET /api/platform/employees/:id/status-logs` through `EmployeeController`, requiring
  `platform:employee:view` plus `profile` read-scope visibility on the target employee.
- Added audit for successful and rejected create attempts. Success metadata records only
  `subjectEmployeeIds`, `subjectCount`, and `contentLength`; rejected batches omit concrete subject
  ids. The service does not inject an event bus and does not publish notifications.
- Added `platform:status-log:create` to the platform manifest so seed grants it through the existing
  active-manifest permission pipeline.

Validation:

- TDD red / green:
  - Before implementation, the new status-log service spec failed because
    `PlatformScopeService.matchesScope` did not exist and `StatusLogService` was missing.
  - Before implementation, the platform e2e status-log endpoint returned 404 for
    `/api/platform/status-logs` instead of the expected auth / permission behavior.
  - After implementation, targeted service + scope + employee service tests passed:
    3 files / 27 tests.
  - After adding DTO whitespace validation and auth repository mock parity, targeted tests passed:
    4 files / 48 tests.
- Primed-graph boundary lint:
  - `pnpm exec nx graph --file=tmp-graph.json`: pass; temporary graph file removed.
  - `pnpm exec nx run @work/platform-api:lint`: pass with existing non-null assertion warnings;
    no errors. The only new test warning found during development was removed.
  - `pnpm exec nx run @work/platform-contract:lint`: pass.
- `NODE_ENV=test pnpm verify`: pass.
  - `lint`: pass across 27 of 28 workspace projects, warnings only from existing non-null /
    unused-placeholder patterns.
  - `typecheck`: pass across 27 of 28 workspace projects.
  - `test`: pass.
    - Unit: 41 files passed / 5 Postgres-gated files skipped; 205 tests passed / 35 skipped.
    - Web: 33 files / 91 tests passed.
  - `test:e2e`: pass, 7 files / 49 tests. Includes the new platform e2e assertion for
    create/list status logs, no-token 401, no-permission 403, out-of-scope batch rejection,
    out-of-scope read 404, DTO validation, and all-or-nothing no-write behavior.
  - `build`: pass across 27 of 28 workspace projects. Vite emitted the existing workbench-shell
    large chunk warning.
- `NODE_ENV=test pnpm test:e2e`: pass when re-run independently, 7 files / 49 tests. This was used
  to verify a transient `ERR_IPC_CHANNEL_CLOSED` seen in one earlier full `verify` attempt was a
  Vitest worker IPC transient rather than an assertion failure; the subsequent full `verify` passed.
- `pnpm db:generate`: command completed and detected 15 platform tables including `status_logs`.
  As in earlier hand-written platform migrations, Drizzle generated a full snapshot migration/meta
  because this repository does not commit Drizzle meta history. The generated
  `0000_large_madame_hydra.sql` and `meta/` directory were deleted; only the hand-written
  `0003_m8_status_logs.sql` remains in the PR.
- Postgres-gated verification:
  - Local Docker was unavailable (`dockerDesktopLinuxEngine` pipe missing).
  - Direct `db:setup` against `postgresql://work:work@localhost:5432/work_platform` failed at the
    first platform migration with `ECONNREFUSED` for `::1:5432` and `127.0.0.1:5432`.
  - Therefore `verify:full` / `test:db` / `test:e2e:postgres` could not run locally. Quick-path unit
    output explicitly shows the Postgres-gated files skipped, including
    `apps/platform-api/src/repositories/postgres-platform.repository.integration.spec.ts`
    (17 skipped). CI or a local Postgres bring-up must cover this gated path before release.

Repository / e2e assertions:

- Memory repository and platform e2e prove the HTTP behavior:
  - admin can batch create a near-activity note for two subjects and read the note from each
    subject timeline.
  - a role without `platform:status-log:create` gets 403 on create.
  - a department-scoped actor cannot create a batch containing an out-of-scope subject; the entire
    request returns 404 and no in-scope partial row is written.
  - a department-scoped actor cannot read an out-of-scope subject's timeline; the target is treated
    as not found.
  - invalid body shapes, too many subject ids, and whitespace-only content are rejected.
- PostgreSQL integration spec was added for the gated path and asserts table / index presence,
  batch insert ordering by `created_at DESC`, and `deleted_at IS NULL` filtering once
  `RUN_POSTGRES_INTEGRATION=true` is available.

Security / §16:

- `docs/security-baseline.md §5.3` already contains the M8 rule that near-activity batch writes
  use `profile` write scope and validate every subject. This slice implements that existing rule;
  it does not change the data-scope model, token/session/auth rules, RBAC semantics, or sensitive
  data classifications. No baseline change or ADR is required.
- Security-sensitive implementation points ready for independent review:
  enterprise and author ids come only from `currentUser`; cross-tenant / out-of-scope / missing
  subjects return 404; failure audit omits concrete subject ids; success audit omits the content
  body; status logs do not emit events or notification triggers.
- `security-reviewer`: pass, 0 Blocking / 0 Major / 0 Minor. Reviewer confirmed guard wiring,
  currentUser-derived tenant/scope isolation, all-or-nothing validation before insert, DTO and
  pagination bounds, audit minimization, parameterized repository queries, memory/postgres parity,
  and absence of status-log event/notification triggers.

Review-fix follow-up:

- Fixed PR review findings before merge:
  - Status-log subject id validation now accepts any repository-compatible UUID-shaped employee id,
    not v4-only ids, matching the existing `findEmployeeById` guard and seeded deterministic ids.
  - Batch create authorization now fetches subject employees once via `findEmployeesByIds`, then
    validates enterprise and `profile` scope per subject before any insert. Missing, cross-tenant,
    or out-of-scope subjects still reject the entire batch as 404 and do not reveal which subject
    failed.
  - Status-log listing now orders by `created_at DESC, id DESC` in both memory and PostgreSQL, so
    same-timestamp rows page deterministically without duplicates or gaps.
  - PostgreSQL status-log list now uses one query round-trip for page rows and total count.
  - Rejected-create failure audit is best-effort and no longer masks the business 404 if audit
    storage is unavailable; metadata remains limited to `subjectCount` and `reason`.
- Added regression coverage:
  - e2e creates and reads a status log for a valid non-v4 deterministic employee id.
  - service spec asserts create authorization calls `findEmployeesByIds` exactly once and rejects
    missing / out-of-scope batches without partial writes.
  - memory store and PostgreSQL-gated repository specs assert same-timestamp paging by id
    tiebreaker.
  - service spec asserts audit storage failure does not mask rejected-batch 404.
- Review-fix validation:
  - Targeted unit regression:
    `NODE_ENV=test pnpm exec vitest run apps/platform-api/src/status-log/status-log.service.spec.ts apps/platform-api/src/store/platform-memory.store.spec.ts apps/platform-api/src/auth/auth.service.spec.ts --config vitest.config.mts`
    passed, 3 files / 42 tests.
  - Targeted e2e regression:
    `NODE_ENV=test pnpm exec vitest run apps/platform-api/src/platform-api.e2e-spec.ts --config vitest.e2e.config.mts`
    passed, 1 file / 32 tests.
  - `NODE_ENV=test pnpm lint`: pass across 27 of 28 workspace projects; warnings only from
    existing non-null / unused-placeholder patterns.
  - `NODE_ENV=test pnpm typecheck`: pass across 27 of 28 workspace projects.
  - `NODE_ENV=test pnpm test`: pass.
    - Unit: 41 files passed / 5 Postgres-gated files skipped; 208 tests passed / 35 skipped.
    - Web: 33 files / 91 tests passed.
  - `NODE_ENV=test pnpm test:e2e`: pass, 7 files / 49 tests.
  - `NODE_ENV=test pnpm build`: pass across 27 of 28 workspace projects. Vite emitted the existing
    workbench-shell large chunk warning.
  - `pnpm db:generate`: exited 0, but because this repository does not commit Drizzle meta history
    for hand-written platform migrations, it generated a full snapshot migration
    `0000_previous_tomas.sql` and `meta/`. These generated artifacts were deleted and are not
    committed; this review fix contains no schema change.
  - Local Docker / Postgres remained unavailable (`dockerDesktopLinuxEngine` pipe missing), so
    `verify:full` and the updated PostgreSQL-gated repository assertions did not run locally.
  - `security-reviewer` second pass for diff `df6f6d15..b3d3345`: pass, 0 Blocking / 0 Major /
    0 Minor. Reviewer checked DTO malformed-id rejection, batch-fetch authorization, minimal
    best-effort failure audit, tenant-scoped list query, and stable paging. Reviewer reran targeted
    status-log unit coverage (21 tests), platform e2e (32 tests), and `git diff --check`; Postgres
    gated tests were not run by the reviewer and remain the CI/local-Postgres follow-up above.

Ordering / index follow-up:

- Aligned memory status-log sorting with PostgreSQL bytewise ordering by replacing `localeCompare`
  with plain `<` / `>` comparison for `createdAt DESC, id DESC`.
- Aligned `status_logs_subject_idx` in both Drizzle schema and hand-written migration with the
  query order: `(enterprise_id, subject_employee_id, created_at DESC, id DESC)`.
- Added regressions:
  - memory store same-timestamp rows with locale-sensitive ids sort by bytewise id descending.
  - platform schema spec asserts the hand-written migration keeps the status-log subject index
    aligned with stable paging order.
  - PostgreSQL-gated repository spec now checks the index definition includes
    `created_at DESC, id DESC`.
- TDD red / green:
  - Before implementation, `platform-memory.store.spec.ts` failed the bytewise tiebreaker test.
  - Before implementation, `platform.schema.spec.ts` failed because the migration index lacked
    `id DESC`.
  - After implementation, targeted
    `NODE_ENV=test pnpm exec vitest run apps/platform-api/src/store/platform-memory.store.spec.ts apps/platform-api/src/db/schema/platform.schema.spec.ts --config vitest.config.mts`
    passed, 2 files / 16 tests.
- Full validation for this follow-up:
  - `NODE_ENV=test pnpm lint`: pass across 27 of 28 workspace projects; existing warnings only.
  - `NODE_ENV=test pnpm typecheck`: pass across 27 of 28 workspace projects.
  - `NODE_ENV=test pnpm test`: initially failed in the web phase on local Node 25 with
    `window.localStorage.clear is not a function`; rerun with
    `NODE_OPTIONS=--localstorage-file=<workspace>/.ls-test` passed.
    - Unit: 41 files passed / 5 Postgres-gated files skipped; 210 tests passed / 35 skipped.
    - Web: 33 files / 91 tests passed.
  - `NODE_ENV=test pnpm test:e2e`: pass, 7 files / 49 tests.
  - `NODE_ENV=test pnpm build`: pass across 27 of 28 workspace projects. Vite emitted the existing
    workbench-shell large chunk warning.
  - `pnpm db:generate`: exited 0. Drizzle generated a full snapshot/meta because this repository
    still does not commit Drizzle meta history for hand-written platform migrations. The generated
    snapshot included the updated status-log index as `created_at DESC ... id DESC ...`; generated
    artifacts were deleted and are not committed.

Follow-up:

- M8-4b: person-page frontend timeline UI consuming `GET /api/platform/employees/:id/status-logs`.
- M8-6 / CI: run Postgres-gated `test:db` and `verify:full` with Docker/Postgres available.

## 2026-06-21

### M8-3 profile.updated Event

Change set:

- Added the producer-owned `profile.updated` event contract to `@work/platform-contract`.
  Payload is intentionally limited to `enterpriseId`, `subjectUserId`, `changedBy`, and
  `changedFields`; it contains field names only and no profile field values.
- Wired `EventBusModule` into `PlatformModule` and injected `EVENT_BUS` into
  `EmployeeService`. The single profile write seam now publishes `profile.updated` only when
  `saved.id !== currentUser.id` and `changedFields.length > 0`.
- Added best-effort publish isolation: a publish rejection is logged and does not roll back or
  fail the already-saved profile write and audit record.
- Added notification-side consumption in the existing `NotificationEventSubscriber`. The handler
  directly notifies `subjectUserId`, always sends an `in_app` notification, does not call
  `RecipientResolver`, and does not consult `trigger_config`.
- Removed the duplicate `profileUpdated` string from `@work/notification-contract`; comments now
  point to `@work/platform-contract` as the event owner and document that this is not configurable.

Validation:

- TDD red / green:
  - Before implementation, `apps/platform-api/src/users/employee.service.spec.ts` failed because
    `eventBus.publish` was not called for a third-party profile write.
  - Before implementation, `modules/notification/api/src/events/notification-event.subscriber.spec.ts`
    failed because publishing `profile.updated` produced no notification.
  - After implementation, `employee.service.spec.ts`: 1 file / 8 tests passed.
  - After implementation, `notification-event.subscriber.spec.ts`: 1 file / 5 tests passed.
  - Targeted gateway e2e `notification.e2e-spec.ts`: 1 file / 5 tests passed.
- `NODE_ENV=test pnpm lint`: pass. Plain recursive lint still prints standard Nx ProjectGraph cache
  warnings; `apps/workbench-shell/src/module-registry/load-remote-module.ts` keeps the existing
  `_descriptor` warning. No lint errors.
- Primed-graph boundary lint:
  - `pnpm exec nx graph --file=tmp-graph.json`: pass; temporary graph file removed.
  - `pnpm exec nx run @work/platform-api:lint`: pass with existing non-null assertion warnings.
  - `pnpm exec nx run @work/notification-api:lint`: pass.
  - `pnpm exec nx run @work/platform-contract:lint`: pass.
- `NODE_ENV=test pnpm typecheck`: pass across 27 of 28 workspace projects.
- `NODE_ENV=test pnpm test`: pass.
  - Unit: 45 files collected; 40 passed / 5 Postgres-gated skipped; 197 passed / 34 skipped.
  - Web: 33 files / 91 tests passed.
- `NODE_ENV=test pnpm test:e2e`: first run hit a Vitest worker IPC transient
  (`ERR_IPC_CHANNEL_CLOSED`) after passing visible assertions in the early files. Re-running the
  exact same command passed: 7 files / 48 tests passed.
- `NODE_ENV=test pnpm build`: pass across 27 of 28 workspace projects. Vite emitted the existing
  large chunk warning for the workbench shell bundle.
- `pnpm db:generate`: command completed, but Drizzle generated a full snapshot migration because
  this repository does not commit Drizzle meta history for the hand-written platform migrations.
  M8-3 has no schema changes; generated untracked migration/meta files were deleted and no schema
  diff is included in this PR.
- `verify:full` / Postgres-gated regression: not run locally because Docker Desktop daemon was not
  available (`dockerDesktopLinuxEngine` pipe missing). Unit output confirms Postgres-gated specs
  skipped under the quick path; this slice adds no Postgres-only assertions and relies on CI /
  M8-6 full verification for local Docker coverage.

EventBus singleton / e2e evidence:

- `apps/gateway-api/src/notification.e2e-spec.ts` now asserts the live path:
  admin updates another employee's profile through `/api/platform/employees/:id/profile`, then the
  subject user reads a new `sourceModule='platform'` notification via `/api/notification`.
- The same e2e asserts the negative paths: self-profile update via `/api/platform/employees/me/profile`
  does not add a notification, and an admin no-op profile update with the current value does not add
  a notification.
- Because the e2e goes through `GatewayModule` with memory drivers and no mocks, this proves
  platform's publisher and notification's subscriber share the process-level `EVENT_BUS` instance.

Security / §16:

- `docs/security-baseline.md §16` is not triggered. This slice does not change authentication,
  permission rules, data-scope semantics, token/session behavior, password handling, schema, or
  sensitive-field definitions. The new cross-module event carries only ids plus field names and no
  profile values, so no baseline or ADR update is required.
- `security-reviewer`: pass, 0 Blocking / 0 Major / 0 Minor. Reviewer confirmed payload privacy,
  publish condition, publish failure isolation, direct subject-only notification, handler isolation,
  and no security-baseline update requirement.
- `code-simplifier`: no production-code simplification recommended; one test-only helper was applied
  to remove repeated company-scope fixtures.

Follow-up:

- M8-4 remains the next slice: `platform.status_logs` and near-activity recording. Per the RFC and
  notification contract comments, status/activity notes must not notify the subject unless the
  product decision changes.

## 2026-06-21

### M8-2b First-Login Wizard

Change set:

- Added a first-login gate in the Workbench Shell. When `currentUser.mustChangePassword` is true,
  the shell renders a forced two-step wizard instead of the workbench: change password first, then
  complete the user's own profile. Completion re-runs `bootstrap()` and enters the workbench with
  the existing session.
- Added frontend Platform API client methods for `auth/change-password`, `auth/password-policy`,
  `employees/me`, and `employees/me/profile`.
- The wizard uses the shared `@work/ui` `Modal` without changing the shared Modal component. The
  wizard passes a no-op `onClose`, so Escape and scrim clicks do not close it; an explicit
  "退出登录" action remains available as the escape path.
- Self-profile submission sends only the narrow allowed fields. `name` and `mobile` are always sent
  as strings after client-side validation; `title` and `email` preserve the tri-state semantics
  (`undefined` keep / `null` clear / string set). Management fields such as `departmentId`, `status`,
  and `roleIds` are never sent.

Design fidelity / review follow-up:

- Added the missing `--font-size-16` token to `packages/ui/src/styles/tokens.css` for the modal
  step title, matching the handoff modal title size.
- Aligned `.first-login__step-icon` with the centered modal icon reference: 32px via
  `--control-height-md`, circular via `--r-full`, and retained the 18px SVG size.
- Added explicit `.first-login__step h3 { font-weight: 600; }` to avoid falling back to browser
  default 700.
- Kept shared `@work/ui` Modal styling unchanged. Shared Modal fidelity follow-up remains tracked
  in `docs/foundation-progress.md §7.2` and `docs/design/ui-fidelity-gap-modal.md`.

Test / review hardening:

- Replaced slow first-login test input chains (`userEvent.type` / `userEvent.clear`) with synchronous
  `fireEvent.change` through a small `setFieldValue` helper. This preserves the controlled-input
  assertions while avoiding full-web-suite timeouts.
- Removed the temporary 15s timeouts from the first-login tests; the full web suite now passes with
  default test timeouts.

Validation:

- `NODE_ENV=test pnpm lint`: pass. Plain recursive lint still prints standard Nx ProjectGraph cache
  warnings; `apps/workbench-shell/src/module-registry/load-remote-module.ts` has the existing
  `_descriptor` warning. No lint errors.
- `NODE_ENV=test pnpm typecheck`: pass across 27 of 28 workspace projects.
- `NODE_ENV=test pnpm test`: pass.
  - Unit: 45 files collected; 40 passed / 5 Postgres-gated skipped; 192 passed / 34 skipped.
  - Web: 33 files / 91 tests passed.
- `NODE_ENV=test pnpm test:e2e`: pass; 7 files / 47 tests passed.
- `NODE_ENV=test pnpm build`: pass across 27 of 28 workspace projects. Vite emitted the existing
  large chunk warning for the workbench shell bundle.
- Design gate self-check: non-token source has no hard-coded hex; touched first-login code has no
  emoji placeholders; key first-login copy is asserted in `FirstLoginWizard.spec.tsx`; spacing,
  radius, font size, and icon dimensions use tokens.

Follow-up:

- Shared `@work/ui` Modal fidelity is intentionally deferred to the tracked Modal follow-up.
- M8-3 `profile.updated` event remains the next backend integration point from the M8 profile seam.

## 2026-06-19

### M8-2a Profile Read-Write Backend

Change set:

- Added Platform employee profile read/write endpoints:
  - `GET /api/platform/employees/me` and `PUT /api/platform/employees/me/profile` require only login state.
  - `GET /api/platform/employees/:id` requires `platform:employee:view` and applies `profile` data scope.
  - `PUT /api/platform/employees/:id/profile` requires `platform:employee:manage` and applies `profile` data scope as write authorization.
- Added `UpdateMyProfileInput` / `UpdateEmployeeProfileInput` contracts and DTOs. The self DTO only allows
  `name`, `title`, `mobile`, and `email`; management profile writes additionally allow `departmentId`.
- Removed client-supplied `enterpriseId` from `CreateEmployeeDto`; employee creation now derives tenant from
  `request.currentUser.enterpriseId` and rejects body `enterpriseId`.
- Added single write seam `EmployeeService.updateEmployeeProfile`, value-based tri-state merge
  (`undefined` keep / `null` clear / value set), success/failure audit, and an M8-3 comment seam for
  future `profile.updated` publication. This slice intentionally does not publish `profile.updated`.
- Added `platform.employees.registration_status` reserved column via migration
  `0002_m8_employee_registration_status.sql` and Drizzle schema sync. The column defaults to `active`,
  has check `active | pending`, and remains outside `EmployeeDto`, write DTOs, HTTP responses, and
  repository update SET lists.

Validation-exposed fixes:

1. Existing employee creation DTO still trusted client shape by requiring/accepting `enterpriseId`.
   M8-2a tightened it to the current tenant invariant and updated all affected e2e fixtures to omit the
   field; a new e2e assertion verifies body `enterpriseId` is rejected with 400.

Security / §16:

- This slice triggers `docs/security-baseline.md §16` because `profile` data scope is now used for write
  authorization, not just read filtering. The same change updates `docs/security-baseline.md §5.3` to state
  that data scope governs both read filtering and write authorization.
- ADR assessment: no new ADR. The data type set, scope kind set, and widest-scope algorithm are unchanged;
  this is an application of the existing M5 model to profile writes.
- Security-reviewer: pass, 0 Blocking / 0 Major / 0 Minor. Reviewer confirmed `profile` write scope,
  self DTO narrowing, single write seam, tenant-derived employee creation, `registration_status` non-exposure,
  audit coverage, and §16 baseline update; no ADR required.

Validation:

- `pnpm install`: pass; lockfile unchanged.
- Targeted red / green:
  - Before implementation, `apps/platform-api/src/users/employee.service.spec.ts` failed 5/5 because
    `getEmployeeById`, `getMyProfile`, and `updateEmployeeProfile` did not exist.
  - Before implementation, targeted platform e2e failed because employee creation still required
    `enterpriseId` and `/employees/me` was not registered.
  - After implementation, `employee.service.spec.ts`: 1 file / 5 tests passed.
  - After implementation, targeted platform profile/tenant e2e: 1 file / 2 selected tests passed.
- `NODE_ENV=test pnpm lint`: pass; standard Nx graph-cache warnings observed in plain recursive lint.
- `NODE_ENV=test pnpm typecheck`: pass.
- `NODE_ENV=test pnpm test`: pass.
  - Unit: 44 files collected; 39 passed / 5 Postgres-gated skipped; 191 passed / 34 skipped.
  - Web: 32 files / 81 tests passed.
- `NODE_ENV=test pnpm test:e2e`: pass; 7 files / 47 tests passed.
- `NODE_ENV=test pnpm build`: pass.
- `pnpm db:generate`: pass, but Drizzle generated a full snapshot migration (`0000_legal_whizzer.sql`) plus
  `meta/` because no Drizzle meta history is committed for the hand-written platform migrations. The generated
  snapshot was inspected, treated as an expected generator artifact rather than the authoritative migration, and
  removed. The committed migration remains the hand-written idempotent
  `0002_m8_employee_registration_status.sql`.
- Postgres setup:
  - `NODE_ENV=test DATABASE_URL=postgresql://work:work@localhost:5432/work_platform RUN_POSTGRES_INTEGRATION=true RUN_POSTGRES_E2E=true PLATFORM_REPOSITORY_DRIVER=postgres PLATFORM_BOOTSTRAP_ADMIN_PASSWORD=admin123 pnpm db:setup`: pass.
  - `db:migrate` applied `0002_m8_employee_registration_status.sql`; seed completed with `permissionCount=21`.
- `NODE_ENV=test ... pnpm verify:full`: pass.
  - `verify` reran lint, typecheck, test, test:e2e, and build successfully.
  - `test:db`: 5 files / 34 tests passed; no Postgres-gated skip. `postgres-platform.repository.integration.spec.ts`
    covered `registration_status` default `active`, check rejection for invalid values, no exposure on returned
    `EmployeeDto`, and repository update preserving the reserved column.
  - `test:e2e:postgres`: 3 files / 14 tests passed; no Postgres-gated skip.
- Security-reviewer: pass, 0 Blocking / 0 Major / 0 Minor.

Follow-up:

- M8-2b first-login guide.
- M8-3 `profile.updated` event from the single profile write seam.

### M8-1 Department Management

Change set:

- Added tenant-scoped department management to Platform Core:
  - `GET /api/platform/departments` now lists only the authenticated tenant.
  - `POST /api/platform/departments` derives `enterpriseId` from `request.currentUser.enterpriseId`; the
    request body is no longer trusted for tenant selection.
  - `PUT /api/platform/departments/:id` supports rename, move, manager assignment / clearing, and sort
    order updates.
  - `DELETE /api/platform/departments/:id` soft-deletes only empty departments and returns
    `PLATFORM_DEPARTMENT_NOT_EMPTY` when active employees or active child departments still reference it.
- Added repository parity across PostgreSQL and memory implementations for department update, soft delete,
  active employee counts, active child checks, and cycle-check descendant traversal.
- Preserved the existing active-only data-scope descendant traversal by adding a separate
  `listDescendantDepartmentIdsForCycleCheck` path for move validation.
- Added the Platform Web organization page under the existing `/platform/org` route: real department /
  employee loading, create / edit / delete flows, permission-aware controls, and backend error display.
- Updated Platform Core / architecture docs to state that organization data is owned by Platform Core and
  business modules must not maintain their own organization tree.

Validation-exposed fixes:

1. Security-reviewer first pass found that `CreateDepartmentDto` still required client-supplied
   `enterpriseId`. Fixed by removing `enterpriseId` from the DTO, deriving it in
   `DepartmentController.createDepartment`, and adding e2e coverage for both "no body enterpriseId"
   success and "body enterpriseId is rejected" failure.
2. Security-reviewer first pass found that `UpdateDepartmentDto` accepted `null` for `name` and
   `sortOrder`. Fixed by treating only `undefined` as omitted for those fields; `parentId` and
   `managerUserId` intentionally still accept explicit `null` for clearing. E2E now rejects
   `name: null` and `sortOrder: null` with 400.
3. Removed the temporary Nx graph output artifact generated during boundary lint verification.
4. Post-review Minor: `UpdateDepartmentDto.name` now mirrors create validation and rejects the empty string.
   Added an e2e assertion for `{ name: '' } -> 400`.
5. PR review follow-up: department soft delete now uses a repository-level atomic occupancy guard. The
   PostgreSQL implementation locks department references with a transaction-scoped advisory lock across
   child department creation, employee creation, and soft delete; the soft delete statement also requires
   no active employees and no active child departments. If a race is detected after service prechecks,
   the API returns `PLATFORM_DEPARTMENT_NOT_EMPTY` instead of deleting or misreporting 404. The memory
   repository mirrors the guarded soft-delete result.
6. PR review follow-up: the organization page parent selector now offers only top-level departments, so
   the two-level UI cannot create hidden third-level departments.
7. PR scanner follow-up: GitGuardian flagged fixed test password literals in this PR. They were test
   fixtures, not production secrets, but the new / changed tests now use `TEST_INITIAL_SECRET` constants
   instead of inline credential-like literals to reduce false-positive noise.

Command matrix:

- `pnpm install`: pass; lockfile updated for `modules/platform/web` consuming `@work/ui`.
- Targeted unit and API client tests:
  - `npx vitest run --config vitest.config.mts apps/platform-api/src/org/org.service.spec.ts apps/platform-api/src/store/platform-memory.store.spec.ts modules/platform/web/src/api/platform-roles-api-client.spec.ts`: pass, 3 files / 26 tests.
  - `NODE_ENV=test npx vitest run --config vitest.web.config.mts modules/platform/web/src/pages/OrganizationPage.spec.tsx`: pass, 1 file / 4 tests.
  - `NODE_ENV=test npx vitest run --config vitest.e2e.config.mts apps/platform-api/src/platform-api.e2e-spec.ts`: pass, 29 tests.
- `NODE_ENV=test pnpm verify`: pass.
  - `lint`: pass with existing warnings only (`im-adapter-api` unused args, `platform-api` existing
    role / employee controller non-null assertions, `workbench-shell/load-remote-module.ts`
    `_descriptor`); 0 errors.
  - `typecheck`: pass.
  - `test`: unit 38 passed / 5 skipped files, 186 passed / 33 skipped tests. PostgreSQL-gated tests
    skipped because `RUN_POSTGRES_INTEGRATION` was unset in the fast path.
  - `test:web`: pass, 29 files / 75 tests.
  - `test:e2e`: pass, 7 files / 45 tests.
  - `build`: pass.
- Post-review targeted regression:
  - `NODE_ENV=test npx vitest run --config vitest.e2e.config.mts apps/platform-api/src/platform-api.e2e-spec.ts`:
    pass, 1 file / 29 tests.
- PR review targeted regressions:
  - `NODE_ENV=test npx vitest run --config vitest.config.mts apps/platform-api/src/org/org.service.spec.ts apps/platform-api/src/store/platform-memory.store.spec.ts modules/platform/web/src/api/platform-roles-api-client.spec.ts`:
    pass, 3 files / 27 tests.
  - `NODE_ENV=test npx vitest run --config vitest.web.config.mts modules/platform/web/src/pages/OrganizationPage.spec.tsx`:
    pass, 1 file / 4 tests.
  - `NODE_ENV=test RUN_POSTGRES_INTEGRATION=true DATABASE_URL=postgresql://work:work@localhost:5432/work_platform npx vitest run --config vitest.config.mts apps/platform-api/src/repositories/postgres-platform.repository.integration.spec.ts`:
    pass, 1 file / 15 tests.
- Local Docker PostgreSQL full path:
  - `pnpm db:setup`: pass; seed reported `permissionCount: 21`.
  - `NODE_ENV=test RUN_POSTGRES_INTEGRATION=true RUN_POSTGRES_E2E=true PLATFORM_REPOSITORY_DRIVER=postgres PLATFORM_BOOTSTRAP_ADMIN_PASSWORD=admin123 pnpm verify:full`: pass.
  - `verify` portion under PostgreSQL env: unit 43 files / 218 tests, web 29 files / 75 tests,
    e2e 7 files / 45 tests.
  - `test:db`: pass, 5 files / 33 tests. `postgres-platform.repository.integration.spec.ts` ran
    15 tests, including department update / soft delete / occupancy and cycle traversal coverage.
  - `test:e2e:postgres`: pass, 3 files / 14 tests.
- Primed graph module-boundary lint:
  - `pnpm exec nx graph --file=.tmp-m8-1-graph.json`: pass; temporary graph file removed afterwards.
  - `pnpm exec nx run @work/platform-web:lint`: pass.
  - `pnpm exec nx run @work/workbench-shell:lint`: pass with the existing `_descriptor` warning only.
- Changed-file UI gate scan:
  - `modules/platform/web/src/pages/OrganizationPage.tsx`, its spec, the platform API client files, and
    the M8 organization styles in `apps/workbench-shell/src/styles.css` contain no hardcoded hex colors or
    emoji placeholders.

Security review:

- First independent `security-reviewer` pass: Changes requested. The two Major findings are listed in
  "Validation-exposed fixes" above and were fixed with regression coverage.
- Second independent `security-reviewer` pass: pass; no Blocking, Major, or Minor findings. The review
  confirmed tenant derivation from `request.currentUser.enterpriseId`, repository-level enterprise
  predicates, cross-tenant NotFound behavior, active-only delete occupancy checks, unchanged data-scope
  descendant traversal, and `platform:org:view/manage` guard wiring.

Follow-up:

- M8-2a profile read / write backend.
- Existing employee `updateStatus(:id/status)` and `resetPassword(:id/password)` bare-id tenant follow-up
  remains outside M8-1 and should be handled in the dedicated M8 personnel / organization security work.

### UI Foundation Fidelity Slice (UI-1 → UI-2/UI-3 → UI-4 + fidelity gate)

Implements the design handoff (`docs/design/ui-handoff/design/{企业工作台设计规范,工作台}.html`)
against the task package `docs/tasks/ui-foundation-fidelity.md` and the gap clearance list
`docs/design/ui-fidelity-gap-foundation.md`. Frontend/shell only — no backend, no auth/scope/audit,
no migrations, no design-source edits. Not security-sensitive (security-reviewer not triggered).

Change set:

- **UI-1 component library (`packages/ui`)** — added a token-only line-icon set `Icon`
  (SVG paths lifted verbatim from the handoff; replaces emoji/first-letter placeholders), `Card`
  (`.card`/`.card-head`/`.card-body`), `StatCard` (`.stat` overview metric), and reusable
  `.work-icon-square` / `.work-quick-grid` / `.work-feed` CSS. Upgraded `Checkbox` to the design's
  custom-drawn control (`.checkbox.on` blue fill + white check SVG, native input visually hidden for
  accessibility). Fixed `InputProps` so `prefix` accepts a `ReactNode` (was widened to `string` by the
  HTML global `prefix` attribute), enabling SVG affixes. Added `--font-size-30` token. New web specs:
  `Icon`, `Card`, `StatCard`.
- **UI-2 login (`LoginView`)** — L-1..L-8 cleared: `工` brand mark, subtitle「企业内网账号统一登录入口」,
  line-SVG user/lock prefixes, placeholder「请输入工号或邮箱」/「请输入密码」, default-checked「记住登录」,
  primary button「登 录」, hint「登录即代表同意《内网使用规范》与《安全协议》」, and the `admin` default
  value cleared so the placeholder shows. Real login submit unchanged.
- **UI-3 app shell** — `工` + 「内网工作台」brand; all emoji (`☰`/`⌕`/`🔔`, nav first-letters) replaced
  with line SVGs; topbar help icon added (S-8); sidebar nav unread badge bound to real unread for
  messaging modules (S-3, no fabricated count); sidebar second line shows role then department fallback
  (S-5); search placeholder「搜索应用、文档、成员」(S-7). Breadcrumb / global-search shell / bell real
  unread / manifest-driven groups preserved (regression-kept, S-4/S-6).
- **UI-4 workbench home** — re-skinned with `StatCard` / `Card` / `work-quick-grid` visuals. Real data
  and honest placeholders all preserved: real unread stat + latest-notifications list; 待我审批 (M11) /
  我的待办 (vNext) / 在岗成员 kept as honest "数据待接入" placeholders; 待处理事项 + 系统动态 EmptyState
  kept. No fictional app-list / work-order / demo numbers introduced (L2 boundary). 新建申请 made a
  disabled, honestly-labelled "（M11 待接入）" button rather than a dead clickable one.

Fidelity gate (this slice establishes it; see `docs/development-workflow.md` §7):

- A1 zero hardcoded hex: `grep '#[0-9a-fA-F]{3,6}'` over `apps/workbench-shell/src/**` = 0;
  over `packages/ui/src/**` = 0 outside `tokens.css` (the single source of truth).
- A2 zero emoji-as-icon: grep of the emoji code points used previously = 0 in both trees.
- A3 exact copy: asserted verbatim in `App.spec.tsx` (logo `工`, subtitle, account placeholder, hint,
  default-checked remember, button「登 录」).
- A4 token-only spacing/radius/shadow/font: all new CSS uses `--sp-*`/`--r-*`/`--shadow-*` (with
  `calc(token …)` to hit off-grid design pixels, matching the existing repo precedent) and `--font-size-*`.
- A5 real wiring / honest placeholders preserved: asserted by the existing App.spec real-data tests
  (real unread = 3, latest notification rendered, fabricated 12/9/5/231 absent, `数据待接入` present).
- B class (visual side-by-side) handed to the independent reviewer.

Command matrix:

- `pnpm install --frozen-lockfile`: pass (lockfile unchanged; no new deps).
- `NODE_ENV=test pnpm verify`: pass (`VERIFY_EXIT=0`).
  - `lint`: pass, 0 errors (pre-existing `workbench-shell/load-remote-module.ts` unused `_descriptor`
    warning only).
  - `typecheck`: pass across all 28 projects.
  - `test`: pass — web jsdom suite incl. the 3 new `@work/ui` specs and the updated `App.spec.tsx`
    (10 shell tests), unit suite green.
  - `test:e2e`: pass.
  - `build`: pass; `workbench-shell` vite production build OK (CSS 29.07 kB / 5.55 kB gzip).
- Local environment note (not a code issue): this box runs **Node v25**, whose now-global
  `localStorage` shadows jsdom's and is a non-functional stub unless a valid `--localstorage-file` is
  given; `App.spec`'s `beforeEach` `localStorage.clear()` then throws. CI runs Node 22 LTS (no such
  global) and is unaffected. Locally the web suite was run with
  `NODE_OPTIONS=--localstorage-file=$(mktemp -u …)` to validate; the workaround is local-only and not
  committed.
- Not run (out of slice scope, frontend/shell only): `verify:full`, `db:setup`, `docker:build`.

### UI Foundation Fidelity — visual (B-class) review pass + structural fixes

After the A-class gate, ran a screenshot-based side-by-side against the design prototype (the B-class
review the gate calls for). Method (kept as a reusable regression harness):

- Render the prototype `docs/design/ui-handoff/design/工作台.html` headlessly (system Chrome) at 1440×900
  as the golden reference; screenshot the running shell (login / workbench / collapsed sidebar) at the
  same viewport via a throwaway puppeteer-core script (token injected into `localStorage`), then diff
  region by region. (Local-only harness under `.tmp/shots`, not committed.)

Deltas found by the visual diff and fixed (all in `apps/workbench-shell`, plus the shared scrollbar in
`packages/ui`):

- **Fixed app frame + inner scroll**: `.app-shell` was `min-height:100vh` (whole page scrolled, sidebar
  scrolled away). Now `height:100vh; overflow:hidden` with `min-height:0` on side/nav/main/content so only
  the content (and nav list if needed) scrolls — matches prototype `.app{height:100vh;overflow:hidden}`.
- **Custom thin scrollbar**: added the prototype's global `::-webkit-scrollbar` (token `--scrollbar-thumb`).
- **Two-level sidebar**: flat module menus now group under real module section titles (平台管理 / 在位管理 /
  通知中心) instead of one English module-code header per item; added the leading 工作台 home entry; brand
  bottom divider; tightened group/item spacing to the prototype's flex layout.
- **Per-menu icons + colours**: distinct line icon and quick-tile colour per menu (was one gear / one tone
  per module).
- **Header**: replaced the spec-demo 刷新/新建申请 buttons with the real `工作台.html` live clock + date
  widget (`13:05 / 6 月 19 日 星期五`); breadcrumb now `工作台 / 概览` (was duplicated); honest real-unread
  subtitle.
- **Content width**: added the prototype's `max-width:1180px` centered wrapper (`--shell-home-max-width`)
  and corrected the two-column ratio to `1.5fr / 1fr`; fixed dead responsive selectors so the grid
  collapses on narrow viewports.

Independent sub-agent visual audit: **PASS, no blocking, no gate violations** (A1 hex / A2 emoji / A4
token-only re-confirmed clean). Re-ran `NODE_ENV=test pnpm verify` → pass (`VERIFY_EXIT=0`); web suite
incl. updated `App.spec.tsx` green. Known intentional deltas vs the prototype remain by agreement (real
data + honest "待接入"/EmptyState placeholders, real module section names, no fictional menus, no 👋).
Folding standalone presence into 组织成员 per the prototype is M9 (在位状态 v2), out of this slice.

### UI Foundation Fidelity — interactive-state review + login error fix

Extended the visual review to interactive states (the prior screenshot pass only covered default/static
states). Drove the running shell through each state via the puppeteer harness and screenshotted:
login error / search popover / notification dropdown / avatar menu / help toast / collapsed sidebar. All
behave and render faithfully (honest placeholders preserved; help uses the shared `@work/ui` Toast,
top-center, matching the prototype `.toast`).

One real bug found and fixed — **login error message widened the card**: a long error grew `.login-card`
from 380px to 744px (measured). Root cause: `--shell-login-card-width` was defined only on `.app-shell`,
but `LoginView` renders outside `.app-shell`, so `width: min(100%, var(--shell-login-card-width))`
resolved to an invalid value and was dropped — the card had no width cap (it only _looked_ ~380px because
the form content happened to be that wide). Fix in `apps/workbench-shell/src/styles.css`: scope
`--shell-login-card-width` to `.login-page`, add `min-width:0` + `grid-template-columns:minmax(0,1fr)` to
`.login-card`, and `overflow-wrap:anywhere` to the error box. Verified: card holds 380px and the error
wraps at any message length. `NODE_ENV=test pnpm verify` → pass (`VERIFY_EXIT=0`).

Lesson folded into the gate: design-fidelity review must cover **interactive states** (error / hover /
open-popover / loading / empty-vs-data), not just default screenshots.

## 2026-06-17

### M7-5 Notification & Scheduler Delivery Verification

Change set:

- Ran the M7 notification + scheduler delivery gate over the completed M7-1 through M7-4b stack.
- Fixed three validation-exposed regressions:
  - `PostgresNotificationRepository` integration tests now reset default trigger/schedule rows before each
    case and again at suite shutdown. `verify:full` runs the same env-gated spec once during `pnpm test`
    and again during `pnpm test:db`; without isolation, the first run's intentional upsert mutations made
    the second run fail against preserved admin-edit semantics.
  - `platform-api`, `im-adapter-api`, and `realtime-gateway` `start:prod` scripts now pass
    `--tsconfig ../../tsconfig.base.json` to `tsx`, matching `gateway-api`. The production compose bring-up
    exposed that these Nest services otherwise failed in-container on decorator transforms. A PR review
    then exposed that `im-adapter-api` still relies on emitted constructor metadata, so
    `emitDecoratorMetadata` is now set in the shared base config used by the production `tsx` path, and the
    IM adapter controllers now use explicit `@Inject(OpenImProviderService)` like the rest of the Nest code.
  - `files-upload.postgres.e2e-spec.ts` now sets `PLATFORM_BOOTSTRAP_RESET_ADMIN_PASSWORD=true` for its
    suite-local `db:setup`. The full Postgres e2e chain runs after the platform Postgres suite, which
    intentionally changes the seeded admin password; resetting the test admin password keeps the later
    upload suite isolated without changing production seed semantics.
- Updated `docs/foundation-progress.md` to mark M7 Done and point the next slice at M8.
- Confirmed `docs/architecture.md`, `docs/deployment.md`, and `docs/security-baseline.md` already describe
  `modules/notification`, `db:migrate:notification`, SSE, scheduler, and the deleted `apps/notification-api`
  deployment shape accurately; no extra edits required.

Command matrix:

- `pnpm install --frozen-lockfile`: pass; workspace scope 28 projects, lockfile already current.
- `NODE_ENV=test pnpm verify`: pass.
  - `lint`: pass with existing warnings only (`im-adapter-api` unused args, `platform-api` non-null assertions,
    `workbench-shell/load-remote-module.ts` unused `_descriptor`); 0 errors.
  - `typecheck`: pass.
  - `test`: unit 42 files / 206 tests total, with fast-path Postgres-gated files skipped because
    `RUN_POSTGRES_INTEGRATION` was unset; web 28 files / 71 tests.
  - `test:e2e`: pass, 7 files / 42 tests, including notification / notification-stream / scheduler
    in-memory gateway suites.
  - `build`: pass.
- Primed graph boundary lint: pass for `@work/notification-api:lint`, `@work/notification-web:lint`, and
  `@work/gateway-api:lint` after `pnpm exec nx graph --file=tmp-m7-5-logs/nx-graph.json`.
- `pnpm db:setup` with local Docker Postgres: pass. Observed order:
  platform -> presence -> files -> forms -> notification -> seed. The notification step printed the
  `db:migrate:notification` script banner and exited 0; seed reported `permissionCount: 21`.
- `NODE_ENV=test RUN_POSTGRES_INTEGRATION=true RUN_POSTGRES_E2E=true pnpm verify:full`: pass after the
  integration-test isolation fixes.
  - `verify` portion under PG env: unit 42 files / 206 tests, web 28 files / 71 tests, e2e 7 files / 42 tests.
  - `test:db`: pass, 5 files / 31 tests. `modules/notification/api/src/db/postgres-notification.repository.integration.spec.ts`
    actually ran, 1 file / 3 tests, not skipped.
  - `test:e2e:postgres`: pass, 3 files / 14 tests. Notification live-link Postgres coverage is intentionally
    not in this suite; the three notification gateway e2e specs force the memory repository by design.
- `pnpm docker:build`: pass after the `start:prod` regression fix. Built images are platform-api,
  gateway-api, workbench-shell, realtime-gateway, and im-adapter-api; no notification-api image is produced.
- `docker compose -f infra/docker-compose.prod.yml config`: pass; no `notification-api` service,
  `depends_on: notification-api`, or `NOTIFICATION_API_URL` reference.
- `docker compose -f infra/docker-compose.prod.yml up -d` / `down`: pass after the `start:prod` fix.
  The bring-up showed `gateway-api`, `platform-api`, `im-adapter-api`, `realtime-gateway`,
  `workbench-shell`, Postgres, and Redis up. `gateway-api` logs mapped `/api/notification/stream`,
  `/api/notification/trigger-config`, and registered `notification.heartbeat` with cron `0 * * * *`.
  A stale local `infra-notification-api:latest` image and orphan container from old runs were removed with
  `docker image rm infra-notification-api:latest` and `docker compose ... down --remove-orphans`; they were
  not produced by this branch.
- PR review follow-up after moving `emitDecoratorMetadata` into `tsconfig.base.json` and adding explicit
  IM adapter controller injection:
  - `NODE_ENV=test pnpm verify`: pass. Unit 37 passed / 5 skipped files, 175 passed / 31 skipped tests;
    web 28 files / 71 tests; e2e 7 files / 42 tests; build pass.
  - `docker compose -f infra/docker-compose.prod.yml up -d`: pass. After ~30s,
    `docker compose ... ps im-adapter-api` reported `infra-im-adapter-api-1` `Up 46 seconds`, and
    `docker compose ... logs im-adapter-api` included `Nest application successfully started` plus mapped
    `/api/im-adapter/notifications/system-message` and `/api/im-adapter/webhooks/openim`.
  - `docker compose -f infra/docker-compose.prod.yml down`: pass.

Smoke results:

1. Baseline and auth: `GET /api/notification/stream` without token returned 401 from the global guard.
2. Live chain: using real HTTP against gateway + local Postgres, admin created a manager employee, a managed
   department, a subject employee, and a minimal presence role. With trigger config enabled, the subject
   posted `POST /api/presence/status-records`; manager SSE received `{ "type": "notification.created" }`
   with `content-type: text/event-stream`, and manager unread count changed 0 -> 1.
3. Receiver UI: manager browser login showed topbar bell badge `1`, workbench "未读消息" card `1`,
   "最新消息" containing the presence notification, and a bell dropdown item with the created notification.
4. Read / navigation: clicking the bell dropdown notification marked it read and navigated to
   `/presence/board`.
5. Ownership isolation: an unrelated user with the same minimal presence role did not see the manager's
   notification in `GET /api/notification`; trigger-config write as a non-admin user returned 403 and the
   non-admin shell navigation did not include "通知设置".
6. Trigger-config UI and negative proof: admin shell navigation included "通知设置"; `/notification/trigger-config`
   loaded `presence.status.changed` as enabled with `部门负责人`. Disabling the trigger by API, then creating
   another presence record, kept manager unread count at 0 and generated no notification for the disabled
   record. `platform.audit_logs` showed successful `notification.trigger-config.update` audit rows.
7. Scheduler: gateway logs during smoke and prod compose bring-up showed `notification.heartbeat` registered
   and both report reminder jobs skipped as disabled placeholders.

Fake-green review:

- Postgres-gated notification coverage was verified by file/test counts: `test:db` ran
  `PostgresNotificationRepository` 1 file / 3 tests under `RUN_POSTGRES_INTEGRATION=true`.
- Web and e2e commands were run with `NODE_ENV=test` to avoid the known local production-mode false failures
  (`React.act is not a function`, `FILE_STORAGE_LOCAL_ROOT is required in production`).
- Live-link pass was based on real source and runtime path: presence publishes `presence.status.changed`,
  the notification subscriber reads `notification.trigger_config`, `RecipientResolver` resolves the department
  manager through the platform port, `NotificationService.create()` persists the row and emits the minimal SSE
  signal, and Workbench Shell refreshes REST data only for `notification.created` while ignoring keepalive /
  unknown frames.
- Docker pass was based on actual build/compose output and image list after removing stale local artifacts:
  no current build produced a notification-api image or compose service.

Exit checklist:

- [x] `modules/notification` contract+api, `notification.*` schema/migrations, dual repository implementations,
      and `db:migrate:notification` in `db:setup`. (§18-1)
- [x] `presence.status.changed` -> department manager notification end-to-end, with in-memory e2e plus
      Postgres/gateway/browser smoke evidence. (§18-2)
- [x] SSE endpoint authenticated by the global guard, sends only the current user's stream, and frontend
      fallback polling / reconnect logic is present and tested. (§18-3)
- [x] Scheduler framework, dynamic schedule config, heartbeat placeholder, and report reminder placeholders
      are in place. (§18-4)
- [x] Platform read port security review was completed in M7-2; this slice did not touch auth/scope/audit/rbac,
      guards, data scope, token/session, or migrations, so no new security-reviewer gate was required. (§18-5)
- [x] `apps/notification-api` is deleted from git and no dev/docker/release/CODEOWNERS/CI deployment reference
      remains. (§18-6)
- [x] Frontend bell, workbench latest-message card, unread stat, SSE consumption, and trigger-config UI consume
      real notification APIs; non-notification placeholders remain intact. (§18-7)
- [x] Trigger-config write API, `notification:trigger-config:manage`, and audit were validated. (§18-8)
- [x] `pnpm verify`, `verify:full`, `docker:build`, compose config, and compose up/down passed locally. (§18-9)

Follow-up:

- M8: people / organization / profile work, including the previously tracked employee bare-id tenant-isolation
  follow-up and forms profile UI integration.

## 2026-06-16

### M7-4b Notification Frontend

Change set:

- Added `@work/http-client.stream()` for SSE over `fetch` + `ReadableStream`, reusing bearer-token
  injection, `onUnauthorized`, trace id, abort cleanup, SSE frame parsing, and keeping tokens out of URLs.
- Wired Workbench Shell notification data: topbar bell unread badge, dropdown notification list, single
  mark-read + source navigation, mark-all-read, workbench unread statistic, and latest-message card now read
  from the notification REST API.
- Added `useNotifications` for initial REST refresh, `notification.created` SSE signal debounce refresh,
  ignored keepalive / unknown events, 60s polling fallback, 5/15/30s reconnect backoff, and cleanup on unmount.
- Added `modules/notification/web` with runtime, trigger-config API client, and `TriggerConfigPage`
  for enabled toggle plus department-manager / role recipients. Registered the module in shell and added the
  notification trigger-config menu to the server-side platform manifest.
- Preserved non-notification M7/M11 placeholders: global search shell, pending items, approval / todo /
  presence placeholder stats, profile menu placeholders, system dynamics, and sidebar badge slot.

Command matrix:

- `pnpm install`: pass; workspace now includes 28 projects and `pnpm-lock.yaml` is updated for
  `@work/notification-web` / shell dependencies.
- Focused `@work/http-client.stream` unit spec: pass, 1 file / 5 tests. Covers two parsed frames,
  Authorization header, token absent from URL, close/abort without `onError`, 401 `onUnauthorized`, and
  stream read error `onError`, including cleanup of caller-provided `AbortSignal` listeners.
- Focused web specs under `NODE_ENV=test`: pass, 3 files / 16 tests
  (`use-notifications`, `App`, `TriggerConfigPage`).
- `pnpm lint`: pass. The normal recursive lint still prints the known "No cached ProjectGraph" warning where
  Nx boundary checks are skipped.
- Primed graph boundary lint: pass for `@work/http-client:lint`, `@work/notification-web:lint`, and
  `@work/workbench-shell:lint`. `@work/workbench-shell` has one existing warning in
  `load-remote-module.ts` (`_descriptor` unused), with 0 errors.
- `pnpm typecheck`: pass; includes `modules/notification/web` and `apps/workbench-shell`.
- `NODE_ENV=test pnpm test`: pass. Unit: 37 files / 175 tests, 5 Postgres-gated files skipped because
  `RUN_POSTGRES_INTEGRATION` is unset. Web: 28 files / 66 tests.
- `NODE_ENV=test pnpm test:e2e`: pass, 7 files / 42 tests.
- `pnpm build`: pass; includes the production Vite build for `apps/workbench-shell` and the lazy
  `TriggerConfigPage` chunk.
- `pnpm verify:full`: not run locally; this slice is pure frontend / http-client and does not touch DB or
  Docker deployment shape. Postgres-gated integration remains CI / Docker-host responsibility.
- `pnpm docker:build`: not required by the task package and not run; no Dockerfile / compose service shape changed.

Review follow-up on 2026-06-17:

- Stabilized `App` login callbacks with `useCallback` so `AppShell` no longer rebuilds the notification API and
  reconnects SSE during bootstrap / unrelated shell rerenders.
- Added regression coverage for one-login-one-stream behavior, notification click navigation to `/presence/board`,
  dropdown close after navigation, hidden bell badge when unread count is zero, 15s second-stage reconnect backoff,
  and optimistic rollback for failed `markRead` / `markAllRead`.
- Kept the optional `readSseBody(done:true) -> onClose` change out of this patch. It would alter the shared
  http-client / hook close semantics beyond the required review fixes; current behavior remains intentional fallback
  to polling + retry when a server / proxy closes the stream.
- Review follow-up focused command:
  `NODE_ENV=test npx vitest run --config vitest.web.config.mts apps/workbench-shell/src/app/App.spec.tsx apps/workbench-shell/src/app/use-notifications.spec.tsx`:
  pass, 2 files / 16 tests. The new stream-stability test was first observed failing against the pre-fix code
  (`stream` called twice), then passed after stabilizing callbacks.
- `NODE_ENV=test npx vitest run --config vitest.config.mts packages/http-client/src/create-http-client.spec.ts`:
  pass, 1 file / 5 tests.
- `NODE_ENV=test npx vitest run --config vitest.web.config.mts`: pass, 28 files / 71 tests. The only stderr is the
  existing React Router v7 future-flag warning.
- `pnpm lint && pnpm typecheck`: pass. Existing lint warnings remain in `apps/im-adapter-api`, `apps/platform-api`,
  and `apps/workbench-shell/src/module-registry/load-remote-module.ts`; no new lint errors.

Fake-green / environment notes:

- Web and e2e commands were run with `NODE_ENV=test` to avoid this Windows shell's `NODE_ENV=production`
  false failures (`React.act is not a function`, `FILE_STORAGE_LOCAL_ROOT` production gate).
- SSE is consumed only through `@work/http-client.stream()`; no native `EventSource`, no shell-local fetch,
  and no token-in-query path was added.

Security / scope notes:

- Non security-reviewer gate by task-package decision: this slice is frontend + shared http-client method only;
  it does not touch auth/scope/audit/rbac, backend endpoints, migrations, or permission semantics.
- Source review check: notification bell / card consume true notification APIs through
  `apps/workbench-shell/src/platform/notification-api.ts`; hard-coded prototype counts or fake notification lists
  were not introduced.
- Independent review and code-simplifier pass completed before final verification. The review found three Major
  issues and two Minor issues: fallback did not immediately REST refresh, caller `AbortSignal` listeners were not
  removed, the bell badge did not expose the visible count, background refresh promises lacked `.catch()`, and the
  related tests were too thin. All were fixed and covered by the focused specs above. Code-simplifier had no required
  changes.

Follow-up:

- M7-5 delivery verification gate for notification + scheduler. Search backend remains M7 follow-up;
  schedule-config UI remains M10.

## 2026-06-15

### M7-3 Scheduler Infrastructure

Change set:

- Added `@nestjs/schedule` and explicit `cron` dependency to `@work/notification-api`.
- Added `notification.schedule_config` migration with idempotent seed for enabled
  `notification.heartbeat` and disabled M10 placeholders `report.reminder.due` /
  `report.reminder.completed`.
- Added schedule config repository contract plus memory / Postgres implementations and
  Postgres-gated integration coverage.
- Added `SchedulerBootstrapService` using `SchedulerRegistry` + dynamic `CronJob`, reading
  cron/enabled from `schedule_config`, best-effort wrapping job handlers, and stopping/deleting
  registered jobs on module destroy.
- Added `HeartbeatJob` with in-process status for assertions and reserved no-op report reminder jobs
  with M10 comments. No HTTP endpoint, permission point, or write audit was added.

Command matrix:

- `pnpm install`: pass; workspace already up to date after scheduler dependencies were declared.
- Focused scheduler unit specs: pass, 3 files / 7 tests (`schedule_config` memory repo,
  bootstrap dynamic registration / cleanup / swallow-error behavior, heartbeat + reserved no-op jobs).
- Focused scheduler e2e: pass, 1 file / 1 test. Gateway composition registers heartbeat from the
  seeded cron `0 * * * *`, skips disabled report placeholders, and `app.close()` exits cleanly.
- Primed Nx graph boundary lint: pass for `@work/notification-api:lint` and `@work/gateway-api:lint`.
- `pnpm verify`: pass. Unit: 35 files / 163 tests, with 5 env-gated Postgres integration files skipped
  when `RUN_POSTGRES_INTEGRATION` is unset. Web: 26 files / 55 tests. E2E: 6 files / 39 tests,
  including `apps/gateway-api/src/scheduler.e2e-spec.ts`. Build passed.
- Postgres-gated `schedule_config` integration is present in
  `modules/notification/api/src/db/postgres-notification.repository.integration.spec.ts`. Local
  `verify:full` was not run because `docker ps` failed with a missing Docker Desktop Linux engine pipe,
  `Test-NetConnection localhost:5432` returned `TcpTestSucceeded: False`, and `psql` is unavailable.
  This is recorded as an environment block; the Postgres path must be covered by CI or a machine with
  PostgreSQL and `RUN_POSTGRES_INTEGRATION=true`.

Security / scope notes:

- Non security-reviewer gate by task-package decision: this slice does not touch auth/scope/audit/rbac,
  does not add HTTP endpoints, permission points, platform read ports, or sensitive fields, and only adds
  notification-owned schema plus in-process scheduling. `docs/security-baseline.md` was therefore not changed.
- `pnpm docker:build` was not run: the task package marks Docker build as non-required unless Dockerfile /
  compose deployment shape changes, and this slice changed neither.
- Post-implementation independent review found one Major: scheduler registration-time failures were logged
  and swallowed, which could let the service start without the heartbeat job. Fixed by making registration /
  config failures fail module initialization while preserving best-effort swallow behavior for job handler
  execution failures; unit coverage now asserts both paths.
- No deployment shape change: no Dockerfile / compose service changes. Deployment docs now call out
  `notification.schedule_config` migration and the single-instance scheduling boundary.

Follow-up:

- M7-4: SSE endpoint + frontend bell / workbench card. M10 owns actual report reminder business logic and
  any future schedule-config write API / audit path.

### M7-4a Notification SSE Backend

> Implemented in a prior session; this entry's command matrix was re-verified end-to-end in a follow-up session
> (evidence-based) before delivery. All conclusions below reflect actual command output in the
> `codex/m7-4a-notification-sse-backend` worktree.

Change set:

- Added `GET /api/notification/stream` on `NotificationController` with Nest `@Sse()`. The route is not
  `@Public`, has no `@RequirePermissions`, and derives the connection user only from `request.currentUser.id`.
- Added `NotificationStreamRegistry`, an in-process user connection table supporting multiple browser tabs,
  per-connection keepalive, `finalize` cleanup, and process-local fan-out. Multi-replica pub/sub remains reserved.
- Wired `NotificationService.create()` as the single generation fan-out point: after persistence, each
  recipient receives only `{ type: 'notification.created' }`; notification title/content/unread count stay REST-only.
- Added explicit `rxjs` dependency to `@work/notification-api` and registered the new stream e2e in the root
  `pnpm test:e2e` script.
- Updated architecture, deployment, security baseline, and progress docs for the SSE endpoint and M7-4a / M7-4b split.

Command matrix (re-verified in the `codex/m7-4a-notification-sse-backend` worktree; conclusions are evidence-based
from actual command output, not assumed):

- `pnpm install`: pass after declaring `rxjs`; `pnpm-lock.yaml` updated. `rxjs@7.8.x` present in
  `node_modules/.pnpm` (both 7.8.1 + 7.8.2 hoists), so the strict-hoist direct `import 'rxjs'` resolves.
- TDD red checks (prior session): new stream unit specs initially failed because stream files did not exist; new
  SSE e2e initially returned 404 for `/api/notification/stream`, then passed after implementation. The e2e binds
  `127.0.0.1` because `::1` fetch failed on this Windows host with `EACCES`.
- `pnpm lint`: **pass, 0 errors.** Only pre-existing warnings remain (im-adapter unused placeholder params,
  platform-api non-null assertions, workbench-shell `_descriptor`) — none introduced by this slice;
  `@work/notification-api` and `@work/gateway-api` lint clean.
- `pnpm typecheck`: **pass** — all 26 workspace projects compile, incl. `modules/notification/api`.
- `pnpm test:unit`: **pass — 36 files / 170 tests**, 5 env-gated Postgres integration files skipped
  (`RUN_POSTGRES_INTEGRATION` unset). Includes the 2 new stream files / 6 tests
  (`NotificationStreamRegistry` registry/keepalive/destroy + `NotificationService.create` minimal-signal fan-out,
  asserting no notification content leaks into the SSE payload).
- `pnpm test:web`: **pass — 26 files / 55 tests** (under `NODE_ENV=test`). An earlier run misreported this as a
  pre-existing `React.act is not a function` toolchain failure; the real root cause is the host shell's
  `NODE_ENV=production` (production React strips `React.act`, so any `@testing-library/react` run fails) — the same
  root cause as the `FILE_STORAGE_LOCAL_ROOT` e2e gate noted below. Re-run under `NODE_ENV=test`, the full web suite
  is green. (Any earlier `Failed to resolve import "@testing-library/react"` was a per-worktree `pnpm install`/hoist
  artifact, not a toolchain defect — the dependency resolves and the suite passes in this worktree.) This slice
  touches no frontend source, so web status is identical to main.
- `pnpm test:e2e`: **pass — 7 files / 42 tests** (incl. `apps/gateway-api/src/notification-stream.e2e-spec.ts`,
  3 tests). Covers no-token 401, `Content-Type: text/event-stream`, receiving `notification.created`,
  only-current-user delivery, and registry connection count returning to zero after HTTP disconnect.
  **Process exits cleanly in ~16s — no vitest "did not exit" hang**, confirming the per-connection keepalive timer
  is destroyed on unsubscribe (`merge(subject$, keepalive$).pipe(takeUntil(destroyed$), finalize(...))`), not a
  module-level shared timer.
- PR gate follow-up: GitGuardian flagged the e2e's literal employee test password as `Generic Password`.
  Replaced the literal with a generated test value and re-ran
  `pnpm exec vitest run --config vitest.e2e.config.mts apps/gateway-api/src/notification-stream.e2e-spec.ts`:
  pass, 1 file / 3 tests.
- `pnpm build`: **pass** — all 26 projects build, incl. `modules/notification/api`, `apps/platform-api`,
  `apps/gateway-api`, and the full `apps/workbench-shell` production vite build.
- Environment note for re-runs: this host's shell has `NODE_ENV=production`, which trips the pre-existing
  `FILE_STORAGE_LOCAL_ROOT is required in production` gate in `readFilesStorageConfig` and blocks any
  `GatewayModule`-loading e2e suite from mounting. That gate is unrelated to this slice (identical on `main`);
  e2e was re-run with `NODE_ENV=test` to exercise the real test path. CI / Docker hosts set `NODE_ENV` + storage
  root correctly.
- `pnpm docker:build`: not required by the task package (no Dockerfile / compose deployment-shape change).
- `pnpm verify:full` / Postgres-gated paths: not run locally (no Docker Desktop Linux engine / local PG); remain
  CI / Docker-host responsibility.

Security / scope notes:

- Security baseline §8.3 now records the SSE guard and minimum-payload baseline. The slice still does not change
  auth/scope/audit/rbac, does not add permissions, and does not modify migrations.
- SSE frames are intentionally signals only; clients must refetch notification list / unread count through REST.
- Completion review (this session, verifying the prior-session WIP): the slice is non-mandatory under
  security-baseline §16 (reuses existing `PlatformAuthGuard`, no new permission points, no auth/scope/audit/rbac
  or migration changes). Spot-checked against the task-package 命门: `/stream` is **not** `@Public`, has **no**
  `@RequirePermissions`, user id comes only from `request.currentUser.id` via the existing `currentUserId(request)`
  helper, and the handler never reads a client-supplied `recipientUserId` — only-own-user delivery is enforced
  both in the registry (`emitToUser` keyed on the server-derived userId) and verified by the SSE e2e.
- Independent general review (current session): Blocking 0 / Major 0 / Minor 0. Reviewer confirmed auth guard use,
  minimum SSE payload, only-current-user delivery, disconnect cleanup coverage, `rxjs` dependency, and docs.
- Voluntary security-reviewer pass (current session): Blocking 0 / Major 0 / Minor 0. Reviewer confirmed `/stream`
  is not public, does not read client recipient ids, sends no title/content/unread payload, and cleans up
  connections on disconnect.
- Code-simplifier pass (current session): no required changes. One readability suggestion in the SSE e2e was applied
  so the created frame is awaited once before payload and non-leak assertions.

Follow-up:

- M7-4b: frontend bell / workbench notification card, SSE consumption, and REST polling fallback.

## 2026-06-14

### M7-2 Event Subscription + Recipient Resolver + Platform Org Port

Change set:

- Added a global `EventBusModule` in `@work/nest-common` so gateway-mounted presence / files / forms /
  notification share one process-local `EVENT_BUS`.
- Extended `presence.status.changed` with `recordId`, `enterpriseId`, and `changeKind`; presence create /
  cancel now publish enough context for notification generation.
- Added `PLATFORM_ORG_PORT` to `@work/platform-contract` and implemented it in platform-api as a
  process-internal read-only org / role lookup returning only user ids.
- Added notification trigger config contract, `notification.trigger_config` migration with default
  `presence.status.changed` seed, memory / Postgres repositories, GET / PUT APIs, permission manifest entry,
  and update audit.
- Added `RecipientResolver` and a best-effort notification event subscriber; `presence.status.changed`
  resolves department manager recipients, excludes the actor, and creates in-app notifications without
  blocking presence on handler failure.
- Switched presence e2e memory runs to `InMemoryPresenceRepository` when `PLATFORM_REPOSITORY_DRIVER=memory`,
  matching notification live-link e2e requirements.

Command matrix:

- `pnpm install`: pass; lockfile updated after new workspace dependencies.
- Focused unit specs: pass, 8 files / 32 tests (`PlatformOrgLookupService`, presence publish payload,
  `RecipientResolver`, notification subscriber, trigger-config service / repository, seed permissions).
- `pnpm --filter @work/notification-api typecheck`: pass.
- `pnpm --filter @work/platform-api typecheck`: pass.
- `pnpm --filter @work/presence-api typecheck`: pass.
- `pnpm typecheck`: pass.
- After security-reviewer Major fix, `pnpm exec vitest run --config vitest.config.mts apps/platform-api/src/org/platform-org-lookup.service.spec.ts`: pass, 1 file / 4 tests.
- After security-reviewer Major fix, `pnpm --filter @work/platform-api typecheck`: pass.
- After security-reviewer Major fix, `pnpm exec vitest run --config vitest.e2e.config.mts apps/gateway-api/src/notification.e2e-spec.ts`: pass, 1 file / 4 tests.
- Primed Nx graph module-boundary lint:
  `pnpm exec nx graph --file=tmp-graph.json`, then `@work/notification-api:lint`,
  `@work/presence-api:lint`, and `@work/gateway-api:lint`: pass. The first primed run caught a real
  boundary error from notification importing `@work/presence-contract`; fixed by using a local minimal event
  payload type and keeping the live e2e as the contract proof.
- `pnpm exec vitest run --config vitest.e2e.config.mts apps/gateway-api/src/notification.e2e-spec.ts`: pass,
  1 file / 4 tests. This covers authenticated notification APIs, no public notification POST, presence
  create / cancel → manager notification through shared event bus, trigger-config permission 403, and
  `enabled=false` suppressing generated notifications.
- `pnpm verify`: pass. Unit: 32 files / 156 tests, with 5 env-gated Postgres integration files skipped when
  `RUN_POSTGRES_INTEGRATION` is unset. Web: 26 files / 55 tests. E2E: 5 files / 38 tests. Build passed.
- Postgres notification repository integration was invoked without `RUN_POSTGRES_INTEGRATION=true` and
  correctly skipped. `docker ps` failed because Docker Desktop Linux engine pipe was unavailable, and
  `Test-NetConnection localhost:5432` returned `TcpTestSucceeded: False`; local `verify:full` is therefore
  blocked by missing local Postgres/Docker and must be covered by CI or a machine with PostgreSQL.

Security notes:

- `PLATFORM_ORG_PORT` only returns user ids, every method takes `enterpriseId`, no public HTTP endpoint was
  added, and notification recipient resolution does not read platform schema.
- `docs/security-baseline.md` §8.2 now documents the process-internal read-only platform port baseline.
- First `security-reviewer` pass found one Major: `resolveDepartmentManager` returned
  `department.managerUserId` without re-checking that manager employee exists, belongs to the same enterprise,
  and is active. Fixed by validating the manager employee before returning the id, with unit coverage for
  missing / disabled / cross-enterprise manager.
- Final `security-reviewer` pass: LGTM, Blocking 0 / Major 0 / Minor 0. The reviewer confirmed the platform
  read port returns only ids, has no HTTP route, filters role recipients by enterprise and active status, and
  keeps notification event handling best-effort.

Follow-up:

- M7-3: scheduler foundation (`@nestjs/schedule`, schedule config, placeholder job). SSE and frontend
  notification UI remain M7-4.

## 2026-06-07

### M7-1 Notification Module Skeleton

Change set:

- Removed the legacy standalone `apps/notification-api` app and `packages/notification-center` package after
  migrating the notification DTOs into `modules/notification/contract`.
- Added `@work/notification-contract` with server-side manifests, empty active platform permissions,
  `notification:trigger-config:manage` as a constant only, notification DTOs/channels, events, and the
  `NOTIFICATION_SERVICE` port.
- Added `@work/notification-api` with `notification.*` migration runner, `notification.notification`
  schema, Postgres + memory repositories, `NotificationService.create()` as an internal provider method,
  and authenticated read-state APIs under `/api/notification`.
- Mounted `NotificationModule` in `gateway-api`; no `RouterModule` entry was added and controllers carry
  their own `notification/...` prefixes.
- Registered the notification platform manifest before seed while keeping `permissions: []`; seed still
  reports `permissionCount=20`, proving the reserved trigger-config permission is not granted to admin in
  this slice.
- Removed notification-api deployment-unit references from production compose, release bundle scripts,
  CODEOWNERS, README, CLAUDE, architecture, deployment, security baseline, and the presence smoke runbook.

HTTP / API coverage:

- `GET /api/notification`: login required; returns only the current user's notifications with pagination
  and unread filtering support.
- `GET /api/notification/unread-count`: login required; returns current user's unread count.
- `PUT /api/notification/:id/read`: login required; marks only current user's notification; other
  recipient's notification returns 404.
- `PUT /api/notification/read-all`: login required; marks current user's unread notifications.
- `POST /api/notification`: intentionally not exposed; e2e asserts authenticated POST returns 404.

Command matrix:

- `pnpm install`: pass twice. First run after deleting the old app/package refreshed workspace state to 25
  projects; second run after adding `modules/notification` registered 27 workspace projects. A final install
  after explicit workspace dependency fixes passed and kept the lockfile consistent.
- Focused notification checks: `@work/notification-contract` typecheck pass; `@work/notification-api`
  typecheck pass; notification unit specs pass (2 files / 2 tests); notification gateway e2e pass (1 file /
  2 tests).
- `pnpm typecheck`: pass.
- `pnpm test`: pass. Unit: 27 files / 144 tests, with 5 env-gated Postgres integration files skipped when
  `RUN_POSTGRES_INTEGRATION` is unset. Web: 26 files / 55 tests.
- `pnpm verify`: pass. E2E includes `apps/gateway-api/src/notification.e2e-spec.ts`; total e2e count 5
  files / 36 tests.
- Primed Nx module-boundary lint: `pnpm exec nx graph --file=tmp-graph.json`, then
  `@work/notification-api:lint` and `@work/gateway-api:lint` both pass; temp graph removed.
- `docker compose -f infra/docker-compose.prod.yml config`: pass. Output has no `notification-api` service,
  no `NOTIFICATION_API_URL`, and `gateway-api` no longer depends on a notification service container.
- `pnpm docker:build`: pass after the final package/lockfile state. Built local service images:
  `infra-platform-api`, `infra-gateway-api`, `infra-im-adapter-api`, `infra-realtime-gateway`, and
  `infra-workbench-shell`.

Postgres / migration verification:

- Local Docker Postgres was available (`work-platform-postgres`, port 5432).
- `pnpm db:setup`: pass with order `platform -> presence -> files -> forms -> notification -> seed`.
  Seed result: `permissionCount=20`.
- `pnpm db:migrate:notification` repeated twice after `db:setup`: pass; no duplicate object output.
- First attempted `db:setup` exposed a real wiring bug: `seed-data.ts` imported
  `@work/notification-contract`, but `apps/platform-api/package.json` did not declare it. Fixed by adding
  explicit workspace dependencies for platform seed and gateway runtime, then reran successfully.
- `pnpm verify:full`: pass with env
  `DATABASE_URL=postgresql://work:work@localhost:5432/work_platform`,
  `RUN_POSTGRES_INTEGRATION=true`, `RUN_POSTGRES_E2E=true`, `PLATFORM_REPOSITORY_DRIVER=postgres`,
  `PLATFORM_BOOTSTRAP_ADMIN_PASSWORD=admin123`.
  - `test:db`: 5 files / 29 tests, including `postgres-notification.repository.integration.spec.ts`.
  - `test:e2e:postgres`: 3 files / 14 tests.

Cleanup assertions:

- `rg @work/notification-center`: no code references remain.
- `rg notification:trigger-config:manage`: appears only in task/RFC text and
  `modules/notification/contract/src/permissions.ts`; it is not in the platform manifest permissions array.
- `rg notification-api`: remaining matches are the new package alias/import, task/RFC text, historical ADR /
  foundation-blueprint references, and older verification-log history. Current deployment/runtime docs no
  longer list a standalone notification-api service.

Follow-up:

- M7-2: event subscription, `RecipientResolver`, and platform read ports; keep trigger-config write API and
  UI out until their planned slice.
- M7-3: scheduling with `@nestjs/schedule`.
- M7-4: SSE / frontend notification UI and trigger-point configuration UI.

## 2026-06-06

### M6-W Frontend Foundation & Workbench Home

Change set:

- Ported `docs/design/ui-handoff/design/tokens.css` into `@work/ui` as the shared token/style entry
  `@work/ui/styles/tokens.css`, with component CSS split into `styles/components.css` and loaded through
  the token entry. `packages/ui/package.json` exports preserve both `"."` and the style subpath.
- Added the first `@work/ui` presentational component layer: Button, Input, Textarea, Select, Tag,
  Avatar, Badge / Dot, EmptyState, Table, Dropdown / Menu, Drawer, Modal / ConfirmDialog, Tabs,
  Segmented, Pager, Checkbox, Switch, and auto-dismissing Toast. Components depend only on React and
  stay outside apps/modules.
- Expanded `vitest.web.config.mts` from modules-only collection to
  `modules/**/web/**/*.spec.tsx`, `packages/**/*.spec.tsx`, and `apps/**/*.spec.tsx`.
- Reworked `workbench-shell` to consume `@work/ui`, import the token CSS once in `src/main.tsx`, render
  the new collapsible app shell, grouped manifest navigation, topbar search / notification / avatar
  shells, restyled login page, and menu-driven workbench home.
- Added `buildNavigationGroups(menus)` while preserving the existing `buildNavigationItems(menus)`
  output contract.
- Kept all prototype-only business data empty/placeholder: approval, todo, message, feed, system
  dynamics, and presence summary cards show "数据待接入" instead of hardcoded demo counts.

Command matrix:

- `pnpm install`: pass; lockfile updated by workspace dependency/devDependency declarations only.
- `pnpm test:web` before include change: pass, 4 files / 19 tests.
- `pnpm test:web` after include + initial specs: pass, 6 files / 28 tests. This confirmed
  `packages/ui` and `apps/workbench-shell` `.spec.tsx` files are collected.
- `pnpm test:web` after independent review fixes: pass, 27 files / 60 tests. Added component-level
  coverage for the `@work/ui` primitives plus topbar outside-click / mutual-exclusion coverage.
- `pnpm test:web` after pre-merge review cleanup: pass, 26 files / 55 tests. The decrease is expected:
  the duplicate aggregate `packages/ui/src/components.spec.tsx` was removed after each primitive moved to
  `packages/ui/src/components/<Name>/<Name>.tsx` with its co-located `<Name>.spec.tsx`.
- `pnpm test`: pass, unit 25 files / 142 tests plus 4 env-gated Postgres integration files skipped
  without `RUN_POSTGRES_INTEGRATION`; web 27 files / 60 tests.
- `pnpm typecheck`: pass; rerun after pre-merge review cleanup also passed.
- `pnpm verify`: pass (`lint && typecheck && test && test:e2e && build`). E2E passed 4 files / 34 tests;
  workbench-shell Vite production build passed.
- `pnpm --filter @work/workbench-shell build`: pass after pre-merge review cleanup.
- Primed Nx boundary lint:
  - `pnpm exec nx graph --file=tmp-graph.json`: pass; temp graph removed.
  - `pnpm exec nx run @work/forms-api:lint`: pass.
  - `pnpm exec nx run @work/files-api:lint`: pass.
  - `pnpm exec nx run @work/gateway-api:lint`: pass.
  - `pnpm exec nx run @work/workbench-shell:lint`: pass with one pre-existing unused `_descriptor`
    warning in `load-remote-module.ts`.
  - `pnpm exec nx run @work/ui:lint`: pass.

Acceptance notes:

- [x] `packages/ui` exports token style entry and the requested base primitives; no `apps/*` or
      `modules/*` imports were introduced. Pre-merge review cleanup aligned the library structure with
      `packages/ui/src/components/<Name>/<Name>.tsx` plus co-located specs and removed duplicate aggregate
      component tests.
- [x] `workbench-shell` renders the new shell using `@work/ui`; sidebar collapse persists in localStorage.
- [x] Topbar search / notifications / avatar menus are interactive shells; data-backed search and
      notifications remain M7 follow-up.
- [x] Login page visual was rebuilt on shared components without changing auth behavior.
- [x] Workbench home uses real `currentUser` and manifest menus for greeting and quick entries.
- [x] Unavailable prototype data is empty/placeholder. Demo numbers (approval 12 / todo 9 / unread 5 /
      presence 231) are not hardcoded into the home component.
- [x] Menu grouping consumes `MenuDto.parentId`; icon mapping is frontend-only by `moduleName`; badge slot
      exists but has no live count source.
- [x] Existing module mount seam remains manifest/router driven; presence web specs still pass under the
      new web test matrix.

Independent review closure:

- Sub-agent review #1 found a blocking topbar regression: search closed only on Esc and could remain open
  while notification/avatar popovers opened. Fixed by using a single topbar popover state, adding search
  outside-click close, and covering outside-click / mutual exclusion in `App.spec.tsx`.
- Sub-agent review #2 found insufficient `@work/ui` style/test rigor: component CSS lived in the token file,
  specs were too aggregated, and Toast did not own auto-dismiss behavior. Fixed by splitting
  `styles/components.css`, moving component sizes/focus/shadow values to CSS variables, adding component-level
  specs, and making `Toast` auto-dismiss when `onClose` is provided.
- Pre-merge review cleanup moved component source from the aggregate `components.tsx` into per-component
  directories, deleted the duplicate aggregate spec, and tokenized common shell font/control sizing while
  keeping layout-specific dimensions as shell-local CSS variables.
- Independent pre-merge cleanup review returned `PASS_WITH_NOTES`; the noted self-referential shell CSS
  variables were corrected, and existing named form prop types were exported from `@work/ui`.

This slice intentionally did not:

- Implement forms config/fill UI. That moved to M8, where `profile.employee` becomes the real consumer.
- Add a backend menu `icon` or badge contract. Icons remain frontend mapping and badge counts are reserved.
- Add search or notification backends. Those remain M7 follow-up.
- Change backend APIs, contracts, migrations, schema, permissions, or deployment.

Follow-up:

- M7: search / notification backend sources for topbar and home message blocks.
- M8: forms UI for `profile.employee` configuration/fill controls and organization/personnel flows.
- Reserved: backend menu icon / badge-count contract if product needs server-driven icons or live badges.

### M6-4 Forms & Files Backend Delivery Verification

Scope:

- Closed the M6 backend delivery gate for `docs/rfc/m6-dynamic-forms-file-storage.md`.
- No new feature API was added. Record submit/read remains a `FORMS_SERVICE` port surface by design; M6
  still does not expose a generic Forms record HTTP route.

Change set:

- Validation-exposed fix: `vitest.e2e.config.mts` now sets `hookTimeout: 30000` to match the existing
  `testTimeout`. The first full-chain Postgres run exposed 10s `beforeAll` hook timeouts in gateway
  Postgres e2e suites after the long verify chain; the same suites passed on focused rerun, and the final
  `verify:full` passed after aligning hook timeout.
- Low #1 closed: Forms `date` values now require strict ISO-8601 date / date-time shape and valid calendar
  date before `Date.parse` validation. Added service spec assertions that `2026/06/06` and `2026-02-30`
  are rejected.
- Low #2 closed: `FormsPort.getRecord` documents that missing record permission returns 404 intentionally
  to prevent record-id enumeration.
- Reviewed Docker/deployment docs for Files local storage: production compose has `files-data` mounted at
  `/var/lib/work-platform/files`, storage env vars are present, and deployment docs cover coordinated
  PostgreSQL + Files volume backup/restore.

Command matrix:

- `pnpm install`: pass; lockfile unchanged.
- Targeted Low test:
  - `pnpm vitest run --config vitest.config.mts modules/forms/api/src/forms/forms.service.spec.ts`: pass,
    1 file / 6 tests.
- Fast path:
  - `pnpm verify`: pass.
  - Unit/node without Postgres env: 25 files passed / 140 tests passed, 4 env-gated integration files
    skipped.
  - Web/jsdom: 4 files / 19 tests.
  - Memory e2e: 4 files / 34 tests.
  - Build: pass.
  - Existing warning-only lint output remains in `im-adapter-api`, Platform controllers, and
    `workbench-shell`; no errors.
- Primed-graph module-boundary lint:
  - `pnpm exec nx graph --file=tmp-graph.json`: pass; temporary graph output removed.
  - `pnpm exec nx run @work/forms-api:lint`: pass.
  - `pnpm exec nx run @work/files-api:lint`: pass.
  - `pnpm exec nx run @work/gateway-api:lint`: pass.
- Local PostgreSQL:
  - `docker compose -f infra/docker-compose.yml up -d postgres`: pass; compose reported existing orphan
    containers, left untouched.
  - Env set: `DATABASE_URL`, `RUN_POSTGRES_INTEGRATION=true`, `RUN_POSTGRES_E2E=true`,
    `PLATFORM_REPOSITORY_DRIVER=postgres`, `FILES_REPOSITORY_DRIVER=postgres`,
    `FORMS_REPOSITORY_DRIVER=postgres`, `PLATFORM_BOOTSTRAP_ADMIN_PASSWORD=admin123`,
    `PLATFORM_BOOTSTRAP_RESET_ADMIN_PASSWORD=true`, and local Files storage low-threshold env.
  - `pnpm db:setup`: pass; order was platform -> presence -> files -> forms -> seed; seed reported
    `permissionCount=20`.
  - Migration idempotency re-run: `pnpm db:migrate:files` and `pnpm db:migrate:forms` both passed with no
    duplicate object errors and no extra migration output.
  - First `pnpm verify:full` attempt: failed only in `test:e2e:postgres` because two gateway suites exceeded
    Vitest's default 10s hook timeout; focused `pnpm test:e2e:postgres` immediately passed, confirming a
    verification stability issue rather than a failed business assertion. Fixed by setting e2e
    `hookTimeout=30000`.
  - Final `pnpm verify:full`: pass.
    - Unit/node with Postgres env: 29 files / 168 tests.
    - Web/jsdom: 4 files / 19 tests.
    - Memory e2e: 4 files / 34 tests.
    - `test:db`: 4 files / 28 tests.
    - `test:e2e:postgres`: 3 files / 14 tests.
- Docker:
  - First `pnpm docker:build` attempt reached image export, then Docker Desktop failed with
    `parent snapshot ... does not exist`, a local builder cache/snapshot failure.
  - `docker builder prune -f` removed stale build cache.
  - Final `pnpm docker:build`: pass; production images built for `platform-api`, `gateway-api`,
    `notification-api`, `im-adapter-api`, `realtime-gateway`, and `workbench-shell`.

API smoke:

- Ran a temporary e2e smoke against real PostgreSQL + `GatewayModule`; the temporary spec was removed after
  execution.
- HTTP steps:
  - `POST /api/platform/auth/login`: 201, admin token returned.
  - `GET /api/platform/employees`: 200, selected seeded admin employee id.
  - `GET /api/forms/definitions/profile.employee`: 200, current revision read.
  - `PUT /api/forms/definitions/profile.employee`: 200, ownerModule stayed server-derived as `profile`;
    fields configured: `nickname`, `joinedAt`, `owner`, `attachment`.
  - `POST /api/files`: 201, returned staged `text/plain` file metadata with opaque file id.
  - `GET /api/forms/definitions/profile.employee` without token: 401.
  - Same GET as an authenticated user without slot permission: 403.
  - `GET /api/forms/definitions/report.weekly` and `missing.slot`: 404 before permission.
- Record path:
  - Production has no generic record HTTP route by RFC §5.5. The smoke used `FORMS_SERVICE.createRecord` and
    `FORMS_SERVICE.getRecord` in the same gateway process after the HTTP definition/upload steps.
  - Created and read a `profile.employee` singleton record containing `file` and `employee` values.
  - Readback preserved `fieldLabelSnapshot` / `fieldTypeSnapshot`; employee field had display snapshot; file
    field stored only opaque file id.
  - Binding another user's staged file id returned 404; binding an unknown file id returned 404.

Exit checklist:

- [x] Authorized API caller can configure registered slot fields; no arbitrary form creation route exists.
- [x] Records can be stored/read through the Forms port; historical label/type/display snapshots are stored.
- [x] File and employee fields enforce same-tenant validation; file values store only opaque file ids.
- [x] Local disk provider persists files; Docker volume and backup/restore documentation are present.
- [x] Staged TTL cleanup, references, tenant/user quota, upload rate limits, low-disk rejection, and warning
      observability were implemented in M6-2 and re-covered by tests / verification.
- [x] No generic content download route exists for bare file ids.
- [x] Forms/files schema, contract, repository, migrations, manifest, audit, events, and tests are present.
- [x] Security baseline is synchronized; M6-2 and M6-3 security-reviewer passes have no unresolved High /
      Medium blockers.
- [x] `pnpm verify`, Postgres `verify:full`, Docker build, primed-graph boundary lint, migration idempotency,
      and API/port smoke all passed after the validation-exposed hook-timeout fix.

Follow-up:

- M6-W: forms/files configuration page + fill-in controls, product prototype available, separate task package.
- M7 remains next backend infrastructure milestone after M6-W.

## 2026-06-05

### M6-3 Forms Definition And Record API

Scope:

- Implemented the M6-3 backend slice from `docs/rfc/m6-dynamic-forms-file-storage.md`.
- Added fixed-slot Forms definition HTTP API, Forms record service / port, snapshot record values,
  file-field attachment through the Files port, employee-field validation through a Platform lookup port,
  audit/events, and memory/PostgreSQL repository support.
- Did not add Web configuration / fill-in UI and did not expose generic Forms record HTTP list/read routes.
  Records remain available through `FORMS_SERVICE` for authorized domain services.

Change set:

- Contract / slots:
  - Added the fixed Forms slot registry with active `profile.employee` and `report.daily` slots plus
    reserved `report.weekly` and `presence.status.<code>` handling.
  - Slot metadata declares owner module, cardinality (`profile.employee` singleton, `report.daily` append),
    and dynamic definition permissions.
  - Exported slot helpers from `@work/forms-contract` and kept `ownerModule` server-derived.
- Definition API:
  - Added `GET /api/forms/definitions/:slotKey` and `PUT /api/forms/definitions/:slotKey` under the gateway
    `/api/forms` prefix.
  - Added `FormsDefinitionPermissionGuard`: unknown/reserved slots return 404 before permission checks;
    active profile/report slots require their own `forms:*:definition:{view,manage}` permissions.
  - Definition updates use optimistic revision checks. First persisted update from the virtual revision `0`
    creates revision `1`; stale updates return 409.
- Record service / port:
  - Implemented `FORMS_SERVICE` with `createRecord` / `getRecord`, required `forms:record:{submit,view}`
    permissions, snapshot field labels/types/sort orders, definition revision checks, singleton replacement,
    append semantics, and `forms.record.created` events.
  - File/image values are validated as file-id arrays and attached through `FILE_STORAGE_SERVICE.attachFiles`
    inside the caller's opaque `UnitOfWork`; stored record values contain only file IDs.
  - Employee values are validated via `PLATFORM_EMPLOYEE_LOOKUP_SERVICE`, only same-tenant active employees are
    accepted, and minimal display snapshots are stored with record values.
- Platform lookup and boundaries:
  - Added `PLATFORM_EMPLOYEE_LOOKUP_SERVICE` / `PlatformEmployeeLookupPort` in `@work/platform-contract` and
    implemented it in Platform API with same-tenant active employee filtering and minimal department snapshots.
  - Updated `docs/module-contract.md §7.1.6` to mark employee lookup as an available Platform outlet and kept
    department-tree lookup as a future outlet.
  - Extended Nx module-boundary constraints so Forms can depend on the Files and Platform contract/provider
    surfaces needed for M6-3 while still preserving schema ownership and no cross-schema SQL.
- Repository:
  - Added memory and PostgreSQL `replaceDefinitionFields`, `findDefinitionWithFields`,
    `saveRecordWithValues`, and `findRecordWithValues`.
  - PostgreSQL reuses the Files opaque UnitOfWork context without exposing `files.*` table definitions; Forms
    repository only writes `forms.*`.
  - Validation exposed a PostgreSQL-only revision mismatch bug in the first PUT path; fixed by creating the
    initial persisted definition at revision `1` instead of attempting to insert revision `0`.
- Tests:
  - Added Forms service unit coverage for definition revision conflicts, file attach invocation, employee
    display snapshots, immutable historical snapshots, singleton records, singleton file-reference binding to
    the actual record id, invalid required values, and missing employee IDs.
  - Added Platform employee lookup unit coverage for tenant/status filtering and empty lookups.
  - Added gateway Forms definition e2e coverage for 401, 403, unknown/reserved 404-before-permission,
    dynamic report/profile permissions, ownerModule derivation, stale revision 409, and invalid payload 400.
  - Extended PostgreSQL Forms repository integration to cover idempotent migration, tenant isolation,
    composite FK rejection, unit-of-work definition replacement, singleton save, revision conflict, and
    concurrent first submissions for the same singleton subject.

Validation:

- `pnpm install`: pass; lockfile updated by pnpm for new Forms API dependencies.
- Warmed Nx graph:
  - `pnpm nx graph --file=tmp-nx-graph.json`: pass.
  - `pnpm nx run @work/forms-api:lint`: pass.
  - `pnpm nx run @work/gateway-api:lint`: pass.
- Targeted checks:
  - `pnpm --filter @work/forms-api typecheck`: pass.
  - `pnpm --filter @work/platform-api typecheck`: pass.
  - `pnpm vitest run --config vitest.config.mts apps/platform-api/src/users/employee-lookup.service.spec.ts modules/forms/api/src/forms/forms.service.spec.ts`: pass, 2 files / 7 tests.
  - `pnpm vitest run --config vitest.e2e.config.mts apps/gateway-api/src/forms-definition.e2e-spec.ts`: pass, 1 file / 4 tests.
  - Post-review hard-limit coverage:
    - `pnpm install`: pass after removing an unused `@work/errors` dependency from `@work/forms-api`.
    - `pnpm vitest run --config vitest.config.mts modules/forms/api/src/forms/forms.service.spec.ts`: pass,
      1 file / 6 tests. Added assertions for definition field count, option count, record values JSON size,
      text / textarea length, multi-select, file, image, and employee array hard limits from RFC §11.1.
    - `pnpm --filter @work/forms-api typecheck`: pass.
    - `pnpm nx run @work/forms-api:lint`: pass with warmed Nx graph.
- Fast path:
  - `pnpm lint`: pass with existing warning-only output in `im-adapter-api`, `platform-api` controllers, and
    `workbench-shell`.
  - `pnpm typecheck`: pass.
  - `pnpm test:unit`: pass without Postgres env, 25 files / 139 tests, 4 env-gated integration files skipped.
  - `pnpm test:web`: pass, 4 files / 19 tests.
  - `pnpm test:e2e`: pass, 4 files / 34 tests.
  - `pnpm build`: pass.
- Local PostgreSQL full path:
  - Started Docker PostgreSQL through `docker compose -f infra/docker-compose.yml up -d postgres`.
  - Set `DATABASE_URL`, `RUN_POSTGRES_INTEGRATION=true`, `RUN_POSTGRES_E2E=true`,
    `PLATFORM_REPOSITORY_DRIVER=postgres`, `FILES_REPOSITORY_DRIVER=postgres`,
    `FORMS_REPOSITORY_DRIVER=postgres`, `PLATFORM_BOOTSTRAP_ADMIN_PASSWORD=admin123`,
    `PLATFORM_BOOTSTRAP_RESET_ADMIN_PASSWORD=true`, and local Files storage env vars.
  - `pnpm db:setup`: pass; seed reported `permissionCount=20`.
  - Re-ran `pnpm db:setup` after adding `0001_singleton_record_unique.sql`: pass; migrations were
    idempotent and seed still reported `permissionCount=20`.
  - First `pnpm verify:full` attempt failed in `postgres-forms.repository.integration.spec.ts`: initial
    `replaceDefinitionFields` tried to insert `revision=0`, violating `forms.form_definitions` check
    constraint. Fixed in this slice and reran.
  - `pnpm vitest run --config vitest.config.mts modules/forms/api/src/db/postgres-forms.repository.integration.spec.ts`: pass, 1 file / 4 tests.
  - Final `pnpm verify:full`: pass.
    - Unit/node with Postgres env: 29 files / 167 tests.
    - Web/jsdom: 4 files / 19 tests.
    - Memory e2e: 4 files / 34 tests.
    - `test:db`: 4 files / 28 tests.
    - `test:e2e:postgres`: 3 files / 14 tests.
- `pnpm docker:build`:
  - Earlier M6-3 run before the security-review fixes passed; registry fetch emitted transient `ECONNRESET`
    retries, then production images built successfully.
  - Re-run after the final security-review fixes reached image export, then Docker Desktop failed preparing
    extraction snapshots with `parent snapshot ... does not exist`. This is a local Docker builder/cache
    failure after package install and app build stages, not a TypeScript or application build failure.
  - After `docker builder prune -f`, a retry hit transient registry/network failures. Final retry with
    `NPM_REGISTRY=https://registry.npmmirror.com` passed and built all production images.

Security review:

- First `security-reviewer` pass found 2 Medium issues:
  - Singleton `profile.employee` replacement could attach files to a newly generated record id while the
    repository reused an existing singleton record id. Fixed by splitting repository record persistence into
    `reserveRecord` and `replaceRecordValues`; Forms service now reserves the final record id in the opaque
    UnitOfWork, attaches files to `forms/form_record/<reserved.id>`, then writes values. Added a unit test for
    second singleton file submission binding to the actual record id.
  - Forms write audits lacked complete actor/request context. Fixed by adding `account` to `FormActorContext`,
    optional `FormAuditContext` to `FormsPort.createRecord`, and writing `actorAccount`, `traceId`, `ip`, and
    `userAgent` for definition and record writes.
- Follow-up security pass found 1 Medium:
  - PostgreSQL singleton first submissions were still race-prone because the schema had only a non-unique
    subject index. Fixed with `0001_singleton_record_unique.sql`, a partial unique index for
    `profile.employee`, and a savepoint-backed concurrent conflict path in `reserveRecord`. Added a Postgres
    integration test with 8 concurrent first submissions asserting one record id and one DB row.
- Final `security-reviewer` pass after the singleton concurrency fix: PASS / 可合入. The reviewer found no
  blocking High or Medium issues, confirmed unknown / reserved Forms slots return 404 before permission checks,
  dynamic slot permissions are enforced, `createRecord` is tenant-scoped and uses same-tenant active employee
  lookup, file/image attachments bind to the actual singleton record id inside the Files UnitOfWork, the
  PostgreSQL singleton race is closed by the partial unique index plus savepoint conflict path, write audits
  include actor/request context, and no generic content-download route was added. Non-blocking observation:
  `UNIT_OF_WORK_CONTEXT` is exported from the Files contract, but repository-side `WeakMap` validation prevents
  callers from forging a usable UnitOfWork.
- Independent human review after the security pass accepted the slice for merge and identified one Medium test
  gap: RFC §11.1 hard input limits were implemented but not individually asserted. Fixed in this branch with
  focused `FormsService` unit coverage for those limits. Follow-up notes from the review remain non-blocking:
  document the port-level record permission 404 semantics when exposing future HTTP record routes, consider
  strict ISO date validation, and keep the RFC port examples aligned with `Symbol.for(...)`.

Follow-up:

- M6-4: backend delivery verification and API smoke.
- M6-W: Frontend foundation (design tokens + @work/ui + app shell + workbench home); forms config/fill UI moved to M8. (Redefined 2026-06-06)
- M10 follow-up: `report.daily` append records still need business-day subject-key semantics when Daily Report
  is implemented.

### M6-2 Local Disk Files Provider Upload API Lifecycle Abuse Controls

Scope:

- Implemented the M6-2 backend slice from `docs/rfc/m6-dynamic-forms-file-storage.md`.
- Added real local-disk file storage, upload metadata APIs, staged lifecycle handling, abuse controls,
  deployment volume changes, and operator cleanup command.
- Did not implement Forms definition / record APIs, Forms file-field integration, or a generic file-content
  download route. Content remains private and is exposed only through `FILE_STORAGE_SERVICE.openFile` for
  later authorization-aware domain services.

Change set:

- Contract / port:
  - Added upload input and file-storage constants for max bytes, original-name bounds, staged TTL, tenant /
    user quotas, rate limits, disk thresholds, and cleanup interval.
  - Kept the allowlist conservative: jpeg, png, webp, pdf, plain text, and csv. OOXML is intentionally not
    allowed in M6-2 because ZIP container validation is not strong enough for this security surface.
  - Extended `FILE_STORAGE_SERVICE` with `withUnitOfWork(...)` so callers can wrap file attachment in their
    own transaction boundary.
- Local provider:
  - Added `LocalFileStorageProvider` with `FILE_STORAGE_LOCAL_ROOT`, production startup validation,
    server-generated storage keys `<enterpriseId>/<yyyy>/<mm>/<uuid>`, temp-write then atomic rename, root
    containment checks for open/delete, original-name sanitization, max-size enforcement, allowlist checks,
    and magic-byte detection.
  - Added injectable clock and disk-space probe for deterministic TTL and low-disk tests.
- Repository and lifecycle:
  - Added memory and PostgreSQL repository support for staged object creation with quota enforcement,
    owner-bound metadata lookup, unit-of-work-backed attachment, expired staged claims, deletion marking, and
    stored-byte accounting.
  - PostgreSQL serializes tenant/user quota checks with transaction-scoped advisory locks before inserting
    staged objects, so concurrent uploads cannot overshoot quota. Memory mirrors the same behavior with an
    in-process quota lock and rollback snapshot.
  - `attachFiles` now performs `staged -> attached` inside the caller-provided unit of work and writes
    `files.file_references` atomically. Exact same-reference retries are idempotent; different references,
    other-uploaded staged files, deleting, deleted, or cross-tenant objects are rejected as missing.
  - Staged cleanup claims expired objects to `deleting`, removes disk content, then marks `deleted`; disk
    deletion failure leaves `deleting` for retry and writes bounded failure audit metadata.
- HTTP API and gateway:
  - Added `POST /api/files` multipart single-file upload protected by `files:object:upload`.
  - Added `GET /api/files/:id` owner-only metadata lookup protected by `files:object:view-own`.
  - Added a dynamic Multer interceptor so the multipart limit follows `FILE_STORAGE_MAX_BYTES`.
  - Cross-tenant, unknown, malformed, deleted, and non-owner metadata reads return 404.
  - No generic content-download endpoint was added.
- Abuse controls:
  - Added per-process upload rate limiting: count per minute and bytes per hour return 429 on exceed.
  - Added tenant quota, user quota, staged TTL, low-disk rejection, and periodic `FilesCleanupService`.
  - Added `pnpm files:cleanup-staged` for one-shot operations.
- Deployment and security docs:
  - Added `files-data` persistent Docker volume and gateway file-storage environment variables.
  - Updated deployment/backup docs to treat the files volume as a sensitive backup object alongside
    PostgreSQL, including ACL, retention/deletion, coordinated backup, restore, and metadata-volume
    integrity checks.
  - Updated `docs/security-baseline.md` with the private file-upload and local-storage baseline.

Validation:

- `pnpm install`: pass; lockfile updated by pnpm for the new Files API dependency.
- `pnpm nx graph --file=tmp-nx-graph.json` + `pnpm nx run @work/files-api:lint` + `pnpm nx run
@work/gateway-api:lint`: pass with warmed Nx graph; temporary graph output removed.
- `pnpm verify`: pass.
  - Unit/node: 23 files passed, 132 tests passed. Without Postgres env, 4 env-gated integration specs are
    skipped.
  - Web/jsdom: 4 files passed, 19 tests passed.
  - Memory e2e: 3 files passed, 30 tests passed.
  - Build: pass.
  - Existing warning-only lint output remains: unused placeholder args in `im-adapter-api`, non-null
    assertions in existing platform controllers, and one workbench-shell unused placeholder.
- Local PostgreSQL full path:
  - Started Docker PostgreSQL `postgres:15` on port 55433.
  - Set `DATABASE_URL`, `RUN_POSTGRES_INTEGRATION=true`, `RUN_POSTGRES_E2E=true`,
    `PLATFORM_REPOSITORY_DRIVER=postgres`, `PLATFORM_BOOTSTRAP_ADMIN_PASSWORD=admin123`,
    `PLATFORM_BOOTSTRAP_RESET_ADMIN_PASSWORD=true`, and Files storage env vars for a temp local root.
  - `pnpm db:setup`: pass. Applied platform, presence, files, and forms migrations; seed reported
    `permissionCount=20`.
  - One long-chain `pnpm verify:full` attempt after the upload-audit fix exposed transient Vitest worker
    `ERR_IPC_CHANNEL_CLOSED` during `test:e2e:postgres` after two postgres e2e suites had already passed.
    Re-running `pnpm test:e2e:postgres` passed, and the final full-chain retry passed.
  - Final `pnpm verify:full`: pass.
    - Unit/node: 27 files passed, 158 tests passed with Postgres integration enabled.
    - Web/jsdom: 4 files passed, 19 tests passed.
    - Memory e2e: 3 files passed, 30 tests passed.
    - `test:db`: 4 files passed, 26 tests passed.
    - `test:e2e:postgres`: 3 files passed, 14 tests passed.
- `pnpm docker:build`: pass. Registry fetch emitted transient `ECONNRESET` retries, then all production
  images built successfully.

Security review:

- `security-reviewer` first pass found blocking issues during implementation: `attachFiles` ignored caller
  unit-of-work, OOXML ZIP validation was insufficient, upload failure audit included raw error messages, the
  Multer interceptor used a static default max size, and disk threshold checks used pre-write free space.
- Fixes applied before final verification: attachment now requires `withUnitOfWork`, OOXML is not in the M6-2
  allowlist, failure audits use bounded reason codes, Multer file size is config-driven, and disk threshold
  checks use projected post-write free space under a write lock.
- Independent final pass found one remaining Medium: `FILE_STORAGE_SERVICE.openFile(actor, fileId)` still
  accepted a same-tenant bare `fileId`, so later business proxies could accidentally expose another user's
  attached content or staged/deleting content if they did not duplicate reference checks.
- Fixed the Medium by changing the port to `openFile(actor, OpenFileInput)` where `OpenFileInput` includes
  `fileId`, `ownerModule`, `referenceType`, and `referenceId`. Both memory and PostgreSQL repositories now
  resolve content only through a matching `files.file_references` row and require the object to be
  `status='attached'`; no-reference, wrong-reference, staged, deleting, deleted, cross-tenant, or unknown
  objects return 404 through the service.
- Added service coverage for staged-denied, matching-reference success, wrong-reference 404, and cross-tenant 404. Synchronized `docs/security-baseline.md` and the M6 RFC port example to make the reference-bound
  `openFile` contract explicit.
- Security-reviewer follow-up pass on this Medium: LGTM / 可合入. The reviewer confirmed no new High or
  Medium findings, no public content-download route, no legacy `openFile(actor, fileId)` call sites, and
  reference-bound `openFile` behavior matching `docs/security-baseline.md` §8.1. The reviewer only skipped
  Postgres integration locally due env gate; this branch's own Docker-backed `pnpm verify:full` above executed
  the Postgres integration and e2e gates with env enabled.
- Post-review security audit fixes:
  - A later security review found the upload failure audit path was still incomplete: rate-limit 429 was
    outside the service `try`, and controller-level missing-file / extra-field 400s could return before
    `files.object.upload` failure audit. The service now audits 429 from inside the upload `catch`, and the
    controller records bounded failure audit before rejecting missing files or unexpected body fields.
  - The real HTTP multipart path also needed interceptor-level coverage because Multer rejects extra fields
    and oversized files before controller execution. `FilesUploadInterceptor` now catches Multer/Nest upload
    rejection errors, records bounded `files.object.upload` failure audit, and then returns normalized 400/413.
    Non-env-gated interceptor tests cover `.field(...)` and oversized-file requests through a real Nest
    interceptor.
  - The rate limiter was split into per-minute attempts and hourly successful bytes. Rejected MIME/quota/storage
    failures no longer consume the hourly byte budget; successful bytes are recorded only after staged metadata
    is persisted.
  - Added non-env-gated service/controller/interceptor/provider tests for 429 failure audit, missing-file and
    extra-field 400 failure audit, real Multer 400/413 failure audit, rejected-byte accounting, and low-disk 503
    upload failure audit. The low-disk test exercises `FilesService.uploadFile`, asserts
    `ServiceUnavailableException`, and asserts bounded failure metadata without path or file content.
  - Final `security-reviewer` pass after these fixes: PASS. The reviewer confirmed no remaining High/Medium
    findings for the upload failure audit blocker and checked the changes against RFC §8.2/§9 and
    `docs/security-baseline.md` §6/§8.1.

Follow-up:

- M6-3: implement Forms definition / record APIs, snapshot record values, file fields, and people fields
  against the M6-1/M6-2 ports and security invariants.
- Future hardening: if office documents become required, add a dedicated OOXML parser/validator instead of
  relying on ZIP filename heuristics.
- Future hardening: move per-process upload rate limiting and cleanup scheduling to shared coordination before
  horizontally scaling gateway instances; remove `storageKey` from public metadata DTOs; force attachment and
  `nosniff` on any future content proxy for text/csv; keep memory repository idempotency parity and injected
  clock refinements on the M6 hardening list.

## 2026-06-03

### M6-1 Forms And Files Shared Backend Foundation

Scope:

- Implemented the M6-1 backend foundation slice from `docs/rfc/m6-dynamic-forms-file-storage.md`.
- Added shared backend modules `modules/forms/{contract,api}` and `modules/files/{contract,api}`.
- Did not implement file upload provider logic, upload HTTP API, Forms definition HTTP API, or Forms record service/API.

Change set:

- Contracts:
  - Added server-side manifests with `apiPrefix=/api/forms` and `/api/files`, no menus and no web entry.
  - Registered active M6-1 permissions:
    `forms:profile-definition:{view,manage}`, `forms:report-definition:{view,manage}`,
    `forms:record:{submit,view}`, `files:object:{upload,view-own}`.
  - Kept `forms:presence-definition:{view,manage}` reserved and unregistered.
  - Exported events `forms.definition.updated`, `forms.record.created`, `files.object.uploaded`.
  - Exported field types, DTO/schema types, §5.2.1 hard-limit constants, and public port tokens
    `FORMS_SERVICE` / `FILE_STORAGE_SERVICE`.
- Schema and migrations:
  - Added independent forms migration runner and `forms.schema_migrations`.
  - Added `forms.form_definitions`, `forms.form_fields`, `forms.form_records`, and
    `forms.form_record_values` with `enterprise_id`, composite unique constraints, and composite FKs.
  - Added independent files migration runner and `files.schema_migrations`.
  - Added `files.file_objects` and `files.file_references` with `enterprise_id`, single-reference
    uniqueness, `staged_expires_at NOT NULL`, status checks, and composite FK.
- Repository:
  - Added memory and PostgreSQL repositories for forms and files metadata/data-access skeletons.
  - Repository reads take `enterpriseId`; cross-tenant reads return `undefined` / empty arrays.
  - PostgreSQL integration tests cover empty-schema migration, idempotent rerun, tenant isolation, and
    composite-FK rejection of cross-tenant child rows.
- Platform / gateway:
  - Registered forms/files manifests in platform seed, so seed-derived active permissions include forms/files.
  - Added a PostgreSQL seed assertion that the seeded admin role receives all new forms/files permissions.
  - Mounted `FormsModule` and `FilesModule` in `gateway-api`.
  - Added public `/api/forms/health` and `/api/files/health` smoke routes to prove module-prefix mounting.
- Scripts:
  - Added `db:migrate:files` and `db:migrate:forms`.
  - Changed `db:setup` order to platform -> presence -> files -> forms -> seed.
  - Added forms/files repository integration specs to `test:db`.
  - Restricted `test:e2e` to no-DB e2e files so `verify:full` does not duplicate Postgres e2e suites
    when `RUN_POSTGRES_E2E=true`; DB e2e remains covered by `test:e2e:postgres`.

Independent review follow-up:

- `security-reviewer` found no blocking issue in the M6-1 forms/files scaffold itself.
- The review did surface a pre-existing platform employee tenant-isolation gap in
  `PUT /api/platform/employees/:id/status` and `PUT /api/platform/employees/:id/password`: both paths accepted a
  raw target employee id and did not verify it belonged to `request.currentUser.enterpriseId`.
- Fixed in this branch because it is backend security baseline work: employee status update and password reset now
  receive the authenticated tenant from the controller, reject cross-tenant targets as 404, write bounded failure
  audit records, and use repository write-side tenant guards to prevent TOCTOU-style cross-tenant mutation.
- Added memory and PostgreSQL e2e coverage proving cross-tenant status/password mutations return 404 and do not
  change the foreign employee.
- Second security-reviewer pass confirmed the High finding is closed with no blocking findings. A low-severity
  regression-test suggestion was also covered: memory and PostgreSQL e2e now assert the foreign employee password
  hash still matches the original password and not the rejected reset password.
- Independent quality/boundary review found one merge blocker: with a warmed Nx project graph,
  `nx run @work/gateway-api:lint` failed because `eslint.config.mjs` did not include `scope:forms` /
  `scope:files` in the composition allowlist and did not define dep constraints for the new module scopes.
- Fixed the boundary gate by adding forms/files dep constraints, allowing composition to depend on them, and
  documenting the already-existing shared-backend exception for `presence-api -> platform-api` and
  `platform-api` seed manifest reads in the same lint config. Moved gateway-level e2e specs under
  `apps/gateway-api/src` so feature modules no longer create test-only reverse dependencies on gateway.
- Ran targeted Prettier formatting on the M6-1 change set after the review finding.
- A follow-up independent review noted the `scope:platform` allowlist was wider than the seed manifest use case.
  Tightened it to `scope:platform`, `scope:shared`, and `type:contract`, so platform can read module contracts
  for manifests without allowing future dependencies on business API or web packages.

Validation:

- `pnpm install`: pass.
- `pnpm verify`: pass.
  - Unit/node: 19 files passed, 112 tests passed; Postgres-gated specs skipped without env.
  - Web/jsdom: 4 files passed, 19 tests passed.
  - E2E: 2 files passed, 27 tests passed; Postgres-gated e2e skipped without env.
  - Lint still prints existing Nx ProjectGraph warnings and existing warning-only unused/non-null assertions;
    no lint errors.
- PostgreSQL local verification:
  - Started local Docker PostgreSQL `postgres:15` on port 55432.
  - `pnpm db:setup`: pass. Applied platform, presence, files, forms migrations in the required order;
    seed result `permissionCount=20`.
  - Validation exposed that `test:e2e` re-collected Postgres e2e suites under full-path env vars,
    which intermittently produced Vitest worker `ERR_IPC_CHANNEL_CLOSED`. The script was narrowed to
    no-DB e2e files; `test:e2e:postgres` remains the DB e2e gate.
  - Final `pnpm verify:full`: pass.
    - `test:db`: 4 files passed, 23 tests passed, including forms/files empty-schema + idempotent
      migration + repository isolation.
    - `test:e2e:postgres`: 2 files passed, 13 tests passed.
  - Re-ran after the independent security-reviewer follow-up fix; final `pnpm verify` and Docker-backed
    `pnpm db:setup && pnpm verify:full` remained pass.
  - Re-ran after the lint-boundary fix and Prettier pass:
    - `pnpm nx run @work/gateway-api:lint`: pass with warmed Nx graph.
    - `pnpm lint`: pass.
    - `pnpm verify`: pass.
    - Docker-backed `pnpm db:setup && pnpm verify:full`: pass.
  - Re-ran after tightening `scope:platform` to contract-only access:
    - `pnpm nx run @work/gateway-api:lint`: pass.
    - `pnpm --filter @work/platform-api lint`: pass, warning-only.
    - `pnpm lint`: pass.
    - `pnpm verify`: pass.
    - Docker-backed `pnpm db:setup && pnpm verify:full`: pass.
  - Temporary PostgreSQL container was removed after verification.

Follow-up:

- M6-2: implement local disk Files provider, upload API, staged / attached lifecycle, cleanup, quotas,
  rate limits, disk threshold checks, Docker volume/deployment docs, and required security-reviewer pass.

## 2026-06-02

### M6-0 Dynamic Forms Mini And File Storage Proposed RFC

Scope:

- Drafted `docs/rfc/m6-dynamic-forms-file-storage.md` as a backend-first Proposed RFC.
- No feature code, dependency, lockfile, migration, or frontend implementation changed in this slice.
- Frontend configuration and submission UI remain deferred until the product prototype is confirmed.

Change set:

- Defined fixed form slots, typed fields, snapshot record values, and separate `forms.*` schema ownership.
- Chose local disk + `LocalFileStorageProvider` for the first file-storage implementation; MinIO remains a
  replaceable future provider.
- Defined a separate `files.*` schema, opaque storage keys, upload limits, MIME / extension allowlists,
  traversal protection, Docker volume persistence, and backup requirements.
- Kept file contents private: M6 does not expose a generic content-download route that authorizes by UUID
  alone. Domain modules must proxy content through their own authorization-aware APIs.
- Defined public Forms / Files ports and a Platform employee lookup port so later modules can validate
  people and file fields without cross-schema reads.
- Split M6 into backend slices M6-1 through M6-4 and deferred Web work to M6-W pending prototype review.
- Updated document index, progress board, and domain glossary.

Independent security review:

- First pass: `BLOCK`. The reviewer identified three High and five Medium RFC gaps before M6-1.
- Split definition permissions by slot family so profile and report administrators cannot edit each other's
  definitions; reserved presence slots remain 404 until M9.
- Added `staged -> attached` file lifecycle, owner-bound attachment, `files.file_references`, staged TTL
  cleanup, tenant / user quotas, upload rate limits, and disk free-space rejection plus alert logging.
- Added composite tenant FKs for Forms child rows and Files references so PostgreSQL rejects cross-tenant
  parent-child contamination even if a repository filter regresses.
- Added magic-byte detection, safe download headers, concrete form input limits, sensitive coordinated
  backup / restore requirements, and metadata-volume integrity checks.
- Updated `docs/module-contract.md` with the shared backend module exception and synchronized the service
  split timing to vNext. Updated `docs/security-baseline.md` §4.4 to the same ADR-0005 timing.
- Second pass: `BLOCK`. The original three High and five Medium findings were closed. The reviewer found
  three remaining Medium specification ambiguities.
- Synchronized the shared backend module exception into root `AGENTS.md`, not only `docs/module-contract.md`.
- Froze Files attachment as a single-reference model and added `staged -> attached` versus
  `staged -> deleting -> deleted` atomic claim rules, exact-reference idempotency, cleanup retry behavior,
  and concurrent attach / cleanup tests.
- Third pass: `BLOCK`. The second-pass findings were closed. The reviewer identified two remaining Medium
  cleanup convergence details.
- Made `staged_expires_at` mandatory for every staged object; quota accounting now includes `deleting`
  objects until disk release is confirmed. Cleanup treats an already-missing disk file as idempotent success
  so a prior database update failure can converge to `deleted`.
- Final pass: `LGTM / PASS`. The reviewer confirmed no remaining High or Medium findings. M6-0 was
  accepted on 2026-06-03 before M6-1 implementation started.

Validation:

- `git diff --check`: pass.
- `rg` consistency scan: pass. Stale progress text saying the M6 RFC did not exist was removed.
- `pnpm exec prettier --check docs/rfc/m6-dynamic-forms-file-storage.md docs/doc-index.md docs/domain-glossary.md docs/foundation-progress.md`:
  not run successfully because this new docs-only worktree has no installed `prettier` binary.
- `pnpm verify`: intentionally not run; this Proposed RFC slice changes documentation only.

Follow-up:

- Proceed with M6-1 backend foundation implementation.

## 2026-06-01

### M5-4 Roles & Permissions Delivery Verification

Scope:

- Executed `docs/tasks/m5-4-delivery-verification.md`: full local gates, PostgreSQL gates,
  Docker build, browser smoke, and M5 documentation close-out.
- No new feature scope was added. The code changes below are regressions exposed during
  delivery verification.

Validation-exposed fixes:

- Fixed `POST /roles` tenant isolation: `enterpriseId` is now derived from the authenticated
  user instead of trusting the request body. Added an E2E assertion with a forged tenant id.
- Fixed gateway local runtime: use `tsx` with the root tsconfig so decorated Nest source
  imported across workspaces starts correctly; enable decorators in the shared tsconfig.
- Mounted platform controllers below `/api/platform` in the gateway, matching the Shell and
  manifest contract. Updated the gateway-composition presence E2E paths.
- Fixed presence-web board and mine clients to unwrap backend `{ items }` envelopes. Updated
  API-client and page tests.
- Serialized E2E spec files because PostgreSQL suites share the seeded admin account; parallel
  password mutation/reset caused nondeterministic `verify:full` failures.
- Closed the security second-pass cross-tenant role authorization gap: role
  get/list/update/delete operations are scoped by the authenticated tenant, role assignment
  validates every `roleId` and the target employee against that tenant before persistence, and cross-tenant hits return
  404 to avoid existence disclosure. The same review found and closed an employee-creation
  bypass: public `POST /employees` no longer accepts `roleIds`, so assignment always goes through
  guarded `PUT /employees/:id/roles`; employee creation also derives `enterpriseId` from the
  authenticated user. `CreateEmployeeInput` and both repositories no longer allow roles during
  employee creation. Employee departments are validated against the authenticated tenant in the
  service and repositories. Repositories validate assignment role ids defensively, and auth ignores
  any persisted cross-tenant role or department contamination. Rejected role update/delete, role
  assignment, and employee department-reference writes record bounded failure audits without
  cross-tenant details. PostgreSQL treats malformed UUID paths as missing resources and truncates
  audit `resourceId` values to the schema bound, preserving 404 + failure-audit behavior for oversized
  ids. Other employee-side bare-id mutations (`updateStatus` and `resetPassword`) remain a recorded follow-up for M8
  personnel/organization work or a dedicated security slice.

Command matrix:

- `pnpm install --frozen-lockfile`: pass; lockfile unchanged.
- `pnpm verify`: pass after dependency install.
- `docker compose -f infra/docker-compose.yml up -d postgres`: pass after starting Docker
  Desktop Linux engine.
- PostgreSQL env + `pnpm db:setup`: pass; seed reports `permissionCount=12`.
- PostgreSQL env + `pnpm verify:full`: pass. Unit: 126 passed. Web: 19 passed. E2E: 39
  passed. Repository integration: 18 passed. PostgreSQL E2E: 13 passed.
- `pnpm docker:build`: pass. The first attempt hit a transient registry `ECONNRESET`; a clean
  standalone rerun built all six images successfully.
- GitHub Actions: latest pushed `main` run for M5-3 passed. This M5-4 branch needs its own CI
  run after push.

Browser smoke:

1. Pass. Started gateway + Shell against Docker PostgreSQL and signed in as `admin/admin123`.
2. Pass. Created `部门负责人` through `/platform/roles`, granting `presence:board:view` and
   `platform:employee:view`; set `profile=department`, `presence=company`, `report=self`.
3. Pass. Queried `platform.role_data_scopes`; the created role persisted exactly those three
   rows.
4. Pass. Used the M5-3 role-side UI assignment entry to assign the role to a non-admin test
   employee.
5. Pass. Authenticated as that employee. `/api/platform/auth/me` returned the three distinct
   scopes; `/api/platform/employees` returned only same-department employees, while the
   browser `/presence/board` rendered same-department and cross-department status fixtures.
   The employees Web page remains the intentional M5-3 placeholder, so profile filtering was
   verified through the authenticated gateway API. Presence fixtures were inserted directly
   into PostgreSQL for the smoke and removed afterwards.
6. Pass. The system administrator row disables edit/delete in the UI; direct PATCH and DELETE
   both returned `409 PLATFORM_ROLE_PROTECTED`. Deleting the assigned `部门负责人` role returned
   `409 PLATFORM_ROLE_IN_USE`. Native browser confirmation blocked automated prompt control,
   so the delete error assertion used the authenticated API fallback.
7. Pass. Cleared the employee role assignment with `PUT /employees/:id/roles` body
   `{ "roleIds": [] }`, then deleted `部门负责人` successfully with HTTP 200. Audit rows include
   `platform.role.create`, both `platform.employee.roles.assign` writes, and
   `platform.role.delete`.

Exit checklist:

- [x] UI configures per-data-type scopes and persists `role_data_scopes`.
- [x] `CurrentUserDto.dataScopes` applies by type: employees use `profile`; presence board
      uses `presence`.
- [x] `isSystem` roles reject update/delete with `PLATFORM_ROLE_PROTECTED`.
- [x] Assigned roles reject deletion with `PLATFORM_ROLE_IN_USE`.
- [x] `platform:role:assign` exists in manifest, seed permissions, and the seeded admin role.
- [x] Security baseline §4.4 / §5 is synchronized; prior security review has no unresolved
      M5 blocking item. Security second-pass High finding for cross-tenant role access is closed;
      employee-side bare-id mutation follow-up is recorded above.
- [x] Local `pnpm verify`, PostgreSQL `pnpm verify:full`, Docker build, and browser smoke pass.
      Latest pushed `main` CI is green; this branch CI follows after push.

Follow-up:

- Initiate M6 dynamic forms mini + file storage. Its RFC has not been created yet.

### M5-3 Role Management Web

Scope:

- Implemented `docs/tasks/m5-3-role-management-web.md` only. Backend API, contracts,
  migrations, scope parsing, organization placeholder, and employees placeholder remain unchanged.

Change set:

- Replaced `/platform/roles` placeholder with role list loading/empty/error/success states,
  system-role read-only controls, create/edit/delete flows, and backend deletion message display.
- Added platform-web runtime injection and a roles API client following the presence-web pattern;
  list endpoints unwrap `{ items }`, role updates use `PATCH`, and employee assignment sends only
  `{ roleIds }` to the encoded employee path.
- Added a grouped function-permission matrix and the `PLATFORM_DATA_TYPES` data-scope matrix with
  three data types, four editable scopes, explicit `self` defaults, and no `custom` editor.
- Added a minimal role-side user assignment UI: enter an employee ID, select roles, and replace
  that employee's role set. M8 personnel management may move this into an employee-centric UI.
- Added `PATCH` support to `@work/http-client`, platform-web Testing Library dependencies, API
  client tests, page tests, and the required lockfile update produced by `pnpm install`.

Verification:

- `pnpm install`: pass; lockfile updated by pnpm for platform-web workspace dependencies.
- `pnpm lint`: pass. Pre-existing Nx ProjectGraph and unused/non-null-assertion warnings unchanged.
- `pnpm typecheck`: pass.
- `pnpm test`: pass.
- `pnpm test:e2e`: pass.
- `pnpm build`: pass.
- `git diff --check`: pass.
- Browser smoke intentionally deferred to M5-4 per task package.

Follow-up:

- M5-4 delivery verification: run full delivery gates and browser smoke for
  role creation, per-type scope behavior, assignment, protected role behavior, and presence linkage.

## 2026-05-31

### M5-2 Role Management API

Scope:

- Implemented `docs/tasks/m5-2-role-management-api.md` only. Web role management remains M5-3.

Change set:

- Added repository `updateRole` / `deleteRole` / `countUsersWithRole` across PostgreSQL and memory implementations.
- Added `GET /roles/:id`, `PATCH /roles/:id`, and `DELETE /roles/:id`; system roles are protected and assigned roles cannot be deleted.
- Added `UpdateRoleDto`, duplicate `dataType` service validation, and memory duplicate-code behavior matching PostgreSQL.
- Switched `PUT /employees/:id/roles` from `platform:role:manage` to `platform:role:assign`.
- Added `platform.role.update` / `platform.role.delete` audit records and updated role API E2E coverage.

Verification:

- `pnpm install`: pass; lockfile unchanged.
- `pnpm lint`: pass. Pre-existing Nx ProjectGraph and unused/non-null-assertion warnings unchanged.
- `pnpm typecheck`: pass.
- `pnpm test`: pass. Unit: 99 passed, 17 PostgreSQL-gated skipped. Web: 8 passed.
- `pnpm test:e2e`: pass. Memory: 23 passed; PostgreSQL-gated: 12 skipped.
- `pnpm build`: pass.
- `git diff --check`: pass.
- PostgreSQL §10 verification: blocked locally. `localhost:5432` is not listening; `pnpm db:setup`
  fails with `connect EACCES ::1:5432` and `connect ECONNREFUSED 127.0.0.1:5432`.
  CI or a running local PostgreSQL must execute `pnpm db:setup`, `pnpm test:db`, and
  `pnpm test:e2e:postgres`.

Security review:

- `security-reviewer`: LGTM. Role CRUD and assignment permission wiring, protected/in-use
  `ApiError` envelopes, DTO validation, and audit metadata are correct.
- Closed during review: PostgreSQL audit persistence now bounds external `traceId` and `ip`
  values to their `varchar(128)` columns; PATCH duplicate `dataType` has explicit 400 coverage.
- Out-of-scope hardening follow-ups: repository unit-of-work for atomic mutation + audit;
  transactional role deletion or row locking to close the narrow count/delete concurrency
  window; align pre-existing Drizzle cascade metadata with migration SQL in a schema slice.

Follow-up:

- M5-3 Web role management UI.

### M5-1 RBAC Data Model and Scope

Scope:

- Implemented `docs/tasks/m5-1-rbac-data-model-scope.md` only. Role CRUD expansion and the
  `PUT /employees/:id/roles` guard switch remain M5-2.

Change set:

- Replaced single role `data_scope` with `platform.role_data_scopes` keyed by
  `profile | presence | report`; added `roles.is_system`.
- Changed `CurrentUserDto.dataScopes` to `Record<PlatformDataType, DataScope[]>` and
  `PlatformScopePort.resolveScope(user, dataType)`.
- Wired employee listing to `profile`, presence board to `presence`, admin seed to three
  `company` rows with `is_system=true`, and added `platform:role:assign`.
- Updated `docs/security-baseline.md` §4.4 and §5.3 for the introspection payload and model B.

Verification:

- `pnpm install`: pass; lockfile unchanged.
- `pnpm verify`: pass (`lint`, `typecheck`, `test`, `test:e2e`, `build`).
- Unit: 98 passed, 16 PostgreSQL-gated skipped. Web: 8 passed. Memory e2e: 20 passed,
  11 PostgreSQL-gated skipped.
- `git diff --check`: pass.
- `pnpm docker:build`: blocked locally because Docker Desktop Linux engine is not running
  (`//./pipe/dockerDesktopLinuxEngine` missing).
- PostgreSQL §10.1 / §10.3 verification: depends on CI. Local `postgresql-x64-17` is stopped,
  `localhost:5432` is not listening, and Docker Compose cannot start PostgreSQL for the same
  missing Docker Desktop engine. Equivalent specs cover schema shape, memory role round-trip,
  PostgreSQL role round-trip when the DB gate is enabled, scope isolation, active-role grouping,
  and dynamic manifest-derived permission seed data. CI must still run `pnpm db:setup`,
  `pnpm test:db`, `pnpm test:e2e:postgres`, seed idempotency, and the four SQL assertions in §10.3.

Security review:

- `security-reviewer`: LGTM. No scope widening, wrong-type consumer, custom/missing fallback,
  introspection payload, repository/seed consistency, or M5-2 scope-creep finding.
- Residual risk: CI PostgreSQL migration, seed idempotency, and SQL state assertions remain required.

Follow-up:

- M5-2 role management API, including duplicate `dataType` request validation and the
  `platform:role:assign` guard switch.

## 2026-05-27

### M4-4 Presence MVP Delivery Verification

Scope:

- Final M4 delivery verification slice per `docs/rfc/m4-presence-mvp.md §11`. No new feature code; no presence/api or presence/web changes.

Change set:

- Added `pnpm verify:full` script = `pnpm verify && pnpm test:db && pnpm test:e2e:postgres`. `pnpm verify` itself unchanged so local fast-path stays docker-free.
- Renamed env gate in `modules/presence/api/src/presence.e2e-spec.ts` from `RUN_POSTGRES_INTEGRATION` to `RUN_POSTGRES_E2E`, aligning with `apps/platform-api/src/platform-api.postgres.e2e-spec.ts`. This closes a latent CI gap: the `test:e2e:postgres` job in `.github/workflows/ci.yml` only sets `RUN_POSTGRES_E2E=true`, so the presence e2e suite was being silently skipped in CI before this change.
- Added `docs/runbooks/` directory; first runbook is `docs/runbooks/presence-mvp-smoke.md` covering docker postgres bring-up, `pnpm db:setup`, `pnpm verify:full`, `pnpm docker:build`, 28P01 troubleshooting tree, and 6-step browser smoke.
- Updated `docs/doc-index.md` §1 / §3 / §7 to include `docs/runbooks/*.md` in the document priority list, the responsibility table, and the "completed gaps" list.
- Updated `docs/foundation-progress.md`: M4-4 → Done, M4 整段 → Done, §6 "当前下一步" → `M5-0: 审批 MVP RFC`.
- Follow-up fix commit (driven by the findings below): added `@Public()` to `apps/platform-api/src/auth/auth.controller.ts` `login` and `password-policy`; added explicit `@Inject(PresenceStatusService)` to `presence-status.controller.ts` and `presence-board.controller.ts`; fixed two invalid `startAt > endAt` payloads plus open-ended support in `modules/presence/api/src/presence.e2e-spec.ts`.

Verification (run against local docker postgres `work/work@5432`, 2026-05-30):

- `pnpm install`: pass. (lockfile unchanged)
- `pnpm lint`: pass. Pre-existing Nx ProjectGraph and unused-parameter warnings unchanged.
- `pnpm typecheck`: pass.
- `pnpm test`: pass.
- `pnpm test:e2e`: pass (memory path).
- `pnpm build`: pass.
- `pnpm verify`: pass.
- `docker compose -f infra/docker-compose.yml up -d postgres`: pass (had to stop a native `postgresql-x64-17` holding host 5432, then `--force-recreate` so the container published 5432 — see `docs/runbooks/presence-mvp-smoke.md §6.2`).
- `pnpm db:setup`: pass; `permissionCount=11`.
- `RUN_POSTGRES_INTEGRATION=true RUN_POSTGRES_E2E=true pnpm verify:full`: pass (after the fixes below).
- `pnpm test:db` alone: pass (platform integration 10 case + presence integration 6 case = 16).
- `pnpm test:e2e:postgres` alone: pass (platform postgres e2e 5 case + presence e2e 6 case = 11). This was the first time the presence e2e actually executed (previously skipped via the env-gate bug); it surfaced the three findings below.
- `pnpm docker:build`: <PASS / FAIL — 用户填>.
- Browser smoke: <PASS / FAIL — 用户按 `docs/runbooks/presence-mvp-smoke.md §7` 6 步跑完后填结果>。
- CI: <下一次 push 后看 GitHub Actions verify + docker-build job，按结果填>。

Findings (uncovered the first time the presence e2e ran, all fixed in the follow-up commit):

- F1 (product, gateway login broken): `auth/login` and `auth/password-policy` were never marked `@Public()`. In standalone `platform-api` the `PlatformAuthGuard` is applied selectively per-route, so login was reachable; but the gateway (M4-2) registers `PlatformAuthGuard` as a global `APP_GUARD`, so unmarked routes are blocked. Result: login through gateway:3000 (the M4-3 dev entry and the deployment entry) returned 401 "未登录". Never caught because the only gateway-level login e2e (presence) was being skipped. Fix: `@Public()` on both routes (same pattern as the gateway health controller).
- F2 (product, presence DI under esbuild): `PresenceStatusController` and `PresenceBoardController` injected `PresenceStatusService` via constructor type reflection, which needs `emitDecoratorMetadata`. The vitest/tsx (esbuild) transpile does not emit it, so Nest injected `undefined` → every presence read/write threw `TypeError: Cannot read properties of undefined (reading 'createRecord')` → 500. The rest of the codebase uses explicit `@Inject(...)` tokens precisely to avoid metadata reliance; these two controllers were the only exception. Fix: explicit `@Inject(PresenceStatusService)`.
- F3 (test data): two presence e2e cases built `startAt > endAt` (default-parameter trap: `createPayload(start, undefined)` still applies the default endAt) so the API correctly rejected them with 400. Fix: `createPayload` now supports `null` for open-ended records; the cancel case uses a valid same-day range and the board case uses an open-ended record.

Assertion A1: pass. `package.json` `scripts.verify:full` exists and equals `pnpm verify && pnpm test:db && pnpm test:e2e:postgres`.
Assertion A2: pass. `modules/presence/api/src/presence.e2e-spec.ts` line 12 uses `RUN_POSTGRES_E2E`; no `RUN_POSTGRES_INTEGRATION` reference remains in this file.
Assertion A3: pass. `docs/runbooks/presence-mvp-smoke.md` exists; contains the 28P01 troubleshooting tree (容器没起 / 端口占用 / 卷旧密码 / Docker Desktop 引擎) and the 6-step browser smoke checklist.
Assertion A4: pass. `docs/doc-index.md` §1 lists `docs/runbooks/*.md` between tasks and verification-log; §3 has a `docs/runbooks/*.md` row; §7 "已补齐" lists `docs/runbooks/presence-mvp-smoke.md`.
Assertion A5: pass. `docs/foundation-progress.md` §1 总览表 M4 行 → Done；§6 当前下一步 → `M5-0: 审批 MVP RFC`；§8.1 / §8.2 / §8.3 反映 M4-4 完成、M4 整段完成。
Assertion A6: pass (2026-05-30). `RUN_POSTGRES_INTEGRATION=true RUN_POSTGRES_E2E=true pnpm verify:full` ran end-to-end green after the F1–F3 fixes; presence e2e went 0/6 → 6/6.
Assertion A7: <用户跑完后填>. `pnpm docker:build` pass.
Assertion A8: <用户跑完后填>. Browser smoke 6 步全过。

Follow-up:

- M4-2 verification-log A10 历史 "failed locally due environment" 记录保留；本切片解 28P01 + 修 e2e env gate 后该阻塞已实质闭合。M4-3 verification-log Follow-up 中关于 M4-4 交付验证集合（pnpm verify、test:db、PostgreSQL E2E、Docker build、browser smoke、CI）的项一并闭合。
- M5-0：审批 MVP RFC（`docs/rfc/m5-approval-mvp.md`），定义状态机、审批权限、事件、schema 边界。
- 可选：未来 M8 客户端交付前可考虑引入 Playwright，把 presence browser smoke 自动化（参考 `docs/runbooks/presence-mvp-smoke.md §7`）；本切片明确不引（D4）。

## 2026-05-25

### M4-1 Presence Contract Schema Repository

Change set:

- Extended `@work/presence-contract` PresenceStatusRecordDto with `enterpriseId / employeeNo / createdBy / createdAt / cancelledAt`; CreatePresenceStatusRecordInput unchanged.
- Added `modules/presence/api/src/db/migrations/0000_init_presence.sql` creating `presence` schema, `presence.status_records` table, status enum check, time range check, and three indexes per RFC §8.
- Added `modules/presence/api/src/db/migrate.ts` with `runPresenceMigrations()` maintaining `presence.schema_migrations`; CLI entry point preserved.
- Added `modules/presence/api/src/db/db.config.ts`, `postgres-error.mapper.ts`, `presence.repository.ts`, `postgres-presence.repository.ts`, `in-memory-presence.repository.ts`; PresenceRepository methods strictly per RFC §8 (listActiveRecords / listUserRecords / createRecord / cancelRecord / findOverlappingRecord).
- Added `in-memory-presence.repository.spec.ts` covering enterprise/time/scope filters, cancelled exclusion, history sort, overlap detection, open-ended overlap, and double-cancel return value.
- Added `postgres-presence.repository.integration.spec.ts` skipped unless `RUN_POSTGRES_INTEGRATION=true`; covers create/list/cancel round trip, double-cancel, scope filters, user history, overlap rules, and check-constraint rejection.
- Added `pg` dependency and `@types/pg` devDependency to `modules/presence/api/package.json`; added `@work/errors` workspace dependency for ApiError reuse.
- Added `pnpm db:migrate:presence` script; chained into `pnpm db:setup`; extended `pnpm test:db` to include the presence integration spec.

Verification:

- `pnpm install`: pass. `pnpm-lock.yaml` updated with `pg@^8.13.1` and `@types/pg@^8.11.10` entries for `@work/presence-api`.
- `pnpm lint`: pass.
- `pnpm typecheck`: pass.
- `pnpm test`: pass. New file `modules/presence/api/src/db/in-memory-presence.repository.spec.ts` contributes 7 tests; Postgres integration spec skipped in the normal unit run.
- PostgreSQL path: `$env:RUN_POSTGRES_INTEGRATION='true'; pnpm db:setup` first hit sandbox `spawn EPERM` in tsx/esbuild; rerun outside sandbox reached PostgreSQL and failed with `28P01` password authentication failure for user `work`. Therefore `pnpm test:db` was not run locally and remains CI-covered; presence integration spec has 6 gated cases.
- Assertion 1: `modules/presence/contract/src/status.dto.ts` exports `PresenceStatusRecordDto` with all 14 fields including `enterpriseId / employeeNo / createdBy / createdAt / cancelledAt`.
- Assertion 2: `modules/presence/api/src/db/migrations/0000_init_presence.sql` creates schema `presence`, table `presence.status_records` with 15 columns including `updated_at timestamptz NOT NULL DEFAULT now()`, the status enum CHECK, the time range CHECK, and three indexes (`status_records_user_start_idx`, `status_records_department_start_idx`, `status_records_status_start_idx`). No FK references `platform.*`.
- Assertion 3: `modules/presence/api/src/db/migrate.ts` calls `CREATE SCHEMA IF NOT EXISTS presence` and writes to `presence.schema_migrations`, not `platform.schema_migrations`.
- Assertion 4: `PresenceRepository` interface in `presence.repository.ts` has exactly 5 methods (`listActiveRecords`, `listUserRecords`, `createRecord`, `cancelRecord`, `findOverlappingRecord`).
- Assertion 5: `grep -R "apps/platform-api" modules/presence` returns no source matches; `grep -R "import .* from .*apps/" modules/presence` returns no matches.
- Assertion 6: `grep -R "platform\." modules/presence/api/src/db` returns no matches in repository or migration files (only the `presence.` prefix appears in SQL).
- Assertion 7: Root `package.json` `db:migrate:presence` script exists and `db:setup` chains it between `db:migrate` and `db:seed`; `test:db` includes both platform and presence integration spec paths.
- Assertion 8: `presence.module.ts`, `presence-status.service.ts`, `presence-board.controller.ts`, `presence-status.controller.ts`, `apps/gateway-api/src/gateway.module.ts`, `apps/platform-api/src/platform.module.ts` are not modified by this slice.

Follow-up:

- M4-2: presence API, permission guard wiring, audit; presence-api process entry, gateway-api → PlatformModule import, PlatformScopeService injection token export in `@work/platform-contract`.
- Module-contract §7.1.6 platform export inventory should be revisited when M4-2 starts to confirm whether PlatformScopeService injection token needs to be re-exported through `@work/platform-contract` before consumption.

### M4-2 Presence API Permission Audit

Change set:

- Cleared M4-1 deviation: `PresenceStatusRecordDto.enterpriseId/employeeNo/createdBy/createdAt` are required again; `cancelledAt` stays optional.
- Removed `?? ''` dead code patches in `modules/presence/api/src/db/in-memory-presence.repository.ts` (lines 92 and 101) introduced by the M4-1 DTO-optional workaround.
- Added `packages/platform-contract/src/scope.ts` exposing `PLATFORM_SCOPE_SERVICE` token + `PlatformScopePort` interface and `PlatformScope / PlatformScopeKind` types.
- Added `packages/platform-contract/src/audit.ts` exposing `PLATFORM_AUDIT_SERVICE` token + `PlatformAuditPort` interface.
- Added `apps/platform-api/src/audit/platform-audit.service.ts` implementing `PlatformAuditPort` by delegating to `PLATFORM_REPOSITORY.recordAuditLog`.
- Updated `apps/platform-api/src/scope/platform-scope.service.ts` to `implements PlatformScopePort` and to import `PlatformScope / PlatformScopeKind` from `@work/platform-contract`; resolution logic unchanged.
- Updated `apps/platform-api/src/platform.module.ts`: providers add `PlatformAuditService` and `useExisting` bindings for both `PLATFORM_SCOPE_SERVICE` and `PLATFORM_AUDIT_SERVICE`; `PermissionGuard` provider keeps its slot but is now imported from `@work/nest-common` (class physically migrated); exports expose `PlatformAuthGuard`, `PermissionGuard`, `AuthService`, `PLATFORM_SCOPE_SERVICE`, `PLATFORM_AUDIT_SERVICE`.
- Added `apps/platform-api/src/index.ts` exporting `PlatformModule` and `PlatformAuthGuard` for cross-package consumption.
- Migrated `RequirePermissions` decorator and `PermissionGuard` class from `apps/platform-api/src/rbac/` into `packages/nest-common/src/auth/`; added new `Public` decorator and `RequestWithAuth / CurrentUserAuthSnapshot / buildAuthAuditContext` interfaces in the same directory.
- Deviation: `packages/nest-common/src/auth/permission.guard.ts` uses `constructor(private readonly reflector: Reflector)` instead of the task draft's `@Inject(Reflector)` parameter decorator because `packages/nest-common` does not enable parameter decorators; Nest still resolves `Reflector` by type metadata in consuming apps.
- Updated `apps/platform-api/src/auth/platform-auth.guard.ts` to also short-circuit when `IS_PUBLIC_ROUTE_METADATA` is set (inject `Reflector`); other behaviour unchanged.
- Updated import paths in platform-api controllers to source `RequirePermissions / PermissionGuard` from `@work/nest-common`.
- Added `packages/nest-common/package.json` peer/dev dependency on `@nestjs/core` because the migrated `PermissionGuard` imports `Reflector` from `@nestjs/core`.
- Added `packages/event-bus/src/event-bus.token.ts` exposing `EVENT_BUS` Symbol token.
- Added `modules/presence/api/src/db/presence-db.module.ts` providing `PRESENCE_DB_POOL` + `PresenceDbPoolLifecycle` (mirrors platform DbModule pattern, separate Pool from platform — same database, separate pool).
- Added `modules/presence/api/src/db/presence-repository.token.ts` exposing `PRESENCE_REPOSITORY` Symbol token.
- Rewrote `modules/presence/api/src/status/presence-status.service.ts` as the real service injecting `PRESENCE_REPOSITORY`, `PLATFORM_SCOPE_SERVICE`, `PLATFORM_AUDIT_SERVICE`, `EVENT_BUS`; implements `getBoard / listOwnRecords / createRecord / cancelRecord` with scope-aware filtering, overlap conflict detection, audit emission, and `presence.status.changed` event publishing.
- Rewrote `modules/presence/api/src/status/presence-status.controller.ts` and `modules/presence/api/src/status/presence-board.controller.ts` to use `@RequirePermissions(...)` from `@work/nest-common`, extract `currentUser` from request, and build audit context via `buildAuthAuditContext`.
- Rewrote `modules/presence/api/src/presence.module.ts`: `imports: [PlatformModule, PresenceDbModule]`; providers include `PostgresPresenceRepository` (Pool injected), `PRESENCE_REPOSITORY` (useExisting Postgres), `EVENT_BUS` (useFactory new MemoryEventBus), `PresenceStatusService`.
- Updated `modules/presence/api/package.json` to add workspace dependencies `@work/platform-api`, `@work/platform-contract`, `@work/nest-common`, `@work/event-bus`, and devDependencies `@nestjs/core`, `@nestjs/platform-express`, `@nestjs/testing`, `supertest`, `@types/supertest`.
- Rewrote `apps/gateway-api/src/gateway.module.ts`: `imports: [PlatformModule, PresenceModule]`; providers register two `APP_GUARD` entries (`PlatformAuthGuard`, `PermissionGuard`).
- Updated `apps/gateway-api/src/system/health.controller.ts` to mark all routes `@Public()`.
- Updated `apps/gateway-api/package.json` to add workspace dependencies `@work/platform-api`, `@work/platform-contract`, `@work/nest-common`, and devDependencies `@nestjs/testing`, `supertest`, `@types/supertest`.
- Added `modules/presence/api/src/status/presence-status.service.spec.ts` covering create success/conflict/no-department, cancel by owner/manager/forbidden/missing, getBoard for scope=self/company/department/department_tree/degraded-self.
- Added `modules/presence/api/src/presence.e2e-spec.ts` (gated by `RUN_POSTGRES_INTEGRATION=true`) covering 401 (no token), 403 (insufficient permission), 200 create, 409 overlap, 200 cancel, board scope filtering.
- Deviation: the presence e2e spec runs the real `GatewayModule` with `configurePlatformHttp(app, { globalPrefix: 'api' })`, so platform helper routes are mounted at `/api/auth`, `/api/roles`, and `/api/employees` in the gateway process rather than `/api/platform/...`; this matches the current gateway module mounting shape and avoids changing platform controllers.
- Updated `vitest.e2e.config.mts` and root `test:e2e:postgres` so the presence e2e file under `modules/**` is discoverable.
- Updated `docs/module-contract.md §7.1`: corrected `PlatformScopeService` injection examples/templates to token + interface; added `PLATFORM_AUDIT_SERVICE` to the available outlets and removed it from the pending outlets list.
- Updated `docs/foundation-progress.md §1 / §6 / §8.1 / §8.2 / §8.3` to move M4-2 to Done and set M4-3 as next slice.
- Updated `docs/platform-core.md §5` to mention that business modules inject `PlatformScopePort` via `PLATFORM_SCOPE_SERVICE` from `@work/platform-contract`.

Verification:

- `pnpm install`: pass. `pnpm-lock.yaml` updated naturally for the new workspace dependencies and `@types/supertest` / `supertest` entries.
- `pnpm lint`: pass. Existing Nx ProjectGraph warnings remain; existing warnings remain for `apps/platform-api/src/users/employee.controller.ts` non-null assertion and `apps/workbench-shell/src/module-registry/load-remote-module.ts` `_descriptor`.
- `pnpm typecheck`: pass.
- `pnpm test`: pass. 15 files / 90 tests passed; 2 Postgres integration files skipped in normal unit run. New `presence-status.service.spec.ts` contributes 12 tests.
- `RUN_POSTGRES_INTEGRATION=true pnpm test:db`: failed locally after sandbox rerun outside sandbox with PostgreSQL `28P01` password authentication failure for user `work`; both gated suites loaded, then failed in beforeAll DB connection. This is the same local DB auth blocker recorded in M4-1, not a skipped command.
- `RUN_POSTGRES_INTEGRATION=true pnpm test:e2e:postgres`: failed locally after sandbox rerun outside sandbox with PostgreSQL `28P01` password authentication failure for user `work` while the presence e2e spec invoked `pnpm db:setup`. The suite loaded and remains CI-coverable once DB credentials are valid.
- `pnpm build`: pass.
- `git diff --check`: pass.
- Assertion 1: pass. `modules/presence/contract/src/status.dto.ts` declares `enterpriseId / employeeNo / createdBy / createdAt` as required (no `?`) and `cancelledAt` as optional.
- Assertion 2: pass. `modules/presence/api/src/db/in-memory-presence.repository.ts` no longer contains `?? ''` after `b.createdAt` on lines 92 or 101.
- Assertion 3: pass. `packages/platform-contract/src/scope.ts` and `packages/platform-contract/src/audit.ts` exist; `packages/platform-contract/src/index.ts` re-exports both modules; tokens are declared with `Symbol.for(...)`.
- Assertion 4: pass. `apps/platform-api/src/platform.module.ts` exports `PlatformAuthGuard`, `PermissionGuard`, `AuthService`, `PLATFORM_SCOPE_SERVICE`, `PLATFORM_AUDIT_SERVICE`; providers register `PermissionGuard` from `@work/nest-common` and both `useExisting` bindings.
- Assertion 5: pass. `packages/nest-common/src/auth/` contains four files (`public.decorator.ts`, `permission.guard.ts`, `request-with-auth.ts`, `require-permissions.decorator.ts`); `packages/nest-common/src/index.ts` re-exports them; `apps/platform-api/src/rbac/require-permissions.decorator.ts` and `apps/platform-api/src/rbac/permission.guard.ts` no longer exist.
- Assertion 6: pass. `apps/gateway-api/src/gateway.module.ts` imports `[PlatformModule, PresenceModule]` and registers two `APP_GUARD` providers using `PlatformAuthGuard` and `PermissionGuard`.
- Assertion 7: pass. `modules/presence/api/src/presence.module.ts` imports `[PlatformModule, PresenceDbModule]`, declares `PRESENCE_REPOSITORY` provider using `useExisting: PostgresPresenceRepository`, and declares `EVENT_BUS` provider using `useFactory: () => new MemoryEventBus()`.
- Assertion 8: pass. `pnpm typecheck` passes for every workspace package.
- Assertion 9: pass. `pnpm test` passes; `presence-status.service.spec.ts` has 12 green tests and asserts audit action / metadata and `presence.status.changed` event payload.
- Assertion 10: failed locally due environment. With `RUN_POSTGRES_INTEGRATION=true`, `pnpm test:e2e:postgres` loaded the Postgres-gated presence e2e suite, but local `pnpm db:setup` failed on PostgreSQL `28P01` password authentication for user `work`, so the 6 scenarios could not execute locally.
- Assertion 11: pass. `docs/module-contract.md §7.1.6` lists `PLATFORM_SCOPE_SERVICE` and `PLATFORM_AUDIT_SERVICE` under available outlets; the previous "platform audit service" entry under pending outlets is removed.

Follow-up:

- M4-3 presence Web 页面（看板、登记表单）按 M4-2 已可用 API 接入。
- 平台员工 / 部门 lookup service 仍在 §7.1.6 待补列表，由后续业务切片按需扩出。
- `PresenceRepository.cancelRecord` 当前接口签名只接 `recordId / actorUserId / cancelledAt`，未强制 `enterpriseId` 隔离；后续若引入跨企业角色须扩签名加 `enterpriseId`。当前 RBAC 不下发跨企业 token，无法触发。
- M7 时把 `EVENT_BUS` provider 从 `MemoryEventBus` 切换为 Redis Stream client；`PLATFORM_SCOPE_SERVICE` / `PLATFORM_AUDIT_SERVICE` 实现切换为 HTTP introspection client。

### M4-3 Presence Web

Change set:

- Closed the M4-2 follow-up by changing `PermissionGuard` to explicit `constructor(@Inject(Reflector) ...)`, removing reliance on emitted constructor metadata in esbuild-driven test environments.
- Enabled `experimentalDecorators` only in `packages/nest-common/tsconfig.json` so the source-only package can typecheck parameter decorator syntax; `emitDecoratorMetadata` remains unset.
- Added `WorkWebModuleRuntime` to `@work/platform-sdk` with `currentUser` plus a baseUrl-scoped `createHttpClient` factory; `WorkWebModule` now supports optional `setRuntime`.
- Updated `apps/workbench-shell` to call `moduleRegistry.applyRuntime` after successful bootstrap and to create module HTTP clients using `readAccessToken()` plus the shell unauthorized handler.
- Switched `apps/workbench-shell` Vite dev proxy from `/api/platform -> 3001` to `/api -> 3000`, so dev requests go through gateway and cover `/api/presence/*`.
- Implemented `modules/presence/web` runtime singleton, `PresenceApiClient`, `StatusBadge`, real board page, and real register page against M4-2 endpoints.
- Added node-env API client unit coverage and jsdom React component coverage for board/register pages via `vitest.web.config.mts` and React Testing Library; root devDependencies include the packages required by the root web test config transform/setup context.
- Added `docs/module-contract.md §7.2` with Web module runtime injection rules; updated `docs/foundation-progress.md` and `docs/rfc/m4-presence-mvp.md §3` to reflect M4-3 completion.

Verification:

- Assertion A1: `git grep -E "from '@work/platform-api'" modules/presence/web/` produced no matches; `git grep "apps/platform-api" modules/presence/web/` produced no matches.
- Assertion A2: `git grep -E "window\.(localStorage|sessionStorage)|document\.cookie" modules/presence/web/` produced no matches.
- Assertion A3: `git grep "@work/workbench-shell\|apps/workbench-shell" modules/presence/web/` produced no matches.
- Assertion A4: `Select-String -Path packages/nest-common/src/auth/permission.guard.ts -Pattern '@Inject\(Reflector\)'` matched once.
- Assertion A5: `pnpm typecheck` pass.
- Assertion A6: `pnpm lint` pass. Existing warnings remain unchanged for Nx ProjectGraph cache, `apps/im-adapter-api/src/providers/openim-provider.service.ts` unused stub parameters, `apps/platform-api/src/users/employee.controller.ts` non-null assertion, and `apps/workbench-shell/src/module-registry/load-remote-module.ts` unused `_descriptor`.
- Assertion A7: `pnpm test:unit` pass; includes `modules/presence/web/src/api/presence-api-client.spec.ts`.
- Assertion A8: `pnpm test:web` pass; includes `PresenceBoardPage.spec.tsx` and `RegisterStatusPage.spec.tsx`.
- Assertion A9: `pnpm --filter @work/workbench-shell build` pass; `dist/assets` contains built chunks for `PresenceBoardPage` and `RegisterStatusPage`.
- Assertion A10: manual verification pending. Required manual smoke: terminal A `pnpm --filter @work/gateway-api start:dev` (3000), terminal B `pnpm --filter @work/workbench-shell dev` (5173 proxy `/api` to 3000), then browser login, open `/presence/board`, open `/presence/register`, submit a record, confirm it appears in "我的最近记录", cancel it, confirm it becomes "（已取消）", and refresh board.
- Assertion A11: pass. `getPresenceApi()` is only called inside `useCallback` loaders/handlers in `PresenceBoardPage` and `RegisterStatusPage`; module top-level imports do not evaluate the cached runtime.

Follow-up:

- M4-4 should run the broader delivery verification set: `pnpm verify`, database integration, PostgreSQL E2E, Docker build, browser smoke, and CI.
- The runtime hook intentionally does not implement the wider `PlatformSDK.setup` surface; that remains a later platform-web capability.

### M3.5-G Cross-schema Data Access Rules

Change set:

- Added `docs/module-contract.md §7.1` covering terminology, allowed channels (inject platform service, HTTP, event subscription), absolute prohibitions (cross-schema JOIN, schema/internal-service imports), repository/service engineering boundaries, scenario templates, the current platform exports inventory, the future export workflow, M7 compatibility promise, and review notes.
- Appended a pointer in `docs/foundation-blueprint.md §5` to `docs/module-contract.md §7.1` so module authors find the engineering rules from the high-level data boundary section.
- Updated `docs/foundation-progress.md` §1, §6, and §6.1 to reflect M3.5 closure and M4-1 as the next slice.

Verification:

- `pnpm lint`: pass.
- `pnpm typecheck`: pass.
- `pnpm test`: pass.
- Assertion 1: `docs/module-contract.md` contains a §7.1 heading with subsections 7.1.1 through 7.1.8.
- Assertion 2: §7.1.3 explicitly lists "任何 SQL 同时引用两个 schema 的表" as absolutely prohibited and includes JOIN, UNION, 子查询, and CTE.
- Assertion 3: §7.1.5 typical scenario table includes "按当前用户数据范围过滤自己模块的列表", "需要平台员工 / 部门基础信息", "业务写操作记录审计", and "响应平台状态变化（员工禁用、角色变更）".
- Assertion 4: §7.1.6 marks `PlatformScopeService` as currently available, and lists platform employee / department lookup service plus platform audit service as pending exports that are not in M3.5-G scope.
- Assertion 5: `docs/foundation-blueprint.md` §5 ends with a sentence linking to `docs/module-contract.md §7.1` and containing "具体落地规则".
- Assertion 6: `docs/foundation-progress.md` §6.1 lists M3.5-G as Done with the 2026-05-25 timestamp and references verification-log anchor `M3.5-G Cross-schema Data Access Rules`.
- No source code, configuration, or lockfile was modified by this slice.

Follow-up:

- M4-1: presence contract、schema、repository.
- Optional automation (not in this slice): CI grep against `from ['"]platform\.` / `JOIN platform\.` in module sources; Nx project boundary lint for module imports.

## 2026-05-24

### M3.5-F Shell Router

Change set:

- Added `react-router-dom@^6.28.0` to `apps/workbench-shell` and regenerated `pnpm-lock.yaml` through `pnpm install`.
- Replaced the Shell's hand-rolled `pushState` / `popstate` route state with `BrowserRouter`, `Routes`, `Route`, `NavLink`, `React.lazy`, and one Suspense fallback.
- Added `buildModuleRouteTable(modules)` to flatten module routes in registry order and throw on duplicate normalized paths at startup.
- Removed `resolveShellRoute`, `findRouteMatch`, `findAnyRoute`, `RouteMatch`, and `ShellRouteResolution` from `navigation.ts`.
- Split route rendering into `AppShell`, `RequirePermission`, `UnknownPathView`, and the allowed `RouteErrorBoundary`; `LoginView` remains outside the router.
- Updated `navigation.spec.ts` to keep `buildNavigationItems` coverage and add three `buildModuleRouteTable` cases, including duplicate path throws.

Verification:

- `pnpm install`: pass. Added only `react-router-dom@6.30.3` and its `react-router` / `@remix-run/router` transitive entries to the lockfile; no `jsdom`, `happy-dom`, or `@testing-library/react` dependency was added.
- `pnpm lint`: pass. Existing Nx ProjectGraph warnings remain; existing warnings remain for task-required `request.currentUser!`, `_query`, and `_descriptor`.
- `pnpm typecheck`: pass.
- `pnpm test`: pass. 13 files / 71 tests passed; PostgreSQL repository integration tests skipped in the normal unit run. `apps/workbench-shell/src/app/navigation.spec.ts` has 4 tests, including 3 `buildModuleRouteTable` tests.
- `pnpm test:e2e`: pass. Memory E2E 20 tests passed; PostgreSQL E2E skipped in the normal E2E run.
- `pnpm build`: pass. Vite emitted independent chunks for `PresenceBoardPage`, `RegisterStatusPage`, `OrganizationPage`, `RolesPage`, `EmployeesPage`, and `PlatformAdminPlaceholder`; the main `index-*.js` keeps only module manifest strings and dynamic import chunk references for those pages.
- §6.2 assertion 1: `apps/workbench-shell/package.json` contains `"react-router-dom": "^6.28.0"` and `pnpm-lock.yaml` contains the resolved `react-router-dom@6.30.3`.
- §6.2 assertion 2: `navigation.ts` exports `buildModuleRouteTable` and no longer contains `resolveShellRoute`, `findRouteMatch`, `findAnyRoute`, `RouteMatch`, or `ShellRouteResolution`.
- §6.2 assertion 3: `navigation.spec.ts` passed with `buildModuleRouteTable` cases for flattening/normalization, cross-module duplicate normalized paths, and same-module duplicate paths.
- §6.2 assertion 4: `App.tsx` contains no `pushState` or `popstate`; `BrowserRouter` appears once through the router import.
- §6.2 assertion 5: Chrome headless CDP smoke against `PLATFORM_REPOSITORY_DRIVER=memory` platform-api and Vite Shell passed: 5.a login to `/` shows `WorkbenchHome` and menu order `组织架构 / 员工管理 / 角色权限 / 在位看板 / 状态登记`; 5.b clicking `在位看板` changes URL to `/presence/board`, renders `PresenceBoardPage`, and applies `shell__nav-item--active`; 5.c browser history back/forward switches `/` and `/presence/board`; 5.d direct `/presence/board` load recovers login state and renders the board; 5.e direct `/this/does/not/exist` shows `页面不存在`; 5.f skipped because current memory seed has no authorized menu path without a registered route; 5.g logout returns to LoginView and re-login from `/` returns to `WorkbenchHome`.
- §6.2 assertion 6: automated regression is covered by `pnpm test` for `buildModuleRouteTable` / `buildNavigationItems`; browser behavior is covered by the Chrome headless smoke above.

Follow-up:

- M3.5-G 跨 schema 数据访问规则文档化（module-contract.md 增加章节）。

### M3.5-E Platform Scope Service

Change set:

- Added `PlatformScopeService.resolveScope` that turns `CurrentUserDto.dataScopes` plus `departmentId` / `enterpriseId` into a `PlatformScope { kind, userId, enterpriseId, departmentId?, departmentIds[], degradedFromCustom }`. Multi-role effective scope is `company > department_tree > department > self`; `custom` and empty scope lists degrade to `self`.
- Added `PlatformRepository.listDescendantDepartmentIds(parentId, enterpriseId)` with PostgreSQL `WITH RECURSIVE` implementation and memory store BFS implementation; both only return `status='active'` departments within the same enterprise.
- Reworked `GET /api/platform/employees`: `EmployeeService.listEmployees(currentUser)` now resolves the caller's scope and filters in-memory. Cross-enterprise rows are rejected unconditionally.
- Registered `PlatformScopeService` in `PlatformModule` providers.
- Expanded service unit tests, memory store tests, PostgreSQL repository integration tests, memory E2E, and PostgreSQL E2E with scope-aware employee list assertions.
- Rewrote `docs/platform-core.md` §5 with resolution rules, custom/department degradation rules, and a consumer filter template.

Verification:

- `pnpm install`: pass. Workspace already up to date; pnpm emitted a non-fatal metadata fetch warning through `127.0.0.1:10808`.
- `pnpm lint`: pass. Existing Nx ProjectGraph warnings remain; warnings remain for task-required `request.currentUser!`, existing `_query` in `modules/presence/api/src/status/presence-status.service.ts`, and existing `_descriptor` in `apps/workbench-shell/src/module-registry/load-remote-module.ts`.
- `pnpm typecheck`: pass.
- `pnpm test`: pass. 13 files / 71 tests passed; PostgreSQL repository integration tests skipped in the normal unit run.
- `pnpm test:e2e`: pass. Memory E2E 20 tests passed; PostgreSQL E2E skipped in the normal E2E run.
- `pnpm build`: pass.
- PostgreSQL path: `$env:DATABASE_URL='postgresql://work:work@localhost:5432/work_platform'; pnpm db:setup` failed locally with PostgreSQL password authentication failure for user `work`; therefore `pnpm test:db` and `pnpm test:e2e:postgres` were not run locally and remain CI-covered.
- §6.2 assertion 1: `platform-scope.service.spec.ts` has 10 tests and all passed, including `degrades custom to self` and `expands department_tree with descendants`.
- §6.2 assertion 2: `auth.service.spec.ts` remained at 19 passed tests after adding only the required repository mock method for the new interface.
- §6.2 assertion 3: memory E2E test `lets admin with company scope see employees from the enterprise` verifies admin/company sees enterprise employees.
- §6.2 assertion 4: memory E2E test `limits department scoped employees to their own department` verifies same-department visibility and excludes other departments plus admin.
- §6.2 assertion 5: memory E2E tests `limits self scoped employees to themselves` and `degrades custom scoped employees to self` verify self-only visibility and custom-to-self behavior; service spec covers `degradedFromCustom=true`.
- §6.2 assertion 6: memory E2E test `includes descendant departments for department_tree scoped employees` verifies parent + child department visibility.
- §6.2 assertion 7: PostgreSQL E2E test `filters employees by company, department, self, custom, department_tree, and enterprise` covers cross-enterprise rejection, but local PostgreSQL auth failed before execution; CI remains the authority for this path.

Follow-up:

- M3.5-F Shell 引入 react-router-dom@6，路由拆组件。

## 2026-05-23

### M3.5-D Password Change and Reset

Change set:

- Added `POST /api/platform/auth/change-password` for authenticated users to change their own password after verifying the old password.
- Added `PUT /api/platform/employees/:id/password`, protected by `platform:employee:manage`, for administrators to reset employee passwords.
- Added `PlatformRepository.updatePassword`; PostgreSQL updates `platform.local_identities` and `platform.employees` in one transaction, while the memory store updates both records in sequence.
- Added `CurrentUserDto.mustChangePassword` and `ChangePasswordInput` / `ResetEmployeePasswordInput` contract types.
- Added password-change and reset audit coverage for `auth.password.change` and `platform.employee.password.reset`.
- Expanded `auth.service.spec.ts`, platform write-audit tests, memory store tests, PostgreSQL repository integration tests, memory E2E, and PostgreSQL E2E.
- Updated `docs/platform-core.md` §3.3 and `docs/foundation-progress.md` §6/§6.1.

Verification:

- `pnpm install`: pass. Workspace already up to date.
- `pnpm lint`: pass. Existing Nx ProjectGraph warnings remain; existing unused-parameter warnings remain in `modules/presence/api/src/status/presence-status.service.ts` and `apps/workbench-shell/src/module-registry/load-remote-module.ts`.
- `pnpm typecheck`: pass.
- `pnpm test`: pass. 12 files / 60 tests passed; PostgreSQL integration tests skipped in the normal unit run.
- `pnpm test:e2e`: pass. Memory E2E 15 tests passed; PostgreSQL E2E skipped in the normal E2E run.
- `pnpm build`: pass.
- PostgreSQL path: `$env:DATABASE_URL='postgresql://work:work@localhost:5432/work_platform'; pnpm db:setup` failed locally with PostgreSQL password authentication failure for user `work`; therefore `pnpm test:db` and `pnpm test:e2e:postgres` were not run locally and remain CI-covered.
- `auth.service.spec.ts` 用例数：14 -> 19。
- §6.2 assertion 1: `auth.service.spec.ts` increased from 14 to 19 tests and all passed.
- §6.2 assertion 2: memory E2E test `changes the admin password and lets administrators reset employee passwords` verifies that after admin self-change, old-password login returns 401, new-password login succeeds, and `mustChangePassword=false`.
- §6.2 assertion 3: the same memory E2E test verifies that after administrator reset, the employee logs in with the new password and `mustChangePassword=true`.
- §6.2 assertion 4: PostgreSQL repository integration test `clears lockout state when updating passwords` covers `failed_attempts=0` and `locked_until=NULL` after `updatePassword`.
- §6.2 assertion 5: memory E2E test verifies a normal employee calling `PUT /employees/:id/password` receives 403.
- §6.2 assertion 6: `auth.service.spec.ts` test `rejects changePassword when the old password is wrong without updating password state` verifies 401 "原密码错误", no `updatePassword`, and no login failed-attempt update; memory E2E also observes `failedAttempts=0` after a wrong old-password change attempt.

Follow-up:

- M3.5-E Platform 数据范围 resolver（PlatformScopeService）。

### M3.5-C Login Failure Audit and Lockout

Change set:

- Replaced `PlatformRepository.validatePassword` with `findLocalIdentityByAccount` and `updateLocalIdentitySecurityState`; PostgreSQL and memory implementations now expose the same local identity security-state boundary.
- Rewrote `AuthService.login` to check active lockout before password verification, audit disabled/locked/wrong-password attempts, update failed-attempt counters, lock for 15 minutes after 5 failures, reset counters on success, and keep unknown accounts unaudited.
- Added `lockDurationMinutes` to `PasswordPolicyDto` and `getPasswordPolicy()`.
- Expanded `auth.service.spec.ts`, memory store tests, PostgreSQL repository integration tests, memory E2E, and PostgreSQL E2E for lockout and local identity state.
- Updated `docs/security-baseline.md` §3.2/§3.4/§15, `docs/platform-core.md` §3.2, and `docs/foundation-progress.md` §6/§6.1.

Verification:

- `pnpm install`: pass. Workspace already up to date; pnpm emitted a non-fatal metadata fetch warning through `127.0.0.1:10808`.
- `pnpm lint`: pass. Existing Nx ProjectGraph warnings remain; existing unused-parameter warnings remain in `modules/presence/api/src/status/presence-status.service.ts` and `apps/workbench-shell/src/module-registry/load-remote-module.ts`.
- `pnpm typecheck`: pass.
- `pnpm test`: pass. 12 files / 52 tests passed; PostgreSQL integration tests skipped in the normal unit run.
- `pnpm test:e2e`: pass. Memory E2E 14 tests passed; PostgreSQL E2E skipped in the normal E2E run.
- `pnpm build`: pass.
- PostgreSQL path: `$env:DATABASE_URL='postgresql://work:work@localhost:5432/work_platform'; pnpm db:setup` failed locally with PostgreSQL password authentication failure for user `work`; Docker Desktop engine was not running, so `pnpm test:db` and `pnpm test:e2e:postgres` were not run locally and remain CI-covered.
- `auth.service.spec.ts`用例数：6 -> 14。
- §6.2 assertion 1: `auth.service.spec.ts` increased from 6 to 14 tests and all passed.
- §6.2 assertion 2: `auth.service.spec.ts` test `rejects locked accounts before checking the password` and memory E2E test `locks after five wrong passwords and rejects the correct password while locked` verify that a correct password during lockout still returns 401 with the lockout message.
- §6.2 assertion 3: `auth.service.spec.ts` test `resets the failed-attempt base after an expired lock` verifies `failedAttempts: 1` rather than 6 after an expired lock.
- §6.2 assertion 4: `auth.service.spec.ts` test `does not write audit logs for unknown accounts` verifies unknown accounts do not call `recordAuditLog`.
- §6.2 assertion 5: `auth.service.spec.ts` test `returns the lock duration in the password policy` verifies `lockDurationMinutes: 15`.

Follow-up:

- M3.5-D 首次登录改密 + 管理员重置密码端点。

### M3.5-B2 Phantom Token ADR

Change set:

- Added `docs/adr/0004-cross-process-auth-phantom-token.md` to record the accepted Phantom Token cross-process authentication decision.
- Added `docs/security-baseline.md` §4.4 for cross-process authentication: external opaque token, `/auth/me` introspection, M4-M6 in-process identity injection, and M7 internal short-lived JWT.
- Added `docs/platform-core.md` §3.1 to document `GET /api/platform/auth/me` as the introspection entry for gateway and business services.
- Updated `docs/foundation-progress.md` so M3.5-B2 is Done and the next slice is M3.5-C 登录失败审计 + 锁定策略落地.

Verification:

- `git status --short` confirmed this slice changes only the 5 intended `.md` files; the untracked task package `docs/tasks/m3-5-b2-adr-phantom-token.md` is intentionally excluded from the commit.
- §6.2 A1: ADR status is `Accepted`.
- §6.2 A2: ADR background records that gateway has no `platform` database connection and needs a cross-process token verification mode.
- §6.2 A3: ADR decision 1 keeps the external token opaque instead of JWT and cites immediate revocation under security-baseline §4.1.
- §6.2 A4: ADR decision 2 reuses `GET /api/platform/auth/me` for introspection and does not add a new endpoint.
- §6.2 A5: ADR decision 3 phases M4-M6 as introspection plus in-process identity injection, and M7 as short-lived internal JWT.
- §6.2 A6: ADR decision 4 allows introspection caching with TTL no more than 60 seconds.
- §6.2 A7: ADR decision 5 forbids business modules from directly connecting to the `platform` database to verify tokens.
- §6.2 A8: ADR relationship section references ADR-0003, security-baseline §4, and platform-core §3.
- §6.2 A9: ADR implementation timing states the M4-M6 guard lands with M4-2, the internal JWT lands with M7, and this ADR requires no immediate code changes.
- §6.2 B10: `docs/security-baseline.md` §4.4 matches the ADR decision and keeps §4.1/§4.2/§4.3 and §5 numbering intact.
- §6.2 B11: `docs/platform-core.md` §3.1 documents `/auth/me` introspection and references ADR-0004.

Follow-up:

- M3.5-C 登录失败审计 + 锁定策略落地。

## 2026-05-22

### M3.5-B Gateway Boundary ADR

Change set:

- Added `docs/adr/0003-gateway-boundary.md` to record the accepted gateway boundary decision.
- Updated the two gateway descriptions in `docs/architecture.md` so M4-M6 is described as an API composition host and M7+ as a thin edge gateway.
- Added the M7 business-service split deliverable to `docs/foundation-blueprint.md`.
- Updated `docs/foundation-progress.md` so the next slice is M3.5-B2 ADR-0004 Phantom Token.

Verification:

- `git status --short` / tracked diff confirmed this slice changes only the 5 intended `.md` files; the untracked task package `docs/tasks/m3-5-b-adr-gateway-boundary.md` is intentionally excluded from the commit.
- §6.2 A1: ADR status is `Accepted`.
- §6.2 A2: ADR background records the drift between in-process implementation and reverse-proxy style documentation.
- §6.2 A3: ADR decision 1 states M4-M6 gateway-api is an API composition host with embedded business modules.
- §6.2 A4: ADR decision 2 keeps platform-api as a separate process and gives both data-boundary and security-boundary reasons.
- §6.2 A5: ADR decision 3 states M7 splits embedded modules into standalone services plus a thin edge gateway.
- §6.2 A6: ADR decision 4 hard-binds the split trigger to the M7 milestone.
- §6.2 A7: ADR includes "内嵌不等于可以走捷径" and restates constitution §8 module-boundary rules.
- §6.2 A8: ADR relationship section references ADR-0004 and constitution §11 `/api/v1` versioning.
- §6.2 B9: `docs/foundation-blueprint.md` M7 deliverables now include the embedded business-module split, matching ADR-0003 decision 3.
- §6.2 B10: `docs/architecture.md` section 1 and section 3 both describe the updated gateway boundary and reference `docs/adr/0003-gateway-boundary.md`.

Follow-up:

- M3.5-B2 ADR-0004 跨进程鉴权（Phantom Token）。

### M3.5-A Manifest Single Source

Change set:

- Moved presence / approval / report platform-side `ModuleManifestDto` definitions into their contract packages.
- Added platform-owned `platformModuleManifest` under `apps/platform-api/src/seeds/platform-module-manifest.ts`.
- Changed `seed-data.ts` so `platform.module_manifests` receives active and disabled manifests, while permissions and menus are derived only from active manifests.
- Kept approval and report manifests disabled until their backends ship.
- Added the presence `presence:status:manage` permission and `/presence/register` menu to the platform-side presence manifest.
- approval / report contract 目录在本切片被拆分为 events.ts + permissions.ts + platform-manifest.ts，与 presence 的 contract 目录结构保持一致，并避免 `index` / `platform-manifest` 循环依赖。

Verification:

- `pnpm install`: pass. Workspace already up to date; pnpm emitted a non-fatal registry metadata warning while checking pnpm update metadata.
- `pnpm lint`: pass. Existing Nx ProjectGraph warnings and existing unused-parameter warnings remain.
- `pnpm typecheck`: pass.
- `pnpm test`: pass. 12 files / 43 tests passed; PostgreSQL integration tests skipped in the normal unit run.
- `pnpm test:e2e`: pass. Memory E2E 13 tests passed; PostgreSQL E2E skipped in the normal E2E run.
- `pnpm build`: pass.

Static assertions from seed data:

- `platformModuleManifests.length === 4` (`platform`, `presence`, `approval`, `report`).
- Disabled modules are `['approval', 'report']`.
- `platformSeedPermissions.length === 11` (`platform` 8 + `presence` 3).
- `platformSeedPermissions` contains no `approval:*` or `report:*` permission codes.
- `platformSeedMenus.length === 5` (`platform` 3 + `presence` 2).
- `platformSeedMenus` contains both `/presence/board` and `/presence/register`.

The equivalent static behavior is covered by `apps/platform-api/src/seeds/seed-data.spec.ts`, especially the §4.10 vitest case `only derives permissions and menus from active manifests`.

PostgreSQL verification:

- Local PostgreSQL was available through Docker at `localhost:55432`.
- The previous local compose volume was reset before this verification so the SQL assertions describe the fresh M3.5-A seed state.
- `pnpm db:setup`: pass. Migration `0000_init_platform.sql` applied and seed returned `permissionCount=11`.
- `pnpm test:db`: pass with `RUN_POSTGRES_INTEGRATION=true`; 6 tests passed.
- `pnpm test:e2e:postgres`: pass with `RUN_POSTGRES_E2E=true`; 2 tests passed.

```sql
SELECT module_name, count(*) FROM platform.permissions GROUP BY module_name ORDER BY module_name;
```

```text
 module_name | count
-------------+-------
 platform    |     8
 presence    |     3
```

```sql
SELECT module_name, count(*) FROM platform.menus GROUP BY module_name ORDER BY module_name;
```

```text
 module_name | count
-------------+-------
 platform    |     3
 presence    |     2
```

```sql
SELECT module_name, status FROM platform.module_manifests ORDER BY module_name;
```

```text
 module_name |  status
-------------+----------
 approval    | disabled
 platform    | active
 presence    | active
 report      | disabled
```

Idempotency:

- Reran `pnpm db:seed` against the already seeded fresh database: pass.

```text
Seeded platform foundation: {"adminPasswordUpdated":false,"adminRoleId":"00000000-0000-0000-0000-000000000004","adminUserId":"00000000-0000-0000-0000-000000000003","departmentId":"00000000-0000-0000-0000-000000000002","enterpriseId":"00000000-0000-0000-0000-000000000001","permissionCount":11}
```

- Reran the three §6.2.b SQL assertions after the second seed; the permission count, menu count and manifest status outputs remained unchanged.

Follow-up:

- M3.5-B ADR-0003 Gateway 边界。

## 2026-05-21

### M3.5-A Manifest Single Source

Change set:

- Moved presence / approval / report platform-side `ModuleManifestDto` definitions into their contract packages.
- Added platform-owned `platformModuleManifest` under `apps/platform-api/src/seeds/platform-module-manifest.ts`.
- Changed `seed-data.ts` so `platform.module_manifests` still receives active and disabled manifests, while permissions and menus are derived only from active manifests.
- Kept approval and report manifests disabled until their backends ship.
- Added the presence `presence:status:manage` permission and `/presence/register` menu to the platform-side presence manifest.
- Updated E2E assertions for the new presence registration menu and active-only module manifest API behavior.
- Updated module contract and foundation progress documentation for the manifest source rule.

Implementation note:

- The task package originally described importing approval/report permissions from `./index` inside their `platform-manifest.ts` files. That created an ESM circular initialization failure during `pnpm db:setup`. The final implementation splits approval/report permissions and events into dedicated files, keeps the package-root exports unchanged, and imports platform manifests from those non-circular files.

Verification:

```powershell
pnpm install
pnpm lint
pnpm typecheck
pnpm test
pnpm test:e2e
pnpm build
$env:DATABASE_URL='postgresql://work:work@localhost:55432/work_platform'
$env:PLATFORM_BOOTSTRAP_ADMIN_PASSWORD='admin123'
pnpm db:setup
$env:RUN_POSTGRES_INTEGRATION='true'
pnpm test:db
$env:RUN_POSTGRES_E2E='true'
pnpm test:e2e:postgres
pnpm db:seed
```

Result:

- `pnpm install` passed and updated `pnpm-lock.yaml` for new workspace dependencies.
- `pnpm lint` passed after rerunning outside the sandbox; it emitted existing Nx ProjectGraph warnings and existing unused-variable warnings only.
- `pnpm typecheck` passed.
- `pnpm test` passed: 12 files / 43 tests, with PostgreSQL integration tests skipped in the normal unit run.
- `pnpm test:e2e` passed: memory E2E 13 tests, with PostgreSQL E2E skipped in the normal E2E run.
- `pnpm build` passed.
- Local PostgreSQL verification was executed against Docker PostgreSQL on `localhost:55432`.
- `pnpm db:setup` passed after the circular manifest import was fixed; result permission count is 11.
- `pnpm test:db` passed with `RUN_POSTGRES_INTEGRATION=true`: 6 tests.
- `pnpm test:e2e:postgres` passed with `RUN_POSTGRES_E2E=true`: 2 tests. The local already-seeded database required a one-time `PLATFORM_BOOTSTRAP_RESET_ADMIN_PASSWORD=true pnpm db:seed` before this check because the existing admin password did not match `admin123`.
- Idempotency check passed: rerunning `pnpm db:seed` on the already seeded database completed without unique constraint errors or duplicate row failures and returned `adminPasswordUpdated=false`, `permissionCount=11`.

## 2026-05-21

### M4 Presence MVP RFC

Change set:

- Added `docs/rfc/m4-presence-mvp.md` for the first real business module milestone.
- Added `docs/domain-glossary.md` to define shared platform and business terminology before M4 implementation.
- Updated `docs/doc-index.md` with the M4 reading path and glossary responsibility.
- Updated `docs/foundation-progress.md` to enter M4 and set M4-1 as the next implementation slice.

Review focus:

- Presence module must keep independent contract/API/Web/repository/schema boundaries.
- Presence module must use Platform Core for login, permissions, menus, data scope and audit.
- M4 implementation must replace current mock user and in-memory array behavior before production paths are accepted.

Result:

- M4-0 documentation slice completed.
- Next slice is M4-1: presence contract, schema and repository.

## 2026-05-21

### M3 Browser Smoke Verification

Scope:

- Started Workbench Shell locally at `http://127.0.0.1:5173/`.
- Stopped the previously running compose `platform-api` container that occupied port `3001`.
- Started the current `platform-api` source with `PLATFORM_REPOSITORY_DRIVER=memory` on port `3001`.
- Used the browser automation session to verify the Shell against the current source tree.

Verification:

```powershell
Invoke-RestMethod http://127.0.0.1:3001/api/platform/health
Invoke-WebRequest http://127.0.0.1:5173
POST http://127.0.0.1:3001/api/platform/auth/login
```

Browser checks:

- Login with `admin/admin123` succeeded against the memory repository.
- Shell loaded current user `系统管理员` and rendered four authorized menus from Platform Core.
- `/platform/org` rendered the mounted organization placeholder page.
- `/platform/employees` rendered the mounted employee management placeholder page.
- `/platform/roles` rendered the mounted role-permission placeholder page.
- `/presence/board` rendered the mounted presence board placeholder page.
- `/missing` rendered the unknown route state.
- Direct access to `/platform/org` after logout returned to the login view.

Result:

- M3 browser-level smoke passed.
- M3 Web Shell 可用基座 can be treated as complete.
- Local smoke processes were stopped after verification, and the compose `platform-api` service was restored with host port `3001` mapped.

## 2026-05-21

### M3 Platform Management Placeholder Routes

Change set:

- Added `@work/platform-web` as a mounted platform management Web module.
- Registered platform routes for `/platform/org`, `/platform/employees`, and `/platform/roles`.
- Added lightweight platform management placeholder pages for organization, employee, and role-permission management.
- Registered `platformWebModule` in Workbench Shell so Platform Core menus resolve to mounted routes.
- Updated Workbench navigation tests for mounted platform management routes.
- Updated the foundation progress board for M3-2.

Verification:

```powershell
pnpm install --lockfile-only
pnpm install
pnpm --filter @work/platform-web typecheck
pnpm --filter @work/platform-web lint
pnpm --filter @work/workbench-shell typecheck
pnpm --filter @work/workbench-shell lint
pnpm test -- apps/workbench-shell/src/app/navigation.spec.ts
pnpm --filter @work/workbench-shell build
pnpm verify
$env:NPM_REGISTRY='https://registry.npmmirror.com'
docker compose --progress plain -f infra/docker-compose.prod.yml build
```

Result:

- Lockfile and local workspace links were updated for `@work/platform-web`.
- Platform Web typecheck and lint passed.
- Workbench Shell typecheck and lint passed; only existing Nx ProjectGraph and `_descriptor` warnings were emitted.
- Workbench navigation unit tests passed with 4 tests.
- Workbench Shell production build passed and emitted platform placeholder page chunks.
- `pnpm verify` passed.
- Docker Compose production build passed with `NPM_REGISTRY=https://registry.npmmirror.com`.

## 2026-05-21

### M3 Shell Route State Handling

Change set:

- Added route resolution states for Web Shell home, loadable module pages, forbidden direct access, platform menus without mounted pages, and unknown paths.
- Updated Web Shell content rendering so unimplemented platform menus no longer fall back to the generic home panel.
- Added a module loading state and a dedicated module load failure state.
- Extended Workbench navigation unit tests for route state resolution.
- Updated the foundation progress board to close M2 and track M3-1.

Verification:

```powershell
pnpm --filter @work/workbench-shell typecheck
pnpm --filter @work/workbench-shell lint
pnpm test -- apps/workbench-shell/src/app/navigation.spec.ts
pnpm --filter @work/workbench-shell build
pnpm verify
$env:NPM_REGISTRY='https://registry.npmmirror.com'
docker compose --progress plain -f infra/docker-compose.prod.yml build
```

Result:

- Workbench Shell typecheck passed.
- Workbench Shell lint passed; only existing Nx ProjectGraph and `_descriptor` warnings were emitted.
- Workbench navigation unit tests passed with 3 route-state tests.
- Workbench Shell production build passed.
- `pnpm verify` passed after the route-state error cleanup fix.
- Docker Compose production build passed after the final route-state error cleanup fix with `NPM_REGISTRY=https://registry.npmmirror.com`.

## 2026-05-20

### M2 Web Shell Platform Menu Consumption

Change set:

- Added `GET /api/platform/auth/me` for access-token based current user recovery.
- Updated Web Shell to login through Platform Core, persist access token, load current user, and render navigation from `GET /api/platform/menus/my`.
- Added route permission matching so local module routes are loaded only when current user permissions allow them.
- Added Workbench navigation unit tests.
- Added Vite dev proxy and Nginx production proxy for `/api/platform`.
- Updated Platform Core docs, M2 RFC, and foundation progress.

Verification:

```powershell
pnpm install --lockfile-only
pnpm install
pnpm --filter @work/platform-api typecheck
pnpm --filter @work/workbench-shell typecheck
pnpm --filter @work/workbench-shell lint
pnpm test -- apps/workbench-shell/src/app/navigation.spec.ts
pnpm test:e2e
$env:DATABASE_URL='postgresql://work:work@localhost:55432/work_platform'; $env:RUN_POSTGRES_INTEGRATION='true'; $env:NODE_ENV='production'; $env:PLATFORM_BOOTSTRAP_ADMIN_PASSWORD='ci-admin-password'
pnpm test:db
$env:DATABASE_URL='postgresql://work:work@localhost:55432/work_platform'; $env:RUN_POSTGRES_E2E='true'; $env:NODE_ENV='production'; $env:PLATFORM_BOOTSTRAP_ADMIN_PASSWORD='ci-admin-password'; Remove-Item Env:\PLATFORM_REPOSITORY_DRIVER -ErrorAction SilentlyContinue
pnpm test:e2e:postgres
pnpm verify
$env:NPM_REGISTRY='https://registry.npmmirror.com'
docker compose --progress plain -f infra/docker-compose.prod.yml build
docker builder prune -f
$env:NPM_REGISTRY='https://registry.npmmirror.com'
docker compose --progress plain -f infra/docker-compose.prod.yml build
```

Result:

- Lockfile and workspace install completed after adding Workbench Shell dependencies on `@work/http-client` and `@work/platform-contract`.
- Platform API and Workbench Shell typechecks passed.
- Workbench Shell lint passed; only existing Nx ProjectGraph and `_descriptor` warnings were emitted.
- Workbench navigation unit tests passed.
- Memory E2E passed, including `GET /api/platform/auth/me`.
- PostgreSQL repository integration passed.
- PostgreSQL E2E passed, including access-token current user recovery.
- `pnpm verify` passed.
- First Docker Compose production build after the frontend URL fix failed while exporting the Workbench image because Docker Desktop had a stale BuildKit snapshot (`parent snapshot ... does not exist`), not because the app build failed.
- `docker builder prune -f` cleared the local builder cache.
- Docker Compose production build then passed with `NPM_REGISTRY=https://registry.npmmirror.com`.

## 2026-05-19

### M2 Platform Write Audit Coverage

Change set:

- Added shared request audit context extraction for authenticated Platform API requests.
- Added `account` to `CurrentUserDto` so platform write audits can record actor account.
- Added audit writes for department creation, employee creation, employee status updates, employee role assignment, and role creation.
- Added memory E2E and PostgreSQL E2E coverage for platform write audit actions and request context propagation.
- Updated Platform Core docs, M2 RFC, and foundation progress.

Verification:

```powershell
pnpm --filter @work/platform-contract typecheck
pnpm --filter @work/platform-api typecheck
pnpm --filter @work/platform-api lint
pnpm test -- apps/platform-api/src/audit/platform-write-audit.spec.ts
pnpm test -- apps/platform-api/src/auth/auth.service.spec.ts apps/platform-api/src/store/platform-memory.store.spec.ts
pnpm test:e2e
$env:DATABASE_URL='postgresql://work:work@localhost:55432/work_platform'; $env:RUN_POSTGRES_INTEGRATION='true'; $env:NODE_ENV='production'; $env:PLATFORM_BOOTSTRAP_ADMIN_PASSWORD='ci-admin-password'
pnpm test:db
$env:DATABASE_URL='postgresql://work:work@localhost:55432/work_platform'; $env:RUN_POSTGRES_E2E='true'; $env:NODE_ENV='production'; $env:PLATFORM_BOOTSTRAP_ADMIN_PASSWORD='ci-admin-password'; Remove-Item Env:\PLATFORM_REPOSITORY_DRIVER -ErrorAction SilentlyContinue
pnpm test:e2e:postgres
pnpm verify
$env:NPM_REGISTRY='https://registry.npmmirror.com'
docker compose --progress plain -f infra/docker-compose.prod.yml build
```

Result:

- Platform contract and Platform API typechecks passed.
- Platform API lint passed; only existing Nx ProjectGraph boundary warnings were emitted.
- Platform write audit service tests passed, including audit failure propagation.
- Targeted auth and memory store unit tests passed.
- Memory E2E passed, including platform write audit assertions.
- PostgreSQL repository integration passed.
- PostgreSQL E2E passed, including department, role, employee, status, and role-assignment audit persistence.
- `pnpm verify` passed.
- First Docker build attempt hit a transient Docker Hub metadata EOF for `node:22-bookworm-slim`; retry passed with `NPM_REGISTRY=https://registry.npmmirror.com`.

## 2026-05-19

### M2 Module Manifest Registration

Change set:

- Added `ModuleManifestDto` to the platform contract.
- Made platform seed permissions and menus derive from `platformModuleManifests`.
- Seeded `platform.module_manifests` idempotently before permissions and menus.
- Added repository support for listing active module manifests in memory and PostgreSQL implementations.
- Added `GET /api/platform/module-manifests`, protected by `platform:permission:view`.
- Updated module contract, Platform Core docs, M2 RFC, and foundation progress.

Verification:

```powershell
pnpm --filter @work/platform-contract typecheck
pnpm --filter @work/platform-api lint
pnpm --filter @work/platform-api typecheck
pnpm test -- apps/platform-api/src/seeds/seed-data.spec.ts apps/platform-api/src/store/platform-memory.store.spec.ts apps/platform-api/src/auth/auth.service.spec.ts
pnpm test:e2e
$env:DATABASE_URL='postgresql://work:work@localhost:55432/work_platform'; $env:RUN_POSTGRES_INTEGRATION='true'; $env:NODE_ENV='production'; $env:PLATFORM_BOOTSTRAP_ADMIN_PASSWORD='ci-admin-password'
pnpm test:db
$env:DATABASE_URL='postgresql://work:work@localhost:55432/work_platform'; $env:RUN_POSTGRES_E2E='true'; $env:NODE_ENV='production'; $env:PLATFORM_BOOTSTRAP_ADMIN_PASSWORD='ci-admin-password'; Remove-Item Env:\PLATFORM_REPOSITORY_DRIVER -ErrorAction SilentlyContinue
pnpm test:e2e:postgres
pnpm verify
$env:NPM_REGISTRY='https://registry.npmmirror.com'
docker compose --progress plain -f infra/docker-compose.prod.yml build
```

Result:

- Platform contract and Platform API typechecks passed.
- Platform API lint passed; only existing Nx ProjectGraph boundary warnings were emitted.
- Seed data tests passed, including manifest-derived permissions and menus.
- Memory E2E passed, including module manifest API authorization.
- PostgreSQL repository integration passed, including active module manifest listing.
- PostgreSQL E2E passed.
- `pnpm verify` passed.
- Full production Docker Compose build passed with `NPM_REGISTRY=https://registry.npmmirror.com`.
- Self-review found no P2 or higher issues. Runtime manifest writes remain intentionally out of scope until validation, signing/review, and package verification are designed.

## 2026-05-19

### M2 Review Follow-up

Change set:

- Fixed disabled roles contributing permissions to `CurrentUserDto`.
- Added login audit context propagation for trace id, client IP, and user agent.
- Added tests for disabled role permission filtering, audit write failure, `/menus/my` 401, and PostgreSQL audit context persistence.
- Marked pre-manifest business-module permissions as M2-1 placeholders.
- Moved `setUserRoles` employee lookup into the same PostgreSQL transaction as role replacement.
- Updated M2 RFC, Platform Core docs, and foundation progress.

Verification:

```powershell
pnpm --filter @work/platform-api lint
pnpm --filter @work/platform-api typecheck
pnpm test -- apps/platform-api/src/auth/auth.service.spec.ts
pnpm test:e2e
$env:DATABASE_URL='postgresql://work:work@localhost:55432/work_platform'; $env:RUN_POSTGRES_INTEGRATION='true'; $env:NODE_ENV='production'; $env:PLATFORM_BOOTSTRAP_ADMIN_PASSWORD='ci-admin-password'
pnpm test:db
$env:DATABASE_URL='postgresql://work:work@localhost:55432/work_platform'; $env:RUN_POSTGRES_E2E='true'; $env:NODE_ENV='production'; $env:PLATFORM_BOOTSTRAP_ADMIN_PASSWORD='ci-admin-password'; Remove-Item Env:\PLATFORM_REPOSITORY_DRIVER -ErrorAction SilentlyContinue
pnpm test:e2e:postgres
pnpm verify
$env:NPM_REGISTRY='https://registry.npmmirror.com'
docker compose --progress plain -f infra/docker-compose.prod.yml build
```

Result:

- Platform API lint and typecheck passed.
- Auth service tests passed, including disabled role filtering and audit failure propagation.
- Memory E2E passed, including `/menus/my` 401 coverage.
- PostgreSQL repository integration passed.
- PostgreSQL E2E passed, including audit trace id, IP, and user agent persistence.
- `pnpm verify` passed.
- Full production Docker Compose build passed with `NPM_REGISTRY=https://registry.npmmirror.com`.

## 2026-05-18

### M2 Permission Menu Audit Start

Change set:

- Added M2 RFC for permission, menu, and audit closure.
- Added menu and audit contract DTOs.
- Seeded first platform menus.
- Added `GET /api/platform/menus/my`, filtered by current user permissions.
- Added repository support for permission-filtered menus and audit log writes.
- Added successful login audit writes.
- Updated Platform Core docs and progress tracker for M2.

Verification:

```powershell
pnpm --filter @work/platform-api lint
pnpm --filter @work/platform-api typecheck
pnpm --filter @work/platform-contract typecheck
pnpm test -- apps/platform-api/src/auth/auth.service.spec.ts apps/platform-api/src/store/platform-memory.store.spec.ts apps/platform-api/src/repositories/postgres-platform.repository.integration.spec.ts
pnpm test:e2e
$env:DATABASE_URL='postgresql://work:work@localhost:55432/work_platform'; $env:RUN_POSTGRES_INTEGRATION='true'; $env:NODE_ENV='production'; $env:PLATFORM_BOOTSTRAP_ADMIN_PASSWORD='ci-admin-password'
pnpm test:db
$env:DATABASE_URL='postgresql://work:work@localhost:55432/work_platform'; $env:RUN_POSTGRES_E2E='true'; $env:NODE_ENV='production'; $env:PLATFORM_BOOTSTRAP_ADMIN_PASSWORD='ci-admin-password'; Remove-Item Env:\PLATFORM_REPOSITORY_DRIVER -ErrorAction SilentlyContinue
pnpm test:e2e:postgres
pnpm verify
$env:NPM_REGISTRY='https://registry.npmmirror.com'
docker compose -f infra/docker-compose.prod.yml build --progress plain
```

Result:

- Platform API lint passed; only the existing Nx ProjectGraph boundary warnings were emitted.
- Platform API and platform contract typechecks passed.
- Targeted auth, memory store, and repository tests passed; repository integration tests were also executed against PostgreSQL through `pnpm test:db`.
- Memory E2E passed: admin sees allowed menus and a limited user receives an empty menu list.
- PostgreSQL E2E passed: seed admin sees seed menus and successful login writes `platform.audit_logs`.
- `pnpm verify` passed.
- Full production Docker Compose build passed with `NPM_REGISTRY=https://registry.npmmirror.com`.

## 2026-05-18

### Default PostgreSQL Repository Switch

Change set:

- Changed `platform-api` repository driver default from `memory` to `postgres`.
- Kept `PlatformMemoryStore` as an explicit test/local fallback through `PLATFORM_REPOSITORY_DRIVER=memory`.
- Updated memory E2E to opt into the memory repository explicitly.
- Updated PostgreSQL E2E to prove the unset driver path uses PostgreSQL by default.
- Updated Platform Core docs, M1 RFC status, README, foundation progress, and Compose smoke documentation.
- Added configurable `PLATFORM_API_HOST_PORT` for direct platform-api deployment smoke.

Completed locally:

```powershell
pnpm test -- apps/platform-api/src/repositories/repository-driver.config.spec.ts
$env:DATABASE_URL='postgresql://work:work@localhost:55432/work_platform'; $env:RUN_POSTGRES_E2E='true'; $env:NODE_ENV='production'; $env:PLATFORM_BOOTSTRAP_ADMIN_PASSWORD='ci-admin-password'; Remove-Item Env:\PLATFORM_REPOSITORY_DRIVER -ErrorAction SilentlyContinue
pnpm test:e2e:postgres
pnpm test:e2e
$env:RUN_POSTGRES_INTEGRATION='true'
pnpm test:db
pnpm verify
docker compose -f infra/docker-compose.prod.yml config --quiet
$env:NPM_REGISTRY='https://registry.npmmirror.com'; docker compose -f infra/docker-compose.prod.yml build platform-api --progress plain
$env:POSTGRES_HOST_PORT='55432'; $env:PLATFORM_API_HOST_PORT='3001'; docker compose -f infra/docker-compose.prod.yml up -d postgres platform-api
Invoke-RestMethod http://localhost:3001/api/platform/health
$env:NPM_REGISTRY='https://registry.npmmirror.com'; docker compose -f infra/docker-compose.prod.yml build --progress plain
```

Result:

- Repository driver config tests passed: default is PostgreSQL, memory remains explicit fallback.
- PostgreSQL E2E passed with `PLATFORM_REPOSITORY_DRIVER` unset.
- Memory E2E passed with explicit `PLATFORM_REPOSITORY_DRIVER=memory`.
- PostgreSQL repository integration passed.
- `pnpm verify` passed.
- Compose config validation passed.
- First platform-api image build attempt hit transient `ECONNRESET` against the default npm registry; retry with `NPM_REGISTRY=https://registry.npmmirror.com` passed.
- Compose platform-api smoke passed: `GET /api/platform/health` returned `{"status":"ok","service":"platform-api"}`.
- Full production Docker Compose build passed with `NPM_REGISTRY=https://registry.npmmirror.com`.

## 2026-05-17

### Compose PostgreSQL Volume Reset And Port Override

Change set:

- Reset local Compose PostgreSQL volume after approval.
- Made PostgreSQL and Redis host ports configurable through `POSTGRES_HOST_PORT` and `REDIS_HOST_PORT`.
- Reduced `infra/postgres/init.sql` to schema creation only so application migrations own platform table definitions.
- Documented host port overrides in deployment docs and `.env.prod.example`.

Completed locally:

```powershell
docker compose -f infra/docker-compose.prod.yml down -v
$env:POSTGRES_HOST_PORT='55432'; docker compose -f infra/docker-compose.prod.yml up -d postgres
$env:DATABASE_URL='postgresql://work:work@localhost:55432/work_platform'; $env:NODE_ENV='production'; $env:PLATFORM_BOOTSTRAP_ADMIN_PASSWORD='ci-admin-password'
pnpm db:setup
$env:RUN_POSTGRES_E2E='true'; $env:PLATFORM_REPOSITORY_DRIVER='postgres'
pnpm test:e2e:postgres
$env:RUN_POSTGRES_INTEGRATION='true'
pnpm test:db
docker compose -f infra/docker-compose.prod.yml config --quiet
docker compose -f infra/docker-compose.prod.yml build --progress plain
```

Result:

- Fresh Compose PostgreSQL published successfully on `localhost:55432`.
- `pnpm db:setup` applied `0000_init_platform.sql` and seeded platform foundation successfully.
- PostgreSQL E2E passed: 1 file, 2 tests.
- PostgreSQL repository integration passed: 1 file, 4 tests.
- Docker Compose config validation passed.
- Production Docker Compose build passed after cache reuse.
- A parallel local run of `test:db` and PostgreSQL E2E against the same database produced a Vitest worker exit; both commands passed when run sequentially.

## 2026-05-17

### Repository Error Mapping And DB Integration Gate

Change set:

- Added PostgreSQL error mapping for unique and foreign-key violations.
- Wrapped PostgreSQL repository write paths so raw database constraint errors become platform `ApiError` values.
- Added unit coverage for the PostgreSQL error mapper.
- Added PostgreSQL repository integration coverage for employee creation, role creation, role assignment, session persistence, duplicate resources, foreign-key references, and transaction rollback.
- Added `pnpm test:db` and wired it into GitHub Actions with `RUN_POSTGRES_INTEGRATION=true`.
- Updated M1 progress and RFC CI requirements.

Completed locally:

```powershell
pnpm test -- apps/platform-api/src/repositories/postgres-error.mapper.spec.ts apps/platform-api/src/repositories/postgres-platform.repository.integration.spec.ts
pnpm --filter @work/platform-api typecheck
pnpm verify
pnpm test:db
docker run -d --rm --name work-platform-test-postgres -e POSTGRES_USER=work -e POSTGRES_PASSWORD=work -e POSTGRES_DB=work_platform -p 55432:5432 postgres:17
$env:DATABASE_URL='postgresql://work:work@localhost:55432/work_platform'; $env:RUN_POSTGRES_INTEGRATION='true'; $env:NODE_ENV='production'; $env:PLATFORM_BOOTSTRAP_ADMIN_PASSWORD='ci-admin-password'
pnpm test:db
```

Result:

- Targeted mapper unit tests passed.
- PostgreSQL integration spec is skipped locally unless `RUN_POSTGRES_INTEGRATION=true`.
- Platform API typecheck passed.
- `pnpm verify` passed.
- `pnpm test:db` command is present and skips locally without the integration env flag; CI runs it against the PostgreSQL service.
- Real PostgreSQL repository integration passed locally against a temporary `postgres:17` container on `localhost:55432` with `RUN_POSTGRES_INTEGRATION=true`.
- `docker compose -f infra/docker-compose.prod.yml up -d postgres` reached healthy state, but the existing persistent volume rejected the documented `work` password. The volume was not reset; this is local environment state, not an M1 code failure.

## 2026-05-17

### Lockfile And Document Review Follow-up

Change set:

- Added `pnpm-lock.yaml`.
- Changed GitHub Actions install to `pnpm install --frozen-lockfile`.
- Changed production Dockerfiles to copy `pnpm-lock.yaml` and run frozen lockfile installs.
- Added configurable Docker build registry through `NPM_REGISTRY`.
- Closed M1 RFC open questions as decided records.
- Aligned security baseline wording for current `scrypt` password hashing and future argon2id migration.
- Marked PostgreSQL-backed session storage as the M1 session target.
- Updated document gap milestones in `docs/doc-index.md`.
- Updated foundation progress for the lockfile hard gate.

Completed locally:

```powershell
pnpm install --lockfile-only --ignore-scripts --registry=https://registry.npmjs.org
pnpm install --frozen-lockfile
pnpm verify
$env:NPM_REGISTRY='https://registry.npmmirror.com'; pnpm docker:build
```

Result:

- `pnpm-lock.yaml` generated successfully.
- Frozen lockfile install passed.
- `pnpm verify` passed.
- Docker production build passed with `NPM_REGISTRY=https://registry.npmmirror.com`.
- Dockerfiles and Compose still default to `https://registry.npmjs.org/`; `NPM_REGISTRY` exists for controlled build environments that need an internal or regional mirror.

Coverage note:

- CI PostgreSQL E2E had already passed in the prior gate and remains the authoritative database E2E path for M1.
- Direct local PostgreSQL E2E via temporary Docker port mapping was not completed in this run because Docker Desktop did not publish Postgres host ports consistently on this machine, and direct container-IP connections were unstable. This is recorded as a local Docker Desktop networking issue, not an M1 exit blocker.
- Lint still reports existing warnings for skipped Nx ProjectGraph boundary checks and two underscore-prefixed unused parameters, but no lint errors.

## 2026-05-17

### Architecture Document Review Fixes

Change set:

- Aligned `constitution.md` milestone wording with `foundation-blueprint.md` M1-M3 exits.
- Clarified `platform.domain_events` as M1 table/schema and M2 active outbox behavior.
- Clarified notification and IM behavior before M7.
- Added API versioning, Qt license review, Windows 7 legacy build, token/session key, TLS, backup/restore, and database connection pool guidance.
- Added the architecture checklist to the PR template.
- Updated the foundation progress tracker.

Completed locally:

```bash
git diff --check
```

Result:

- Documentation diff passed whitespace checks.
- No code or runtime behavior changed in this slice.

## 2026-05-17

### CI PostgreSQL E2E Gate

Change set:

- Added `test:e2e:postgres` script for the PostgreSQL-backed Platform API E2E spec.
- Added PostgreSQL 17 service container to the GitHub Actions `verify` job.
- Added CI `pnpm db:setup` before verification.
- Added CI PostgreSQL E2E execution with `PLATFORM_REPOSITORY_DRIVER=postgres`.
- Updated the foundation progress tracker.

Local checks:

```powershell
$env:DATABASE_URL='postgresql://work:work@localhost:55434/work_platform'
$env:NODE_ENV='production'
$env:PLATFORM_BOOTSTRAP_ADMIN_PASSWORD='ci-admin-password'
pnpm db:setup
$env:RUN_POSTGRES_E2E='true'
$env:PLATFORM_REPOSITORY_DRIVER='postgres'
pnpm test:e2e:postgres
```

Result:

- PostgreSQL setup passed against a temporary local PostgreSQL container.
- PostgreSQL E2E passed: 1 file, 2 tests.
- Temporary PostgreSQL container was removed after verification.
- This gate is expected to run in GitHub Actions on push to `main`.

## 2026-05-17

### Platform PostgreSQL Repository Toggle

Change set:

- Upgraded the Platform repository contract to async methods.
- Added `DbModule` and PostgreSQL pool provider for `platform-api`.
- Added `PostgresPlatformRepository` for enterprises, departments, employees, local identities, roles, permissions, user roles, and sessions.
- Added `PLATFORM_REPOSITORY_DRIVER` so local tests can keep using memory while production Compose selects PostgreSQL.
- Added optional PostgreSQL E2E smoke coverage with `RUN_POSTGRES_E2E=true`.
- Updated the foundation progress tracker.

Completed locally:

```bash
pnpm --filter @work/platform-api typecheck
pnpm test -- apps/platform-api/src/auth/auth.service.spec.ts apps/platform-api/src/store/platform-memory.store.spec.ts apps/platform-api/src/repositories/repository-driver.config.spec.ts
pnpm test:e2e
pnpm verify
pnpm docker:build
```

Database smoke test:

```powershell
docker run -d --name work-platform-pg-repo-test -e POSTGRES_USER=work -e POSTGRES_PASSWORD=work -e POSTGRES_DB=work_platform -p 55433:5432 postgres:15
$env:DATABASE_URL='postgresql://work:work@localhost:55433/work_platform'
$env:RUN_POSTGRES_E2E='true'
$env:PLATFORM_REPOSITORY_DRIVER='postgres'
$env:PLATFORM_BOOTSTRAP_ADMIN_PASSWORD='admin123'
pnpm test:e2e -- apps/platform-api/src/platform-api.postgres.e2e-spec.ts
```

Result:

- Targeted typecheck passed.
- Targeted unit tests passed: 3 files, 10 tests.
- Default E2E passed with memory repository, while PostgreSQL E2E remained skipped unless explicitly enabled.
- PostgreSQL E2E passed against a temporary PostgreSQL container: 1 file, 2 tests.
- The smoke test covered seeded admin login, protected department access, employee creation, hashed local identity login, and empty permissions for a user without roles.
- Final row counts after the PostgreSQL smoke test: 2 employees, 2 local identities, 3 sessions.
- Temporary PostgreSQL container was removed after verification.
- Full `pnpm verify` passed.
- First Docker build attempt hit transient `ECONNRESET` during container `pnpm install`; a retry completed successfully and built all production Compose images.

## 2026-05-17

### Docker Build Context

Change set:

- Added root `.dockerignore` to keep local dependencies, build outputs, environment files, logs, and cache directories out of Docker build context.

Completed locally:

```bash
pnpm docker:build
```

Result:

- Production Docker Compose build passed.
- Built images: `infra-platform-api`, `infra-gateway-api`, `infra-notification-api`, `infra-im-adapter-api`, `infra-realtime-gateway`, and `infra-workbench-shell`.

## 2026-05-16

### Platform Migration And Seed Scripts

Change set:

- Added root `db:migrate`, `db:seed`, and `db:setup` scripts.
- Added a PostgreSQL migration runner backed by `platform.schema_migrations`.
- Added idempotent Platform Core seed data for default enterprise, root department, permissions, admin role, admin employee, local identity, role permissions, and user-role binding.
- Added bootstrap configuration tests and seed permission uniqueness tests.
- Added production bootstrap environment examples and deployment instructions.
- Updated ESLint flat config to ignore generated `dist`, `node_modules`, and `coverage` directories.

Completed locally:

```bash
pnpm verify
```

Result:

- `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm test:e2e`, and `pnpm build` passed.
- Unit tests passed: 8 files, 20 tests.
- E2E tests passed: 1 file, 8 tests.
- Lint still prints existing warnings for unused underscore-prefixed parameters and missing Nx cached project graph, but no lint errors remain.

Database smoke test:

```powershell
docker run -d --name work-platform-pg-test -e POSTGRES_USER=work -e POSTGRES_PASSWORD=work -e POSTGRES_DB=work_platform -p 55432:5432 postgres:15
$env:DATABASE_URL='postgresql://work:work@localhost:55432/work_platform'
$env:NODE_ENV='production'
$env:PLATFORM_BOOTSTRAP_ADMIN_PASSWORD='TempAdminPass123!'
pnpm db:setup
pnpm db:setup
```

Result:

- First run applied `0000_init_platform.sql` and seeded 12 permissions.
- Second run was idempotent and did not overwrite the existing admin password.
- Final row counts: 1 enterprise, 1 department, 1 employee, 12 permissions, 1 role, 12 role-permission bindings, 1 user-role binding.
- Temporary PostgreSQL container was removed after verification.

Docker build:

```bash
pnpm docker:build
```

Result:

- Local Docker daemon is running.
- Build is blocked locally because Docker still tries to reach Docker Hub through `127.0.0.1:10808`, and that proxy endpoint refuses connections.
- Failing image metadata pulls: `node:22-bookworm-slim` and `nginx:1.27-alpine`.

## 2026-05-11

### Platform Auth And Permission Guards

Change set:

- Added server-side access session storage to the Platform repository contract.
- Added `PlatformAuthGuard` for Bearer token authentication.
- Added `PermissionGuard` and `@RequirePermissions(...)` for endpoint-level RBAC checks.
- Protected Platform organization, employee, permission, and role endpoints.
- Added unit coverage for access token authentication and access session storage.
- Added API E2E coverage for unauthenticated 401, authenticated department listing, no-permission 403, and normalized traceable errors.

Completed in GitHub Actions:

```bash
pnpm install --no-frozen-lockfile
pnpm lint
pnpm typecheck
pnpm test
pnpm test:e2e
pnpm build
docker compose -f infra/docker-compose.prod.yml build
```

Result:

- Latest CI run `25679429356` passed.
- Production Docker Compose build passed after the auth/RBAC changes.

### CI And Shared HTTP Foundation

Change set:

- Fixed service TypeScript module resolution for CI.
- Fixed React type dependencies for the presence web module.
- Switched Vitest config files to ESM-compatible `.mts` entry points.
- Made Platform API controllers use explicit Nest injection so E2E tests do not depend on emitted constructor metadata.
- Opted GitHub Actions into Node 24 execution and allowed pnpm build scripts required by `@nestjs/core`, `esbuild`, and `nx`.

Completed in GitHub Actions:

```bash
pnpm install --no-frozen-lockfile
pnpm lint
pnpm typecheck
pnpm test
pnpm test:e2e
pnpm build
docker compose -f infra/docker-compose.prod.yml build
```

Result:

- Latest CI run `25653821220` passed.
- Unit tests passed: event bus, platform memory store, auth service.
- API E2E passed: login and department listing.
- Docker production compose build passed.
- GitHub Actions now runs the JavaScript actions under Node 24 compatibility mode. GitHub still emits an annotation because some upstream action versions target Node 20, but execution is already forced to Node 24.

Local dependency lock attempt:

```bash
pnpm install --lockfile-only --ignore-scripts --registry=https://registry.npmjs.org
```

Result:

- Current development machine could not generate `pnpm-lock.yaml`.
- The configured default registry is `https://registry.npmmirror.com`.
- Official registry attempt failed with certificate/registry access errors including `ERR_TLS_CERT_ALTNAME_INVALID` and `ERR_PNPM_FETCH_403`.

Follow-up:

- Generate and commit `pnpm-lock.yaml` from a stable network environment.
- After the lockfile is committed, change CI install to `pnpm install --frozen-lockfile`.
- Keep the CI workflow green before starting larger feature modules.

## 2026-05-10

Change set:

- Scaffold platform foundation.
- Add Platform Core repository boundary.
- Add unit and API E2E test files.
- Add Docker Compose deployment assets.
- Add CI and engineering workflow docs.

Attempted:

```bash
corepack enable
pnpm install
pnpm install --registry=https://registry.npmjs.org/
pnpm install --registry=https://registry.npmjs.org/ --fetch-timeout 600000
```

Result:

- `pnpm` itself is available as `10.0.0`.
- Dependency installation did not complete in the current environment.
- First attempt hit registry connection reset errors.
- Later attempts timed out before `node_modules` or `pnpm-lock.yaml` were created.

Completed checks:

- All workspace `package.json` files parse as valid JSON.
- Git working tree and staged files were reviewed before commit.

Must run in CI or stable network environment:

```bash
pnpm install
pnpm lint
pnpm typecheck
pnpm test
pnpm test:e2e
pnpm build
pnpm docker:build
```

Follow-up:

- Commit generated `pnpm-lock.yaml` after the first successful install.
- Keep CI required before merging future PRs.
