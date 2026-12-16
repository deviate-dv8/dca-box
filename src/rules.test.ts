import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseName } from './rules.ts';
import type { Rule } from './schema.ts';

const apiRules: Rule[] = [
  { part: 'db', none: 'shared', zero: 'shared', slot: 'own' },
  { part: 'redis', any: 'own' },
];
const appRules: Rule[] = [{ part: 'pair', none: 'main-api', slot: 'paired' }];

function parseActive(name: string, rules: Rule[]) {
  const parsed = parseName(name, rules);
  assert.ok(parsed && !parsed.backlogged, `${name} should parse as an active slot`);
  return parsed;
}

test('a plain api slot shares db and has no redis rule match', () => {
  const parsed = parseActive('2-qa-observability', apiRules);
  assert.equal(parsed.slot, 2);
  assert.equal(parsed.slug, 'qa-observability');
  assert.deepEqual(parsed.parts, { db: 'shared', redis: 'unset' });
});

test('nested -D-R gives an own db and an own redis', () => {
  const parsed = parseActive('9-qa-runner-9-9', apiRules);
  assert.equal(parsed.slug, 'qa-runner');
  assert.deepEqual(parsed.parts, { db: 'own', redis: 'own' });
});

test('redis digit 0 is still a private redis', () => {
  assert.equal(parseActive('1-foo-0-0', apiRules).parts.redis, 'own');
});

test('a db digit that differs from the slot warns but still means own', () => {
  const parsed = parseActive('2-foo-5', apiRules);
  assert.equal(parsed.parts.db, 'own');
  assert.deepEqual(parsed.warnings, ['db digit 5 != slot 2']);
});

test('app pairing', () => {
  assert.equal(parseActive('1-commonforms-ai-fields-1', appRules).parts.pair, 'paired');
  assert.equal(parseActive('1-commonforms-ai-fields', appRules).parts.pair, 'main-api');
});

test('backlogged names have no slot', () => {
  const parsed = parseName('X-3-foo', apiRules);
  assert.equal(parsed?.backlogged, true);
});

test('names that are not slots are rejected', () => {
  assert.equal(parseName('README.md', apiRules), null);
  assert.equal(parseName('0-foo', apiRules), null);
});
