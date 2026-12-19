#!/usr/bin/env node
// "不要在 main 上干活"门禁 — CLI
//
// 规则与动机见 scripts/lib/branch-rules.mjs（含"为什么不是 git pre-commit hook"的说明）。
//
// 只在本地 main 分支上判定：有未提交改动或未推送提交即失败；CI 的 detached HEAD 与非 main 分支跳过。
//
// 用法：node scripts/check-branch.mjs [--verbose]
// 退出码：0 = 通过（或无需判定）；1 = 在 main 上还有活没搬走，或无法读取 git 状态。

import path from 'node:path';
import { assess } from './lib/branch-rules.mjs';
import { runGit } from './lib/git-command.mjs';

const REPO = path.resolve(import.meta.dirname, '..');
const VERBOSE = process.argv.includes('--verbose');

const branchResult = runGit(['rev-parse', '--abbrev-ref', 'HEAD'], { cwd: REPO });
const branchRaw = branchResult.ok ? branchResult.stdout : null;
const detached = branchRaw === 'HEAD';
let dirty = false;
let ahead = 0;
let problems = [];

if (!branchResult.ok) {
  problems = assess({ gitError: branchResult.error });
} else if (!detached && branchRaw === 'main') {
  const statusResult = runGit(['status', '--porcelain'], { cwd: REPO });
  if (!statusResult.ok) {
    problems = assess({ gitError: statusResult.error });
  } else {
    // 只算已跟踪文件的改动（?? 未跟踪的临时产物不算"在 main 上干活"）。
    dirty = statusResult.stdout
      .split(/\r?\n/)
      .filter(Boolean)
      .some((line) => !line.startsWith('??'));
    const countResult = runGit(['rev-list', '--count', 'origin/main..HEAD'], { cwd: REPO });
    const count = countResult.ok ? Number.parseInt(countResult.stdout, 10) : NaN;
    if (!countResult.ok) {
      problems = assess({ gitError: countResult.error });
    } else if (!Number.isInteger(count) || count < 0) {
      problems = assess({ gitError: `无法解析未推送提交计数：${JSON.stringify(countResult.stdout)}` });
    } else {
      ahead = count;
      problems = assess({ branch: branchRaw, detached, dirty, ahead });
    }
  }
} else {
  problems = assess({ branch: branchRaw, detached, dirty, ahead });
}

if (problems.length === 0) {
  const scope = detached ? 'detached HEAD（CI），跳过' : `当前分支 ${branchRaw}`;
  console.log(`分支门禁：通过（${scope}；未提交改动=${dirty}，未推送提交=${ahead}）`);
  process.exit(0);
}

for (const problem of problems) {
  console.log(`[B1] ${problem}`);
}
if (branchResult.ok) {
  console.log('分支门禁：失败。main 受远端保护，本地同样走分支 + PR。');
} else {
  console.log('分支门禁：失败。无法读取 git 状态时拒绝放行（不能当作 detached HEAD 跳过）。');
}
if (VERBOSE) console.log('（若确有例外，先切到分支再继续；不要用 --no-verify 之类的绕过方式。）');
process.exit(1);
