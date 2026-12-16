import type { Config } from '../config.ts';
import { portsFor, readComposePorts, type ComposePorts } from '../ports.ts';
import { findWorktrees, scanWorktrees, type Worktree } from '../worktrees.ts';

export interface LsOptions {
  json: boolean;
  /** Only show slots matching this slug or slot number. */
  filter?: string;
}

interface Row {
  slot: number | null;
  side: string;
  slug: string;
  name: string;
  backlogged: boolean;
  attach: Record<string, string>;
  ports: string;
  branch: string;
  dirty: number;
  ahead: number;
  behind: number;
  last: string;
  path: string;
}

function toRow(config: Config, compose: ComposePorts, worktree: Worktree): Row {
  return {
    slot: worktree.backlogged ? null : worktree.slot,
    side: worktree.side,
    slug: worktree.slug,
    name: worktree.name,
    backlogged: worktree.backlogged,
    attach: worktree.backlogged ? {} : worktree.parts,
    ports: portsFor(config, compose, worktree) ?? 'pending',
    branch: worktree.branch,
    dirty: worktree.dirty,
    ahead: worktree.ahead,
    behind: worktree.behind,
    last: worktree.last,
    path: worktree.path,
  };
}

function describeState(row: Row): string {
  const bits = [row.dirty > 0 ? `${String(row.dirty)} dirty` : 'clean'];
  if (row.ahead > 0) bits.push(`${String(row.ahead)} ahead`);
  if (row.behind > 0) bits.push(`${String(row.behind)} behind`);
  if (row.last) bits.push(row.last);
  return bits.join(', ');
}

function describeAttach(row: Row): string {
  const pairs = Object.entries(row.attach).map(([part, meaning]) => `${part}:${meaning}`);
  return pairs.length > 0 ? pairs.join(' ') : '-';
}

function formatTable(header: string[], lines: string[][]): string {
  const widths = header.map((title, column) =>
    Math.max(title.length, ...lines.map((line) => line[column]?.length ?? 0)),
  );
  return [header, ...lines]
    .map((line) =>
      line
        .map((cell, column) => cell.padEnd(widths[column] ?? 0))
        .join('  ')
        .trimEnd(),
    )
    .join('\n');
}

export async function ls(config: Config, options: LsOptions): Promise<void> {
  const { worktrees } = await scanWorktrees(config);
  const shown = options.filter ? findWorktrees(worktrees, options.filter) : worktrees;
  const compose = readComposePorts(config);
  const rows = shown.map((worktree) => toRow(config, compose, worktree));

  if (options.json) {
    console.log(JSON.stringify(rows, null, 2));
    return;
  }
  if (rows.length === 0) {
    console.log('no slots');
    return;
  }
  const lines = rows.map((row) => [
    row.slot === null ? 'X' : String(row.slot),
    row.side,
    row.slug,
    describeAttach(row),
    row.ports,
    describeState(row),
  ]);
  console.log(formatTable(['SLOT', 'SIDE', 'SLUG', 'ATTACH', 'PORTS', 'STATE'], lines));
}
