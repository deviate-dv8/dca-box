import { existsSync, globSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parse } from 'yaml';
import { z } from 'zod';
import type { Config } from './config.ts';
import type { Worktree } from './worktrees.ts';

/** slot number -> service name -> host ports, read from generated compose files. */
export type ComposePorts = Map<number, Map<string, string[]>>;

const portEntry = z.union([
  z.string(),
  z.looseObject({ published: z.union([z.string(), z.number()]).optional() }),
]);

const composeFile = z.looseObject({
  services: z
    .record(z.string(), z.looseObject({ ports: z.array(portEntry).optional() }))
    .optional(),
});

/** "3010:3000" and "127.0.0.1:3010:3000" both publish host port 3010. */
function hostPort(entry: z.infer<typeof portEntry>): string | undefined {
  if (typeof entry === 'string') return entry.split(':').at(-2);
  return entry.published === undefined ? undefined : String(entry.published);
}

/** Service names look like "api-feature3" or "pia-slot3-apps"; pull out the slot digit. */
function slotOfService(service: string): number | undefined {
  const match = /-(?:feature|slot)([1-9])\b/.exec(service);
  return match?.[1] ? Number(match[1]) : undefined;
}

function addService(
  found: ComposePorts,
  service: string,
  entries: z.infer<typeof portEntry>[],
): void {
  const slot = slotOfService(service);
  const ports = entries.map(hostPort).filter((port) => port !== undefined);
  if (slot === undefined || ports.length === 0) return;
  const services = found.get(slot) ?? new Map<string, string[]>();
  services.set(service, ports);
  found.set(slot, services);
}

export function readComposePorts(config: Config): ComposePorts {
  const found: ComposePorts = new Map();
  for (const pattern of config.compose) {
    for (const file of globSync(pattern, { cwd: config.root })) {
      const parsed = composeFile.parse(parse(readFileSync(join(config.root, file), 'utf8')));
      for (const [service, definition] of Object.entries(parsed.services ?? {})) {
        addService(found, service, definition.ports ?? []);
      }
    }
  }
  return found;
}

/** Ports from the slot's own JSON file (the keys listed under `ports-file:`). */
function portsFromSlotFile(config: Config, worktree: Worktree): string | null {
  if (!config.portsFile) return null;
  const file = join(worktree.path, config.portsFile.name);
  if (!existsSync(file)) return null;
  const values: unknown = JSON.parse(readFileSync(file, 'utf8'));
  const record = z.record(z.string(), z.unknown()).parse(values);
  const ports = config.portsFile.keys
    .map((key) => record[key])
    .filter((value) => typeof value === 'string' || typeof value === 'number');
  return ports.length > 0 ? ports.join('/') : null;
}

function portsFromCompose(compose: ComposePorts, worktree: Worktree): string | null {
  if (worktree.backlogged) return null;
  const services = compose.get(worktree.slot) ?? new Map<string, string[]>();
  const mine = [...services]
    .filter(([name]) => name.startsWith(`${worktree.side}-`))
    .flatMap(([, ports]) => ports);
  return mine.length > 0 ? mine.join('/') : null;
}

/** Ports for one worktree, or null if the stack has not generated them yet. */
export function portsFor(config: Config, compose: ComposePorts, worktree: Worktree): string | null {
  if (config.portsFile) return portsFromSlotFile(config, worktree);
  return portsFromCompose(compose, worktree);
}
