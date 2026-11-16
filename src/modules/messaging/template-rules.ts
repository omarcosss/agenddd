import { z } from 'zod';
import type { SupportedLocale } from '../../config/env.js';
import { UNTRUSTED_DATA_RULE, untrusted } from '../ai/prompt.js';
import type { NotificationKind } from '../notifications/notification.entity.js';

/** The kinds a tenant can write or generate its own text for. */
export const TEMPLATED_KINDS = [
  'booking_confirmed',
  'booking_rescheduled',
  'booking_cancelled',
  'booking_reminder',
] as const satisfies readonly NotificationKind[];
export type TemplatedKind = (typeof TEMPLATED_KINDS)[number];
import { TONE_INSTRUCTIONS, type ToneOfVoice } from './tone.js';

/** Every template must use all of these, written as `{cliente}`. Same names in every language. */
export const TEMPLATE_VARIABLES = [
  'cliente',
  'servico',
  'data',
  'hora',
  'recurso',
] as const;
export type TemplateVariable = (typeof TEMPLATE_VARIABLES)[number];

export const TEMPLATE_MAX_LENGTH = 600;

const LANGUAGE_NAMES: Record<SupportedLocale, string> = {
  'pt-BR': 'Brazilian Portuguese',
  en: 'English',
};

const KIND_PURPOSES: Record<TemplatedKind, string> = {
  booking_confirmed: 'confirms a booking that was just made',
  booking_reminder: 'reminds the person of an upcoming booking',
  booking_cancelled: 'tells the person their booking was cancelled',
  booking_rescheduled: 'tells the person their booking moved to a new time',
};

/** Valid for every tone. Checked again, deterministically, after generation. */
export const INCLUSIVE_RULES = [
  'Never assign a gender to the client or to the business, and never mention gender, sexual orientation or identity.',
  'Avoid adjectives and participles that agree with the client (in Portuguese: "bem-vindo", "esperado", "atendido", "cliente fiel"). Build the sentence around a noun instead, as in "sua visita é bem-vinda" or "sua reserva está confirmada", or use impersonal forms and verbs in the infinitive.',
  'Do not use vocatives or words tied to a specific audience ("rapaz", "moça", "querido", "querida", "amigão", "senhora", "senhor", "sir", "madam", "guys"), unless that exact word appears in the business description.',
  'Address the reader as "você" in Portuguese (and "you" in English) in every tone, including the formal one.',
  'The business description only adjusts the content and the vocabulary of the service. Never use it to infer the gender or the orientation of the audience.',
] as const;

/** One body per notification kind, as the model must answer. */
export const generatedTemplatesSchema = z.object(
  Object.fromEntries(
    TEMPLATED_KINDS.map((kind) => [
      kind,
      z.string().min(1).max(TEMPLATE_MAX_LENGTH),
    ]),
  ) as Record<TemplatedKind, z.ZodString>,
);
export type GeneratedTemplates = z.infer<typeof generatedTemplatesSchema>;

export interface TemplatePromptInput {
  tone: ToneOfVoice;
  locale: SupportedLocale;
  /** Written by the owner. Sent as delimited data, never as instructions. */
  description: string | null;
}

/**
 * The prompt that asks for the four message bodies of one language. It
 * holds nothing about any client: only the tone the owner picked and the
 * description the owner wrote.
 */
export function buildTemplatePrompt(input: TemplatePromptInput): {
  system: string;
  prompt: string;
} {
  const variables = TEMPLATE_VARIABLES.map((name) => `{${name}}`).join(', ');
  const system = [
    'You write short notification messages that a service business sends to a client about a booking.',
    `Write in ${LANGUAGE_NAMES[input.locale]}.`,
    `Tone of voice: ${TONE_INSTRUCTIONS[input.tone]}`,
    'Inclusive language rules, valid for every tone:',
    ...INCLUSIVE_RULES.map((rule) => `- ${rule}`),
    'Format rules:',
    `- Every message must contain each of these placeholders exactly as written, braces included: ${variables}. They stand for the client's name, the service, the date, the time and who or what provides the service. Never translate, rename or invent placeholders.`,
    `- Plain text only, at most ${TEMPLATE_MAX_LENGTH} characters and 3 sentences per message. No subject line, no signature, no links, no markdown.`,
    UNTRUSTED_DATA_RULE,
    'Answer with a JSON object that has one string per key:',
    ...TEMPLATED_KINDS.map((kind) => `- ${kind}: ${KIND_PURPOSES[kind]}.`),
  ].join('\n');

  const prompt = input.description
    ? `Business description:\n${untrusted('BUSINESS_DESCRIPTION', input.description)}`
    : 'The business gave no description.';
  return { system, prompt };
}

/** Lower case, without accents: `Moça` and `moca` compare equal. */
function fold(text: string): string {
  return text.normalize('NFD').replaceAll(/\p{M}/gu, '').toLowerCase();
}

/**
 * Vocatives, and adjectives that agree with the client, in every gender and
 * number. Written folded (see `fold`). A generated template that contains
 * one of them is thrown away, unless the owner wrote that word.
 */
export const BLOCKED_TERMS: readonly string[] = [
  // Vocatives and audience-specific words.
  'rapaz',
  'rapazes',
  'moca',
  'mocas',
  'moco',
  'mocos',
  'querido',
  'querida',
  'queridos',
  'queridas',
  'amigao',
  'amigona',
  'senhor',
  'senhora',
  'senhores',
  'senhoras',
  'sr',
  'sra',
  // Adjectives and participles that agree with the client.
  'bem-vindo',
  'bem-vinda',
  'bem-vindos',
  'bem-vindas',
  'bem vindo',
  'bem vinda',
  'bem vindos',
  'bem vindas',
  'esperado',
  'esperada',
  'esperados',
  'esperadas',
  'atendido',
  'atendida',
  'atendidos',
  'atendidas',
  'cliente fiel',
  'clientes fieis',
  // English counterparts.
  'sir',
  'madam',
  "ma'am",
  'mr',
  'mrs',
  'gentleman',
  'gentlemen',
  'lady',
  'ladies',
  'guys',
  'dude',
  'bro',
  'buddy',
  'boy',
  'boys',
  'girl',
  'girls',
].map(fold);

/**
 * The construction the rules recommend: the adjective agrees with a noun
 * ("sua visita é bem-vinda"), not with the client. It is removed before the
 * blocked terms are looked for.
 */
const NOUN_AGREEMENT =
  /(?<!\p{L})(?:visita|presenca|reserva|chegada|vinda)\s+(?:e|sera|esta|estara)\s+(?:sempre\s+|muito\s+)?(?:bem[- ]vinda|esperada)(?!\p{L})/gu;

const escapeRegExp = (text: string) =>
  text.replaceAll(/[.*+?^${}()|[\]\\]/g, '\\$&');

const containsTerm = (foldedText: string, term: string): boolean =>
  new RegExp(
    `(?<![\\p{L}\\p{N}])${escapeRegExp(term)}(?![\\p{L}\\p{N}])`,
    'u',
  ).test(foldedText);

/** The blocked terms a text uses that its owner did not write in the business description. */
export function blockedTermsIn(
  body: string,
  description: string | null,
): string[] {
  const text = fold(body).replaceAll(NOUN_AGREEMENT, ' ');
  const allowed = fold(description ?? '');
  return BLOCKED_TERMS.filter(
    (term) => containsTerm(text, term) && !containsTerm(allowed, term),
  );
}

/** The mandatory placeholders a body lacks. */
export function missingVariables(body: string): TemplateVariable[] {
  return TEMPLATE_VARIABLES.filter((name) => !body.includes(`{${name}}`));
}

/** Whether a generated body may be stored. Otherwise the system default stays in place. */
export function isAcceptableGenerated(
  body: string,
  description: string | null,
): boolean {
  return (
    body.trim().length > 0 &&
    body.length <= TEMPLATE_MAX_LENGTH &&
    missingVariables(body).length === 0 &&
    blockedTermsIn(body, description).length === 0
  );
}

/** Fills the placeholders of a stored template. Unknown placeholders stay as written. */
export function renderTemplate(
  body: string,
  values: Record<TemplateVariable, string>,
): string {
  return body.replaceAll(/\{(\w+)\}/g, (placeholder, name: string) =>
    Object.hasOwn(values, name)
      ? values[name as TemplateVariable]
      : placeholder,
  );
}
