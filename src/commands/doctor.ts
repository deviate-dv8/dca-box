import type { Config } from '../config.ts';
import { portsFor, readPorts } from '../ports.ts';
import { scan } from '../worktrees.ts';

export function doctor(cfg: Config): number {
  const { trees, skipped } = scan(cfg);
  const compose = readPorts(cfg);
  const issues: string[] = [];

  for (const p of skipped) issues.push(`unrecognised folder name (ignored): ${p}`);
  const seen = new Map<string, string>();
  const slugBySlot = new Map<number, string>();
  for (const t of trees) {
    for (const w of t.warnings) issues.push(`${t.name}: ${w}`);
    if (t.backlogged) {
      issues.push(`${t.name}: backlogged, waiting for removal on the next up`);
      continue;
    }
    const key = `${t.side}:${t.slot}`;
    if (seen.has(key)) issues.push(`${t.side} slot ${t.slot} claimed twice: ${seen.get(key)} and ${t.name}`);
    seen.set(key, t.name);
    const other = slugBySlot.get(t.slot!);
    if (other && other !== t.slug) issues.push(`slot ${t.slot}: app/api disagree on slug (${other} vs ${t.slug})`);
    slugBySlot.set(t.slot!, t.slug);
    if (t.parts.pair === 'paired' && !trees.some((o) => o.side !== t.side && o.slot === t.slot))
      issues.push(`${t.name}: paired but no other side exists in slot ${t.slot}`);
    if ((cfg.compose.length || cfg.portsFile) && portsFor(cfg, compose, t) === null)
      issues.push(`${t.name}: no ports known yet (stack has not generated them; run its up/reload)`);
  }
  console.log(issues.length ? issues.map((i) => `! ${i}`).join('\n') : 'ok');
  return issues.length ? 1 : 0;
}
