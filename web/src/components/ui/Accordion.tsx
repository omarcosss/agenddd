'use client';

import type { ReactNode } from 'react';
import {
  Button,
  Disclosure,
  DisclosureGroup,
  DisclosurePanel,
  Heading,
} from 'react-aria-components';
import { Icon } from './Icon';

interface AccordionProps {
  children: ReactNode;
  /** Several sections open at once. Default: opening one closes the others. */
  multiple?: boolean;
  /** Ids of the sections that start open. */
  defaultExpanded?: string[];
}

/** A stack of collapsible sections on React Aria's DisclosureGroup. */
export function Accordion({
  children,
  multiple,
  defaultExpanded,
}: AccordionProps) {
  return (
    <DisclosureGroup
      allowsMultipleExpanded={multiple}
      defaultExpandedKeys={defaultExpanded}
      className="flex flex-col gap-2"
    >
      {children}
    </DisclosureGroup>
  );
}

interface AccordionItemProps {
  id: string;
  title: string;
  /** A short line at the end of the header: what is inside, or what was chosen. */
  summary?: ReactNode;
  children: ReactNode;
  /** Marks the summary as a choice made, in the brand color. */
  highlight?: boolean;
  /** Extra attributes for the section, such as a `data-` hook. */
  dataAttributes?: Record<`data-${string}`, string>;
}

/**
 * One section: a header button that opens and closes its panel. The panel
 * animates its height and stays in the DOM while closed, so the fields inside it still submit with
 * the form.
 */
export function AccordionItem({
  id,
  title,
  summary,
  highlight,
  dataAttributes,
  children,
}: AccordionItemProps) {
  return (
    <Disclosure
      id={id}
      className="group rounded-lg bg-card"
      {...dataAttributes}
    >
      <Heading className="m-0 text-inherit">
        <Button
          slot="trigger"
          className="flex w-full cursor-pointer items-center gap-3 rounded-lg px-5 py-4 text-left outline-none transition-colors duration-150 focus-visible:ring-2 focus-visible:ring-brand"
        >
          <span className="min-w-0 flex-1 font-medium">{title}</span>
          {summary ? (
            <span
              className={
                highlight
                  ? 'shrink-0 text-label font-medium text-brand-ink'
                  : 'shrink-0 text-label text-ink-muted'
              }
            >
              {summary}
            </span>
          ) : null}
          <Icon
            name="chevron-down"
            className="text-ink-muted transition-transform duration-150 group-data-[expanded]:rotate-180"
          />
        </Button>
      </Heading>
      <DisclosurePanel className="h-(--disclosure-panel-height) overflow-clip transition-[height] duration-200 ease-out motion-reduce:transition-none">
        <div className="px-5 pb-5">{children}</div>
      </DisclosurePanel>
    </Disclosure>
  );
}
