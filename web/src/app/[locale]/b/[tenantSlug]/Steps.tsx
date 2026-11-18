import { getTranslations } from 'next-intl/server';
import { cx } from '@/components/ui/cx';
import { Icon } from '@/components/ui/Icon';

const STEPS = ['service', 'time', 'confirm'] as const;

/** Where the visitor is in the public booking flow: service, time, then who they are. */
export async function Steps({ current }: { current: (typeof STEPS)[number] }) {
  const t = await getTranslations('publicPage.steps');
  const index = STEPS.indexOf(current);
  return (
    <ol
      className="flex flex-wrap items-center gap-x-3 gap-y-2 text-label mb-4"
      aria-label={t('label')}
      data-steps
    >
      {STEPS.map((step, position) => {
        const done = position < index;
        const active = position === index;
        return (
          <li
            key={step}
            className={cx(
              'flex items-center gap-2',
              active ? 'font-semibold text-ink' : 'text-ink-muted',
            )}
            aria-current={active ? 'step' : undefined}
          >
            <span
              aria-hidden="true"
              className={cx(
                'grid size-6 place-items-center rounded-full text-[12px] tabular-nums',
                done || active
                  ? 'bg-brand text-on-brand'
                  : 'ring-[1.5px] ring-inset ring-ink-subtle',
              )}
            >
              {done ? <Icon name="check" size="sm" /> : position + 1}
            </span>
            <span className={active ? undefined : 'max-sm:sr-only'}>
              {t(step)}
            </span>
            {position < STEPS.length - 1 ? (
              <Icon
                name="chevron-right"
                size="sm"
                className="text-ink-subtle"
              />
            ) : null}
          </li>
        );
      })}
    </ol>
  );
}
