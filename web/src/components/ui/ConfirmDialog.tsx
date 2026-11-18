'use client';

import { useTranslations } from 'next-intl';
import { Dialog, Heading, Modal, ModalOverlay } from 'react-aria-components';
import { Button } from './Button';
import { Icon } from './Icon';
import type { ButtonVariant } from './styles';

export interface ConfirmOptions {
  /** The question, as a short sentence: "Cancel this booking?". */
  title: string;
  /** What happens, and whether it can be undone. */
  body?: string;
}

interface ConfirmDialogProps extends ConfirmOptions {
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  /** The label of the confirming button: the action itself. */
  confirmLabel: string;
  confirmVariant?: ButtonVariant;
  onConfirm: () => void;
}

/**
 * The step before a destructive action: a modal alert dialog on React Aria,
 * naming the action and what it does, with a way back. Escape and the way
 * back close it without acting.
 */
export function ConfirmDialog({
  isOpen,
  onOpenChange,
  title,
  body,
  confirmLabel,
  confirmVariant = 'danger',
  onConfirm,
}: ConfirmDialogProps) {
  const t = useTranslations('common');
  return (
    <ModalOverlay
      isOpen={isOpen}
      onOpenChange={onOpenChange}
      isDismissable
      className="fixed inset-0 z-50 grid place-items-center overflow-y-auto bg-overlay p-4 entering:animate-[ag-fade_150ms_ease-out] exiting:animate-[ag-fade_100ms_ease-in_reverse]"
    >
      <Modal className="w-full max-w-[440px] rounded-xl bg-page p-8 shadow-lg outline-none max-sm:p-6 entering:animate-[ag-rise_200ms_ease-out]">
        <Dialog role="alertdialog" className="flex flex-col gap-6 outline-none">
          {({ close }) => (
            <>
              <div className="flex flex-col gap-3">
                <span className="grid size-11 place-items-center rounded-full bg-danger-soft text-danger">
                  <Icon name="warning" />
                </span>
                <Heading slot="title" className="font-serif text-display-sm">
                  {title}
                </Heading>
                {body ? <p className="text-ink-muted">{body}</p> : null}
              </div>
              <div className="flex flex-wrap justify-end gap-3 max-sm:flex-col-reverse">
                <Button variant="secondary" onPress={close}>
                  {t('back')}
                </Button>
                <Button
                  variant={confirmVariant}
                  onPress={() => {
                    close();
                    onConfirm();
                  }}
                >
                  {confirmLabel}
                </Button>
              </div>
            </>
          )}
        </Dialog>
      </Modal>
    </ModalOverlay>
  );
}
