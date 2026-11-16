import { z } from 'zod';
import type { SupportedLocale } from '../../config/env.js';
import { UNTRUSTED_DATA_RULE, untrusted } from '../ai/prompt.js';

export const PRICE_OUTLIER_FACTOR = 10;
export const MIN_USUAL_DURATION = 5;
export const MAX_USUAL_DURATION = 480;

export const HINT_TYPES = [
  'price_outlier',
  'duration_too_short',
  'duration_too_long',
  'duration_typical',
] as const;
export type HintType = (typeof HINT_TYPES)[number];

/** A hint before its message is written: what was noticed, and about which field. */
export type HintFinding =
  | { type: 'price_outlier'; field: 'priceCents' }
  | {
      type: 'duration_too_short' | 'duration_too_long';
      field: 'durationMinutes';
    }
  | {
      type: 'duration_typical';
      field: 'durationMinutes';
      label: string;
      min: number;
      max: number;
      duration: number;
    };

/** The middle value; the mean of the two middle ones for an even count. `null` for none. */
export function medianOf(values: readonly number[]): number | null {
  if (values.length === 0) {
    return null;
  }
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1
    ? sorted[middle]!
    : (sorted[middle - 1]! + sorted[middle]!) / 2;
}

export interface HintDraft {
  durationMinutes?: number;
  priceCents?: number;
}

/** The hints that need no model: a price far above the tenant's others, a duration outside the usual. */
export function ruleFindings(
  draft: HintDraft,
  otherPricesCents: readonly number[],
): HintFinding[] {
  const findings: HintFinding[] = [];
  const median = medianOf(otherPricesCents);
  if (
    draft.priceCents !== undefined &&
    median !== null &&
    median > 0 &&
    draft.priceCents > PRICE_OUTLIER_FACTOR * median
  ) {
    findings.push({ type: 'price_outlier', field: 'priceCents' });
  }
  if (draft.durationMinutes !== undefined) {
    if (draft.durationMinutes < MIN_USUAL_DURATION) {
      findings.push({ type: 'duration_too_short', field: 'durationMinutes' });
    } else if (draft.durationMinutes > MAX_USUAL_DURATION) {
      findings.push({ type: 'duration_too_long', field: 'durationMinutes' });
    }
  }
  return findings;
}

/** What the model answers about a kind of service. */
export const typicalDurationSchema = z.object({
  recognized: z.boolean(),
  /** Plural name of the kind of service, e.g. "Cortes". */
  label: z.string().trim().max(40),
  minMinutes: z.number().int().min(1).max(1440),
  maxMinutes: z.number().int().min(1).max(1440),
});
export type TypicalDuration = z.infer<typeof typicalDurationSchema>;

const LANGUAGE_NAMES: Record<SupportedLocale, string> = {
  'pt-BR': 'Brazilian Portuguese',
  en: 'English',
};

/**
 * Asks how long a kind of service usually takes. The model sees the name
 * of the service and the owner's resource types: no price, no client.
 */
export function buildTypicalDurationPrompt(input: {
  name: string;
  resourceTypes: readonly string[];
  locale: SupportedLocale;
}): { system: string; prompt: string } {
  const system = [
    'You know how long the services of small service businesses usually take.',
    'From the name of a service and the kind of resource that performs it, answer the usual duration range of that kind of service, in minutes.',
    `"label" is the plural name of the kind of service in ${LANGUAGE_NAMES[input.locale]}, capitalized, at most 3 words, letters only (for example "Cortes" or "Haircuts").`,
    'If you do not recognize the kind of service, answer "recognized": false with an empty label and 1 for both numbers.',
    UNTRUSTED_DATA_RULE,
    'Answer with a JSON object: {"recognized": boolean, "label": string, "minMinutes": integer, "maxMinutes": integer}.',
  ].join('\n');
  const prompt = [
    `Service name:\n${untrusted('SERVICE_NAME', input.name)}`,
    input.resourceTypes.length > 0
      ? `Resource types:\n${untrusted('RESOURCE_TYPES', input.resourceTypes.join(', '))}`
      : 'Resource types: none given.',
  ].join('\n');
  return { system, prompt };
}

const LABEL_PATTERN = /^[\p{L}\p{M}]+(?:[ '-][\p{L}\p{M}]+){0,2}$/u;

/** A usable answer: recognized, an ordered range, and a label that is only words. */
export function isUsableTypicalDuration(answer: TypicalDuration): boolean {
  return (
    answer.recognized &&
    answer.minMinutes <= answer.maxMinutes &&
    LABEL_PATTERN.test(answer.label)
  );
}

/** A hint only when the draft's duration is outside the usual range. */
export function typicalFinding(
  answer: TypicalDuration,
  durationMinutes: number,
): HintFinding | null {
  if (
    !isUsableTypicalDuration(answer) ||
    (durationMinutes >= answer.minMinutes &&
      durationMinutes <= answer.maxMinutes)
  ) {
    return null;
  }
  return {
    type: 'duration_typical',
    field: 'durationMinutes',
    label: answer.label,
    min: answer.minMinutes,
    max: answer.maxMinutes,
    duration: durationMinutes,
  };
}
