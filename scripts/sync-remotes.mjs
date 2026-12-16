import { execFileSync } from 'node:child_process';

function git(args, { timeout = 15000, allowFail = false } = {}) {
  try {
    return {
      ok: true,
      out: execFileSync('git', args, { encoding: 'utf8', timeout, stdio: ['ignore', 'pipe', 'pipe'] }).trim()
    };
  } catch (err) {
    if (allowFail) {
      return { ok: false, out: String(err.stderr || err.message || '').trim() };
    }
    throw err;
  }
}

function main() {
  const status = git(['status', '--porcelain']).out;
  if (status) {
    console.error('工作区存在未提交改动，请先 commit 或 stash 后再执行双向同步。');
    process.exit(1);
  }

  const branch = git(['rev-parse', '--abbrev-ref', 'HEAD']).out;
  if (!branch || branch === 'HEAD') {
    console.error('当前处于 detached HEAD，无法确定同步分支。');
    process.exit(1);
  }

  const rawRemotes = git(['remote']).out.split(/\r?\n/).filter(Boolean);
  const priority = ['origin', 'github'];
  const remotes = [
    ...priority.filter((r) => rawRemotes.includes(r)),
    ...rawRemotes.filter((r) => !priority.includes(r))
  ];
  if (remotes.length === 0) {
    console.error('未配置任何 Git 远端仓库。');
    process.exit(1);
  }

  const reachable = [];
  for (const remote of remotes) {
    const res = git(['fetch', remote], { timeout: 12000, allowFail: true });
    if (res.ok) reachable.push(remote);
    else console.warn(`[跳过] 远端 ${remote} 不可达：${res.out.split(/\r?\n/)[0]}`);
  }
  if (reachable.length === 0) {
    console.error('所有远端均不可达，同步中止。');
    process.exit(1);
  }

  for (const remote of reachable) {
    const ref = `refs/remotes/${remote}/${branch}`;
    if (!git(['rev-parse', '--verify', '--quiet', ref], { allowFail: true }).ok) continue;
    if (git(['merge-base', '--is-ancestor', ref, 'HEAD'], { allowFail: true }).ok) continue;

    const ff = git(['merge', '--ff-only', `${remote}/${branch}`], { allowFail: true });
    if (!ff.ok) {
      const merged = git(['merge', '--no-edit', `${remote}/${branch}`], { allowFail: true });
      if (!merged.ok) {
        console.error(`合并 ${remote}/${branch} 时发生冲突，请手动解决后重试：\n${merged.out}`);
        process.exit(1);
      }
    }
    console.log(`[拉取合并] 已同步 ${remote}/${branch}`);
  }

  for (const remote of reachable) {
    const pushed = git(['push', remote, branch], { timeout: 20000, allowFail: true });
    if (!pushed.ok) {
      console.error(`推送 ${remote}/${branch} 失败：\n${pushed.out}`);
      process.exit(1);
    }
    console.log(`[推送] 已更新 ${remote}/${branch}`);
  }

  const head = git(['rev-parse', '--short', 'HEAD']).out;
  console.log(`双向同步完成 (${branch} @ ${head})，已对齐远端：${reachable.join(', ')}`);
}

main();
