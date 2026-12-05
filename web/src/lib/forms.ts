import 'server-only';
import { ApiError } from '@/lib/api/client';
import type { ToneOfVoice } from '@/lib/api/types';
import type { FormState } from './form-state';

export type { FormAction, FormState } from './form-state';

/** The text of a field; empty when absent. */
export function text(formData: FormData, name: string): string {
  const value = formData.get(name);
  return typeof value === 'string' ? value.trim() : '';
}

/** The text of a field, or `undefined` when it was left empty. */
export function optionalText(
  formData: FormData,
  name: string,
): string | undefined {
  return text(formData, name) || undefined;
}

export function integer(formData: FormData, name: string): number {
  return Number.parseInt(text(formData, name), 10);
}

/** The messaging fields shared by the create and settings forms of a tenant. */
export function messagingBody(formData: FormData) {
  return {
    toneOfVoice: text(formData, 'toneOfVoice') as ToneOfVoice,
    businessDescription: text(formData, 'businessDescription') || null,
    customMessagesEnabled: formData.get('customMessagesEnabled') === 'on',
  };
}

function selectionsOf(formData: FormData): Record<string, string[]> {
  const selections: Record<string, string[]> = {};
  for (const name of Object.keys(valuesOf(formData))) {
    selections[name] = formData
      .getAll(name)
      .filter((value): value is string => typeof value === 'string');
  }
  return selections;
}

/** What was typed and chosen, for a form that comes back with errors. */
export function submitted(
  formData: FormData,
): Pick<FormState, 'values' | 'selections'> {
  return {
    values: valuesOf(formData),
    selections: selectionsOf(formData),
  };
}

function valuesOf(formData: FormData): Record<string, string> {
  const values: Record<string, string> = {};
  for (const [name, value] of formData.entries()) {
    // Never echo secrets back into the page.
    if (typeof value === 'string' && !name.toLowerCase().includes('password')) {
      values[name] = value;
    }
  }
  return values;
}

/**
 * Runs the body of a Server Action and turns an API error into form state:
 * the API's translated message, and its per-field messages keyed by field
 * name. Anything else (including `redirect()`) propagates.
 */
export async function runAction(
  formData: FormData,
  work: () => Promise<FormState | void>,
): Promise<FormState> {
  try {
    return (await work()) ?? { status: 'success' };
  } catch (error) {
    if (error instanceof ApiError) {
      return {
        status: 'error',
        message: error.message,
        fieldErrors: Object.fromEntries(
          error.fieldErrors.map(({ path, message }) => [
            path.split('.')[0] ?? path,
            message,
          ]),
        ),
        ...submitted(formData),
      };
    }
    throw error;
  }
}
