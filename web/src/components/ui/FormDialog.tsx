'use client';

import { useTranslations } from 'next-intl';
import type { ReactNode } from 'react';
import {
  Dialog,
  DialogTrigger,
  Heading,
  Modal,
  ModalOverlay,
} from 'react-aria-components';
import { Button, IconButton } from './Button';
import type { IconName } from './Icon';
import { cx } from './cx';
import type { ButtonSize, ButtonVariant } from './styles';

interface FormDialogProps {
  /** The button that opens the dialog, and the dialog's title. */
  title: string;
  triggerLabel: string;
  triggerIcon?: IconName;
  triggerVariant?: ButtonVariant;
  triggerSize?: ButtonSize;
  /** `md` for a short form, `lg` for a calendar beside its options. */
  size?: 'md' | 'lg';
  /** Open from the start, such as when the page was opened on a step of it. */
  defaultOpen?: boolean;
  /** Usually an `ActionForm` with `closeOnSuccess`. Rendered only while open. */
  children: ReactNode;
}

/** A form behind a button: a modal on React Aria, for actions that are rare. */
export function FormDialog({
  title,
  triggerLabel,
  triggerIcon,
  triggerVariant = 'secondary',
  triggerSize,
  size = 'md',
  defaultOpen,
  children,
}: FormDialogProps) {
  const t = useTranslations('common');
  return (
    <DialogTrigger defaultOpen={defaultOpen}>
      <Button
        variant={triggerVariant}
        size={triggerSize}
        iconStart={triggerIcon}
      >
        {triggerLabel}
      </Button>
      <ModalOverlay
        isDismissable
        className="fixed inset-0 z-50 grid place-items-center overflow-y-auto bg-overlay p-4 entering:animate-[ag-fade_150ms_ease-out] exiting:animate-[ag-fade_100ms_ease-in_reverse]"
      >
        <Modal
          className={cx(
            'my-auto w-full rounded-xl bg-page p-8 shadow-lg outline-none max-sm:p-6 entering:animate-[ag-rise_200ms_ease-out]',
            size === 'lg' ? 'max-w-240' : 'max-w-130',
          )}
        >
          <Dialog className="flex flex-col gap-6 outline-none">
            {({ close }) => (
              <>
                <div className="flex items-center justify-between gap-4">
                  <Heading slot="title" className="font-serif text-display-sm">
                    {title}
                  </Heading>
                  <IconButton
                    icon="x"
                    label={t('close')}
                    variant="ghost"
                    size="sm"
                    onPress={close}
                  />
                </div>
                {children}
              </>
            )}
          </Dialog>
        </Modal>
      </ModalOverlay>
    </DialogTrigger>
  );
}
