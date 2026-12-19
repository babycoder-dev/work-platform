// 调用 git 并捕获输出的公共封装。
//
// 为什么不用 spawnSync 默认的 stdio: 'pipe'：在 DSH 等受限沙箱里，Node 创建管道会被拒绝
// （spawnSync 返回 status=null、error.code=EPERM）。旧实现把这种“没跑起来”误当成
// detached HEAD（check-branch）或“git 历史里没有移除过路径”（check-doc-refs），
// 于是门禁静默变绿。这里改用临时文件承接 stdout/stderr（对受限环境与普通环境都适用），
// 并把失败显式返回，由调用方决定“失败即红”。

import { spawnSync } from 'node:child_process';
import { closeSync, mkdtempSync, openSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

/**
 * 运行 git。成功返回 { ok: true, stdout }；失败返回 { ok: false, stdout, status, error }。
 *
 * @param {string[]} args
 * @param {{ cwd?: string, timeout?: number }} [options]
 * @returns {{ ok: true, stdout: string } | { ok: false, stdout: string, status: number | null, error: string }}
 */
export function runGit(args, options = {}) {
  const { cwd = process.cwd(), timeout = 30_000 } = options;
  let dir = null;
  let outFd = null;
  let errFd = null;
  try {
    dir = mkdtempSync(path.join(tmpdir(), 'work-platform-git-'));
    const outPath = path.join(dir, 'stdout.txt');
    const errPath = path.join(dir, 'stderr.txt');
    outFd = openSync(outPath, 'w');
    errFd = openSync(errPath, 'w');
    const result = spawnSync('git', args, {
      cwd,
      stdio: ['ignore', outFd, errFd],
      timeout,
      windowsHide: true,
    });
    closeSync(outFd);
    outFd = null;
    closeSync(errFd);
    errFd = null;
    const stdout = readFileSync(outPath, 'utf8').trim();
    const stderr = readFileSync(errPath, 'utf8').trim();
    if (result.error) {
      return {
        ok: false,
        stdout,
        status: result.status ?? null,
        error: `无法启动 git：${result.error.message}`,
      };
    }
    if (result.status !== 0) {
      return {
        ok: false,
        stdout,
        status: result.status ?? null,
        error: stderr || `git ${args.join(' ')} 退出码 ${result.status}`,
      };
    }
    return { ok: true, stdout };
  } catch (error) {
    return {
      ok: false,
      stdout: '',
      status: null,
      error: `git 调用失败：${error?.message ?? String(error)}`,
    };
  } finally {
    if (outFd !== null) {
      try {
        closeSync(outFd);
      } catch {
        // 关闭失败不掩盖主错误
      }
    }
    if (errFd !== null) {
      try {
        closeSync(errFd);
      } catch {
        // 同上
      }
    }
    if (dir) {
      try {
        rmSync(dir, { recursive: true, force: true });
      } catch {
        // 临时目录清理失败不影响结果
      }
    }
  }
}
