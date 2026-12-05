'use client';

import { useEffect, useRef, type ReactNode } from 'react';

/**
 * Shows only the fields that fit the chosen mode and price type. Every
 * element with `data-show-when="<field>:<value>"` is hidden unless that
 * radio is checked; a hidden `fieldset` is disabled too. Without JavaScript everything stays visible, and the
 * server keeps only what applies.
 */
export function ModeFields({ children }: { children: ReactNode }) {
  const root = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const form = root.current?.closest('form');
    if (!form) {
      return;
    }
    const update = () => {
      // Read before any group is disabled: the choices are never inside one.
      const data = new FormData(form);
      for (const element of form.querySelectorAll<HTMLElement>(
        '[data-show-when]',
      )) {
        const [field, value] = (element.dataset.showWhen ?? '').split(':');
        element.hidden = field !== undefined && data.get(field) !== value;
        // A disabled group is neither validated nor sent: a hidden field
        // must not block the submit with a message nobody can see.
        if (element instanceof HTMLFieldSetElement) {
          element.disabled = element.hidden;
        }
      }
    };
    update();
    // A pressed React Aria radio is checked from React state, with no native
    // `change`: also look after clicks, keys and resets, once React has
    // rendered what they did.
    let timer: ReturnType<typeof setTimeout> | undefined;
    const later = () => {
      clearTimeout(timer);
      timer = setTimeout(update);
    };
    const events = ['change', 'click', 'keyup', 'reset'] as const;
    for (const event of events) {
      form.addEventListener(event, later);
    }
    return () => {
      clearTimeout(timer);
      for (const event of events) {
        form.removeEventListener(event, later);
      }
    };
  }, []);

  return (
    <div ref={root} className="flex flex-col gap-5" data-mode-fields>
      {children}
    </div>
  );
}
