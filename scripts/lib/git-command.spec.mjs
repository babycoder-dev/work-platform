// git 输出捕获的回归测试：必须在不依赖管道的前提下捕获 stdout，并把失败显式返回。

import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { runGit } from './git-command.mjs';

const REPO = path.resolve(import.meta.dirname, '../..');

describe('runGit', () => {
  it('通过临时文件捕获 stdout（不依赖子进程管道）', () => {
    const result = runGit(['--version'], { cwd: REPO });
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.stdout).toMatch(/^git version /);
  });

  it('能读到当前分支名', () => {
    const result = runGit(['rev-parse', '--abbrev-ref', 'HEAD'], { cwd: REPO });
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.stdout.length).toBeGreaterThan(0);
  });

  it('git 命令失败 → ok:false 且带错误信息，不伪装成空成功', () => {
    const result = runGit(['--definitely-not-a-git-option'], { cwd: REPO });
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.length).toBeGreaterThan(0);
      expect(result.status).not.toBe(0);
    }
  });
});
