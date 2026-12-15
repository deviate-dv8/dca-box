import { spawnSync } from 'node:child_process';
import type { Config } from '../config.ts';
import { ls } from './ls.ts';
import { find, scan } from '../worktrees.ts';

// Run a project script from the config's `commands:` table. Whitespace-split, no shell.
function run(cfg: Config, name: string, vars: Record<string, string>, extra: string[] = []): number {
  const tpl = cfg.commands[name];
  if (!tpl) return void console.error(`config has no commands.${name}`), 2;
  const argv = tpl.split(/\s+/).map((w) => w.replace(/\{(\w+)\}/g, (_, k) => vars[k] ?? ''));
  const args = [...argv.slice(1).filter(Boolean), ...extra];
  const r = spawnSync(argv[0]!, args, { cwd: cfg.root, stdio: 'inherit' });
  return r.status ?? 1;
}

const SLUG = /^[a-z0-9]([a-z0-9-]*[a-z0-9])?$/;

function checkSlug(slug: string | undefined): string | null {
  if (!slug) return void console.error('slug required'), null;
  if (!SLUG.test(slug)) return void console.error(`slug must be lowercase kebab-case: ${slug}`), null;
  return slug;
}

export function create(cfg: Config, slug: string | undefined, side = 'both', json = false): number {
  if (!checkSlug(slug)) return 2;
  if (!['app', 'api', 'both'].includes(side)) return void console.error(`side must be app|api|both: ${side}`), 2;
  const code = run(cfg, 'new', { slug: slug!, side });
  if (code === 0) ls(cfg, json, slug);
  return code;
}

export function remove(cfg: Config, slug: string | undefined, force: boolean): number {
  if (!checkSlug(slug)) return 2;
  return run(cfg, 'rm', { slug: slug! }, force ? ['--force'] : []);
}

export function backlog(cfg: Config, slug: string | undefined): number {
  if (!checkSlug(slug)) return 2;
  return run(cfg, 'backlog', { slug: slug! });
}

// dca db <slug> own: run the project's own-database script (from the suffix rule's make-own).
export function db(cfg: Config, slug: string | undefined, mode: string | undefined): number {
  if (!checkSlug(slug)) return 2;
  if (mode !== 'own') return void console.error('usage: dca db <slug> own'), 2;
  const t = find(scan(cfg).trees, slug!).find((x) => x.parts.db !== undefined);
  if (!t) return void console.error(`no slot with a db rule matches "${slug}"`), 1;
  if (t.parts.db === 'own') return void console.log(`${t.name}: db already own`), 0;
  const make = cfg.repos.flatMap((r) => r.rules).find((r) => r.part === 'db')?.['make-own'];
  if (!make) return void console.error('suffix rule db has no make-own'), 2;
  return run({ ...cfg, commands: { x: make } }, 'x', { slug: t.slug });
}
