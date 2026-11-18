'use client';

import { useEffect, useRef, type ReactNode } from 'react';

/**
 * Shows only the fields that fit the chosen mode and price type. Every
 * element with `data-show-when="<field>:<value>"` is hidden unless that
 * radio is checked. Without JavaScript everything stays visible, and the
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
      const data = new FormData(form);
      for (const element of form.querySelectorAll<HTMLElement>(
        '[data-show-when]',
      )) {
        const [field, value] = (element.dataset.showWhen ?? '').split(':');
        element.hidden = field !== undefined && data.get(field) !== value;
      }
    };
    update();
    form.addEventListener('change', update);
    return () => form.removeEventListener('change', update);
  }, []);

  return (
    <div ref={root} className="flex flex-col gap-5" data-mode-fields>
      {children}
    </div>
  );
}
