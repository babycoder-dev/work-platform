# Task: M9-4 在位看板 Excel 导出（presence api 同步生成 xlsx + 可选列 + forms 逐 subject 记录门 + 导出审计 + web 导出入口）

## 状态

- 里程碑：M9（在位状态 v2，RFC `docs/rfc/m9-presence-v2.md` Accepted）
- 切片：M9-4（RFC §16），依赖 **M9-3b 已合并 `b45d319`**（PR #39；M9-3a 的 web 回归窗口已关闭），
  以及已合并的 M9-1 / M9-2。实现从包含 `b45d319` 的 main 切分支，不基于本任务包落稿分支改代码。
- 任务包状态：**评审通过 / 已确认（2026-12-19，按推荐口径）**；同日按依赖复审意见修订。xlsx 选型按
  §0「选型偏差声明」**批准 `write-excel-file` 为首选库族**（精确版本待实施第一步依赖复审后锁定；旧
  4.1.1 审查结论已过期，见 research addendum）；记录值权限口径已确认（见 §0 与
  `docs/rfc/m9-presence-v2.md` §13 勘误）。
- **安全敏感**：新增「看板基础列 + forms 填报值」的导出外发面，并新增 forms 的批量读取路径。
  RFC §13 / §15-9 指定 M9-4 合并前必须过 **security-reviewer**；未通过或 Major 未关闭前不得合并。
- 交付形态：`feat/m9-4-presence-excel-export` 分支 + PR；PR 必须贴 §4.1 的命令结果、§4.3 的还原度结论、
  §4.4 的依赖/基准结果和 security-reviewer 结论。

## 0. 任务定位

把 M9-3b 已交付的「名册语义看板」补上 RFC §5.4 的 **基础 Excel 导出**：由 presence api 后端同步生成
xlsx，前端只负责选择列、发起下载、展示错误。导出必须天然继承看板的数据范围，同时把「看板可看」与
「forms 填报值可导出」严格分开——前者授权看板基础列，后者逐条走 forms 的记录门。

具体五件事：

1. presence api 新增 `GET /api/presence/board/export`，复用与 `getBoard` 完全相同的名册/范围/活跃记录
   管线，返回真正可打开的 xlsx 二进制（不是 CSV、不是前端拼表）。
2. 基础列可选（姓名/工号/部门/状态/开始时间/结束时间/备注），按当前看板范围导出行；按契约固定顺序输出，
   缺值留空。forms 填报列作为**一个可选组**跟在基础列后；按授权记录动态形成列。
3. 跨模块读取 forms 记录值遵守模块边界：presence 只经自己的 `PRESENCE_FORMS_LINK` 出站端口 →
   gateway 宿主适配器 → forms 的**新增批量服务方法**。不 import forms、不读 forms schema、不自调 HTTP。
4. 逐 subject（实际按每一条 forms 记录）过 `forms:record:view` + slot 的 `dataType` 数据范围门；
   缺权限/越权/记录缺失对应的单元格留空，不把 forms 记录门降级为 `presence:board:view`。
5. 审计一条成功导出（actor、范围、列集、行数），限制单次最多 10,000 行、动态列 ≤100、数据区
   ≤500,000 单元格与聚合文本 ≤64 MiB（读 forms 时就地停读），防御 Excel 公式注入和响应头注入；web 在
   看板页加「导出 Excel」入口和列选择 Modal，通过 `@work/http-client` 下载并处理错误 envelope。

### 对 RFC 的实现决策（评审按此口径）

- **D-1（选型确认，2026-12-19）**：**评审通过 / 已确认（按推荐口径）**：批准 `write-excel-file` 作为首选
  库族；当前 4.1.x（≥4.1.18，2026-12-19 latest 4.1.20）作为执行版本线，从 `write-excel-file/node` 导入并
  调用 `.toBuffer()`。4.1.1 的旧审查已过期，不得再据此锁定；4.1.20 的直接运行时依赖是 `fflate` +
  `archiver-node`（不再只有 `fflate`）。它是 RFC §5.4「`exceljs` 或等价 MIT/Apache 库」的**已确认**
  等价替代；但**不是 4.1.20 已批准锁版**：实施第一步仍须按 §2.9 重做当前版本完整依赖复审并锁定精确
  版本，复审/基准/安全不通过则回退 `exceljs@4.4.0` 重新评审。依据：
  `docs/research/xlsx-dependency-evaluation.md` 的 2026-12-19「补充复审（addendum）」（`:118-171`）及
  文末 2026-12-19 决定。
- **D-2（端点与权限）**：新增 `GET /api/presence/board/export`，挂在现有 `PresenceBoardController`
  （`/api/presence/board`）下。成功响应 `200`、xlsx 二进制；失败与现有 API 一样走统一 JSON 错误信封。
  只加 `@RequirePermissions(presencePermissions.boardView)`，**不新增权限点**，也不加 forms 权限 guard。
  行的范围只能由服务端从 `currentUser` 的 `presence` data scope resolve；请求不接受
  `userId(s)` / `departmentId(s)` / `status` / `enterpriseId` 等任何范围参数。
- **D-3（可选列）**：只有基础列由前端逐列勾选；允许的 key 是
  `userName`、`employeeNo`、`departmentName`、`statusLabel`、`startAt`、`endAt`、`remark`，对应表头
  `姓名`、`工号`、`部门`、`状态`、`开始时间`、`结束时间`、`备注`。`columns` 是必填的逗号分隔白名单；
  空、重复、未知 token、额外 query 字段均 `400`；输出顺序固定为上面的顺序，不随请求顺序变化。
  `includeFormFields` 是 `'true' | 'false'`，缺省 `false`。**本切片不做逐 form 字段勾选**：开启时把
  当前导出中「经 forms 记录门放行」的填报字段全部作为动态列附在基础列后；没有任何放行字段时就不出现
  forms 列（不是靠客户端猜列名）。缺值/无权值一律留空，不写 `—`。基础列里的姓名/工号/部门沿 M9-3a
  `getBoard` 的**实时名册**口径（`PresenceBoardEntryDto`），不是 `status_records` 的历史部门快照；它们是
  board 响应已授权给 viewer 的字段，随 `presence:board:view` 导出，不另加权限。
- **D-4（forms 读取路径）**：扩展 presence 自己的 `PresenceFormsLinkPort`（`getStatusFormRecords`），
  由既有的 gateway 宿主适配器实现。适配器调用 forms 新增的**纯服务方法**
  `FormsService.getViewableRecordsByIds(..., { maxPayloadBytes: remainingPayloadBytes })`（不新增 HTTP 路由），
  由 forms 自己逐条做
  `forms:record:view` + 该记录 slot 的 `dataType` 数据范围（`presence.status.<key>` → `'presence'`）
  + 实时部门 `matchesScope`。presence 不在本地判断 forms 权限，不读 forms 表。
  `forms:presence-definition:view` 只授权定义模板的查看/配置，**不是记录值门**；读取记录值的门沿用
  M9-2 `getRecordById`（`forms.service.ts:370-386`）的 `forms:record:view` + data scope。
  （RFC §13 原句 `:245-246` 曾写成 `forms:presence-definition:view + record 数据范围`；它与同 RFC §9-C
  `:200-203`、§5.4 `:135-137`、§7 `:169` 和现有实现不一致。2026-12-19 已在该 RFC §13 的 `:248-250`
  追加勘误并确认：本任务包按 §9-C / 现有 `getRecordById` 的记录门执行；**已确认（见 M9 RFC §13 勘误）**，
  `forms:presence-definition:view` 仅用于定义模板。）
- **D-5（逐条门、非全局门）**：`forms:record:view` 缺失时不返回 403、不阻塞基础列导出，而是适配器把
  forms 服务「缺权限」的 404 视作空集；某条记录不存在、subject 不在 forms 范围、slot 未知或与看板行
  关联不一致时，该行的填报值留空。非 404 的 forms/数据库错误不吞，整次导出失败（JSON 500、不落成功审计、
  不发送半截 xlsx）。forms 在累计 values 字节超预算时**不抛异常**，而是立刻停止读取并返回
  `budgetExceeded:true`；presence 把它映射为 413 `PRESENCE_EXPORT_PAYLOAD_LIMIT_EXCEEDED`，同样不生成
  xlsx、不落成功审计、不发部分文件。导出不向浏览器返回越权字段值，也不向无 forms 权限者泄露动态列名。
- **D-6（审计）**：每次成功生成响应记**一条** `presence.board.export` 审计，含标准 actor 字段、
  `enterpriseId`、规范化的 scope（kind / departmentIds / degradedFromCustom）、实际基础列与 forms 列
  （slotKey / fieldKey / label）、`rowCount`。**不记任何单元格值**、不记整份文件、不记 forms 记录内容。
- **D-7（上限与错误）**：单次导出最多 **10,000 个数据行**（含在岗缺省行，不含表头）。`loadBoardData`
  在 roster 构建后、读活跃记录与 forms 之前，用 `roster.length` 对导出做预检：`getBoard` 不设上限；
  `exportBoard` 超过即 413 `PRESENCE_EXPORT_ROW_LIMIT_EXCEEDED`（details `{limit:10000}`），不截断不抽样。
  读取并配对授权 forms 后、生成工作簿前，再验 **动态 forms 列 ≤ 100** 与 **数据区单元格 ≤ 500,000**
  （`rowCount × (所选基础列数 + 动态列数)`，空格也计，不含表头）；超限分别 413
  `PRESENCE_EXPORT_COLUMN_LIMIT_EXCEEDED`（details `{limit:100}`）与
  `PRESENCE_EXPORT_CELL_LIMIT_EXCEEDED`（details `{limit:500000}`），不静默截断/丢列。
  **聚合字节预算**：所有导出（含 `includeFormFields=false`）另受
  `PRESENCE_EXPORT_MAX_PAYLOAD_BYTES = 64 * 1024 * 1024`（64 MiB）限制，按 UTF-8 字节计入基础行全部
  字符串字段（含**即使未选备注列也已读入的完整 `remark`**）与已授权 forms values 的实际 JSON 字节；
  **不是读完再算总大小**：基础侧在 `listActiveRecords` 之前用新增的
  `repository.sumActiveRecordTextBytes(...)` 聚合预检、取到行后再按 `items` 实际字节校准；forms 侧把
  剩余预算传入端口，forms **先元数据后授权、再按 ≤16 条 chunk 顺序取值**，每收入一条前累计检查，
  超限立即停读后续 chunk。超过统一 413 `PRESENCE_EXPORT_PAYLOAD_LIMIT_EXCEEDED`，details
  `{limit, usedBytes, stage:'base'|'forms'}`，不截断、不抽样、不生成 xlsx、不写成功审计、不发部分文件。
  选 64 MiB 的依据见 §2.4（`256 KiB/行 × 10,000 行` 理论上限约 2.44 GiB）。无成员时正常导出只有表头的
  文件，`rowCount=0`。其他错误语义见 §2.6。
- **D-8（公式注入与文本）**：所有人工可控文本（看板基础字段、form 值、form 字段标签、动态表头）都以
  **字符串单元格**写入，绝不使用 `type: 'Formula'`；对可能被电子表格软件当公式解释的文本做前导单引号
  转义（规则见 §2.4），数字字段只在值为有限数字时写数字单元格。不写宏、外部链接、超链接关系。
- **D-9（前端）**：看板页头新增「导出 Excel」按钮和 Modal；选择仅保存在 React 局部 state，不持久化、
  不 localStorage、不新增菜单/路由/权限。下载能力加在 `@work/http-client`：`download()` 复用鉴权/租户/
  trace 头，成功返回 Blob/文件名/Content-Type，非 2xx 必须先解析统一 JSON 错误 envelope 并抛 `ApiError`。
- **D-10（无 DDL / 无新权限）**：presence 与 forms 均无新表、无迁移、无 `db:generate`、无枚举/权限/seed/
  manifest 改动；`getBoard` 的响应、`getRecordById` 的 HTTP 语义与现有权限模型不变。

### 选型偏差声明与记录门口径（评审通过 / 已确认，2026-12-19，按推荐口径）

- **现状（2026-12-19 复核；旧证据过期）**：`docs/rfc/m9-presence-v2.md` §5.4（`:128-138`）的预设仍是
  `exceljs`。原报告 2026-07-10 的「唯一推荐 `write-excel-file@4.1.1`」只对当时版本成立，**现已过期**：
  npm latest 为 `4.1.20`；4.1.2 起新增 `archiver-node`（4.1.20 为 `fflate ^0.8.4` +
  `archiver-node ^9.0.1`，所以“运行时仅依赖 `fflate`”只对 4.1.1 成立）；4.1.2 修文本等于
  `toString` / `constructor` 等对象原型键时的错误输出，4.1.4 修非法 XML 字符过滤，4.1.18 升级
  `archiver-node` 以修 `readdir-glob` 依赖安全问题。原报告文末已追加 **2026-12-19「补充复审
  （addendum）」**（`:118-171`，含 npm registry latest、`write-excel-file@4.1.20` CHANGELOG 链接与
  文末 2026-12-19 决定）；本任务包以该 addendum 为当前事实，不把旧结论当现行结论。RFC §5.4 的原始
  预设文字保留（不静默改写），等价替代结论按本任务包与 addendum 记录。
- **选型评审结论（2026-12-19，评审通过 / 已确认，按推荐口径）**：批准 `write-excel-file` 作为**首选
  库族**；当前 `write-excel-file` 4.1.x（≥4.1.18，2026-12-19 latest 4.1.20）作为执行版本线。
  **4.1.20 只是 2026-12-19 的候选版本，不是已批准锁版**。实施第一步仍必须按 addendum 与 §2.9 对当前
  候选精确版本重做完整依赖链/许可/audit/Node 22/回归/多列基准审查，通过后才可安装并锁定精确版本，并在
  PR、`verification-log` 回填精确版本、确认人、日期与链接。完整依赖链包含 `archiver-node@9.0.1` 及其
  传递闭包，不能用“只有 `fflate`”论证。
- **回退 `exceljs@4.4.0` 的条件（任一触发即停下重评，不能带病上线）**：
  1. 实施前当前版本的依赖复审、基准或安全审查未通过，或 2026-12-19 的确认结论被评审变更；
  2. Node 22 的 CI、类型检查、构建或生产 Docker 中该候选版本不可用/打包失败（注意
     `archiver-node@9.0.1` 自己要求 Node `>=20`）；
  3. §4.4 的多列/长文本 10,000 行基准出现 OOM、超过评审使用的同步预算（建议触发线：10k 场景单次 >10s 或
     RSS 增量 >256 MiB），或输出文件无法由 Excel/LibreOffice 正常打开；
  4. 锁定后的完整依赖链有未处置的安全告警、许可不合规、意外 install script、来源不一致，或
     `constructor`/`toString`/非法 XML 字符回归未过；没有把握在当前已复审版本修复时不得私自升级到
     未审查的更新版本。
- **回退边界**：只替换工作簿写入适配（`presence-board-export.workbook.ts` 的库调用、依赖、锁文件、
  基准和选型记录）；端点、查询 DTO、列语义、授权/审计/表单门、响应头、前端和测试场景不变。若改用
  ExcelJS 的 streaming writer，需要重新评审同步响应实现与内存/流式边界；不得在本切片里顺手引入
  异步任务系统。回退后重新做依赖/基准核验与安全评审，并按新的评审结论更新选型状态，不把回退预案当作
  已批准锁版。
- **记录门口径（2026-12-19 已确认，见 M9 RFC §13 勘误）**：RFC §13 原句 `:245-246` 的
  `forms:presence-definition:view` 是笔误（历史原文保留不重写）；同日已在该 RFC §13 `:248-250` 追加
  勘误并确认：记录值/导出字段的权限门是 **`forms:record:view` + 该记录 slot 的 dataType 数据范围 +
  实时部门 `matchesScope`**（对齐 §9-C、§7 与现有 `getRecordById`）；`forms:presence-definition:view`
  仅用于定义模板。security-reviewer 仍须按此门专门核查越权外发面，但该口径已确认、无未决歧义。

### 本切片不做（越界即打回）

- 异步导出、任务队列、进度条、轮询、任务历史、断点续传、导出结果持久化。
- 超预算时截断、抽样、跳过超限记录后继续导出，或自动切成异步/分片下载；一律 413 拒绝，不产出部分文件。
- 导出模板、品牌样式/字体/配色/多 sheet/图表/冻结窗格等「导出体验细化」；只做基础可读表格
  （表头加粗、固定列宽、必要换行），不把它们包装成模板系统。
- 新增权限点、角色、seed、data_type、scope 模型或 platform 读端口；改看板筛选/分组/排序。
- 列配置持久化、用户预设、逐 forms 字段勾选、列选择跨刷新记忆。
- 通用 forms 导出、新的 forms HTTP 导出/批量查询端点、`GET by-id` 语义改动、forms 定义管理 UI。
- 改状态字典、登记、取消、通知/事件、M9-3b 的看板与登记页面（除看板页头导出入口及相应样式）。
- 下载 forms 的 file/image 附件、生成外链、支持 xlsx 导入、PDF/CSV、宏/外部公式、数据校验下拉等。
- 顺手修 M4/M9 历史 follow-up（`cancelRecord` 企业复核、状态字典展示对称、`remark` 登记侧长度限制、
  已过期的 security 文档句子等）——只在 §7 登记，不在本切片扩大范围。

## 1. 必读（按顺序，引用条款不要凭记忆）

> 既有源码/文档的行号取自落稿时的 `main`（`183d842`，已包含 `b45d319`）；本任务包新增段落与
> `docs/research/xlsx-dependency-evaluation.md` 的 2026-12-19 addendum 行号取自本次修订后的 worktree
> 文件，后续仍可能再编辑；实现时若漂移以符号/标题为准。

1. `AGENTS.md`：§2 模块边界（业务模块只能依赖自身 contract / packages / platform-sdk，禁止跨 schema 和跨模块
   内部 import）、§4 统一错误信封、§5 交付门禁和提交规范；`docs/doc-index.md` §1（`:5-24` 文档优先级）与
   §5（`:194-213` 哪些变更需要文档审查；本切片引入关键依赖必须留痕）。
2. `docs/rfc/m9-presence-v2.md`：**§5.4（`:128-138`）导出范围/实现落点/依赖选型/forms 门**；§7（`:162-173`）
   权限；§9（`:187-203`，尤其 C 项 `:200-203`）；§10（`:205-209`）审计；§12（`:219-231`）测试；§13
   （`:233-251`，M9-4 的 security-reviewer 重点；`:248-250` 为 2026-12-19 记录门勘误）；§15-7/9
   （`:268-287`）；§16 M9-4 行（`:289-301`）。
3. `docs/research/xlsx-dependency-evaluation.md`：原 2026-07-10 审查（`:1-114`）是历史证据；**以文末
   2026-12-19「补充复审（addendum）」（`:118-171`，含文末 2026-12-19 决定）为当前依据**。4.1.1 的
   结论已过期；已批准 `write-excel-file` 4.1.x（≥4.1.18，latest 4.1.20 为候选版本）作为首选库族，
   精确版本仍须在实施第一步重做依赖复审后锁定（不通过回退 `exceljs@4.4.0`）。
4. `docs/foundation-progress.md`：总览 M9 状态（`:27`）、当前下一步（`:195-204`）、§6.6 切片表（`:342-352`）、
   §7 已知 follow-up（`:360-417`，特别别把已有遗留当成本切片范围）。
5. `docs/security-baseline.md`：§5.1-5.3（`:196-275`，权限/后端校验/数据范围）；§6 审计（`:277-316`）；
   §7 输入输出/错误信封（`:318-338`）；§8.2 平台只读端口（`:385-393`）；§13 日志（`:484-500`）；
   §14 测试（`:501-519`）；§16 变更门（`:534-546`）。
6. `docs/module-contract.md`：§5 API 命名与既有 M9 路由（`:116-169`）；§7.1 跨 schema 数据访问规则——
   §7.1.2 允许通道（`:214-240`）、§7.1.3 绝对禁止（`:241-250`）、§7.1.4 工程层边界（`:251-264`）、
   §7.1.6 平台出口（`:276-294`）。本切片新增的是 presence→forms 的**出站端口 + 宿主适配器**，不是
   platform 端口，也不是跨 schema 读。
7. 既有任务包口径（不要只看结论，读原段）：
   - `docs/tasks/m9-2-self-registration-forms-generalization.md` §0（`:44-86`，出站端口 + 宿主适配器、
     security 关注点）、§2.4-2.7（`:223-339`，`PresenceFormsLinkPort` / adapter 是现有范式）。
   - `docs/tasks/m9-3a-board-realtime-backend.md` §0（`:42-108`，看板 DTO、scope、forms 值不随看板下发）、
     §2.2-2.5（`:191-294`，`PresenceBoardEntryDto` 与 `getBoard` 语义）。
   - `docs/tasks/m9-3b-web-v2.md` §0（`:35-122`，L2 还原度判定、D-1、本切片必须接上的入口位置）、
     §2.2/§2.6（`:195-223`、`:265-285`，看板与 `PresenceSection` 不回改）。
8. presence 现状（按方法名读，落稿行号）：
   - `modules/presence/api/src/status/presence-status.service.ts`：`getBoard` `:62-141`、空名册早退
     `:94-96`、`getEmployeeStatus` `:143-185`、constructor 的 `@Optional() @Inject(PRESENCE_FORMS_LINK)`
     `:50-60`；不要在导出里另写一套 scope/名册/活跃记录过滤。
   - `modules/presence/api/src/status/presence-board.controller.ts:7-15`；`@work/nest-common` 的
     `dtoValidationPipe`（`packages/nest-common/src/http/dto-validation.pipe.ts:9-31`）与全局
     `configurePlatformHttp` 里的 `ValidationPipe`（`packages/nest-common/src/http/configure-platform-http.ts:9-26`；
     `transform: true` / `enableImplicitConversion: true` / `whitelist` / `forbidNonWhitelisted`）。
   - `modules/presence/contract/src/status.dto.ts:26-40`（`PresenceBoardEntryDto`，含 `formRecordId`）；
     `permissions.ts:3-8`（无导出专用权限）；`manifest.ts:4-41`、`platform-manifest.ts:4-56`（菜单不动）。
   - `modules/presence/api/src/db/presence.repository.ts`（`listActiveRecords`/`listStatusTypes`/
     `ensurePresetStatusTypes` 等接口）；`postgres-presence.repository.ts`（活跃记录按 userIds 查询的现状）。
   - `modules/presence/api/src/forms-link/presence-forms-link.port.ts:1-17`（现有 create-only 端口）。
9. forms 现状（重点，不得绕门）：
   - `modules/forms/api/src/forms/forms.service.ts`：`createRecord` `:158-213`；`getRecordById`
     `:370-386`（`requirePermission(recordView)` `:375`，slot `dataType` + subject 门 `:380-384`）；
     `loadAuthorizedSubject` `:440-462`（实时 `employeeLookup` + `resolveScope` + `matchesScope`）；
     `getRecord` 的 port-only 警告 `:360-368`；`requirePermission` 缺权限 404 `:719-723`。
   - `modules/forms/contract/src/slots.ts:62-85`（`presence.status.*` 的 `dataType:'presence'`、
     `subjectType:'employee'`、`cardinality:'append'`）；`forms.dto.ts:19-43`（`FormRecordDto`/values 快照）；
     `fields.ts:1-29`（字段类型与上限）；`ports.ts:13-42`。
   - `modules/forms/api/src/db/forms.repository.ts:88-117`（单条读接口）；`in-memory-forms.repository.ts:207-220`；
     `postgres-forms.repository.ts:387-396`、`:613-635`（目前逐条读，尚无批量读）；`forms-record.controller.ts:11-14`。
   - `apps/gateway-api/src/forms-link/presence-forms-link.adapter.ts:7-34`（真实 currentUser 构造 actor，
     不吞异常、不加业务逻辑）；`apps/gateway-api/src/forms-link/presence-forms-link.module.ts`
     已是 `@Global()` 接线，无需新增 module。
10. 平台与传输：
    - `apps/platform-api/src/scope/platform-scope.service.ts:23-84`（`resolveScope` 四态、`matchesScope`）；
      `apps/platform-api/src/users/employee-lookup.service.ts:9-62`（`listEmployeesByIds` 的 active +
      enterprise + 实时部门口径）；`packages/platform-contract/src/scope.ts`、`users.ts`、`audit.ts`、`rbac.ts`。
    - `packages/http-client/src/types.ts:24-43`（现 `HttpClient` 无 binary/download 方法）；
      `create-http-client.ts:10-63`（现有请求/401/envelope）、`:209-220`（`readJson`）、`:65-159`（SSE 同样不走
      URL token）。新增下载能力不能破坏既有 JSON/SSE 请求。
    - 审计端口 `PlatformAuditPort.record`：`packages/platform-contract/src/audit.ts:3-7`，metadata 定义
      `rbac.ts:76-87`；`buildAuthAuditContext`：`packages/nest-common/src/auth/request-with-auth.ts:26-32`。
11. web 现状：
    - `modules/presence/web/src/pages/PresenceBoardPage.tsx:38-67`（页头、刷新、表格）、`:69-119`（列）；其
      spec `PresenceBoardPage.spec.tsx:23-33`（runtime mock 现无 `download`）。
    - `modules/presence/web/src/api/presence-api-client.ts:11-30`、`runtime.ts:10-15`；镜像客户端只可
      `@work/http-client`，不 import platform/forms web 内部实现。
    - 共享 UI：`packages/ui/src/index.ts` 导出 `Modal`、`Checkbox`、`Button`、`Toast`、`Icon` 等 24 个组件；
      `Modal.tsx:4-39`、`Checkbox.tsx:9-21`、`Toast.tsx:3-25`、`Icon.tsx:19-195`（没有 download 图标，
      用现有 `doc` 图标，不新增图标）。
12. 工程门禁与测试先例：
    - `docs/development-workflow.md` §2（`:22-51`）交付命令、§7（`:130-151`）还原度 A/B、L1/L2；
      `docs/agent-workflow.md` §1-2（`:16-49`）证据纪律（命令+结果、失败分段复跑，不重跑到绿）。
    - `docs/runbooks/presence-mvp-smoke.md:13-60`（PG 起停、`verify:full`、`docker:build` 与 28P01 故障树）。
    - 根 `package.json:21`：`test:e2e` 是**显式文件枚举**，新 e2e 必须追加入口；`vitest.web.config.mts:10`
      只收 `*.spec.tsx`；`vitest.config.mts:9-16` 收 `*.spec.ts`；`vitest.e2e.config.mts:11`。
    - e2e 先例：`apps/gateway-api/src/presence-board-realtime.e2e-spec.ts`（`:20-59` 环境设置、`:61-121`
      名册/范围、`:254-304` 建部门/建员工/建角色助手、`:194-252` 表单值不随看板下发）；
      `apps/gateway-api/src/presence-registration-forms.e2e-spec.ts:78-129`（配定义 + 带 form 登记 + by-id 回读）。
    - `infra/docker/Dockerfile.node-service:1-20`（Node 22、`pnpm install --frozen-lockfile`）；
      `modules/presence/CLAUDE.md`、`apps/gateway-api/CLAUDE.md`（显式 `@Inject` 与双全局 guard 的坑）。

## 2. 设计要点（严格遵守）

### 2.1 契约常量与查询 DTO

新增 `modules/presence/contract/src/presence-board-export.dto.ts`（从 contract `index.ts` 导出），
作为前端/后端共用的列单源，至少包含：

```ts
export const PRESENCE_EXPORT_BASE_COLUMNS = [
  'userName',
  'employeeNo',
  'departmentName',
  'statusLabel',
  'startAt',
  'endAt',
  'remark',
] as const;
export type PresenceExportColumn = (typeof PRESENCE_EXPORT_BASE_COLUMNS)[number];
export const PRESENCE_EXPORT_COLUMN_LABELS: Record<PresenceExportColumn, string> = {
  userName: '姓名',
  employeeNo: '工号',
  departmentName: '部门',
  statusLabel: '状态',
  startAt: '开始时间',
  endAt: '结束时间',
  remark: '备注',
};
export const PRESENCE_EXPORT_MAX_ROWS = 10_000;
export const PRESENCE_EXPORT_MAX_DYNAMIC_COLUMNS = 100;
export const PRESENCE_EXPORT_MAX_CELLS = 500_000;
export const PRESENCE_EXPORT_MAX_PAYLOAD_BYTES = 64 * 1024 * 1024;
export const PRESENCE_EXPORT_XLSX_MIME =
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
export interface PresenceBoardExportOptions {
  columns: PresenceExportColumn[];
  includeFormFields: boolean;
}
```

API 侧新增 `modules/presence/api/src/status/presence-board-export.dto.ts`：

- `PresenceBoardExportQueryDto` 由 `@Query(dtoValidationPipe(...))` 整体校验（**不要**逐个
  `@Query('columns')` 拆取，否则 unknown query 字段会被静默忽略，无法保证不接受范围参数）。
- **不要把 `columns` 改成数组字段**：全局 `configurePlatformHttp`（`configure-platform-http.ts:16-24`）
  的 `ValidationPipe` 已带 `transform: true`、`enableImplicitConversion: true`、`whitelist`、
  `forbidNonWhitelisted`，会对 `@Query` 先做一次变换；随后显式的 `dtoValidationPipe` 还会再做一次
  `plainToInstance` + `validateSync`。因此 DTO 里的 `columns` **必须保持 `string`**，不要加把 string 变
  array 的 `@Transform`、也不要声明为数组；两次验证对同一输入必须幂等。
- `columns`：必填非空的单个逗号分隔字符串；DTO 用 `@IsString` + 白名单格式校验（token 只能取
  `PRESENCE_EXPORT_BASE_COLUMNS`，不允许空 token/未知 token/前后空白）。**拆分与规范化不在 DTO
  property transform 里做**：controller 校验后调用纯函数
  `parsePresenceExportColumns(query.columns): PresenceExportColumn[]`（与 DTO 同文件导出）：
  `split(',')` 后检空 token/重复/未知并抛 `BadRequestException`（统一 `HTTP_400`），返回按
  `PRESENCE_EXPORT_BASE_COLUMNS` 固定顺序排好的数组；service 收 `PresenceBoardExportOptions`。
- `includeFormFields`：可选 `'true' | 'false'`，缺省按 `false`；其他值 400。
- DTO 加 `dtoValidationPipe` 已有的 `forbidNonWhitelisted`，因此 `departmentId=...` 等额外字段也 400。
  请求不带任何 client-supplied row scope。

推荐的请求形态：

```http
GET /api/presence/board/export?columns=userName,employeeNo,departmentName,statusLabel,startAt,endAt,remark&includeFormFields=true
```

### 2.2 presence 导出编排：复用 getBoard 的唯一读路径

改 `modules/presence/api/src/status/presence-status.service.ts`：

1. 从现有 `getBoard`（`:62-141`）抽出私有
   `loadBoardData(currentUser, limits?: { maxRows?: number; maxPayloadBytes?: number })`，返回
   `{ items: PresenceBoardEntryDto[]; scope: PlatformScope }`。所有 scope/日期/名册/缺省态/活跃记录
   查询次序与现有逻辑一致；`getBoard` 仅包一层不传 `limits`：
   `const { items } = await this.loadBoardData(...); return { items };`。
   **`getBoard` 的响应与调用次数不得变化**（现有单测/e2e 是回归护栏）。
   **行数预检**：roster 数组已取到、尚未调用 `repository.listActiveRecords` 之前，若
   `limits?.maxRows !== undefined && roster.length > limits.maxRows`，立即抛 413 的
   `PRESENCE_EXPORT_ROW_LIMIT_EXCEEDED`（details `{limit: PRESENCE_EXPORT_MAX_ROWS}`）。一名成员恒一行
   （含在岗缺省行），所以 `roster.length` 就是数据行数；不得等 `items` 构造或读完活跃记录后才检查。
   后续任何行数断言只是防御，不是权威检查。
   **基础载荷预检**：仅在传入 `limits.maxPayloadBytes` 且 roster 非空时，在调用
   `repository.listActiveRecords` **之前**调用本次新增的
   `repository.sumActiveRecordTextBytes({ enterpriseId: scope.enterpriseId, at, userIds: rosterIds })`
   ——它与 `listActiveRecords` 用同一组过滤条件（企业、时段、活跃、userIds），只返回该批活跃记录会被
   载入的全部文本字段的 UTF-8 字节合计（必须完整含 `remark`；SQL 用 `octet_length` 聚合，不把文本拉到
   JS；内存实现用 `Buffer.byteLength`，并有单测/集成测试）。再加 roster 的姓名/工号/部门文本字节，
   若已超过 `limits.maxPayloadBytes`，**在读任何活跃记录之前**以 413
   `PRESENCE_EXPORT_PAYLOAD_LIMIT_EXCEEDED`（`stage:'base'`，details 带 limit/usedBytes）拒绝。
   这是对无长度上限 `remark` 的防 OOM 前置闸；`getBoard` 不传 `limits`，不调用它、行为不变。
2. 新增：

   ```ts
   async exportBoard(
     currentUser: CurrentUserDto,
     options: PresenceBoardExportOptions,
     auditContext: PresenceAuditContext,
   ): Promise<{ buffer: Buffer }>
   ```

   步骤固定：
   - `const { items, scope } = await this.loadBoardData(currentUser, { maxRows: PRESENCE_EXPORT_MAX_ROWS, maxPayloadBytes: PRESENCE_EXPORT_MAX_PAYLOAD_BYTES });`
     （一次名册/记录快照；不得先调公共 `getBoard()` 再另查；行上限与基础载荷预检已生效）。
   - `const baseUsedBytes = measureBasePayloadBytes(items);`（§2.4：所有 item 字符串字段，含**即使未
     勾选也已读入的完整 `remark`**）→ 若 `baseUsedBytes > PRESENCE_EXPORT_MAX_PAYLOAD_BYTES`，在取 forms/
     生成工作簿/写审计前抛 413 `PRESENCE_EXPORT_PAYLOAD_LIMIT_EXCEEDED`（`stage:'base'`）；否则
     `remainingPayloadBytes = PRESENCE_EXPORT_MAX_PAYLOAD_BYTES - baseUsedBytes`。
   - 仅当 `options.includeFormFields === true` 且存在带 `formRecordId` 的行时才读取 forms：收集这些
     不透明 id；若 `this.formsLink === undefined` 抛 `PRESENCE_EXPORT_FORMS_UNAVAILABLE`/500（不得静默
     把 forms 列当空）。若 `remainingPayloadBytes <= 0` 则不再调 forms，直接 413
     `PRESENCE_EXPORT_PAYLOAD_LIMIT_EXCEEDED`（`stage:'forms'`，`usedBytes:baseUsedBytes`）。否则**一次**
     调用 `this.formsLink.getStatusFormRecords(currentUser, recordIds, { maxPayloadBytes: remainingPayloadBytes })`。
     include=false 时绝不调 forms，但基础字节预算仍生效。
   - 若 forms 返回 `budgetExceeded === true`，或 `baseUsedBytes + forms.usedBytes > PRESENCE_EXPORT_MAX_PAYLOAD_BYTES`，
     立即抛 413 `PRESENCE_EXPORT_PAYLOAD_LIMIT_EXCEEDED`（`stage:'forms'`；details 的 `limit` 为常量、
     `usedBytes` 为 `baseUsedBytes + forms.usedBytes`）；不生成表格/xlsx、不写成功审计、不返回部分文件。forms 在超限
     时已在预算内就地停止并返回 `usedBytes`（§2.3），presence 不重新读取任何记录。
   - 把返回记录与看板行做**完整性配对**（防 confused-deputy / 交叉行）：只接受
     `record.recordId === row.formRecordId`、`record.subjectId === row.userId`、
     `record.slotKey === \`presence.status.${row.status}\`` 的记录；任何不匹配/多余/重复的记录丢弃，
     该行 forms 单元格留空（不是 500）。只有 `isDefault:false` 的行才会有 `formRecordId`。
   - 调 `buildPresenceBoardExportTable(...)` 构造最小表格模型（其中在渲染前校验动态 forms 列数
      ≤ `PRESENCE_EXPORT_MAX_DYNAMIC_COLUMNS` 与数据区单元格数 ≤ `PRESENCE_EXPORT_MAX_CELLS`，超限按
      §2.6 抛 413；具体见 §2.4），再调 `renderPresenceBoardWorkbook(...)` 得到 Buffer。它必须能处理
      `items=[]`（只写表头）。
    - Buffer 成功生成后、返回前，`await this.auditService.record(...)` 写成功审计（§2.5）。审计失败就
     抛错，不能返回文件。
   - 返回 `{ buffer }`；响应头与文件名由 controller 处理（§2.6）。

3. 不要依赖 `getBoard` 返回的 `items` 里已有的 `statusLabel` 重新计算东西；导出沿用它，保持与看板同源。
4. 导出不得改 `getEmployeeStatus`、`createRecord`、`cancelRecord` 或 repository 写路径。

### 2.3 forms 批量读取：遵守模块边界，逐 subject 过记录门

读取 forms 记录值需要跨模块，但不能让 presence import forms，也不能让 forms 读 presence 数据。沿用 M9-2
的出站端口 + gateway 宿主适配器：**presence 只定义自己的窄端口；gateway 负责把端口接到 `FormsService`。**

#### 2.3.1 presence 出站端口（`presence-forms-link.port.ts`）

扩展 `PresenceFormsLinkPort`，**不 import 任何 forms 包**，本地镜像窄类型：

```ts
export interface PresenceFormsLinkValueView {
  fieldKey: string;
  label: string; // forms 的 fieldLabelSnapshot
  fieldType: string; // forms 的 fieldTypeSnapshot；本地用 string，不引 forms 类型
  value: unknown;
  displaySnapshot?: unknown;
  sortOrder: number; // forms 的 sortOrderSnapshot
}

export interface PresenceFormsLinkRecordView {
  recordId: string;
  slotKey: string;
  subjectId: string;
  values: PresenceFormsLinkValueView[];
}

export interface PresenceFormsLinkReadOptions {
  /** presence 扣掉基础行实际字节后，本次调用可用的剩余预算（UTF-8 字节） */
  maxPayloadBytes: number;
}

export interface PresenceFormsLinkReadResult {
  records: PresenceFormsLinkRecordView[];
  /** 已返回 records 的 values 实际 JSON UTF-8 字节合计 */
  usedBytes: number;
  /** true = 预算在读取/累积途中耗尽；presence 必须 413，不得使用已返回的部分记录 */
  budgetExceeded: boolean;
}

export interface PresenceFormsLinkPort {
  // 既有 createStatusFormRecord(...) 不改
  getStatusFormRecords(
    currentUser: CurrentUserDto,
    recordIds: string[],
    options: PresenceFormsLinkReadOptions,
  ): Promise<PresenceFormsLinkReadResult>;
}
```

`recordIds` 是服务端从 `getBoard` 记录读出的 opaque `formRecordId` 集合（去重后不超过 10,000），
绝不来自请求。`maxPayloadBytes` 是 presence 按 `PRESENCE_EXPORT_MAX_PAYLOAD_BYTES - baseUsedBytes`
算出的剩余预算，必须原样下传。`records` 的顺序不作契约，调用方以 `recordId` 配对。`budgetExceeded:true`
表示 forms 已就地停读；presence **不得**把 `records` 当成可导出的部分结果使用（必须 413）。
端口新增不破坏原有 `@Optional() @Inject(PRESENCE_FORMS_LINK)` 创建登记路径。

#### 2.3.2 forms 新增批量服务方法（无新 HTTP 路由）

`modules/forms/api/src/forms/forms.service.ts` 新增：

```ts
async getViewableRecordsByIds(
  actor: FormActorContext,
  currentUser: CurrentUserDto,
  recordIds: string[],
  options: { maxPayloadBytes: number },
): Promise<{ records: FormRecordDto[]; usedBytes: number; budgetExceeded: boolean }>
```

实现要求（照 `getRecordById` / `loadAuthorizedSubject` 的语义逐条对齐）。**关键：先元数据/授权、后
分块读 values；不是先把全部 records 的 values 读出来再算总大小。**

1. 先 `requirePermission(actor, formsPermissions.recordView)`；缺权限保持 **404**（`NotFoundException`，
   不枚举存在性）。`recordIds` 去重；空数组返回 `{ records: [], usedBytes: 0, budgetExceeded: false }`。
   非 UUID 形态的 id 直接丢弃（视作不可见，不能把 `invalid input syntax for type uuid` 变成 500）。
   把 `options.maxPayloadBytes` 视为有限非负安全整数；0 是合法边界（任何非空 values 都会超限）。
2. **Phase A：只读元数据并授权**。调新增 repository 方法
   `findRecordsByIds(actor.enterpriseId, ids)`（**不读取 values**；SQL/内存都按 `enterpriseId` 圈定；
   不返回其他企业），每条记录用 `resolveFormSlot(record.slotKey)`（非 `resolveActiveFormSlot`，与
   `getRecordById` 一致：历史记录在槽位状态变化后仍可读）；不存在 slot 跳过；
   `record.subjectType !== slot.subjectType` 跳过。对出现过的每个 `slot.dataType` 分别
   `resolveScope(currentUser, slot.dataType)`（`presence` 记录就是 `'presence'`；不要复用调用方/看板的
   scope 结果）；对去重后的所有 subjectId **一次** `employeeLookup.listEmployeesByIds(currentUser.enterpriseId,
   subjectIds)` 取实时部门，用 `matchesScope({ id: subject.id, enterpriseId: currentUser.enterpriseId,
   departmentId: subject.departmentId }, scope)` 逐条判断；缺失/停用 subject 跳过。此阶段不返回、也不
   记录「不存在 / 越权 / 缺定义 / slot 不存在」的原因。
3. **Phase B：仅对已授权 ID 分块读 values**。把授权通过的 ID 按确定顺序排好，**顺序**每块最多
   `FORMS_EXPORT_READ_CHUNK_SIZE = 16` 个 ID，每块调用新增的
   `repository.findRecordsWithValuesByIds(actor.enterpriseId, chunkIds)` 一次；**不得**
   `Promise.all` 并发预取下一块，不得用未授权的 ID 调 values 方法，不得退回逐条
   `findRecordWithValues`，也不得先带全量 IDs 调 values 方法。块内按 ID 顺序逐个处理。
4. **就地记账**：对块内每条 record，`recordBytes = Buffer.byteLength(JSON.stringify(record.values ?? []),
   'utf8')`（实际存储值快照的 UTF-8 JSON 字节；含 label/displaySnapshot 等；与写入侧
   `FORM_FIELD_LIMITS.maxRecordValuesJsonBytes` 口径同族，但以**出库快照实际字节**为准）。在把 record
   放进结果**之前**判断：若 `usedBytes + recordBytes > options.maxPayloadBytes`，置
   `budgetExceeded = true`，**不**收该条及块内后续、立即退出循环且不读下一块；否则 push 并累加
   `usedBytes`。一块处理完若还有后续块且 `usedBytes >= options.maxPayloadBytes`，也置
   `budgetExceeded = true` 并停止（不预取下一块）。恰好等于预算允许；再 1 字节即超限。
5. 返回 `{ records, usedBytes, budgetExceeded }`：`records` **只含预算内的已授权记录**，`usedBytes`
   是这些 records 的 values JSON 字节合计；超限的那条及其后记录不得返回。**超预算不是抛异常**（缺权限
   仍是 phase 0 的 404）；由 presence 看到 `budgetExceeded:true` 后统一抛 413
   `PRESENCE_EXPORT_PAYLOAD_LIMIT_EXCEEDED`。不写审计、不发事件、不读 definition、不碰 file storage。
6. 峰值上界：预算内的已返回 record 累计 ≤ `maxPayloadBytes`，外加**至多一个 16 条记录的 chunk**在
   内存中；之后没有预取。以写入侧 256 KiB/行估计，该 chunk 额外约 4 MiB（快照实际字节按上式计费）。
   不得把全部 values 载入后再做一次汇总检查。
7. 不得用 `getRecord`（port-only 无 subject 门）；不得放宽 `getRecordById` 原有的 404 语义。HTTP
   `GET /api/forms/records/by-id/:recordId` 行为不变，也没有新增 HTTP 路由。

`FormsPort`（`modules/forms/contract/src/ports.ts`）同步声明该方法以保持公开 contract 完整；
`FormsService` 已由 `modules/forms/api/src/index.ts:2` 导出，gateway 无需新依赖。

Repository 增量：

- `FormsRepository` 新增
  `findRecordsByIds(enterpriseId: string, ids: string[]): Promise<FormRecordDto[]>`：只取 record 元数据
  （**不含 values**，不调 `listValuesByRecordId`），供 Phase A 授权。
- `FormsRepository` 新增
  `findRecordsWithValuesByIds(enterpriseId: string, ids: string[]): Promise<FormRecordDto[]>`：只接受
  Phase B 的 ≤16 条 chunk；返回值按 `sortOrderSnapshot` 排序。
- `InMemoryFormsRepository` 两个方法都按 enterprise + id 集合过滤，且 values 仅第二个方法带出。
- `PostgresFormsRepository`：元数据方法一条查询；values 方法每个 chunk 两次批量查询（记录
  `WHERE enterprise_id=$1 AND id = ANY($2::uuid[])`，值 `WHERE enterprise_id=$1 AND record_id =
  ANY($2::uuid[]) ORDER BY record_id, sort_order_snapshot ASC`）后按 recordId 组装；空 ids 不查库。
  禁止逐条查询；value 读取调用必须能由测试证明是按 chunk 而不是全量一次。

#### 2.3.3 gateway 宿主适配器

改 `apps/gateway-api/src/forms-link/presence-forms-link.adapter.ts`：

- 把现有 `createStatusFormRecord` 内联的 actor 构建抽为私有 helper（仍从真实 `currentUser` 取
  enterpriseId / userId / account / 该用户当前 permissions；**不得用 system/admin actor**）。
- 实现 `getStatusFormRecords(currentUser, recordIds, options)`：
  - 调 `formsService.getViewableRecordsByIds(actor, currentUser, recordIds, options)`；
  - 只保留 `slotKey.startsWith('presence.status.')` 且 `subjectType === 'employee'` 的记录，映射为
    presence 的本地窄 DTO；**不要**把 forms 的 `FormRecordDto` 整对象透传给 presence；
  - `usedBytes` 与 `budgetExceeded` **原样透传**（即使 adapter 随后过滤掉非 presence 记录，也不得把
    `usedBytes` 改小或把 `budgetExceeded` 改 false——保守多计、绝不少计）；`records` 为空时也要保留
    预算结果；
  - `NotFoundException` → 返回 `{ records: [], usedBytes: 0, budgetExceeded: false }`（无
    `forms:record:view` 时基础导出仍成功）；其他异常原样抛出；
  - 不读 definition、不下载文件、不重试、不把异常改成 403/空成功；预算超限不在这里抛，交给 presence
    统一映射。
- `PresenceFormsLinkModule`/`GatewayModule` 的装配保持现状；不新增 provider/controller。

**为什么不是直接调 forms HTTP**：这台 gateway 内嵌两个模块，内嵌阶段经宿主适配器直调同一个 service
避免无意义自请求；vNext 拆分时仅适配器可换 HTTP 实现，presence 业务不变（同 M9-2，`:316-339`）。

### 2.4 工作簿内容、动态列与公式注入

新增纯函数模块 `modules/presence/api/src/status/presence-board-export.workbook.ts`（具体实现细节可由
实现者拆分，但对外至少保留可单测的表格构建与 workbook 渲染两个步骤）：

1. **列顺序**：先按 `PRESENCE_EXPORT_BASE_COLUMNS` 的固定顺序输出所选的每个基础列；表头取
   `PRESENCE_EXPORT_COLUMN_LABELS`。`columns` 顺序不生效（例如传 `remark,userName` 也只输出
   `姓名` 在前、`备注` 在后）。姓名/工号/部门取 `PresenceBoardEntryDto` 的实时名册值（M9-3a 后不是历史
   记录快照），与同 scope 的看板一致；不重新查询/不扩字段。
2. **基础行**：按 `loadBoardData` 返回的 `items` 顺序输出，一行一个成员（包括在岗缺省行）。字段映射：
   `userName`→姓名、`employeeNo`→工号、`departmentName`→部门、`statusLabel`→状态、`startAt`→开始时间、
   `endAt`→结束时间、`remark`→备注。缺值（在岗行的时间/备注、无部门、无备注等）写空单元格，不写
   `—`；时间保留服务端下发的 ISO 字符串，不转 `Date`、不按本地时区重排。
3. **forms 动态列**（只有 `includeFormFields=true` 才计算）：
   - 遍历输出行；只使用经过 §2.2 完整性配对且来自 `getStatusFormRecords` 的记录。
   - 列的身份是 `(slotKey, fieldKey)`；表头 = 该行 `statusLabel` + ` · ` + 记录值的
     `fieldLabelSnapshot`（空 label 回退 `fieldKey`），如 `出差 · 目的地`。同一身份只建一列（首个授权值
     的 label 为准）；动态列排在所有基础列之后，顺序按首次出现行的输出顺序、该记录内按
     `sortOrderSnapshot` 升序（同序按 fieldKey）。
   - 每行按自己的 `slotKey` 找列；该字段无值或该行无授权记录 → 该 forms 单元格空。无权记录不能贡献
     列名，也不能贡献值；一个授权记录都没有时不出现任何 forms 列（不是输出一堆空列）。
   - **不要**读取 definition、不要按当前 definition 补空字段；只用 record 的 values 快照
     （`fieldKey / fieldLabelSnapshot / fieldTypeSnapshot / value / displaySnapshot / sortOrderSnapshot`）。
     这对齐 M6 快照语义，也避免无谓的 `forms:presence-definition:view`。
   - 同一 `fieldKey` 在不同 slot 下互不合并（身份是 `(slotKey, fieldKey)`）。同一 slot 的 fieldKey
     每次记录至多一次（forms 写入已保证唯一）。
4. **forms 值展示**（只做基本可读，不引入 locale/时区框架）：
   - `text` / `textarea` / `date`：原字符串（date 保存的是 ISO 字符串）；
   - `number`：有限 JS number 写数字单元格；非有限/异常值回退为安全字符串；
   - `single_select`：优先 `displaySnapshot.label`，无则 `value`；
   - `multi_select`：优先 `displaySnapshot` 的 label 以 `、` 连接，无则原始 key 连接；
   - `employee`：优先 `displaySnapshot` 的 `name（employeeNo）` 以 `、` 连接，无则原始 id 连接；
   - `file` / `image`：只写「N 个附件」（按 `value` 数量），**不写 fileId、不生成链接、不下载文件**；
   - 其他/未知类型：非空值安全字符串化（对象用 JSON 字符串），空/null 写空。
5. **公式注入转义（强制，测生成物）**：
   - 对所有字符串单元格（含所有基础字段、动态表单值、表头、form 标签）统一过
     `sanitizeSpreadsheetText(raw)`：先去掉 XML 1.0 不允许的控制字符
     （`[\u0000-\u0008\u000B\u000C\u000E-\u001F]`，保留 `\t/\n/\r`），再对
     `/^\s*[=+\-@]/`（前导空白后以危险字符开头）或 `/^[\t\r]/` 开头的文本前加一个 ASCII 单引号 `'`。
     原本安全或已有前导 `'` 的文本不重复加。
   - 所有文本单元格都写成 `{ value: escaped, type: String }`；**绝不**写 `type: 'Formula'`，也**绝不**
     在单元格里创建超链接/外部关系。只有有限数字才用 `type: Number`。`number` 字段的 `-1` 是数字
     而不是注入文本。
   - 输出的 xlsx 中不能出现 `<f>` 公式节点；`=1+1` 这类值在单元格文本里应带前导 `'`。测试必须解包
     生成的真实 xlsx 校验，而不能只检查某个内部数组。
6. **xlsx 写入**：`import writeXlsxFile from 'write-excel-file/node'`，调用
   `await writeXlsxFile(sheetData, { sheet: '在位看板', columns: widths }).toBuffer()`
   返回 Buffer。`sheetData[0]` 是表头，其余行与 `items` 同序；表头/文本均走 `type: String`。只允许
   最小可读样式：表头加粗、固定列宽、备注/动态文本列启用 wrap；**不做**模板/配色/多 sheet/冻结窗格
   等体验细化。空 items 也必须产出合法、只有表头的 xlsx。
7. **导出上限（强制、在生成 xlsx 前）**：
   - 行数：`items.length`/`roster.length` ≤ 10,000（与 §2.2 的 roster 预检一致；含在岗缺省行、不含表头）。
   - 动态 forms 列数：去重并按 `(slotKey, fieldKey)` 计数后 ≤ `PRESENCE_EXPORT_MAX_DYNAMIC_COLUMNS`（100）。
   - 数据区单元格总数：`items.length × (所选基础列数 + 动态 forms 列数)` ≤ `PRESENCE_EXPORT_MAX_CELLS`
     （500,000；空 forms 单元格也占格，不含表头）。
   - `buildPresenceBoardExportTable` 完成动态列合并后、调用 `renderPresenceBoardWorkbook` 前必须检查后两项；
     超限分别抛 413 的 `PRESENCE_EXPORT_COLUMN_LIMIT_EXCEEDED`（details `{limit:100}`）/
     `PRESENCE_EXPORT_CELL_LIMIT_EXCEEDED`（details `{limit:500000}`）。**不得**截断、静默丢弃多余列或
     只写一部分行来迎合上限；失败时不写成功审计、不返回部分文件。
8. **聚合字节预算（64 MiB，所有导出都生效）**：
   - 常量 `PRESENCE_EXPORT_MAX_PAYLOAD_BYTES = 64 * 1024 * 1024`（67,108,864 bytes）。统一按
     `Buffer.byteLength(..., 'utf8')` 计**UTF-8 字节**（不是 JS 字符串 `.length`）。
   - **基础侧实际计费**：本模块导出纯函数 `measureBasePayloadBytes(items)`，逐项累加每个
     `PresenceBoardEntryDto` 的**所有字符串字段**（`userName`/`employeeNo`/`departmentName`/`status`/
     `statusLabel`/`startAt`/`endAt`/`remark` 及 ID 字段；空/undefined 计 0）。因为 `loadBoardData`
     已经物化整行，**即使请求未选 `remark` 列，完整 `remark` 也计入**——否则“取消勾选备注”会成为
     绕过字节预算的后门。该值是 `baseUsedBytes`，从剩余预算中扣除。
   - **forms 侧实际计费**：forms 对每个已授权记录在收入结果前计算
     `Buffer.byteLength(JSON.stringify(values ?? []), 'utf8')`（含快照 label/displaySnapshot 等）；不是
     输入时估算的 256KiB，而是本次真正读到的 JSON 快照字节。分块读取/在途停读见 §2.3；presence 只
     接受 `baseUsedBytes + usedBytes ≤ 64MiB` 且 `budgetExceeded=false` 的结果。
   - **前置与剩余预算**：`loadBoardData` 在 `listActiveRecords` 前以新增
     `repository.sumActiveRecordTextBytes(...)` 对活跃记录文本（至少完整 `remark` 与快照文本）做聚合预检，
     加 roster 文本字节后若已超限就在读活跃记录前 413；取到 `items` 后以 `measureBasePayloadBytes` 再校
     一次，剩余 `PRESENCE_EXPORT_MAX_PAYLOAD_BYTES - baseUsedBytes` 传给 forms 端口。任何一处
     `budgetExceeded` 或合计超限都立即 413 `PRESENCE_EXPORT_PAYLOAD_LIMIT_EXCEEDED`（details
     `{limit, usedBytes, stage:'base'|'forms'}`），**不**渲染表格/工作簿、**不**写成功审计、**不**发
     部分文件。
   - **为什么是 64 MiB**：写入侧 `FORM_FIELD_LIMITS.maxRecordValuesJsonBytes = 256 * 1024 =
     262,144`（`modules/forms/contract/src/fields.ts:15-29`），10,000 行仅 forms values 理论最坏
     `10,000 × 262,144 = 2,621,440,000` bytes（约 2.44 GiB）；64 MiB≈该最坏值的 1/39，也恰好约等于
     256 条满载 256KiB 记录。它给 10k 行、多列的正常中文导出留出空间，同时相对 §2.9 的 256MiB RSS
     回退触发线留出约 4 倍余量给 JS 对象/XML/zip 开销。32 MiB 会让多列中文基准过早触顶；64 MiB 是
     本任务包的工程预算决策，仍须用 §4.4 的近上限基准验证 RSS/耗时。静态表头/每列一次的表头
     label 属有界的固定开销，不逐行计费；记录元数据（无 values）受 10k ID 上限约束。
   - 既有行数/动态列/单元格上限不会因为字节预算而放宽；四者同时生效。**不得**在超限后截断、跳过、
     抽样或只返回预算内前缀。

### 2.5 审计（成功一条，先审计再返回）

审计用既有 `PLATFORM_AUDIT_SERVICE`（`PlatformAuditPort.record`），不得绕过；在 Buffer 生成完毕、
controller 设置成功响应头**之前** `await`。动作/字段固定：

```ts
{
  actorUserId: currentUser.id,
  actorAccount: currentUser.account,
  action: 'presence.board.export',
  resourceType: 'presence.board',
  traceId: auditContext.traceId,
  ip: auditContext.ip,
  userAgent: auditContext.userAgent,
  result: 'success',
  metadata: {
    enterpriseId: currentUser.enterpriseId,
    scope: {
      kind: scope.kind,
      departmentIds: scope.departmentIds,
      degradedFromCustom: scope.degradedFromCustom,
    },
    columns: {
      base: [...options.columns], // 已按固定顺序规范化
      forms: formColumns.map(({ slotKey, fieldKey, label }) => ({ slotKey, fieldKey, label })),
    },
    rowCount: items.length,
  },
}
```

- `actorUserId` / `actorAccount` 是审计表标准 actor 字段，不是 metadata 里重造；`traceId/ip/userAgent`
  来自 `buildAuthAuditContext(request)`（`request-with-auth.ts:26-32`）。
- `scope` 是**授权范围**，不是全部行 id；company 的 `departmentIds` 是 `[]`（现有 `resolveScope` 形状）。
  不要把姓名/工号/手机号等 PII 放进 metadata；`columns` 只放列 key/label（配置信息，非值）；
  `rowCount` 不含表头。`formColumns[].label` 是**实际输出表头**（含 `状态label · ` 前缀），不是原始
  `fieldLabelSnapshot`；其 `slotKey`、`fieldKey` 用于消除跨状态同名歧义。
- 不记失败审计也可（本切片不新增失败审计面）；但**不得**在失败请求上写成功审计。审计失败使请求 500，
  controller 此时尚未设成功头/发文件，所以不会出现未审计的成功文件。
- 审计写入次数恰为一条/成功导出（包括 0 行导出）。不要在一次导出中逐行或按 forms 记录写审计。

### 2.6 Controller、响应头与错误语义

在 `PresenceBoardController` 新增 `@Get('export')`（路径为 `/api/presence/board/export`）：

```ts
interface ExportResponseHeaders {
  setHeader(name: string, value: string): void;
}

@Get('export')
@RequirePermissions(presencePermissions.boardView)
async exportBoard(
  @Req() request: RequestWithAuth,
  @Query(dtoValidationPipe(PresenceBoardExportQueryDto)) query: PresenceBoardExportQueryDto,
  @Res({ passthrough: true }) response: ExportResponseHeaders,
): Promise<StreamableFile>
```

- **`ResponseLike` 全仓不存在，禁止引用**。在 controller 内声明上面的最小结构
  `ExportResponseHeaders`（只需 `setHeader`），不要把任何不存在的类型写进 import；本包已依赖
  `@nestjs/platform-express`，若实现者更愿用 express 的 `Response` 类型须保证它是该包现有可解析类型。
  不新增顶层依赖。
- 使用 `@Res({ passthrough: true })` + 返回 `StreamableFile`（或等价方式），**只在
  `exportBoard(...)` 成功返回后**设置成功头，避免异常 filter 写到 HTML/JSON 混在二进制响应上。
  不要直接 `response.end(buffer)` 而绕过 Nest 异常处理。`@Query` 必须是 DTO 整体校验。
- 成功头必须包含（值固定）：
  - `Content-Type: application/vnd.openxmlformats-officedocument.spreadsheetml.sheet`
  - `Content-Disposition: attachment; filename="presence-board-YYYY-MM-DD.xlsx"; filename*=UTF-8''<URL 编码的在位看板-YYYY-MM-DD.xlsx>`
  - `Content-Length: <Buffer.byteLength>`
  - `Cache-Control: no-store`
  - `X-Content-Type-Options: nosniff`
  - `X-Trace-Id` 由现有 trace 中间件设置（不要覆盖/省略）。
  文件名只由服务端固定词 + UTC 日期生成，绝不拼接用户输入的列/姓名/文件名；不得让 CR/LF 进入头值。
  `filename` 是 ASCII 回退，`filename*` 供支持 RFC 5987 的浏览器使用；两者都要有测试。
- 成功 status `200`。响应体是 `.toBuffer()` 的真实 xlsx Buffer；不是 JSON `{data: base64}`。
- 错误口径：

| 场景 | HTTP / code | 行为 |
| --- | --- | --- |
| 无 token / token 无效 | 401，既有 auth guard envelope | 不返回 xlsx |
| 有登录无 `presence:board:view` | 403，既有 permission guard envelope | 不返回 xlsx |
| `columns` 缺失/空/重复/未知、`includeFormFields` 非 `true/false`、多余 query 字段 | 400，全局过滤为 `HTTP_400` envelope | DTO 校验格式；`parsePresenceExportColumns` 拒空 token/重复并举 400；message 可读；不得进入 service |
| 超过 10,000 个数据行 | 413，`PRESENCE_EXPORT_ROW_LIMIT_EXCEEDED` | roster 构建后、`listActiveRecords` / forms / 工作簿 / 成功审计前拒；details 含 `limit:10000` |
| 动态 forms 列超过 100 | 413，`PRESENCE_EXPORT_COLUMN_LIMIT_EXCEEDED` | 已读授权 forms 并形成列后、渲染工作簿前拒；details 含 `limit:100`；不返回部分文件 |
| 数据区单元格数超过 500,000 | 413，`PRESENCE_EXPORT_CELL_LIMIT_EXCEEDED` | 同上，渲染前拒；details 含 `limit:500000`；不是截断/丢列 |
| 聚合文本载荷超过 64 MiB | 413，`PRESENCE_EXPORT_PAYLOAD_LIMIT_EXCEEDED` | 基础侧：roster 后、`listActiveRecords` 前用聚合查询预检，取到行后按实际再校；forms 侧：剩余预算下分块读取，在收入每条前累计、超限即停且不预取下一块。details `{limit, usedBytes, stage:'base'\|'forms'}`；不渲染/不写成功审计/不返回部分文件 |
| 有候选 formRecordId 但 `PRESENCE_FORMS_LINK` 未装配 | 500，`PRESENCE_EXPORT_FORMS_UNAVAILABLE` | fail-loud 部署错误，不伪装成空列 |
| 无 `forms:record:view` | **不是错误**：200，仅基础列（没有动态 forms 列） | 适配器把该 404 映射为空集；不 403 |
| 记录不存在/越权/未知 slot/与 board 行不匹配 | 200，该行 forms 单元格为空（且不贡献列名） | 不泄露存在性/不泄露 label |
| forms 读取非 404 异常（DB/网络/编程错误） | 500，统一错误 envelope | 不写成功审计、不发文件、不降级成空 |
| workbook/审计异常 | 500，统一错误 envelope | 不发送部件文件/成功头 |

错误信封一律遵循 AGENTS §4：`{success:false, code, message, traceId, details?}`。错误 message 不得包含
forms 值或员工 PII。错误响应不得写成功 xlsx 头；成功响应也不得返回 JSON envelope（两者不要混用）。

### 2.7 `@work/http-client` 新增下载能力

`packages/http-client/src/types.ts` / `create-http-client.ts` 增加通用 GET 下载方法（不放业务判断）：

```ts
export interface HttpDownloadResult {
  blob: Blob;
  filename?: string;
  contentType?: string; // 归一化为小写、无 charset 参数
}
export interface HttpClient {
  // 既有 get/post/patch/put/delete/stream 不动
  download(url: string, options?: HttpRequestOptions): Promise<HttpDownloadResult>;
}
```

要求：

- 复用与 JSON 请求相同的服务端基址、query 拼装、`getAccessToken`、`Authorization: Bearer`、
  `getTenantId` 的 `X-Tenant-Id`、`X-Trace-Id`，**token 不进 URL/query**；下载默认 GET，不发送
  `Content-Type: application/json`，`Accept` 允许调用方 headers 覆盖。401 调 `onUnauthorized` 后抛出，
  与其他请求一致。
- 非 2xx 时先 `await readJson(response)`，用 `ApiError.fromResponse(payload, {status, traceId})` 抛出：
  保留服务端 envelope 的 `code/message/traceId/details`；非 JSON 的 502/代理错误回退为
  `COMMON_HTTP_ERROR`，不可把错误页当文件返回。只有 2xx 才读 `response.blob()`。
- 从 `Content-Disposition` 解析文件名：优先 `filename*=UTF-8''...` 并 `decodeURIComponent`，其次引号
  `filename="..."`；解析失败不抛。返回前去掉路径分隔符/控制字符，只留 basename（防下载名路径穿越）。
  `contentType` 取 `Content-Type` 的 media type 部分、转小写。
- 不改变既有 `request()` / `stream()` 的行为与测试；新测见 §4.2.1。`HttpClient` 接口新增必需方法后，
  任何显式实现该接口的 test fake 必须补 `download`（主要影响 presence web 的 `makeHttp` 与看板页
  runtime mock）。

### 2.8 presence web 导出入口

**API client**（`modules/presence/web/src/api/presence-api-client.ts`）新增：

```ts
export interface PresenceBoardExportRequest {
  columns: PresenceExportColumn[];
  includeFormFields: boolean;
}
export interface PresenceApiClient {
  // ...
  exportBoard(input: PresenceBoardExportRequest): Promise<HttpDownloadResult>;
}
```

实现：

```ts
const result = await http.download('board/export', {
  query: {
    columns: input.columns.join(','),
    includeFormFields: input.includeFormFields ? 'true' : 'false',
  },
  headers: { Accept: PRESENCE_EXPORT_XLSX_MIME },
});
if (result.contentType !== PRESENCE_EXPORT_XLSX_MIME) {
  throw new Error('导出响应不是有效的 Excel 文件');
}
return result;
```

不要在前端拼 query 兼容两种格式；不要直接 `fetch`；不要用 JSON `get()` 读取二进制。服务端 envelope
错误由 `http.download` 抛出的 `ApiError` 原样交给 UI，不重新包一层丢掉 message/code。

**UI（新增 `components/PresenceBoardExportModal.tsx`，改 `pages/PresenceBoardPage.tsx` 与 `styles.css`）**：

- 看板页头（现有 `:40-52` 的刷新按钮左侧/同组）增加 `<Button icon={<Icon name="doc" />}>导出 Excel</Button>`；
  按钮只在看板页可渲染，所以仍受路由的 `presence:board:view` 约束，不新增 guard/路由/菜单。按钮与刷新
  放进同组容器 `.presence-board__actions`，窄屏沿用现有 `:132-147` 的换行风格。
- 点击后打开 `@work/ui` `Modal`，标题 `导出在位看板`，描述
  `将按当前看板可见范围导出；列可自选，单次最多 10,000 行。`。Modal 内不使用裸 `<input>`/`<button>`。
- 基础列组用 `Checkbox`，显示 `PRESENCE_EXPORT_COLUMN_LABELS` 的中文标签，按固定顺序；**每次打开时
  默认全选 7 列**。本页内不持久化，刷新/重开恢复默认。
- 单独一组（在基础列之后）一个 `Checkbox`，label `包含状态填报字段`，辅助文案
  `仅导出你有权查看的填报内容；无权查看的记录该部分留空。`；默认不勾选。不要显示/猜测动态字段名，
  那是服务端按授权记录生成的。
- 底部 `取消` 与 `开始导出`（primary）。一个基础列都没选时，按钮 disabled 且出现文案
  `至少选择一列基础列`；发送中按钮文案 `导出中…`、全部选择与关闭（取消/Escape/遮罩）都禁用/忽略，
  防止重复提交和半关闭状态。请求仅包含 `columns`（按服务端固定顺序）与 `includeFormFields`，
  不含任何范围参数。
- 页面把 `getPresenceApi().exportBoard(options)` 的 `HttpDownloadResult` 落成浏览器下载：
  `URL.createObjectURL(blob)` → 临时 `<a download={safeFilename}>` → `a.click()` → 清理 anchor；
  下载名优先用 `result.filename`（`http-client` 已清洗），缺失回退 `presence-board.xlsx`。在 click 后
  `setTimeout(..., 0)` 再 `URL.revokeObjectURL(url)`（或在等价时机），避免过早回收导致下载失败。
  成功后关闭 Modal 并显示 `Toast` 文案 `导出文件已生成`。
- 失败时不关闭 Modal，用 `role="alert"` 的内联错误区展示 `error.message`（`ApiError` 的 message 已是
  服务端信封里的可读文案；如 413 的「导出范围超过 10000 行上限…」或 `导出响应不是有效的 Excel 文件`）。
  错误不吞成空成功；`ApiError` 的 `traceId` 可用于排查但界面不强制展示。再次提交要清掉旧错误。
- 不新增路由/菜单/权限点；不改看板表格列与文案、不改 `PresenceSection`、不建 forms 定义镜像调用。

**还原度门禁判定（按 `docs/development-workflow.md` §7）**：

- `docs/design/ui-handoff/design/` 没有在位看板/导出 Modal 专稿（同 M9-3b 的判定）。本切片新增界面继续
  **L2**：锚设计系统 `tokens.css` / `企业工作台设计规范.html` 与 `组织成员.html` 的列表规律 + `@work/ui`
  现行组件（`Modal`/`Checkbox`/`Button`/`Toast`/`Icon`）。不冒充 L1，不新增设计稿。
- A 类（会红的检查）：`pnpm fidelity`（在 `check:repo`/`verify` 内）必须通过：零硬编码 hex、零 emoji
  当图标、间距/字号等只用 token。新 CSS 只可引变量；图标用现有 `Icon name="doc"`。
- A3 文案基准：上面的标题/描述/按钮/提示/错误/Toast 文案在 `*.spec.tsx` 逐字断言。
- B 类人工并排：由于无专稿，按 L2 与设计系统/既有看板并排检查，不阻塞编码但**合并前评审完成**。
  至少覆盖正常桌面宽度 + 窄屏：看板页头按钮、Modal 默认全选、全不选 disabled、勾选 forms、
  `导出中…`、服务端错误（含长中文 413 行/列/单元格文案不撑破）、成功 Toast；截图与结论进
  PR/verification-log。
- A5：真实按钮/接口接线保留，不以演示数据或假下载按钮代替。

### 2.9 依赖、锁文件与供应链（按 2026-12-19 复审与确认修订）

- **首选库族与版本门槛（2026-12-19 已确认）**：4.1.1 的旧审查已过期，**不得安装或锁定 4.1.1**；
  `write-excel-file` 已批准为首选库族；当前版本线是 4.1.x，**≥4.1.18，截至 2026-12-19 的 latest 为
  4.1.20**（4.1.20 仍是候选版本，不是已批准锁版）。完整事实与来源见
  `docs/research/xlsx-dependency-evaluation.md` 的「补充复审（addendum，2026-12-19）」（`:118-171`，含
  文末 2026-12-19 决定）。
  `write-excel-file@4.1.20` 的直接运行时依赖是 `fflate ^0.8.4` **和** `archiver-node ^9.0.1`；
  `archiver-node@9.0.1`（MIT，`engines.node >=20`）还带 `async`、`is-stream`、`tar-stream`、
  `zip-stream`、`buffer-crc32`、`readdir-glob`、`normalize-path`、`readable-stream` 等直接依赖。
  **“仅依赖 `fflate`”只对 4.1.1 成立，不能再写。**
- **实施第一步（在任何 `pnpm add` 前）重做当前版本的依赖复审**：读取候选精确版本的 npm registry
  元数据与 CHANGELOG，核对 license、`engines`、`dependencies`、`optionalDependencies`、install/postinstall
  脚本/原生依赖、仓库与来源；在隔离临时目录解析完整 pnpm 闭包，跑 `pnpm audit --prod`、许可证扫描、
  SBOM/离线镜像核验并记录。将选定的**精确版本**回填到本任务包相关段落、PR 与 verification-log。
  若最新版本与 2026-12-19 记录不同，重新按当次事实审查，不得沿用旧结论或自动跟随 latest。
- 当前 `pnpm-lock.yaml` 没有 `write-excel-file` / `exceljs` / `xlsx` / `fflate` 直接引用（落稿已核）。
  只有复审通过才在 `modules/presence/api` 加**精确**运行时依赖（不加 `^`/`~`，不用 CDN tarball）；
  不得顺手引入 `exceljs`、`xlsx@0.18.5`、`xlsx-populate` 或任何其他候选。示例（尖括号必须用回填的
  精确版本替换；4.1.20 只是 2026-12-19 的 latest，不是已批准锁版）：

  ```bash
  pnpm --filter @work/presence-api add --save-exact write-excel-file@<复审通过并回填的精确版本>
  ```

- 为在真实生成物上解包断言，`modules/presence/api` 与 `apps/gateway-api` 的 devDependencies 显式加
  `fflate` 的精确版本（当前 0.8.4，与已确认库族的当前版本线 `^0.8.4` 兼容；以最终锁文件解析并用
  `pnpm why` 复核）。
  只用于 e2e/单测解包，不进入生产依赖；不要让前端或生产代码 import 它。若改用等价的无新增依赖 ZIP
  reader，须在 PR 说明并同样审。推荐显式 `fflate`：

  ```bash
  pnpm --filter @work/presence-api add -D --save-exact fflate@0.8.4
  pnpm --filter @work/gateway-api add -D --save-exact fflate@0.8.4
  pnpm install
  pnpm install --frozen-lockfile
  pnpm why write-excel-file fflate archiver-node readdir-glob
  pnpm audit --prod
  pnpm licenses list --prod
  ```

- **核验记录必写（按最终锁版本）**：`write-excel-file`、`fflate`、`archiver-node` 与完整传递闭包的锁定
  版本/integrity、各包 license、有无 install/postinstall 脚本/原生依赖、`pnpm why` 结果、
  `pnpm audit --prod` 结果（有告警逐条说明，未处置前不合并）、许可证扫描与 `pnpm install
  --frozen-lockfile` 是否通过；有内网缓存时再跑一次 `pnpm install --frozen-lockfile --offline`。
  重点核对 `archiver-node@9.0.1` 的 `readdir-glob` 依赖安全修复与 Node `>=20` 约束；本项目 Node 22
  兼容，但必须实测，不能沿用旧报告对 4.1.1 的“无漏洞”结论。
- 锁文件 diff 只允许：`modules/presence/api` 的 `write-excel-file` 与测试 `fflate`、`apps/gateway-api`
  的测试 `fflate`，以及 `write-excel-file`、`fflate`、`archiver-node` 和其完整传递闭包的新锁条目
  （含 integrity）。不因添加依赖更新无关包版本、不改 `pnpm.overrides`；完整新增包清单在 PR 列出。
- 构建与基准：Node 22（CI / `node:22-bookworm-slim` 生产镜像）下跑通构建和**多列、长文本**基准；
  每个场景都必须满足新的 `baseUsedBytes + forms usedBytes ≤ 64 MiB` 并以实测值记录（fieldKey/label 用
  短名，字段值为 100 汉字 textarea；按实际 JSON 字节计数，若超预算就减少字段，不得放宽预算）：
  1. `1,000` 行 × 7 基础列 + **100 个**动态字段；
  2. `5,000` 行 × 7 基础列 + **20 个**动态字段；
  3. `10,000` 行 × 7 基础列 + **8 个**动态字段 + 100 汉字备注；
  4. **10,000 行含长文本的近预算场景**：在上述 10k 场景中把文本调整到实际计费约 60–63 MiB（不超
     64 MiB），专门观察 RSS 与耗时；不得为凑“通过”把计数降到明显远离预算。
  数据中含中文、`constructor`、`toString`、非法 XML 控制字符与长备注。每例记录实测 payload bytes、
  三次中位耗时、进程 RSS 增量、输出字节数。建议触发线（只作回退评审触发线，不是产品 SLA）：10k
  场景单次 >10s 或 RSS 增量 >256 MiB，或 OOM / 文件打不开 → 按 §0 回退评审。不得把未验证的本地
  Node 24 结果当 Node 22 证据。
- 只保留最小适配边界：库的 import 只允许在 `presence-board-export.workbook.ts`，不要扩散到 service/
  controller/web；这使回退 `exceljs` 是局部改动。

### 2.10 security-reviewer 强制核查表（合并前）

1. **新端点的授权**：确为 `requirePermissions(boardView)`；无 token 401、无 board:view 403；不新增权限点；
   不把 `forms:record:view` 做成路由级 guard（否则无权者拿不到基础导出，违背“越权留空”语义）。
2. **行范围不可伪造**：行集只由 `currentUser` + `presence` scope 的 `loadBoardData` 决定；
   请求无 userId/departmentId/enterpriseId/status 参数，DTO 拒绝额外 query；与 `GET /board` 同源同范围。
3. **forms 门不能降级**：只有 `forms:record:view` + 每条记录 slot 的 `dataType` scope + 实时部门
   `matchesScope` 同时通过才进值；无定义权限依赖；不能用 board scope 代替 forms 自己的 resolveScope；
   adapter 用真实 currentUser，不用 admin actor；不从客户端接受 formRecordId；逐记录、批量不绕过。
4. **完整性**：配对 row.formRecordId / record.recordId、record.subjectId、record.slotKey 与 row.userId /
   row.status；绝不把 A 的记录写到 B 行；未知/不匹配/重复记录丢弃并留空；不泄露存在性/列名/字段名。
5. **缺权限与错误**：缺 `forms:record:view` 时只返回基础列（200），不 500/403；非 404 的 forms 故障
   fail-closed，不产生只带部分 columns 的文件；`record:null` 在岗行不尝试读 forms。
6. **审计**：每条成功导出恰一条，actor/enterprise/scope/column set/rowCount 齐全；无 PII 值/forms 值/
   完整文件；在发文件前 await，失败不发成功文件。
7. **越权外发**：生成的 xlsx 里（含 sharedStrings、sheet XML、styles、docProps）没有未授权的 forms 值
   或 label；仅有动态列授权的快照值；未授权行是空单元格或没有相应列；没有隐藏工作表/数据验证引用。
8. **公式注入/外围**：所有文本 `type: String`、危险前导加 `'`，数字仅有限 number，绝不 `type:'Formula'`；
   无 macros/外部链接；`Content-Type/Content-Disposition/Cache-Control/nosniff` 正确，文件名/头无 CRLF，
   文件名只由服务端生成；错误响应是 JSON envelope 且不带 xlsx 头；真实 xlsx 回归覆盖
   `constructor`/`toString` 文本与非法 XML 控制字符。
9. **资源与聚合字节预算**：10,000 行在 roster 后、活跃记录/forms 读取前被预检拒绝；动态列 ≤100、
   数据单元格 ≤500,000 在渲染前硬拒；**64 MiB 聚合预算**真正限制峰值——基础侧在 `listActiveRecords`
   前用 `sumActiveRecordTextBytes` 聚合预检（不是读完 remark 再拒）、取行后用 `measureBasePayloadBytes`
   实际计费；`remark` 即使未选列也计入；剩余预算传入 forms 端口，forms **先只读元数据并授权**，再按
   ≤16 条 chunk 顺序读 values，在收入每条前累计检查、超限即停且不预取下一块；不得全量先读 values 再
   算总大小。超限（基础/forms）均 413 `PRESENCE_EXPORT_PAYLOAD_LIMIT_EXCEEDED`、无 xlsx、无成功审计、
   无部分文件。forms 批量读不是逐条 N+1、未把任意查询参数当 ID 列表；多列/长文本/近预算基准与
   回退结论有证据。
10. **模块边界/DDL**：presence 源码无 forms import、无 `forms.*` SQL、无跨 schema join；gateway 适配器
    只有薄映射；无新 HTTP forms 路由；无新迁移/表/权限/seed；`getRecordById` 的 404 语义仍保留。
11. **依赖**：偏差已于 2026-12-19 评审通过 / 确认；旧 4.1.1 证据未被当作现行结论；当前 4.1.x 的**精确版本**、
    完整传递闭包（含 `archiver-node` 与 `readdir-glob`）、完整性/许可/供应链/Node22 核验记录齐全，
    无 install script/漏洞未处置；没有直接/间接引入未经审查的 `xlsx`/`exceljs` 版本。
12. **回归**：现有看板、登记、取消、通知、`PresenceSection` 测试不改断言仍绿；`http-client` 既有 JSON/
    SSE 行为不变；`getBoard` 不因重构改变结果。

## 3. 模块结构增量

> 行号是落稿现状；标注 `(新增)` 的路径为本切片要创建的文件。除此之外不得增删代码文件。

### `modules/presence/contract`

```text
src/presence-board-export.dto.ts   (新增) # 基础列常量/labels/上限/MIME/Options
src/index.ts                       (修改) # export * 新文件
```

### `modules/presence/api`

```text
package.json                                      (修改) # dependencies: 复审通过的 write-excel-file 精确版本；devDependencies: fflate 0.8.4（精确）
src/status/presence-status.service.ts             (修改) # loadBoardData + roster/字节预检；exportBoard；审计；上限
src/status/presence-board.controller.ts           (修改) # GET export + Query DTO + 二进制响应头
src/status/presence-board-export.dto.ts           (新增) # Query DTO（columns 保持 string）+ 纯解析函数
src/status/presence-board-export.workbook.ts      (新增) # 表格模型/动态列/文本转义/measureBasePayloadBytes/write-excel-file 适配
src/status/presence-board-export.workbook.spec.ts (新增) # 纯表格、公式注入、10k 行、基础字节记账
src/status/presence-status.service.spec.ts        (修改) # export/字节预算单测；formsLink 新结果；repo mock +sumActiveRecordTextBytes
src/forms-link/presence-forms-link.port.ts        (修改) # +本地窄类型 + getStatusFormRecords 读选项/预算结果
src/db/presence.repository.ts                     (修改) # +sumActiveRecordTextBytes(query)
src/db/in-memory-presence.repository.ts           (修改) # 同过滤条件聚合文本字节
src/db/postgres-presence.repository.ts            (修改) # octet_length 聚合查询（不传文本到 JS）
src/db/in-memory-presence.repository.spec.ts      (修改) # 聚合过滤/UTF-8 字节断言
src/db/postgres-presence.repository.integration.spec.ts (修改) # PG-gated 聚合查询真跑断言
```

不修改：`presence.module.ts`、migrations、manifest/permissions、`index.ts`（端口已导出）、
任何 DDL。

### `modules/forms/contract`

```text
src/ports.ts   (修改) # FormsPort + getViewableRecordsByIds（maxPayloadBytes 选项/预算结果）声明
```

不修改：slots（已 active）、permissions/manifest/seed、DTO 定义、事件。

### `modules/forms/api`

```text
src/forms/forms.service.ts                        (修改) # +getViewableRecordsByIds（先元数据授权→≤16 chunk→逐条预算累计）
src/forms/forms.service.spec.ts                   (修改) # 先元数据后授权/≤16 chunk/预算停读/无权限/空集
src/db/forms.repository.ts                        (修改) # +findRecordsByIds（仅元数据）+findRecordsWithValuesByIds（按 chunk）
src/db/in-memory-forms.repository.ts              (修改) # 元数据/带 values 两种批量实现
src/db/in-memory-forms.repository.spec.ts         (修改) # 两方法/无 values 泄漏/企业隔离/values 排序
src/db/postgres-forms.repository.ts               (修改) # 元数据查询 + 按 chunk 的 ANY values 查询/内存分组
src/db/postgres-forms.repository.integration.spec.ts (修改) # PG-gated 两方法与 chunk 批量真库断言
```

不修改：`forms-record.controller.ts`（不新增 HTTP）、`forms.controller.ts`、`forms.module.ts`、`index.ts`
（FormsService 已导出）、migrations/schema。

### `apps/gateway-api`

```text
src/forms-link/presence-forms-link.adapter.ts      (修改) # +getStatusFormRecords（预算选项/usedBytes/budgetExceeded 透传）；只吞 404
src/forms-link/presence-forms-link.adapter.spec.ts (新增) # 映射/actor/预算结果透传/404/故障传播单测
src/presence-board-export.e2e-spec.ts              (新增) # in-memory 全链 e2e（安全/二进制断言）
src/presence.e2e-spec.ts                           (修改) # PG-gated 基础列导出真库断言（追加，不改旧断言）
package.json                                       (修改) # devDependencies: fflate 0.8.4（精确）
```

不修改：`apps/gateway-api/src/gateway.module.ts`、`apps/gateway-api/src/forms-link/presence-forms-link.module.ts`
（已装配）；不新增 controller/端口/额外 app 装配。

### `modules/presence/web`

```text
src/api/presence-api-client.ts                    (修改) # +exportBoard；Accept/query/Content-Type 检查
src/api/presence-api-client.spec.ts               (修改) # makeHttp 补 download；请求/拒绝路径断言
src/components/PresenceBoardExportModal.tsx       (新增) # Modal 列选择/状态/错误
src/components/PresenceBoardExportModal.spec.tsx  (新增) # 默认值/disabled/成功/失败/导出中
src/pages/PresenceBoardPage.tsx                   (修改) # 导出按钮/Modal 装配/blob 保存/Toast
src/pages/PresenceBoardPage.spec.tsx              (修改) # runtime mock 补 download；打开→导出→下载
src/styles.css                                    (修改) # actions/modal 布局，只引 token
```

不修改：`runtime.ts`（同一 http 实例已足以提供 download）、`module.ts`、manifest/routes、其他页。

### `packages/http-client`

```text
src/types.ts                    (修改) # HttpDownloadResult；HttpClient.download
src/create-http-client.ts       (修改) # download：GET/鉴权/query/错误 envelope/Blob/文件名解析
src/create-http-client.spec.ts  (修改) # 下载成功、header、错误/401、文件名清洗等
```

### 根目录

```text
package.json     (修改) # test:e2e 显式追加 apps/gateway-api/src/presence-board-export.e2e-spec.ts（11→12 文件）
pnpm-lock.yaml   (修改) # 只加复审通过的 write-excel-file、fflate、archiver-node 及其传递闭包
```

**无 DDL / 无迁移**：不新增、不修改 `modules/presence/api/src/db/migrations/**` 或
`modules/forms/api/src/db/migrations/**`，不新增 schema/表/列/索引，不动 `db:setup`/`db:generate`；
仓储只新增只读查询：`forms` 的元数据/批量值方法，以及 `presence` 的聚合文本字节查询；均无 DDL。没有删除文件。

## 4. 验证

### 4.1 命令（全部通过，均从仓库根运行）

```bash
# 依赖安装（先完成 §2.9 的当前版本依赖复审并回填精确版本；未回填不得 add/install）
# 先更新 package.json 后生成锁文件；CI/Docker 用 frozen
pnpm install
pnpm install --frozen-lockfile

# 定向快速回归（定位用；最终仍须跑 verify）
pnpm vitest run --config vitest.config.mts \
  packages/http-client/src/create-http-client.spec.ts \
  modules/forms/api/src/forms/forms.service.spec.ts \
  modules/presence/api/src/status/presence-status.service.spec.ts \
  modules/presence/api/src/status/presence-board-export.workbook.spec.ts \
  apps/gateway-api/src/forms-link/presence-forms-link.adapter.spec.ts
pnpm vitest run --config vitest.web.config.mts \
  modules/presence/web/src/api/presence-api-client.spec.ts \
  modules/presence/web/src/pages/PresenceBoardPage.spec.tsx \
  modules/presence/web/src/components/PresenceBoardExportModal.spec.tsx
pnpm vitest run --config vitest.e2e.config.mts apps/gateway-api/src/presence-board-export.e2e-spec.ts

# 交付快路径
pnpm verify

# 依赖/供应链核验
pnpm why write-excel-file fflate archiver-node readdir-glob
pnpm audit --prod
pnpm licenses list --prod
```

全量验证与部署构建（PowerShell；按 runbook 起本地 Postgres）：

```powershell
docker compose -f infra/docker-compose.yml up -d postgres
$env:DATABASE_URL = 'postgresql://work:work@localhost:5432/work_platform'
$env:PLATFORM_BOOTSTRAP_ADMIN_PASSWORD = 'admin123'
$env:RUN_POSTGRES_INTEGRATION = 'true'
$env:RUN_POSTGRES_E2E = 'true'
pnpm verify:full
pnpm docker:build
```

PG env gate 的假绿陷阱：`pnpm test:db` 必须有 `RUN_POSTGRES_INTEGRATION=true`，`pnpm test:e2e:postgres`
必须有 `RUN_POSTGRES_E2E=true`；否则测试静默 skip。实现者必须在输出里确认 forms integration 新用例与
`presence.e2e-spec.ts` 的导出用例**实际通过**（不是 skipped），并在 PR/verification-log 记录。
若遇 Vitest worker `ERR_IPC_CHANNEL_CLOSED`，按 `docs/agent-workflow.md` §1.4 分段复跑并如实记录，
不得反复重跑到绿。

### 4.2 可核断言（不得用 mock 假绿）

#### 4.2.1 `packages/http-client`

- 成功下载：带 `Authorization`、`X-Tenant-Id`、`X-Trace-Id`，query 编码正确，`Accept` 采用调用方头，
  token 不出现在 URL；返回 Blob 的字节与响应一致、`contentType` 归一化；`filename*=UTF-8''...` 优先并
  正确解码（中文名）、无该头时回退 quoted `filename`、无/坏头返回 undefined；`../` 或控制字符被清洗为
  安全 basename。
- 非 2xx JSON envelope：抛 `ApiError`，`code/message/traceId/details/status` 保留；401 调
  `onUnauthorized` 后仍抛；非 JSON 错误体回退 `COMMON_HTTP_ERROR`、绝不读成 Blob。
- 现有 JSON request/SSE 测试不改且全绿（新方法不破坏旧行为）。

#### 4.2.2 `presence-api-client` / web（`*.spec.tsx`）

- `exportBoard({columns, includeFormFields})` 调 `http.download('board/export', ...)`：`columns` 为
  逗号拼接、`includeFormFields` 显式 `'true'|'false'`、`Accept` 为 xlsx MIME；返回结果原样。
- `download` 返回错误 MIME（如 JSON/text）时抛 `导出响应不是有效的 Excel 文件`；`ApiError` 的 message
  原样传播。
- Modal：默认 7 个基础列全选、forms 未选；取消某列不改变其余；把全部取消 → `开始导出` disabled 且显示
  `至少选择一列基础列`；勾选 forms → payload `includeFormFields:true`；提交中显示 `导出中…`、不可重复
  提交/关闭；`onExport` reject → 内联 `role=alert` 显示确切 message 且保留选择；成功后页面关闭 Modal
  并出 `Toast` `导出文件已生成`。
- 看板页：页头有 `导出 Excel`，点击开 Modal；mock 的 `download` 返回 Blob+filename 时调用
  `URL.createObjectURL`、创建并点击 `<a download="…">`，下载名优先服务端 filename、缺失回退
  `presence-board.xlsx`，随后 revoke；不因缺少 filename 抛错；401/413 的 `ApiError` 走上面错误展示。
- 既有看板渲染/空态/错误/刷新测试保持通过；原有 runtime mock 补 `download`，不修改断言语义。

#### 4.2.3 workbook 单元（`presence-board-export.workbook.spec.ts`）

- 基础列只输出所选列，顺序恒为 `姓名→工号→部门→状态→开始时间→结束时间→备注`（传反序验证）；缺值
  为空白；在岗缺省行不写 `—`，时间/备注为空；`statusLabel` 直接使用服务端值。
- 公式注入矩阵（至少为基础 `remark`、`userName`、表单字段值和表单字段 label 各一条）：`=1+1`、
  `+SUM(1,2)`、`-2+3`、`@cmd`、前导空格/制表符/回车后的 `=...` → 文本前有 `'`；安全文本不变；已带
  `'` 不重复；控制字符被去除；负数值字段是 number 而非文本；所有文本 cell `type === String`，
  无 `type === 'Formula'`。真实生成并解包 xlsx 后单元格文本含 `'=1+1`、没有 `<f>` 公式。
- **4.1.2 / 4.1.4 回归面（2026-12-19 复审新增，必须打真实 xlsx）**：把文本列（姓名/备注/表单值/字段标签）设为
  `constructor`、`toString`（以及至少一个其它合法的 Object.prototype 同名文本）时，解包真实 xlsx 的
  sharedStrings/sheet XML 必须能读回**原样的完整字符串**，不能出现空值、函数、`[object Object]` 或
  `sharedStrings.xml` 结构/计数损坏；非法 XML 控制字符（`\u0000`、`\u0001`、`\u000B`、`\u000C`、
  `\u001F`，分别放在备注与表单文本）被移除后，相邻的 `<>&"`、CJK/emoji 等合法文本仍原样保留，
  ZIP 可解、必需的 OOXML 条目
  （`[Content_Types].xml`、`_rels/.rels`、`xl/workbook.xml`、`xl/worksheets/sheet1.xml`、
  `xl/sharedStrings.xml`）存在且 XML 可解析。PR 另附用 Excel/LibreOffice（或等价真实表格软件）打开
  该样例的成功结果；只断言“返回值非空”不算。
- **列/单元格上限边界（纯表格/守卫函数单测）**：动态列 100 可通过、101 抛
  `PRESENCE_EXPORT_COLUMN_LIMIT_EXCEEDED`（413，details.limit=100）；单元格为
  `rows × (所选基础列数 + 动态列数)`，`10,000 × 50 = 500,000` 可通过、`10,000 × 51 = 510,000` 抛
  `PRESENCE_EXPORT_CELL_LIMIT_EXCEEDED`（413，details.limit=500000）；空 forms 单元格也计格。
  边界测试可调导出的纯守卫函数；超限路径不得调用真实 workbook writer，不能靠截断列/行“变绿”。
- forms 动态列：按 `slotKey + fieldKey` 去重、表头含 `statusLabel · label`、追加在基础列后；只对
  授权记录建列；仅一个授权记录时有值，其他行同列留空；未授权记录不贡献列/不贡献值；无授权记录时
  无 forms 列；缺失字段 cell 为空；label 为空回退 fieldKey。`single_select`/`multi_select`/
  `employee`/`file`/`image` 的展示按 §2.4，附件仅个数且无 fileId。
- 真实调用 `writeXlsxFile(...).toBuffer()` 生成 10,000 行 × 7 基础列成功（结果以 `PK` 开头、非空），
  另生成 1,000 行 × 27 列（7 基础 + 20 动态字段）验证多列真实工作簿；空 items 生成只有表头的合法
  xlsx；记录生成字节数/耗时供 PR 基准使用（不对机器相关耗时做脆断言）。
- **基础载荷记账 helper**：`measureBasePayloadBytes(items)` 对多字节中文与巨大 `remark` 精确按 UTF-8
  累加，覆盖每个 item 的**全部字符串字段**（尤其未勾选 `remark` 仍计入）、空值计 0、不把数字/对象计作
  文本；选中列不同不改变基础计数（整行已被 `loadBoardData` 物化）。`PRESENCE_EXPORT_MAX_PAYLOAD_BYTES`
  常量等于 `64 * 1024 * 1024`（测试直接断言，防悄悄改预算）。

#### 4.2.4 presence service 单测（`presence-status.service.spec.ts`）

- `exportBoard` 复用 `getBoard` 的同一名册/活跃记录/scope：同一组 mock 下，导出与 `getBoard` 的结果行
  集合/顺序一致；`getBoard` 原响应不变。**不得**在导出里调用另一套 roster/scope（断言 mock 调用参数）。
- **行上限必须在读活跃记录前预检**：mock roster 10,001 → `exportBoard` reject 为 `ApiError`
  （`code=PRESENCE_EXPORT_ROW_LIMIT_EXCEEDED`, `status=413`, details.limit=10000），且
  `repository.listActiveRecords` **未被调用**，formsLink、workbook 生成、audit 也未被调用；roster
  10,000 可通过预检。同一 roster 下不设 limits 的 `getBoard` 仍正常（不新增看板上限、原行为不变）。
- **基础字节预检在活跃记录之前**：mock roster 正常、`repository.sumActiveRecordTextBytes` 返回使
  `roster 文本 + 记录文本 > 64MiB` 的数值 → `exportBoard` reject
  `PRESENCE_EXPORT_PAYLOAD_LIMIT_EXCEEDED`（413，details `{limit:67108864, usedBytes, stage:'base'}`），
  `listActiveRecords` / `getStatusFormRecords` / workbook 渲染 / audit **均未被调用**；`getBoard` 不传
  limits 时**不调用** `sumActiveRecordTextBytes`。再以 `measureBasePayloadBytes(items)` 超限的输入验证
  取行后的实际校验同样在取 forms/render/audit 前 413（`includeFormFields:false` 也必须触发）。
- **动态列/单元格上限**：include=true 且 fake 返回 101 个不同动态列 → reject
  `PRESENCE_EXPORT_COLUMN_LIMIT_EXCEEDED`（413）；按公式构造 >500,000 数据区的列/行组合 → reject
  `PRESENCE_EXPORT_CELL_LIMIT_EXCEEDED`（413）；两者都在 workbook 生成/成功审计前拒绝（纯边界数值在
  workbook 单测覆盖，service 单测确认错误映射与无 audit/无部分文件）。动态列=100 且行数等未触格上限时
  允许进入渲染，不因仅多列就拒绝。
- **聚合字节预算交接与拒绝（forms 侧）**：基础字节已扣后，`getStatusFormRecords` 必须收到
  `{ maxPayloadBytes: 67108864 - baseUsedBytes }`；port 返回 `{ records, usedBytes, budgetExceeded }`。
  - fake 返回 `budgetExceeded:true`（即使 `records` 有部分、`usedBytes < remaining`）→ 413
    `PRESENCE_EXPORT_PAYLOAD_LIMIT_EXCEEDED`，details `{limit, usedBytes: base+used, stage:'forms'}`；
    workbook 渲染与 audit 未调用，export 以 rejection 结束（不返回对象）；controller 在 await 成功后才设
    成功头，故不返回部分文件。
  - fake 返回 `budgetExceeded:false` 但 `baseUsedBytes + usedBytes > limit` → 仍 413（双保险）；
    `base + used === limit` → 允许进入渲染（边界用 `>` 不是 `>=`）。
  - `remainingPayloadBytes <= 0` 且有候选 formRecordId → 不调用 forms 直接 413（stage forms）；
    无候选时仍可正常基础导出。
  - `includeFormFields:false` 时即使不读 forms 也必须执行基础字节预检；成功时调用参数不含 forms。
- `includeFormFields:false` → 不调用 `getStatusFormRecords`；带候选 id 但 formsLink 为 undefined 且
  include=true → `PRESENCE_EXPORT_FORMS_UNAVAILABLE`/500，无 audit。候选为空（全员在岗）时不因缺
  link 失败且不调用 forms。
- include=true：一次 `getStatusFormRecords(currentUser, ids, {maxPayloadBytes: remaining})`；按 recordId 配对，正确行有 forms 值，
  其余行空；返回错 `subjectId` / 错 `slotKey` / 多余 recordId 的项被忽略；fake 返回部分记录（模拟
  无权/不存在）时其他行仍留空而非整次失败。`getStatusFormRecords` 抛非 404 → export reject，无 audit。
- 审计：成功的 `record` 恰一次，包含 actorUserId/actorAccount/action/resourceType/traceId/ip/
  userAgent/result，metadata 有 enterpriseId、规范化 scope（kind/departmentIds/degradedFromCustom）、
  固定顺序 base columns、forms columns（slotKey/fieldKey/label）、rowCount=items.length；**整个 audit
  payload 的 JSON 不含测试中的秘密表单值**。审计抛错时 export reject（不会悄悄跳过审计）。
- 旧的 `getBoard`、登记、`getEmployeeStatus` 等测试不得改写语义；formsLink mock 只补新方法默认
  `mockResolvedValue({ records: [], usedBytes: 0, budgetExceeded: false })`，且 `MockPresenceRepository`
  补 `sumActiveRecordTextBytes: vi.fn().mockResolvedValue(0)`（不补会类型红）。
- **presence repository 聚合查询**：`in-memory-presence.repository.spec.ts` 与 PG-gated
  `postgres-presence.repository.integration.spec.ts` 增断言：`sumActiveRecordTextBytes` 与
  `listActiveRecords` 用同一组过滤（enterprise、有效时段、未取消、userIds），合计包含完整
  `remark`（多字节 UTF-8；不是字符数）及其它会被加载的文本字段，无匹配时 0，不能把其他用户/已取消
  记录算入；PG 用例真跑，不 skip。

#### 4.2.5 forms service / repository

- `getViewableRecordsByIds`：无 `forms:record:view` → 404（不是返回空；由 gateway adapter 转为空集）；
  记录不存在/其他企业/未知 slot/`subjectType` 不匹配 → 不返回；subject 不在该 slot `dataType` 的 scope
  （**profile 与 presence 各自用不同 scope 的混合批次**分别验，防写死 `presence`）→ 不返回；实时部门用的
  是 `employeeLookup` 最新部门，不是记录快照；本人/范围内记录以 `{records, usedBytes, budgetExceeded}`
  返回；`budgetExceeded` 时 `records` 只是预算内前缀，调用方不得输出它。
- **两阶段调用顺序（禁止“先全量读 values”）**：Phase A 调 `findRecordsByIds` **一次**且只取元数据
  （断言未调用 `findRecordWithValues`/`listValuesByRecordId`，返回的 values 未加载）；只有经授权过滤的
  ID 才进 Phase B。Phase B 的 `findRecordsWithValuesByIds` 每次只收到 **≤16 个已授权 ID** 的 chunk，
  块间串行、不得 `Promise.all`；授权记录多于 16 时不得出现“一次传全部 ID”的调用，未授权/越权的 ID
  不得出现在任何 values 调用参数中。`employeeLookup.listEmployeesByIds` 只调一次；`resolveScope` 对每个
  出现的 dataType 各一次；不得逐记录查库/逐记录 lookup 的 N+1。
- **聚合预算（真实字节、逐条 checkpoint）**：
  - 用 in-memory fixture 直接造一条实际序列化 values JSON 接近 256 KiB 的记录（可绕过 HTTP 输入上限；
    以 `Buffer.byteLength(JSON.stringify(record.values))` 实测为 `S`）。`maxPayloadBytes=S` →
    `{records:[record], usedBytes:S, budgetExceeded:false}`；`maxPayloadBytes=S-1` →
    `budgetExceeded:true, records:[], usedBytes:0`。超限那条不得进入 `records`。
  - 多 chunk 累积：造 ≥17 条已授权小记录；当预算只够第一块时，第一块收满后置
    `budgetExceeded:true`，**不再调用第二块的 values 查询**（用 repository spy 证明调用次数/入参）；当
    预算在某块中间被突破时，只返回该块内此前的小记录，超限条及之后不再收、不再读下一块。
  - 累积字节必须用**存储值快照 JSON**（包含 `fieldLabelSnapshot`/`displaySnapshot` 等），不是只算
    `value` 字符串或字符数；`usedBytes` 等于已返回 records 的该量合计；边界恰好等于预算允许，+1 字节
    置 `budgetExceeded:true`。未授权记录不读 values、也不占预算。超限不抛异常（由 presence 映射 413）。
- 非法 UUID 形态的 id 被忽略而不抛 500；空记录集/空 values 的返回；不写审计/事件/不改旧
  `getRecordById` 的结果与 404 行为（旧测试全绿）。
- `in-memory-forms.repository.spec.ts`（新增断言，补进 §3 清单）：`findRecordsByIds` 只返回元数据、
  **不带 values**；`findRecordsWithValuesByIds` 对多 record 一次取回并带 values、values 按
  `sortOrderSnapshot` 升序；两方法空 ids → `[]`、未知 id 忽略、其他 enterprise 不返回。以上内存断言
  落在该 repository spec，`forms.service.spec.ts` 只验门/调用顺序/预算，不重复宣称仓库实现已验。
- `postgres-forms.repository.integration.spec.ts`（PG-gated）：两方法都按 enterprise 圈定、一次取回
  多条；`findRecordsByIds` 不载入 values；带 values 的批量方法 values 按 `sort_order_snapshot` 排序；
  空 ids → `[]`、其他 enterprise 的 id 不入结果。PG 本次验证的是按 chunk ID 列表查询（例如 16 条）的
  真实 SQL，不是全量一次。跑时确认 `RUN_POSTGRES_INTEGRATION=true` 且用例非 skip。

#### 4.2.6 gateway adapter 单测

- 用真实 `currentUser` 结构构建 actor（enterpriseId/userId/account/权限码逐一相等），传入
  `getViewableRecordsByIds`（含 `{maxPayloadBytes}`）并返回其预算结果；只映射
  `presence.status.*` 且 `subjectType==='employee'` 的记录，保留 fieldKey/label/fieldType/value/
  displaySnapshot/sortOrder。`usedBytes`/`budgetExceeded` **原样透传**（过滤掉非 presence 记录后也不
  得改小/清零；`budgetExceeded` 与 records 同时返回时调用方必须拒绝）。
- `getViewableRecordsByIds` 抛 `NotFoundException` → 返回 `{records:[], usedBytes:0, budgetExceeded:false}`
  （无 `forms:record:view` 时基础导出仍成功）；抛普通 Error/DB 错 → 原样 reject，不吞成空数组；
  不得因 `budgetExceeded:true` 在 adapter 内抛错或静默截断。

#### 4.2.7 in-memory e2e（新建 `presence-board-export.e2e-spec.ts`，并加入根 `test:e2e`）

用 `presence-board-realtime.e2e-spec.ts` 的 app/env/部门/员工/角色搭建范式（`employees` 必须挂部门；
不同部门用真实 `platform` 管理 API 建；不要全塞同一临时部门）。至少构造：

- D1 员工 A（有带 form 的活跃离岗记录，form 值为 `SECRET_D1`）、D2 员工 B（同理 `SECRET_D2`）、
  D1 员工 C（无记录、在岗缺省）；A/B 的登记角色带 `presence:status:create` + `forms:record:submit`
  （读定义/自检时再加 `forms:presence-definition:view`、`forms:record:view`），presence scope self；
  管理员通过 `POST /api/presence/status-types` 建自定义状态 key（或预置
  `business_trip`），通过 `PUT /api/forms/definitions/presence.status.<key>` 配 2 个轻字段（含 text 或
  textarea）；A/B 通过真实 `POST /api/presence/status-records` 带 `form` 注册。
- 角色用真实平台 API 授予（不手写用户权限）：`departmentExportManager` = `presence:board:view` +
  `forms:record:view`，presence data scope department（D1），**不授** `forms:presence-definition:view`；
  `companyExportManager` 同权限、presence scope company；`boardOnly` = 只有 `presence:board:view`
  （department D1）；`noBoard` = 无 board:view；`selfExport` = 前两项权限、scope self。
- **正向**：`departmentExportManager`（scope department D1）GET 导出带全部 7 基础列 +
  `includeFormFields=true` →
  200；`Content-Type` 为 xlsx MIME、`Content-Disposition` 同时含 ASCII `filename="presence-board-\d{4}-\d{2}-\d{2}\.xlsx"` 与
  `filename*=UTF-8''...`、`Content-Length` 与实际 Buffer 字节数一致、`Cache-Control` 含 `no-store`、
  `X-Content-Type-Options: nosniff`；解包真实 xlsx 后有 A 的姓名/工号/状态/表单值（`客户来访 · 目的地`、
  `SECRET_D1` 等），有 C 的在岗行且时间/备注空白，**没有** D2 的 B 或 `SECRET_D2`（范围不泄露）。
  因为该 viewer 没有 definition-view 权限却成功得到填报字段，证明门不是 definition 权限。
  **`includeFormFields` 缺省/`false`** → xlsx 中没有动态 label 与任何 SECRET，但有完整基础行。
- **缺 forms 权限**：`boardOnly`（同样 department D1）导出 → 200 基础行完全可见，但解包后没有
  `SECRET_D1`、没有动态表头/表单 label（无权限留空/不导出）；不能 403/500。
- **越权范围**：`departmentExportManager` 的 xlsx 中不出现 D2 员工的工号/姓名/值；
  `companyExportManager`（scope company）可见范围覆盖 D1/D2 而符合 scope；`selfExport` 只导出本人。
- **公式注入**：把某个 remark 设为 `=1+1`、某个 form 文本值设为 `=SUM(1,2)`；解包后 `sharedStrings.xml`
  或 sheet XML 中对应文本单元格的值以 `'=1+1` / `'=SUM(1,2)` 开头，且 sheet XML 无公式节点 `<f>`；
  不能只是“检查响应里有这个子串”。真实响应 Buffer 首字节 `PK`。
- **DTO/错误**：未认证 → 401 JSON；无 board:view → 403 JSON；`columns` 缺失、`columns=userName,evil`、
  `columns=userName,userName`、`includeFormFields=yes`、`includeFormFields=true&departmentId=<D2>` 均
  400 JSON envelope（`success:false`, `code:'HTTP_400'`, traceId 非空，Content-Type JSON），不得出现 xlsx 头；
  错误响应内容不含 `SECRET_D1`。413 的行/列/单元格与 64MiB 聚合预算上限由 workbook/forms/service
  单测覆盖（不为了 e2e 造 10k+ 用户或 64MiB 请求）；可选地用替身 service 验证控制器错误 envelope，
  并确认 service reject 时 controller 未设成功头。
- **防假绿**：此 e2e 必须在 `pnpm test:e2e` 的显式枚举里实际运行（输出文件数 11→12）；测试要解包
  响应体断言 `SECRET` 的有无，不能只断言 200。用真实 `write-excel-file`，不要 mock 工作簿/FormsService。
  Supertest 读二进制响应须用 `.buffer(true).parse(...)` 保留 Buffer，并断言
  `Buffer.isBuffer(response.body)` 与首字节 `PK`；否则可能拿到 `{}` 仍“通过”。

**不能由 e2e 构造的差异**：board 与 forms 的记录门都使用同一个 `presence` dataType scope（同一读者只
有一个 resolve 结果），所以“同一企业 scope 下 A 行有 forms 值、B 行无权”的混合状态在正常 API 下不能
靠角色配置构造；其**逐条**判定由 §4.2.5 的 forms 单测（混合 dataType、跨部门越权）与 §4.2.4 的
service 单测（伪端口只返回部分记录）证明。e2e 必须覆盖的是整条真实链路的开关闭合（有/无
`forms:record:view` 与 scope 隔离），不要把测试写成跨 scope 的假配置。

#### 4.2.8 PG-gated

- `apps/gateway-api/src/presence.e2e-spec.ts` 增加一条导出用例（现有 `createUserWithRole` 先例）：
  使用一个已带活跃登记的 self-scope 用户（或其可见范围），GET 带 `columns=employeeNo,statusLabel` +
  `includeFormFields=false` 导出：200、xlsx MIME/Content-Disposition、解包后含本人 `employeeNo` 与状态
  label；同一请求的真实 HTTP 路径走 Postgres repository。现有测试不改写/不断言放宽。
- 加上 §4.2.5 的 forms repository PG 批量用例。运行时 `pnpm test:db` 与 `pnpm test:e2e:postgres`（或
  `verify:full`）输出必须显示这两个文件/新用例实际执行且 passed，不是 skipped。其余 forms 列安全断言由
  in-memory e2e + forms 单测 + gateway adapter 单测覆盖，**PG-gated 不替代它们**。
- `modules/presence/api/src/db/postgres-presence.repository.integration.spec.ts`（`test:db` 内）也须
  真跑新增的 `sumActiveRecordTextBytes` 聚合断言（与 `listActiveRecords` 同过滤、含多字节 remark），并
  在输出中确认非 skipped。

### 4.3 还原度门禁 A/B（UI 改动）

- **A 类**：`pnpm verify`（其中 `check:repo` → `pnpm fidelity`）必须全绿。补充自查：新增 TSX 不出现
  裸 `<button>/<input>/<select>`，不出现 emoji 图标；`styles.css` 新增规则只用 `var(--*)` token，
  不写 hex/px 魔法值；图标只用 `Icon name="doc"`；新增文案逐字引用 §2.8 文本并在 spec 断言。
- **L2**：没有看板/导出 Modal 设计稿，按设计系统 + 既有看板/组织成员页范式验收（不声称 L1）。
- **B 类**：实现者提交截图（看板页头、Modal 默认/全不选 disabled/勾选 forms/导出中/413
  行-列-单元格-字节预算错误/成功 Toast），评审人按 `docs/development-workflow.md` §7 与
  `docs/design/ui-handoff/design/tokens.css`、
  组织成员列表的组件语法并排核对交互态；长中文错误不撑破弹窗、窄屏不溢出。结论（含不足/修复）
  记录 PR 和 verification-log。B 类不是 A 脚本的替代。

### 4.4 依赖、供应链与基准证据（PR 必须附）

- 记录 `pnpm install --frozen-lockfile`、`pnpm audit --prod`、`pnpm licenses list --prod`、`pnpm why`
  的输出摘要；`pnpm-lock.yaml` 只出现复审选定的**精确版本** `write-excel-file`、`fflate`（含测试
  devDependency）及其完整传递闭包（至少 `archiver-node`、`readdir-glob` 等），不得有无关升级。
  记录每个新增包的 license、package tarball integrity/registry、有无 install script/原生依赖与 Node
  engines；确认没有引入 `xlsx@0.18.5` 等未审查候选。
- 跑 Node 22（CI 或 `node:22-bookworm-slim` 镜像）的 §2.9 多列/长文本基准（1k×(7+100)、
  5k×(7+20)、10k×(7+8) 与 10k 近预算长文本），逐例记录实测 payload bytes、三次中位耗时、RSS 增量、
  xlsx 字节数；`pnpm docker:build` 成功。触发 §0 任一回退条件 → 不合并，转 ExcelJS 回退评审并把结论
  写进 verification-log（不得把未验证的估算写成事实）。
- PR 中写明 2026-12-19 已确认的选型结论（`write-excel-file` 首选库族；精确版本以实施前复审为准，
  不能把 4.1.20 写成已批准锁版），并附实施第一步对**实际锁定精确版本**的复审结果、确认/记录人与日期、
  来源/CHANGELOG 链接、完整闭包结论；未完成该复审/锁版前不得写成已批准锁版，也不得再引用 4.1.1
  旧审查作为当前证据。

### 4.5 security-reviewer

合并前独立执行一次 security-reviewer，以 §2.10 十二条逐条核；输出结论、所有 Major/Minor/Notes 及
修复轮核验。重点证据：真实生成 xlsx 解包断言（无越权内容/无公式节点、`constructor`/`toString`/
非法 XML 字符回归）、forms 权限与 scope 单测、adapter 只吞 404 单测、HTTP 头与错误 envelope 的
e2e、行/列/单元格/聚合字节上限用例（含单条近 256KiB、跨块累计超预算、停读后无 audit/xlsx 的断言）、
多列/长文本/近预算基准记录。**所有 Major 必须
关闭；security-reviewer 未出 LGTM 不得合并**（RFC §15-9）。

## 5. 退出标准

1. `GET /api/presence/board/export` 落地：只依赖 `presence:board:view`，scope 完全由服务端
   `resolveScope(currentUser,'presence')` 决定，行集与 `getBoard` 同源；不接受任何范围参数。
2. 基础列可选且按固定顺序输出，缺值留空；`includeFormFields=true` 时动态 forms 列遵守
   `(slotKey,fieldKey)` 身份、快照 label 与 `状态label · 字段label` 表头；无授权记录无动态列、无权
   行空；0 行也生成合法表头 xlsx。
3. forms 读取只经 presence 端口 → gateway adapter → `FormsService.getViewableRecordsByIds`；批量无
   N+1；**先元数据/授权、后 ≤16 条分块取值，超预算即停且不预取下一块**；每记录过
   `forms:record:view` + slot dataType scope + 实时部门；无权限=空、非 404 故障=失败；不读 definition、
   不新增 HTTP、不 import forms-contract/内部实现。
4. 导出成功审计一条，含 actor、enterprise、scope、base/forms 列集与 rowCount，无单元格值；审计在
   返回文件前 await，失败不发文件。
5. 行上限在 roster 后、`listActiveRecords`/forms 读取前预检：超过 10,000 以 413 +
   `PRESENCE_EXPORT_ROW_LIMIT_EXCEEDED` 拒绝；动态列超过 100 / 数据区超过 500,000 单元格分别在渲染前
   以 413 + `PRESENCE_EXPORT_COLUMN_LIMIT_EXCEEDED` / `PRESENCE_EXPORT_CELL_LIMIT_EXCEEDED` 拒绝；
   **64 MiB 聚合字节预算**覆盖基础行全部文本（含未选列的 `remark`）与已授权 forms values JSON：
   基础在 `listActiveRecords` 前用 `sumActiveRecordTextBytes` 预检、取行后用 `measureBasePayloadBytes`
   再校，forms 端口传剩余预算并按块就地累计，超限均 413 `PRESENCE_EXPORT_PAYLOAD_LIMIT_EXCEEDED`
   （details 带 `limit/usedBytes/stage`）。不截断、不丢列、不抽样、不写成功审计、不生成 xlsx/不发部分
   文件。真实 xlsx 中所有文本 `type:String` 且危险前导已单引号转义；无 `<f>`/宏/外链；响应头与文件名
   符合 §2.6。
6. `@work/http-client.download` 落地：鉴权、query、非 2xx envelope、Blob/文件名/类型、401 处理，
   既有请求/SSE 不回归；presence web 入口、列选择 Modal、错误/成功态、下载落盘接通，文案按 §2.8。
7. 单元、in-memory e2e、PG-gated、web spec 全部通过且**真跑**（无新增 skip；新 e2e 已加入
   `test:e2e` 枚举 11→12；PG 用例 passed 非 skipped）；`pnpm verify`、`pnpm verify:full`、
   `pnpm docker:build` 全绿。若本地环境无法执行某条，按 `docs/development-workflow.md` §2 写出
   失败原因/替代检查/须补跑的环境，合并前以 Node 22 CI 的完整运行结果为准。
8. 选型已按 2026-12-19 评审通过 / 确认：`write-excel-file` 为首选库族，当前版本线 4.1.x（≥4.1.18，
   latest 4.1.20 为候选版本）；实施第一步仍须按 §2.9 对**实际锁定的精确版本**重做依赖复审并回填结果，
   旧 4.1.1 结论未被沿用；锁文件/供应链核验（audit/licenses/why/frozen install、`archiver-node`/
   `readdir-glob` 闭包）、Node 22 多列/长文本/近预算基准与 Docker 结果有记录；回退条件未触发。
9. 还原度门禁 A 通过，B 结论与截图归档；无裸控件/硬编码色/emoji 图标。
10. security-reviewer 独立评审通过且 Major 全关；§2.10 十二条有逐条证据。
11. §7 文档全部更新；无 DDL/迁移/新权限点；§6 全部保持不变；diff 只含 §3 清单。

## 6. 必须保持不变（避免越界）

- `GET /api/presence/board` 的响应形状、字段、顺序与授权行为；`PresenceBoardEntryDto` 不增删字段；看板
  不读取/不携带 forms 值；`getBoard` 单测/e2e 原断言仍绿。
- 数据范围模型（scope kind、`resolveScope`/`matchesScope`）、data_type、`presence:board:view` /
  `forms:record:view` 等既有权限语义；不新增权限点/角色/seed/菜单；`forms:presence-definition:*` 只管定义。
- `getRecordById`（含其 404 统一隐藏）、`getRecord`、forms 定义 API、by-id HTTP 路由与 `FormsService`
  既有行为；不向其他调用方开放未授权记录。
- 登记/取消/事件/通知/M7 订阅器/M8 人页聚合/M9-3b 看板与登记/字典页（除看板导出按钮与样式）；不修
  `cancelRecord` 等已登记 follow-up。
- 无新表/新迁移/新列/新索引；不改既有迁移文件；不改 `db:setup`/`db:generate`；不新建模块。
- `@work/http-client` 既有 `get/post/patch/put/delete/stream` 的签名/错误/SSE 行为；不把 token 放 URL；
  不把错误 envelope 吞成成功。
- 不把 `exceljs`、`xlsx`、`xlsx-populate` 等其他候选引入直接或间接锁链；不引入未经审查的库或拷贝
  第三方源码；不改 `pnpm.overrides` 来凑绿。
- 不带入额外工作（异步任务、模板/品牌样式、列配置持久化、按 form 字段选择、导出历史、通用 forms
  导出、文件附件下载等）。

## 7. 完成后更新文档

1. `docs/foundation-progress.md`：
   - 总览 M9 行（`:27`）与当前下一步（`:195-204`）：M9-4 的 Pending 改成 Done（PR 号/合并 SHA/日期），
     仅剩 M9-5；§6.6 M9-4 行（`:351`）同步，写明 2026-12-19 已确认 `write-excel-file` 为首选库族
     （当前版本线 4.1.x ≥4.1.18，latest 4.1.20 为候选），并记录实施前依赖复审锁定的精确版本与日期、
     security-reviewer 通过、多列基准结论。旧 4.1.1 结论不得再写成已确认。
   - §7 追加本切片发现且显式留后续的 follow-up（不搭车修）：
     - `[Docs follow-up] docs/security-baseline.md §5.3 :267` 的「presence/board 仍按记录快照过滤」
       与 M9-3a 已收口事实不符；本切片不改该旧句，另立文档修订；
     - `[Quality follow-up] presence.status_records.remark 登记路径无长度上限`（M4 既有；导出 10k 上限
       不能替代登记侧约束，后续单独评估截断/长度上限与迁移兼容）；
      - `[Export follow-up] 逐 forms 字段选择、导出预设/持久化、模板/异步大导出/附件下载`：RFC 的后做项，
       本切片不做。
      - `[Docs follow-up] docs/research/README.md:42` 的 M9-4 索引摘要仍写“推荐
        write-excel-file@4.1.1”；本轮按评审要求只在研究报告末尾追加 2026-12-19 addendum 并更新本任务包，
        未改该索引，后续文档收口时同步为“补充复审 / 已确认首选库族，精确版本待实施前复审锁定”。
2. `docs/module-contract.md`：§5 路由清单加 `GET /api/presence/board/export` 及 query 语义；在 M9-3a 看板
   段后补一段：基础列随 `presence:board:view`，forms 动态列经 forms `forms:record:view` +
   `presence` data scope 逐记录门，缺权限留空/不生成动态列；行/列/单元格与 64 MiB 聚合文本预算及 413
   错误语义；无新权限；forms 无新 HTTP 批量路由（服务方法仅宿主适配器消费）。不改旧 by-id 段落。
3. `docs/security-baseline.md`：
   - §5.3（`:222-275`）追加导出授权条款：导出基础列只随 board:view，行范围由服务端 resolveScope 决定；
     forms 填报列**每条**经 forms 记录门（`forms:record:view` + slot dataType scope）；无权限/越权留空；
     禁止用 board:view 代位 forms 门；不新增权限/数据范围模型。**导出受 64 MiB 聚合文本预算约束**
     （base 文本含未选列 `remark`、forms values；先预检/分块就地停读，超限 413、不得返回部分文件）。
     **只在 §5.3 追加 M9-4 段落，不顺手改 `:267` 的旧句**（登记为上面的 follow-up）。
   - §6（`:277-316`）审计清单加「在位看板导出」，并写明 actor/scope/列集/行数且不记单元格值；§7
     （`:318-338`）加导出文本按字符串写入、公式注入转义、固定响应头/文件名与无敏感内容泄漏的要求。
   - §16 评估结论：未改权限/范围模型、未新增敏感字段或 platform 读端口，因此不新开 ADR/RFC；但本切片
     确增敏感数据外发路径，故上述基线补充为交付项，不视为可跳过。
4. `docs/architecture.md`：在 M9-3b 段（`:286-288`）后补 M9-4：服务端同步 xlsx、复用 board 读路径、
   forms 值仅经 `PresenceFormsLinkPort → gateway adapter → FormsService.getViewableRecordsByIds` 的
   逐记录授权批量读、web 用 `@work/http-client.download()`；并记无新表/无新迁移/无新权限。
5. `docs/verification-log.md`：新增 **M9-4 Presence Board Excel Export** 小节。按 `docs/agent-workflow.md`
   §2 与 `pnpm evidence` 形式要求：标题含日期（≥2026-10-01），有 **Validation/验证** 小节和至少一条
   同行「命令 + 结果」的 bullet（如 ``- `pnpm verify`: pass (exit 0)``）。必须包含：`verify` /
   `verify:full` 的关键计数、e2e 枚举 11→12 与实际 passed（PG 不 skip）的证据、`docker:build`、依赖
   audit/licenses/why（含 `archiver-node`/`readdir-glob` 闭包）、Node 22 的多列/长文本/近预算 1k/5k/10k
   基准与实际 payload bytes；`PRESENCE_EXPORT_PAYLOAD_LIMIT_EXCEEDED` 近限用例、分块停读与“无
   audit/xlsx/部分文件”证据；A 类结果与 B 类截图指针、security-reviewer 结论、xlsx 精确版本/复审确认人
   与日期；禁止只写“已通过”。
6. `docs/doc-index.md` §7：在 M9-3b 项（`:260`）后登记本任务包，并一句话写清覆盖范围
   （后端同步导出/可选列/forms 逐条门/审计/前端入口/security-reviewer）。
7. 保留 `docs/research/xlsx-dependency-evaluation.md` 原 2026-07-10 审查记录，并引用已追加的
   2026-12-19「补充复审（addendum）」；不要把 4.1.1 旧结论改写成当前结论。当前精确版本/确认结论记在
   PR、verification-log、foundation-progress。RFC §13 已按 2026-12-19 评审确认追加记录门勘误；RFC §5.4
   的 xlsx 原始预设文字未静默改写，是否另做 RFC 文字修订由评审另行决定。

## 8. 提交规范

- 分支：`feat/m9-4-presence-excel-export`；不要从 `main` 直接提交，不把本任务包的文档 branch 当实现分支。
- Conventional Commits，按可审查单元拆分（建议）：
  - `feat(http-client): add authenticated file download with error envelope handling`
  - `feat(forms): add scoped batch record reads for export`
  - `feat(presence): add board Excel export with authorized forms columns`
  - `feat(presence-web): add board export options and download entry`
  - `docs: record M9-4 export evidence and follow-ups`
- 不提交 `node_modules`、`.env`、构建产物、临时基准脚本输出、未经审查的第三方源码；`pnpm-lock.yaml`
  必须随依赖变更提交，且只用 `pnpm install --frozen-lockfile` 可复现。
- PR 描述必须包含：2026-12-19 已确认的选型结论（`write-excel-file` 首选库族，精确版本以实施前依赖复审
  为准、不能把 4.1.20 写成已批准锁版）与 §2.9 复审/锁版结果、
  §2.10 安全核查的结论引用、
  §4.1 命令输出（尤其 e2e 枚举 11→12、PG 非 skip、新 web spec）、§4.4 的依赖/基准数据、§4.3 的 L2
  A/B 结论与截图、§7 的 follow-up 登记，以及「未做事项」声明。
