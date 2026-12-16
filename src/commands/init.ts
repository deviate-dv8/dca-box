import { existsSync, readdirSync, writeFileSync } from 'node:fs';
import { basename, join, relative, resolve } from 'node:path';
import { simpleGit } from 'simple-git';
import { UserError } from '../errors.ts';

/** `dca init` drafts a dca.yaml by looking at the folders already on disk. */

const IGNORED_FOLDERS = new Set(['node_modules', 'dist', '.git', '.next']);
const ANCHOR_NAMES = ['main', 'dev'];
const MAX_SEARCH_DEPTH = 4;

export interface InitOptions {
  /** Print the draft instead of writing dca.yaml. */
  print: boolean;
  /** Overwrite an existing dca.yaml. */
  force: boolean;
}

interface FoundRepo {
  dir: string;
  /** Folder name of the anchor, e.g. "main". */
  anchor: string;
  /** Other anchor-like folders next to it, worth a comment in the draft. */
  alternatives: string[];
  /** "app" for a folder called zsign-app, and so on. */
  side: string;
  /** How many trailing digits existing slot names carry: 0, 1 or 2. */
  suffixDigits: 0 | 1 | 2;
}

/** A repo folder has `feature/` (the slots) next to an anchor folder such as `main/`. */
function isRepoDir(dir: string): boolean {
  return (
    existsSync(join(dir, 'feature')) && ANCHOR_NAMES.some((name) => existsSync(join(dir, name)))
  );
}

function findRepoDirs(directory: string, depth = 0): string[] {
  if (depth > MAX_SEARCH_DEPTH) return [];
  const children = readdirSync(directory, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .filter((entry) => !IGNORED_FOLDERS.has(entry.name) && !entry.name.startsWith('.'))
    .map((entry) => join(directory, entry.name));
  return children.flatMap((child) => (isRepoDir(child) ? [child] : findRepoDirs(child, depth + 1)));
}

function countSuffixDigits(featureDir: string): 0 | 1 | 2 {
  const names = readdirSync(featureDir);
  if (names.some((name) => /^[1-9]-.+-\d-\d$/.test(name))) return 2;
  if (names.some((name) => /^[1-9]-.+-\d$/.test(name))) return 1;
  return 0;
}

function describeRepo(dir: string): FoundRepo {
  const anchors = ANCHOR_NAMES.filter((name) => existsSync(join(dir, name)));
  return {
    dir,
    anchor: anchors[0] ?? 'main',
    alternatives: anchors.slice(1),
    side: basename(dir).split('-').pop() ?? basename(dir),
    suffixDigits: countSuffixDigits(join(dir, 'feature')),
  };
}

/** The branch the anchor tracks, e.g. "origin/staging". Falls back to origin/<anchor>. */
async function baseBranch(repo: FoundRepo): Promise<string> {
  try {
    return (await simpleGit(join(repo.dir, repo.anchor)).revparse(['--abbrev-ref', '@{u}'])).trim();
  } catch {
    return `origin/${repo.anchor}`; // the anchor has no upstream configured
  }
}

function suffixLines(repo: FoundRepo, hasPairedSides: boolean): string[] {
  const lines: string[] = [];
  if (repo.side === 'app' && hasPairedSides) {
    lines.push('    - part: pair', '      none: main-api', '      slot: paired');
  } else if (repo.suffixDigits > 0) {
    lines.push(
      '    - part: db',
      '      none: shared',
      '      zero: shared',
      '      slot: own',
      '      # make-own: <script that clones the database> {slug}',
    );
  }
  if (repo.suffixDigits === 2) lines.push('    - part: redis', '      any: own');
  return lines;
}

async function repoLines(repo: FoundRepo, root: string): Promise<string[]> {
  const lines = [`  ${repo.side}:`, `    anchor: ${relative(root, join(repo.dir, repo.anchor))}`];
  if (repo.alternatives.length > 0) {
    lines.push(
      `    # also found: ${repo.alternatives.join(', ')} - use the one that tracks your base branch`,
    );
  }
  lines.push(`    base: ${await baseBranch(repo)}`);
  return lines;
}

async function renderConfig(repos: FoundRepo[], root: string): Promise<string> {
  const hasPairedSides = repos.length > 1;
  const repoBlocks = await Promise.all(repos.map((repo) => repoLines(repo, root)));
  const suffixBlocks = repos.flatMap((repo) => {
    const lines = suffixLines(repo, hasPairedSides);
    return lines.length > 0 ? [`  ${repo.side}:`, ...lines] : [];
  });

  return [
    '# Drafted by `dca init` from the folders on disk. Check the suffix rules below.',
    'root: .',
    '',
    'repos:',
    ...repoBlocks.flat(),
    '',
    'suffix:',
    ...suffixBlocks,
    '',
    '# Scripts dca runs ({slug} and {side} are filled in):',
    'commands:',
    '  # new: ./scripts/new-worktree.sh {slug} {side}',
    '  # rm: ./scripts/rm-worktree.sh {slug}',
    '  # backlog: ./scripts/backlog-worktree.sh {slug}',
    '',
  ].join('\n');
}

export async function init(directory: string, options: InitOptions): Promise<void> {
  const root = resolve(directory);
  const target = join(root, 'dca.yaml');
  if (!options.print && existsSync(target) && !options.force) {
    throw new UserError(`${target} exists (use --force to overwrite, or --print)`);
  }

  const repos = findRepoDirs(root).map(describeRepo);
  if (repos.length === 0) {
    throw new UserError(`no <repo>/main (or dev) next to <repo>/feature found under ${root}`);
  }

  const draft = await renderConfig(repos, root);
  if (options.print) {
    console.log(draft);
    return;
  }
  writeFileSync(target, draft);
  console.log(`wrote ${target}`);
}
