import { existsSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { parse } from 'yaml';
import type { Rule } from './rules.ts';

export interface Repo {
  side: string;
  anchor: string;
  slots: string;
  base: string;
  rules: Rule[];
}

export interface PortsFile {
  name: string;
  keys: string[];
}

export interface Config {
  root: string;
  repos: Repo[];
  compose: string[];
  portsFile?: PortsFile;
  commands: Record<string, string>;
}

const FILE = 'dca.yaml';

function expand(p: string): string {
  return p.startsWith('~/') ? join(homedir(), p.slice(2)) : p;
}

function findConfig(start: string): string {
  for (let dir = resolve(start); ; dir = dirname(dir)) {
    const f = join(dir, FILE);
    if (existsSync(f)) return f;
    if (dirname(dir) === dir) throw new Error(`no ${FILE} found above ${start} (or pass --config <file>)`);
  }
}

export function loadConfig(explicit?: string, cwd = process.cwd()): Config {
  const file = explicit ? resolve(explicit) : findConfig(cwd);
  const raw = parse(readFileSync(file, 'utf8')) ?? {};
  const root = resolve(dirname(file), expand(raw.root ?? '.'));
  if (!raw.repos || typeof raw.repos !== 'object') throw new Error(`${file}: missing "repos"`);

  const repos: Repo[] = Object.entries<any>(raw.repos).map(([side, r]) => {
    if (!r?.anchor || !r?.base) throw new Error(`${file}: repos.${side} needs "anchor" and "base"`);
    const anchor = resolve(root, r.anchor);
    const rules: Rule[] = raw.suffix?.[side] ?? [];
    for (const rule of rules) if (!rule.part) throw new Error(`${file}: suffix.${side} rule missing "part"`);
    return { side, anchor, slots: resolve(root, r.slots ?? join(dirname(anchor), 'feature')), base: r.base, rules };
  });
  const pf = raw['ports-file'];
  if (pf && (!pf.name || !Array.isArray(pf.keys))) throw new Error(`${file}: ports-file needs "name" and "keys"`);
  return { root, repos, compose: raw.compose ?? [], portsFile: pf, commands: raw.commands ?? {} };
}
