import type { Config } from '../config.ts';
import { portsFor, readPorts } from '../ports.ts';
import { find, scan } from '../worktrees.ts';

export function ls(cfg: Config, json: boolean, filter?: string): void {
  const all = scan(cfg).trees;
  const trees = filter ? find(all, filter) : all;
  const compose = readPorts(cfg);
  const rows = trees.map((t) => ({
    slot: t.slot,
    side: t.side,
    slug: t.slug,
    name: t.name,
    backlogged: t.backlogged,
    attach: t.parts,
    ports: portsFor(cfg, compose, t) ?? 'pending',
    branch: t.branch,
    dirty: t.dirty,
    ahead: t.ahead,
    behind: t.behind,
    last: t.last,
    path: t.path,
  }));
  if (json) return void console.log(JSON.stringify(rows, null, 2));
  if (!rows.length) return void console.log('no slots');
  const state = (r: (typeof rows)[number]) =>
    [r.dirty ? `${r.dirty} dirty` : 'clean', r.ahead && `${r.ahead} ahead`, r.behind && `${r.behind} behind`, r.last]
      .filter(Boolean)
      .join(', ');
  const table = rows.map((r) => [
    r.backlogged ? 'X' : String(r.slot),
    r.side,
    r.slug,
    Object.entries(r.attach).map(([k, v]) => `${k}:${v}`).join(' ') || '-',
    r.ports,
    state(r),
  ]);
  const head = ['SLOT', 'SIDE', 'SLUG', 'ATTACH', 'PORTS', 'STATE'];
  const w = head.map((h, i) => Math.max(h.length, ...table.map((r) => r[i]!.length)));
  for (const r of [head, ...table]) console.log(r.map((c, i) => c.padEnd(w[i]!)).join('  ').trimEnd());
}
