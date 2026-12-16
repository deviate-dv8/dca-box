import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseConfig } from './config.ts';
import { UserError } from './errors.ts';

const VALID = `
repos:
  app:
    anchor: repos/app/main
    base: origin/main
suffix:
  app:
    - part: pair
      none: main-api
      slot: paired
`;

test('a valid config resolves paths and defaults the slots folder', () => {
  const config = parseConfig(VALID, '/work');
  const repo = config.repos.at(0);
  assert.ok(repo);
  assert.equal(repo.anchor, '/work/repos/app/main');
  assert.equal(repo.slots, '/work/repos/app/feature');
  assert.equal(repo.rules.length, 1);
  assert.deepEqual(config.compose, []);
});

test('a missing base branch is reported with its location', () => {
  const source = 'repos:\n  app:\n    anchor: x\n';
  assert.throws(
    () => parseConfig(source, '/work'),
    (error) => error instanceof UserError && error.message.includes('base'),
  );
});

test('an unknown key (usually a typo) is rejected', () => {
  const source = `${VALID}\nports_file: {}\n`;
  assert.throws(() => parseConfig(source, '/work'), UserError);
});
