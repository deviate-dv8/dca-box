#!/usr/bin/env node
import { readFileSync } from 'node:fs';
import { Argument, Command } from 'commander';
import { doctor } from './commands/doctor.ts';
import { init } from './commands/init.ts';
import { ls } from './commands/ls.ts';
import { peek } from './commands/peek.ts';
import { backlogSlot, createSlot, makeDbOwn, removeSlot, type Side } from './commands/scripts.ts';
import { loadConfig, type Config } from './config.ts';
import { UserError } from './errors.ts';

const program = new Command('dca')
  .description('List, inspect, create and remove numbered git worktree slots.')
  .option('-c, --config <file>', 'path to dca.yaml (default: nearest one above the current folder)')
  .showHelpAfterError();

/** Load dca.yaml when a command runs (not at startup, so --help and init work without one). */
function config(): Config {
  const options = program.opts<{ config?: string }>();
  return loadConfig(options.config ?? process.env.DCA_CONFIG);
}

program
  .command('init')
  .description('draft a dca.yaml from the folders on disk')
  .argument('[dir]', 'workspace folder to look in', '.')
  .option('--print', 'show the draft without writing it')
  .option('--force', 'overwrite an existing dca.yaml')
  .action(async (dir: string, options: { print?: boolean; force?: boolean }) => {
    await init(dir, { print: options.print ?? false, force: options.force ?? false });
  });

program
  .command('ls')
  .description('list slots with their attachments, ports and git state')
  .option('--json', 'machine-readable output')
  .action(async (options: { json?: boolean }) => {
    await ls(config(), { json: options.json ?? false });
  });

program
  .command('peek')
  .description('show what changed in a slot')
  .argument('<slot>', 'slug, folder name or slot number')
  .option('--log', 'also show the last 10 commits')
  .action(async (slot: string, options: { log?: boolean }) => {
    await peek(config(), slot, options.log ?? false);
  });

program
  .command('doctor')
  .description('check folders against the suffix rules and generated ports')
  .action(async () => {
    await doctor(config());
  });

program
  .command('new')
  .description('create a slot (runs commands.new from dca.yaml)')
  .argument('<slug>', 'kebab-case name, must not end in -<digit>')
  .addArgument(
    new Argument('[side]', 'which side(s) to create')
      .choices(['app', 'api', 'both'])
      .default('both'),
  )
  .option('--json', 'machine-readable output')
  .action(async (slug: string, side: Side, options: { json?: boolean }) => {
    await createSlot(config(), slug, side, options.json ?? false);
  });

program
  .command('rm')
  .description('remove a slot now (runs commands.rm)')
  .argument('<slug>')
  .option('--force', 'remove even with uncommitted changes')
  .action((slug: string, options: { force?: boolean }) => {
    removeSlot(config(), slug, options.force ?? false);
  });

program
  .command('backlog')
  .description('queue a slot for removal (runs commands.backlog)')
  .argument('<slug>')
  .action((slug: string) => {
    backlogSlot(config(), slug);
  });

program
  .command('db')
  .description('give a slot its own database (runs the db rule make-own script)')
  .argument('<slug>')
  .addArgument(new Argument('<mode>').choices(['own']))
  .action(async (slug: string) => {
    await makeDbOwn(config(), slug);
  });

const packageJson = JSON.parse(
  readFileSync(new URL('../package.json', import.meta.url), 'utf8'),
) as {
  version: string;
};
program.version(packageJson.version);

try {
  await program.parseAsync();
} catch (error) {
  if (!(error instanceof Error)) throw error;
  console.error(`dca: ${error.message}`);
  process.exitCode = error instanceof UserError ? error.exitCode : 1;
}
