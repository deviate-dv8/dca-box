import { existsSync, globSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parse } from 'yaml';
import type { Config } from './config.ts';
import type { Worktree } from './worktrees.ts';

// slot -> service -> published host ports, read from the generated compose files.
export function readPorts(cfg: Config): Ports {
  const out: Ports = new Map();
  for (const pattern of cfg.compose) {
    for (const file of globSync(pattern, { cwd: cfg.root })) {
      const doc = parse(readFileSync(`${cfg.root}/${file}`, 'utf8'));
      for (const [svc, def] of Object.entries<any>(doc?.services ?? {})) {
        const m = /-(?:feature|slot)([1-9])\b/.exec(svc);
        if (!m || !Array.isArray(def?.ports)) continue;
        const slot = Number(m[1]);
        const host = def.ports
          .map((p: unknown) => (typeof p === 'string' ? p.split(':').slice(-2, -1)[0] : String((p as any)?.published ?? '')))
          .filter(Boolean) as string[];
        if (!host.length) continue;
        const bySvc = out.get(slot) ?? new Map<string, string[]>();
        bySvc.set(svc, host);
        out.set(slot, bySvc);
      }
    }
  }
  return out;
}

export type Ports = Map<number, Map<string, string[]>>;

// Ports for one worktree: its own ports file when configured, else the generated compose.
// null = not known yet (stack never generated / slot file missing).
export function portsFor(cfg: Config, compose: Ports, t: Worktree): string | null {
  if (cfg.portsFile) {
    const f = join(t.path, cfg.portsFile.name);
    if (!existsSync(f)) return null;
    const j = JSON.parse(readFileSync(f, 'utf8'));
    const vals = cfg.portsFile.keys.map((k) => j[k]).filter((v) => v !== undefined);
    return vals.length ? vals.join('/') : null;
  }
  const svcs = t.slot === null ? undefined : compose.get(t.slot);
  const mine = [...(svcs ?? [])].filter(([name]) => name.startsWith(t.side + '-')).flatMap(([, p]) => p);
  return mine.length ? mine.join('/') : null;
}
