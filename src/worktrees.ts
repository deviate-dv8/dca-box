import { existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import type { Config, Repo } from './config.ts';
import { readGitState, type GitState } from './git.ts';
import { parseName, type ParsedName } from './rules.ts';

export type Worktree = ParsedName & GitState & { side: string; path: string };

export interface Scan {
  worktrees: Worktree[];
  /** Folders in a slots directory that are not slot names. */
  skipped: string[];
}

interface Candidate {
  repo: Repo;
  parsed: ParsedName;
}

function folderNames(directory: string): string[] {
  if (!existsSync(directory)) return [];
  return readdirSync(directory, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name);
}

async function inspect({ repo, parsed }: Candidate): Promise<Worktree> {
  const path = join(repo.slots, parsed.name);
  const git = await readGitState(path);
  return { ...parsed, ...git, side: repo.side, path };
}

/** Backlogged slots sort after the numbered ones. */
function sortKey(worktree: Worktree): number {
  return worktree.backlogged ? Number.MAX_SAFE_INTEGER : worktree.slot;
}

export async function scanWorktrees(config: Config): Promise<Scan> {
  const candidates: Candidate[] = [];
  const skipped: string[] = [];

  for (const repo of config.repos) {
    for (const name of folderNames(repo.slots)) {
      const parsed = parseName(name, repo.rules);
      if (parsed) candidates.push({ repo, parsed });
      else skipped.push(join(repo.slots, name));
    }
  }

  const worktrees = await Promise.all(candidates.map(inspect));
  worktrees.sort(
    (first, second) => sortKey(first) - sortKey(second) || first.side.localeCompare(second.side),
  );
  return { worktrees, skipped };
}

/** Match by exact slug, folder name, slot number, or part of a slug. */
export function findWorktrees(worktrees: Worktree[], key: string): Worktree[] {
  return worktrees.filter(
    (worktree) =>
      worktree.slug === key ||
      worktree.name === key ||
      (!worktree.backlogged && String(worktree.slot) === key) ||
      worktree.slug.includes(key),
  );
}
