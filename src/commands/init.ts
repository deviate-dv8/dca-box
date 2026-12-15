import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, relative, resolve } from 'node:path';

const SKIP = new Set(['node_modules', '.git', '.next', 'dist']);
const ANCHORS = ['main', 'dev'];

// Find <anchor>/ + feature/ sibling pairs up to 4 levels below root.
function findRepos(root: string, depth = 0, found: string[] = []): string[] {
  if (depth > 4) return found;
  for (const e of readdirSync(root, { withFileTypes: true })) {
    if (!e.isDirectory() || SKIP.has(e.name) || e.name.startsWith('.')) continue;
    const dir = join(root, e.name);
    if (existsSync(join(dir, 'feature')) && ANCHORS.some((a) => existsSync(join(dir, a)))) found.push(dir);
    else findRepos(dir, depth + 1, found);
  }
  return found;
}

function upstream(anchor: string): string {
  try {
    return execFileSync('git', ['-C', anchor, 'rev-parse', '--abbrev-ref', '@{u}'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
  } catch {
    return `origin/${basename(anchor)}`;
  }
}

function suffixDepth(feature: string): number {
  let depth = 0;
  for (const e of readdirSync(feature, { withFileTypes: true })) {
    if (!e.isDirectory()) continue;
    if (/^[1-9]-.+-\d-\d$/.test(e.name)) depth = Math.max(depth, 2);
    else if (/^[1-9]-.+-\d$/.test(e.name)) depth = Math.max(depth, 1);
  }
  return depth;
}

export function init(root: string, print: boolean, force: boolean): number {
  root = resolve(root);
  const out = join(root, 'dca.yaml');
  if (!print && existsSync(out) && !force) return void console.error(`${out} exists (use --force or --print)`), 1;

  const repos = findRepos(root).map((dir) => {
    const anchors = ANCHORS.filter((a) => existsSync(join(dir, a)));
    return { dir, anchor: anchors[0]!, alt: anchors.slice(1), side: basename(dir).split('-').pop()!, depth: suffixDepth(join(dir, 'feature')) };
  });
  if (!repos.length) return void console.error(`no <repo>/{main|dev} + <repo>/feature found under ${root}`), 1;

  const lines = ['# Drafted by `dca init` from the folders on disk. Check the suffix rules below.', 'root: .', '', 'repos:'];
  for (const r of repos) {
    lines.push(`  ${r.side}:`, `    anchor: ${relative(root, join(r.dir, r.anchor))}`);
    if (r.alt.length) lines.push(`    # also found: ${r.alt.join(', ')} - pick the one that tracks your base branch`);
    lines.push(`    base: ${upstream(join(r.dir, r.anchor))}`);
  }
  lines.push('', 'suffix:');
  const hasPair = repos.length > 1;
  for (const r of repos) {
    if (!r.depth && !(hasPair && r.side === 'app')) continue;
    lines.push(`  ${r.side}:`);
    if (r.side === 'app' && hasPair) lines.push('    - part: pair', '      none: main-api', '      slot: paired');
    else lines.push('    - part: db', '      none: shared', '      zero: shared', '      slot: own', '      # make-own: <script that clones the db> {slug}');
    if (r.depth >= 2) lines.push('    - part: redis', '      any: own');
  }
  lines.push('', '# Scripts dca calls ({slug} {side} are filled in):', 'commands:', '  # new: ./scripts/new-feature-worktree.sh {slug} {side}', '  # rm: ./scripts/rm-feature-worktree.sh {slug}', '  # backlog: ./scripts/backlog-feature-worktree.sh {slug}', '');
  const text = lines.join('\n');
  if (print) console.log(text);
  else (writeFileSync(out, text), console.log(`wrote ${out}`));
  return 0;
}
