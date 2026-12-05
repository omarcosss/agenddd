/** What a Server Action returns to the form that called it. */
export interface FormState {
  status: 'idle' | 'success' | 'error';
  /** A message for the whole form, already translated. */
  message?: string;
  /** Messages per field, keyed by the field's `name`. */
  fieldErrors?: Record<string, string>;
  /** What the user typed, so a failed form is not emptied. */
  values?: Record<string, string>;
  /** Every value sent under each name, for checkbox and radio groups. */
  selections?: Record<string, string[]>;
}

export const initialFormState: FormState = { status: 'idle' };

export type FormAction = (
  state: FormState,
  formData: FormData,
) => Promise<FormState>;
