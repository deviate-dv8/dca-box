import type { Rule } from './schema.ts';

/**
 * Folder-name convention:  N-<slug>[-<a>[-<b>]]
 *   N      slot digit 1-9
 *   a, b   optional suffix digits; what they mean comes from the project's rules
 * A name starting with "X-" is queued for removal and has no slot.
 */

const UNSET = 'unset';

/** The first meaning a rule defines, in order of preference. */
function firstDefined(...candidates: (string | undefined)[]): string {
  return candidates.find((candidate) => candidate !== undefined) ?? UNSET;
}

interface NameBase {
  name: string;
  slug: string;
  warnings: string[];
}

interface ActiveName extends NameBase {
  backlogged: false;
  slot: number;
  /** rule.part -> what the suffix means, e.g. { db: 'own', redis: 'shared' } */
  parts: Record<string, string>;
}

interface BackloggedName extends NameBase {
  backlogged: true;
}

export type ParsedName = ActiveName | BackloggedName;

type DigitKind = 'absent' | 'zero' | 'slot' | 'other';

function classify(digit: string | undefined, slot: number): DigitKind {
  if (digit === undefined) return 'absent';
  if (digit === '0') return 'zero';
  if (digit === String(slot)) return 'slot';
  return 'other';
}

/** Say what one suffix digit means under `rule`. Records a warning for suspicious digits. */
function meaning(rule: Rule, digit: string | undefined, slot: number, warnings: string[]): string {
  const kind = classify(digit, slot);
  switch (kind) {
    case 'absent':
      return firstDefined(rule.none);
    case 'zero':
      return firstDefined(rule.zero, rule.any);
    case 'slot':
      return firstDefined(rule.slot, rule.any);
    case 'other':
      return meaningOfOtherDigit(rule, digit ?? '', slot, warnings);
  }
}

/** A digit that is neither 0 nor the slot. Rules with only a `slot` case treat it as that case. */
function meaningOfOtherDigit(rule: Rule, digit: string, slot: number, warnings: string[]): string {
  if (rule.any !== undefined) return rule.any;
  if (rule.slot === undefined) return UNSET;
  warnings.push(`${rule.part} digit ${digit} != slot ${String(slot)}`);
  return rule.slot;
}

/** Split "foo-9-9" into the slug and its trailing digits, taking at most `max` digits. */
function splitSuffix(rest: string, max: number): { slug: string; digits: string[] } {
  const two = max >= 2 ? /^(.+)-(\d)-(\d)$/.exec(rest) : null;
  if (two?.[1] && two[2] && two[3]) return { slug: two[1], digits: [two[2], two[3]] };

  const one = max >= 1 ? /^(.+)-(\d)$/.exec(rest) : null;
  if (one?.[1] && one[2]) return { slug: one[1], digits: [one[2]] };

  return { slug: rest, digits: [] };
}

/** Parse a slot folder name. Returns null for names that are not slots at all. */
export function parseName(name: string, rules: Rule[] = []): ParsedName | null {
  const backlogged = /^X-(.+)$/.exec(name);
  if (backlogged?.[1]) {
    const { slug } = splitSuffix(backlogged[1], rules.length);
    return { name, slug, backlogged: true, warnings: [] };
  }

  const active = /^([1-9])-(.+)$/.exec(name);
  if (!active?.[1] || !active[2]) return null;

  const slot = Number(active[1]);
  const { slug, digits } = splitSuffix(active[2], rules.length);
  const warnings: string[] = [];
  const parts: Record<string, string> = {};
  rules.forEach((rule, index) => {
    parts[rule.part] = meaning(rule, digits[index], slot, warnings);
  });
  return { name, slug, backlogged: false, slot, parts, warnings };
}
