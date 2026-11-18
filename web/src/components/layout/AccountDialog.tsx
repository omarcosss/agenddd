'use client';

import { useState, type ReactNode } from 'react';
import {
  Button as AriaButton,
  Dialog,
  DialogTrigger,
  Heading,
  Modal,
  ModalOverlay,
  Tab,
  TabList,
  TabPanel,
  Tabs,
} from 'react-aria-components';
import { Avatar } from '@/components/ui/Avatar';
import { IconButton } from '@/components/ui/Button';
import { Icon, type IconName } from '@/components/ui/Icon';
import { usePathname } from '@/i18n/navigation';

export interface AccountSection {
  id: string;
  label: string;
  icon: IconName;
  content: ReactNode;
}

interface AccountDialogProps {
  /** The signed-in person: their initials are the trigger. */
  name: string;
  /** Accessible name of the trigger and title of the dialog. */
  title: string;
  closeLabel: string;
  /** The tabs of the side navigation, in order; the first opens first. */
  sections: AccountSection[];
  /** Under the navigation, such as signing out. */
  footer?: ReactNode;
}

/**
 * The account, behind the avatar in the header: a modal on React Aria with
 * a side navigation of tabs (a row of tabs on a phone). The content of each
 * tab is rendered by the server and passed in; this only lays it out and
 * opens and closes it.
 */
export function AccountDialog({
  name,
  title,
  closeLabel,
  sections,
  footer,
}: AccountDialogProps) {
  const pathname = usePathname();
  // Open for the page it was opened on: going elsewhere closes it.
  const [openedOn, setOpenedOn] = useState<string | null>(null);
  return (
    <DialogTrigger
      isOpen={openedOn === pathname}
      onOpenChange={(open) => setOpenedOn(open ? pathname : null)}
    >
      <AriaButton
        aria-label={title}
        className="cursor-pointer rounded-full outline-none transition-opacity hover:opacity-80 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
      >
        <Avatar name={name} size="md" />
      </AriaButton>
      <ModalOverlay
        isDismissable
        className="fixed inset-0 z-50 grid place-items-center overflow-y-auto bg-overlay p-4 entering:animate-[ag-fade_150ms_ease-out] exiting:animate-[ag-fade_100ms_ease-in_reverse]"
      >
        <Modal className="my-auto flex h-[min(680px,calc(100dvh-2rem))] w-full max-w-[880px] overflow-hidden rounded-xl bg-page shadow-lg outline-none entering:animate-[ag-rise_200ms_ease-out]">
          <Dialog className="flex min-h-0 w-full flex-col outline-none">
            {({ close }) => (
              <Tabs
                orientation="vertical"
                className="flex min-h-0 flex-1 max-md:flex-col"
              >
                <div className="flex w-60 shrink-0 flex-col gap-6  p-6 max-md:w-full max-md:gap-3 max-md:px-4 max-md:pt-4 max-md:pb-3">
                  <div className="flex items-center justify-between gap-4">
                    <Heading
                      slot="title"
                      className="font-serif text-display-sm"
                    >
                      {title}
                    </Heading>
                    <IconButton
                      icon="x"
                      label={closeLabel}
                      variant="ghost"
                      size="sm"
                      onPress={close}
                      className="md:hidden"
                    />
                  </div>
                  <TabList
                    aria-label={title}
                    className="flex flex-col gap-1 max-md:-mx-1 max-md:flex-row max-md:overflow-x-auto max-md:px-1 max-md:[scrollbar-width:none]"
                  >
                    {sections.map((section) => (
                      <Tab
                        key={section.id}
                        id={section.id}
                        className="flex shrink-0 cursor-pointer items-center gap-3 rounded-sm px-3 py-2.5 text-body text-ink-muted outline-none transition-colors hover:bg-card-hover hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus selected:bg-card selected:font-medium selected:text-ink max-md:py-2"
                      >
                        <Icon name={section.icon} />
                        {section.label}
                      </Tab>
                    ))}
                  </TabList>
                  {footer ? (
                    <div className="mt-auto max-md:hidden">{footer}</div>
                  ) : null}
                </div>
                <div className="relative flex min-h-0 min-w-0 flex-1 flex-col">
                  <IconButton
                    icon="x"
                    label={closeLabel}
                    variant="ghost"
                    size="sm"
                    onPress={close}
                    className="absolute top-5 right-5 max-md:hidden"
                  />
                  {sections.map((section) => (
                    <TabPanel
                      key={section.id}
                      id={section.id}
                      className="flex min-h-0 flex-1 flex-col gap-6 overflow-y-auto p-8 outline-none max-md:p-5"
                    >
                      <h3 className="pr-10 text-title font-semibold max-md:sr-only">
                        {section.label}
                      </h3>
                      {section.content}
                    </TabPanel>
                  ))}
                  {footer ? (
                    <div className="border-t border-line px-5 py-3 md:hidden">
                      {footer}
                    </div>
                  ) : null}
                </div>
              </Tabs>
            )}
          </Dialog>
        </Modal>
      </ModalOverlay>
    </DialogTrigger>
  );
}
