'use client';

import {
  createContext,
  useActionState,
  useContext,
  type ReactNode,
} from 'react';
import {
  initialFormState,
  type FormAction,
  type FormState,
} from '@/lib/form-state';

interface FormContextValue {
  state: FormState;
  pending: boolean;
}

const FormContext = createContext<FormContextValue>({
  state: initialFormState,
  pending: false,
});

/** State of the enclosing `ActionForm`: field errors, submitted values, pending flag. */
export function useFormContext(): FormContextValue {
  return useContext(FormContext);
}

interface ActionFormProps {
  /** A Server Action with the `(state, formData)` signature. */
  action: FormAction;
  children?: ReactNode;
  /** Text of the submit button. */
  submitLabel: string;
  className?: string;
  /** Accessible name, for forms that have no visible heading of their own. */
  'aria-label'?: string;
}

/**
 * A form bound to a Server Action. It shows the action's message, exposes
 * its field errors to the fields inside it, and disables the submit button
 * while the action runs. Works without JavaScript.
 */
export function ActionForm({
  action,
  children,
  submitLabel,
  className,
  ...rest
}: ActionFormProps) {
  const [state, formAction, pending] = useActionState(action, initialFormState);

  return (
    <FormContext value={{ state, pending }}>
      <form
        action={formAction}
        className={className}
        data-status={state.status}
        {...rest}
      >
        <FormMessage state={state} />
        {children}
        <SubmitButton>{submitLabel}</SubmitButton>
      </form>
    </FormContext>
  );
}

function FormMessage({ state }: { state: FormState }) {
  if (!state.message) {
    return null;
  }
  return (
    <p
      role={state.status === 'error' ? 'alert' : 'status'}
      data-form-message={state.status}
    >
      {state.message}
    </p>
  );
}

/** A submit button that is disabled while its form's action runs. */
export function SubmitButton({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  const { pending } = useFormContext();
  return (
    <button
      type="submit"
      disabled={pending}
      aria-busy={pending}
      className={className}
    >
      {children}
    </button>
  );
}
