// Folder-name convention: N-<slug>[-<db>[-<redis>]]  (N = slot digit 1-9)
// Nested -D-R is tried before a single -D, X- prefix = backlogged.

export type Result = string;

export interface Rule {
  part: string;
  none?: Result;
  zero?: Result;
  slot?: Result;
  any?: Result;
  'make-own'?: string;
}

export interface Parsed {
  name: string;
  slot: number | null;
  slug: string;
  backlogged: boolean;
  parts: Record<string, Result>;
  warnings: string[];
}

function resolve(rule: Rule, digit: string | undefined, slot: number, warnings: string[]): Result {
  if (digit === undefined) return rule.none ?? 'unset';
  if (digit === '0') return rule.zero ?? rule.any ?? 'unset';
  if (digit === String(slot) && rule.slot !== undefined) return rule.slot;
  if (rule.slot !== undefined && rule.any === undefined) {
    warnings.push(`${rule.part} digit ${digit} != slot ${slot}`);
    return rule.slot;
  }
  return rule.any ?? 'unset';
}

export function parseName(name: string, rules: Rule[] = []): Parsed | null {
  const out: Parsed = { name, slot: null, slug: '', backlogged: false, parts: {}, warnings: [] };

  const bl = /^X-(.+)$/.exec(name);
  if (bl) {
    out.backlogged = true;
    out.slug = stripSuffix(bl[1]!, rules.length).slug;
    return out;
  }

  const m = /^([1-9])-(.+)$/.exec(name);
  if (!m) return null;
  out.slot = Number(m[1]);
  const { slug, digits } = stripSuffix(m[2]!, rules.length);
  out.slug = slug;
  rules.forEach((rule, i) => {
    out.parts[rule.part] = resolve(rule, digits[i], out.slot!, out.warnings);
  });
  return out;
}

function stripSuffix(rest: string, max: number): { slug: string; digits: string[] } {
  if (max >= 2) {
    const two = /^(.+)-(\d)-(\d)$/.exec(rest);
    if (two) return { slug: two[1]!, digits: [two[2]!, two[3]!] };
  }
  if (max >= 1) {
    const one = /^(.+)-(\d)$/.exec(rest);
    if (one) return { slug: one[1]!, digits: [one[2]!] };
  }
  return { slug: rest, digits: [] };
}
