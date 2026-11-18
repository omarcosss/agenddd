'use client';

import {
  Children,
  createContext,
  useActionState,
  useContext,
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
} from 'react';
import { Form, OverlayTriggerStateContext } from 'react-aria-components';
import { Alert } from '@/components/ui/Alert';
import { Button, IconButton } from '@/components/ui/Button';
import {
  ConfirmDialog,
  type ConfirmOptions,
} from '@/components/ui/ConfirmDialog';
import { cx } from '@/components/ui/cx';
import type { IconName } from '@/components/ui/Icon';
import type { ButtonSize, ButtonVariant } from '@/components/ui/styles';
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
  /** primary by default: the one thing the form is for. */
  submitVariant?: ButtonVariant;
  submitSize?: ButtonSize;
  submitIcon?: IconName;
  /** Shows the icon alone; the label (or the form's name) stays as the accessible name. */
  iconOnly?: boolean;
  /** A full-width submit, for single-column flows. */
  fullWidthSubmit?: boolean;
  /** Asks before acting: for anything destructive. */
  confirm?: ConfirmOptions;
  /** Closes the dialog the form sits in once the action succeeds. */
  closeOnSuccess?: boolean;
  /** `inline` puts the fields and the button on one row. */
  layout?: 'stack' | 'inline';
  /** Lays the fields out in a grid on wide screens. */
  columns?: 2 | 3;
  className?: string;
  /** Accessible name, for forms that have no visible heading of their own. */
  'aria-label'?: string;
}

const COLUMNS = {
  2: 'grid grid-cols-2 gap-x-6 gap-y-5 max-md:grid-cols-1',
  3: 'grid grid-cols-3 gap-x-4 gap-y-5 max-md:grid-cols-1',
} as const;

/**
 * A form bound to a Server Action, on React Aria's Form: the action's
 * message on top, its field errors on the fields (through
 * `validationErrors`), and a submit button that shows a spinner while the
 * action runs. With `confirm`, submitting first asks in a dialog. A form
 * with no fields is just its button, and sits inline.
 */
export function ActionForm({
  action,
  children,
  submitLabel,
  submitVariant = 'primary',
  submitSize,
  submitIcon,
  iconOnly,
  fullWidthSubmit,
  confirm,
  closeOnSuccess,
  layout = 'stack',
  columns,
  className,
  ...rest
}: ActionFormProps) {
  const [state, formAction, pending] = useActionState(action, initialFormState);
  const hasFields = Children.toArray(children).length > 0;
  const form = useRef<HTMLFormElement>(null);
  const confirmed = useRef(false);
  const [asking, setAsking] = useState(false);
  const overlay = useContext(OverlayTriggerStateContext);
  // Once per result: the overlay's state is a new object on every render
  // while it closes, and closing again would loop.
  const closedFor = useRef<FormState | null>(null);
  useEffect(() => {
    if (
      closeOnSuccess &&
      state.status === 'success' &&
      closedFor.current !== state
    ) {
      closedFor.current = state;
      overlay?.close();
    }
  }, [closeOnSuccess, state, overlay]);

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    if (confirm && !confirmed.current) {
      // Stopping the event also stops React from running the action.
      event.preventDefault();
      setAsking(true);
    }
  }

  /**
   * Submits once the confirming press is over and the dialog is closing:
   * submitting from inside the press would be lost. The flag lets that one
   * submission through and is cleared right after.
   */
  function submitConfirmed() {
    setTimeout(() => {
      confirmed.current = true;
      try {
        form.current?.requestSubmit();
      } finally {
        confirmed.current = false;
      }
    }, 0);
  }

  const name = rest['aria-label'];
  const submit =
    iconOnly && submitIcon && !hasFields ? (
      <IconButton
        type="submit"
        icon={submitIcon}
        label={name ?? submitLabel}
        variant={submitVariant === 'danger' ? 'danger' : 'ghost'}
        size={submitSize === 'sm' ? 'sm' : 'md'}
        isPending={pending}
      />
    ) : (
      <Button
        type="submit"
        variant={submitVariant}
        size={submitSize}
        iconStart={submitIcon}
        fullWidth={fullWidthSubmit}
        isPending={pending}
      >
        {submitLabel}
      </Button>
    );

  return (
    <FormContext value={{ state, pending }}>
      <Form
        ref={form}
        action={formAction}
        onSubmit={onSubmit}
        validationErrors={state.fieldErrors}
        data-status={state.status}
        className={cx(
          !hasFields
            ? 'inline-flex flex-col items-start gap-2'
            : layout === 'inline'
              ? 'flex flex-wrap items-end gap-3'
              : 'flex flex-col gap-5',
          'min-w-0',
          className,
        )}
        {...rest}
      >
        {state.message ? (
          <div
            data-form-message={state.status}
            className={cx(
              layout === 'inline' && 'basis-full',
              !hasFields && 'max-w-80',
            )}
          >
            <Alert
              tone={state.status === 'error' ? 'danger' : 'success'}
              role={state.status === 'error' ? 'alert' : 'status'}
            >
              {state.message}
            </Alert>
          </div>
        ) : null}
        {hasFields ? (
          <div
            className={cx(
              layout === 'inline'
                ? 'flex flex-[1_1_240px] flex-wrap items-end gap-x-4 gap-y-3 [&>*]:flex-[1_1_220px]'
                : columns
                  ? cx(
                      COLUMNS[columns],
                      '[&>:is(fieldset,[data-span])]:col-span-full',
                    )
                  : 'flex max-w-160 flex-col gap-5',
            )}
          >
            {children}
          </div>
        ) : null}
        {hasFields && layout === 'stack' ? (
          <div className="flex flex-wrap items-center gap-3">{submit}</div>
        ) : (
          submit
        )}
        {confirm ? (
          <ConfirmDialog
            {...confirm}
            isOpen={asking}
            onOpenChange={setAsking}
            confirmLabel={submitLabel}
            confirmVariant={submitVariant === 'danger' ? 'danger' : 'primary'}
            onConfirm={submitConfirmed}
          />
        ) : null}
      </Form>
    </FormContext>
  );
}
