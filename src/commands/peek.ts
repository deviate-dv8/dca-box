import { simpleGit } from 'simple-git';
import type { Config } from '../config.ts';
import { UserError } from '../errors.ts';
import { findWorktrees, scanWorktrees, type Worktree } from '../worktrees.ts';

async function showWorktree(worktree: Worktree, withLog: boolean): Promise<void> {
  const git = simpleGit(worktree.path);
  const [status, diff] = await Promise.all([git.status(), git.diffSummary(['HEAD'])]);

  console.log(`== ${worktree.side} ${worktree.name}  (${worktree.branch})`);
  console.log(`   ${worktree.path}`);
  if (status.files.length === 0) console.log('   (clean)');
  for (const file of status.files) {
    console.log(`   ${file.index}${file.working_dir} ${file.path}`);
  }
  if (diff.files.length > 0) {
    console.log(
      `   ${String(diff.files.length)} files changed, +${String(diff.insertions)} -${String(diff.deletions)}`,
    );
  }
  if (withLog) {
    const log = await git.log({ maxCount: 10 });
    for (const commit of log.all) console.log(`   ${commit.hash.slice(0, 7)} ${commit.message}`);
  }
}

export async function peek(config: Config, key: string, withLog: boolean): Promise<void> {
  const { worktrees } = await scanWorktrees(config);
  const matches = findWorktrees(worktrees, key);
  if (matches.length === 0) throw new UserError(`no slot matches "${key}"`);
  for (const worktree of matches) await showWorktree(worktree, withLog);
}
