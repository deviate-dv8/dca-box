import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseName, type Rule } from './rules.ts';

const api: Rule[] = [
  { part: 'db', none: 'shared', zero: 'shared', slot: 'own' },
  { part: 'redis', any: 'own' },
];
const app: Rule[] = [{ part: 'pair', none: 'main-api', slot: 'paired' }];

test('plain api slot is shared', () => {
  const p = parseName('2-qa-observability', api)!;
  assert.equal(p.slot, 2);
  assert.equal(p.slug, 'qa-observability');
  assert.deepEqual(p.parts, { db: 'shared', redis: 'unset' });
});

test('nested -D-R gives own db and own redis', () => {
  const p = parseName('9-qa-runner-9-9', api)!;
  assert.equal(p.slug, 'qa-runner');
  assert.deepEqual(p.parts, { db: 'own', redis: 'own' });
});

test('redis 0 is still own (any redis digit means private)', () => {
  assert.equal(parseName('1-foo-0-0', api)!.parts.redis, 'own');
});

test('db digit that differs from slot warns', () => {
  const p = parseName('2-foo-5', api)!;
  assert.equal(p.parts.db, 'own');
  assert.equal(p.warnings.length, 1);
});

test('app pairing', () => {
  assert.equal(parseName('1-commonforms-ai-fields-1', app)!.parts.pair, 'paired');
  assert.equal(parseName('1-commonforms-ai-fields', app)!.parts.pair, 'main-api');
});

test('backlogged and junk names', () => {
  assert.equal(parseName('X-3-foo', api)!.backlogged, true);
  assert.equal(parseName('README.md', api), null);
  assert.equal(parseName('0-foo', api), null);
});
