import { spawnSync } from 'node:child_process';
import type { Config } from '../config.ts';
import { UserError } from '../errors.ts';
import { findWorktrees, scanWorktrees } from '../worktrees.ts';
import { ls } from './ls.ts';

/** Commands that run the project's own scripts, as listed under `commands:` in dca.yaml. */

const SLUG_PATTERN = /^[a-z0-9]([a-z0-9-]*[a-z0-9])?$/;

export type Side = 'app' | 'api' | 'both';

function requireSlug(slug: string): void {
  if (!SLUG_PATTERN.test(slug)) {
    throw new UserError(`slug must be lowercase kebab-case (letters, digits, dashes): ${slug}`);
  }
}

/** Fill {slug}, {side} into a command template and run it from the workspace root. */
function runTemplate(
  config: Config,
  template: string,
  values: Record<string, string>,
  extra: string[] = [],
): void {
  const words = template
    .split(/\s+/)
    .map((word) => word.replace(/\{(\w+)\}/g, (_match, key: string) => values[key] ?? ''));
  const [program, ...args] = words.filter(Boolean);
  if (!program) throw new UserError(`empty command: "${template}"`);

  const result = spawnSync(program, [...args, ...extra], { cwd: config.root, stdio: 'inherit' });
  if (result.status !== 0) {
    throw new UserError(
      `"${template}" failed (exit ${String(result.status ?? 'signal')})`,
      result.status ?? 1,
    );
  }
}

function runNamed(
  config: Config,
  name: string,
  values: Record<string, string>,
  extra: string[] = [],
): void {
  const template = config.commands[name];
  if (!template) throw new UserError(`dca.yaml has no commands.${name}`);
  runTemplate(config, template, values, extra);
}

export async function createSlot(
  config: Config,
  slug: string,
  side: Side,
  json: boolean,
): Promise<void> {
  requireSlug(slug);
  runNamed(config, 'new', { slug, side });
  await ls(config, { json, filter: slug });
}

export function removeSlot(config: Config, slug: string, force: boolean): void {
  requireSlug(slug);
  runNamed(config, 'rm', { slug }, force ? ['--force'] : []);
}

export function backlogSlot(config: Config, slug: string): void {
  requireSlug(slug);
  runNamed(config, 'backlog', { slug });
}

/** Give a slot its own database by running the `make-own` script of the project's db rule. */
export async function makeDbOwn(config: Config, slug: string): Promise<void> {
  requireSlug(slug);
  const { worktrees } = await scanWorktrees(config);
  const slot = findWorktrees(worktrees, slug).find(
    (candidate) => !candidate.backlogged && 'db' in candidate.parts,
  );
  if (!slot || slot.backlogged) throw new UserError(`no slot with a db rule matches "${slug}"`);
  if (slot.parts.db === 'own') {
    console.log(`${slot.name}: db is already own`);
    return;
  }

  const makeOwn = config.repos.flatMap((repo) => repo.rules).find((rule) => rule.part === 'db')?.[
    'make-own'
  ];
  if (!makeOwn) throw new UserError('the db suffix rule has no make-own script');
  runTemplate(config, makeOwn, { slug: slot.slug });
}
