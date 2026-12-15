import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import type { Config, Repo } from './config.ts';
import { parseName, type Parsed } from './rules.ts';

export interface Worktree extends Parsed {
  side: string;
  path: string;
  branch: string;
  dirty: number;
  ahead: number;
  behind: number;
  last: string;
}

function git(path: string, ...args: string[]): string {
  try {
    return execFileSync('git', ['-C', path, ...args], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
  } catch {
    return '';
  }
}

function inspect(repo: Repo, p: Parsed): Worktree {
  const path = join(repo.slots, p.name);
  const lines = git(path, 'status', '--porcelain', '-b').split('\n').filter(Boolean);
  const head = lines.shift() ?? '';
  const branch = /^## (?:No commits yet on )?([^.\s]+)/.exec(head)?.[1] ?? '?';
  return {
    ...p,
    side: repo.side,
    path,
    branch,
    dirty: lines.length,
    ahead: Number(/ahead (\d+)/.exec(head)?.[1] ?? 0),
    behind: Number(/behind (\d+)/.exec(head)?.[1] ?? 0),
    last: git(path, 'log', '-1', '--format=%cr'),
  };
}

export function scan(cfg: Config): { trees: Worktree[]; skipped: string[] } {
  const trees: Worktree[] = [];
  const skipped: string[] = [];
  for (const repo of cfg.repos) {
    if (!existsSync(repo.slots)) continue;
    for (const e of readdirSync(repo.slots, { withFileTypes: true })) {
      if (!e.isDirectory()) continue;
      const p = parseName(e.name, repo.rules);
      if (p) trees.push(inspect(repo, p));
      else skipped.push(join(repo.slots, e.name));
    }
  }
  trees.sort((a, b) => (a.slot ?? 99) - (b.slot ?? 99) || a.side.localeCompare(b.side));
  return { trees, skipped };
}

export function find(trees: Worktree[], key: string): Worktree[] {
  return trees.filter((t) => t.slug === key || t.name === key || String(t.slot) === key || t.slug.includes(key));
}
