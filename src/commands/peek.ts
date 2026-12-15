import { execFileSync } from 'node:child_process';
import type { Config } from '../config.ts';
import { find, scan } from '../worktrees.ts';

const run = (path: string, ...args: string[]) =>
  execFileSync('git', ['-C', path, ...args], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] }).trimEnd();

export function peek(cfg: Config, key: string, log: boolean): number {
  const hits = find(scan(cfg).trees, key);
  if (!hits.length) return void console.error(`no slot matches "${key}"`), 1;
  for (const t of hits) {
    console.log(`== ${t.side} ${t.name}  (${t.branch})\n   ${t.path}`);
    console.log(run(t.path, 'status', '-sb') || '(clean)');
    const stat = run(t.path, 'diff', '--stat', 'HEAD');
    if (stat) console.log(stat);
    if (log) console.log(run(t.path, 'log', '--oneline', '-10'));
  }
  return 0;
}
