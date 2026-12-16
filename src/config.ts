import { existsSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { parse } from 'yaml';
import { z } from 'zod';
import { UserError } from './errors.ts';
import { configFileSchema, type Rule } from './schema.ts';

export interface Repo {
  /** "app", "api", ... - the key under `repos:` in dca.yaml. */
  side: string;
  /** Worktree that tracks the base branch; new slots are created from it. */
  anchor: string;
  /** Folder holding the slot worktrees. */
  slots: string;
  base: string;
  rules: Rule[];
}

interface PortsFile {
  name: string;
  keys: string[];
}

export interface Config {
  root: string;
  repos: Repo[];
  compose: string[];
  portsFile: PortsFile | undefined;
  commands: Record<string, string>;
}

const CONFIG_NAME = 'dca.yaml';

function expandHome(path: string): string {
  return path.startsWith('~/') ? join(homedir(), path.slice(2)) : path;
}

/** Walk up from `start` until a dca.yaml is found. */
function findConfigFile(start: string): string {
  let dir = resolve(start);
  while (!existsSync(join(dir, CONFIG_NAME))) {
    const parent = dirname(dir);
    if (parent === dir) {
      throw new UserError(`no ${CONFIG_NAME} found above ${start} (or pass --config <file>)`);
    }
    dir = parent;
  }
  return join(dir, CONFIG_NAME);
}

/** Turn the text of a dca.yaml into a validated Config. `configDir` anchors relative paths. */
export function parseConfig(source: string, configDir: string): Config {
  const result = configFileSchema.safeParse(parse(source));
  if (!result.success) {
    throw new UserError(`invalid ${CONFIG_NAME}:\n${z.prettifyError(result.error)}`);
  }
  const file = result.data;
  const root = resolve(configDir, expandHome(file.root));

  const repos = Object.entries(file.repos).map(([side, repo]): Repo => {
    const anchor = resolve(root, repo.anchor);
    return {
      side,
      anchor,
      slots: resolve(root, repo.slots ?? join(dirname(anchor), 'feature')),
      base: repo.base,
      rules: file.suffix[side] ?? [],
    };
  });

  return {
    root,
    repos,
    compose: file.compose,
    portsFile: file['ports-file'],
    commands: file.commands,
  };
}

export function loadConfig(explicitPath?: string): Config {
  const file = explicitPath ? resolve(explicitPath) : findConfigFile(process.cwd());
  if (!existsSync(file)) throw new UserError(`config file not found: ${file}`);
  return parseConfig(readFileSync(file, 'utf8'), dirname(file));
}
