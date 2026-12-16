# dca-box

`dca` lists, inspects, creates and removes numbered git worktrees ("slots") for parallel work,
driven by a short `dca.yaml`. It reads the slot convention from folder names and delegates
writes to your own scripts.

```bash
npx dca-box init      # draft dca.yaml from the folders on disk (--print to preview)
npx dca-box ls        # slots, attachments, ports, git state (--json for agents)
npx dca-box peek 3    # status + diff stat of slot 3 (--log for commits)
npx dca-box doctor    # check folders against the suffix rules
npx dca-box new <slug> [app|api|both]
npx dca-box rm <slug> [--force]
```

Folder names are `N-<slug>[-<a>[-<b>]]`, N = slot digit 1-9. What each suffix means
(shared vs own database, pairing, ...) is declared under `suffix:` in `dca.yaml`;
see `dca.example.yaml`. Requires Node 22.18+.

## Development

```bash
npm run check   # typecheck + lint + format check + tests; CI runs the same
npm run format  # apply Prettier
```

The lint rules (see `eslint.config.js`) are there to keep the code easy to read: small functions, no
comma-operator tricks, no `any` or `!`, and exhaustive `switch` statements. A change that fails
`npm run check` is not finished.

MIT
