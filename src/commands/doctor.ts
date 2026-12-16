import type { Config } from '../config.ts';
import { portsFor, readComposePorts, type ComposePorts } from '../ports.ts';
import { scanWorktrees, type Worktree } from '../worktrees.ts';

type ActiveWorktree = Extract<Worktree, { backlogged: false }>;

function warningIssues(worktrees: Worktree[]): string[] {
  return worktrees.flatMap((worktree) =>
    worktree.warnings.map((warning) => `${worktree.name}: ${warning}`),
  );
}

function backloggedIssues(worktrees: Worktree[]): string[] {
  return worktrees
    .filter((worktree) => worktree.backlogged)
    .map((worktree) => `${worktree.name}: backlogged, waiting to be removed`);
}

function duplicateSlotIssues(active: ActiveWorktree[]): string[] {
  const owner = new Map<string, string>();
  const issues: string[] = [];
  for (const worktree of active) {
    const key = `${worktree.side}:${String(worktree.slot)}`;
    const first = owner.get(key);
    if (first) {
      issues.push(
        `${worktree.side} slot ${String(worktree.slot)} claimed twice: ${first} and ${worktree.name}`,
      );
    }
    owner.set(key, worktree.name);
  }
  return issues;
}

function slugMismatchIssues(active: ActiveWorktree[]): string[] {
  const slugOfSlot = new Map<number, string>();
  const issues: string[] = [];
  for (const worktree of active) {
    const other = slugOfSlot.get(worktree.slot);
    if (other && other !== worktree.slug) {
      issues.push(
        `slot ${String(worktree.slot)}: sides disagree on the slug (${other} vs ${worktree.slug})`,
      );
    }
    slugOfSlot.set(worktree.slot, worktree.slug);
  }
  return issues;
}

function missingPairIssues(active: ActiveWorktree[]): string[] {
  return active
    .filter((worktree) => worktree.parts.pair === 'paired')
    .filter(
      (worktree) =>
        !active.some((other) => other.side !== worktree.side && other.slot === worktree.slot),
    )
    .map(
      (worktree) => `${worktree.name}: paired, but slot ${String(worktree.slot)} has no other side`,
    );
}

function missingPortIssues(
  config: Config,
  compose: ComposePorts,
  active: ActiveWorktree[],
): string[] {
  if (config.compose.length === 0 && !config.portsFile) return [];
  return active
    .filter((worktree) => portsFor(config, compose, worktree) === null)
    .map((worktree) => `${worktree.name}: no ports known yet (bring the stack up first)`);
}

export async function doctor(config: Config): Promise<void> {
  const { worktrees, skipped } = await scanWorktrees(config);
  const active = worktrees.filter((worktree): worktree is ActiveWorktree => !worktree.backlogged);
  const compose = readComposePorts(config);

  const issues = [
    ...skipped.map((path) => `unrecognised folder name (ignored): ${path}`),
    ...warningIssues(worktrees),
    ...backloggedIssues(worktrees),
    ...duplicateSlotIssues(active),
    ...slugMismatchIssues(active),
    ...missingPairIssues(active),
    ...missingPortIssues(config, compose, active),
  ];

  console.log(issues.length > 0 ? issues.map((issue) => `! ${issue}`).join('\n') : 'ok');
  if (issues.length > 0) process.exitCode = 1;
}
