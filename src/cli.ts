#!/usr/bin/env node
import { parseArgs } from 'node:util';
import { doctor } from './commands/doctor.ts';
import { ls } from './commands/ls.ts';
import { peek } from './commands/peek.ts';
import { backlog, create, db, remove } from './commands/delegate.ts';
import { init } from './commands/init.ts';
import { loadConfig } from './config.ts';

const USAGE = `dca <command> [--config <file>] [--json]
  init [dir]         draft a dca.yaml from the folders on disk (--print, --force)
  ls                 slots, attachments, ports, git state
  peek <slug|slot>   status + diff stat of a slot (--log for commits)
  doctor             check folders against the suffix rules and generated compose
  new <slug> [app|api|both]   create a slot (runs commands.new)
  rm <slug> [--force]         remove a slot now (runs commands.rm)
  backlog <slug>              queue a slot for removal (runs commands.backlog)
  db <slug> own               give a slot its own database (suffix rule make-own)`;

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: { config: { type: 'string', short: 'c' }, json: { type: 'boolean' }, log: { type: 'boolean' }, force: { type: 'boolean' }, print: { type: 'boolean' } },
});
const [cmd, arg, arg2] = positionals;

try {
  if (!cmd || cmd === 'help') {
    console.log(USAGE);
  } else if (cmd === 'init') {
    process.exitCode = init(arg ?? process.cwd(), !!values.print, !!values.force);
  } else {
    const cfg = loadConfig(values.config ?? process.env.DCA_CONFIG);
    if (cmd === 'ls') ls(cfg, !!values.json);
    else if (cmd === 'peek') process.exitCode = arg ? peek(cfg, arg, !!values.log) : (console.error('peek needs a slug or slot'), 2);
    else if (cmd === 'doctor') process.exitCode = doctor(cfg);
    else if (cmd === 'new') process.exitCode = create(cfg, arg, arg2, !!values.json);
    else if (cmd === 'rm') process.exitCode = remove(cfg, arg, !!values.force);
    else if (cmd === 'backlog') process.exitCode = backlog(cfg, arg);
    else if (cmd === 'db') process.exitCode = db(cfg, arg, arg2);
    else (console.error(`unknown command: ${cmd}\n${USAGE}`), (process.exitCode = 2));
  }
} catch (e) {
  console.error(`dca: ${(e as Error).message}`);
  process.exitCode = 1;
}
