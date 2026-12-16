import { z } from 'zod';

/**
 * What one suffix digit in a folder name means. Only the cases a rule lists are used:
 *   none  - the suffix is absent        (3-foo)
 *   zero  - the digit is 0              (3-foo-0)
 *   slot  - the digit equals the slot   (3-foo-3)
 *   any   - any other digit
 */
const ruleSchema = z.strictObject({
  part: z.string(),
  none: z.string().optional(),
  zero: z.string().optional(),
  slot: z.string().optional(),
  any: z.string().optional(),
  'make-own': z.string().optional(),
});

const repoSchema = z.strictObject({
  anchor: z.string(),
  slots: z.string().optional(),
  base: z.string(),
});

const portsFileSchema = z.strictObject({
  name: z.string(),
  keys: z.array(z.string()),
});

/** The shape of dca.yaml, exactly as written. */
export const configFileSchema = z.strictObject({
  root: z.string().default('.'),
  repos: z.record(z.string(), repoSchema),
  suffix: z.record(z.string(), z.array(ruleSchema)).default({}),
  compose: z.array(z.string()).default([]),
  'ports-file': portsFileSchema.optional(),
  commands: z.record(z.string(), z.string()).default({}),
});

export type Rule = z.infer<typeof ruleSchema>;
