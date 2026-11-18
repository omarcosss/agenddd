'use client';

import { SparklesIcon } from '@heroicons/react/24/outline';
import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  type FocusEvent,
  type ReactNode,
} from 'react';
import { buttonStyles } from '@/components/ui/styles';
import type { ServiceHintResponse } from '@/lib/api/types';
import { serviceHintsAction } from '../actions';

const DEBOUNCE_MS = 800;

/** Form field names, by the field a hint is about. */
const FIELD_NAMES: Record<ServiceHintResponse['field'], string> = {
  priceCents: 'price',
  durationMinutes: 'durationMinutes',
};

interface HintsContextValue {
  hints: ServiceHintResponse[];
  dismiss: (hint: ServiceHintResponse) => void;
  dismissLabel: string;
}

const HintsContext = createContext<HintsContextValue>({
  hints: [],
  dismiss: () => undefined,
  dismissLabel: '',
});

const keyOf = (hint: ServiceHintResponse) => `${hint.type}:${hint.message}`;

interface ServiceHintsProps {
  slug: string;
  /** The service being edited; absent on the create form. */
  serviceId?: string;
  dismissLabel: string;
  /** The fields of the service form. */
  children: ReactNode;
}

/**
 * Asks for hints about the service being typed when a field loses focus,
 * 800 ms after the last one did, and only once it has a name and a
 * duration (a price, for an order, which has no duration). Hints are advice: they never stop the form from being saved and
 * never change a field. Dismissed hints are forgotten when the page is left.
 */
export function ServiceHints({
  slug,
  serviceId,
  dismissLabel,
  children,
}: ServiceHintsProps) {
  const [hints, setHints] = useState<ServiceHintResponse[]>([]);
  const [dismissed, setDismissed] = useState<ReadonlySet<string>>(new Set());
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  /** Answers that arrive out of order are dropped. */
  const latest = useRef(0);

  useEffect(() => () => clearTimeout(timer.current), []);

  function onBlur(event: FocusEvent<HTMLDivElement>) {
    const form = event.target.closest('form');
    if (!form) {
      return;
    }
    clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      const data = new FormData(form);
      const value = (name: string) => {
        const entry = data.get(name);
        return typeof entry === 'string' ? entry.trim() : '';
      };
      const draft = {
        serviceId,
        schedulingMode: value('schedulingMode'),
        pricingType: value('pricingType'),
        name: value('name'),
        durationMinutes: value('durationMinutes'),
        price: value('price'),
        resourceIds: data
          .getAll('resourceIds')
          .filter((entry): entry is string => typeof entry === 'string'),
      };
      // Name and duration, as before; an order has no duration, so its price stands in.
      const measure =
        draft.schedulingMode === 'order' ? draft.price : draft.durationMinutes;
      if (!draft.name || !measure) {
        return;
      }
      const request = (latest.current += 1);
      serviceHintsAction(slug, draft).then(
        (answer) => {
          if (request === latest.current) {
            setHints(answer);
          }
        },
        // No hints is the fallback for any failure.
        () => undefined,
      );
    }, DEBOUNCE_MS);
  }

  return (
    <HintsContext
      value={{
        hints: hints.filter((hint) => !dismissed.has(keyOf(hint))),
        dismiss: (hint) =>
          setDismissed((current) => new Set(current).add(keyOf(hint))),
        dismissLabel,
      }}
    >
      <div onBlur={onBlur} className="flex flex-col gap-5" data-service-hints>
        {children}
      </div>
    </HintsContext>
  );
}

/** The hints about one field, shown right below it. Empty until there is one. */
export function FieldHints({ field }: { field: string }) {
  const { hints, dismiss, dismissLabel } = useContext(HintsContext);
  const mine = hints.filter((hint) => FIELD_NAMES[hint.field] === field);
  return (
    <div
      aria-live="polite"
      className="flex flex-col gap-2 empty:hidden"
      data-field-hints={field}
    >
      {mine.map((hint) => (
        <div
          key={keyOf(hint)}
          data-hint={hint.type}
          className="flex items-center gap-3 rounded-md bg-info-soft px-5 py-3 text-label text-ink"
        >
          <SparklesIcon className="size-5 shrink-0 text-info" aria-hidden />
          <p className="min-w-0 flex-1">{hint.message}</p>
          <button
            type="button"
            className={buttonStyles({ variant: 'ghost', size: 'sm' })}
            onClick={() => dismiss(hint)}
          >
            {dismissLabel}
          </button>
        </div>
      ))}
    </div>
  );
}
